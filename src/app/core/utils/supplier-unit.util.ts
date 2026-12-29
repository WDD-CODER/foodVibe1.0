/**
 * Plan 889 — the one purchase-unit lookup that knows suppliers, and the same quantity of food in another unit.
 * The unit rule itself stays the shared one (`@schemas/units/to-base`); nothing here converts on its own.
 */
import type { Product, PurchaseOption_ } from '@models/product.model'
import type { UnitRates } from '@schemas/units/to-base'
import { lineToBuy } from './product-line-cost.util'

export { purchaseOptionFor } from '@schemas/units/to-base'
export { isRecipeMeasureUnit, pricedSupplierIds } from './product-line-cost.util'

/** The registry as the shared unit rule reads it: rates plus "is this key known". */
export type UnitLookup = UnitRates & { has(key: string): boolean }

/** A line's unit as bought from one supplier (null/undefined = no supplier picked). */
export interface LineUnit {
  unit: string
  supplierId?: string | null
}

type WithOptions = Pick<Product, 'purchaseOptions'>

function lists(option: PurchaseOption_, supplierId: string | null | undefined): boolean {
  return !!supplierId && !!option.supplierIds?.includes(supplierId)
}

/** The purchase option this supplier sells in (the first when several), else null — it sells in the base unit. */
export function supplierUnitOf(product: WithOptions, supplierId: string | null | undefined): PurchaseOption_ | null {
  return (product.purchaseOptions ?? []).find((o) => lists(o, supplierId)) ?? null
}

/** The suppliers named by the options of one symbol when two or more options share it; else empty. */
export function sharedSymbolSupplierIds(product: WithOptions, unit: string): string[] {
  const same = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unit)
  if (same.length < 2) return []
  return [...new Set(same.flatMap((o) => o.supplierIds ?? []))]
}

/**
 * The same quantity of food in another unit, rounded to 4 decimals (20 kg → 2 sacks of 10 kg); null when either
 * unit is one the product does not know, so the caller keeps the amount. The food that is bought stays the same: 1 whole
 * fish of 5 kg with 60% left after trimming is 3 kg.
 */
export function convertLineAmount(
  product: Product,
  amount: number,
  from: LineUnit,
  to: LineUnit,
  units: UnitLookup
): number | null {
  const fromRate = lineToBuy(product, { amount: 1, ...from }, units)
  const toRate = lineToBuy(product, { amount: 1, ...to }, units)
  if (!fromRate || !toRate) return null
  return Math.round(((amount * fromRate) / toRate) * 10000) / 10000
}
