'use strict'
/** Plan 830 - event labour by role: schemas, role rates in the settings, closing money rule, stats and report. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { computeMetrics } = require('../services/business-report')
const { jerusalemDate } = require('../middleware/usage')
const S = { ...require('../generated/schemas/entities'), ...require('../generated/schemas/entities/menu-event.schema') }

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const DAY = 86400000
const ago = days => Date.now() - days * DAY

const LINE = { roleKey: 'r1', roleName: 'טבח', count: 2, hours: 5, rate: 80, unit: 'hour' }
const RATES = [{ key: 'r1', name: 'טבח', rate: 80, unit: 'hour' }, { key: 'r2', name: 'מלצר', rate: 300, unit: 'event' }]
const SETTINGS = { profitTargetPct: 30, safetyMarginPct: 12.5, overrunThresholdPct: 15 }

describe('labour schemas', () => {
  const eventWith = labour => S.menuEventSchema.safeParse(stored(menuEventBody({ eventDate: '2026-12-01' }), { _id: 'e1', userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: 'e1', _userModified: false, stageHistory: [], notes: [], labour }))
  const line = (extra = {}) => ({ ...LINE, ...extra })

  it('accepts a labour line', () => {
    expect(S.labourLineSchema.safeParse(line()).success).toBe(true)
    expect(S.labourLineSchema.safeParse({ roleKey: 'r2', roleName: 'מלצר', count: 3, rate: 300, unit: 'event' }).success).toBe(true)
  })
  it.each([
    ['count 0', { count: 0 }],
    ['a negative rate', { rate: -1 }],
    ['a unit other than hour or event', { unit: 'day' }],
    ['a fractional count', { count: 1.5 }],
  ])('refuses %s', (_name, extra) => {
    expect(S.labourLineSchema.safeParse(line(extra)).success).toBe(false)
  })
  it('refuses a 21st line on an event', () => {
    expect(eventWith(Array.from({ length: 20 }, () => line())).success).toBe(true)
    expect(eventWith(Array.from({ length: 21 }, () => line())).success).toBe(false)
  })
  it('settings: unique names ignoring case, at most 20 roles', () => {
    expect(S.businessSettingsSchema.safeParse({ ...SETTINGS, labourRates: RATES }).success).toBe(true)
    expect(S.businessSettingsSchema.safeParse({ ...SETTINGS, labourRates: [RATES[0], { ...RATES[1], name: 'טבח' }] }).success).toBe(false)
    expect(S.businessSettingsSchema.safeParse({ ...SETTINGS, labourRates: [{ key: 'a', name: 'Cook', rate: 1, unit: 'hour' }, { key: 'b', name: 'cook', rate: 1, unit: 'hour' }] }).success).toBe(false)
    expect(S.businessSettingsSchema.safeParse({ ...SETTINGS, labourRates: Array.from({ length: 21 }, (_, i) => ({ key: 'k' + i, name: 'n' + i, rate: 1, unit: 'hour' })) }).success).toBe(false)
  })
})

describe('role rates on PUT /business/settings', () => {
  const put = (body, who = OWNER) => request(app).put('/api/v1/business/settings').set(as(who)).send(body)
  const storedBiz = () => testDb().collection('businesses').findOne({ _id: 'b1' })

  beforeEach(async () => {
    const db = testDb()
    await db.collection('businesses').deleteMany({})
    await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  })

  it('saves labourRates and reads them back', async () => {
    const res = await put({ ...SETTINGS, labourRates: RATES })
    expect(res.status).toBe(200)
    expect((await storedBiz()).settings.labourRates).toEqual(RATES)
    const get = await request(app).get('/api/v1/business').set(as(OWNER))
    expect(get.body.settings.labourRates).toEqual(RATES)
  })

  it('a PUT without labourRates keeps the stored list', async () => {
    await put({ ...SETTINGS, labourRates: RATES })
    const res = await put({ ...SETTINGS, profitTargetPct: 40 })
    expect(res.status).toBe(200)
    const after = (await storedBiz()).settings
    expect(after.profitTargetPct).toBe(40)
    expect(after.labourRates).toEqual(RATES)
  })

  it('refuses a duplicate role name (400) and a staff PUT (403)', async () => {
    expect((await put({ ...SETTINGS, labourRates: [RATES[0], { ...RATES[1], name: 'טבח' }] })).status).toBe(400)
    expect((await put({ ...SETTINGS, labourRates: RATES }, STAFF)).status).toBe(403)
  })
})

describe('actualLabourCosts on PUT /events/:id/closing', () => {
  const snapshot = {
    at: 1000, frozenAt: 3, suppliers: [{ supplierId: 's1', name: 'ירקן', plannedCost: 1000 }],
    extraCosts: 0, labourCost: 500, plannedRevenue: 10000, plannedProfit: 8500, plannedProfitPct: 85,
  }
  const baseClosing = () => ({ suppliers: [{ supplierId: 's1', name: 'ירקן', planned: 1000, arrived: false, hasInvoice: false, photos: [] }] })
  const raw = id => testDb().collection('menuEvents').findOne({ _id: id })
  const put = (id, user, closing) => request(app).put(`/api/v1/events/${id}/closing`).set(as(user)).send({ closing })

  beforeEach(async () => {
    await testDb().collection('menuEvents').deleteMany({})
    await testDb().collection('menuEvents').insertOne(stored(menuEventBody({ eventDate: '2026-12-01' }), {
      _id: 'e1', userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: 'e1', _userModified: false,
      stage: 'post_production', closedAt: 5, planSnapshot: snapshot, stageHistory: [], notes: [], closing: baseClosing(),
    }))
  })

  it('the owner stores it', async () => {
    const res = await put('e1', OWNER, { ...baseClosing(), actualLabourCosts: 900 })
    expect(res.status).toBe(200)
    expect((await raw('e1')).closing.actualLabourCosts).toBe(900)
  })

  it('a staff change of it is money: refused and nothing stored', async () => {
    const res = await put('e1', STAFF, { ...baseClosing(), actualLabourCosts: 900 })
    expect(res.status).toBe(403)
    expect((await raw('e1')).closing.actualLabourCosts).toBeUndefined()
  })
})

describe('labour in stats and report accuracy', () => {
  // planned revenue 10000 / 40 %; suppliers 5000 + extra 1000 against actual revenue 10000
  const finishedDoc = (id, labour) => ({
    _id: id, businessId: 'bS', userId: 'x', name: 'ev ' + id, stage: 'finished', createdAt: ago(5), closedAt: ago(3),
    eventDate: jerusalemDate(ago(100)),
    pricing: { revenue: 10000 },
    planSnapshot: { suppliers: [{ supplierId: 's1', name: 'S', plannedCost: 5000 }], extraCosts: 1000, plannedRevenue: 10000, plannedProfit: 4000, plannedProfitPct: 40 },
    closing: {
      suppliers: [{ supplierId: 's1', name: 'S', planned: 5000, actualPaid: 5000, arrived: true, hasInvoice: true, photos: [] }],
      actualRevenue: 10000, finishedAt: ago(1), ...(labour !== undefined ? { actualLabourCosts: labour } : {}),
    },
  })

  it('the dashboard accuracy cost includes the labour', async () => {
    const db = testDb()
    for (const c of ['users', 'businesses', 'menuEvents']) await db.collection(c).deleteMany({})
    await db.collection('users').insertOne({ _id: 'ownS', email: 'owns@test.invalid', name: 'S', businessId: 'bS', businessRole: 'owner' })
    await db.collection('businesses').insertOne({ _id: 'bS', name: 'S', ownerId: 'ownS', createdAt: ago(200), internal: false })
    await db.collection('menuEvents').insertOne(finishedDoc('s1', 1000))
    const res = await request(app).get('/api/v1/stats/business?period=30').set(as({ userId: 'ownS', businessId: 'bS', businessRole: 'owner' }))
    expect(res.status).toBe(200)
    // costs 5000 + 1000 + 1000 = 7000 -> profit 30 % against a planned 40 %
    expect(res.body.cards.accuracy.avgActualProfitPct).toBeCloseTo(30, 9)
    expect(res.body.cards.accuracy.avgAccuracyPts).toBeCloseTo(-10, 9)
  })

  it('computeMetrics counts the labour in the report accuracy', () => {
    const win = { hasMs: () => true, hasDate: () => true }
    const m = computeMetrics(['a', 'b', 'c'].map(id => finishedDoc(id, 1000)), [], win)
    expect(m.pricingAccuracyPts.value).toBeCloseTo(-10, 9)
    const planned = ['a', 'b', 'c'].map(id => {
      const doc = finishedDoc(id)
      doc.planSnapshot = { ...doc.planSnapshot, labourCost: 1000 }
      return doc
    })
    expect(computeMetrics(planned, [], win).pricingAccuracyPts.value).toBeCloseTo(-10, 9)
    expect(computeMetrics(['a', 'b', 'c'].map(id => finishedDoc(id)), [], win).pricingAccuracyPts.value).toBeCloseTo(0, 9)
  })
})
