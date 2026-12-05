import { formatQty } from '../engine/rounding'
import type { NewPurchaseOrder, PurchaseOrderLine, PurchaseOrderSentLine } from '@models/purchase-order.model'
import {
  buildOrderMessage,
  formatDate,
  unitLabel,
  type OrderHeader,
  type SupplierOrderCard
} from './supplier-orders.util'

/** Plan 845 — the pure logic of a saved supplier order: card → order, what changed since it was sent, the update text. */

type Translate = (key: string) => string

/** The part of a line the comparison reads; a card's `RawLine` and a saved line both fit. */
export interface OrderLineLike {
  productId: string | null
  name: string
  unit: string
  buyQty: number
  purchase?: { unit: string; count: number }
}

export interface OrderChange {
  kind: 'added' | 'removed' | 'qty'
  name: string
  /** The line as sent (removed, qty). */
  from?: OrderLineLike
  /** The line as it is now (added, qty). */
  to?: OrderLineLike
}

const RLM = '‏'
const round = (n: number): number => Math.round(n * 1e6) / 1e6
const keyOf = (line: OrderLineLike): string => (line.productId ? `p:${line.productId}` : `n:${line.name}`)

/** The line without its price: what is kept as "sent". */
export function snapshotLine(line: OrderLineLike): PurchaseOrderSentLine {
  return {
    productId: line.productId,
    name: line.name.slice(0, 200),
    unit: line.unit,
    buyQty: line.buyQty,
    ...(line.purchase ? { purchase: { unit: line.purchase.unit, count: line.purchase.count } } : {})
  }
}

/** The card's lines as order lines. Prices are copied only when `withPrices` (the owner). */
export function orderLinesFromCard(card: SupplierOrderCard, withPrices: boolean): PurchaseOrderLine[] {
  return card.lines
    .filter((l) => l.buyQty > 0)
    .map((l) => ({
      ...snapshotLine(l),
      ...(withPrices && l.lineCost != null ? { expectedPrice: l.lineCost } : {})
    }))
}

/** A new draft order for a supplier card of an event. Needs a card with a supplier. */
export function orderFromCard(
  card: SupplierOrderCard,
  event: { _id: string; eventDate?: string },
  withPrices: boolean
): NewPurchaseOrder {
  const date = /^\d{4}-\d{2}-\d{2}/.exec(event.eventDate ?? '')?.[0]
  return {
    supplierId: card.supplierId ?? '',
    supplierName: card.name.slice(0, 200),
    eventIds: [event._id],
    source: 'event',
    status: 'draft',
    ...(date ? { deliveryDate: date } : {}),
    lines: orderLinesFromCard(card, withPrices),
    ...(withPrices && card.total > 0 ? { expectedTotal: card.total } : {}),
    sendCount: 0
  }
}

/** What differs between the lines as sent and the lines now: quantity only (a price change is not a change). */
export function diffOrderLines(sent: readonly OrderLineLike[], current: readonly OrderLineLike[]): OrderChange[] {
  const before = new Map(sent.map((l) => [keyOf(l), l]))
  const now = new Map(current.map((l) => [keyOf(l), l]))
  const changes: OrderChange[] = []
  for (const [key, line] of now) {
    const old = before.get(key)
    if (!old) changes.push({ kind: 'added', name: line.name, to: line })
    else if (
      round(old.buyQty) !== round(line.buyQty) ||
      round(old.purchase?.count ?? 0) !== round(line.purchase?.count ?? 0)
    )
      changes.push({ kind: 'qty', name: line.name, from: old, to: line })
  }
  for (const [key, line] of before) if (!now.has(key)) changes.push({ kind: 'removed', name: line.name, from: line })
  return changes
}

/** "2.5 ק"ג (2 ארגז)": a line's amount as the screen shows it. */
export function lineQtyText(line: OrderLineLike, t: Translate): string {
  const buy = formatQty(line.buyQty, line.unit)
  let text = `${buy.qty} ${unitLabel(buy.unit, t)}`
  if (line.purchase) {
    const p = formatQty(line.purchase.count, line.purchase.unit)
    text += ` (${p.qty} ${unitLabel(p.unit, t)})`
  }
  return text
}

/** One change as a short Hebrew line. */
export function changeText(change: OrderChange, t: Translate): string {
  if (change.kind === 'added') return t('purchase_order_change_added').replace('{name}', change.name)
  if (change.kind === 'removed') return t('purchase_order_change_removed').replace('{name}', change.name)
  return t('purchase_order_change_qty')
    .replace('{name}', change.name)
    .replace('{from}', change.from ? lineQtyText(change.from, t) : '')
    .replace('{to}', change.to ? lineQtyText(change.to, t) : '')
}

/** The update message: «עדכון להזמנה» + event, the changes, then the full current order. */
export function buildUpdateMessage(
  header: OrderHeader,
  card: SupplierOrderCard,
  changes: readonly OrderChange[],
  t: Translate
): string {
  const date = formatDate(header.eventDate)
  const event = date ? `${header.eventName} · ${date}` : header.eventName
  return [
    RLM + t('purchase_order_update_title') + ' · ' + event,
    changes.map((c) => RLM + changeText(c, t)).join('\n'),
    buildOrderMessage(header, card, t)
  ]
    .filter((part) => part !== '')
    .join('\n\n')
}

/** dd.mm.yyyy hh:mm of a time stamp, in the browser's time zone. */
export function formatSentAt(ms: number): string {
  const d = new Date(ms)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`
}
