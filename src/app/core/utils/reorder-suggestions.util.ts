import { formatQty } from '../engine/rounding'
import { parFor, type ParDay } from './par-level.util'
import { formatDate, unitLabel } from './supplier-orders.util'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { Product, ProductSource } from '@models/product.model'
import type { PurchaseOrder, PurchaseOrderLine } from '@models/purchase-order.model'

/**
 * Plan 860 — a supplier order suggested from par levels and the last stock count. Pure: the reorder screen reads
 * the stores, this file does the arithmetic. The supplier of a line is chosen by `chooseReorderSupplier` alone, so
 * plan 806 (order by kind of goods) can replace it without touching the saved record.
 */

type Translate = (key: string) => string

/** A count older than this many days is marked stale. */
export const STALE_COUNT_DAYS = 7
const DAY_MS = 86_400_000
/** Right-to-left mark, as in the event order message. */
const RLM = '‏'
/** Orders in these statuses count as goods on the way. */
const ON_ORDER_STATUSES: readonly string[] = ['sent', 'partially_received']

export interface ReorderLine {
  productId: string
  name: string
  /** The product's base unit. */
  unit: string
  par: number
  /** Null = never counted. */
  onHand: number | null
  onOrder: number
  /** What is still missing in the base unit before pack rounding; 0 for an uncounted product. */
  need: number
  countedAt: number | null
  /** Whole days since the count when older than STALE_COUNT_DAYS, else null. */
  staleDays: number | null
  /** The product's priced sources (its own suppliers). */
  sources: ProductSource[]
  /** The supplier chosen by `chooseReorderSupplier`; null = the «no supplier» group. */
  supplierId: string | null
}

export interface ReorderSuggestions {
  /** Products to order, then the uncounted ones (`needed` false) — each one a line of a card. */
  lines: ReorderLine[]
  /** Products with a par that the shelf already covers. */
  covered: ReorderLine[]
}

/** A line as one card shows it: the quantity to order and its pack at the card's supplier. */
export interface ReorderItem {
  line: ReorderLine
  supplierId: string | null
  /** The quantity to order in the base unit (the chef may have edited it). */
  qty: number
  pack: { count: number; size: number; unit: string } | null
  /** Price per base unit at the card's supplier; null when it has none. */
  price: number | null
  /** The supplier's own name for the product, else the product's. */
  name: string
}

