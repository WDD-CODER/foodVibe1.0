'use strict'
/** Plan 831 - ad-hoc purchases in the event closing: rules, survival across the other routes, stats and report. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { computeMetrics } = require('../services/business-report')
const { jerusalemDate } = require('../middleware/usage')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  await testDb().collection('menuEvents').deleteMany({})
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const url = (id, rest = '') => `/api/v1/events/${id}${rest}`
const PHOTO = 'https://res.cloudinary.com/demo/image/upload/receipt.jpg'

const snapshot = (extra = {}) => ({
  at: 1000,
  suppliers: [
    { supplierId: 's1', name: 'ירקן', plannedCost: 1000 },
    { supplierId: 's2', name: 'קצב', plannedCost: 2000 },
  ],
  extraCosts: 1000,
  plannedRevenue: 10000,
  plannedProfit: 6000,
  plannedProfitPct: 60,
  ...extra,
})

async function seed(id, extra = {}) {
  const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
    _id: id, userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: id, _userModified: false,
    stage: 'post_production', closedAt: 5, planSnapshot: snapshot({ frozenAt: 3 }), stageHistory: [], notes: [], ...extra,
  })
  await testDb().collection('menuEvents').insertOne(doc)
  return doc
}
const raw = id => testDb().collection('menuEvents').findOne({ _id: id })
const put = (id, rest, user, body) => request(app).put(url(id, rest)).set(as(user)).send(body)
const post = (id, rest, user, body = {}) => request(app).post(url(id, rest)).set(as(user)).send(body)

const baseClosing = () => ({
  suppliers: [
    { supplierId: 's1', name: 'ירקן', planned: 1000, arrived: false, hasInvoice: false, photos: [] },
    { supplierId: 's2', name: 'קצב', planned: 2000, arrived: false, hasInvoice: false, photos: [] },
  ],
})
const purchase = (id, extra = {}) => ({ _id: id, store: 'שוק הכרמל', amount: 250, photos: [], ...extra })
const withPurchases = (...list) => ({ ...baseClosing(), purchases: list })

describe('purchases on PUT /:id/closing', () => {
  it('the owner stores purchases and reads them back unchanged', async () => {
    await seed('e1')
    const list = [purchase('p1', { place: 'חיפה', note: 'קבלה בתיק', photos: [PHOTO] }), purchase('p2', { store: 'מאפייה', amount: 80 })]
    const res = await put('e1', '/closing', OWNER, { closing: withPurchases(...list) })
    expect(res.status).toBe(200)
    expect((await raw('e1')).closing.purchases).toEqual(list)
    expect(res.body.closing.purchases).toEqual(list)
  })

  it('the owner edits one amount and removes another', async () => {
    await seed('e1', { closing: withPurchases(purchase('p1'), purchase('p2', { amount: 80 })) })
    const res = await put('e1', '/closing', OWNER, { closing: withPurchases(purchase('p1', { amount: 300 })) })
    expect(res.status).toBe(200)
    expect((await raw('e1')).closing.purchases).toEqual([purchase('p1', { amount: 300 })])
  })

  it('staff cannot add a purchase (403) and nothing is stored', async () => {
    await seed('e1', { closing: baseClosing() })
    const res = await put('e1', '/closing', STAFF, { closing: withPurchases(purchase('p1')) })
    expect(res.status).toBe(403)
    expect((await raw('e1')).closing).toEqual(baseClosing())
  })

  it('a staff tick on an older copy without purchases keeps the stored purchases', async () => {
    await seed('e1', { closing: withPurchases(purchase('p1')) })
    const stale = baseClosing()
    stale.suppliers[0] = { ...stale.suppliers[0], arrived: true }
    const res = await put('e1', '/closing', STAFF, { closing: stale })
    expect(res.status).toBe(200)
    const after = (await raw('e1')).closing
    expect(after.purchases).toEqual([purchase('p1')])
    expect(after.suppliers[0].arrived).toBe(true)
  })

  it.each([
    ['a negative amount', () => withPurchases(purchase('p1', { amount: -1 }))],
    ['an empty store', () => withPurchases(purchase('p1', { store: '  ' }))],
    ['a photo not on Cloudinary', () => withPurchases(purchase('p1', { photos: ['https://example.com/a.jpg'] }))],
    ['11 photos on one purchase', () => withPurchases(purchase('p1', { photos: Array.from({ length: 11 }, () => PHOTO) }))],
    ['101 purchases', () => withPurchases(...Array.from({ length: 101 }, (_, i) => purchase('p' + i)))],
  ])('refuses %s (400)', async (_name, make) => {
    await seed('e1')
    const res = await put('e1', '/closing', OWNER, { closing: make() })
    expect(res.status).toBe(400)
  })

  it('refuses two purchases with the same id (DUPLICATE_PURCHASE)', async () => {
    await seed('e1')
    const res = await put('e1', '/closing', OWNER, { closing: withPurchases(purchase('p1'), purchase('p1', { store: 'אחר' })) })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('DUPLICATE_PURCHASE')
  })
})

describe('purchases survive the other routes', () => {
  it('refresh-plan keeps them', async () => {
    await seed('e1', { closing: withPurchases(purchase('p1')) })
    const res = await post('e1', '/refresh-plan', OWNER, { planSnapshot: snapshot({ plannedProfit: 5500 }) })
    expect(res.status).toBe(200)
    expect((await raw('e1')).closing.purchases).toEqual([purchase('p1')])
  })

  it('finish then reopen keeps them, and a finished event is locked (409)', async () => {
    await seed('e1', { closing: withPurchases(purchase('p1', { photos: [PHOTO] })) })
    const fin = await post('e1', '/finish', OWNER)
    expect(fin.status).toBe(200)
    expect(fin.body.closing.purchases).toEqual([purchase('p1', { photos: [PHOTO] })])
    const locked = await put('e1', '/closing', OWNER, { closing: withPurchases(purchase('p1', { amount: 1 })) })
    expect(locked.status).toBe(409)
    const re = await post('e1', '/reopen', OWNER)
    expect(re.status).toBe(200)
    expect((await raw('e1')).closing.purchases).toEqual([purchase('p1', { photos: [PHOTO] })])
  })
})

describe('purchases count as costs on the dashboard and in the report', () => {
  const DAY = 86400000
  const ago = days => Date.now() - days * DAY
  // planned revenue 10000 / 60 %; suppliers 5000 + extra 1000 (+ purchases) against actual revenue 10000
  const finishedDoc = (id, purchases) => ({
    _id: id, businessId: 'bS', userId: 'x', name: 'ev ' + id, stage: 'finished', createdAt: ago(5), closedAt: ago(3),
    eventDate: jerusalemDate(ago(100)),
    pricing: { revenue: 10000 },
    planSnapshot: { suppliers: [{ supplierId: 's1', name: 'S', plannedCost: 5000 }], extraCosts: 1000, plannedRevenue: 10000, plannedProfit: 4000, plannedProfitPct: 40 },
    closing: {
      suppliers: [{ supplierId: 's1', name: 'S', planned: 5000, actualPaid: 5000, arrived: true, hasInvoice: true, photos: [] }],
      actualRevenue: 10000, finishedAt: ago(1), ...(purchases ? { purchases } : {}),
    },
  })

  it('the dashboard accuracy cost includes the purchases', async () => {
    const db = testDb()
    for (const c of ['users', 'businesses']) await db.collection(c).deleteMany({})
    await db.collection('users').insertOne({ _id: 'ownS', email: 'owns@test.invalid', name: 'S', businessId: 'bS', businessRole: 'owner' })
    await db.collection('businesses').insertOne({ _id: 'bS', name: 'S', ownerId: 'ownS', createdAt: ago(200), internal: false })
    await db.collection('menuEvents').insertOne(finishedDoc('s1', [purchase('p1', { amount: 1000 })]))
    const res = await request(app).get('/api/v1/stats/business?period=30').set(as({ userId: 'ownS', businessId: 'bS', businessRole: 'owner' }))
    expect(res.status).toBe(200)
    // costs 5000 + 1000 + 1000 = 7000 -> profit 30 % against a planned 40 %
    expect(res.body.cards.accuracy.avgActualProfitPct).toBeCloseTo(30, 9)
    expect(res.body.cards.accuracy.avgAccuracyPts).toBeCloseTo(-10, 9)
  })

  it('computeMetrics counts the purchases in the report accuracy', () => {
    const events = ['a', 'b', 'c'].map(id => finishedDoc(id, [purchase('p1', { amount: 1000 })]))
    const win = { hasMs: () => true, hasDate: () => true }
    const m = computeMetrics(events, [], win)
    expect(m.pricingAccuracyPts.value).toBeCloseTo(-10, 9)
    const without = computeMetrics(['a', 'b', 'c'].map(id => finishedDoc(id)), [], win)
    expect(without.pricingAccuracyPts.value).toBeCloseTo(0, 9)
  })
})
