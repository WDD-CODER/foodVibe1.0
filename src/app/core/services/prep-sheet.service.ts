import { inject, Injectable, signal } from '@angular/core'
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

  /** The sheets of the last loaded period. */
  readonly sheets_ = signal<PrepSheet[]>([])
  readonly loading_ = signal(false)
  readonly loadFailed_ = signal(false)

  /** Reads the sheets whose event day is in `from`..`to` into `sheets_`; false when the read failed. */
  async load(from: string, to: string): Promise<boolean> {
    this.loading_.set(true)
    this.loadFailed_.set(false)
    try {
      const res = await firstValueFrom(
        this.http.get<{ sheets: PrepSheet[] }>(PREP_SHEETS_URL, { params: { from, to } })
      )
      this.sheets_.set(res.sheets)
      return true
    } catch (err) {
      this.fail('list', err)
      this.loadFailed_.set(true)
      return false
    } finally {
      this.loading_.set(false)
    }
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
  async tick(sheetId: string, key: string, done: boolean): Promise<boolean> {
    const sheet = this.sheets_().find((s) => s._id === sheetId)
    const before = sheet?.lines.find((l) => l.key === key)
    if (!sheet || !before) return false
    this.setDone(sheetId, key, done ? { by: '', byName: '', at: Date.now() } : null)
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; done: PrepSheetDone | null }>(`${PREP_SHEETS_URL}/${sheetId}/lines/done`, {
          key,
          done
        })
      )
      this.setDone(sheetId, key, res.done)
      return true
    } catch (err) {
      this.fail('tick', err)
      this.setDone(sheetId, key, before.done ?? null)
      return false
    }
  }

  /** Deletes the sheet and drops it from `sheets_`. Rejects on failure. */
  async remove(sheetId: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${PREP_SHEETS_URL}/${sheetId}`))
      this.sheets_.update((list) => list.filter((s) => s._id !== sheetId))
    } catch (err) {
      this.fail('delete', err)
      throw err
    }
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
