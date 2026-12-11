import { cheapestSupplier } from '../engine/supplier-choice'
import type { Product } from '@models/product.model'

/** One supplier's part of a recipe's shopping list; `supplierId` is null on the «no supplier» section. */
export interface SupplierSection<T> {
  supplierId: string | null
  name: string
  rows: T[]
}

/**
 * Plan 897 — the supplier a product is bought from for a recipe's list: the same choice the menu's supplier orders use
 * (the cheapest positively priced named supplier, `cheapestSupplier`). null when the product has no supplier source.
 */
export function supplierIdOfProduct(product: Pick<Product, 'sources'> | undefined): string | null {
  return product ? (cheapestSupplier(product)?.supplierId ?? null) : null
}

/**
 * Groups shopping rows by supplier: sections sorted by supplier name (Hebrew order), the «no supplier» section last
 * (only when it has rows). Every input row lands in exactly one section, so the sections add up to the whole list.
 */
export function groupRowsBySupplier<T extends { productId?: string }>(
  rows: readonly T[],
  supplierIdOf: (productId: string | undefined) => string | null,
  supplierName: (supplierId: string) => string,
  noSupplierName: string
): SupplierSection<T>[] {
  const bySupplier = new Map<string, T[]>()
  const none: T[] = []
  for (const row of rows) {
    const id = supplierIdOf(row.productId)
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
