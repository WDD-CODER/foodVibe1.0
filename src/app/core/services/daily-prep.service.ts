import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import type {
  DailyPrepDone,
  DailyPrepLine,
  DailyPrepLineInput,
  DailyPrepSaveResult,
  DailyPrepSheet
} from '@schemas/entities'
import type { Recipe } from '@models/recipe.model'
import { parFor } from '../utils/par-level.util'
import { makeOf, weekdayOf } from '../utils/daily-prep-lines.util'
import { KitchenStateService } from './kitchen-state.service'
import { LoggingService } from './logging.service'

/** The server-only `dailyPrepSheets` router (never the generic data API). */
const DAILY_PREP_URL = `${environment.apiUrl}/api/v1/daily-prep`
const LINES_MAX = 300

const cut = (text: string, max: number): string => text.slice(0, max)

/** A prep as plan 858's par page counts it: not a dish. */
const isPrep = (r: Recipe): boolean => r.recipeType !== 'dish' && !r.prepItems?.length && !r.prepCategories?.length

/**
 * The pars of a day from plan 858's data — the ONE place that knows its names: `Recipe.par` read with `parFor` for
 * the weekday of `date` (plan 858's day type), the batch from the recipe's `yieldAmount` in `yieldUnit`, the station
 * from `defaultStation`. Preps with no par that day are left out.
 */
export function parLinesFromRecipes(recipes: readonly Recipe[], date: string): DailyPrepLineInput[] {
  const weekday = weekdayOf(date)
  const out: DailyPrepLineInput[] = []
  for (const recipe of recipes) {
    if (!isPrep(recipe)) continue
    const par = parFor(recipe.par, weekday)
    if (!(par > 0)) continue
    const line: DailyPrepLineInput = {
      recipeId: cut(recipe._id, 80),
      name: cut(recipe.nameHebrew ?? '', 120),
      station: cut((recipe.defaultStation ?? '').trim(), 60),
      unit: cut(recipe.yieldUnit ?? '', 20),
      par: Math.min(par, 1_000_000)
    }
    if (typeof recipe.yieldAmount === 'number' && recipe.yieldAmount > 0)
      line.batch = Math.min(recipe.yieldAmount, 1_000_000)
    out.push(line)
    if (out.length >= LINES_MAX) break
  }
  return out
}

/**
 * Plan 859 (R-02): the client of the daily prep sheet routes (`/api/v1/daily-prep`). The day's sheet sits in
 * `sheet_` with its loading and error signals; a tick and a shelf amount change the line at once and are put back
 * when the request fails.
 */
@Injectable({ providedIn: 'root' })
export class DailyPrepService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)
  private readonly kitchen = inject(KitchenStateService)

  /** The sheet of the last loaded day; null when that day has none. */
  readonly sheet_ = signal<DailyPrepSheet | null>(null)
  readonly loading_ = signal(false)
  readonly loadFailed_ = signal(false)

  /** The pars of `date` from plan 858 (see `parLinesFromRecipes`). */
  parLinesFor(date: string): DailyPrepLineInput[] {
    return parLinesFromRecipes(this.kitchen.recipes_(), date)
  }

  /** Reads the sheet of `date` into `sheet_` (null on 404); false when the read failed. */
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
      this.sheet_.set(null)
      this.loadFailed_.set(true)
      return false
    } finally {
      this.loading_.set(false)
    }
  }

  /** Creates or refreshes the sheet of `date` from `lines`; the server merges. Rejects on failure. */
  async save(date: string, lines: DailyPrepLineInput[]): Promise<DailyPrepSaveResult> {
    try {
      const res = await firstValueFrom(
        this.http.put<DailyPrepSaveResult>(`${DAILY_PREP_URL}/${encodeURIComponent(date)}`, { lines })
      )
      const { changed: _c, removed: _r, added: _a, ...sheet } = res
      this.sheet_.set(sheet)
      return res
    } catch (err) {
      this.fail('save', err)
      throw err
    }
  }

  /** Ticks or unticks one line at once; the server's stamp replaces the provisional one; put back on failure. */
  async tick(key: string, done: boolean): Promise<boolean> {
    const sheet = this.sheet_()
    const before = sheet?.lines.find((l) => l.key === key)
    if (!sheet || !before) return false
    this.patchLine(key, (l) => withDone(l, done ? { by: '', byName: '', at: Date.now() } : null))
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; done: DailyPrepDone | null }>(`${DAILY_PREP_URL}/${sheet._id}/lines/done`, {
          key,
          done
        })
      )
      this.patchLine(key, (l) => withDone(l, res.done))
      return true
    } catch (err) {
      this.fail('tick', err)
      this.patchLine(key, () => before)
      return false
    }
  }

  /** Sets (or, with null, clears) the shelf amount; make changes at once; put back on failure. */
  async setOnHand(key: string, onHand: number | null): Promise<boolean> {
    const sheet = this.sheet_()
    const before = sheet?.lines.find((l) => l.key === key)
    if (!sheet || !before) return false
    const make = makeOf(before.par, onHand, before.batch)
    this.patchLine(key, (l) => {
      const { onHand: _old, ...rest } = l
      const next = onHand === null ? { ...rest, make } : { ...rest, onHand, make }
      return make === l.make ? next : withDone(next, null)
    })
    try {
      const res = await firstValueFrom(
        this.http.put<{ key: string; onHand: number | null; make: number; done: DailyPrepDone | null }>(
          `${DAILY_PREP_URL}/${sheet._id}/lines/on-hand`,
          { key, onHand }
        )
      )
      this.patchLine(key, (l) => withDone({ ...l, make: res.make }, res.done))
      return true
    } catch (err) {
      this.fail('on_hand', err)
      this.patchLine(key, () => before)
      return false
    }
  }

  /** Deletes the sheet; `sheet_` becomes null. Rejects on failure. */
  async remove(): Promise<void> {
    const sheet = this.sheet_()
    if (!sheet) return
    try {
      await firstValueFrom(this.http.delete(`${DAILY_PREP_URL}/${sheet._id}`))
      this.sheet_.set(null)
    } catch (err) {
      this.fail('delete', err)
      throw err
    }
  }

  private patchLine(key: string, change: (line: DailyPrepLine) => DailyPrepLine): void {
    this.sheet_.update((sheet) =>
      sheet ? { ...sheet, lines: sheet.lines.map((l) => (l.key === key ? change(l) : l)) } : sheet
    )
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

function withDone(line: DailyPrepLine, done: DailyPrepDone | null): DailyPrepLine {
  const { done: _old, ...rest } = line
  return done ? { ...rest, done } : rest
}
