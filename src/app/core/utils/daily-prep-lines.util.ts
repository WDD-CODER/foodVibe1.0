import { dailyPrepMake, israelDayOf, shiftPrepDay } from '@schemas/entities'
import type { DailyPrepLine } from '@schemas/entities'

/**
 * Plan 859: pure pieces of the daily prep sheet. The make formula is the one shared function the server also uses
 * (`par − on hand`, rounded UP to whole batches, never below zero).
 */
export const dailyMake = dailyPrepMake

/** The merge key of a line: `<recipeId>|<unit>|<station>`, at most 160 characters. */
export function dailyLineKey(recipeId: string, unit: string, station: string): string {
  return `${recipeId}|${unit}|${station}`.slice(0, 160)
}

/** Today and tomorrow in the Israel calendar. */
export function israelToday(now: number = Date.now()): string {
  return israelDayOf(now)
}
export function israelTomorrow(now: number = Date.now()): string {
  return shiftPrepDay(israelDayOf(now), 1)
}

/** The weekday of a `YYYY-MM-DD` day, 0 = Sunday (the order of plan 858's weekday targets). */
export function weekdayOfDay(day: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6
}

export interface DailyStationGroup {
  /** '' = general. */
  station: string
  lines: DailyPrepLine[]
}

/** Station names in order: alphabetical, general (`''`) last. */
export function orderedStations(lines: readonly DailyPrepLine[]): string[] {
  const found = [...new Set(lines.map((l) => l.station))]
  const named = found.filter((s) => s !== '').sort((a, b) => a.localeCompare(b, 'he'))
  return found.includes('') ? [...named, ''] : named
}

/** The lines grouped by station in `orderedStations` order; lines keep their sheet order inside a station. */
export function groupByStation(lines: readonly DailyPrepLine[]): DailyStationGroup[] {
  return orderedStations(lines).map((station) => ({ station, lines: lines.filter((l) => l.station === station) }))
}
