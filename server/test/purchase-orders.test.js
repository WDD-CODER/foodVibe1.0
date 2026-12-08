'use strict'
/** Plan 845: a saved supplier order through /api/v1/data/purchaseOrders — schema, business scope, money fields, index. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { MODULE_KEYS } = require('../generated/schemas/modules')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const A = 'biz_orders_A'
const B = 'biz_orders_B'
const db = c => testDb().collection(c)
const OWNER = { userId: 'ownerA', name: 'owner', businessId: A, businessRole: 'owner' }
const STAFF = { userId: 'cookA', name: 'cook', businessId: A, businessRole: 'staff' }
const OTHER = { userId: 'ownerB', name: 'other', businessId: B, businessRole: 'owner' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const url = (rest = '') => `/api/v1/data/purchaseOrders${rest}`

const line = (over = {}) => ({ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4, purchase: { unit: 'box', count: 1 }, expectedPrice: 7, ...over })
const orderBody = (over = {}) => ({
  supplierId: 'sup1',
  supplierName: 'ירקות כהן',
  eventIds: ['evt1'],
  source: 'event',
  status: 'draft',
  deliveryDate: '2026-12-20',
  lines: [line()],
  expectedTotal: 28,
  sendCount: 0,
  ...over,
})

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([A, B].map((_id, i) => ({
    _id, name: _id, ownerId: i ? 'ownerB' : 'ownerA', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, modules: [...MODULE_KEYS],
  })))
  clearModuleCache()
})

describe('purchaseOrders', () => {
  it('owner creates a draft order and reads it back', async () => {
    const made = await request(app).post(url()).set(as(OWNER)).send(orderBody())
    expect(made.status).toBe(201)
    expect(made.body).toMatchObject({ businessId: A, createdBy: 'ownerA', status: 'draft', expectedTotal: 28 })

    const read = await request(app).get(url(`/${made.body._id}`)).set(as(OWNER))
    expect(read.status).toBe(200)
    expect(read.body).toMatchObject({ supplierId: 'sup1', eventIds: ['evt1'], lines: [line()], sendCount: 0 })

    const sentLines = [line({ expectedPrice: undefined })].map(({ expectedPrice: _p, ...rest }) => rest)
    const sent = await request(app).put(url(`/${made.body._id}`)).set(as(OWNER))
      .send({ ...read.body, status: 'sent', sentAt: 5, sentVia: 'whatsapp', sentLines, sendCount: 1 })
    expect(sent.status).toBe(200)
    const stored = await db('purchaseOrders').findOne({ _id: made.body._id })
    expect(stored).toMatchObject({ status: 'sent', sentAt: 5, sentVia: 'whatsapp', sendCount: 1, sentLines })

    const list = await request(app).get(url()).set(as(OWNER))
    expect(list.body.map(d => d._id)).toEqual([made.body._id])
  })

  it('an order of another business is not readable or writable', async () => {
    const made = await request(app).post(url()).set(as(OWNER)).send(orderBody())
    const id = made.body._id
    const before = await db('purchaseOrders').findOne({ _id: id })

    expect((await request(app).get(url()).set(as(OTHER))).body).toEqual([])
    expect((await request(app).get(url(`/${id}`)).set(as(OTHER))).status).toBe(404)
    expect((await request(app).put(url(`/${id}`)).set(as(OTHER)).send({ status: 'sent' })).status).toBe(404)
    expect((await request(app).delete(url(`/${id}`)).set(as(OTHER))).status).toBe(404)
    expect(await db('purchaseOrders').findOne({ _id: id })).toEqual(before)
  })

  it('an unknown field or a bad status is 400', async () => {
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ color: 'red' }))).status).toBe(400)
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ status: 'lost' }))).status).toBe(400)
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ lines: [line({ colour: 'x' })] }))).status).toBe(400)
    const made = await request(app).post(url()).set(as(OWNER)).send(orderBody())
    expect((await request(app).put(url(`/${made.body._id}`)).set(as(OWNER)).send({ status: 'lost' })).status).toBe(400)
    expect(await db('purchaseOrders').countDocuments()).toBe(1)
  })

  it('a staff-created order is saved without prices', async () => {
    const made = await request(app).post(url()).set(as(STAFF)).send(orderBody())
    expect(made.status).toBe(201)
    const stored = await db('purchaseOrders').findOne({ _id: made.body._id })
    expect(stored).not.toHaveProperty('expectedTotal')
    expect(stored.lines[0]).not.toHaveProperty('expectedPrice')
    expect(stored.lines[0]).toMatchObject({ productId: 'p1', buyQty: 4 })

    // Staff may update the order they made (status and snapshot), still without prices.
    const { _id, ...rest } = stored
    const put = await request(app).put(url(`/${_id}`)).set(as(STAFF)).send({ ...rest, status: 'sent', sentAt: 9, sendCount: 1 })
    expect(put.status).toBe(200)

    // A staff update never removes the prices an owner saved.
    const owned = await request(app).post(url()).set(as(OWNER)).send(orderBody({ supplierId: 'sup2' }))
    const stripped = { lines: [line({ expectedPrice: undefined })].map(({ expectedPrice: _p, ...l }) => l), status: 'sent' }
    expect((await request(app).put(url(`/${owned.body._id}`)).set(as(STAFF)).send(stripped)).status).toBe(403)
    const kept = await db('purchaseOrders').findOne({ _id: owned.body._id })
    expect(kept).toMatchObject({ expectedTotal: 28, status: 'draft' })
    expect(kept.lines[0].expectedPrice).toBe(7)
  })

  it('a line with a negative or zero quantity is 400', async () => {
    for (const buyQty of [0, -1]) {
      expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ lines: [line({ buyQty })] }))).status).toBe(400)
    }
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ lines: [] }))).status).toBe(400)
    expect(await db('purchaseOrders').countDocuments()).toBe(0)
  })

  it('an order with more than 500 lines is 400', async () => {
    const lines = Array.from({ length: 501 }, (_, i) => line({ productId: `p${i}` }))
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ lines }))).status).toBe(400)
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ lines: lines.slice(0, 500) }))).status).toBe(201)
  })

  it('a stock order with no events is saved', async () => {
    const res = await request(app).post(url()).set(as(OWNER)).send(orderBody({ source: 'stock', eventIds: [] }))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ source: 'stock', eventIds: [], status: 'draft' })
  })

  it('an event order with no events is still 400', async () => {
    for (const source of ['event', 'manual']) {
      expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ source, eventIds: [] }))).status).toBe(400)
    }
    expect(await db('purchaseOrders').countDocuments()).toBe(0)
  })

  it('a stock order cannot list more than 20 events', async () => {
    const eventIds = Array.from({ length: 21 }, (_, i) => `evt${i}`)
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ source: 'stock', eventIds }))).status).toBe(400)
  })

  it('an unknown source is 400', async () => {
    expect((await request(app).post(url()).set(as(OWNER)).send(orderBody({ source: 'robot' }))).status).toBe(400)
  })

  it('the supplier-and-event index exists', async () => {
    const indexes = await db('purchaseOrders').indexes()
    const index = indexes.find(i => i.name === 'purchase_orders_business_supplier_event')
    expect(index).toBeDefined()
    expect(index.key).toEqual({ businessId: 1, supplierId: 1, eventIds: 1 })
    expect(index.unique).toBeFalsy()
  })
})
