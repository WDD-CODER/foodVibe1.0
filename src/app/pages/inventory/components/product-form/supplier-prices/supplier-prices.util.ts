import type { Product, ProductSource } from '@models/product.model'
import { getEffectivePrice, getSupplierIds } from '@utils/product-source.util'

/** Price per base unit by supplier id; `null` is a row still waiting for a price. */
export type SupplierPrices = Record<string, number | null>

/**
 * One row per selected supplier. A supplier that already has a row keeps it; the first supplier starts from `seed`
 * (the product's existing price) and every later one copies the first row's price. Removed suppliers lose their row.
 */
export function fillSupplierPrices(ids: string[], prices: SupplierPrices, seed: number): SupplierPrices {
  const out: SupplierPrices = {}
  ids.forEach((id, index) => {
    if (id in prices) out[id] = prices[id]
    else if (index === 0) out[id] = seed > 0 ? seed : null
    else out[id] = out[ids[0]] ?? null
  })
  return out
}

/** Cheapest positive row price, or 0 when no row has a price. */
export function cheapestPrice(prices: SupplierPrices): number {
  const positive = Object.values(prices).filter((p): p is number => typeof p === 'number' && p > 0)
  return positive.length ? Math.min(...positive) : 0
}

/** The rows a saved product opens with: each supplier's own price; a legacy supplier without a source gets the product's price. */
export function pricesFromProduct(product: Product): SupplierPrices {
  const out: SupplierPrices = {}
  for (const id of getSupplierIds(product)) {
    const source = (product.sources ?? []).find((s) => s.supplierId === id)
    const price = source ? source.price : getEffectivePrice(product)
    out[id] = price > 0 ? price : null
  }
  return out
}

/** Plan 843: one supplier's pack as typed in the form (empty fields are null or ''). */
export interface SupplierPack {
  /** Base units in one pack. */
  size: number | null
  /** The supplier's pack name (sack, carton). */
  unit: string
  /** Price of one pack. */
  price: number | null
  /** The supplier's code. */
  sku: string
  /** The supplier's name for the product. */
  name: string
}

/** Packs by supplier id. */
export type SupplierPacks = Record<string, SupplierPack>

export const EMPTY_PACK: SupplierPack = { size: null, unit: '', price: null, sku: '', name: '' }

/** The packs a saved product opens with: only suppliers whose source carries a pack field. */
export function packsFromProduct(product: Product): SupplierPacks {
  const out: SupplierPacks = {}
  for (const s of product.sources ?? []) {
    if (!s.supplierId) continue
    if (!s.packSize && !s.packUnit && !s.packPrice && !s.sku && !s.supplierProductName) continue
    out[s.supplierId] = {
      size: s.packSize ?? null,
      unit: s.packUnit ?? '',
      price: s.packPrice ?? null,
      sku: s.sku ?? '',
      name: s.supplierProductName ?? ''
    }
  }
  return out
}

const round = (n: number, digits: number): number => {
  const f = 10 ** digits
  return Math.round(n * f) / f
}
const pos = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

/**
 * Keeps the per-unit price and the pack price in step. `edited` is the field just typed:
 * pack price (with a size) sets the per-unit price (4 decimals); per-unit price (with a size) sets the pack price
 * (2 decimals); a new size re-derives the per-unit price from a pack price, else the pack price from the per-unit price.
 */
export function reconcilePack(
  pricePerUnit: number | null,
  pack: SupplierPack,
  edited: 'price' | 'size' | 'packPrice' | 'other'
): { price: number | null; pack: SupplierPack } {
  if (!pos(pack.size) || edited === 'other') return { price: pricePerUnit, pack }
  if (edited === 'packPrice' || (edited === 'size' && pos(pack.price))) {
    if (!pos(pack.price)) return { price: pricePerUnit, pack }
    return { price: round(pack.price / pack.size, 4), pack }
  }
  if (pos(pricePerUnit)) return { price: pricePerUnit, pack: { ...pack, price: round(pricePerUnit * pack.size, 2) } }
  return { price: pricePerUnit, pack }
}

/** True when a pack has a size but no name: saving is blocked until the name is typed or the size cleared. */
export function packNeedsName(pack: SupplierPack | undefined): boolean {
  return !!pack && pos(pack.size) && pack.unit.trim() === ''
}

/** Sources to save: each supplier keeps its own price; without suppliers the single price is the product's general price. */
export function buildSources(
  value: {
    supplierIds_?: string[]
    supplierPrices_?: SupplierPrices
    supplierPacks_?: SupplierPacks
    buy_price_global_?: number
  },
  existing: ProductSource[]
): ProductSource[] {
  const ids = value.supplierIds_ ?? []
  const prices = value.supplierPrices_ ?? {}
  const packs = value.supplierPacks_ ?? {}
  const generalPrice = value.buy_price_global_ ?? 0
  if (!ids.length) return generalPrice > 0 ? [{ supplierId: '', price: generalPrice, addedAt: Date.now() }] : []
  return ids.map((supplierId) => {
    const was = existing.find((s) => s.supplierId === supplierId)
    const price = prices[supplierId] ?? 0
    const pack = packs[supplierId]
    // Unknown fields of the old source are kept; the pack fields are replaced by what the form holds.
    const {
      packSize: _s,
      packUnit: _u,
      packPrice: _p,
      sku: _k,
      supplierProductName: _n,
      ...rest
    } = (was ?? {}) as ProductSource
    const out: ProductSource = {
      ...rest,
      supplierId,
      price: price > 0 ? price : 0,
      addedBy: was?.addedBy,
      addedAt: was?.addedAt ?? Date.now()
    }
    if (pack) {
      if (pos(pack.size)) out.packSize = pack.size
      if (pack.unit.trim()) out.packUnit = pack.unit.trim()
      if (pos(pack.price)) out.packPrice = pack.price
      if (pack.sku.trim()) out.sku = pack.sku.trim()
      if (pack.name.trim()) out.supplierProductName = pack.name.trim()
    }
    return out
  })
}
