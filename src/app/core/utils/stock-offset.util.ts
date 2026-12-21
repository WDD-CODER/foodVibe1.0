import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { RawLine } from '../engine/event-plan.types'
import { cleanFloat } from '../engine/rounding'
import type { SupplierOrderCard } from './supplier-orders.util'

/** Plan 854: a count older than this many days is flagged as possibly out of date (it is still applied). */
export const STOCK_STALE_DAYS = 7

const DAY_MS = 86_400_000

/** What the offset did to one line (or, in the product map, to one product over all its lines). */
export interface StockOffsetResult {
  needed: number
  inStock: number
  toOrder: number
  countedAt: number
  /** Whole days since the count. */
  ageDays: number
  stale: boolean
  /** The chef switched the offset off for this product: the line keeps its full amount. */
  ignored: boolean
  /** Stock covers the whole need: nothing is left to order. */
  covered: boolean
}

export interface StockOffsetOutput {
  cards: SupplierOrderCard[]
  /** Per card, per line (same order as the adjusted cards): the result, or null when the line is untouched. */
  lines: (StockOffsetResult | null)[][]
  /** Per product: the sum over its lines. */
  products: Map<string, StockOffsetResult>
}

/** True when the card has lines and every one of them needs nothing more. */
export function nothingToOrder(card: SupplierOrderCard): boolean {
  return card.lines.length > 0 && card.lines.every((l) => !(l.buyQty > 0))
}

function scaled(line: RawLine, toOrder: number): RawLine {
  const ratio = line.buyQty > 0 ? toOrder / line.buyQty : 0
  const next: RawLine = { ...line, buyQty: toOrder, lineCost: line.lineCost == null ? null : line.lineCost * ratio }
  if (line.pack && line.pack.size > 0) {
    // Whole packs again on the reduced amount (same rounding as plan 843).
    const count = toOrder > 0 ? Math.max(1, Math.ceil(Math.round((toOrder / line.pack.size) * 1e6) / 1e6)) : 0
    next.pack = { ...line.pack, count }
    next.purchase = line.purchase ? { ...line.purchase, count } : { unit: line.pack.unit, count }
    if (line.lineCost != null) {
      next.lineCost = line.pack.count > 0 ? (line.lineCost / line.pack.count) * count : 0
    }
  } else if (line.purchase) {
    next.purchase = { ...line.purchase, count: cleanFloat(line.purchase.count * ratio) }
  }
  return next
}

/**
 * Plan 854: takes the counted stock off the purchase list. Only `ok` lines with a product and a count row are
 * touched. A product's stock is spent once, in list order; the later line gets what is left. A product in
 * `ignoredProductIds` keeps its full amount and spends nothing.
 */
export function applyStockOffset(
  cards: SupplierOrderCard[],
  onHand: readonly OnHandRow[],
  ignoredProductIds: ReadonlySet<string>,
  now: number
): StockOffsetOutput {
  const rows = new Map(onHand.map((r) => [r.productId, r]))
  const left = new Map(onHand.map((r) => [r.productId, Math.max(0, r.baseQuantity)]))
  const products = new Map<string, StockOffsetResult>()

  const lines: (StockOffsetResult | null)[][] = []
  const out = cards.map((card) => {
    const results: (StockOffsetResult | null)[] = []
    const adjusted = card.lines.map((line) => {
      const row = line.productId && line.status === 'ok' ? rows.get(line.productId) : undefined
      if (!line.productId || !row) {
        results.push(null)
        return line
      }
      const ignored = ignoredProductIds.has(line.productId)
      const available = ignored ? 0 : (left.get(line.productId) ?? 0)
      const used = Math.min(line.buyQty, available)
      if (!ignored) left.set(line.productId, cleanFloat(available - used))
      const toOrder = cleanFloat(line.buyQty - used)
      const ageDays = Math.max(0, Math.floor((now - row.countedAt) / DAY_MS))
      const result: StockOffsetResult = {
        needed: line.buyQty,
        // Plan 940: the stock that was there before this line, not the part the line used.
        inStock: ignored ? row.baseQuantity : available,
        toOrder: ignored ? line.buyQty : toOrder,
        countedAt: row.countedAt,
        ageDays,
        stale: now - row.countedAt > STOCK_STALE_DAYS * DAY_MS,
        ignored,
        covered: !ignored && toOrder <= 0
      }
      results.push(result)
      const prev = products.get(line.productId)
      products.set(
        line.productId,
        prev
          ? {
              ...prev,
              needed: cleanFloat(prev.needed + result.needed),
              toOrder: cleanFloat(prev.toOrder + result.toOrder),
              covered: prev.covered && result.covered
            }
          : result
      )
      return ignored || toOrder === line.buyQty ? line : scaled(line, toOrder)
    })
    lines.push(results)
    return {
      ...card,
      lines: adjusted,
      total: adjusted.reduce((sum, l) => sum + (l.lineCost ?? 0), 0),
      partial: adjusted.some((l) => l.lineCost == null)
    }
  })
  return { cards: out, lines, products }
}
