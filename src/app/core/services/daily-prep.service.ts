import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import type { DailyPrepLineInput, DailyPrepSaveResult, DailyPrepSheet, PrepSheetDone } from '@schemas/entities'
import type { Recipe } from '@models/recipe.model'
import { parFor } from '../utils/par-level.util'
import { dailyMake, weekdayOfDay } from '../utils/daily-prep-lines.util'
import { KitchenStateService } from './kitchen-state.service'
import { LoggingService } from './logging.service'

/** The server-only `dailyPrepSheets` router (never the generic data API). */
const DAILY_PREP_URL = `${environment.apiUrl}/api/v1/daily-prep`

const cut = (text: string, max: number): string => text.slice(0, max)

/** A prep: not a dish and holds no prep list of its own (the same test as plan 858's page). */
function isPrep(r: Recipe): boolean {
  return r.recipeType !== 'dish' && !r.prepItems?.length && !r.prepCategories?.length
}

/**
 * Plan 859 (R-02): the client of the daily prep sheet routes (`/api/v1/daily-prep`). The day's sheet is kept in
 * `sheet_` with its loading and error signals; a tick and a shelf amount are optimistic with a rollback.
 */
@Injectable({ providedIn: 'root' })
export class DailyPrepService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)
  private readonly kitchen_ = inject(KitchenStateService)

  /** The loaded day's sheet; null = none for that day. */
  readonly sheet_ = signal<DailyPrepSheet | null>(null)
  readonly loading_ = signal(false)
  readonly loadFailed_ = signal(false)

  /**
   * The ONE place that knows plan 858's par data: the preps with a target above zero on the weekday of `date`
   * (`recipe.par` in the recipe's yield unit, the batch is `yieldAmount`, the station is `defaultStation`).
   */
  parLinesFor(date: string): DailyPrepLineInput[] {
    const day = weekdayOfDay(date)
    const out: DailyPrepLineInput[] = []
    for (const r of this.kitchen_.recipes_().filter(isPrep)) {
      const par = parFor(r.par, day)
      if (!(par > 0)) continue
      const line: DailyPrepLineInput = {
        recipeId: cut(r._id, 80),
        name: cut(r.nameHebrew ?? '', 120),
        station: cut((r.defaultStation ?? '').trim(), 60),
        unit: cut(r.yieldUnit ?? '', 20),
        par
      }
      if (r.yieldAmount > 0) line.batch = r.yieldAmount
      out.push(line)
    }
    return out
  }

  /** Reads the day's sheet into `sheet_` (null when it has none); false when the read failed. */
  async load(date: string): Promise<boolean> {
    this.loading_.set(true)
    this.loadFailed_.set(false)
    try {
      const sheet = await firstValueFrom(this.http.get<DailyPrepSheet>(DAILY_PREP_URL, { params: { date } }))
      this.sheet_.set(sheet)
      return true
    } catch (err) {
      if ((err as { status?: number }).status === 404) {
        this.sheet_.set(null)
        return true
      }
      this.fail('get', err)
      this.loadFailed_.set(true)
      return false
    } finally {
      this.loading_.set(false)
    }
  }

  /** Creates or refreshes the day's sheet from the pars (the server merges); rejects on failure. */
  async save(date: string, lines: DailyPrepLineInput[]): Promise<DailyPrepSaveResult> {
    try {
      const res = await firstValueFrom(
        this.http.put<DailyPrepSaveResult>(`${DAILY_PREP_URL}/${encodeURIComponent(date)}`, { lines })
      )
      const { changed: _c, removed: _r, added: _a, ...sheet } = res
      this.sheet_.set(sheet as DailyPrepSheet)
      return res
    } catch (err) {
      this.fail('save', err)
      throw err
    }
  }

  /** Ticks or unticks one line: the box changes at once; on failure the line is put back. Returns whether it was saved. */
  async tick(sheetId: string, key: string, done: boolean): Promise<boolean> {
    const before = this.sheet_()?.lines.find((l) => l.key === key)
    if (this.sheet_()?._id !== sheetId || !before) return false
    this.patchLine(key, (l) => this.withDone(l, done ? { by: '', byName: '', at: Date.now() } : null))
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; done: PrepSheetDone | null }>(`${DAILY_PREP_URL}/${sheetId}/lines/done`, {
          key,
          done
        })
      )
      this.patchLine(key, (l) => this.withDone(l, res.done))
      return true
    } catch (err) {
      this.fail('tick', err)
      this.patchLine(key, (l) => this.withDone(l, before.done ?? null))
      return false
    }
  }

  /**
   * Sets (or clears, with null) the shelf amount of a line: the line shows the recomputed make at once; the server's
   * answer replaces it; on failure the line is put back. Returns whether it was saved.
   */
  async setOnHand(sheetId: string, key: string, onHand: number | null): Promise<boolean> {
    const before = this.sheet_()?.lines.find((l) => l.key === key)
    if (this.sheet_()?._id !== sheetId || !before) return false
    const make = dailyMake(before.par, onHand ?? undefined, before.batch)
    this.patchLine(key, (l) => this.withHand(l, onHand, make, make === before.make ? (l.done ?? null) : null))
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; onHand: number | null; make: number; done: PrepSheetDone | null }>(
          `${DAILY_PREP_URL}/${sheetId}/lines/on-hand`,
          { key, onHand }
        )
      )
      this.patchLine(key, (l) => this.withHand(l, res.onHand, res.make, res.done))
      return true
    } catch (err) {
      this.fail('on_hand', err)
      this.patchLine(key, () => before)
      return false
    }
  }

  /** Deletes the sheet and clears `sheet_`. Rejects on failure. */
  async remove(sheetId: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`${DAILY_PREP_URL}/${sheetId}`))
      if (this.sheet_()?._id === sheetId) this.sheet_.set(null)
    } catch (err) {
      this.fail('delete', err)
      throw err
    }
  }

  private patchLine(
    key: string,
    change: (line: DailyPrepSheet['lines'][number]) => DailyPrepSheet['lines'][number]
  ): void {
    this.sheet_.update((sheet) =>
      sheet ? { ...sheet, lines: sheet.lines.map((l) => (l.key === key ? change(l) : l)) } : sheet
    )
  }

  private withDone(line: DailyPrepSheet['lines'][number], done: PrepSheetDone | null): DailyPrepSheet['lines'][number] {
    const { done: _old, ...rest } = line
    return done ? { ...rest, done } : rest
  }

  private withHand(
    line: DailyPrepSheet['lines'][number],
    onHand: number | null,
    make: number,
    done: PrepSheetDone | null
  ): DailyPrepSheet['lines'][number] {
    const { done: _d, onHand: _o, ...rest } = line
    const next = { ...rest, make }
    if (onHand !== null) (next as { onHand?: number }).onHand = onHand
    return done ? { ...next, done } : next
  }

  private fail(name: string, err: unknown): void {
    const status = (err as { status?: number }).status
    const code = (err as { error?: { error?: string } }).error?.error ?? ''
    const refused = status !== undefined && status >= 400 && status < 500
    this.logging[refused ? 'warn' : 'error']({
      event: `daily_prep.${name}_${refused ? 'refused' : 'failed'}`,
      message: 'Daily prep call failed',
      context: { status: String(status ?? ''), code }
    })
  }
}
