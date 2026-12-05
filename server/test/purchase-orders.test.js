'use strict'
/** Plan 845: saved supplier orders through /api/v1/data/purchaseOrders. */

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

const OWNER = { userId: 'ownerA', name: 'owner', businessId: 'bizA', businessRole: 'owner' }
const STAFF = { userId: 'staffA', name: 'staff', businessId: 'bizA', businessRole: 'staff' }
const OTHER = { userId: 'ownerB', name: 'other', businessId: 'bizB', businessRole: 'owner' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const url = (rest = '') => `/api/v1/data/purchaseOrders${rest}`
const line = over => ({ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4, ...over })
const body = over => ({
  supplierId: 's1', supplierName: 'ירקן', eventIds: ['e1'], source: 'event', status: 'draft', sendCount: 0,
  lines: [line({ expectedPrice: 12 })], expectedTotal: 48, ...over,
})

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany(['bizA', 'bizB'].map(_id => ({
    _id, name: _id, ownerId: 'o_' + _id, createdAt: 1, internal: false, lastSyncedMasterVersion: 0, modules: [...MODULE_KEYS],
  })))
  clearModuleCache()
})

describe('purchaseOrders', () => {
  it('owner creates a draft order and reads it back', async () => {
    const created = await request(app).post(url()).set(as(OWNER)).send(body())
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ businessId: 'bizA', status: 'draft', expectedTotal: 48 })
    const read = await request(app).get(url(`/${created.body._id}`)).set(as(OWNER))
    expect(read.status).toBe(200)
    expect(read.body.lines[0]).toMatchObject({ name: 'עגבניה', buyQty: 4, expectedPrice: 12 })
    const sent = await request(app).put(url(`/${created.body._id}`)).set(as(OWNER))
      .send({ status: 'sent', sentAt: 5, sentVia: 'whatsapp', sentLines: [line()], sendCount: 1 })
    expect(sent.status).toBe(200)
    expect(sent.body).toMatchObject({ status: 'sent', sendCount: 1, sentVia: 'whatsapp' })
  })

  it('an order of another business is not readable or writable', async () => {
    const created = await request(app).post(url()).set(as(OWNER)).send(body())
    const id = created.body._id
    expect((await request(app).get(url(`/${id}`)).set(as(OTHER))).status).toBe(404)
    expect((await request(app).get(url()).set(as(OTHER))).body).toEqual([])
    expect((await request(app).put(url(`/${id}`)).set(as(OTHER)).send({ note: 'x' })).status).toBe(404)
    expect((await request(app).delete(url(`/${id}`)).set(as(OTHER))).status).toBe(404)
    expect((await testDb().collection('purchaseOrders').findOne({ _id: id })).note).toBeUndefined()
  })

  it('an unknown field or a bad status is 400', async () => {
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ surprise: 1 }))).status).toBe(400)
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ status: 'shipped' }))).status).toBe(400)
  })

  it('a staff-created order is saved without prices', async () => {
    const created = await request(app).post(url()).set(as(STAFF)).send(body())
    expect(created.status).toBe(201)
    const stored = await testDb().collection('purchaseOrders').findOne({ _id: created.body._id })
    expect(stored.expectedTotal).toBeUndefined()
    expect(stored.lines[0].expectedPrice).toBeUndefined()
    expect(stored.lines[0].buyQty).toBe(4)
  })

  it('a staff update of his own order keeps the prices of the stored doc', async () => {
    const created = await request(app).post(url()).set(as(STAFF)).send(body())
    const put = await request(app).put(url(`/${created.body._id}`)).set(as(STAFF))
      .send({ status: 'sent', sentAt: 5, sentLines: [line()], sendCount: 1 })
    expect(put.status).toBe(200)
    const stored = await testDb().collection('purchaseOrders').findOne({ _id: created.body._id })
    expect(stored.status).toBe('sent')
    expect(stored.expectedTotal).toBeUndefined()
  })

  it('a line with a negative or zero quantity is 400', async () => {
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ lines: [line({ buyQty: 0 })] }))).status).toBe(400)
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ lines: [line({ buyQty: -1 })] }))).status).toBe(400)
  })

  it('an order with more than 500 lines is 400', async () => {
    const lines = Array.from({ length: 501 }, (_v, i) => line({ productId: 'p' + i }))
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ lines }))).status).toBe(400)
    const ok = Array.from({ length: 500 }, (_v, i) => line({ productId: 'p' + i }))
    expect((await request(app).post(url()).set(as(OWNER)).send(body({ lines: ok }))).status).toBe(201)
  })

  it('the supplier-and-event index exists', async () => {
    await request(app).post(url()).set(as(OWNER)).send(body())
    const indexes = await testDb().collection('purchaseOrders').indexes()
    const found = indexes.find(i => i.name === 'purchase_orders_business_supplier_event')
    expect(found?.key).toEqual({ businessId: 1, supplierId: 1, eventIds: 1 })
  })
})
