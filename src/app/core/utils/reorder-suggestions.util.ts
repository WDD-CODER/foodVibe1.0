import { formatQty } from '../engine/rounding'
import { isPriceHidden } from '../engine/supplier-choice'
import { parFor, type ParDay } from './par-level.util'
import { formatDate, priceAtSupplier, unitLabel } from './supplier-orders.util'
import { receivingUnitOf } from '@schemas/receiving/receiving-input.schema'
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
  /** The product itself: its purchase units say which packs each supplier sells. */
  product: Product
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
  /** True when `qty` is the chef's own number, not the suggestion. */
  typed: boolean
  pack: { count: number; size: number; unit: string } | null
  /** What the line is expected to cost at the card's supplier; null when it has no price there. */
  cost: number | null
  /** The supplier's own name for the product, else the product's. */
  name: string
}

function roundNoise(n: number): number {
  return Math.round(n * 1e6) / 1e6
}

/** A source a line can be ordered from: a price above 0, or one hidden from this user (plan 1028). */
function isOrderable(s: ProductSource): boolean {
  return s.price > 0 || isPriceHidden(s)
}

/**
 * The lowest-priced source with a price above 0 whose supplier still exists; the first of equals; null when none.
 * With hidden prices: the first such supplier (the server sends them cheapest first).
 */
export function chooseReorderSupplier(
  product: Pick<Product, 'sources'>,
  supplierIds: ReadonlySet<string>
): string | null {
  let best: ProductSource | null = null
  for (const s of product.sources ?? []) {
    if (!s.supplierId || !isOrderable(s) || !supplierIds.has(s.supplierId)) continue
    if (!best || s.price < best.price) best = s
  }
  return best?.supplierId ?? null
}

/** The sources of a product that a line can be moved to (orderable, supplier still exists), one per supplier. */
export function reorderSourcesOf(product: Pick<Product, 'sources'>, supplierIds: ReadonlySet<string>): ProductSource[] {
  const seen = new Set<string>()
  const rows: ProductSource[] = []
  for (const s of product.sources ?? []) {
    if (!s.supplierId || !isOrderable(s) || !supplierIds.has(s.supplierId) || seen.has(s.supplierId)) continue
    seen.add(s.supplierId)
    rows.push(s)
  }
  return rows
}

/** What is still expected per order line (in the line's receiving unit), by order id; see `remainingByLine`. */
export type RemainingByOrder = ReadonlyMap<string, readonly number[]>

/**
 * Goods already on the way: the sum of `buyQty` of the product in sent / partly received orders. A part-delivered
 * order counts only the share still expected (`buyQty × remaining ÷ ordered count`, rule R-D21) when `remaining`
 * has its order: the delivered part is already on the shelf.
 */
export function onOrderOf(productId: string, orders: readonly PurchaseOrder[], remaining?: RemainingByOrder): number {
  let sum = 0
  for (const order of orders) {
    if (!ON_ORDER_STATUSES.includes(order.status)) continue
    const left = order.status === 'partially_received' ? remaining?.get(order._id) : undefined
    order.lines.forEach((line, i) => {
      if (line.productId !== productId) return
      const ordered = receivingUnitOf(line).count
      const rest = left?.[i]
      sum += rest === undefined || !(ordered > 0) ? line.buyQty : (line.buyQty * Math.min(rest, ordered)) / ordered
    })
  }
  return roundNoise(sum)
}

/**
 * The line as the event cards would order it at this supplier (plans 843 and 881: the supplier's purchase unit, else
 * the source's own pack fields; whole packs, at the pack price when it has one). Null without a supplier or a
 * quantity; the cost is null without a price there.
 */
function pricedAt(
  product: Product,
  supplierId: string | null,
  qty: number
): { pack: ReorderItem['pack']; cost: number | null } | null {
  if (!supplierId || !(qty > 0)) return null
  const priced = priceAtSupplier(
    {
      productId: product._id,
      name: product.nameHebrew,
      unit: product.baseUnit,
      netQty: qty,
      buyQty: qty,
      supplierId,
      recipeSupplierId: supplierId,
      movedFrom: null,
      lineCost: null,
      dishIds: [],
      status: 'ok'
    },
    new Map([[product._id, product]])
  )
  return { pack: priced.pack ?? null, cost: priced.lineCost }
}

/** The quantity rounded up to whole packs at this supplier (the quantity itself when it has no pack). */
function roundToPacks(product: Product, supplierId: string | null, qty: number): number {
  const pack = pricedAt(product, supplierId, qty)?.pack
  return roundNoise(pack ? pack.count * pack.size : qty)
}

export function buildReorderSuggestions(
  products: readonly Product[],
  onHand: readonly OnHandRow[],
  orders: readonly PurchaseOrder[],
  day: ParDay,
  now: number,
  supplierIds: ReadonlySet<string>,
  remaining?: RemainingByOrder
): ReorderSuggestions {
  const counted = new Map(onHand.map((r) => [r.productId, r]))
  const needed: ReorderLine[] = []
  const uncounted: ReorderLine[] = []
  const covered: ReorderLine[] = []
  for (const product of products) {
    const par = parFor(product.par, day)
    if (!(par > 0)) continue
    const row = counted.get(product._id)
    const onOrder = onOrderOf(product._id, orders, remaining)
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
      product,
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
  const amount = qty === null ? roundToPacks(line.product, supplierId, line.need) : qty
  const priced = source ? pricedAt(line.product, supplierId, amount) : null
  return {
    line,
    supplierId,
    qty: amount,
    typed: qty !== null,
    pack: priced?.pack ?? null,
    cost: priced?.cost ?? null,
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
      ...(withPrice && i.cost !== null ? { expectedPrice: roundNoise(i.cost) } : {})
    }))
}

/** The card's total and whether some line has no price. */
export function cardTotal(items: readonly ReorderItem[]): { total: number; partial: boolean } {
  const live = items.filter((i) => i.qty > 0)
  return { total: live.reduce((sum, i) => sum + (i.cost ?? 0), 0), partial: live.some((i) => i.cost === null) }
}

/** E.g. '2 ארגז': a unit key is translated, a pack name the supplier typed shows as typed; '' without a pack. */
export function packLabel(pack: ReorderItem['pack'], t: Translate): string {
  return pack ? `${pack.count} ${pack.unit ? unitLabel(pack.unit, t) : t('pack_default')}` : ''
}

function itemText(item: ReorderItem, t: Translate): string {
  const buy = formatQty(item.qty, item.line.unit)
  const pack = item.pack ? ` (${packLabel(item.pack, t)})` : ''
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
