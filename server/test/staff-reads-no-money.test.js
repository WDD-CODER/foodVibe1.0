'use strict'
/**
 * Plan 917 (ADR 0038, INV-1) - a staff member is never sent a price, cost, pay rate, VAT rate, month target, deposit,
 * payment, credit or stock value; the owner's read of the same call is unchanged. Seeded with the findings' own numbers
 * (F-062, F-110, F-111).
 */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody, recipeBody, menuEventBody } = require('./helpers/v2-docs')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'con1', name: 'consultant1', businessId: 'b1', businessRole: 'consultant' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const DAY = 86400000
const base = (createdBy, extra = {}) => ({ businessId: 'b1', userId: createdBy, createdBy, schemaVersion: 2, createdAt: 1, updatedAt: 1, ...extra })

const TOMATOES = {
  _id: 'p-tom',
  ...base('st1'),
  ...productBody({ nameHebrew: 'עגבניות' }),
  sources: [{ supplierId: 'sup1', price: 8.8 }, { supplierId: 'sup2', price: 10 }],
  purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, priceOverride: 70 }],
}
const ingredient = (id, cost) => ({ _id: id, referenceId: 'p-tom', type: 'product', amount: 1, unit: 'kg', nameSnapshot: 'עגבניות', calculatedCost: cost })
const BURGER = { _id: 'd-burger', ...base('own1'), ...recipeBody({ nameHebrew: 'המבורגר' }), ingredients: [ingredient('i1', 10.8), ingredient('i2', 1.5)] }
const SAUCE = { _id: 'r-sauce', ...base('own1'), ...recipeBody({ nameHebrew: 'רוטב' }), ingredients: [ingredient('i3', 6.93)] }
const PAYMENTS = [{ _id: 'pay1', amount: 5000 }, { _id: 'pay2', amount: 5000 }, { _id: 'pay3', amount: 5000 }]
const LABOUR = [
  { roleKey: 'chef', roleName: 'שף', count: 1, rate: 1200, unit: 'event' },
  { roleKey: 'kitchen', roleName: 'עוזר מטבח', count: 3, hours: 8, rate: 65, unit: 'hour' },
  { roleKey: 'waiter', roleName: 'מלצר', count: 6, hours: 6, rate: 55, unit: 'hour' },
]
const CREW = [{ id: 'm1', name: 'דני', roleKey: 'chef', roleName: 'שף' }]
const EVENT = {
  _id: 'ev-cater',
  ...base('st1'),
  ...menuEventBody({ name: 'קייטרינג', guestCount: 120 }),
  stage: 'inquiry',
  pricePerGuest: 255,
  extraCosts: { amount: 4000 },
  deposit: { amount: 15000, date: '2026-12-01' },
  payments: PAYMENTS,
  labour: LABOUR,
  crew: CREW,
}
const ORDER = { _id: 'po1', ...base('own1'), supplierId: 'sup1', status: 'draft', expectedTotal: 160, lines: [{ productId: 'p-tom', qty: 10, expectedPrice: 88 }, { productId: 'p-tom', qty: 5, expectedPrice: 72 }] }
const RECEIPT = { _id: 'gr1', ...base('own1'), orderId: 'po1', creditDue: 22, lines: [{ index: 0, paidPrice: 80, expectedPrice: 88 }, { index: 1, paidPrice: 63 }] }
const COUNT = { _id: 'sc1', ...base('own1'), totalValue: 486, lines: [{ productId: 'p-tom', qty: 3, value: 24 }, { productId: 'p2', qty: 1, value: 300 }, { productId: 'p3', qty: 2, value: 18 }] }
const HISTORY = {
  _id: 'vh1', ...base('own1'), entityType: 'product', entityId: 'p-tom',
  snapshot: { _id: 'p-tom', nameHebrew: 'עגבניות', sources: [{ supplierId: 'sup1', price: 7.5 }], ingredients: [{ _id: 'x', calculatedCost: 3 }] },
}
const LABOUR_RATES = [{ key: 'chef', name: 'שף', rate: 1200, unit: 'event' }, { key: 'kitchen', name: 'עוזר מטבח', rate: 65, unit: 'hour' }, { key: 'waiter', name: 'מלצר', rate: 55, unit: 'hour' }]
const MODULES = ['events', 'event_logistics', 'frontdesk', 'ai_create']
const TRASHED = { deletedAt: Date.now() - DAY, deletedBy: 'st1' }

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({
    _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0,
    staffVisibleStages: ['inquiry', 'quote_sent', 'ordering', 'execution'],
    modules: MODULES,
    settings: { profitTargetPct: 30, vatRatePct: 17, labourRates: LABOUR_RATES, monthTargets: { foodPct: 30, labourPct: 30, primePct: 60, fixedPct: 25, profitPct: 15 } },
    baseline: { revenue: 100000 },
  })
  await db.collection('products').insertMany([TOMATOES, { ...TOMATOES, _id: 'p-old', nameHebrew: 'עגבניות ישנות', ...TRASHED }])
  await db.collection('dishes').insertOne(BURGER)
  await db.collection('recipes').insertMany([SAUCE, { ...SAUCE, _id: 'r-old', nameHebrew: 'רוטב ישן', createdBy: 'st1', ...TRASHED }])
  await db.collection('menuEvents').insertOne(EVENT)
  await db.collection('purchaseOrders').insertOne(ORDER)
  await db.collection('goodsReceipts').insertOne(RECEIPT)
  await db.collection('stockCounts').insertOne(COUNT)
  await db.collection('VERSION_HISTORY').insertOne(HISTORY)
})

