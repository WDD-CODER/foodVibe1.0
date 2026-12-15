'use strict'
/** Plan 789 — forgot / reset password, session cut-off, owner sets a staff password, platform admin sends a link. sendMail is stubbed. */

const crypto = require('crypto')
const request = require('supertest')
const jwt = require('jsonwebtoken')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const mail = require('../services/mail')

let app
let sendSpy

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const hashOf = pw => {
  const salt = 'c'.repeat(32)
  return salt + ':' + crypto.pbkdf2Sync(pw, Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex')
}
const OLD = hashOf('oldpass1')
const NEW = hashOf('new-pw')
const NEWPLAIN = 'newpass1'
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const ADMIN = { userId: 'adm1', name: 'admin1', role: 'admin', businessId: 'b9', businessRole: 'owner', isPlatformAdmin: true }
const users = () => testDb().collection('users')
const user = id => users().findOne({ _id: id })
const FORGOT = '/api/v1/auth/forgot-password'
const RESET = '/api/v1/auth/reset-password'

const waitFor = async (fn, ms = 2000) => {
  const end = Date.now() + ms
  while (Date.now() < end) { if (fn()) return; await new Promise(r => setTimeout(r, 20)) }
}
const tokenOfLastMail = () => {
  const text = sendSpy.mock.calls.at(-1)[0].text
  return /#token=(\S+)/.exec(text)[1]
}
const refreshCookie = (userId, iat) =>
  `fv_refresh_${process.env.PORT || 3000}=${jwt.sign({ userId, iat }, 'test-refresh-secret', { expiresIn: '30d' })}`

beforeEach(async () => {
  sendSpy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
    { _id: 'b2', name: 'business 2', ownerId: 'own2', createdAt: 2, internal: false, lastSyncedMasterVersion: 0 },
  ])
  await users().insertMany([
    { _id: 'own1', name: 'owner1', email: 'o1@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: OLD },
    { _id: 'own2', name: 'owner2', email: 'o2@x.com', businessId: 'b2', businessRole: 'owner', isPlatformAdmin: false, createdAt: 11, passwordHash: OLD },
    { _id: 'st1', name: 'staff1', email: 'st1@staff.foodvibe.invalid', businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false, createdAt: 12, passwordHash: OLD },
    { _id: 'st2', name: 'staff2', email: 'st2@staff.foodvibe.invalid', businessId: 'b2', businessRole: 'staff', isPlatformAdmin: false, createdAt: 13, passwordHash: OLD },
    { _id: 'gone', name: 'gone1', email: 'gone@x.com', businessId: 'b1', businessRole: 'owner', removedAt: 5, passwordHash: OLD },
    { _id: 'nobiz', name: 'nobiz1', email: 'nobiz@x.com', businessId: null, passwordHash: OLD },
    { _id: 'adm1', name: 'admin1', email: 'adm@x.com', businessId: 'b9', businessRole: 'owner', isPlatformAdmin: true, role: 'admin', passwordHash: OLD },
  ])
})

afterEach(() => vi.restoreAllMocks())

const loginWith = (name, plain) => request(app).post('/api/v1/auth/login').send({ name, password: plain })

