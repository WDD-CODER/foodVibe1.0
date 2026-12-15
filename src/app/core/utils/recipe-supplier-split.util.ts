import { cheapestSupplier, chooseSupplier } from '../engine/supplier-choice'
import type { Product } from '@models/product.model'

/** One supplier's part of a recipe's shopping list; `supplierId` is null on the «no supplier» section. */
export interface SupplierSection<T> {
  supplierId: string | null
  name: string
  rows: T[]
}

/**
 * Plan 897 — the supplier a product is bought from for a recipe's list: the same choice the menu's supplier orders use
 * (`event-plan.engine` `priceOf`): the supplier chosen on the ingredient line when it prices the product, else the
 * cheapest positively priced named supplier. null when the product has no supplier source.
 */
export function supplierIdOfProduct(
  product: Pick<Product, 'sources'> | undefined,
  chosenSupplierId?: string | null
): string | null {
  if (!product) return null
  return chooseSupplier(product, chosenSupplierId).supplierId ?? cheapestSupplier(product)?.supplierId ?? null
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
