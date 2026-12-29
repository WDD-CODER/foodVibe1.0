import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import type { EventPlan, PrepLine, RawLine } from './event-plan.types'
import { changedSinceSent, lineKey, mergePrep, mergePurchases, snapshotLines, type MergedEntry } from './merged-plan'

const SUPPLIERS = new Map<string, Supplier>([
  ['s1', { _id: 's1', nameHebrew: 'ירקות', phone: '0501234567' } as Supplier],
  ['s2', { _id: 's2', nameHebrew: 'שוק', phone: '' } as Supplier]
])
const PRODUCTS = new Map<string, Product>()

function raw(partial: Partial<RawLine>): RawLine {
  return {
    productId: 'p1',
    name: 'עגבניה',
    unit: 'kg',
    netQty: 5,
    buyQty: 5,
    supplierId: 's1',
    recipeSupplierId: 's1',
    movedFrom: null,
    lineCost: null,
    dishIds: [],
    status: 'ok',
    ...partial
  }
}

function prep(partial: Partial<PrepLine>): PrepLine {
  return {
    prepId: 'r1',
    name: 'רוטב',
    qty: 2,
    unit: 'kg',
    dishId: 'd1',
    station: '',
    category: '',
    source: 'prep',
    ...partial
  }
}

function plan(rawLines: RawLine[], prepLines: PrepLine[] = []): EventPlan {
  return { rawLines, prepLines, dishCosts: [], eventFoodCost: 0, partial: false, missing: [], errors: [] }
}

function entry(id: string, p: EventPlan): MergedEntry {
  return { eventId: id, eventName: `אירוע ${id}`, plan: p }
}

const merge = (entries: MergedEntry[]) => mergePurchases(entries, PRODUCTS, SUPPLIERS)

describe('mergePurchases packs rounded once (plan 930)', () => {
  const product = (id: string, base: string, price: number, pack: { symbol: string; size: number; price?: number }) =>
    ({
      _id: id,
      baseUnit: base,
      sources: [{ supplierId: 's1', price }],
      purchaseOptions: [{ unitSymbol: pack.symbol, conversionRate: pack.size, uom: base, priceOverride: pack.price }]
    }) as unknown as Product
  const mergeWith = (p: Product, qtys: number[]) =>
    mergePurchases(
      qtys.map((q, i) => entry(`e${i}`, plan([raw({ productId: p._id, unit: p.baseUnit, buyQty: q, netQty: q })]))),
      new Map([[p._id, p]]),
      SUPPLIERS
    ).cards[0].lines

  it('counts 41.25 + 16.5 L of cream as 5 cartons at 1,080, and keeps the shares', () => {
    const lines = mergeWith(product('c', 'liter', 18, { symbol: 'carton', size: 12, price: 216 }), [41.25, 16.5])
    expect(lines.length).toBe(1)
    expect(lines[0].buyQty).toBe(57.75)
    expect(lines[0].pack?.count).toBe(5)
    expect(lines[0].purchase?.count).toBe(5)
    expect(lines[0].lineCost).toBe(1080)
    expect(lines[0].perEvent.map((s) => s.qty)).toEqual([41.25, 16.5])
  })

  it('counts 363 + 132 eggs as 17 trays', () => {
    const lines = mergeWith(product('e', 'unit', 1, { symbol: 'tray', size: 30 }), [363, 132])
    expect(lines[0].pack?.count).toBe(17)
    expect(lines[0].lineCost).toBe(510)
  })

  it('leaves a merged line with no pack unchanged', () => {
    const lines = mergeWith(
      {
        _id: 'p1',
        baseUnit: 'kg',
        sources: [{ supplierId: 's1', price: 2 }],
        purchaseOptions: []
      } as unknown as Product,
      [3, 4]
    )
    expect(lines[0].pack).toBeUndefined()
    expect(lines[0].buyQty).toBe(7)
    expect(lines[0].lineCost).toBe(14)
  })

  it('still rounds once after the stock offset', () => {
    const p = product('c', 'liter', 18, { symbol: 'carton', size: 12, price: 216 })
    const { cards } = mergePurchases(
      [
        entry('a', plan([raw({ productId: 'c', unit: 'liter', buyQty: 41.25 })])),
        entry('b', plan([raw({ productId: 'c', unit: 'liter', buyQty: 16.5 })]))
      ],
      new Map([['c', p]]),
      SUPPLIERS,
      (k) => k,
      { onHand: [{ productId: 'c', baseQuantity: 20, countedAt: 1000 }], now: 1000 }
    )
    expect(cards[0].lines[0].buyQty).toBe(37.75)
    expect(cards[0].lines[0].pack?.count).toBe(4)
  })
})

