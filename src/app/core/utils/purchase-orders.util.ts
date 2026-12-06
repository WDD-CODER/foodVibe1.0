import { formatQty } from '../engine/rounding'
import type {
  NewPurchaseOrder,
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderSentLine
} from '@models/purchase-order.model'
import {
  buildOrderMessage,
  formatDate,
  unitLabel,
  type OrderHeader,
  type SupplierOrderCard
} from './supplier-orders.util'

/**
 * Plan 845 — a supplier card as a saved order, and what changed between the lines sent to the supplier and the lines
 * the event needs now. Pure; the supplier-orders dialog saves and sends.
 */

type Translate = (key: string) => string

/** One difference between the sent order and the order now. Quantities only: a price change is never one. */
export type OrderChange =
  | { kind: 'added'; name: string }
  | { kind: 'removed'; name: string }
  | { kind: 'qty'; name: string; unit: string; fromQty: number; toQty: number }

/** Quantities closer than this are the same (float noise of the engine). */
const EPSILON = 1e-6

/** The card's lines as order lines: what to buy, how much and (when known) what the line is expected to cost. */
export function orderLinesFromCard(card: SupplierOrderCard): PurchaseOrderLine[] {
  return card.lines
    .filter((l) => l.buyQty > 0)
    .map((l) => ({
      productId: l.productId,
      name: l.name,
      unit: l.unit,
      buyQty: l.buyQty,
      ...(l.purchase && l.purchase.count > 0 ? { purchase: { unit: l.purchase.unit, count: l.purchase.count } } : {}),
      ...(typeof l.lineCost === 'number' && l.lineCost >= 0 ? { expectedPrice: l.lineCost } : {})
    }))
}

/** The lines without their prices: the snapshot kept as "what was sent". */
export function sentLinesOf(lines: readonly PurchaseOrderLine[]): PurchaseOrderSentLine[] {
  return lines.map((line) => {
    const { expectedPrice: _price, ...rest } = line
    void _price
    return rest
  })
}

/** `YYYY-MM-DD` from the event's date, or undefined when it is not a date. */
function deliveryDateOf(eventDate: string | undefined): string | undefined {
  const match = /^\d{4}-\d{2}-\d{2}/.exec(eventDate ?? '')
  return match ? match[0] : undefined
}

/** A new draft order for this event from a supplier card (null on the "no supplier" card or a card with no line). */
export function orderFromCard(
  card: SupplierOrderCard,
  event: { _id: string; eventDate?: string }
): NewPurchaseOrder | null {
  const lines = orderLinesFromCard(card)
  if (!card.supplierId || lines.length === 0) return null
  const deliveryDate = deliveryDateOf(event.eventDate)
  return {
    supplierId: card.supplierId,
    supplierName: card.name,
    eventIds: [event._id],
    source: 'event',
    status: 'draft',
    ...(deliveryDate ? { deliveryDate } : {}),
    lines,
    ...(card.partial ? {} : { expectedTotal: card.total }),
    sendCount: 0
  }
}

/** A stored order with its lines and prices set to the card as it is now (status and send fields unchanged). */
export function withCardLines(order: PurchaseOrder, card: SupplierOrderCard): PurchaseOrder {
  const { expectedTotal: _total, ...rest } = order
  void _total
  return {
    ...rest,
    supplierName: card.name,
    lines: orderLinesFromCard(card),
    ...(card.partial ? {} : { expectedTotal: card.total })
  }
}

const keyOf = (line: PurchaseOrderSentLine): string => (line.productId ? 'p:' + line.productId : 'n:' + line.name)
const differs = (a: number | undefined, b: number | undefined): boolean => Math.abs((a ?? 0) - (b ?? 0)) > EPSILON

/**
 * What changed from the lines sent to the lines now, by product (or by name when a line has no product):
 * added lines, removed lines and lines whose quantity or purchase count changed. Prices are not compared.
 */
export function diffOrderLines(
  sent: readonly PurchaseOrderSentLine[],
  current: readonly PurchaseOrderSentLine[]
): OrderChange[] {
  const before = new Map(sent.map((l) => [keyOf(l), l] as const))
  const after = new Map(current.map((l) => [keyOf(l), l] as const))
  const changes: OrderChange[] = []
  for (const [key, now] of after) {
    const was = before.get(key)
    if (!was) {
      changes.push({ kind: 'added', name: now.name })
    } else if (differs(was.buyQty, now.buyQty) || differs(was.purchase?.count, now.purchase?.count)) {
      changes.push({ kind: 'qty', name: now.name, unit: now.unit, fromQty: was.buyQty, toQty: now.buyQty })
    }
  }
  for (const [key, was] of before) if (!after.has(key)) changes.push({ kind: 'removed', name: was.name })
  return changes
}

function qtyText(qty: number, unit: string, t: Translate): string {
  const f = formatQty(qty, unit)
  return `${f.qty} ${unitLabel(f.unit, t)}`
}

/** One change as the card and the update message show it. */
export function changeText(change: OrderChange, t: Translate): string {
  if (change.kind === 'added') return t('purchase_order_change_added').replace('{name}', change.name)
  if (change.kind === 'removed') return t('purchase_order_change_removed').replace('{name}', change.name)
  return t('purchase_order_change_qty')
    .replace('{name}', change.name)
    .replace('{from}', qtyText(change.fromQty, change.unit, t))
    .replace('{to}', qtyText(change.toQty, change.unit, t))
}

/** A send time as `dd.mm.yyyy HH:MM` in the browser's time zone. */
export function sentAtLabel(ms: number): string {
  const d = new Date(ms)
  const two = (n: number): string => String(n).padStart(2, '0')
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** Right-to-left mark, as in the order message. */
const RLM = '‏'

/** The update to a sent order: «עדכון להזמנה» with the event, the change list, then the full order as it is now. */
export function buildUpdateMessage(
  header: OrderHeader,
  card: SupplierOrderCard,
  changes: readonly OrderChange[],
  t: Translate
): string {
  const date = formatDate(header.eventDate)
  const title = [t('purchase_order_update_title'), header.eventName, date].filter((s) => s !== '').join(' · ')
  return [RLM + title, changes.map((c) => RLM + changeText(c, t)).join('\n'), buildOrderMessage(header, card, t)].join(
    '\n\n'
  )
}
