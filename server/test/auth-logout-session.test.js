'use strict'
/** Plan 952 (F-143) — signing out ends that session on the server: a copied cookie stops renewing. */

const crypto = require('crypto')
const request = require('supertest')
const jwt = require('jsonwebtoken')
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const SALT = 'e'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('goodpass1', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const NAME = `fv_refresh_${process.env.PORT || 3000}`
const cookie = claims => `${NAME}=${jwt.sign({ userId: 'own1', ...claims }, 'test-refresh-secret', { expiresIn: '30d' })}`
const claimsOf = res => jwt.decode(res.headers['set-cookie'][0].split(';')[0].split('=')[1])
const refresh = c => request(app).post('/api/v1/auth/refresh').set('Cookie', c)
const logout = c => request(app).post('/api/v1/auth/logout').set('Cookie', c)
const user = () => testDb().collection('users').findOne({ _id: 'own1' })

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  await db.collection('users').insertOne({
    _id: 'own1', name: 'owner1', email: 'o@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 1, passwordHash: HASH,
  })
})

describe('POST /auth/logout (F-143)', () => {
  it('a copy of the signed-out cookie is refused; another session still renews', async () => {
    expect((await logout(cookie({ sid: 's1' }))).status).toBe(200)
    const copy = await refresh(cookie({ sid: 's1' }))
    expect([copy.status, copy.body]).toEqual([401, { error: 'SESSION_ENDED' }])
    expect((await refresh(cookie({ sid: 's2' }))).status).toBe(200)
  })

  it('every sign-in gets its own session id, kept when renewed', async () => {
    const signIn = () => request(app).post('/api/v1/auth/login').send({ name: 'owner1', password: 'goodpass1' })
    const first = claimsOf(await signIn())
    const second = claimsOf(await signIn())
    expect(first.sid).toMatch(/^[0-9a-f]{24}$/)
    expect(second.sid).not.toBe(first.sid)
    expect(claimsOf(await refresh(cookie({ sid: first.sid }))).sid).toBe(first.sid)
  })

  it('a cookie signed before plan 952 (no session id) still renews and gets one', async () => {
    const res = await refresh(cookie({}))
    expect(res.status).toBe(200)
    expect(claimsOf(res).sid).toMatch(/^[0-9a-f]{24}$/)
  })

  it('no cookie, or a bad one, answers 200 and stores nothing', async () => {
    expect((await request(app).post('/api/v1/auth/logout')).status).toBe(200)
    expect((await logout(`${NAME}=junk`)).status).toBe(200)
    expect((await user()).revokedSessions).toBeUndefined()
  })

  it('keeps the newest 20 sessions and drops expired ones', async () => {
    await testDb().collection('users').updateOne({ _id: 'own1' }, { $set: { revokedSessions: [{ sid: 'old', until: 1 }] } })
    for (let i = 0; i < 21; i++) await logout(cookie({ sid: `s${i}` }))
    await logout(cookie({ sid: 's20' }))
    const sids = (await user()).revokedSessions.map(s => s.sid)
    expect(sids).toEqual(Array.from({ length: 20 }, (_, i) => `s${i + 1}`))
  })
})
