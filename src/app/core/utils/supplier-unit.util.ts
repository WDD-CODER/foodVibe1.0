/**
 * Plan 889 — the one purchase-unit lookup that knows suppliers, and the same quantity of food in another unit.
 * The unit rule itself stays the shared one (`@schemas/units/to-base`); nothing here converts on its own.
 */
import type { Product, PurchaseOption_ } from '@models/product.model'
import { isUnitRecognised, normalizeUnit, optionRateInBase, type UnitRates } from '@schemas/units/to-base'

/** The registry as the shared unit rule reads it: rates plus "is this key known". */
export type UnitLookup = UnitRates & { has(key: string): boolean }

/** A line's unit as bought from one supplier (null/undefined = no supplier picked). */
export interface LineUnit {
  unit: string
  supplierId?: string | null
}

const RECIPE_MEASURES = new Set([
  'tablespoon',
  'tbsp',
  'teaspoon',
  'tsp',
  'cup',
  'pinch',
  'gram',
  'gr',
  'grams',
  'g',
  'kg',
  'ml',
  'milliliter',
  'liter',
  'l',
  'כף',
  'כפית',
  'כוס',
  'קורט',
  'גרם',
  'ק"ג',
  'קילו',
  'ליטר',
  'מ"ל',
  'מיליליטר'
])

/** Plan 930: true for a recipe measure (spoon, cup, pinch, gram, kg, ml, liter): never an order pack. */
export function isRecipeMeasureUnit(symbol: string | null | undefined): boolean {
  return RECIPE_MEASURES.has((symbol ?? '').trim().toLowerCase())
}

type WithOptions = Pick<Product, 'purchaseOptions'>

function lists(option: PurchaseOption_, supplierId: string | null | undefined): boolean {
  return !!supplierId && !!option.supplierIds?.includes(supplierId)
}

/**
 * The purchase option of this symbol for this supplier: the one whose `supplierIds` lists the supplier, else the one
 * with no suppliers (sold by anyone), else the first of that symbol; null when no option has the symbol.
 */
export function purchaseOptionFor(
  product: WithOptions,
  unit: string,
  supplierId: string | null | undefined
): PurchaseOption_ | null {
  const same = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unit)
  return same.find((o) => lists(o, supplierId)) ?? same.find((o) => !o.supplierIds?.length) ?? same[0] ?? null
}

/** The purchase option this supplier sells in (the first when several), else null — it sells in the base unit. */
export function supplierUnitOf(product: WithOptions, supplierId: string | null | undefined): PurchaseOption_ | null {
  return (product.purchaseOptions ?? []).find((o) => lists(o, supplierId)) ?? null
}

/** The suppliers with a positive price on the product, once each, in source order. */
export function pricedSupplierIds(product: Pick<Product, 'sources'>): string[] {
  const ids: string[] = []
  for (const s of product.sources ?? []) {
    if (s.supplierId && s.price > 0 && !ids.includes(s.supplierId)) ids.push(s.supplierId)
  }
  return ids
}

/** The suppliers named by the options of one symbol when two or more options share it; else empty. */
export function sharedSymbolSupplierIds(product: WithOptions, unit: string): string[] {
  const same = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unit)
  if (same.length < 2) return []
  return [...new Set(same.flatMap((o) => o.supplierIds ?? []))]
}

/** Base units in one of this line unit, or null when the product cannot read the unit. */
function rateInBase(product: Product, line: LineUnit, units: UnitLookup): number | null {
  if (!isUnitRecognised(line.unit, product, units)) return null
  const option = purchaseOptionFor(product, line.unit, line.supplierId)
  const rate = option
    ? optionRateInBase(product, option, units)
    : units.getConversion(normalizeUnit(line.unit)) /
      (units.getConversion(normalizeUnit(product.baseUnit || 'gram')) || 1)
  return rate > 0 ? rate : null
}

/**
 * The same quantity of food in another unit, rounded to 4 decimals (20 kg → 2 sacks of 10 kg); null when either
 * unit is one the product does not know, so the caller keeps the amount.
 */
export function convertLineAmount(
  product: Product,
  amount: number,
  from: LineUnit,
  to: LineUnit,
  units: UnitLookup
): number | null {
  const fromRate = rateInBase(product, from, units)
  const toRate = rateInBase(product, to, units)
  if (fromRate == null || toRate == null) return null
  return Math.round(((amount * fromRate) / toRate) * 10000) / 10000
}
