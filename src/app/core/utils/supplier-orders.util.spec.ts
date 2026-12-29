import { computeEventPlan } from '../engine/event-plan.engine'
import type { EventPlan, RawLine } from '../engine/event-plan.types'
import {
  FIXTURE_IDS as ID,
  FIXTURE_SUPPLIERS,
  buildFixtureInput,
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng
} from '../engine/testing/event-plan.fixture'
import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import { buildOrdersAfterStock } from './stock-offset.util'
import {
  buildAllOrdersMessage,
  buildOrderMessage,
  buildSupplierOrders,
  cardSavings,
  cheaperElsewhere,
  moveWholeLine,
  priceAtSupplier,
  toWhatsAppPhone,
  undoWholeLine,
  withMove,
  withoutMove,
  type OrderHeader
} from './supplier-orders.util'

const RLM = '\u200F'

const TEXTS: Record<string, string> = {
  no_supplier: 'ללא ספק',
  order_msg_title: 'הזמנה – {business}',
  order_msg_event: 'לאירוע: {event}',
  order_msg_thanks: 'תודה!',
  unit_short_unit: "יח'",
  kg: 'ק"ג',
  gram: 'גרם',
  liter: 'ליטר',
  ml: 'מ"ל'
}
const t = (key: string): string => TEXTS[key] ?? key

const header: OrderHeader = { business: 'מטבח בדיקה', eventName: 'אירוע בדיקה', eventDate: '2026-11-20' }

function fixtureOrders(suppliers: Supplier[] = FIXTURE_SUPPLIERS) {
  const input = buildFixtureInput()
  const plan = computeEventPlan(input)
  const productsById = new Map(input.products.map((p) => [p._id, p]))
  const suppliersById = new Map(suppliers.map((s) => [s._id, s]))
  return { plan, orders: buildSupplierOrders(plan, productsById, suppliersById, t) }
}

function rawLine(partial: Partial<RawLine>): RawLine {
  return {
    productId: null,
    name: 'x',
    unit: 'kg',
    netQty: 1,
    buyQty: 1,
    supplierId: null,
    recipeSupplierId: null,
    movedFrom: null,
    lineCost: null,
    dishIds: [],
    status: 'ok',
    ...partial
  }
}

describe('buildSupplierOrders (04.1 fixture)', () => {
  it('puts tomato and olive oil on the cheaper supplier and has no card for the dearer one', () => {
    const { orders } = fixtureOrders()
    const veg = orders.cards.find((c) => c.name === 'ירקן')
    expect(veg?.lines.map((l) => l.name)).toEqual(['עגבנייה', 'שמן זית'])
    expect(orders.cards.find((c) => c.name === 'ספק א')).toBeUndefined()
  })

  it('totals the supplier card', () => {
    const veg = fixtureOrders().orders.cards.find((c) => c.name === 'ירקן')
    // Plan 930: the unlinked crate counts: 18.75 kg = 2 whole crates at 50 + the oil 64.
    expect(veg?.total).toBeCloseTo(164, 9)
    expect(veg?.partial).toBeFalse()
    expect(veg?.phone).toBe('052-7654321')
  })

  it('holds the unpriced lemon on the last "no supplier" card, marked partial', () => {
    const { cards } = fixtureOrders().orders
    const last = cards[cards.length - 1]
    expect(last.supplierId).toBeNull()
    expect(last.name).toBe('ללא ספק')
    expect(last.lines.map((l) => l.name)).toEqual(['לימון'])
    expect(last.partial).toBeTrue()
    expect(last.phone).toBeNull()
  })

  it('sums the cards to the event food cost plus the rounding up to whole crates', () => {
    const { plan, orders } = fixtureOrders()
    const sum = orders.cards.reduce((s, c) => s + c.total, 0)
    expect(sum).toBeCloseTo(plan.eventFoodCost + 6.25, 9)
  })

  it('sends an unlinked, a no_conversion and a deleted line to review, never to a card', () => {
    const plan: EventPlan = {
      rawLines: [
        rawLine({ name: 'a', status: 'unlinked' }),
        rawLine({ name: 'b', status: 'no_conversion', supplierId: ID.supplierB }),
        rawLine({ name: 'c', status: 'deleted' }),
        rawLine({ name: 'd', supplierId: ID.supplierB, lineCost: 5 })
      ],
      prepLines: [],
      dishCosts: [],
      eventFoodCost: 5,
      partial: true,
      missing: [],
      errors: []
    }
    const orders = buildSupplierOrders(plan, new Map(), new Map(FIXTURE_SUPPLIERS.map((s) => [s._id, s])), t)
    expect(orders.review.map((l) => l.name)).toEqual(['a', 'b', 'c'])
    expect(orders.cards.length).toBe(1)
    expect(orders.cards[0].lines.map((l) => l.name)).toEqual(['d'])
  })

  it('uses phone2 when phone is empty, and a mobile phone2 over a landline phone', () => {
    const base = FIXTURE_SUPPLIERS[1]
    const empty = fixtureOrders([{ ...base, phone: '', phone2: '050-1112222' }]).orders.cards[0]
    expect(empty.phone).toBe('050-1112222')
    const landline = fixtureOrders([{ ...base, phone: '03-1234567', phone2: '050-1112222' }]).orders.cards[0]
    expect(landline.phone).toBe('050-1112222')
    const onlyLandline = fixtureOrders([{ ...base, phone: '03-1234567', phone2: undefined }]).orders.cards[0]
    expect(onlyLandline.phone).toBe('03-1234567')
  })

  it('treats a supplier id that no longer exists as "no supplier"', () => {
    const { orders } = fixtureOrders([])
    expect(orders.cards.length).toBe(1)
    expect(orders.cards[0].supplierId).toBeNull()
    expect(orders.cards[0].lines.length).toBe(3)
  })
})

