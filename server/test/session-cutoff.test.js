'use strict'
/** Plan 871 - an access token signed before a removal or a sign-out-everywhere gets 401 SESSION_ENDED; the cut-off cache refreshes from the database within 20 s. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { resetCutoffCache, REFRESH_MS } = require('../services/sessions')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const usersCol = () => testDb().collection('users')
const nowSec = () => Math.floor(Date.now() / 1000)
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
let seq = 0
const owner = () => ({ userId: `own-${++seq}`, name: 'owner1', businessId: 'b1', businessRole: 'owner' })
const bearer = payload => ({ Authorization: `Bearer ${signTestToken(payload)}` })
const oldStaff = () => bearer({ ...STAFF, iat: nowSec() - 30 })
const SESSION = '/api/v1/auth/session'
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

beforeEach(async () => {
  resetCutoffCache()
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  await usersCol().insertMany([
    { _id: 'own1', name: 'owner1', email: 'o1@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: 'x' },
    { _id: 'st1', name: 'staff1', email: 'st1@staff.foodvibe.invalid', businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false, createdAt: 12, passwordHash: 'x' },
  ])
})

afterEach(() => vi.restoreAllMocks())

describe('GET /auth/session', () => {
  it('answers { ok: true } for a live token and SESSION_ENDED for an ended one', async () => {
    const live = await request(app).get(SESSION).set(oldStaff())
    expect(live.status).toBe(200)
    expect(live.body).toEqual({ ok: true })
    await usersCol().updateOne({ _id: 'st1' }, { $set: { sessionsValidFrom: Date.now() } })
    resetCutoffCache()
    const ended = await request(app).get(SESSION).set(oldStaff())
    expect(ended.status).toBe(401)
    expect(ended.body).toEqual({ error: 'SESSION_ENDED' })
  })

  it('refuses a request with no token', async () => {
    expect((await request(app).get(SESSION)).status).toBe(401)
  })
})

describe('removal ends the access token at once', () => {
  it('a removed staff member gets 401 SESSION_ENDED on the next request', async () => {
    const before = await request(app).get(SESSION).set(oldStaff())
    expect(before.status).toBe(200)
    const removed = await request(app).delete('/api/v1/business/team/st1').set(bearer(owner()))
    expect(removed.status).toBeLessThan(300)
    const after = await request(app).get(SESSION).set(oldStaff())
    expect(after.status).toBe(401)
    expect(after.body).toEqual({ error: 'SESSION_ENDED' })
  })
})

describe('POST /auth/logout-all', () => {
  it('ends every older access token; a token signed after the cut-off works', async () => {
    const older = bearer({ ...STAFF, iat: nowSec() - 30 })
    expect((await request(app).get(SESSION).set(older)).status).toBe(200)
    const out = await request(app).post('/api/v1/auth/logout-all').set(bearer({ ...STAFF, iat: nowSec() - 5 }))
    expect(out.status).toBe(200)
    const again = await request(app).get(SESSION).set(older)
    expect(again.status).toBe(401)
    expect(again.body).toEqual({ error: 'SESSION_ENDED' })
    const fresh = await request(app).get(SESSION).set(bearer({ ...STAFF, iat: nowSec() + 1 }))
    expect(fresh.status).toBe(200)
  })
})

describe('a user with no cut-off', () => {
  it('is never refused by this check', async () => {
    const res = await request(app).get(SESSION).set(bearer({ ...STAFF, iat: nowSec() - 600 }))
    expect(res.status).toBe(200)
  })
})

describe('the cut-off cache', () => {
  it('honours a cut-off written by another process within 20 seconds', async () => {
    expect((await request(app).get(SESSION).set(oldStaff())).status).toBe(200)
    // Another process writes the cut-off straight to the database.
    await usersCol().updateOne({ _id: 'st1' }, { $set: { sessionsValidFrom: Date.now() } })
    // Inside the 20 s window the cache is not asked again.
    expect((await request(app).get(SESSION).set(oldStaff())).status).toBe(200)
    // Past the window the next request starts a background refresh; the one after it sees the cut-off.
    const real = Date.now
    vi.spyOn(Date, 'now').mockImplementation(() => real() + REFRESH_MS + 1000)
    await request(app).get(SESSION).set(bearer({ ...STAFF, iat: Math.floor((real() + REFRESH_MS + 1000) / 1000) - 30 }))
    await wait(300)
    const late = await request(app).get(SESSION).set(bearer({ ...STAFF, iat: Math.floor((real() + REFRESH_MS + 1000) / 1000) - 30 }))
    expect(late.status).toBe(401)
    expect(late.body).toEqual({ error: 'SESSION_ENDED' })
  })
})
