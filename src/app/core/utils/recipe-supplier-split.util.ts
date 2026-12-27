import { cheapestSupplier, chooseSupplier, type CheapestOptions, type OrderedProduct } from '../engine/supplier-choice'
import type { Product } from '@models/product.model'
import type { UnitRates } from '@schemas/units/to-base'
import { lineInBase, trimYield } from './product-line-cost.util'

/** One supplier's part of a recipe's shopping list; `supplierId` is null on the «no supplier» section. */
export interface SupplierSection<T> {
  supplierId: string | null
  name: string
  rows: T[]
}

/**
 * Plan 897 — the supplier a product is bought from for a recipe's list: the same choice the menu's supplier orders use
 * (`event-plan.engine` `priceOf`): the supplier chosen on the ingredient line when it prices the product, else the
 * supplier where the quantity really costs least in whole packs (`qty` and `already` as in `cheapestSupplier`; without
 * them the lowest price per unit). null when the product has no supplier source.
 */
export function supplierIdOfProduct(
  product: OrderedProduct | undefined,
  chosenSupplierId?: string | null,
  need?: Pick<CheapestOptions, 'qty' | 'already'>
): string | null {
  if (!product) return null
  return chooseSupplier(product, chosenSupplierId).supplierId ?? cheapestSupplier(product, need)?.supplierId ?? null
}

/** One product row of a recipe's list, its amount in `unit`. */
export interface SupplierSplitRow {
  productId?: string
  chosenSupplierId?: string
  amount: number
  unit: string
}

/** The supplier of every row, from the whole list's quantity to buy of each product (trim loss included). */
export function supplierIdsOfRows(
  rows: readonly SupplierSplitRow[],
  productsById: ReadonlyMap<string, Product>,
  units: UnitRates
): (row: SupplierSplitRow) => string | null {
  const needs = new Map<string, { qty: number; already: Map<string, number> }>()
  for (const row of rows) {
    const product = row.productId ? productsById.get(row.productId) : undefined
    const base = product ? lineInBase(product, { ...row, supplierId: row.chosenSupplierId }, units) : null
    if (!product || base == null) continue
    const qty = base / trimYield(product)
    const need = needs.get(product._id) ?? { qty: 0, already: new Map<string, number>() }
    const chosen = chooseSupplier(product, row.chosenSupplierId).supplierId
    if (chosen) need.already.set(chosen, (need.already.get(chosen) ?? 0) + qty)
    else need.qty += qty
    needs.set(product._id, need)
  }
  return (row) =>
    row.productId
      ? supplierIdOfProduct(productsById.get(row.productId), row.chosenSupplierId, needs.get(row.productId))
      : null
}

/**
 * Groups shopping rows by supplier: sections sorted by supplier name (Hebrew order), the «no supplier» section last
 * (only when it has rows). Every input row lands in exactly one section, so the sections add up to the whole list.
 */
export function groupRowsBySupplier<T>(
  rows: readonly T[],
  supplierIdOf: (row: T) => string | null,
  supplierName: (supplierId: string) => string,
  noSupplierName: string
): SupplierSection<T>[] {
  const bySupplier = new Map<string, T[]>()
  const none: T[] = []
  for (const row of rows) {
    const id = supplierIdOf(row)
    if (id == null) {
      none.push(row)
      continue
    }
    const list = bySupplier.get(id) ?? []
    list.push(row)
    bySupplier.set(id, list)
  }
  const sections: SupplierSection<T>[] = Array.from(bySupplier.entries())
    .map(([supplierId, list]) => ({ supplierId, name: supplierName(supplierId), rows: list }))
    .sort((a, b) => a.name.localeCompare(b.name, 'he'))
  if (none.length) sections.push({ supplierId: null, name: noSupplierName, rows: none })
  return sections
}

/**
 * Plan 908 — rows with the same key become one row: amounts add up and the unit price is the amount-weighted price, so
 * the line totals still add up. The merged row keeps the first row's other fields and place. Order is kept.
 */
export function mergeSameRows<T extends { amount: number; unitPrice: number }>(
  rows: readonly T[],
  keyOf: (row: T) => string
): T[] {
  const byKey = new Map<string, T>()
  for (const row of rows) {
    const key = keyOf(row)
    const seen = byKey.get(key)
    if (!seen) {
      byKey.set(key, { ...row })
      continue
    }
    const amount = seen.amount + row.amount
    const cost = seen.amount * seen.unitPrice + row.amount * row.unitPrice
    byKey.set(key, { ...seen, amount, unitPrice: amount > 0 ? cost / amount : seen.unitPrice })
  }
  return Array.from(byKey.values())
}
