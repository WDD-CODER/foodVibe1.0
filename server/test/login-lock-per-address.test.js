'use strict'
/** Plan 952 (F-170) — the sign-in lock is per name and address: a stranger's guesses never lock the owner out. */

const crypto = require('crypto')
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const hashOf = pw => {
  const salt = 'd'.repeat(32)
  return salt + ':' + crypto.pbkdf2Sync(pw, Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex')
}
const HASH = hashOf('goodpass1')
const A = '10.95.0.1'
const B = '10.95.0.2'
const users = () => testDb().collection('users')
const login = (ip, name, password = 'goodpass1') =>
  request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ name, password })

/** Five wrong tries; returns the statuses and the last answer. */
async function guess(ip, name) {
  const answers = []
  for (let i = 0; i < 5; i++) answers.push(await login(ip, name, 'wrongpass1'))
  return { statuses: answers.map(r => r.status), last: answers.at(-1) }
}

beforeEach(async () => {
  require('../services/login-throttle').reset()
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  const base = { businessId: 'b1', isPlatformAdmin: false, createdAt: 1, passwordHash: HASH }
  await users().insertMany([
    { ...base, _id: 'own1', name: 'rdd9_owner', email: 'o@x.com', businessRole: 'owner' },
    { ...base, _id: 'st1', name: 'rdd9_staff', email: 'st1@staff.foodvibe.invalid', businessRole: 'staff' },
  ])
})

describe('the sign-in lock (F-170)', () => {
  it('locks the guessing address only', async () => {
    const before = Date.now()
    const { statuses, last } = await guess(A, 'rdd9_owner')
    expect(statuses).toEqual([401, 401, 401, 401, 423])
    expect(last.body.error).toBe('ACCOUNT_LOCKED')
    expect(last.body.retryAt).toBeGreaterThan(before + 14 * 60 * 1000)
    expect(last.body.retryAt).toBeLessThan(before + 16 * 60 * 1000)
    expect((await login(A, 'rdd9_owner')).status).toBe(423)

    expect((await login(B, 'rdd9_owner')).status).toBe(200)
    for (let i = 0; i < 4; i++) expect((await login(B, 'rdd9_owner', 'wrongpass1')).status).toBe(401)
  })

  it('an unknown name locks the same way and looks like a known one', async () => {
    const known = await guess(A, 'rdd9_owner')
    const unknown = await guess(A, 'nobody_here')
    expect(unknown.statuses).toEqual(known.statuses)
    expect(Object.keys(unknown.last.body)).toEqual(Object.keys(known.last.body))
    expect((await login(B, 'nobody_here', 'wrongpass1')).status).toBe(401)
  })

  it('a good sign-in clears the count of that name and address', async () => {
    for (let i = 0; i < 4; i++) await login(A, 'rdd9_owner', 'wrongpass1')
    expect((await login(A, 'rdd9_owner')).status).toBe(200)
    expect((await guess(A, 'rdd9_owner')).statuses).toEqual([401, 401, 401, 401, 423])
  })

  it('a password reset by email clears the lock of that name for every address', async () => {
    await guess(A, 'rdd9_owner')
    await guess(B, 'rdd9_owner')
    const { issueResetToken } = require('../services/password-reset')
    const token = await issueResetToken({ _id: 'own1' })
    const reset = await request(app).post('/api/v1/auth/reset-password').send({ token, password: 'newpass12' })
    expect(reset.status).toBe(200)
    expect((await login(A, 'rdd9_owner', 'newpass12')).status).toBe(200)
    expect((await login(B, 'rdd9_owner', 'newpass12')).status).toBe(200)
  })

  it("the owner's reset of a staff password clears the lock of that name", async () => {
    await guess(A, 'rdd9_staff')
    const owner = signTestToken({ userId: 'own1', name: 'rdd9_owner', businessId: 'b1', businessRole: 'owner' })
    const res = await request(app).put('/api/v1/business/team/st1/password')
      .set({ Authorization: `Bearer ${owner}` }).send({ password: hashOf('staffnew1') })
    expect(res.status).toBe(200)
    expect((await login(A, 'rdd9_staff', 'staffnew1')).status).toBe(200)
  })
})
