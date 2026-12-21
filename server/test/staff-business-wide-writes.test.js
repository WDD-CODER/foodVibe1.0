'use strict'
/**
 * Plan 918 (F-077): a staff member changes nothing business-wide. Terms, suppliers and venues are refused through the
 * real write routes; his own products and recipes, and supplier orders (Q-007), stay open.
 */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody, recipeBody, supplierBody, venueBody, stored } = require('./helpers/v2-docs')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  for (const c of ['taxonomyTerms', 'suppliers', 'venues', 'products', 'recipes', 'purchaseOrders']) {
    await testDb().collection(c).deleteMany({})
  }
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', businessId: 'b1', businessRole: 'staff' }
const FORBIDDEN = { error: 'FORBIDDEN', messageKey: 'no_permission' }
const url = (type, id = '') => `/api/v1/data/${type}${id ? '/' + id : ''}`
const raw = (type, _id) => testDb().collection(type).findOne({ _id })

/** Stores a doc of business b1 created by `createdBy`. */
async function seed(type, body, _id, createdBy, extra = {}) {
  await testDb().collection(type).insertOne(stored(body, { _id, userId: createdBy, businessId: 'b1', createdBy, ...extra }))
  return raw(type, _id)
}

const expectRefused = res => {
  expect(res.status).toBe(403)
  expect(res.body).toEqual(FORBIDDEN)
}

describe('taxonomy terms', () => {
  const TERMS = [
    { kind: 'course', key: 'staff_test_term', color: '#3B82F6', sortOrder: 0 },
    { kind: 'label', key: 'staff_label', color: '#F59E0B', sortOrder: 0 },
    { kind: 'unit', key: 'staff_unit', gramRate: 500, sortOrder: 0 },
    { kind: 'ingredientCategory', key: 'staff_category', sortOrder: 0 },
  ]

  it.each(TERMS)('staff POST of kind $kind is refused and stores nothing; the owner gets 201', async body => {
    expectRefused(await request(app).post(url('taxonomyTerms')).set(as(STAFF)).send(body))
    expect(await testDb().collection('taxonomyTerms').countDocuments()).toBe(0)
    expect((await request(app).post(url('taxonomyTerms')).set(as(OWNER)).send(body)).status).toBe(201)
  })

  it('staff PUT, DELETE and bulk delete are refused, also on a term he created himself; the owner may', async () => {
    for (const [id, createdBy] of [['t-own', 'own1'], ['t-st', 'st1']]) {
      const before = await seed('taxonomyTerms', { kind: 'ingredientCategory', key: id, sortOrder: 0 }, id, createdBy)
      expectRefused(await request(app).put(url('taxonomyTerms', id)).set(as(STAFF)).send({ sortOrder: 4 }))
      expectRefused(await request(app).delete(url('taxonomyTerms', id)).set(as(STAFF)))
      expectRefused(await request(app).delete(url('taxonomyTerms', 'bulk')).set(as(STAFF)).send({ ids: [id] }))
      expect(await raw('taxonomyTerms', id)).toEqual(before)
      expect((await request(app).put(url('taxonomyTerms', id)).set(as(OWNER)).send({ sortOrder: 4 })).status).toBe(200)
      expect((await request(app).delete(url('taxonomyTerms', id)).set(as(OWNER))).status).toBe(200)
    }
  })
})

describe.each([['suppliers', supplierBody], ['venues', venueBody]])('%s', (type, body) => {
  it('staff POST is refused and stores nothing; the owner gets 201', async () => {
    expectRefused(await request(app).post(url(type)).set(as(STAFF)).send(body()))
    expect(await testDb().collection(type).countDocuments()).toBe(0)
    expect((await request(app).post(url(type)).set(as(OWNER)).send(body())).status).toBe(201)
  })

  it('staff PUT and DELETE are refused, also on one he created himself; the owner may', async () => {
    for (const [id, createdBy] of [['x-own', 'own1'], ['x-st', 'st1']]) {
      const before = await seed(type, body(), id, createdBy)
      expectRefused(await request(app).put(url(type, id)).set(as(STAFF)).send({ nameHebrew: 'שונה' }))
      expectRefused(await request(app).delete(url(type, id)).set(as(STAFF)))
      expect(await raw(type, id)).toEqual(before)
      expect((await request(app).put(url(type, id)).set(as(OWNER)).send({ nameHebrew: 'שונה' })).status).toBe(200)
      expect((await request(app).delete(url(type, id)).set(as(OWNER))).status).toBe(200)
    }
  })

  it('staff cannot bring one back from Trash or empty it; he still reads the list', async () => {
    const before = await seed(type, body(), 'x-trash', 'st1', { deletedAt: Date.now(), deletedBy: 'st1' })
    expectRefused(await request(app).put(url(type, 'x-trash') + '/restore').set(as(STAFF)))
    expectRefused(await request(app).put(url(type, 'trash') + '/restore-all').set(as(STAFF)))
    expectRefused(await request(app).delete(url(type, 'trash')).set(as(STAFF)))
    expect(await raw(type, 'x-trash')).toEqual(before)
    await seed(type, body(), 'x-live', 'own1')
    const list = await request(app).get(url(type)).set(as(STAFF))
    expect(list.status).toBe(200)
    expect(list.body.map(d => d._id)).toEqual(['x-live'])
  })
})

describe('what staff keep', () => {
  it('his own products and recipes are still created', async () => {
    expect((await request(app).post(url('products')).set(as(STAFF)).send(productBody())).status).toBe(201)
    expect((await request(app).post(url('recipes')).set(as(STAFF)).send(recipeBody())).status).toBe(201)
  })

  it('a supplier order is still saved and marked sent (Q-007)', async () => {
    const order = {
      supplierId: 'sup1',
      supplierName: 'ירקות כהן',
      eventIds: ['evt1'],
      source: 'event',
      status: 'draft',
      deliveryDate: '2026-12-20',
      lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4, purchase: { unit: 'box', count: 1 } }],
      sendCount: 0,
    }
    const made = await request(app).post(url('purchaseOrders')).set(as(STAFF)).send(order)
    expect(made.status).toBe(201)
    const sent = await request(app).put(url('purchaseOrders', made.body._id)).set(as(STAFF)).send({ status: 'sent', sentAt: 9, sentVia: 'email', sendCount: 1 })
    expect(sent.status).toBe(200)
    expect((await raw('purchaseOrders', made.body._id)).status).toBe('sent')
  })
})