describe('buildOrderMessage', () => {
  it('writes the exact message for the supplier card', () => {
    const veg = fixtureOrders().orders.cards.find((c) => c.name === 'ירקן')
    if (!veg) throw new Error('no card')
    expect(buildOrderMessage(header, veg, t)).toBe(
      `${RLM}הזמנה – מטבח בדיקה\n${RLM}לאירוע: אירוע בדיקה · 20.11.2026\n\n` +
        `${RLM}עגבנייה – 18.75 ק"ג (2 ארגז)\n${RLM}שמן זית – 1.6 ק"ג\n\n${RLM}תודה!`
    )
  })

  it('leaves the date out when the event has none', () => {
    const veg = fixtureOrders().orders.cards[0]
    const message = buildOrderMessage({ ...header, eventDate: undefined }, veg, t)
    expect(message.split('\n')[1]).toBe(`${RLM}לאירוע: אירוע בדיקה`)
  })

  it('uses the short unit word for a unit-based line', () => {
    const card = fixtureOrders().orders.cards[0]
    const line = rawLine({ name: 'ביצה', unit: 'unit', buyQty: 12.2 })
    const message = buildOrderMessage(header, { ...card, lines: [line] }, t)
    expect(message).toContain(`${RLM}ביצה – 13 יח'`)
  })
})

describe('buildAllOrdersMessage', () => {
  const { orders } = fixtureOrders()
  const message = buildAllOrdersMessage(header, orders.cards, t)

  it('writes the header, each supplier block separated by an empty line, then the thanks', () => {
    expect(message).toBe(
      `${RLM}הזמנה – מטבח בדיקה\n${RLM}לאירוע: אירוע בדיקה · 20.11.2026\n\n` +
        `${RLM}ירקן\n${RLM}עגבנייה – 18.75 ק"ג (2 ארגז)\n${RLM}שמן זית – 1.6 ק"ג\n\n` +
        `${RLM}ללא ספק\n${RLM}לימון – 0.4 ק"ג\n\n${RLM}תודה!`
    )
  })

  it('has the supplier first, "no supplier" last, and no empty line carrying an RLM', () => {
    expect(message.indexOf('ירקן')).toBeLessThan(message.indexOf('ללא ספק'))
    expect(message).not.toContain(`\n${RLM}\n`)
  })

  it('leaves the review lines out', () => {
    const plan: EventPlan = {
      rawLines: [
        rawLine({ name: 'נבדק', status: 'unlinked' }),
        rawLine({ name: 'd', supplierId: ID.supplierB, lineCost: 5 })
      ],
      prepLines: [],
      dishCosts: [],
      eventFoodCost: 5,
      partial: true,
      missing: [],
      errors: []
    }
    const built = buildSupplierOrders(plan, new Map(), new Map(FIXTURE_SUPPLIERS.map((s) => [s._id, s])), t)
    expect(built.review.length).toBe(1)
    expect(buildAllOrdersMessage(header, built.cards, t)).not.toContain('נבדק')
  })
})

describe('toWhatsAppPhone', () => {
  it('turns Israeli mobile numbers into WhatsApp numbers', () => {
    expect(toWhatsAppPhone('050-1234567')).toBe('972501234567')
    expect(toWhatsAppPhone('+972 52 765 4321')).toBe('972527654321')
  })

  it('rejects a landline, an empty and a missing number', () => {
    expect(toWhatsAppPhone('03-1234567')).toBeNull()
    expect(toWhatsAppPhone('')).toBeNull()
    expect(toWhatsAppPhone(undefined)).toBeNull()
  })
})