const get = (path, who) => request(app).get(`/api/v1/data/${path}`).set(as(who))
const one = res => (Array.isArray(res.body) ? res.body[0] : res.body)

describe('generic reads', () => {
  it('products: staff lose the supplier prices, keep the suppliers; owner and consultant unchanged', async () => {
    const staff = one(await get('products', STAFF))
    expect(staff.sources).toEqual([{ supplierId: 'sup1' }, { supplierId: 'sup2' }])
    expect(staff.purchaseOptions).toEqual([{ unitSymbol: 'box', conversionRate: 10 }])
    expect(staff.nameHebrew).toBe('עגבניות')
    for (const who of [OWNER, CONSULTANT]) {
      const res = one(await get('products', who))
      expect(res.sources).toEqual(TOMATOES.sources)
      expect(res.purchaseOptions).toEqual(TOMATOES.purchaseOptions)
    }
  })

  it('dishes and recipes: no calculatedCost for staff, nameSnapshot kept; single-item read too', async () => {
    const list = one(await get('dishes', STAFF))
    expect(list.ingredients.map(i => i.calculatedCost)).toEqual([undefined, undefined])
    expect(list.ingredients.map(i => i.nameSnapshot)).toEqual(['עגבניות', 'עגבניות'])
    const single = await get('dishes/d-burger', STAFF)
    expect(single.status).toBe(200)
    expect(JSON.stringify(single.body)).not.toContain('10.8')
    expect(one(await get('recipes', STAFF)).ingredients[0].calculatedCost).toBeUndefined()
    expect((await get('dishes/d-burger', OWNER)).body.ingredients.map(i => i.calculatedCost)).toEqual([10.8, 1.5])
  })

  it('menuEvents: no price, extras, deposit, payments or rates for staff; counts, hours, crew and guests kept', async () => {
    const staff = one(await get('menuEvents', STAFF))
    for (const key of ['pricePerGuest', 'extraCosts', 'deposit', 'payments']) expect(staff[key]).toBeUndefined()
    expect(staff.labour).toEqual(LABOUR.map(({ rate: _r, ...rest }) => rest))
    expect(staff.crew).toEqual(CREW)
    expect(staff.guestCount).toBe(120)
    const owner = one(await get('menuEvents', OWNER))
    expect(owner).toMatchObject({ pricePerGuest: 255, extraCosts: { amount: 4000 }, deposit: { amount: 15000 }, payments: PAYMENTS, labour: LABOUR })
  })

  it('purchaseOrders, goodsReceipts and stockCounts: no amounts for staff', async () => {
    const order = one(await get('purchaseOrders', STAFF))
    expect(order.expectedTotal).toBeUndefined()
    expect(order.lines).toEqual([{ productId: 'p-tom', qty: 10 }, { productId: 'p-tom', qty: 5 }])
    const receipt = one(await get('goodsReceipts', STAFF))
    expect(receipt.creditDue).toBeUndefined()
    expect(receipt.lines).toEqual([{ index: 0 }, { index: 1 }])
    const count = one(await get('stockCounts', STAFF))
    expect(count.totalValue).toBeUndefined()
    expect(count.lines.map(l => l.value)).toEqual([undefined, undefined, undefined])
    expect(count.lines.map(l => l.qty)).toEqual([3, 1, 2])
    expect(one(await get('purchaseOrders', OWNER))).toMatchObject({ expectedTotal: 160, lines: ORDER.lines })
    expect(one(await get('goodsReceipts', OWNER))).toMatchObject({ creditDue: 22, lines: RECEIPT.lines })
    expect(one(await get('stockCounts', OWNER))).toMatchObject({ totalValue: 486, lines: COUNT.lines })
  })

  it('VERSION_HISTORY snapshots carry no price or cost for staff', async () => {
    const staff = one(await get('VERSION_HISTORY?filterEntityId=p-tom', STAFF))
    expect(staff.snapshot.sources).toEqual([{ supplierId: 'sup1' }])
    expect(staff.snapshot.ingredients).toEqual([{ _id: 'x' }])
    expect(one(await get('VERSION_HISTORY?filterEntityId=p-tom', OWNER)).snapshot).toEqual(HISTORY.snapshot)
  })

  it('both bins: no prices or costs for staff', async () => {
    const products = await get('products/trash', STAFF)
    expect(products.status).toBe(200)
    expect(products.body[0].sources).toEqual([{ supplierId: 'sup1' }, { supplierId: 'sup2' }])
    const recipes = await get('recipes/trash', STAFF)
    expect(recipes.status).toBe(200)
    expect(recipes.body[0].ingredients[0].calculatedCost).toBeUndefined()
    expect((await get('products/trash', OWNER)).body[0].sources).toEqual(TOMATOES.sources)
  })

  it('search: no price override for staff', async () => {
    const staff = await get(`products/search?q=${encodeURIComponent('עגב')}`, STAFF)
    expect(staff.status).toBe(200)
    expect(staff.body[0].purchaseOptions).toEqual([{ unitSymbol: 'box', conversionRate: 10 }])
    const owner = await get(`products/search?q=${encodeURIComponent('עגב')}`, OWNER)
    expect(owner.body[0].purchaseOptions).toEqual(TOMATOES.purchaseOptions)
  })
})

