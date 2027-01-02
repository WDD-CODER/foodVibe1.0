'use strict'
/** Plan 862 - /api/v1/waste: log, cancel and read waste; a product entry moves the stock ledger. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const STAFF2 = { userId: 'st2', name: 'עובד ב', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'con1', name: 'יועץ', businessId: 'b1', businessRole: 'consultant' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }
const DAY = 24 * 3_600_000

const post = (user, body) => request(app).post('/api/v1/waste').set(as(user)).send(body)
const voidIt = (user, id) => request(app).post(`/api/v1/waste/${id}/void`).set(as(user)).send({})
const list = (user, qs) => request(app).get(`/api/v1/waste${qs}`).set(as(user))
const lastDay = () => `?from=${Date.now() - DAY}&to=${Date.now() + DAY}`
const body = (extra = {}) => ({ kind: 'product', itemId: 'flour', quantity: 2, unit: 'kg', reason: 'expired', ...extra })
const entries = () => testDb().collection('wasteEntries').find({}).toArray()
const movements = () => testDb().collection('stockMovements').find({}).sort({ sourceLine: 1 }).toArray()
const base = (id, businessId) => ({ _id: id, businessId, schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1 })
/** Makes every ledger insert fail until `allowMovements` runs. */
const refuseMovements = () => testDb().command({ collMod: 'stockMovements', validator: { nope: { $exists: true } } })
const allowMovements = () => testDb().command({ collMod: 'stockMovements', validator: {} })

beforeEach(async () => {
  for (const c of ['wasteEntries', 'stockMovements', 'products', 'recipes', 'dishes', 'taxonomyTerms']) {
    await testDb().collection(c).deleteMany({})
  }
  await testDb().collection('products').insertMany([
    { ...base('flour', 'b1'), nameHebrew: 'קמח', baseUnit: 'kg', purchaseOptions: [] },
    { ...base('gone', 'b1'), nameHebrew: 'ישן', baseUnit: 'kg', purchaseOptions: [], deletedAt: 5 },
    { ...base('other', 'b2'), nameHebrew: 'זר', baseUnit: 'kg', purchaseOptions: [] },
  ])
  await testDb().collection('recipes').insertOne({ ...base('sauce', 'b1'), nameHebrew: 'רוטב' })
  await testDb().collection('dishes').insertOne({ ...base('salad', 'b1'), nameHebrew: 'סלט' })
})

