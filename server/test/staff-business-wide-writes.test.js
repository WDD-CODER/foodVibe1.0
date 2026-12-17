'use strict'
/** Plan 918 (F-077): staff change no business-wide list (taxonomy terms, suppliers, venues); Q-007: they keep supplier orders. */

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
const count = type => testDb().collection(type).countDocuments()

const post = (user, type, body) => request(app).post(url(type)).set(as(user)).send(body)
const put = (user, type, id, body) => request(app).put(url(type, id)).set(as(user)).send(body)
const del = (user, type, id) => request(app).delete(url(type, id)).set(as(user))

/** A stored doc of business b1; by default one the staff member made himself before the rule. */
async function seed(type, body, _id, extra = {}) {
  const doc = stored(body, { _id, userId: 'st1', businessId: 'b1', createdBy: 'st1', ...extra })
  await testDb().collection(type).insertOne(doc)
  return doc
}

function expectForbidden(res) {
  expect(res.status).toBe(403)
  expect(res.body).toEqual(FORBIDDEN)
}

const TERMS = [
  { kind: 'course', key: 'staff_test_term', color: '#78716C', sortOrder: 0 },
  { kind: 'label', key: 'staff_label', color: '#78716C', autoTriggers: [], sortOrder: 0 },
  { kind: 'unit', key: 'staff_unit', gramRate: 100, sortOrder: 0 },
  { kind: 'ingredientCategory', key: 'staff_category', sortOrder: 0 },
]

describe('taxonomy terms', () => {
  it.each(TERMS)('staff POST of kind $kind is 403 and stores nothing; the owner may', async term => {
    expectForbidden(await post(STAFF, 'taxonomyTerms', term))
    expect(await count('taxonomyTerms')).toBe(0)
    expect((await post(OWNER, 'taxonomyTerms', term)).status).toBe(201)
  })

  it('staff PUT and DELETE of a term are 403, even one he created; the owner may', async () => {
    const before = await seed('taxonomyTerms', { kind: 'ingredientCategory', key: 'veg', sortOrder: 0 }, 't1')
    expectForbidden(await put(STAFF, 'taxonomyTerms', 't1', { sortOrder: 4 }))
    expectForbidden(await del(STAFF, 'taxonomyTerms', 't1'))
    expect(await raw('taxonomyTerms', 't1')).toEqual(before)
    expect((await put(OWNER, 'taxonomyTerms', 't1', { sortOrder: 4 })).status).toBe(200)
    expect((await del(OWNER, 'taxonomyTerms', 't1')).status).toBe(200)
  })
})

describe.each([
  ['suppliers', supplierBody],
  ['venues', venueBody],
])('%s', (type, body) => {
  it('staff POST is 403 and stores nothing; the owner may', async () => {
    expectForbidden(await post(STAFF, type, body()))
    expect(await count(type)).toBe(0)
    expect((await post(OWNER, type, body())).status).toBe(201)
  })

  it('staff PUT and DELETE are 403, even of one he created; the owner may', async () => {
    const before = await seed(type, body(), 'd1')
    expectForbidden(await put(STAFF, type, 'd1', { nameHebrew: 'שונה' }))
    expectForbidden(await del(STAFF, type, 'd1'))
    expectForbidden(await request(app).delete(url(type, 'bulk')).set(as(STAFF)).send({ ids: ['d1'] }))
    expect(await raw(type, 'd1')).toEqual(before)
    expect((await put(OWNER, type, 'd1', { nameHebrew: 'שונה' })).status).toBe(200)
    expect((await del(OWNER, type, 'd1')).status).toBe(200)
  })

  it('staff neither restore nor empty the Trash of it; the owner may', async () => {
    const before = await seed(type, body(), 'd1', { deletedAt: Date.now(), deletedBy: 'own1' })
    expectForbidden(await request(app).put(`${url(type, 'd1')}/restore`).set(as(STAFF)))
    expectForbidden(await request(app).put(`${url(type)}/trash/restore-all`).set(as(STAFF)))
    expectForbidden(await request(app).delete(`${url(type)}/trash`).set(as(STAFF)))
    expect(await raw(type, 'd1')).toEqual(before)
    const restored = await request(app).put(`${url(type)}/trash/restore-all`).set(as(OWNER))
    expect(restored.status).toBe(200)
    expect((await raw(type, 'd1')).deletedAt).toBeUndefined()
  })
})

describe('what staff keep', () => {
  it('their own products and recipes', async () => {
    expect((await post(STAFF, 'products', productBody())).status).toBe(201)
    expect((await post(STAFF, 'recipes', recipeBody())).status).toBe(201)
  })

  it('Q-007: saving a supplier order and marking it sent', async () => {
    const order = {
      supplierId: 'sup1',
      supplierName: 'ירקות כהן',
      eventIds: [],
      source: 'stock',
      status: 'draft',
      deliveryDate: '2026-12-20',
      lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4, purchase: { unit: 'box', count: 1 } }],
      sendCount: 0,
    }
    const made = await post(STAFF, 'purchaseOrders', order)
    expect(made.status).toBe(201)
    const sent = await put(STAFF, 'purchaseOrders', made.body._id, { ...made.body, status: 'sent', sentAt: 5, sentVia: 'whatsapp', sendCount: 1 })
    expect(sent.status).toBe(200)
    expect(await raw('purchaseOrders', made.body._id)).toMatchObject({ status: 'sent', sentAt: 5 })
  })
})
