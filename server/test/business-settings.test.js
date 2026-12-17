'use strict'
/** Plan 429 - business settings: defaults on read, owner-only validated write, same-business writes only. */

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
const OWNER_Y = { userId: 'own2', name: 'owner2', businessId: 'b2', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const MONTH_TARGETS = { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 }
const DEFAULTS = { profitTargetPct: 25, safetyMarginPct: 10, overrunThresholdPct: 10, priceRiseAlertPct: 5, vatRatePct: 18, dealerType: 'murshe', monthTargets: MONTH_TARGETS, deliveryCommission: { woltPct: 0, tenBisPct: 0 } }
const VALID = { profitTargetPct: 30, safetyMarginPct: 12.5, overrunThresholdPct: 15 }
const URL = '/api/v1/business'
const put = (body, who = OWNER) => request(app).put(`${URL}/settings`).set(as(who)).send(body)
const stored = id => testDb().collection('businesses').findOne({ _id: id })

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
    { _id: 'b2', name: 'business 2', ownerId: 'own2', createdAt: 2, internal: false, lastSyncedMasterVersion: 0 },
  ])
})

describe('GET /api/v1/business settings', () => {
  it('fills the defaults when nothing is stored, and writes nothing', async () => {
    const res = await request(app).get(URL).set(as(OWNER))
    expect(res.status).toBe(200)
    expect(res.body.settings).toEqual(DEFAULTS)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it('fills only the missing keys of a partly stored settings object', async () => {
    await testDb().collection('businesses').updateOne({ _id: 'b1' }, { $set: { settings: { profitTargetPct: 40 } } })
    const res = await request(app).get(URL).set(as(OWNER))
    expect(res.body.settings).toEqual({ ...DEFAULTS, profitTargetPct: 40 })
  })

  it('plan 917: staff get the defaults, without month targets, pay rates or the baseline', async () => {
    const labourRates = [{ roleKey: 'chef', roleName: 'שף', rate: 1200, unit: 'event' }]
    await testDb().collection('businesses').updateOne({ _id: 'b1' }, { $set: { settings: { profitTargetPct: 40, vatRatePct: 17, labourRates }, baseline: { revenue: 1 } } })
    const res = await request(app).get(URL).set(as(STAFF))
    expect(res.status).toBe(200)
    const { monthTargets: _t, ...defaultsWithoutTargets } = DEFAULTS
    expect(res.body.settings).toEqual(defaultsWithoutTargets)
    expect(res.body.baseline).toBeUndefined()
    expect(res.body.name).toBe('business 1')
    const owner = await request(app).get(URL).set(as(OWNER))
    expect(owner.body.settings).toMatchObject({ profitTargetPct: 40, vatRatePct: 17, labourRates })
    expect(owner.body.baseline).toEqual({ revenue: 1 })
  })
})

describe('PUT /api/v1/business/settings', () => {
  it('keeps a stored priceRiseAlertPct when the body has none, and replaces it when the body has one (plan 616)', async () => {
    await testDb().collection('businesses').updateOne({ _id: 'b1' }, { $set: { settings: { ...VALID, priceRiseAlertPct: 8 } } })
    const keep = await put({ ...VALID, profitTargetPct: 31 })
    expect(keep.status).toBe(200)
    expect((await stored('b1')).settings.priceRiseAlertPct).toBe(8)
    const replace = await put({ ...VALID, priceRiseAlertPct: 12 })
    expect(replace.status).toBe(200)
    expect((await stored('b1')).settings.priceRiseAlertPct).toBe(12)
  })

  it('stores no priceRiseAlertPct for a three-number body when none was stored (plan 616)', async () => {
    const res = await put(VALID)
    expect(res.status).toBe(200)
    expect((await stored('b1')).settings).toEqual(VALID)
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings.priceRiseAlertPct).toBe(5)
  })

  it('stores a VAT rate and dealer type, and a three-number body keeps them (plan 723)', async () => {
    const res = await put({ ...VALID, vatRatePct: 17, dealerType: 'patur' })
    expect(res.status).toBe(200)
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings).toMatchObject({ vatRatePct: 17, dealerType: 'patur' })
    expect((await put({ ...VALID, profitTargetPct: 31 })).status).toBe(200)
    expect((await stored('b1')).settings).toMatchObject({ vatRatePct: 17, dealerType: 'patur', profitTargetPct: 31 })
  })

  it('stores dealer type company and reads it back (plan 879)', async () => {
    expect((await put({ ...VALID, dealerType: 'company' })).status).toBe(200)
    expect((await stored('b1')).settings.dealerType).toBe('company')
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings.dealerType).toBe('company')
  })

  it('refuses vatRatePct 101 and an unknown dealer type with 400 (plan 723)', async () => {
    expect((await put({ ...VALID, vatRatePct: 101 })).status).toBe(400)
    expect((await put({ ...VALID, dealerType: 'x' })).status).toBe(400)
    expect((await put({ ...VALID, dealerType: 'bogus' })).status).toBe(400)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it('staff cannot change the VAT rate (plan 723)', async () => {
    expect((await put({ ...VALID, vatRatePct: 17 }, STAFF)).status).toBe(403)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it('consultant is refused with 403 and nothing changes (plan 723)', async () => {
    await testDb().collection('businessAccess').insertOne({ _id: 'g1', userId: 'c1', businessId: 'b1', role: 'consultant', grantedBy: 'own1', grantedByName: 'owner1', grantedAt: 1 })
    const consultant = { userId: 'c1', name: 'c', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'b2', acting: 'consultant' }
    expect((await put({ ...VALID, vatRatePct: 17 }, consultant)).status).toBe(403)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it('owner saves valid numbers and the next GET returns them', async () => {
    const res = await put(VALID)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ settings: VALID })
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings).toEqual({ ...VALID, priceRiseAlertPct: 5, vatRatePct: 18, dealerType: 'murshe', monthTargets: MONTH_TARGETS, deliveryCommission: { woltPct: 0, tenBisPct: 0 } })
  })

  it('stores deliveryCommission, keeps it when a later body leaves it out, and refuses a bad one (plan 866)', async () => {
    const deliveryCommission = { woltPct: 25, tenBisPct: 28.5 }
    expect((await put({ ...VALID, deliveryCommission })).status).toBe(200)
    expect((await stored('b1')).settings.deliveryCommission).toEqual(deliveryCommission)
    expect((await put({ ...VALID, profitTargetPct: 31 })).status).toBe(200)
    expect((await stored('b1')).settings.deliveryCommission).toEqual(deliveryCommission)
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings.deliveryCommission).toEqual(deliveryCommission)
    expect((await put({ ...VALID, deliveryCommission: { woltPct: 100, tenBisPct: 0 } })).status).toBe(400)
    expect((await put({ ...VALID, deliveryCommission: { woltPct: -1, tenBisPct: 0 } })).status).toBe(400)
    expect((await put({ ...VALID, deliveryCommission: { woltPct: 10 } })).status).toBe(400)
  })

  it('stores monthTargets, keeps them when a later body leaves them out, and refuses a bad one (plan 727)', async () => {
    const monthTargets = { foodPct: 30, labourPct: 31, primePct: 61, fixedPct: 22, profitPct: 8 }
    expect((await put({ ...VALID, monthTargets })).status).toBe(200)
    expect((await stored('b1')).settings.monthTargets).toEqual(monthTargets)
    expect((await put({ ...VALID, profitTargetPct: 31 })).status).toBe(200)
    expect((await stored('b1')).settings.monthTargets).toEqual(monthTargets)
    const get = await request(app).get(URL).set(as(OWNER))
    expect(get.body.settings.monthTargets).toEqual(monthTargets)
    expect((await put({ ...VALID, monthTargets: { ...monthTargets, foodPct: 101 } })).status).toBe(400)
    expect((await put({ ...VALID, monthTargets: { foodPct: 30 } })).status).toBe(400)
  })

  it('staff cannot change the default month targets (plan 727)', async () => {
    expect((await put({ ...VALID, monthTargets: MONTH_TARGETS }, STAFF)).status).toBe(403)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it.each([
    ['target 100', { ...VALID, profitTargetPct: 100 }, 'profitTargetPct'],
    ['target -1', { ...VALID, profitTargetPct: -1 }, 'profitTargetPct'],
    ['margin 100', { ...VALID, safetyMarginPct: 100 }, 'safetyMarginPct'],
    ['overrun 0', { ...VALID, overrunThresholdPct: 0 }, 'overrunThresholdPct'],
    ['string value', { ...VALID, profitTargetPct: '30' }, 'profitTargetPct'],
    ['missing key', { profitTargetPct: 30, safetyMarginPct: 10 }, 'overrunThresholdPct'],
  ])('refuses %s with 400 and an issue on the field', async (_label, body, field) => {
    const res = await put(body)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
    expect(res.body.issues.some(i => i.path === field)).toBe(true)
    expect((await stored('b1')).settings).toBeUndefined()
  })

  it('refuses an unknown key', async () => {
    const res = await put({ ...VALID, foo: 1 })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
  })

  it('staff gets 403 and the stored values stay unchanged', async () => {
    await put(VALID)
    const res = await put({ ...VALID, profitTargetPct: 50 }, STAFF)
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'FORBIDDEN', messageKey: 'no_permission' })
    expect((await stored('b1')).settings).toEqual(VALID)
  })

  it('returns 404 and writes nothing when the business in the token does not exist', async () => {
    const res = await put(VALID, { userId: 'own9', name: 'owner9', businessId: 'gone', businessRole: 'owner' })
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Business not found' })
  })

  it('anonymous gets 401', async () => {
    expect((await request(app).put(`${URL}/settings`).send(VALID)).status).toBe(401)
  })

  it('an owner only ever writes their own business', async () => {
    const res = await put({ ...VALID, profitTargetPct: 45 }, OWNER_Y)
    expect(res.status).toBe(200)
    expect((await stored('b2')).settings.profitTargetPct).toBe(45)
    expect((await stored('b1')).settings).toBeUndefined()
  })
})