function roundNoise(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

/** The lowest-priced source with a price above 0 whose supplier still exists; the first of equals; null when none. */
export function chooseReorderSupplier(
  product: Pick<Product, 'sources'>,
  supplierIds: ReadonlySet<string>
): string | null {
  let best: ProductSource | null = null
  for (const s of product.sources ?? []) {
    if (!s.supplierId || !(s.price > 0) || !supplierIds.has(s.supplierId)) continue
    if (!best || s.price < best.price) best = s
  }
  return best?.supplierId ?? null
}

/** The sources of a product that a line can be moved to (priced, supplier still exists), one per supplier. */
export function reorderSourcesOf(product: Pick<Product, 'sources'>, supplierIds: ReadonlySet<string>): ProductSource[] {
  const seen = new Set<string>()
  const rows: ProductSource[] = []
  for (const s of product.sources ?? []) {
    if (!s.supplierId || !(s.price > 0) || !supplierIds.has(s.supplierId) || seen.has(s.supplierId)) continue
    seen.add(s.supplierId)
    rows.push(s)
  }
  return rows
}

/** `par - onHand - onOrder` of goods already on the way: the sum of `buyQty` of the product in sent / partly received orders. */
export function onOrderOf(productId: string, orders: readonly PurchaseOrder[]): number {
  let sum = 0
  for (const order of orders) {
    if (!ON_ORDER_STATUSES.includes(order.status)) continue
    for (const line of order.lines) if (line.productId === productId) sum += line.buyQty
  }
  return roundNoise(sum)
}

/** The whole packs that cover `qty` at this source, or null when the source has no pack size. */
export function packFor(source: ProductSource | undefined, qty: number): ReorderItem['pack'] {
  const size = source?.packSize
  if (!source || typeof size !== 'number' || !(size > 0) || !(qty > 0)) return null
  const count = Math.max(1, Math.ceil(roundNoise(qty / size)))
  return { count, size, unit: source.packUnit ?? '' }
}

/** The quantity rounded up to whole packs at this source (the quantity itself when it has no pack). */
export function roundToPacks(source: ProductSource | undefined, qty: number): number {
  const pack = packFor(source, qty)
  return pack ? roundNoise(pack.count * pack.size) : roundNoise(qty)
}

export function buildReorderSuggestions(
  products: readonly Product[],
  onHand: readonly OnHandRow[],
  orders: readonly PurchaseOrder[],
  day: ParDay,
  now: number,
  supplierIds: ReadonlySet<string>
): ReorderSuggestions {
  const counted = new Map(onHand.map((r) => [r.productId, r]))
  const needed: ReorderLine[] = []
  const uncounted: ReorderLine[] = []
  const covered: ReorderLine[] = []
  for (const product of products) {
    const par = parFor(product.par, day)
    if (!(par > 0)) continue
    const row = counted.get(product._id)
    const onOrder = onOrderOf(product._id, orders)
    const age = row ? Math.floor((now - row.countedAt) / DAY_MS) : 0
    const line: ReorderLine = {
      productId: product._id,
      name: product.nameHebrew,
      unit: product.baseUnit,
      par,
      onHand: row ? row.baseQuantity : null,
      onOrder,
      need: row ? Math.max(0, roundNoise(par - row.baseQuantity - onOrder)) : 0,
      countedAt: row ? row.countedAt : null,
      staleDays: row && age > STALE_COUNT_DAYS ? age : null,
      sources: reorderSourcesOf(product, supplierIds),
      supplierId: chooseReorderSupplier(product, supplierIds)
    }
    if (!row) uncounted.push(line)
    else if (line.need > 0) needed.push(line)
    else covered.push(line)
  }
  const byName = (a: ReorderLine, b: ReorderLine): number => a.name.localeCompare(b.name, 'he')
  return { lines: [...needed.sort(byName), ...uncounted.sort(byName)], covered: covered.sort(byName) }
}

/**
 * One line at one supplier. `qty` null = the suggestion (the need rounded up to whole packs at that supplier)
 * a number is the chef's own quantity, kept as typed.
 */
export function itemFor(line: ReorderLine, supplierId: string | null, qty: number | null): ReorderItem {
  const source = supplierId ? line.sources.find((s) => s.supplierId === supplierId) : undefined
  const amount = qty === null ? roundToPacks(source, line.need) : qty
  return {
    line,
    supplierId,
    qty: amount,
    pack: packFor(source, amount),
    price: source && source.price > 0 ? source.price : null,
    name: source?.supplierProductName || line.name
  }
}

/** The lines the order carries: a quantity of 0 drops the line. Prices only when `withPrice`. */
export function reorderOrderLines(items: readonly ReorderItem[], withPrice: boolean): PurchaseOrderLine[] {
  return items
    .filter((i) => i.qty > 0)
    .map((i) => ({
      productId: i.line.productId,
      name: i.name,
      unit: i.line.unit,
      buyQty: i.qty,
      ...(i.pack ? { purchase: { unit: i.pack.unit, count: i.pack.count } } : {}),
      ...(withPrice && i.price !== null ? { expectedPrice: roundNoise(lineCost(i)) } : {})
    }))
}

/** What the line is expected to cost: whole packs at the pack price when it has one, else quantity × price. */
export function lineCost(item: ReorderItem): number {
  if (item.price === null) return 0
  const source = item.supplierId ? item.line.sources.find((s) => s.supplierId === item.supplierId) : undefined
  if (item.pack && source?.packPrice && source.packPrice > 0) return item.pack.count * source.packPrice
  return item.qty * item.price
}

/** The card's total and whether some line has no price. */
export function cardTotal(items: readonly ReorderItem[]): { total: number; partial: boolean } {
  const live = items.filter((i) => i.qty > 0)
  return { total: live.reduce((sum, i) => sum + lineCost(i), 0), partial: live.some((i) => i.price === null) }
}

function itemText(item: ReorderItem, t: Translate): string {
  const buy = formatQty(item.qty, item.line.unit)
  const pack = item.pack ? ` (${item.pack.count} ${item.pack.unit || t('pack_default')})` : ''
  return `${RLM}${item.name} – ${buy.qty} ${unitLabel(buy.unit, t)}${pack}`
}

/** The text sent to the supplier: a title with the date and one line per product; never par, stock or prices. */
export function buildReorderMessage(
  supplierName: string,
  isoDate: string,
  items: readonly ReorderItem[],
  t: Translate
): string {
  const date = formatDate(isoDate)
  const title = t('reorder_message_title').replace('{supplier}', supplierName) + (date ? ` · ${date}` : '')
  return [
    RLM + title,
    items
      .filter((i) => i.qty > 0)
      .map((i) => itemText(i, t))
      .join('\n'),
    RLM + t('order_msg_thanks')
  ].join('\n\n')
}
