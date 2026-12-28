import {
  buildReorderMessage,
  buildReorderSuggestions,
  chooseReorderSupplier,
  itemFor,
  onOrderOf,
  reorderOrderLines
} from './reorder-suggestions.util'
import type { Product } from '@models/product.model'
import type { PurchaseOrder } from '@models/purchase-order.model'

const NOW = Date.UTC(2026, 11, 7, 10, 0, 0)
const DAY = 86_400_000
const SUPPLIERS = new Set(['s1', 's2'])

function product(over: Partial<Product> = {}): Product {
  return {
    _id: 'p1',
    nameHebrew: 'קמח',
    baseUnit: 'kg',
    sources: [{ supplierId: 's1', price: 5 }],
    purchaseOptions: [],
    categories: [],
    yieldFactor: 1,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 0,
    par: { base: 10 },
    ...over
  }
}

function order(status: PurchaseOrder['status'], buyQty: number, productId = 'p1'): PurchaseOrder {
  return {
    _id: 'o' + status + buyQty,
    status,
    source: 'event',
    lines: [{ productId, name: 'x', unit: 'kg', buyQty }]
  } as unknown as PurchaseOrder
}

const t = (key: string): string =>
  ({
    reorder_message_title: 'הזמנה ל-{supplier}',
    order_msg_thanks: 'תודה!',
    pack_default: 'אריזה',
    unit_short_unit: 'יח׳'
  })[key] ?? key

function build(
  products: Product[],
  onHand: { productId: string; baseQuantity: number; countedAt: number }[],
  orders: PurchaseOrder[] = []
) {
  return buildReorderSuggestions(products, onHand, orders, 'all', NOW, SUPPLIERS)
}