describe('mergePurchases money and stock per line (plan 940)', () => {
  const crate = {
    _id: 'tom',
    baseUnit: 'kg',
    sources: [{ supplierId: 's1', price: 6.545454 }],
    purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 11, uom: 'kg', priceOverride: 72 }]
  } as unknown as Product
  const products = new Map<string, Product>([['tom', crate]])
  const tomato = (qty: number): RawLine =>
    raw({
      productId: 'tom',
      buyQty: qty,
      netQty: qty,
      lineCost: (qty / 11) * 72,
      pack: { unit: 'ארגז', size: 11, count: Math.ceil(qty / 11) } as RawLine['pack'],
      purchase: { unit: 'ארגז', count: Math.ceil(qty / 11) } as RawLine['purchase']
    })

  it('merges tomatoes 44 + 22 into 6 crates at 432 and the card total is the sum of its lines', () => {
    const { cards } = mergePurchases(
      [
        entry('a', plan([tomato(44), raw({ productId: 'pot', name: 'תפוא', buyQty: 10, lineCost: 50 })])),
        entry('b', plan([tomato(22), raw({ productId: 'pot', name: 'תפוא', buyQty: 14, lineCost: 70 })]))
      ],
      products,
      SUPPLIERS
    )
    const tom = cards[0].lines.find((l) => l.productId === 'tom')!
    const pot = cards[0].lines.find((l) => l.productId === 'pot')!
    expect(tom.buyQty).toBe(66)
    expect(tom.purchase?.count).toBe(6)
    expect(tom.lineCost).toBeCloseTo(432, 2)
    expect(pot.buyQty).toBe(24)
    expect(pot.lineCost).toBe(120)
    expect(cards[0].total).toBeCloseTo(552, 2)
  })

  it('keeps the stock result: covered line costs 0 and shows the real stock; a second line gets what is left', () => {
    const entries = [
      entry('a', plan([raw({ productId: 'oil', name: 'שמן', unit: 'l', buyQty: 1.44, lineCost: 20 })])),
      entry('b', plan([raw({ productId: 'rice', name: 'אורז', buyQty: 3.2, lineCost: 16 })]))
    ]
    const { cards } = mergePurchases(entries, PRODUCTS, SUPPLIERS, (k) => k, {
      onHand: [
        { productId: 'oil', baseQuantity: 2, countedAt: 1000 },
        { productId: 'rice', baseQuantity: 5, countedAt: 1000 }
      ],
      now: 1000
    })
    const oil = cards[0].lines.find((l) => l.productId === 'oil')!
    expect(oil.stock).toEqual(jasmine.objectContaining({ covered: true, inStock: 2, toOrder: 0 }))
    expect(oil.lineCost).toBe(0)
    expect(cards[0].total).toBe(0)
  })

  it('leaves stock null without a count and the card total moves with the offset', () => {
    const entries = [entry('a', plan([raw({ buyQty: 10, lineCost: 100 })]))]
    const without = mergePurchases(entries, PRODUCTS, SUPPLIERS)
    expect(without.cards[0].lines[0].stock ?? null).toBeNull()
    expect(without.cards[0].total).toBe(100)
    const withStock = mergePurchases(entries, PRODUCTS, SUPPLIERS, (k) => k, {
      onHand: [{ productId: 'p1', baseQuantity: 4, countedAt: 1000 }],
      now: 1000
    })
    expect(withStock.cards[0].total).toBe(60)
  })
})

