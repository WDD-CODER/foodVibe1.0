import type { PendingUnit, Product, PurchaseOption_ } from '@models/product.model'

/** Digits only, 6 to 14 of them (the product schema's rule). */
export const BARCODE_PATTERN = /^\d{6,14}$/

/** One purchase-unit row as the form holds it: the unit plus the two chips' open state. */
export type PurchaseRowValue = PurchaseOption_ & { show_special_price_?: boolean; show_extra_?: boolean }

/** The unit to save: chip states left out, empty suppliers and barcode not stored. */
export function toPurchaseOption(row: PurchaseRowValue): PurchaseOption_ {
  const { show_special_price_: special, show_extra_: _extra, supplierIds, barcode, ...rest } = row
  return {
    ...rest,
    // The row keeps an auto-filled price even when "special price" is off; saving it would
    // turn the special price on by itself and cost the unit at that price (plan 377).
    priceOverride: special ? rest.priceOverride : 0,
    ...(supplierIds?.length ? { supplierIds } : {}),
    ...(barcode?.trim() ? { barcode: barcode.trim() } : {})
  }
}

/** Plan 881: the waiting units that still need a row (a unit the product already has is not asked about again). */
export function waitingUnits(product: Pick<Product, 'pendingUnits' | 'purchaseOptions'>): PendingUnit[] {
  const known = new Set((product.purchaseOptions ?? []).map((o) => o.unitSymbol))
  return (product.pendingUnits ?? []).filter((unit) => !known.has(unit.unitSymbol))
}
