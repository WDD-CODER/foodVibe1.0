import type { Product } from '../models/product.model'
import { UNIT_ALIASES, isUnitRecognised, optionRateInBase, type UnitRates } from '@schemas/units/to-base'

/**
 * Plan 889 — which purchase unit of a product a supplier sells, and how a recipe line's amount reads in the base unit.
 * The one purchase-unit lookup that knows suppliers (`purchaseOptions[].supplierIds`); the unit rule itself is the shared
 * `optionRateInBase`.
 */
export type PurchaseOption = Product['purchaseOptions'][number]

type OptionsOf = { purchaseOptions?: PurchaseOption[] }

/**
 * The purchase option behind a line's unit for one supplier: the option of that symbol listing the supplier, else the one
 * with no suppliers (sold by anyone), else the first of that symbol; null when no option has the symbol.
 */
export function purchaseOptionFor(product: OptionsOf, unit: string, supplierId?: string | null): PurchaseOption | null {
  const same = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unit)
  return (
    (supplierId ? same.find((o) => o.supplierIds?.includes(supplierId)) : undefined) ??
    same.find((o) => !o.supplierIds?.length) ??
    same[0] ??
    null
  )
}

/** The purchase unit this supplier sells in (the first when several); null = the supplier sells in the base unit. */
export function supplierUnitOf(product: OptionsOf, supplierId: string): PurchaseOption | null {
  return (product.purchaseOptions ?? []).find((o) => o.supplierIds?.includes(supplierId)) ?? null
}

/** A line's amount in the product's base unit: through its purchase option, else through the registry. */
export function amountInBaseUnit(
  product: OptionsOf & { baseUnit?: string },
  amount: number,
  unit: string,
  supplierId: string | null | undefined,
  units: UnitRates
): number {
  const option = purchaseOptionFor(product, unit, supplierId)
  if (option) return amount * (optionRateInBase(product, option, units) || 1)
  const amountG = amount * (units.getConversion(UNIT_ALIASES[unit] ?? unit) || 1)
  return amountG / (units.getConversion(product.baseUnit || 'gram') || 1)
}

export interface LineUnit {
  unit: string
  supplierId?: string | null
}

/**
 * The amount that holds the same quantity of food in another unit, rounded to 4 decimals; null when either unit is one
 * the product and the registry do not know (the caller keeps the amount).
 */
export function convertLineAmount(
  product: OptionsOf & { baseUnit?: string },
  amount: number,
  from: LineUnit,
  to: LineUnit,
  units: UnitRates & { has(key: string): boolean }
): number | null {
  if (!isUnitRecognised(from.unit, product, units) || !isUnitRecognised(to.unit, product, units)) return null
  const perTarget = amountInBaseUnit(product, 1, to.unit, to.supplierId, units)
  if (!(perTarget > 0)) return null
  const inBase = amountInBaseUnit(product, amount, from.unit, from.supplierId, units)
  return Math.round((inBase / perTarget) * 10000) / 10000
}