describe('cheaperElsewhere / cardSavings / moves (plan 536)', () => {
  const product = {
    _id: 'onion',
    nameHebrew: 'בצל',
    sources: [
      { supplierId: 'david', price: 4 },
      { supplierId: 'grocery', price: 5 },
      { supplierId: 'shuk', price: 6 }
    ]
  } as unknown as Product
  const suppliersById = new Map(
    ['david', 'grocery', 'shuk'].map((id) => [id, { _id: id, nameHebrew: id } as unknown as Supplier])
  )
  const productsById = new Map([['onion', product]])

  it('names the cheapest of three suppliers, its price and the saving', () => {
    const line = rawLine({ productId: 'onion', supplierId: 'shuk', recipeSupplierId: 'shuk', buyQty: 10 })
    expect(cheaperElsewhere(line, productsById, suppliersById)).toEqual({
      supplierId: 'david',
      supplierName: 'david',
      price: 4,
      cost: 40,
      currentCost: 60,
      saving: 20
    })
  })

  it('gives nothing at the cheapest supplier, for a moved line, an unknown product or no supplier', () => {
    expect(
      cheaperElsewhere(rawLine({ productId: 'onion', supplierId: 'david', buyQty: 10 }), productsById, suppliersById)
    ).toBeNull()
    expect(
      cheaperElsewhere(
        rawLine({ productId: 'onion', supplierId: 'david', recipeSupplierId: 'shuk', movedFrom: 'shuk' }),
        productsById,
        suppliersById
      )
    ).toBeNull()
    expect(cheaperElsewhere(rawLine({ productId: 'nope', supplierId: 'shuk' }), productsById, suppliersById)).toBeNull()
    expect(cheaperElsewhere(rawLine({ productId: 'onion', supplierId: null }), productsById, suppliersById)).toBeNull()
  })

  it('sums the card saving over unmoved lines only', () => {
    const card = {
      supplierId: 'grocery',
      name: 'grocery',
      phone: null,
      total: 0,
      partial: false,
      lines: [
        rawLine({ productId: 'onion', supplierId: 'grocery', buyQty: 10 }),
        rawLine({ productId: 'onion', supplierId: 'grocery', buyQty: 2, movedFrom: 'x' }),
        rawLine({ productId: 'nope', supplierId: 'grocery', buyQty: 2 })
      ]
    }
    const result = cardSavings(card, productsById, suppliersById)
    expect(result.total).toBe(10)
    expect(result.hints.map((h) => h?.saving ?? null)).toEqual([10, null, null])
  })

  it('withMove adds a move and replaces the same product + from-supplier', () => {
    const a = withMove(undefined, { productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }, productsById)
    expect(a).toEqual([{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }])
    const b = withMove(a, { productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'grocery' }, productsById)
    expect(b).toEqual([{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'grocery' }])
  })

  it('withoutMove removes the move and drops moves whose target lost its price', () => {
    const moves = [
      { productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' },
      { productId: 'onion', fromSupplierId: 'grocery', toSupplierId: 'gone' }
    ]
    expect(withoutMove(moves, 'onion', 'shuk', productsById)).toEqual([])
    expect(withoutMove(moves, 'onion', 'nobody', productsById)).toEqual([moves[0]])
  })
})

describe('priceAtSupplier (plan 819)', () => {
  const product = {
    _id: 'p1',
    sources: [
      { supplierId: 's1', price: 10 },
      { supplierId: 's2', price: 4 }
    ]
  } as unknown as Product
  const byId = new Map([['p1', product]])

  it('prices a line at its card supplier, not at the average', () => {
    const line = rawLine({ productId: 'p1', supplierId: 's2', buyQty: 3, lineCost: 21 })
    expect(priceAtSupplier(line, byId).lineCost).toBe(12)
    expect(priceAtSupplier({ ...line, supplierId: 's1' }, byId).lineCost).toBe(30)
  })

  it('keeps the engine cost when the supplier has no price on the product', () => {
    const line = rawLine({ productId: 'p1', supplierId: 's9', buyQty: 3, lineCost: 21 })
    expect(priceAtSupplier(line, byId)).toBe(line)
  })
})

describe('a line with hidden prices (plan 1028)', () => {
  const product = {
    _id: 'p1',
    sources: [{ supplierId: 's1', packSize: 25, packUnit: 'שק' }, { supplierId: 's2' }]
  } as unknown as Product
  const byId = new Map([['p1', product]])
  const suppliers = new Map([['s1', { _id: 's1', nameHebrew: 'ספק' } as Supplier]])

  it('keeps its supplier card and its pack, with a null cost', () => {
    const plan = { rawLines: [rawLine({ productId: 'p1', supplierId: 's1', buyQty: 60 })] } as unknown as EventPlan
    const { cards } = buildSupplierOrders(plan, byId, suppliers, t)
    expect(cards.map((c) => c.supplierId)).toEqual(['s1'])
    expect(cards[0].lines[0].pack).toEqual({ count: 3, size: 25, unit: 'שק' })
    expect(cards[0].lines[0].lineCost).toBeNull()
    expect(cards[0].partial).toBeTrue()
  })

  it('gives no cheaper-elsewhere hint', () => {
    const line = rawLine({ productId: 'p1', supplierId: 's2' })
    expect(cheaperElsewhere(line, byId, suppliers)).toBeNull()
  })
})

describe('priceAtSupplier with a pack (plan 843)', () => {
  const product = {
    _id: 'p1',
    sources: [
      {
        supplierId: 's1',
        price: 6,
        packSize: 25,
        packUnit: 'שק',
        packPrice: 150,
        sku: 'K-25',
        supplierProductName: 'קמח לבן'
      },
      { supplierId: 's2', price: 4 },
      { supplierId: 's3', price: 6, packSize: 25 }
    ]
  } as unknown as Product
  const byId = new Map([['p1', product]])

  it('60 kg on a 25 kg pack is 3 packs at the pack price', () => {
    const out = priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's1', buyQty: 60 }), byId)
    expect(out.pack).toEqual({ count: 3, size: 25, unit: 'שק' })
    expect(out.purchase).toEqual({ unit: 'שק', count: 3 })
    expect(out.lineCost).toBe(450)
  })

  it('an exact multiple does not add a pack', () => {
    expect(priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's1', buyQty: 50 }), byId).pack?.count).toBe(2)
  })

  it('without a pack price the cost is packs x size x price', () => {
    expect(priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's3', buyQty: 60 }), byId).lineCost).toBe(450)
  })

  it("no pack keeps today's line", () => {
    const out = priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's2', buyQty: 3 }), byId)
    expect(out.lineCost).toBe(12)
    expect(out.pack).toBeUndefined()
    expect(out.purchase).toBeUndefined()
  })

  it('carries the supplier name and code to the line and the message', () => {
    const out = priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's1', buyQty: 60 }), byId)
    expect(out.supplierProductName).toBe('קמח לבן')
    expect(out.sku).toBe('K-25')
    const card = { supplierId: 's1', name: 'ספק', phone: null, lines: [out], total: 450, partial: false }
    const message = buildOrderMessage({ business: 'מטבח', eventName: 'אירוע' }, card, (k) => k)
    expect(message).toContain('קמח לבן – 60 kg (3 שק) · order_msg_sku K-25')
  })
})