describe('supplier order (plan 1028)', () => {
  // The stored schema always has a number: a supplier with no price is stored as 0.
  const sources = [{ supplierId: 'A', price: 5 }, { supplierId: 'B', price: 3 }, { supplierId: 'C', price: 0 }]
  beforeEach(async () => {
    await testDb().collection('products').updateOne({ _id: 'p-tom' }, { $set: { sources } })
  })

  it("staff get a product's suppliers cheapest first, with no price", async () => {
    const staff = one(await get('products', STAFF))
    expect(staff.sources).toEqual([{ supplierId: 'B' }, { supplierId: 'A' }, { supplierId: 'C' }])
    for (const source of staff.sources) {
      for (const key of ['price', 'packPrice', 'priceOverride']) expect(source).not.toHaveProperty(key)
    }
    expect(one(await get('products', OWNER)).sources).toEqual(sources)
  })

  it('a staff save keeps the stored order and the prices', async () => {
    const staffCopy = one(await get('products', STAFF))
    const res = await request(app).put('/api/v1/data/products/p-tom').set(as(STAFF)).send({ ...staffCopy, nameHebrew: 'עגבניות שרי' })
    expect(res.status).toBe(200)
    const stored = await testDb().collection('products').findOne({ _id: 'p-tom' })
    expect(stored.sources).toEqual(sources)
  })
})

describe('GET /api/v1/business', () => {
  it('staff get default settings, no pay rates, month targets or baseline; name, modules and stages kept', async () => {
    const staff = (await request(app).get('/api/v1/business').set(as(STAFF))).body
    expect(staff.settings.labourRates).toBeUndefined()
    expect(staff.settings.monthTargets).toBeUndefined()
    expect(staff.settings.vatRatePct).toBe(18)
    expect(staff.settings.profitTargetPct).toBe(25)
    expect(staff.baseline).toBeUndefined()
    expect(staff.name).toBe('business 1')
    expect(staff.staffVisibleStages).toEqual(['inquiry', 'quote_sent', 'ordering', 'execution'])
    expect(staff.modules).toEqual(MODULES)
    const owner = (await request(app).get('/api/v1/business').set(as(OWNER))).body
    expect(owner.settings).toMatchObject({ profitTargetPct: 30, vatRatePct: 17, labourRates: LABOUR_RATES })
    expect(owner.baseline).toEqual({ revenue: 100000 })
  })
})

