'use strict'
/** Plan 856 - GET /api/v1/price-history?productId= : the read-only price trail of one product. */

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
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const CONSULTANT = { userId: 'con1', name: 'consultant1', businessId: 'b1', businessRole: 'consultant' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const OTHER_OWNER = { userId: 'own2', name: 'owner2', businessId: 'b2', businessRole: 'owner' }

const get = (query, who = OWNER) => request(app).get('/api/v1/price-history').query(query).set(as(who))
const row = (n, extra = {}) => ({
  _id: `h${n}`, businessId: 'b1', productId: 'p1', supplierId: 'sup1', price: 10 + n, prevPrice: 9 + n,
  changePct: 5, at: 1000 + n, by: 'own1', source: 'manual', ...extra,
})

beforeEach(async () => {
  const col = testDb().collection('priceHistory')
  await col.deleteMany({})
  await col.insertMany([
    row(1), row(3, { source: 'invoice', invoiceId: 'inv1' }), row(2, { source: 'import' }),
    row(9, { productId: 'p2' }), row(8, { businessId: 'b2', productId: 'p8' }),
  ])
})

describe('GET /api/v1/price-history', () => {
  it('needs a token', async () => {
    expect((await request(app).get('/api/v1/price-history').query({ productId: 'p1' })).status).toBe(401)
  })

  it('the owner gets the rows newest first, without ids', async () => {
    const res = await get({ productId: 'p1' })
    expect(res.status).toBe(200)
    expect(res.body.map(r => r.at)).toEqual([1003, 1002, 1001])
    expect(res.body[0]).toEqual({ supplierId: 'sup1', price: 13, prevPrice: 12, changePct: 5, at: 1003, source: 'invoice', invoiceId: 'inv1' })
    for (const r of res.body) {
      expect(r).not.toHaveProperty('_id')
      expect(r).not.toHaveProperty('businessId')
    }
  })

  it('a consultant gets the rows', async () => {
    const res = await get({ productId: 'p1' }, CONSULTANT)
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(3)
  })

  it('staff get 403', async () => {
    expect((await get({ productId: 'p1' }, STAFF)).status).toBe(403)
  })

  it('a product of another business gives an empty list', async () => {
    const res = await get({ productId: 'p1' }, OTHER_OWNER)
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  it('a missing, empty or 65-character productId is 400 BAD_PRODUCT', async () => {
    for (const query of [{}, { productId: '' }, { productId: 'x'.repeat(65) }]) {
      const res = await get(query)
      expect(res.status).toBe(400)
      expect(res.body).toEqual({ error: 'BAD_PRODUCT' })
    }
    expect((await get({ productId: 'x'.repeat(64) })).status).toBe(200)
  })

  it('returns at most 200 rows', async () => {
    const many = Array.from({ length: 205 }, (_, i) => row(100 + i, { _id: `m${i}`, productId: 'p3' }))
    await testDb().collection('priceHistory').insertMany(many)
    const res = await get({ productId: 'p3' })
    expect(res.body).toHaveLength(200)
    expect(res.body[0].at).toBe(1000 + 204 + 100)
  })
})
