import { israelDayOf, shiftPrepDay, type DailyPrepLine } from '@schemas/entities'
import { makeAmount, missing } from './par-level.util'

/**
 * Plan 859 (R-02): the pure pieces of the daily prep sheet — the make formula (the server's `dailyPrepMake` gives
 * the same numbers; both specs carry the same table), the line key, the station grouping and the Israel days.
 */

/** make = par − on hand (never below 0), rounded UP to whole batches when a batch is set, to 3 decimals. */
export function makeOf(par: number, onHand?: number | null, batch?: number | null): number {
  const need = missing(par, onHand ?? 0)
  if (!(need > 0)) return 0
  return Math.round(makeAmount(need, batch).amount * 1000) / 1000
}

/** `<recipeId>|<unit>|<station>`: one line per prep, unit and station (the server's merge key). */
export function lineKey(recipeId: string, unit: string, station: string): string {
  return `${recipeId}|${unit}|${station}`.slice(0, 160)
}

/** Plan 893: the recipe link's query params — the amount to make; none when there is nothing to make. */
export function cookLinkParams(line: Pick<DailyPrepLine, 'make' | 'unit'>): { qty?: number; unit?: string } {
  return line.make > 0 ? { qty: line.make, unit: line.unit } : {}
}

export interface StationGroup {
  /** '' = general («כללי»). */
  station: string
  lines: DailyPrepLine[]
}

/** The stations of the lines, alphabetical (Hebrew order), general ('') last. */
export function stationOrder(lines: readonly { station: string }[]): string[] {
  const found = [...new Set(lines.map((l) => l.station))]
  const named = found.filter((s) => s !== '').sort((a, b) => a.localeCompare(b, 'he'))
  return found.includes('') ? [...named, ''] : named
}

/** The lines grouped by station in `stationOrder`, each group keeping the sheet's line order. */
export function groupByStation(lines: readonly DailyPrepLine[]): StationGroup[] {
  return stationOrder(lines).map((station) => ({ station, lines: lines.filter((l) => l.station === station) }))
}

export type PrepDayChoice = 'today' | 'tomorrow'

/** The Israel-calendar day of «היום» or «מחר». */
export function dayOf(choice: PrepDayChoice, nowMs: number = Date.now()): string {
  const today = israelDayOf(nowMs)
  return choice === 'tomorrow' ? shiftPrepDay(today, 1) : today
}

/** Weekday 0–6 (Sunday–Saturday) of a `YYYY-MM-DD` day — the index of plan 858's per-weekday par. */
export function weekdayOf(day: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6
}