describe('mergePurchases', () => {
  it('takes the counted stock off the merged line once and scales each share (plan 854)', () => {
    const entries = [entry('a', plan([raw({})])), entry('b', plan([raw({})]))]
    const { cards } = mergePurchases(entries, PRODUCTS, SUPPLIERS, (k) => k, {
      onHand: [{ productId: 'p1', baseQuantity: 4, countedAt: 1000 }],
      now: 1000
    })
    expect(cards[0].lines[0].buyQty).toBe(6)
    expect(cards[0].lines[0].perEvent.map((s) => s.qty)).toEqual([3, 3])
  })

  it('adds one product of two events and keeps each share', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({})]))])
    expect(cards.length).toBe(1)
    expect(cards[0].lines.length).toBe(1)
    expect(cards[0].lines[0].buyQty).toBe(10)
    expect(cards[0].lines[0].perEvent.map((s) => [s.eventId, s.qty])).toEqual([
      ['a', 5],
      ['b', 5]
    ])
  })

  it('makes two cards when two events chose different suppliers for one product', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({ supplierId: 's2' })]))])
    expect(cards.map((c) => c.key).sort()).toEqual(['s1', 's2'])
    expect(cards.every((c) => c.lines[0].buyQty === 5)).toBe(true)
  })

  it('keeps a line that only one event has', () => {
    const { cards } = merge([entry('a', plan([raw({})])), entry('b', plan([raw({ productId: 'p2', name: 'בצל' })]))])
    const onion = cards[0].lines.find((l) => l.productId === 'p2')
    expect(onion?.perEvent.map((s) => s.eventId)).toEqual(['b'])
  })

  it('lists a review line of two events once with both events', () => {
    const line = raw({ productId: null, status: 'unlinked', supplierId: null })
    const { cards, review } = merge([entry('a', plan([line])), entry('b', plan([line]))])
    expect(cards).toEqual([])
    expect(review.length).toBe(1)
    expect(review[0].events.map((e) => e.eventId)).toEqual(['a', 'b'])
  })

  it('keeps kg and unit apart', () => {
    const { cards } = merge([entry('a', plan([raw({}), raw({ unit: 'unit' })]))])
    expect(cards[0].lines.length).toBe(2)
  })

  it('adds float noise cleanly and sums the purchase count', () => {
    const a = raw({ buyQty: 0.1, purchase: { unit: 'box', count: 1 } })
    const b = raw({ buyQty: 0.2, purchase: { unit: 'box', count: 2 } })
    const { cards } = merge([entry('a', plan([a])), entry('b', plan([b]))])
    expect(cards[0].lines[0].buyQty).toBe(0.3)
    expect(cards[0].lines[0].purchase?.count).toBe(3)
  })

  it('returns nothing for no entries', () => {
    expect(merge([])).toEqual({ cards: [], review: [] })
  })

  it('puts a line with no supplier on the last card', () => {
    const { cards } = merge([entry('a', plan([raw({}), raw({ productId: 'p3', name: 'א', supplierId: null })]))])
    expect(cards[cards.length - 1].key).toBe('none')
  })
})

describe('mergePrep', () => {
  it('sums each event’s own amount, whatever its coefficient', () => {
    const rows = mergePrep([entry('a', plan([], [prep({ qty: 2 })])), entry('b', plan([], [prep({ qty: 3.5 })]))])
    expect(rows.length).toBe(1)
    expect(rows[0].qty).toBe(5.5)
    expect(rows[0].perEvent.map((s) => s.qty)).toEqual([2, 3.5])
  })

  it('merges a mise prep by its id, and keeps units apart', () => {
    const rows = mergePrep([
      entry('a', plan([], [prep({ prepId: 'mise:חיתוך', source: 'mise', station: 'קר' }), prep({ unit: 'unit' })])),
      entry('b', plan([], [prep({ prepId: 'mise:חיתוך', source: 'mise', station: '' })]))
    ])
    expect(rows.length).toBe(2)
    expect(rows.find((r) => r.prepId === 'mise:חיתוך')?.station).toBe('קר')
  })

  it('adds float noise cleanly and handles no entries', () => {
    const rows = mergePrep([entry('a', plan([], [prep({ qty: 0.1 })])), entry('b', plan([], [prep({ qty: 0.2 })]))])
    expect(rows[0].qty).toBe(0.3)
    expect(mergePrep([])).toEqual([])
  })
})

describe('changedSinceSent', () => {
  const card = { lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 10 }] }
  const sent = { at: 1, name: 'ירקות', lines: snapshotLines(card) }

  it('is unchanged when never sent', () => {
    expect(changedSinceSent(card, undefined)).toEqual({ changed: false, diffs: [] })
  })

  it('is unchanged when the same', () => {
    expect(changedSinceSent(card, sent).changed).toBe(false)
  })

  it('marks a quantity change of 0.5 but not of 0.005', () => {
    const big = changedSinceSent({ lines: [{ ...card.lines[0], buyQty: 10.5 }] }, sent)
    expect(big.diffs).toEqual([{ key: 'p1', name: 'עגבניה', unit: 'kg', sent: 10, now: 10.5 }])
    expect(changedSinceSent({ lines: [{ ...card.lines[0], buyQty: 10.005 }] }, sent).changed).toBe(false)
  })

  it('marks a change of a few grams on a small quantity', () => {
    const saffron = (buyQty: number) => ({ lines: [{ productId: 's', name: 'זעפרן', unit: 'kg', buyQty }] })
    const was = { at: 1, name: 'ירקות', lines: snapshotLines(saffron(0.004)) }
    expect(changedSinceSent(saffron(0.012), was).diffs.map((d) => [d.sent, d.now])).toEqual([[0.004, 0.012]])
    expect(changedSinceSent(saffron(0.004), was).changed).toBe(false)
  })

  it('marks a line added and a line removed', () => {
    const added = changedSinceSent(
      { lines: [...card.lines, { productId: 'p2', name: 'בצל', unit: 'kg', buyQty: 1 }] },
      sent
    )
    expect(added.diffs).toEqual([{ key: 'p2', name: 'בצל', unit: 'kg', sent: null, now: 1 }])
    const removed = changedSinceSent({ lines: [] }, sent)
    expect(removed.diffs).toEqual([{ key: 'p1', name: 'עגבניה', unit: 'kg', sent: 10, now: null }])
  })

  it('names a line with no product by name and unit', () => {
    expect(lineKey({ productId: null, name: 'x', unit: 'kg' })).toBe('x|kg')
  })
})