describe('priceAtSupplier with a purchase unit (plan 881)', () => {
  const product = {
    _id: 'p1',
    baseUnit: 'kg',
    sources: [
      { supplierId: 's1', price: 6, packSize: 25, packUnit: 'שק', packPrice: 150 },
      { supplierId: 's2', price: 4, packSize: 5, packUnit: 'שקית' }
    ],
    purchaseOptions: [
      { unitSymbol: 'ml-box', conversionRate: 3, uom: 'ml', supplierIds: ['s1'] },
      { unitSymbol: 'crate', conversionRate: 10, uom: 'kg', priceOverride: 55, supplierIds: ['s1'] }
    ]
  } as unknown as Product
  const byId = new Map([['p1', product]])

  it('rounds by the purchase unit that lists the supplier and is in the base unit, at its own price', () => {
    const out = priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's1', buyQty: 21 }), byId)
    expect(out.pack).toEqual({ count: 3, size: 10, unit: 'crate' })
    expect(out.lineCost).toBe(165)
  })

  it('still reads a legacy source pack when no purchase unit lists the supplier', () => {
    const out = priceAtSupplier(rawLine({ productId: 'p1', supplierId: 's2', buyQty: 11 }), byId)
    expect(out.pack).toEqual({ count: 3, size: 5, unit: 'שקית' })
    expect(out.lineCost).toBe(60)
  })
})

