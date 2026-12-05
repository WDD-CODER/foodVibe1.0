import type { RawLine } from 'src/app/core/engine/event-plan.types'
import type { SupplierOrderCard } from './supplier-orders.util'
import { buildUpdateMessage, changeText, diffOrderLines, orderFromCard, snapshotLine } from './purchase-orders.util'

const TEXTS: Record<string, string> = {
  purchase_order_update_title: 'עדכון להזמנה',
  purchase_order_change_added: 'נוסף: {name}',
  purchase_order_change_removed: 'הוסר: {name}',
  purchase_order_change_qty: '{name}: מ-{from} ל-{to}',
  order_msg_title: 'הזמנה – {business}',
  order_msg_event: 'לאירוע: {event}',
  order_msg_thanks: 'תודה!',
  kg: 'ק"ג'
}
const t = (key: string): string => TEXTS[key] ?? key

const raw = (over: Partial<RawLine> = {}): RawLine => ({
  productId: 'p1',
  name: 'עגבנייה',
  unit: 'kg',
  netQty: 4,
  buyQty: 4,
  supplierId: 's1',
  recipeSupplierId: 's1',
  movedFrom: null,
  lineCost: 40,
  dishIds: [],
  status: 'ok',
  ...over
})
const card = (lines: RawLine[]): SupplierOrderCard => ({
  supplierId: 's1',
  name: 'ירקן',
  phone: null,
  lines,
  total: lines.reduce((s, l) => s + (l.lineCost ?? 0), 0),
  partial: false
})

describe('purchase-orders.util', () => {
  it('builds a draft order from a card', () => {
    const order = orderFromCard(
      card([raw({ purchase: { unit: 'crate', count: 2 } })]),
      { _id: 'e1', eventDate: '2026-11-20' },
      true
    )
    expect(order).toEqual({
      supplierId: 's1',
      supplierName: 'ירקן',
      eventIds: ['e1'],
      source: 'event',
      status: 'draft',
      deliveryDate: '2026-11-20',
      lines: [
        {
          productId: 'p1',
          name: 'עגבנייה',
          unit: 'kg',
          buyQty: 4,
          purchase: { unit: 'crate', count: 2 },
          expectedPrice: 40
        }
      ],
      expectedTotal: 40,
      sendCount: 0
    })
  })

  it('leaves the prices out for staff', () => {
    const order = orderFromCard(card([raw()]), { _id: 'e1' }, false)
    expect(order.expectedTotal).toBeUndefined()
    expect(order.lines[0].expectedPrice).toBeUndefined()
    expect(order.deliveryDate).toBeUndefined()
  })

  it('same lines are unchanged', () => {
    const sent = [snapshotLine(raw())]
    expect(diffOrderLines(sent, [raw()])).toEqual([])
  })

  it('a quantity change is reported with both lines', () => {
    const changes = diffOrderLines([snapshotLine(raw())], [raw({ buyQty: 6 })])
    expect(changes.length).toBe(1)
    expect(changes[0].kind).toBe('qty')
    expect(changeText(changes[0], t)).toBe('עגבנייה: מ-4 ק"ג ל-6 ק"ג')
  })

  it('an added line and a removed line are reported', () => {
    const sent = [snapshotLine(raw()), snapshotLine(raw({ productId: 'p2', name: 'בצל' }))]
    const changes = diffOrderLines(sent, [raw(), raw({ productId: 'p3', name: 'שום' })])
    expect(changes.map((c) => changeText(c, t))).toEqual(['נוסף: שום', 'הוסר: בצל'])
  })

  it('a change of price only is NOT a change', () => {
    expect(diffOrderLines([snapshotLine(raw({ lineCost: 40 }))], [raw({ lineCost: 99 })])).toEqual([])
  })

  it('a line without a product is matched by name', () => {
    const free = raw({ productId: null, name: 'מגש' })
    expect(diffOrderLines([snapshotLine(free)], [free])).toEqual([])
    const changes = diffOrderLines([snapshotLine(free)], [{ ...free, buyQty: 9 }])
    expect(changes.map((c) => c.kind)).toEqual(['qty'])
  })

  it('a change of the purchase count alone is a change', () => {
    const a = raw({ purchase: { unit: 'crate', count: 2 } })
    const b = raw({ purchase: { unit: 'crate', count: 3 } })
    expect(diffOrderLines([snapshotLine(a)], [b]).length).toBe(1)
  })

  it('the update message starts with the update title, then the changes, then the full order', () => {
    const current = card([raw({ buyQty: 6 })])
    const changes = diffOrderLines([snapshotLine(raw())], current.lines)
    const text = buildUpdateMessage(
      { business: 'מטבח', eventName: 'חתונה', eventDate: '2026-11-20' },
      current,
      changes,
      t
    )
    const lines = text.split('\n')
    expect(lines[0]).toBe('‏עדכון להזמנה · חתונה · 20.11.2026')
    expect(text).toContain('‏עגבנייה: מ-4 ק"ג ל-6 ק"ג')
    expect(text).toContain('‏הזמנה – מטבח')
    expect(text).toContain('‏עגבנייה – 6 ק"ג')
  })
})
