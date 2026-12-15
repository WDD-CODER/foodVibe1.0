import type { RawLine } from '../engine/event-plan.types'
import type { SupplierOrderCard } from './supplier-orders.util'
import {
  buildUpdateMessage,
  changeText,
  diffOrderLines,
  orderFromCard,
  orderLinesFromCard,
  sentLinesOf,
  withCardLines
} from './purchase-orders.util'
import type { PurchaseOrder } from '@models/purchase-order.model'

const RLM = '‏'
const TEXTS: Record<string, string> = {
  kg: 'ק"ג',
  unit_short_unit: "יח'",
  order_msg_title: 'הזמנה – {business}',
  order_msg_event: 'לאירוע: {event}',
  order_msg_thanks: 'תודה!',
  purchase_order_update_title: 'עדכון להזמנה',
  purchase_order_change_added: 'נוסף: {name}',
  purchase_order_change_removed: 'הוסר: {name}',
  purchase_order_change_qty: '{name}: מ-{from} ל-{to}'
}
const t = (key: string): string => TEXTS[key] ?? key

function line(over: Partial<RawLine> = {}): RawLine {
  return {
    productId: 'tomato',
    name: 'עגבנייה',
    unit: 'kg',
    netQty: 10,
    buyQty: 10,
    supplierId: 'veg',
    recipeSupplierId: 'veg',
    movedFrom: null,
    lineCost: 50,
    dishIds: [],
    status: 'ok',
    ...over
  }
}

function card(lines: RawLine[], over: Partial<SupplierOrderCard> = {}): SupplierOrderCard {
  return {
    supplierId: 'veg',
    name: 'ירקן',
    phone: '052-7654321',
    lines,
    total: lines.reduce((s, l) => s + (l.lineCost ?? 0), 0),
    partial: lines.some((l) => l.lineCost == null),
    ...over
  }
}

const EVENT = { _id: 'evt1', eventDate: '2026-11-20' }