describe('mergePurchases supplier nobody chose', () => {
  const flour = {
    _id: 'p1',
    nameHebrew: 'קמח',
    baseUnit: 'kg',
    sources: [
      { supplierId: 's1', price: 4 },
      { supplierId: 's2', price: 4.4 }
    ],
    purchaseOptions: [
      { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['s1'] },
      { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['s2'] }
    ]
  } as unknown as Product
  const products = new Map([['p1', flour]])
  const bags = (qty: number, isAutoSupplier = true) =>
    plan([
      raw({ buyQty: qty, supplierId: 's2', recipeSupplierId: 's2', ...(isAutoSupplier ? { isAutoSupplier } : {}) })
    ])

  it('12 + 12 kg, each in bags alone, are one sack together', () => {
    const cards = mergePurchases([entry('a', bags(12)), entry('b', bags(12))], products, SUPPLIERS).cards
    expect(cards.map((c) => c.key)).toEqual(['s1'])
    expect(cards[0].lines[0].pack?.count).toBe(1)
    expect(cards[0].total).toBe(100)
  })

  it('25 kg needed with 22 on the shelf: 3 bags for 13.20, not a sack for 100', () => {
    const now = Date.parse('2030-01-01T08:00:00Z')
    const stock = (qty: number) => ({ onHand: [{ productId: 'p1', baseQuantity: qty, countedAt: now }], now })
    const sacks = [entry('a', plan([raw({ buyQty: 25, isAutoSupplier: true })]))]
    const [card, ...rest] = mergePurchases(sacks, products, SUPPLIERS, undefined, stock(22)).cards
    expect(rest).toEqual([])
    expect(card.key).toBe('s2')
    expect(card.lines[0].pack?.count).toBe(3)
    expect(card.total).toBeCloseTo(13.2, 9)
    expect(card.lines[0].stock?.toOrder).toBe(3)
    // a hand choice stays
    const chosen = [entry('a', plan([raw({ buyQty: 25 })]))]
    expect(mergePurchases(chosen, products, SUPPLIERS, undefined, stock(22)).cards.map((c) => c.total)).toEqual([100])
    // nothing left to buy: still one covered line
    const covered = mergePurchases([...sacks, entry('b', bags(3))], products, SUPPLIERS, undefined, stock(50)).cards
    expect(covered.map((c) => [c.lines.length, c.total])).toEqual([[1, 0]])
  })

  it('counts the unpicked amount of the merged events once, so the shelf never covers a line it cannot', () => {
    const cheapA = {
      ...flour,
      sources: [
        { supplierId: 's1', price: 4 },
        { supplierId: 's2', price: 10 }
      ],
      purchaseOptions: []
    } as unknown as Product
    const auto = () => plan([raw({ buyQty: 10, isAutoSupplier: true })])
    const units = [entry('a', auto()), entry('b', auto()), entry('c', plan([raw({ buyQty: 5, supplierId: 's2' })]))]
    const buy = (qty: number) =>
      mergePurchases(units, new Map([['p1', cheapA]]), SUPPLIERS, undefined, {
        onHand: [{ productId: 'p1', baseQuantity: qty, countedAt: 1 }],
        now: 1
      }).cards.map((c) => [c.key, c.lines[0].buyQty, c.lines[0].stock?.covered])
    expect(buy(0)).toEqual([
      ['s1', 20, false],
      ['s2', 5, false]
    ])
    expect(buy(4)).toEqual([
      ['s1', 20, false],
      ['s2', 1, false]
    ])
  })

  it('a unit rounds in the pack that is cheapest for the merged quantity', () => {
    const both = {
      ...flour,
      sources: [{ supplierId: 's1', price: 4 }],
      purchaseOptions: [
        { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['s1'] },
        { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['s1'], priceOverride: 90 }
      ]
    } as unknown as Product
    const at = (qty: number) => plan([raw({ buyQty: qty })])
    const [card] = mergePurchases([entry('a', at(12)), entry('b', at(13))], new Map([['p1', both]]), SUPPLIERS).cards
    expect(card.lines[0].pack).toEqual({ count: 1, size: 25, unit: 'שק' })
    expect(card.total).toBe(90)
  })

  it('a chosen supplier stays', () => {
    const cards = mergePurchases([entry('a', bags(12, false)), entry('b', bags(12, false))], products, SUPPLIERS).cards
    expect(cards.map((c) => c.key)).toEqual(['s2'])
  })
})
