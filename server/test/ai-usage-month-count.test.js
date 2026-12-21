'use strict'
/** Plan 945 (R-D15): the AI number an owner is shown is this Israel month's real model calls from the usage log. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { monthOf } = require('../services/ai-allowance')
const { jerusalemDate } = require('../middleware/usage')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const row = (extra = {}) => ({
  businessId: 'bCount', feature: 'parse_text', day: jerusalemDate(Date.now()), ok: true, outcome: 'accepted', at: Date.now(), ...extra,
})
const rows = n => Array.from({ length: n }, () => row())
const OWNER = { userId: 'uCount', businessId: 'bCount', businessRole: 'owner' }
const mine = () => request(app).get('/api/v1/ai/usage').set({ Authorization: `Bearer ${signTestToken(OWNER)}` })

beforeEach(async () => {
  const db = testDb()
  for (const c of ['aiUsage', 'businesses', 'users']) await db.collection(c).deleteMany({})
  await db.collection('users').insertOne({ _id: 'uCount', name: 'O', email: 'o@test.invalid', businessId: 'bCount', businessRole: 'owner' })
  await db.collection('businesses').insertOne(
    { _id: 'bCount', name: 'C', ownerId: 'uCount', createdAt: 1, aiMonthPeriod: monthOf(Date.now()), aiMonthUsed: 17 })
})

describe('GET /api/v1/ai/usage mine (plan 945)', () => {
  it('answers the 21 logged calls, not the counter of 17', async () => {
    await testDb().collection('aiUsage').insertMany(rows(21))
    const res = await mine()
    expect(res.status).toBe(200)
    expect(res.body.mine).toMatchObject({ allowance: 300, used: 21, remaining: 279, scope: 'business' })
  })

  it('never counts scans, failed or refused calls, other months or other businesses', async () => {
    await testDb().collection('aiUsage').insertMany([
      ...rows(3),
      row({ feature: 'invoice_read', kind: 'scan' }),
      row({ feature: 'receipt_photo', kind: 'scan' }),
      row({ ok: false }),
      row({ outcome: 'rejected', rejectCode: 'retried' }),
      row({ day: '2020-01-15' }),
      row({ businessId: 'bOther' }),
    ])
    expect((await mine()).body.mine).toMatchObject({ used: 3, remaining: 297 })
  })

  it('leaves the counter that refuses calls as it is', async () => {
    await testDb().collection('aiUsage').insertMany(rows(21))
    await mine()
    expect((await testDb().collection('businesses').findOne({ _id: 'bCount' })).aiMonthUsed).toBe(17)
  })
})