describe('reorder-suggestions.util', () => {
  it('orders 3 kg missing in 1 kg bags for 13.20, not in a 25 kg sack for 100', () => {
    const flour = product({
      sources: [
        { supplierId: 's1', price: 4 },
        { supplierId: 's2', price: 4.4 }
      ],
      purchaseOptions: [
        { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['s1'] },
        { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['s2'] }
      ]
    })
    const [line] = build([flour], [{ productId: 'p1', baseQuantity: 7, countedAt: NOW }]).lines
    expect(line.supplierId).toBe('s2')
    expect(itemFor(line, line.supplierId, null).cost).toBeCloseTo(13.2, 9)
    // never counted: no quantity is known, so the price per unit decides
    expect(build([flour], []).lines[0].supplierId).toBe('s1')
  })

  it('suggests par minus on hand', () => {
    const { lines } = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    expect(lines).toHaveSize(1)
    expect(lines[0]).toEqual(jasmine.objectContaining({ par: 10, onHand: 4, onOrder: 0, need: 6, supplierId: 's1' }))
  })

  it('suggests nothing when on hand is at or above par', () => {
    for (const qty of [10, 12]) {
      const res = build([product()], [{ productId: 'p1', baseQuantity: qty, countedAt: NOW }])
      expect(res.lines).toHaveSize(0)
      expect(res.covered).toHaveSize(1)
    }
  })

  it('counts a sent order as on order', () => {
    const { lines } = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }], [order('sent', 2)])
    expect(lines[0]).toEqual(jasmine.objectContaining({ onOrder: 2, need: 4 }))
    expect(onOrderOf('p1', [order('partially_received', 3), order('sent', 1)])).toBe(4)
  })

  it('counts a part-delivered order only for what is still on its way (F-072, R-D21)', () => {
    const chicken = product({ par: { base: 25 }, sources: [{ supplierId: 's1', price: 36 }] })
    const onHand = [{ productId: 'p1', baseQuantity: 11.5, countedAt: NOW }]
    const partly = order('partially_received', 8)
    const remaining = new Map([[partly._id, [3]]])
    expect(onOrderOf('p1', [partly], remaining)).toBe(3)
    const { lines } = buildReorderSuggestions([chicken], onHand, [partly], 'all', NOW, SUPPLIERS, remaining)
    expect(lines[0]).toEqual(jasmine.objectContaining({ onOrder: 3, need: 10.5 }))
    expect(itemFor(lines[0], 's1', null).cost).toBe(378)
    // the same order not yet received: all of it is on the way
    const sentOrder = order('sent', 8)
    const sent = buildReorderSuggestions(
      [chicken],
      [{ productId: 'p1', baseQuantity: 7, countedAt: NOW }],
      [sentOrder],
      'all',
      NOW,
      SUPPLIERS,
      new Map([[sentOrder._id, [8]]])
    )
    expect(sent.lines[0]).toEqual(jasmine.objectContaining({ onOrder: 8, need: 10 }))
    // a closed order counts as 0 on order
    const closed = buildReorderSuggestions(
      [chicken],
      [{ productId: 'p1', baseQuantity: 11.5, countedAt: NOW }],
      [order('received', 8)],
      'all',
      NOW,
      SUPPLIERS,
      new Map()
    )
    expect(closed.lines[0].need).toBe(13.5)
  })

  it('scales a part-delivered order line with a pack by the share of packs still to come', () => {
    const o = {
      _id: 'op',
      status: 'partially_received',
      source: 'event',
      lines: [{ productId: 'p1', name: 'x', unit: 'kg', buyQty: 20, purchase: { unit: 'crate', count: 4 } }]
    } as unknown as PurchaseOrder
    expect(onOrderOf('p1', [o], new Map([['op', [1]]]))).toBe(5)
  })

  it('does not count a draft, cancelled or received order', () => {
    const orders = [order('draft', 5), order('cancelled', 5), order('received', 5)]
    expect(onOrderOf('p1', orders)).toBe(0)
    const { lines } = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }], orders)
    expect(lines[0].need).toBe(6)
  })

  it('lists an uncounted product as not counted and does not suggest it', () => {
    const { lines } = build([product()], [])
    expect(lines).toHaveSize(1)
    expect(lines[0]).toEqual(jasmine.objectContaining({ onHand: null, need: 0, countedAt: null }))
    expect(itemFor(lines[0], 's1', null).qty).toBe(0)
  })

  it('marks a count older than 7 days as stale', () => {
    const old = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW - 8 * DAY }])
    expect(old.lines[0].staleDays).toBe(8)
    const fresh = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW - 7 * DAY }])
    expect(fresh.lines[0].staleDays).toBeNull()
  })

  it('skips a product with no par', () => {
    const res = build([product({ par: undefined })], [])
    expect(res.lines).toHaveSize(0)
    expect(res.covered).toHaveSize(0)
  })

  it('rounds up to whole packs', () => {
    const packed = product({ sources: [{ supplierId: 's1', price: 5, packSize: 25, packUnit: 'שק' }] })
    const { lines } = build([packed], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    const item = itemFor(lines[0], 's1', null)
    expect(item.qty).toBe(25)
    expect(item.pack).toEqual({ count: 1, size: 25, unit: 'שק' })
    const more = itemFor({ ...lines[0], need: 26 }, 's1', null)
    expect(more.qty).toBe(50)
    expect(more.pack?.count).toBe(2)
  })

  it('tells a suggested quantity from a typed one', () => {
    const packed = product({ sources: [{ supplierId: 's1', price: 5, packSize: 25, packUnit: 'שק' }] })
    const { lines } = build([packed], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    expect(itemFor(lines[0], 's1', null)).toEqual(jasmine.objectContaining({ qty: 25, typed: false }))
    expect(itemFor(lines[0], 's1', 7)).toEqual(jasmine.objectContaining({ qty: 7, typed: true }))
  })

  it('rounds to the supplier purchase unit, as the event cards do, and prices the whole pack', () => {
    const sacks = product({
      purchaseOptions: [
        { unitSymbol: 'שק', uom: 'kg', conversionRate: 25, supplierIds: ['s1'], priceOverride: 100 }
      ] as Product['purchaseOptions']
    })
    const { lines } = build([sacks], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    const item = itemFor(lines[0], 's1', null)
    expect(item.qty).toBe(25)
    expect(item.pack).toEqual({ count: 1, size: 25, unit: 'שק' })
    expect(item.cost).toBe(100)
    expect(reorderOrderLines([item], true)[0]).toEqual(
      jasmine.objectContaining({ buyQty: 25, purchase: { unit: 'שק', count: 1 }, expectedPrice: 100 })
    )
    expect(buildReorderMessage('ירקות', '2026-12-08', [item], t)).toContain('(1 שק)')
  })

  it('translates a pack named by a unit key', () => {
    const packed = product({ sources: [{ supplierId: 's1', price: 5, packSize: 12, packUnit: 'unit' }] })
    const { lines } = build([packed], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    expect(buildReorderMessage('ירקות', '2026-12-08', [itemFor(lines[0], 's1', null)], t)).toContain('(1 יח׳)')
  })

  it('takes the cheapest priced source whose supplier exists', () => {
    const p = product({
      sources: [
        { supplierId: 's1', price: 5 },
        { supplierId: 's2', price: 3 },
        { supplierId: 'gone', price: 1 },
        { supplierId: 's2', price: 0 }
      ]
    })
    expect(chooseReorderSupplier(p, SUPPLIERS)).toBe('s2')
    const tie = product({
      sources: [
        { supplierId: 's2', price: 3 },
        { supplierId: 's1', price: 3 }
      ]
    })
    expect(chooseReorderSupplier(tie, SUPPLIERS)).toBe('s2')
  })

  it('puts a product with no priced source in the no-supplier group', () => {
    const p = product({
      sources: [
        { supplierId: 's1', price: 0 },
        { supplierId: 'gone', price: 4 }
      ]
    })
    expect(chooseReorderSupplier(p, SUPPLIERS)).toBeNull()
    const { lines } = build([p], [{ productId: 'p1', baseQuantity: 1, countedAt: NOW }])
    expect(lines[0].supplierId).toBeNull()
  })

  it('drops a line whose manual quantity is 0', () => {
    const { lines } = build([product()], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    const zero = itemFor(lines[0], 's1', 0)
    expect(reorderOrderLines([zero], true)).toEqual([])
    expect(buildReorderMessage('ירקות', '2026-12-08', [zero], t)).not.toContain('קמח')
  })

  it('builds the message without par, stock or prices', () => {
    const packed = product({ sources: [{ supplierId: 's1', price: 5, packSize: 25, packUnit: 'שק' }] })
    const { lines } = build([packed], [{ productId: 'p1', baseQuantity: 4, countedAt: NOW }])
    const item = itemFor(lines[0], 's1', null)
    const text = buildReorderMessage('ירקות כהן', '2026-12-08', [item], t)
    expect(text).toContain('הזמנה ל-ירקות כהן · 08.12.2026')
    expect(text).toContain('קמח – 25')
    expect(text).toContain('(1 שק)')
    expect(text).toContain('תודה!')
    expect(text).not.toMatch(/₪|10|expectedPrice/)
    const saved = reorderOrderLines([item], false)
    expect(saved[0]).toEqual({
      productId: 'p1',
      name: 'קמח',
      unit: 'kg',
      buyQty: 25,
      purchase: { unit: 'שק', count: 1 }
    })
    expect(reorderOrderLines([item], true)[0].expectedPrice).toBe(5 * 25)
  })

  it("staff get the owner's cards (plan 1028)", () => {
    const owned = [
      product({
        sources: [
          { supplierId: 's1', price: 7 },
          { supplierId: 's2', price: 5, packSize: 25, packUnit: 'שק', packPrice: 40 }
        ]
      }),
      product({
        _id: 'p2',
        nameHebrew: 'שמן',
        sources: [
          { supplierId: 'gone', price: 1 },
          { supplierId: 's1', price: 3 }
        ],
        purchaseOptions: [{ unitSymbol: 'box', conversionRate: 4, uom: 'kg', priceOverride: 10 }]
      })
    ]
    // As the server sends them to staff: suppliers cheapest first, no price keys.
    const staff = owned.map((p) => ({
      ...p,
      sources: [...p.sources]
        .sort((a, b) => a.price - b.price)
        .map(({ price: _price, packPrice: _pack, ...rest }) => rest as Product['sources'][number]),
      purchaseOptions: p.purchaseOptions.map(({ priceOverride: _override, ...rest }) => rest)
    }))
    const onHand = [
      { productId: 'p1', baseQuantity: 4, countedAt: NOW },
      { productId: 'p2', baseQuantity: 5, countedAt: NOW }
    ]
    const cardsOf = (products: Product[]) =>
      build(products, onHand).lines.map((line) => itemFor(line, line.supplierId, null))
    const seen = (items: ReturnType<typeof cardsOf>) =>
      items.map((i) => ({ id: i.line.productId, supplierId: i.supplierId, qty: i.qty, pack: i.pack }))

    expect(seen(cardsOf(staff))).toEqual(seen(cardsOf(owned)))
    expect(seen(cardsOf(staff))).toEqual([
      { id: 'p1', supplierId: 's2', qty: 25, pack: { count: 1, size: 25, unit: 'שק' } },
      { id: 'p2', supplierId: 's1', qty: 8, pack: { count: 2, size: 4, unit: 'box' } }
    ])
    expect(cardsOf(staff).map((i) => i.cost)).toEqual([null, null])
  })

  it('staff cannot weigh whole packs: without prices the supplier is the lowest per unit, for any quantity', () => {
    const p1 = product({
      sources: [
        { supplierId: 's1', price: 7 },
        { supplierId: 's2', price: 5, packSize: 25, packUnit: 'שק' }
      ]
    })
    const hidden = { ...p1, sources: [{ supplierId: 's2' }, { supplierId: 's1' }] as Product['sources'] }
    const existing = new Set(['s1', 's2'])
    // 6 kg: 42 at s1, a 125 sack at s2.
    expect(chooseReorderSupplier(p1, existing, 6)).toBe('s1')
    expect(chooseReorderSupplier(hidden, existing, 6)).toBe('s2')
  })
})