describe('writes answered without money', () => {
  it('a staff stage change and note answer without money; the stored event keeps it', async () => {
    const stage = await request(app).put('/api/v1/events/ev-cater/stage').set(as(STAFF)).send({ stage: 'quote_sent' })
    expect(stage.status).toBe(200)
    expect(stage.body.stage).toBe('quote_sent')
    for (const key of ['pricePerGuest', 'extraCosts', 'deposit', 'payments']) expect(stage.body[key]).toBeUndefined()
    expect(stage.body.labour.map(l => l.rate)).toEqual([undefined, undefined, undefined])
    const note = await request(app).post('/api/v1/events/ev-cater/notes').set(as(STAFF)).send({ text: 'הערה' })
    expect(note.status).toBe(201)
    expect(note.body.notes).toHaveLength(1)
    expect(note.body.deposit).toBeUndefined()
    expect(JSON.stringify(note.body)).not.toContain('15000')
    const storedEvent = await testDb().collection('menuEvents').findOne({ _id: 'ev-cater' })
    expect(storedEvent).toMatchObject({ pricePerGuest: 255, deposit: { amount: 15000 }, labour: LABOUR })
  })

  it('a staff save of his product the owner has since priced keeps the prices and is not refused', async () => {
    const staffCopy = one(await get('products', STAFF))
    const res = await request(app).put('/api/v1/data/products/p-tom').set(as(STAFF)).send({ ...staffCopy, nameHebrew: 'עגבניות שרי' })
    expect(res.status).toBe(200)
    expect(res.body.nameHebrew).toBe('עגבניות שרי')
    expect(res.body.sources).toEqual([{ supplierId: 'sup1' }, { supplierId: 'sup2' }])
    const storedProduct = await testDb().collection('products').findOne({ _id: 'p-tom' })
    expect(storedProduct.sources).toEqual(TOMATOES.sources)
    expect(storedProduct.purchaseOptions).toEqual(TOMATOES.purchaseOptions)
  })

  it('a staff product save from the form (price 0 on each supplier) keeps the stored prices', async () => {
    const staffCopy = one(await get('products', STAFF))
    const sources = staffCopy.sources.map(s => ({ ...s, price: 0 }))
    const res = await request(app).put('/api/v1/data/products/p-tom').set(as(STAFF)).send({ ...staffCopy, sources, minStockLevel: 2 })
    expect(res.status).toBe(200)
    const storedProduct = await testDb().collection('products').findOne({ _id: 'p-tom' })
    expect(storedProduct.sources).toEqual(TOMATOES.sources)
    expect(storedProduct.minStockLevel).toBe(2)
  })

  it('a staff save of his event keeps the labour rates and the deposit he never saw', async () => {
    const staffCopy = one(await get('menuEvents', STAFF))
    const res = await request(app).put('/api/v1/data/menuEvents/ev-cater').set(as(STAFF)).send({ ...staffCopy, name: 'קייטרינג גדול' })
    expect(res.status).toBe(200)
    expect(res.body.labour.map(l => l.rate)).toEqual([undefined, undefined, undefined])
    const storedEvent = await testDb().collection('menuEvents').findOne({ _id: 'ev-cater' })
    expect(storedEvent).toMatchObject({ name: 'קייטרינג גדול', labour: LABOUR, deposit: { amount: 15000, date: '2026-12-01' }, pricePerGuest: 255 })
  })

  it('a staff event save that sends caches built without prices keeps the stored ones', async () => {
    const pricing = { foodCost: 9000, revenue: 30600, profit: 17600, profitPct: 57.5, partial: false, computedAt: 5 }
    const tags = { foodCostPct: 29.4, primaryServingStyle: 'buffet' }
    await testDb().collection('menuEvents').updateOne({ _id: 'ev-cater' }, { $set: { pricing, performanceTags: tags } })
    const staffCopy = one(await get('menuEvents', STAFF))
    expect(staffCopy.pricing).toBeUndefined()
    expect(staffCopy.performanceTags).toEqual({ primaryServingStyle: 'buffet' })
    const zero = { foodCost: 0, revenue: 0, profit: 0, profitPct: null, partial: true, computedAt: 6 }
    const res = await request(app).put('/api/v1/data/menuEvents/ev-cater').set(as(STAFF))
      .send({ ...staffCopy, pricing: zero, performanceTags: { primaryServingStyle: 'buffet', foodCostPct: 0 } })
    expect(res.status).toBe(200)
    const storedEvent = await testDb().collection('menuEvents').findOne({ _id: 'ev-cater' })
    expect(storedEvent.pricing).toEqual(pricing)
    expect(storedEvent.performanceTags).toEqual(tags)
  })

  it('a staff POST answers without the money of the new doc', async () => {
    const res = await request(app).post('/api/v1/data/dishes').set(as(STAFF)).send({ ...recipeBody({ nameHebrew: 'סלט' }), ingredients: [ingredient('i9', 4.2)] })
    expect(res.status).toBe(201)
    expect(res.body.ingredients[0].calculatedCost).toBeUndefined()
    expect(res.body.ingredients[0].nameSnapshot).toBe('עגבניות')
  })
})

