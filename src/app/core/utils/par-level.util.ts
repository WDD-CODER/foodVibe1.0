import type { ParLevel } from '../models/product.model'

/** Plan 858: 'all' = the every-day default, 0–6 = Sunday–Saturday (the Date.getDay() order). */
export type ParDay = 'all' | 0 | 1 | 2 | 3 | 4 | 5 | 6

export type Weekday = Exclude<ParDay, 'all'>

const WEEK = 7

/** The effective target of a day: its own number, else the base (0 when none). */
export function parFor(par: ParLevel | undefined, day: ParDay): number {
  const base = par?.base ?? 0
  if (day === 'all') return base
  const own = par?.byWeekday?.[day]
  return typeof own === 'number' ? own : base
}

/** True when the weekday has its own number (not "same as base"). */
export function hasOwnPar(par: ParLevel | undefined, day: ParDay): boolean {
  if (day === 'all') return false
  return typeof par?.byWeekday?.[day] === 'number'
}

/** Returns a new ParLevel with one day set; null clears a weekday override. */
export function withPar(par: ParLevel | undefined, day: ParDay, value: number | null): ParLevel {
  if (day === 'all') return { ...par, base: value ?? 0 }
  const week: (number | null)[] = Array.from({ length: WEEK }, (_, i) => par?.byWeekday?.[i] ?? null)
  week[day] = value
  return { ...par, byWeekday: week }
}

/** Plan 967: one value (null = clear) in each given weekday, as one new ParLevel. */
export function withParDays(par: ParLevel | undefined, days: readonly Weekday[], value: number | null): ParLevel {
  return days.reduce<ParLevel>((next, day) => withPar(next, day, value), { ...par })
}

/** The effective target the days share, or null when they differ. */
export function parForDays(par: ParLevel | undefined, days: readonly Weekday[]): number | null {
  const [first, ...rest] = days.map((day) => parFor(par, day))
  return rest.every((n) => n === first) ? (first ?? null) : null
}

/** True when any of the days has its own number. */
export function hasOwnParAny(par: ParLevel | undefined, days: readonly Weekday[]): boolean {
  return days.some((day) => hasOwnPar(par, day))
}

export function missing(par: number, onHand: number): number {
  return Math.max(0, par - onHand)
}

/** The missing amount rounded UP to whole batches; no positive batch = the amount as is. */
export function makeAmount(
  missingAmount: number,
  batch: number | null | undefined
): { amount: number; batches: number | null } {
  if (typeof batch !== 'number' || !(batch > 0)) return { amount: missingAmount, batches: null }
  const batches = Math.ceil(Math.round((missingAmount / batch) * 1e9) / 1e9)
  return { amount: Math.round(batches * batch * 1e6) / 1e6, batches }
}

/** The ISO date `shelfLifeDays` after `isoDate`, or null when the shelf life is 0 or absent. */
export function useBy(isoDate: string, shelfLifeDays: number | null | undefined): string | null {
  if (!shelfLifeDays || shelfLifeDays <= 0) return null
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + shelfLifeDays))
  return t.toISOString().slice(0, 10)
}