describe('POST /forgot-password', () => {
  it('answers the same for a known and an unknown address, and mails only the known one', async () => {
    const known = await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    const unknown = await request(app).post(FORGOT).send({ email: 'nobody@x.com' })
    expect(known.status).toBe(200)
    expect(unknown.status).toBe(200)
    expect(known.body).toEqual({ ok: true })
    expect(unknown.body).toEqual(known.body)
    await waitFor(() => sendSpy.mock.calls.length > 0)
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(sendSpy.mock.calls[0][0].to).toBe('o1@x.com')
  })

  it('answers 200 for a bad body', async () => {
    for (const body of [{}, { email: 5 }, { email: 'not-an-email' }]) {
      const res = await request(app).post(FORGOT).send(body)
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ ok: true })
    }
    await new Promise(r => setTimeout(r, 100))
    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('mails no staff placeholder, removed user or user without a business', async () => {
    for (const email of ['st1@staff.foodvibe.invalid', 'gone@x.com', 'nobiz@x.com']) {
      expect((await request(app).post(FORGOT).send({ email })).status).toBe(200)
    }
    await new Promise(r => setTimeout(r, 150))
    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('stores only the hash of the token and the link carries it after #', async () => {
    await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    await waitFor(() => sendSpy.mock.calls.length > 0)
    const token = tokenOfLastMail()
    expect(sendSpy.mock.calls[0][0].text).toContain(`/reset-password#token=${token}`)
    const doc = await user('own1')
    expect(JSON.stringify(doc)).not.toContain(token)
    expect(doc.resetTokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'))
    expect(doc.resetTokenExpiresAt).toBeGreaterThan(Date.now() + 59 * 60 * 1000)
  })

  it('a second request inside two minutes sends nothing new', async () => {
    await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    await waitFor(() => sendSpy.mock.calls.length > 0)
    const second = await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    expect(second.body).toEqual({ ok: true })
    await new Promise(r => setTimeout(r, 150))
    expect(sendSpy).toHaveBeenCalledTimes(1)
  })

  it('a failing mail service never reaches the caller', async () => {
    sendSpy.mockRejectedValue(new Error('down'))
    const res = await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    expect(res.status).toBe(200)
    await waitFor(() => sendSpy.mock.calls.length > 0)
    expect(sendSpy).toHaveBeenCalledTimes(1)
    await new Promise(r => setTimeout(r, 50))
  })
})

describe('POST /reset-password', () => {
  const request1 = async () => {
    await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    await waitFor(() => sendSpy.mock.calls.length > 0)
    return tokenOfLastMail()
  }

  it('sets the new password: the new one logs in, the old one does not; the token works once', async () => {
    const token = await request1()
    const res = await request(app).post(RESET).send({ token, password: NEWPLAIN })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
    expect(res.headers['set-cookie']).toBeUndefined()
    expect((await loginWith('owner1', 'newpass1')).status).toBe(200)
    expect((await loginWith('owner1', 'oldpass1')).status).toBe(401)
    const again = await request(app).post(RESET).send({ token, password: 'thirdpass1' })
    expect(again.status).toBe(400)
    expect(again.body).toEqual({ error: 'RESET_LINK_INVALID' })
  })

  it('refuses an unknown, expired and replaced token, and a bad password format', async () => {
    const first = await request1()
    expect((await request(app).post(RESET).send({ token: 'nope', password: NEWPLAIN })).body).toEqual({ error: 'RESET_LINK_INVALID' })
    expect((await request(app).post(RESET).send({ password: NEWPLAIN })).body).toEqual({ error: 'RESET_LINK_INVALID' })
    expect((await request(app).post(RESET).send({ token: first, password: 'plain' })).body).toEqual({ error: 'INVALID_PASSWORD_FORMAT' })

    await users().updateOne({ _id: 'own1' }, { $set: { resetRequestedAt: null } })
    await request(app).post(FORGOT).send({ email: 'o1@x.com' })
    await waitFor(() => sendSpy.mock.calls.length > 1)
    const second = tokenOfLastMail()
    expect(second).not.toBe(first)
    expect((await request(app).post(RESET).send({ token: first, password: NEWPLAIN })).status).toBe(400)

    await users().updateOne({ _id: 'own1' }, { $set: { resetTokenExpiresAt: Date.now() - 1000 } })
    expect((await request(app).post(RESET).send({ token: second, password: NEWPLAIN })).status).toBe(400)
  })

  it('clears a lockout and ends the old refresh cookies; a new login works', async () => {
    const token = await request1()
    await users().updateOne({ _id: 'own1' }, { $set: { failedAttempts: 5, lockedUntil: Date.now() + 600000 } })
    const old = refreshCookie('own1', Math.floor(Date.now() / 1000) - 60)
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', old)).status).toBe(200)
    expect((await request(app).post(RESET).send({ token, password: NEWPLAIN })).status).toBe(200)
    const doc = await user('own1')
    expect(doc).toMatchObject({ failedAttempts: 0, lockedUntil: null, resetTokenHash: null, resetTokenExpiresAt: null })
    const ended = await request(app).post('/api/v1/auth/refresh').set('Cookie', old)
    expect(ended.status).toBe(401)
    expect(ended.body).toEqual({ error: 'SESSION_ENDED' })
    const login = await loginWith('owner1', 'newpass1')
    expect(login.status).toBe(200)
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(200)
  })

  it('refuses the current password and keeps the link usable (plan 875)', async () => {
    const token = await request1()
    const before = await user('own1')
    const same = await request(app).post(RESET).send({ token, password: 'oldpass1' })
    expect(same.status).toBe(400)
    expect(same.body).toEqual({ error: 'PASSWORD_SAME_AS_OLD' })
    const after = await user('own1')
    expect(after.passwordHash).toBe(before.passwordHash)
    expect(after.resetTokenHash).toBe(before.resetTokenHash)
    expect(after.resetTokenExpiresAt).toBe(before.resetTokenExpiresAt)
    expect((await request(app).post(RESET).send({ token, password: NEWPLAIN })).status).toBe(200)
    const stored = (await user('own1')).passwordHash
    expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/)
    expect((await loginWith('owner1', NEWPLAIN)).status).toBe(200)
    expect((await loginWith('owner1', 'oldpass1')).status).toBe(401)
  })

  it('leaves the choose-your-own-password flag off (plan 886)', async () => {
    const token = await request1()
    await users().updateOne({ _id: 'own1' }, { $set: { mustChangePassword: true } })
    expect((await request(app).post(RESET).send({ token, password: NEWPLAIN })).status).toBe(200)
    expect(await user('own1')).toMatchObject({ mustChangePassword: false })
  })

  it('refuses a weak plain password', async () => {
    const token = await request1()
    for (const password of ['short1a', 'onlyletters', '12345678', 'x'.repeat(129) + '1']) {
      expect((await request(app).post(RESET).send({ token, password })).body).toEqual({ error: 'INVALID_PASSWORD_FORMAT' })
    }
  })
})

describe('PUT /business/team/:userId/password', () => {
  const put = (id, password = NEW, who = OWNER) => request(app).put(`/api/v1/business/team/${id}/password`).set(as(who)).send({ password })

  it('the owner sets a staff password: new works, old does not, old cookies end', async () => {
    await users().updateOne({ _id: 'st1' }, { $set: { failedAttempts: 5, lockedUntil: Date.now() + 600000 } })
    const old = refreshCookie('st1', Math.floor(Date.now() / 1000) - 60)
    const res = await put('st1')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
    expect((await user('st1')).passwordHash).toBe(NEW)
    expect((await user('st1')).mustChangePassword).toBe(true)
    expect((await loginWith('staff1', 'new-pw')).status).toBe(200)
    expect((await loginWith('staff1', 'oldpass1')).status).toBe(401)
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', old)).body).toEqual({ error: 'SESSION_ENDED' })
  })

  it('refuses another business, an owner target, a removed user, a bad format and a missing user', async () => {
    expect((await put('st2')).status).toBe(404)
    expect((await user('st2')).passwordHash).toBe(OLD)
    const owner = await put('own1')
    expect(owner.status).toBe(403)
    expect(owner.body).toEqual({ error: 'CANNOT_RESET_OWNER' })
    await users().updateOne({ _id: 'st1' }, { $set: { removedAt: 1 } })
    expect((await put('st1')).status).toBe(404)
    expect((await put('st1', 'plain')).status).toBe(400)
    expect((await put('nobody')).status).toBe(404)
  })

  it('staff and consultants get 403', async () => {
    expect((await put('st1', NEW, STAFF)).status).toBe(403)
    expect((await put('st1', NEW, { userId: 'c1', name: 'c1', businessId: 'b2', businessRole: 'owner' })).status).toBe(404)
  })
})

describe('POST /admin/users/:userId/reset-link', () => {
  const link = (id, who = ADMIN) => request(app).post(`/api/v1/admin/users/${id}/reset-link`).set(as(who))

  it('mails the owner, never returns the link, and refuses a second request inside two minutes', async () => {
    const res = await link('own1')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(sendSpy.mock.calls[0][0].to).toBe('o1@x.com')
    expect(JSON.stringify(res.body)).not.toContain(tokenOfLastMail())
    const again = await link('own1')
    expect(again.status).toBe(429)
    expect(again.body).toEqual({ error: 'TOO_SOON' })
  })

  it('refuses a non-admin, staff, a removed user and a missing user', async () => {
    expect((await link('own1', OWNER)).status).toBe(403)
    expect((await link('st1')).status).toBe(404)
    expect((await link('gone')).status).toBe(404)
    expect((await link('nobody')).status).toBe(404)
    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('answers 502 MAIL_FAILED when the mail service fails', async () => {
    sendSpy.mockResolvedValue({ ok: false, error: 'MAIL_HTTP_500' })
    const res = await link('own1')
    expect(res.status).toBe(502)
    expect(res.body).toEqual({ error: 'MAIL_FAILED' })
  })
})