describe('purchase-orders.util', () => {
  it('builds a draft order from a card', () => {
    const order = orderFromCard(
      card([line({ purchase: { unit: 'box', count: 2 } }), line({ productId: 'oil', name: 'שמן', lineCost: 20 })]),
      EVENT
    )
    expect(order).toEqual({
      supplierId: 'veg',
      supplierName: 'ירקן',
      eventIds: ['evt1'],
      source: 'event',
      status: 'draft',
      deliveryDate: '2026-11-20',
      lines: [
        {
          productId: 'tomato',
          name: 'עגבנייה',
          unit: 'kg',
          buyQty: 10,
          purchase: { unit: 'box', count: 2 },
          expectedPrice: 50
        },
        { productId: 'oil', name: 'שמן', unit: 'kg', buyQty: 10, expectedPrice: 20 }
      ],
      expectedTotal: 70,
      sendCount: 0
    })
  })

  it('gives no order for the "no supplier" card and no total for a partial card', () => {
    expect(orderFromCard(card([line()], { supplierId: null }), EVENT)).toBeNull()
    const partial = orderFromCard(card([line({ lineCost: null })]), { _id: 'e', eventDate: '' })
    expect(partial?.expectedTotal).toBeUndefined()
    expect(partial?.deliveryDate).toBeUndefined()
    expect(partial?.lines[0].expectedPrice).toBeUndefined()
  })

  it('same lines = unchanged', () => {
    const lines = sentLinesOf(orderLinesFromCard(card([line(), line({ productId: 'oil', name: 'שמן' })])))
    expect(diffOrderLines(lines, [...lines].reverse())).toEqual([])
  })

  it('finds a quantity change, and a purchase count change', () => {
    const sent = sentLinesOf(orderLinesFromCard(card([line()])))
    const now = sentLinesOf(orderLinesFromCard(card([line({ buyQty: 15 })])))
    expect(diffOrderLines(sent, now)).toEqual([{ kind: 'qty', name: 'עגבנייה', unit: 'kg', fromQty: 10, toQty: 15 }])
    const boxed = (count: number) => sentLinesOf(orderLinesFromCard(card([line({ purchase: { unit: 'box', count } })])))
    expect(diffOrderLines(boxed(2), boxed(3)).map((c) => c.kind)).toEqual(['qty'])
    expect(changeText(diffOrderLines(sent, now)[0], t)).toBe('עגבנייה: מ-10 ק"ג ל-15 ק"ג')
  })

  it('finds an added line', () => {
    const sent = orderLinesFromCard(card([line()]))
    const now = orderLinesFromCard(card([line(), line({ productId: 'oil', name: 'שמן' })]))
    const changes = diffOrderLines(sent, now)
    expect(changes).toEqual([{ kind: 'added', name: 'שמן' }])
    expect(changeText(changes[0], t)).toBe('נוסף: שמן')
  })

  it('finds a removed line', () => {
    const sent = orderLinesFromCard(card([line(), line({ productId: 'oil', name: 'שמן' })]))
    const now = orderLinesFromCard(card([line()]))
    const changes = diffOrderLines(sent, now)
    expect(changes).toEqual([{ kind: 'removed', name: 'שמן' }])
    expect(changeText(changes[0], t)).toBe('הוסר: שמן')
  })

  it('a change of price only is NOT a change', () => {
    const sent = orderLinesFromCard(card([line({ lineCost: 50 })]))
    const now = orderLinesFromCard(card([line({ lineCost: 90 })]))
    expect(diffOrderLines(sent, now)).toEqual([])
    expect(diffOrderLines(sentLinesOf(sent), now)).toEqual([])
  })

  it('matches a line without product by name', () => {
    const sent = orderLinesFromCard(card([line({ productId: null, name: 'נענע' })]))
    expect(diffOrderLines(sent, orderLinesFromCard(card([line({ productId: null, name: 'נענע' })])))).toEqual([])
    const renamed = diffOrderLines(sent, orderLinesFromCard(card([line({ productId: null, name: 'בזיליקום' })])))
    expect(renamed).toEqual([
      { kind: 'added', name: 'בזיליקום' },
      { kind: 'removed', name: 'נענע' }
    ])
  })

  it('sets a stored order to the card as it is now and keeps its status and send fields', () => {
    const stored = {
      ...(orderFromCard(card([line()]), EVENT) as PurchaseOrder),
      _id: 'o1',
      status: 'sent',
      sentAt: 5,
      sendCount: 1
    } as PurchaseOrder
    const next = withCardLines(stored, card([line({ buyQty: 12, lineCost: null })]))
    expect(next).toEqual(jasmine.objectContaining({ _id: 'o1', status: 'sent', sentAt: 5, sendCount: 1 }))
    expect(next.lines).toEqual([{ productId: 'tomato', name: 'עגבנייה', unit: 'kg', buyQty: 12 }])
    expect(next.expectedTotal).toBeUndefined()
  })

  it('builds the update message text', () => {
    const now = card([line({ buyQty: 15 })])
    const changes = diffOrderLines(orderLinesFromCard(card([line()])), orderLinesFromCard(now))
    const text = buildUpdateMessage({ business: 'מטבח', eventName: 'חתונה', eventDate: '2026-11-20' }, now, changes, t)
    expect(text).toBe(
      `${RLM}עדכון להזמנה · חתונה · 20.11.2026\n\n` +
        `${RLM}עגבנייה: מ-10 ק"ג ל-15 ק"ג\n\n` +
        `${RLM}הזמנה – מטבח\n${RLM}לאירוע: חתונה · 20.11.2026\n\n${RLM}עגבנייה – 15 ק"ג\n\n${RLM}תודה!`
    )
    expect(text.startsWith(RLM + 'עדכון להזמנה')).toBeTrue()
  })
})
