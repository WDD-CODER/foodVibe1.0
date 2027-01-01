import { computed, inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import type { PrepLine } from '../engine/event-plan.types'
import type { PrepSheetGroup } from '../utils/prep-sheet-groups.util'
import type {
  PrepSheet,
  PrepSheetDone,
  PrepSheetLineInput,
  PrepSheetSaveInput,
  PrepSheetSaveResult
} from '@models/prep-sheet.model'
import { LoggingService } from './logging.service'
import { OfflineSyncService, type OfflineEntry } from './offline-sync.service'

const TICK_KIND = 'prep-tick'

interface QueuedTick {
  sheetId: string
  key: string
  done: boolean
  /** When the box was ticked (milliseconds); the server keeps it as the tick's time. */
  at: number
}

const cacheKey = (from: string, to: string): string => `prep-sheets:${from}:${to}`
const LAST_KEY = 'prep-sheets:last'

interface LastRead {
  from: string
  to: string
  sheets: PrepSheet[]
}

/** The server-only `prepSheets` router (never the generic data API). */
const PREP_SHEETS_URL = `${environment.apiUrl}/api/v1/prep-sheets`

const cut = (text: string, max: number): string => text.slice(0, max)

/**
 * The lines a saved sheet holds, read from the station-mode groups of `buildPrepSheetGroups` so the saved sheet and
 * the printed pages cannot differ. Each row is matched back to its plan line (by station and name) for the merge key
 * `<prepId>|<unit>|<station>`, its category and — for a linked sub-recipe (`source: 'prep'`) — its `recipeId`.
 */
export function linesFromGroups(
  groups: readonly PrepSheetGroup[],
  prepLines: readonly PrepLine[]
): PrepSheetLineInput[] {
  const out: PrepSheetLineInput[] = []
  const seen = new Set<string>()
  for (const group of groups) {
    const inGroup = prepLines.filter((l) => (l.station.trim() || 'general') === group.key)
    const station = cut(inGroup[0]?.station.trim() ?? (group.key === 'general' ? '' : group.key), 60)
    const used = new Set<string>()
    for (const row of group.rows) {
      const source = inGroup.find((l) => l.name === row.name && !used.has(`${l.prepId}|${l.unit}`))
      if (source) used.add(`${source.prepId}|${source.unit}`)
      const key = cut(`${source?.prepId ?? row.name}|${source?.unit ?? row.unit}|${station}`, 160)
      if (seen.has(key)) continue
      seen.add(key)
      const line: PrepSheetLineInput = {
        key,
        name: cut(row.name, 120),
        qty: Math.max(0, row.qty),
        unit: cut(row.unit, 20),
        station,
        category: cut(source?.category ?? '', 60),
        forDishes: row.forDishes.slice(0, 8).map((d) => cut(d, 60))
      }
      if (source?.source === 'prep') line.recipeId = cut(source.prepId, 80)
      if (row.note) line.note = cut(row.note, 200)
      out.push(line)
    }
  }
  return out
}

/**
 * Plan 848 (C-07): the client of the live prep sheet routes (`/api/v1/prep-sheets`). Calls return promises; the day
 * list is kept in `sheets_` with its loading and error signals, and a tick is optimistic with a rollback.
 */
@Injectable({ providedIn: 'root' })
export class PrepSheetService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)
  private readonly offline_ = inject(OfflineSyncService)
  private lastRange_: { from: string; to: string } | null = null
  /** Plan 1050: loads, ticks and removals running now, and how many times one of them started or ended. */
  private running_ = 0
  private turns_ = 0
  private refreshes_ = 0
  private refreshLater_ = false

  /** The sheets of the last loaded period. */
  readonly sheets_ = signal<PrepSheet[]>([])
  readonly loading_ = signal(false)
  readonly loadFailed_ = signal(false)
  /** When the shown list is the saved copy of an earlier read (no signal), the time of that read; else null. */
  readonly cachedAt_ = signal<number | null>(null)
  /** The lines (`<sheetId>|<key>`) whose tick is kept on the phone and not sent yet. */
  readonly unsentKeys_ = computed(() => new Set(this.offline_.queued(TICK_KIND).map((e) => e.key)))

  constructor() {
    this.offline_.registerFlusher(TICK_KIND, (entry) => this.asWork_(() => this.sendTick_(entry)))
  }

  /** Reads the sheets whose event day is in `from`..`to` into `sheets_`; false when the read failed. */
  load(from: string, to: string): Promise<boolean> {
    return this.asWork_(() => this.load_(from, to))
  }

  private async load_(from: string, to: string): Promise<boolean> {
    this.lastRange_ = { from, to }
    this.loading_.set(true)
    this.loadFailed_.set(false)
    try {
      const res = await firstValueFrom(
        this.http.get<{ sheets: PrepSheet[] }>(PREP_SHEETS_URL, { params: { from, to } })
      )
      this.keepAnswer_(from, to, res.sheets)
      return true
    } catch (err) {
      const copy = OfflineSyncService.isNetworkError(err) ? this.savedCopy_(from, to) : null
      if (copy) {
        this.offline_.reportNetworkError()
        this.cachedAt_.set(copy.at)
        this.sheets_.set(this.withQueued_(copy.value))
        return true
      }
      this.fail('list', err)
      this.loadFailed_.set(true)
      return false
    } finally {
      this.loading_.set(false)
    }
  }

  /**
   * Plan 1050: another window changed a sheet. Reads the shown period again with no loader; a failure keeps the list.
   * An answer that a load, a tick or a removal crossed is dropped and read again once they are done, so it never
   * undoes a tick; ticks that wait for signal are laid over it as usual.
   */
  async refresh(): Promise<void> {
    if (this.running_ > 0) {
      this.refreshLater_ = true
      return
    }
    const range = this.lastRange_
    if (!range || this.loadFailed_()) return
    const { from, to } = range
    const mine = ++this.refreshes_
    const turns = this.turns_
    let sheets: PrepSheet[]
    try {
      const res = await firstValueFrom(
        this.http.get<{ sheets: PrepSheet[] }>(PREP_SHEETS_URL, { params: { from, to } })
      )
      sheets = res.sheets
    } catch {
      return // the list stays as it is; the next notice or the person's own action reads it again
    }
    if (mine !== this.refreshes_) return
    if (turns !== this.turns_) return this.refresh()
    this.keepAnswer_(from, to, sheets)
  }

  /** Runs a load, a tick or a removal; a refresh that waited for it follows. */
  private async asWork_<T>(work: () => Promise<T>): Promise<T> {
    this.running_++
    this.turns_++
    try {
      return await work()
    } finally {
      this.running_--
      this.turns_++
      if (this.running_ === 0 && this.refreshLater_) {
        this.refreshLater_ = false
        void this.refresh()
      }
    }
  }

  /** Shows a server answer and keeps it for the time without signal. */
  private keepAnswer_(from: string, to: string, sheets: PrepSheet[]): void {
    this.offline_.reportReachable()
    this.offline_.cacheWrite(cacheKey(from, to), sheets)
    this.offline_.cacheWrite(LAST_KEY, { from, to, sheets } satisfies LastRead)
    this.cachedAt_.set(null)
    this.sheets_.set(this.withQueued_(sheets))
  }

  /**
   * The saved answer for `from`..`to`. Without one, the last list that was read stands in (plan 878): its sheets of
   * these days, when it has any or covered all of them.
   */
  private savedCopy_(from: string, to: string): { value: PrepSheet[]; at: number } | null {
    const exact = this.offline_.cacheRead<PrepSheet[]>(cacheKey(from, to))
    if (exact) return exact
    const last = this.offline_.cacheRead<LastRead>(LAST_KEY)
    if (!last) return null
    const value = last.value.sheets.filter((s) => s.eventDate >= from && s.eventDate <= to)
    const covered = last.value.from <= from && last.value.to >= to
    return value.length > 0 || covered ? { value, at: last.at } : null
  }

  /** The event's sheet, `null` when it has none; rejects on any other failure. */
  async forEvent(eventId: string): Promise<PrepSheet | null> {
    try {
      return await firstValueFrom(this.http.get<PrepSheet>(`${PREP_SHEETS_URL}/event/${encodeURIComponent(eventId)}`))
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null
      this.fail('get', err)
      throw err
    }
  }

  /** Saves or updates the event's sheet; the server merges the ticks. Rejects on failure. */
  async save(eventId: string, input: PrepSheetSaveInput): Promise<PrepSheetSaveResult> {
    try {
      return await firstValueFrom(
        this.http.put<PrepSheetSaveResult>(`${PREP_SHEETS_URL}/event/${encodeURIComponent(eventId)}`, input)
      )
    } catch (err) {
      this.fail('save', err)
      throw err
    }
  }

  /**
   * Ticks or unticks one line: the box changes in `sheets_` at once, the request goes out, the server's stamp
   * replaces the provisional one; on failure the line is put back. Returns whether the tick was saved.
   */
  tick(sheetId: string, key: string, done: boolean): Promise<boolean> {
    return this.asWork_(() => this.tick_(sheetId, key, done))
  }

  private async tick_(sheetId: string, key: string, done: boolean): Promise<boolean> {
    const sheet = this.sheets_().find((s) => s._id === sheetId)
    const before = sheet?.lines.find((l) => l.key === key)
    if (!sheet || !before) return false
    const at = Date.now()
    this.setDone(sheetId, key, done ? { by: '', byName: '', at } : null)
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; done: PrepSheetDone | null }>(`${PREP_SHEETS_URL}/${sheetId}/lines/done`, {
          key,
          done
        })
      )
      this.offline_.reportReachable()
      this.offline_.remove(TICK_KIND, `${sheetId}|${key}`)
      this.setDone(sheetId, key, res.done)
      return true
    } catch (err) {
      if (OfflineSyncService.isNetworkError(err)) {
        // No signal: the tick stays on the screen and on the phone, with its own time, until it can be sent.
        this.offline_.reportNetworkError()
        this.offline_.queue(TICK_KIND, `${sheetId}|${key}`, { sheetId, key, done, at } satisfies QueuedTick)
        return true
      }
      this.fail('tick', err)
      this.setDone(sheetId, key, before.done ?? null)
      return false
    }
  }

  /** True when a tick waits on the phone. */
  hasUnsent(): boolean {
    return this.offline_.queued(TICK_KIND).length > 0
  }

  /**
   * «שליחה עכשיו»: sends the kept ticks; when all went, the list is read again from the server. Returns false when
   * something is still waiting (the signal is still missing).
   */
  async sendNow(): Promise<boolean> {
    const reached = await this.offline_.flush()
    if (!reached || this.hasUnsent()) return false
    if (this.lastRange_) await this.load(this.lastRange_.from, this.lastRange_.to)
    return true
  }

  /** Deletes the sheet and drops it from `sheets_`. Rejects on failure. */
  async remove(sheetId: string): Promise<void> {
    try {
      await this.asWork_(async () => {
        await firstValueFrom(this.http.delete(`${PREP_SHEETS_URL}/${sheetId}`))
        this.sheets_.update((list) => list.filter((s) => s._id !== sheetId))
      })
    } catch (err) {
      this.fail('delete', err)
      throw err
    }
  }

  private async sendTick_(entry: OfflineEntry): Promise<void> {
    const tick = entry.payload as QueuedTick
    const res = await firstValueFrom(
      this.http.put<{ key: string; done: PrepSheetDone | null }>(`${PREP_SHEETS_URL}/${tick.sheetId}/lines/done`, {
        key: tick.key,
        done: tick.done,
        at: tick.at
      })
    )
    const current = this.offline_.queued(TICK_KIND).find((e) => e.key === entry.key)
    if (current?.queuedAt === entry.queuedAt) this.setDone(tick.sheetId, tick.key, res.done)
  }

  /** The kept ticks laid over a list, so the screen shows what the person did. */
  private withQueued_(sheets: PrepSheet[]): PrepSheet[] {
    const ticks = this.offline_.queued(TICK_KIND).map((e) => e.payload as QueuedTick)
    if (ticks.length === 0) return sheets
    return sheets.map((s) => ({
      ...s,
      lines: s.lines.map((l) => {
        const t = ticks.find((q) => q.sheetId === s._id && q.key === l.key)
        if (!t) return l
        const { done: _old, ...rest } = l
        return t.done ? { ...rest, done: { by: '', byName: '', at: t.at } } : rest
      })
    }))
  }

  private setDone(sheetId: string, key: string, done: PrepSheetDone | null): void {
    this.sheets_.update((list) =>
      list.map((s) =>
        s._id !== sheetId
          ? s
          : {
              ...s,
              lines: s.lines.map((l) => {
                if (l.key !== key) return l
                const { done: _old, ...rest } = l
                return done ? { ...rest, done } : rest
              })
            }
      )
    )
  }

  private fail(name: string, err: unknown): void {
    const status = (err as { status?: number }).status
    const code = (err as { error?: { error?: string } }).error?.error ?? ''
    const refused = status !== undefined && status >= 400 && status < 500
    this.logging[refused ? 'warn' : 'error']({
      event: `prep_sheets.${name}_${refused ? 'refused' : 'failed'}`,
      message: 'Prep sheet call failed',
      context: { status: String(status ?? ''), code }
    })
  }
}
