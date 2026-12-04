'use strict'
/** Plan 842 — the owner's usage report: totals of one business for a period, owner only, never any cost. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { jerusalemDate } = require('../middleware/usage')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)
afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'ur-own1', name: 'owner1', businessId: 'ur-b1', businessRole: 'owner' }
const STAFF = { userId: 'ur-st1', name: 'staff1', businessId: 'ur-b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'ur-con', name: 'consultant', businessId: 'ur-b1', homeBusinessId: 'ur-b2', businessRole: 'consultant', acting: 'consultant' }
const URL = '/api/v1/business/usage-report'
const get = (query = '', who = OWNER) => request(app).get(URL + query).set(as(who))

const day = (userId, date, writeCount, businessId = 'ur-b1') => ({ _id: `${businessId}:${userId}:${date}`, businessId, userId, date, firstAt: 1, lastAt: 2, writeCount })
let seq = 0
const ai = (feature, date, fields = {}, businessId = 'ur-b1') => {
  seq += 1
  return { _id: `ai${seq}`, businessId, feature, day: date, ok: true, outcome: 'ok', inputTokens: 6, outputTokens: 4, totalTokens: 10, estCostUsd: 0.5, ...fields }
}

beforeEach(async () => {
  const db = testDb()
  for (const c of ['usageDays', 'aiUsage', 'businesses', 'users', 'businessAccess']) await db.collection(c).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'ur-b1', name: 'one', ownerId: 'ur-own1', createdAt: 1 },
    { _id: 'ur-b2', name: 'two', ownerId: 'ur-own2', createdAt: 2 },
  ])
})

describe('GET /api/v1/business/usage-report', () => {
  it("sums writes, active days and active people of the caller's business only", async () => {
    await testDb().collection('usageDays').insertMany([
      day('u1', '2026-11-03', 5), day('u2', '2026-11-03', 2), day('u1', '2026-11-04', 1),
      day('u1', '2026-10-01', 99), // outside the period
    ])
    const res = await get('?from=2026-11-01&to=2026-11-30')
    expect(res.status).toBe(200)
    expect(res.body.actions).toEqual({ writes: 8, activeDays: 2, activePeople: 2 })
    expect(res.body).toMatchObject({ from: '2026-11-01', to: '2026-11-30', days: 30 })
  })

  it('counts regular calls and scans apart and sums their tokens', async () => {
    await testDb().collection('aiUsage').insertMany([
      ai('recipe', '2026-11-03'), ai('recipe', '2026-11-04'),
      ai('invoice_read', '2026-11-05'), ai('receipt_photo', '2026-12-01'),
    ])
    const res = await get('?from=2026-11-01&to=2026-12-31')
    expect(res.status).toBe(200)
    expect(res.body.ai.regular).toMatchObject({ calls: 2, failedCalls: 0, inputTokens: 12, outputTokens: 8, totalTokens: 20 })
    expect(res.body.ai.scans).toMatchObject({ calls: 2, totalTokens: 20 })
    expect(res.body.ai.totalTokens).toBe(40)
    expect(res.body.months).toEqual([
      { month: '2026-11', regularCalls: 2, scans: 1, totalTokens: 30 },
      { month: '2026-12', regularCalls: 0, scans: 1, totalTokens: 10 },
    ])
  })

  it('failed calls are not counted as calls but their tokens are', async () => {
    await testDb().collection('aiUsage').insertMany([
      ai('recipe', '2026-11-03'),
      ai('recipe', '2026-11-03', { ok: false, outcome: 'error', totalTokens: 7 }),
      ai('recipe', '2026-11-03', { outcome: 'rejected', totalTokens: 3 }),
    ])
    const res = await get('?from=2026-11-01&to=2026-11-30')
    expect(res.body.ai.regular).toMatchObject({ calls: 1, failedCalls: 2, totalTokens: 20 })
    expect(res.body.months[0]).toMatchObject({ regularCalls: 1, totalTokens: 20 })
  })

  it('a period with no use answers zeros, not an error', async () => {
    const res = await get('?from=2026-11-01&to=2026-11-30')
    expect(res.status).toBe(200)
    expect(res.body.actions).toEqual({ writes: 0, activeDays: 0, activePeople: 0 })
    expect(res.body.ai.totalTokens).toBe(0)
    expect(res.body.ai.regular.calls).toBe(0)
    expect(res.body.months).toEqual([])
  })

  it('default period is the last 30 days', async () => {
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.body.to).toBe(jerusalemDate(Date.now()))
    expect(res.body.days).toBe(30)
    const span = (Date.parse(res.body.to) - Date.parse(res.body.from)) / 86400000
    expect(span).toBe(29)
  })

  it('a bad date, from after to, or more than 366 days is 400', async () => {
    for (const q of ['?from=2026-02-30&to=2026-03-01', '?from=nope&to=2026-03-01', '?from=2026-03-05&to=2026-03-01',
      '?from=2025-01-01&to=2026-01-02', '?from=2026-03-01', '?to=2026-03-01']) {
      const res = await get(q)
      expect(res.status, q).toBe(400)
      expect(res.body).toEqual({ error: 'BAD_RANGE' })
    }
    expect((await get('?from=2025-01-01&to=2026-01-01')).status).toBe(200) // 366 days is allowed
  })

  it('staff and consultant get 403', async () => {
    await testDb().collection('businessAccess').insertOne({ _id: 'ur-g1', userId: 'ur-con', businessId: 'ur-b1', role: 'consultant', grantedBy: 'ur-own1', grantedByName: 'owner1', grantedAt: 1 })
    expect((await get('', STAFF)).status).toBe(403)
    expect((await get('', CONSULTANT)).status).toBe(403)
  })

  it("another business's rows never appear", async () => {
    await testDb().collection('usageDays').insertOne(day('x1', '2026-11-03', 50, 'ur-b2'))
    await testDb().collection('aiUsage').insertOne(ai('recipe', '2026-11-03', {}, 'ur-b2'))
    const res = await get('?from=2026-11-01&to=2026-11-30&businessId=ur-b2')
    expect(res.body.actions.writes).toBe(0)
    expect(res.body.ai.regular.calls).toBe(0)
    expect(res.body.months).toEqual([])
  })

  it('the answer has no cost field', async () => {
    await testDb().collection('aiUsage').insertOne(ai('recipe', '2026-11-03'))
    const res = await get('?from=2026-11-01&to=2026-11-30')
    expect(JSON.stringify(res.body)).not.toMatch(/cost/i)
  })
})