describe('orders in whole real packs (plan 930)', () => {
  const mk = (
    id: string,
    base: string,
    price: number,
    options: { unitSymbol: string; conversionRate: number; uom: string; supplierIds?: string[] }[]
  ) =>
    ({
      _id: id,
      baseUnit: base,
      sources: [{ supplierId: 's1', price }],
      purchaseOptions: options
    }) as unknown as Product
  const price = (product: Product, buyQty: number, name = 'x') =>
    priceAtSupplier(
      rawLine({ productId: product._id, name, supplierId: 's1', buyQty, unit: product.baseUnit }),
      new Map([[product._id, product]])
    )

  it('orders a crate that lists no supplier and totals the card with the onion line', () => {
    const tomato = mk('t', 'kg', 8, [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg' }])
    const line = price(tomato, 6.8)
    expect(line.pack).toEqual({ count: 1, size: 10, unit: 'crate' })
    expect(line.lineCost).toBe(80)
    const onion = rawLine({ supplierId: 's1', lineCost: 4.76, name: 'בצל' })
    const card = { total: (line.lineCost ?? 0) + (onion.lineCost ?? 0) }
    expect(card.total).toBeCloseTo(84.76, 9)
  })

  it('rounds eggs to trays even with a starter gram option listed for the supplier', () => {
    const egg = mk('e', 'unit', 1, [
      { unitSymbol: 'gram', conversionRate: 60, uom: 'unit', supplierIds: ['s1'] },
      { unitSymbol: 'tray', conversionRate: 30, uom: 'unit' }
    ])
    const a = price(egg, 363)
    expect(a.pack?.count).toBe(13)
    expect(a.lineCost).toBe(390)
    const b = price(egg, 132)
    expect(b.pack?.count).toBe(5)
    expect(b.lineCost).toBe(150)
  })

  it('never orders in a spoon: no pack, plain text, also in the copy-all message', () => {
    const oil = mk('o', 'liter', 30, [
      { unitSymbol: 'tablespoon', conversionRate: 0.015, uom: 'liter', supplierIds: ['s1'] }
    ])
    const withSpoon = priceAtSupplier(
      rawLine({
        productId: 'o',
        name: 'שמן זית',
        supplierId: 's1',
        buyQty: 0.442,
        unit: 'liter',
        purchase: { unit: 'tablespoon', count: 29.5 }
      }),
      new Map([['o', oil]])
    )
    expect(withSpoon.pack).toBeUndefined()
    expect(withSpoon.purchase).toBeUndefined()
    expect(withSpoon.lineCost).toBeCloseTo(13.26, 9)
    const card = { supplierId: 's1', name: 'ס', phone: null, lines: [withSpoon], total: 13.26, partial: false }
    const text = buildAllOrdersMessage(header, [card], t)
    expect(text).toContain('שמן זית – 0.44 ליטר')
    expect(text).not.toContain('tablespoon')
    expect(text).not.toContain('(')
  })

  it('does not use an option that lists another supplier, and prefers one that lists this supplier', () => {
    const other = mk('a', 'kg', 8, [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg', supplierIds: ['s9'] }])
    expect(price(other, 6.8).pack).toBeUndefined()
    const both = mk('b', 'kg', 8, [
      { unitSymbol: 'any', conversionRate: 20, uom: 'kg' },
      { unitSymbol: 'mine', conversionRate: 5, uom: 'kg', supplierIds: ['s1'] }
    ])
    expect(price(both, 6.8).pack?.unit).toBe('mine')
  })
})

describe('messages leave out lines with nothing to order (plan 854)', () => {
  const head = { business: 'מטבח', eventName: 'אירוע' }
  const mk = (name: string, buyQty: number): RawLine => ({
    productId: name,
    name,
    unit: 'kg',
    netQty: buyQty,
    buyQty,
    supplierId: 's1',
    recipeSupplierId: 's1',
    movedFrom: null,
    lineCost: 0,
    dishIds: [],
    status: 'ok'
  })
  const cardOf = (name: string, lines: RawLine[]) => ({
    supplierId: name,
    name,
    phone: null,
    lines,
    total: 0,
    partial: false
  })

  it('the copy message skips a covered line', () => {
    const text = buildOrderMessage(head, cardOf('ספקא', [mk('בצל', 0), mk('שום', 2)]), (k) => k)
    expect(text).not.toContain('בצל')
    expect(text).toContain('שום – 2 kg')
  })

  it('the all-orders message skips covered lines and cards with no line left', () => {
    const text = buildAllOrdersMessage(
      head,
      [cardOf('ספקא', [mk('בצל', 0)]), cardOf('ספקב', [mk('שום', 2), mk('גזר', 0)])],
      (k) => k
    )
    expect(text).not.toContain('ספקא')
    expect(text).not.toContain('בצל')
    expect(text).not.toContain('גזר')
    expect(text).toContain('ספקב')
    expect(text).toContain('שום – 2 kg')
  })
})

describe('what is really paid, in whole packs', () => {
  const flour = makeProduct({
    _id: 'flour',
    nameHebrew: 'קמח',
    sources: [
      { supplierId: 'sack', price: 4 },
      { supplierId: 'bag', price: 4.4 }
    ],
    purchaseOptions: [
      { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['sack'] },
      { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['bag'] }
    ]
  })
  const oil = makeProduct({
    _id: 'oil',
    nameHebrew: 'שמן',
    baseUnit: 'liter',
    sources: [
      { supplierId: 'can', price: 10 },
      { supplierId: 'other', price: 12 }
    ],
    purchaseOptions: [{ unitSymbol: 'פח', conversionRate: 18, uom: 'liter' }]
  })
  const rice = makeProduct({
    _id: 'rice',
    nameHebrew: 'rice',
    sources: [
      { supplierId: 'A', price: 10 },
      { supplierId: 'C', price: 5 },
      { supplierId: 'D', price: 9 }
    ]
  })
  const salt = makeProduct({
    _id: 'salt',
    nameHebrew: 'salt',
    sources: [
      { supplierId: 'A', price: 10.68 },
      { supplierId: 'B', price: 8.89 },
      { supplierId: 'C', price: 6.82 }
    ],
    purchaseOptions: [
      { unitSymbol: 'a', conversionRate: 10, uom: 'kg', supplierIds: ['A'] },
      { unitSymbol: 'b', conversionRate: 2, uom: 'kg', supplierIds: ['B'] },
      { unitSymbol: 'c', conversionRate: 5, uom: 'kg', supplierIds: ['C'] }
    ]
  })
  const suppliersById = new Map(
    ['sack', 'bag', 'can', 'other', 'A', 'B', 'C', 'D'].map((id) => [
      id,
      { _id: id, nameHebrew: id } as unknown as Supplier
    ])
  )
  type Row = { product: Product; amount: number; supplierId?: string }
  type Moves = { productId: string; fromSupplierId: string; toSupplierId: string }[]
  const planOf = (rows: Row[], supplierMoves: Moves = []) => {
    const recipes = rows.map((r, i) =>
      makeRecipe({
        _id: `d${i}`,
        nameHebrew: `מנה ${i}`,
        recipeType: 'dish',
        ingredients: [
          {
            ...productIng(r.product._id, r.amount, r.product.baseUnit),
            ...(r.supplierId && { supplierId: r.supplierId })
          }
        ]
      })
    )
    const event = { ...makeEvent(recipes.map((r) => ({ recipeId: r._id, derivedPortions: 1 }))), supplierMoves }
    return computeEventPlan(makeInput(event, [flour, oil, rice, salt], recipes))
  }
  const productsById = new Map([
    ['flour', flour],
    ['oil', oil],
    ['rice', rice],
    ['salt', salt]
  ])
  const cardsOf = (rows: Row[], moves?: Moves) =>
    buildSupplierOrders(planOf(rows, moves), productsById, suppliersById, t).cards

  it('3 kg of flour is ordered in 1 kg bags for 13.20, not in a 25 kg sack for 100', () => {
    const cards = cardsOf([{ product: flour, amount: 3 }])
    expect(cards.map((c) => c.supplierId)).toEqual(['bag'])
    expect(cards[0].total).toBeCloseTo(13.2, 9)
  })

  it('24 kg goes to the sack: 100 is less than 105.60', () => {
    const cards = cardsOf([{ product: flour, amount: 24 }])
    expect(cards.map((c) => c.supplierId)).toEqual(['sack'])
    expect(cards[0].total).toBe(100)
  })

  it('a supplier the recipe names by hand stays, and the hint says what is really saved', () => {
    const [card] = cardsOf([{ product: flour, amount: 3, supplierId: 'sack' }])
    expect(card.supplierId).toBe('sack')
    const hint = cheaperElsewhere(card.lines[0], productsById, suppliersById)
    expect(hint?.supplierId).toBe('bag')
    expect(hint?.cost).toBeCloseTo(13.2, 9)
    expect(hint?.currentCost).toBe(100)
    expect(hint?.saving).toBeCloseTo(86.8, 9)
  })

  it('never advises a move from 13.20 of bags to a sack for 100', () => {
    const [card] = cardsOf([{ product: flour, amount: 3, supplierId: 'bag' }])
    expect(cheaperElsewhere(card.lines[0], productsById, suppliersById)).toBeNull()
  })

  it('a move made by hand on an unpicked item holds when the quantity changes the automatic supplier', () => {
    const moves = [{ productId: 'flour', fromSupplierId: 'unpicked', toSupplierId: 'bag' }]
    const [card] = cardsOf([{ product: flour, amount: 24 }], moves)
    expect(card.supplierId).toBe('bag')
    expect(card.lines[0].movedFrom).toBe('sack')
    const reverse = [{ productId: 'flour', fromSupplierId: 'unpicked', toSupplierId: 'sack' }]
    const [small] = cardsOf([{ product: flour, amount: 3 }], reverse)
    expect([small.supplierId, small.lines[0].movedFrom]).toEqual(['sack', 'bag'])
  })

  it('a move left from a dish that is gone does not take an item nobody picked a supplier for', () => {
    const { rows, moves } = {
      rows: [
        { product: rice, amount: 3, supplierId: 'A' },
        { product: rice, amount: 4 }
      ],
      moves: [{ productId: 'rice', fromSupplierId: 'A', toSupplierId: 'D' }]
    }
    expect(cardsOf(rows, moves).map((c) => [c.supplierId, c.total])).toEqual([
      ['C', 20],
      ['D', 27]
    ])
    const left = [rows[1]]
    expect(cardsOf(left, moves).map((c) => [c.supplierId, c.total])).toEqual([['C', 20]])
    expect(planOf(left, moves).eventFoodCost).toBeCloseTo(32, 9)
  })

  it('moving a joined line moves all of it, and it stays whole when the guests grow', () => {
    const rows = (n: number) => [
      { product: salt, amount: 5 * n, supplierId: 'A' },
      { product: salt, amount: 2 * n }
    ]
    const [before, ...none] = cardsOf(rows(1))
    expect(none).toEqual([])
    expect([before.supplierId, before.lines[0].buyQty]).toEqual(['A', 7])
    const saved = moveWholeLine([], before.lines[0], 'C', productsById)
    for (const n of [1, 2, 3, 7]) {
      const cards = cardsOf(rows(n), saved)
      expect(cards.map((c) => [c.supplierId, c.lines.length, c.lines[0].buyQty])).toEqual([['C', 1, 7 * n]])
      expect(cards[0].lines[0].movedFrom).toBe('A')
    }
    const moved = cardsOf(rows(1), saved)[0].lines[0]
    expect(undoWholeLine(saved, moved, productsById)).toEqual([])
  })

  it('a line two dishes picked and a price choice joined moves whole too', () => {
    const rows = [
      { product: rice, amount: 1, supplierId: 'A' },
      { product: rice, amount: 1, supplierId: 'D' }
    ]
    const choice = [{ productId: 'rice', fromSupplierId: 'average', toSupplierId: 'D' }]
    const [line] = cardsOf(rows, choice)[0].lines
    expect(line.buyQty).toBe(2)
    const cards = cardsOf(rows, moveWholeLine(choice, line, 'C', productsById))
    expect(cards.map((c) => [c.supplierId, c.total])).toEqual([['C', 10]])
  })

  it('a supplier that sells a 25 kg sack and a 1 kg bag gives 3 kg in bags: 12, not 100', () => {
    const both = makeProduct({
      _id: 'both',
      nameHebrew: 'both',
      sources: [{ supplierId: 'A', price: 4 }],
      purchaseOptions: [
        { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['A'] },
        { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['A'] }
      ]
    })
    const at = (buyQty: number) =>
      priceAtSupplier(rawLine({ productId: 'both', supplierId: 'A', buyQty }), new Map([['both', both]]))
    expect([at(3).pack, at(3).lineCost]).toEqual([{ count: 3, size: 1, unit: 'שקית' }, 12])
    // the same money: fewer packs
    expect([at(25).pack, at(25).lineCost]).toEqual([{ count: 1, size: 25, unit: 'שק' }, 100])
  })

  it('a picked amount uses the shelf first; what is left of the unpicked one goes where it is cheapest', () => {
    const plan = planOf([
      { product: salt, amount: 5, supplierId: 'A' },
      { product: salt, amount: 2 }
    ])
    const at = (qty: number) =>
      buildOrdersAfterStock(plan, productsById, suppliersById, t, {
        onHand: [{ productId: 'salt', baseQuantity: qty, countedAt: 1 }],
        now: 1
      }).cards.map((c) => [c.supplierId, c.lines[0].buyQty, Math.round(c.total * 100) / 100])
    // A still opens a 10 kg pack for 2 kg of its own: the unpicked 2 kg stay in it
    expect(at(3)).toEqual([['A', 4, 106.8]])
    // nothing left for A: 2 kg from B, not a whole pack at A
    expect(at(5)).toEqual([
      ['A', 0, 0],
      ['B', 2, 17.78]
    ])
  })

  describe('a supplier set again after the stock', () => {
    const stockOf = (id: string, qty: number) => ({
      onHand: [{ productId: id, baseQuantity: qty, countedAt: 1 }],
      now: 1
    })
    const loose = (options: Product['purchaseOptions']) =>
      makeProduct({
        _id: 'loose',
        nameHebrew: 'loose',
        sources: [
          { supplierId: 'A', price: 10 },
          { supplierId: 'B', price: 9 }
        ],
        purchaseOptions: options
      })
    const boxB = { unitSymbol: 'box', conversionRate: 10, uom: 'kg', supplierIds: ['B'] }
    const orderOf = (product: Product) => {
      const dish = makeRecipe({
        _id: 'd',
        nameHebrew: 'd',
        recipeType: 'dish',
        ingredients: [productIng('loose', 10, 'kg')]
      })
      const plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'd', derivedPortions: 1 }]), [product], [dish]))
      expect(plan.rawLines[0].supplierId).toBe('B')
      return buildOrdersAfterStock(plan, new Map([['loose', product]]), suppliersById, t, stockOf('loose', 7)).cards
    }

    it('the order never names the box of the supplier it left', () => {
      const [card] = orderOf(loose([boxB]))
      expect([card.supplierId, card.lines[0].buyQty, card.lines[0].purchase]).toEqual(['A', 3, undefined])
      expect(buildOrderMessage(header, card, t)).toContain(`${RLM}loose – 3 ק"ג\n`)
    })

    it('names the new supplier’s own box when it has one', () => {
      const [card] = orderOf(loose([boxB, { unitSymbol: 'box', conversionRate: 500, uom: 'gram', supplierIds: ['A'] }]))
      expect([card.supplierId, card.lines[0].purchase]).toEqual(['A', { unit: 'box', count: 6 }])
    })

    it('two picked amounts use the shelf in one order, whichever dish comes first', () => {
      const tea = makeProduct({
        _id: 'tea',
        nameHebrew: 'tea',
        sources: [
          { supplierId: 'A', price: 10 },
          { supplierId: 'B', price: 16 },
          { supplierId: 'C', price: 15 }
        ],
        purchaseOptions: [{ unitSymbol: 'box', conversionRate: 18, uom: 'kg', supplierIds: ['B'] }]
      })
      const picks: [number, string?][] = [[12, 'B'], [15, 'A'], [5]]
      const totals = [picks, [picks[1], picks[0], picks[2]]].map((rows) => {
        const dishes = rows.map(([amount, supplierId], i) =>
          makeRecipe({
            _id: `t${i}`,
            nameHebrew: 't',
            recipeType: 'dish',
            ingredients: [{ ...productIng('tea', amount, 'kg'), ...(supplierId && { supplierId }) }]
          })
        )
        const event = makeEvent(dishes.map((d) => ({ recipeId: d._id, derivedPortions: 1 })))
        const plan = computeEventPlan(makeInput(event, [tea], dishes))
        return buildOrdersAfterStock(plan, new Map([['tea', tea]]), suppliersById, t, stockOf('tea', 22)).cards.map(
          (c) => [c.supplierId, c.lines[0].buyQty, c.total]
        )
      })
      // A's 15 kg first, then 7 of B's 12: B still opens a box of 18, and the unpicked 5 kg fit in it
      expect(totals[0]).toEqual([
        ['A', 0, 0],
        ['B', 10, 288]
      ])
      expect(totals[1]).toEqual(totals[0])
    })
  })

  it('a need of 0 kg orders no pack', () => {
    const [line] = cardsOf([{ product: flour, amount: 0, supplierId: 'sack' }])[0].lines
    expect([line.pack?.count, line.purchase?.count, line.lineCost]).toEqual([0, 0, 0])
  })

  it('5 L + 5 L of oil in 18 L cans is one line of 1 can (180), also when only one dish names the supplier', () => {
    const [card, ...rest] = cardsOf([
      { product: oil, amount: 5, supplierId: 'can' },
      { product: oil, amount: 5 }
    ])
    expect(rest).toEqual([])
    expect(card.lines.length).toBe(1)
    expect(card.lines[0].buyQty).toBe(10)
    expect(card.lines[0].pack?.count).toBe(1)
    expect(card.lines[0].dishIds.sort()).toEqual(['d0', 'd1'])
    expect(card.total).toBe(180)
  })

  it('an unpicked amount joins the can a dish already buys from a dearer supplier', () => {
    const cards = cardsOf([
      { product: oil, amount: 5, supplierId: 'other' },
      { product: oil, amount: 5 }
    ])
    expect(cards.map((c) => c.supplierId)).toEqual(['other'])
    expect(cards[0].total).toBe(216)
  })

  it('writes 4 g of saffron as 4 grams, never 0 kg', () => {
    const card = {
      supplierId: 's',
      name: 's',
      phone: null,
      total: 0,
      partial: false,
      lines: [rawLine({ name: 'זעפרן', buyQty: 0.004 })]
    }
    expect(buildOrderMessage(header, card, t)).toContain(`${RLM}זעפרן – 4 גרם`)
  })
})