describe('plan 1030: a staff save and the supplier the owner chose on a line', () => {
  const line = (id, extra = {}) => ({ ...ingredient(id, 4), ...extra })
  const LINES = [line('l1', { supplierId: 'sup2' }), line('l2')]
  const KINDS = ['recipes', 'dishes']
  const stored = type => testDb().collection(type).findOne({ _id: 'mine' })
  const put = (type, who, doc) => request(app).put(`/api/v1/data/${type}/mine`).set(as(who)).send(doc)
  /** The document as the caller reads it, with each line's supplier left out, as the form sends it for staff. */
  const formCopy = async (type, who = STAFF) => {
    const copy = one(await get(`${type}/mine`, who))
    return { ...copy, ingredients: copy.ingredients.map(({ supplierId: _s, ...rest }) => rest) }
  }
  const seed = type => testDb().collection(type).insertOne({
    _id: 'mine', ...base('st1'), ...recipeBody({ nameHebrew: 'שלי' }), ingredients: structuredClone(LINES),
  })

  it.each(KINDS)("a staff save of a %s document without the line's supplier keeps the owner's choice", async type => {
    await seed(type)
    const res = await put(type, STAFF, { ...(await formCopy(type)), nameHebrew: 'שלי חדש' })
    expect(res.status).toBe(200)
    const doc = await stored(type)
    expect(doc.nameHebrew).toBe('שלי חדש')
    expect(doc.ingredients.map(i => i.supplierId)).toEqual(['sup2', undefined])
    expect(doc.ingredients.map(i => i.calculatedCost)).toEqual([4, 4])
  })

  it.each(KINDS)('staff delete or replace a line that has a supplier (%s)', async type => {
    await seed(type)
    const copy = await formCopy(type)
    const replaced = await put(type, STAFF, { ...copy, ingredients: [{ ...copy.ingredients[0], referenceId: 'p-old' }, copy.ingredients[1]] })
    expect(replaced.status).toBe(200)
    const [first] = (await stored(type)).ingredients
    expect(first).toMatchObject({ _id: 'l1', referenceId: 'p-old' })
    expect(first.supplierId).toBeUndefined()

    await testDb().collection(type).deleteOne({ _id: 'mine' })
    await seed(type)
    const deleted = await put(type, STAFF, { ...copy, ingredients: [copy.ingredients[1]] })
    expect(deleted.status).toBe(200)
    expect((await stored(type)).ingredients.map(i => i._id)).toEqual(['l2'])
  })

  it.each(KINDS)('staff still cannot choose a supplier (%s)', async type => {
    await seed(type)
    const before = await stored(type)
    const copy = await formCopy(type)
    const [first, second] = copy.ingredients
    const attempts = [
      [{ ...first, supplierId: 'sup1' }, second],
      [first, { ...second, supplierId: 'sup1' }],
      [{ ...first, referenceId: 'p-old', supplierId: 'sup2' }, second],
      [first, second, { ...second, _id: 'l3', supplierId: 'sup1' }],
      [second, { ...first, _id: 'l3', supplierId: 'sup2' }],
    ]
    for (const ingredients of attempts) {
      expect((await put(type, STAFF, { ...copy, ingredients })).status).toBe(403)
      expect(await stored(type)).toEqual(before)
    }
  })

  it.each(KINDS)('the owner clears a supplier (%s)', async type => {
    await seed(type)
    const res = await put(type, OWNER, await formCopy(type, OWNER))
    expect(res.status).toBe(200)
    expect((await stored(type)).ingredients.map(i => i.supplierId)).toEqual([undefined, undefined])
  })
})
