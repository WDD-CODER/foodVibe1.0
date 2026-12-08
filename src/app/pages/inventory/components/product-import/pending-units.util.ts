import type { PendingUnit, Product, PurchaseOption_ } from '@models/product.model'
import { priceInProductUnit } from '@schemas/units/price-unit'

/** Plan 881: one waiting purchase unit of one product, as the import page lists it. */
export interface PendingUnitRow {
  product: Product
  unit: PendingUnit
}

/** Every waiting unit of every product, the newest first. */
export function pendingUnitRows(products: readonly Product[]): PendingUnitRow[] {
  return products
    .flatMap((product) => (product.pendingUnits ?? []).map((unit) => ({ product, unit })))
    .sort((a, b) => b.unit.at - a.unit.at)
}

export function pendingUnitFor(product: Product, unitSymbol: string): PendingUnit | null {
  return product.pendingUnits?.find((unit) => unit.unitSymbol === unitSymbol) ?? null
}

/** The product without that waiting unit. */
export function removePendingUnit(product: Product, unitSymbol: string): Product {
  return { ...product, pendingUnits: (product.pendingUnits ?? []).filter((u) => u.unitSymbol !== unitSymbol) }
}

/** The waiting unit as a purchase unit holding `amount` base units; the product unchanged when it is not waiting. */
export function completePendingUnit(product: Product, unitSymbol: string, amount: number): Product {
  const pending = pendingUnitFor(product, unitSymbol)
  if (!pending || !(amount > 0)) return product
  const option: PurchaseOption_ = {
    unitSymbol,
    conversionRate: amount,
    uom: product.baseUnit,
    ...(pending.price ? { priceOverride: pending.price } : {}),
    ...(pending.supplierId ? { supplierIds: [pending.supplierId] } : {})
  }
  const others = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol !== unitSymbol)
  return { ...removePendingUnit(product, unitSymbol), purchaseOptions: [...others, option] }
}

/** How many base units a complete purchase unit of that name holds, or null (the server reads it the same way). */
export function knownUnitAmount(product: Product, unitSymbol: string, supplierId: string): number | null {
  const same = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unitSymbol)
  const option = same.find((o) => o.supplierIds?.includes(supplierId)) ?? same[0]
  if (!option || !(option.conversionRate > 0)) return null
  return priceInProductUnit(option.conversionRate, product.baseUnit, option.uom ?? product.baseUnit)
}