describe('POST /', () => {
  it('stores a product entry with baseQuantity and appends exactly one waste movement', async () => {
    const res = await post(OWNER, body({ quantity: 500, unit: 'gram', station: 'קרים', note: 'מגש' }))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      kind: 'product', itemId: 'flour', itemName: 'קמח', quantity: 500, unit: 'gram', baseQuantity: 0.5,
      reason: 'expired', station: 'קרים', note: 'מגש', businessId: 'b1', createdBy: 'own1', createdByName: 'בעלים',
    })
    const moves = await movements()
    expect(moves).toHaveLength(1)
    expect(moves[0]).toMatchObject({
      productId: 'flour', kind: 'waste', quantity: -0.5, at: res.body.wastedAt, sourceId: res.body._id, businessId: 'b1',
    })
  })

  it('converts a wasted box by the supplier it belongs to', async () => {
    await testDb().collection('products').insertOne({ ...base('salmon', 'b1'), nameHebrew: 'סלמון', baseUnit: 'kg', purchaseOptions: [
      { unitSymbol: 'ארגז', conversionRate: 5, supplierIds: ['a'] },
      { unitSymbol: 'ארגז', conversionRate: 10, supplierIds: ['b'] },
    ] })
    const res = await post(OWNER, body({ itemId: 'salmon', quantity: 1, unit: 'ארגז', supplierId: 'b' }))
    expect(res.body).toMatchObject({ unit: 'ארגז', supplierId: 'b', baseQuantity: 10 })
    expect((await movements())[0].quantity).toBe(-10)
  })

  it('stores a prep and a dish entry with no movement and no baseQuantity; staff may create', async () => {
    const prep = await post(STAFF, body({ kind: 'prep', itemId: 'sauce', unit: 'liter' }))
    const dish = await post(STAFF, body({ kind: 'dish', itemId: 'salad', unit: 'portion' }))
    expect([prep.status, dish.status]).toEqual([201, 201])
    expect(prep.body.itemName).toBe('רוטב')
    expect(dish.body.itemName).toBe('סלט')
    expect(prep.body).not.toHaveProperty('baseQuantity')
    expect(dish.body).not.toHaveProperty('baseQuantity')
    expect(await movements()).toEqual([])
  })

  it.each([
    ['an unknown product', { itemId: 'nope' }],
    ['a deleted product', { itemId: 'gone' }],
    ['a product of another business', { itemId: 'other' }],
    ['an unknown prep', { kind: 'prep', itemId: 'salad' }],
    ['an unknown dish', { kind: 'dish', itemId: 'sauce' }],
    ['a unit that does not convert', { unit: 'liter' }],
    ['a reason off the list', { reason: 'because' }],
    ['a missing reason', { reason: undefined }],
    ['a zero amount', { quantity: 0 }],
    ['a negative amount', { quantity: -1 }],
    ['an amount above 100000', { quantity: 100001 }],
    ['a time in the future', { wastedAt: Date.now() + 2 * DAY }],
    ['a time older than 30 days', { wastedAt: Date.now() - 31 * DAY }],
    ['a client item name', { itemName: 'x' }],
  ])('answers 400 for %s and stores nothing', async (_name, change) => {
    expect((await post(OWNER, body(change))).status).toBe(400)
    expect(await entries()).toEqual([])
    expect(await movements()).toEqual([])
  })

  it('answers 400 for a body of an unknown shape', async () => {
    expect((await post(OWNER, [body()])).status).toBe(400)
    expect((await post(OWNER, { lines: [body()] })).status).toBe(400)
    expect(await entries()).toEqual([])
  })

  it('answers 400 for a repeated body key', async () => {
    const raw = '{"kind":"product","itemId":"flour","quantity":1,"quantity":2,"unit":"kg","reason":"expired"}'
    const res = await request(app).post('/api/v1/waste').set(as(OWNER)).set('Content-Type', 'application/json').send(raw)
    expect(res.status).toBe(400)
    expect(await entries()).toEqual([])
  })

  it('leaves nothing behind and answers 500 when the ledger append fails', async () => {
    await refuseMovements()
    try {
      expect((await post(OWNER, body())).status).toBe(500)
      expect(await entries()).toEqual([])
      expect(await movements()).toEqual([])
    } finally {
      await allowMovements()
    }
  })

  it('answers 401 with no token', async () => {
    expect((await request(app).post('/api/v1/waste').send(body())).status).toBe(401)
  })

  it('cannot be written through the generic data API', async () => {
    expect((await request(app).post('/api/v1/data/wasteEntries').set(as(OWNER)).send(body())).status).toBe(405)
  })
})

describe('POST /:id/void', () => {
  it('sets voidedAt, appends the opposite movement and refuses a second time', async () => {
    const made = (await post(OWNER, body())).body
    const res = await voidIt(OWNER, made._id)
    expect(res.status).toBe(200)
    expect(res.body.voidedAt).toBeGreaterThan(0)
    expect(res.body.voidedBy).toBe('own1')
    expect((await movements()).map(m => m.quantity)).toEqual([-2, 2])
    const again = await voidIt(OWNER, made._id)
    expect(again.status).toBe(409)
    expect(again.body.error).toBe('ALREADY_VOIDED')
    expect(await movements()).toHaveLength(2)
  })

  it('lets staff cancel only their own; the owner and consultant cancel any', async () => {
    const mine = (await post(STAFF, body())).body
    const second = (await post(STAFF, body())).body
    const third = (await post(STAFF, body())).body
    expect((await voidIt(STAFF2, mine._id)).status).toBe(403)
    expect((await voidIt(STAFF, mine._id)).status).toBe(200)
    expect((await voidIt(OWNER, second._id)).status).toBe(200)
    expect((await voidIt(CONSULTANT, third._id)).status).toBe(200)
  })

  it('puts voidedAt back when the opposite movement fails', async () => {
    const made = (await post(OWNER, body())).body
    await refuseMovements()
    try {
      expect((await voidIt(OWNER, made._id)).status).toBe(500)
      expect((await entries())[0]).not.toHaveProperty('voidedAt')
    } finally {
      await allowMovements()
    }
  })

  it('answers 404 for an unknown id and for another business', async () => {
    const made = (await post(OWNER, body())).body
    expect((await voidIt(OWNER, 'nope')).status).toBe(404)
    expect((await voidIt(OUTSIDER, made._id)).status).toBe(404)
    expect((await entries())[0]).not.toHaveProperty('voidedAt')
  })
})

