'use strict'
/** Plan 921 - a VAT-rate change keeps the rate on invoices that were made before it. */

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
const base = { profitTargetPct: 25, safetyMarginPct: 10, overrunThresholdPct: 10 }
const put = vatRatePct => request(app).put('/api/v1/business/settings').set(as(OWNER)).send(vatRatePct === undefined ? base : { ...base, vatRatePct })
const invoice = (id, extra = {}) => ({ _id: id, businessId: 'b1', supplierName: 'ספק', source: 'pdf', lines: [], createdAt: 1, ...extra })
const rate = async id => (await testDb().collection('invoices').findOne({ _id: id })).vatRatePct

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, settings: { ...base, vatRatePct: 18 } })
  await db.collection('invoices').insertMany([
    invoice('1102', { vatIncluded: false }),
    invoice('1106', { vatIncluded: true }),
    invoice('x16', { vatRatePct: 16 }),
    invoice('gone', { deletedAt: 5 }),
    invoice('other', { businessId: 'b2' })
  ])
})

describe('settings save and invoice VAT rate', () => {
  it('changing 18 to 17 stamps 18 on invoices with no rate and keeps the one that has 16', async () => {
    const res = await put(17)
    expect(res.status).toBe(200)
    expect(await rate('1102')).toBe(18)
    expect(await rate('1106')).toBe(18)
    expect(await rate('x16')).toBe(16)
    expect(await rate('gone')).toBeUndefined()
    expect(await rate('other')).toBeUndefined()
  })

  it('a save that does not change the rate stamps nothing', async () => {
    await put(18)
    await put(undefined)
    expect(await rate('1102')).toBeUndefined()
  })

  it('a second change 17 to 19 stamps only invoices that still have no rate', async () => {
    await put(17)
    await testDb().collection('invoices').insertOne(invoice('new1'))
    await put(19)
    expect(await rate('1102')).toBe(18)
    expect(await rate('new1')).toBe(17)
  })
})
