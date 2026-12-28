import type { Recipe } from '@models/recipe.model'
import { convertWithinFamily, normalizeUnit, unitFamily } from '@schemas/units/to-base'
import type { UnitConversion } from './event-plan.types'

// Plan 635: the unit rule lives in the shared package; the browser re-exports it (one rule, no copy).
export { normalizeUnit, unitFamily, toBase } from '@schemas/units/to-base'
export type { UnitFamily } from '@schemas/units/to-base'

type YieldPrep = Pick<Recipe, 'yieldAmount' | 'yieldUnit' | 'yieldConversions'>

/** Plan 908 — why an amount could not be read in a preparation's yield unit. */
export type YieldReason = 'no-unit-path' | 'bad-conversion'

/** An amount read in a preparation's yield unit, or the reason it could not be. */
export type YieldReading = { qty: number; reason?: undefined } | { qty: null; reason: YieldReason }

/** Plan 908 — one batch of a parent using more than this many batches of a preparation is not trusted. */
export const MAX_PREP_BATCHES_PER_BATCH = 10

/** A batch's mass over its volume (g per ml) outside these bounds is not a food. */
const MIN_DENSITY = 0.2
const MAX_DENSITY = 5
/** Two amounts of the same family that say the same batch may differ by this much (rounding). */
const SAME_FAMILY_TOLERANCE = 0.25

/**
 * Plan 908 — a yield conversion entry means "the whole batch is `amount` of `unit`" (how the recipe builder writes it:
 * the first row is the yield, the next rows the same batch in other units). It is trusted only when it can stand next to
 * the yield: mass against volume gives a density between 0.2 and 5 g/ml, and the same family gives about the same
 * amount. A count or custom unit cannot be checked and is trusted.
 */
export function yieldConversionIsPlausible(
  entry: { amount: number; unit: string },
  prep: YieldPrep,
  units: UnitConversion
): boolean {
  const yieldAmount = prep.yieldAmount ?? 0
  if (!(entry.amount > 0) || !(yieldAmount > 0)) return false
  const entryUnit = normalizeUnit(entry.unit)
  const yieldUnit = normalizeUnit(prep.yieldUnit || 'unit')
  const entryFamily = unitFamily(entryUnit)
  const yieldFamily = unitFamily(yieldUnit)
  if (entryFamily === yieldFamily && (entryFamily === 'mass' || entryFamily === 'volume')) {
    const same = convertWithinFamily(entry.amount, entryUnit, yieldUnit, units)
    return same == null || Math.abs(same - yieldAmount) <= yieldAmount * SAME_FAMILY_TOLERANCE
  }
  const massVolume =
    (entryFamily === 'mass' && yieldFamily === 'volume') || (entryFamily === 'volume' && yieldFamily === 'mass')
  if (!massVolume) return true
  const base = (amount: number, unit: string): number => amount * (units.getConversion(unit) || 1)
  const grams = entryFamily === 'mass' ? base(entry.amount, entryUnit) : base(yieldAmount, yieldUnit)
  const millilitres = entryFamily === 'volume' ? base(entry.amount, entryUnit) : base(yieldAmount, yieldUnit)
  const density = grams / millilitres
  return density >= MIN_DENSITY && density <= MAX_DENSITY
}

/**
 * The amount in the prep's yield unit — its own yield conversions first (an implausible one is skipped), then the unit
 * family, then a yield conversion of the same family (a batch that is also 1100 gram is read for 0.3 kg too) — or the
 * reason it cannot be read.
 */
export function readYield(amount: number, unit: string, prep: YieldPrep, units: UnitConversion): YieldReading {
  const u = (unit ?? '').trim().toLowerCase()
  const entry = prep.yieldConversions?.find((c) => (c?.unit ?? '').trim().toLowerCase() === u)
  let badEntry = entry != null && entry.amount > 0 && !yieldConversionIsPlausible(entry, prep, units)
  if (entry != null && entry.amount > 0 && !badEntry) return { qty: amount * ((prep.yieldAmount ?? 1) / entry.amount) }
  const target = normalizeUnit(prep.yieldUnit || 'unit')
  const key = normalizeUnit(unit)
  if (key === target) return { qty: amount }
  const qty = convertWithinFamily(amount, key, target, units)
  if (qty != null) return { qty }
  for (const c of prep.yieldConversions ?? []) {
    const batch = c?.amount > 0 ? convertWithinFamily(c.amount, normalizeUnit(c.unit), key, units) : null
    if (!batch) continue
    if (yieldConversionIsPlausible(c, prep, units)) return { qty: amount * ((prep.yieldAmount ?? 1) / batch) }
    badEntry = true
  }
  return { qty: null, reason: badEntry ? 'bad-conversion' : 'no-unit-path' }
}

/** The amount in the prep's yield unit (its own yield conversions first), or null when it cannot be converted. */
export function toYield(amount: number, unit: string, prep: YieldPrep, units: UnitConversion): number | null {
  return readYield(amount, unit, prep, units).qty
}
