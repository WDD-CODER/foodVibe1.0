import type { Product } from '@models/product.model'

export type PriceBasis = 'supplier' | 'average' | 'single' | 'general' | 'none'

export interface SupplierChoice {
  /** The chosen supplier when the price is one supplier's (`basis: 'supplier'`); null otherwise (an average, a single unchosen price, a general price). */
  supplierId: string | null
  pricePerBaseUnit: number | null
  basis: PriceBasis
}

type PricedSource = { supplierId: string; price: number }

/**
 * Plan 1028: true when this user may not see the source's price. A stored source always has a number, so an absent
 * `price` key means hidden (ADR 0038). The server sends such sources cheapest first.
 */
export function isPriceHidden(source: object): boolean {
  return !('price' in source)
}

function average(rows: readonly PricedSource[]): number {
  return rows.reduce((sum, r) => sum + r.price, 0) / rows.length
}

/**
 * The one price rule (plan 805), per base unit. Chosen suppliers that have a positive price give their price (the
 * average of them when several). With none chosen, or none of the chosen priced, the price is the simple average of
 * every positively priced named supplier; when only one supplier is priced, that is its price (`single`, plan 888), not an
 * average. With no priced supplier, a source without a supplier id is the product's
 * general price. A stale or unpriced choice never breaks a cost.
 * With hidden prices (plan 1028) there is no price: one chosen supplier is kept, else no supplier is chosen.
 */
export function chooseSupplier(
  product: Pick<Product, 'sources'>,
  chosen?: string | readonly string[] | null
): SupplierChoice {
  const chosenIds = new Set(typeof chosen === 'string' ? [chosen] : (chosen ?? []))
  const hidden = (product.sources ?? []).filter((s) => s.supplierId && isPriceHidden(s))
  if (hidden.length) {
    const kept = [...new Set(hidden.map((s) => s.supplierId).filter((id) => chosenIds.has(id)))]
    return kept.length === 1
      ? { supplierId: kept[0], pricePerBaseUnit: null, basis: 'supplier' }
      : { supplierId: null, pricePerBaseUnit: null, basis: 'none' }
  }
  const priced: PricedSource[] = []
  let general: number | null = null
  for (const s of product.sources ?? []) {
    if (!(s.price > 0)) continue
    if (!s.supplierId) {
      if (general == null) general = s.price
      continue
    }
    if (!priced.some((p) => p.supplierId === s.supplierId)) priced.push({ supplierId: s.supplierId, price: s.price })
  }
  const picked = priced.filter((p) => chosenIds.has(p.supplierId))
  if (picked.length === 1) {
    return { supplierId: picked[0].supplierId, pricePerBaseUnit: picked[0].price, basis: 'supplier' }
  }
  if (picked.length > 1) return { supplierId: null, pricePerBaseUnit: average(picked), basis: 'average' }
  if (priced.length === 1) return { supplierId: null, pricePerBaseUnit: priced[0].price, basis: 'single' }
  if (priced.length) return { supplierId: null, pricePerBaseUnit: average(priced), basis: 'average' }
  if (general != null) return { supplierId: null, pricePerBaseUnit: general, basis: 'general' }
  return { supplierId: null, pricePerBaseUnit: null, basis: 'none' }
}

/**
 * Cheapest positive price among the product's named suppliers (a tie keeps the earlier source), or null. Orders use it.
 * With hidden prices: the first named supplier (the server's cheapest), with a null price.
 */
export function cheapestSupplier(
  product: Pick<Product, 'sources'>
): { supplierId: string; price: number | null } | null {
  const hidden = (product.sources ?? []).find((s) => s.supplierId && isPriceHidden(s))
  if (hidden) return { supplierId: hidden.supplierId, price: null }
  let best: PricedSource | null = null
  for (const s of product.sources ?? []) {
    if (!s.supplierId || !(s.price > 0)) continue
    if (best == null || s.price < best.price) best = { supplierId: s.supplierId, price: s.price }
  }
  return best
}
