'use strict'
/** Plan 921 - a VAT-rate change writes the old rate onto the invoices that have none, in this business only. */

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
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const BASE = { profitTargetPct: 30, safetyMarginPct: 12.5, overrunThresholdPct: 15 }
const put = (body, who = OWNER) => request(app).put('/api/v1/business/settings').set(as(who)).send({ ...BASE, ...body })
const invoice = (_id, extra = {}) => ({ _id, businessId: 'b1', supplierName: 'ירקן', createdAt: 1, lines: [], ...extra })
const rates = async () => Object.fromEntries((await testDb().collection('invoices').find({}).toArray()).map(d => [d._id, d.vatRatePct]))

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, settings: { ...BASE, vatRatePct: 18 } },
    { _id: 'b2', name: 'business 2', ownerId: 'own2', createdAt: 2, internal: false, lastSyncedMasterVersion: 0 },
  ])
  await db.collection('invoices').insertMany([
    invoice('i1102', { vatIncluded: false, lines: [{ printedName: 'a', lineTotal: 200 }] }),
    invoice('i1106', { vatIncluded: true, lines: [{ printedName: 'a', lineTotal: 118 }] }),
    invoice('i16', { vatRatePct: 16 }),
    invoice('gone', { deletedAt: 5 }),
    invoice('other', { businessId: 'b2' }),
  ])
})

describe('PUT /api/v1/business/settings with a new VAT rate', () => {
  it('writes the old rate onto the live invoices of the business that have none', async () => {
    const res = await put({ vatRatePct: 17 })
    expect(res.status).toBe(200)
    expect(await rates()).toEqual({ i1102: 18, i1106: 18, i16: 16, gone: undefined, other: undefined })
  })

  it('takes the default rate as the old one when none is stored', async () => {
    await testDb().collection('businesses').updateOne({ _id: 'b1' }, { $unset: { settings: '' } })
    expect((await put({ vatRatePct: 17 })).status).toBe(200)
    expect((await rates()).i1102).toBe(18)
  })

  it('stamps nothing when the rate is the same or not sent', async () => {
    expect((await put({ vatRatePct: 18 })).status).toBe(200)
    expect((await put({ profitTargetPct: 31 })).status).toBe(200)
    expect(await rates()).toEqual({ i1102: undefined, i1106: undefined, i16: 16, gone: undefined, other: undefined })
  })

  it('a second change stamps only the invoices that still have no rate', async () => {
    await put({ vatRatePct: 17 })
    await testDb().collection('invoices').insertOne(invoice('late'))
    await put({ vatRatePct: 19 })
    expect(await rates()).toMatchObject({ i1102: 18, i1106: 18, i16: 16, late: 17 })
  })

  it('stamps nothing for a caller who may not edit settings', async () => {
    expect((await put({ vatRatePct: 17 }, STAFF)).status).toBe(403)
    expect((await rates()).i1102).toBeUndefined()
  })
})