describe('GET /', () => {
  it('returns the range newest first, without voided or foreign entries', async () => {
    const now = Date.now()
    const old = (await post(OWNER, body({ wastedAt: now - 5 * DAY }))).body
    const earlier = (await post(STAFF, body({ wastedAt: now - 3000 }))).body
    const newest = (await post(OWNER, body({ wastedAt: now - 1000 }))).body
    const cancelled = (await post(OWNER, body())).body
    await voidIt(OWNER, cancelled._id)
    const res = await list(STAFF, lastDay())
    expect(res.status).toBe(200)
    expect(res.body.map(e => e._id)).toEqual([newest._id, earlier._id])
    expect(res.body.map(e => e._id)).not.toContain(old._id)
    expect((await list(OUTSIDER, lastDay())).body).toEqual([])
  })

  it.each([
    ['a range over 92 days', `?from=0&to=${93 * DAY}`],
    ['a missing bound', '?from=1'],
    ['a repeated bound', '?from=1&from=2&to=3'],
    ['a bound that is not a number', '?from=a&to=3'],
  ])('answers 400 for %s', async (_name, qs) => {
    expect((await list(OWNER, qs)).status).toBe(400)
  })
})

describe('plan 1057: the event of an entry', () => {
  beforeEach(async () => {
    await testDb().collection('menuEvents').deleteMany({})
    await testDb().collection('menuEvents').insertMany([
      { ...base('wedding', 'b1'), name: 'חתונה - לוי' },
      { ...base('cancelled', 'b1'), name: 'ישן', deletedAt: 5 },
      { ...base('theirs', 'b2'), name: 'זר' },
    ])
  })

  it('stores the event and a copy of its name', async () => {
    const res = await post(OWNER, body({ eventId: 'wedding' }))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ eventId: 'wedding', eventName: 'חתונה - לוי' })
  })

  it('an entry without an event holds neither field', async () => {
    const res = await post(OWNER, body())
    expect(res.status).toBe(201)
    expect(res.body).not.toHaveProperty('eventId')
    expect(res.body).not.toHaveProperty('eventName')
  })

  it.each([
    ['another business', 'theirs'],
    ['a deleted event', 'cancelled'],
    ['an unknown id', 'nope'],
  ])('refuses the event of %s and stores nothing', async (_name, eventId) => {
    const res = await post(OWNER, body({ eventId }))
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('UNKNOWN_EVENT')
    expect(await entries()).toEqual([])
    expect(await movements()).toEqual([])
  })

  it('refuses an event name sent by the client', async () => {
    expect((await post(OWNER, body({ eventId: 'wedding', eventName: 'x' }))).status).toBe(400)
  })

  it('lists the entries of one event, without cancelled ones', async () => {
    const kept = (await post(OWNER, body({ eventId: 'wedding' }))).body
    const gone = (await post(OWNER, body({ eventId: 'wedding' }))).body
    await post(OWNER, body())
    await voidIt(OWNER, gone._id)
    const res = await list(OWNER, '?eventId=wedding')
    expect(res.status).toBe(200)
    expect(res.body.map(entry => entry._id)).toEqual([kept._id])
    expect((await list(OUTSIDER, '?eventId=wedding')).body).toEqual([])
  })

  it('answers 400 for a repeated event or an event beside dates', async () => {
    expect((await list(OWNER, '?eventId=a&eventId=b')).status).toBe(400)
    expect((await list(OWNER, `${lastDay()}&eventId=wedding`)).status).toBe(400)
  })
})
