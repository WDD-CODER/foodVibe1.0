'use strict'
/** Plan 791 - invite staff by email, accept, single use, expiry, removal and logout-all end refresh sessions. sendMail is stubbed. */

const crypto = require('crypto')
const request = require('supertest')
const jwt = require('jsonwebtoken')
const { currentTermsVersion } = require('../utils/terms-version')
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

const SALT = 'd'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
// The team limiter counts per signed-in user, so each request uses its own owner id (same business).
let seq = 0
const ownerOf = businessId => ({ userId: `own-${++seq}`, name: 'owner1', businessId, businessRole: 'owner' })
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const asOwner = () => as(ownerOf('b1'))
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'con1', name: 'consultant1', businessId: 'b1', businessRole: 'consultant' }
const FORBIDDEN = { error: 'FORBIDDEN', messageKey: 'no_permission' }
const INVITES = '/api/v1/business/team/invites'
const ACCEPT = '/api/v1/auth/accept-invite'
const invitesCol = () => testDb().collection('teamInvites')
const usersCol = () => testDb().collection('users')

const tokenOfLastMail = () => /\/join\/([A-Za-z0-9_-]+)/.exec(sendSpy.mock.calls.at(-1)[0].text)[1]
const invite = (email = 'cook@x.com') => request(app).post(INVITES).set(asOwner()).send({ email })
const accept = (token, over = {}) =>
  request(app).post(ACCEPT).send({ token, name: 'cook1', password: HASH, termsVersion: currentTermsVersion(), ...over })
const refreshCookie = (userId, iat) =>
  `fv_refresh_${process.env.PORT || 3000}=${jwt.sign({ userId, iat }, 'test-refresh-secret', { expiresIn: '30d' })}`
const longAgo = () => Math.floor(Date.now() / 1000) - 100

beforeEach(async () => {
  sendSpy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 4 },
    { _id: 'b2', name: 'business 2', ownerId: 'own2', createdAt: 2, internal: false, lastSyncedMasterVersion: 0 },
  ])
  await usersCol().insertMany([
    { _id: 'own1', name: 'owner1', email: 'o1@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: HASH },
    { _id: 'own2', name: 'owner2', email: 'o2@x.com', businessId: 'b2', businessRole: 'owner', isPlatformAdmin: false, createdAt: 11, passwordHash: HASH },
    { _id: 'st1', name: 'staff1', email: 'st1@staff.foodvibe.invalid', businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false, createdAt: 12, passwordHash: HASH },
  ])
})

afterEach(() => vi.restoreAllMocks())

describe('POST /team/invites', () => {
  it('creates an invite, mails one link with a 32-character token and stores only the hash', async () => {
    const res = await invite('Cook@X.com')
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ email: 'cook@x.com', status: 'pending', emailSent: true })
    expect(res.body.tokenHash).toBeUndefined()
    expect(sendSpy).toHaveBeenCalledTimes(1)
    expect(sendSpy.mock.calls[0][0].to).toBe('cook@x.com')
    const token = tokenOfLastMail()
    expect(token).toHaveLength(32)
    const row = await invitesCol().findOne({})
    expect(row.businessId).toBe('b1')
    expect(row.tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'))
    expect(JSON.stringify(row)).not.toContain(token)
    expect(row.expiresAt - row.createdAt).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('refuses a bad email and an email that already has an account', async () => {
    expect((await invite('nope')).body).toEqual({ error: 'INVALID_EMAIL' })
    const taken = await invite('o1@x.com')
    expect(taken.status).toBe(409)
    expect(taken.body).toEqual({ error: 'EMAIL_TAKEN' })
  })

  it('treats a second invite for the same email as a resend (refused inside 60 seconds)', async () => {
    expect((await invite()).status).toBe(201)
    const again = await invite()
    expect(again.status).toBe(429)
    expect(again.body).toEqual({ error: 'TOO_SOON' })
    await invitesCol().updateMany({}, { $set: { lastSentAt: Date.now() - 61000 } })
    expect((await invite()).status).toBe(201)
    expect(await invitesCol().countDocuments({})).toBe(1)
  })

  it('refuses the 21st open invite', async () => {
    for (let i = 0; i < 20; i++) {
      await invitesCol().insertOne({ _id: `i${i}`, businessId: 'b1', email: `p${i}@x.com`, tokenHash: `h${i}`, invitedBy: 'own1', createdAt: i, expiresAt: Date.now() + 1e9, lastSentAt: 1, usedAt: null, canceledAt: null })
    }
    const res = await invite('new@x.com')
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'TOO_MANY_INVITES' })
  })

  it('answers the join link to the owner (the same link as the mail) and never lists it', async () => {
    const res = await invite()
    expect(res.body.link).toBe(`http://localhost:4200/join/${tokenOfLastMail()}`)
    const list = await request(app).get(INVITES).set(asOwner())
    expect(JSON.stringify(list.body)).not.toContain('/join/')
  })

  it('answers emailSent false (with the link) when the mail was skipped', async () => {
    sendSpy.mockResolvedValue({ ok: true, skipped: true })
    const res = await invite()
    expect(res.status).toBe(201)
    expect(res.body.emailSent).toBe(false)
    expect(res.body.link).toMatch(/\/join\/[A-Za-z0-9_-]{32}$/)
  })

  it('keeps the invite and answers emailSent false when the mail fails', async () => {
    sendSpy.mockResolvedValue({ ok: false, error: 'MAIL_NOT_CONFIGURED' })
    const res = await invite()
    expect(res.status).toBe(201)
    expect(res.body.emailSent).toBe(false)
    expect(await invitesCol().countDocuments({})).toBe(1)
  })
})

describe('GET, resend and cancel', () => {
  it('lists open invites of the owner business only, newest first, pending and expired', async () => {
    await invite('a@x.com')
    await invite('b@x.com')
    await invitesCol().updateOne({ email: 'a@x.com' }, { $set: { expiresAt: Date.now() - 1, createdAt: 1 } })
    await invitesCol().insertOne({ _id: 'other', businessId: 'b2', email: 'z@x.com', tokenHash: 'hz', invitedBy: 'own2', createdAt: 5, expiresAt: Date.now() + 1e9, lastSentAt: 1, usedAt: null, canceledAt: null })
    const res = await request(app).get(INVITES).set(asOwner())
    expect(res.status).toBe(200)
    expect(res.body.map(r => [r.email, r.status])).toEqual([['b@x.com', 'pending'], ['a@x.com', 'expired']])
  })

  it('resend kills the old link and is refused inside 60 seconds', async () => {
    const created = await invite()
    const oldToken = tokenOfLastMail()
    const tooSoon = await request(app).post(`${INVITES}/${created.body._id}/resend`).set(asOwner())
    expect(tooSoon.status).toBe(429)
    await invitesCol().updateOne({}, { $set: { lastSentAt: Date.now() - 61000 } })
    const res = await request(app).post(`${INVITES}/${created.body._id}/resend`).set(asOwner())
    expect(res.status).toBe(200)
    expect(sendSpy).toHaveBeenCalledTimes(2)
    const newToken = tokenOfLastMail()
    expect(res.body).toMatchObject({ emailSent: true, link: `http://localhost:4200/join/${newToken}` })
    expect(newToken).not.toBe(oldToken)
    expect((await accept(oldToken)).status).toBe(404)
    expect((await accept(newToken)).status).toBe(201)
  })

  it('cancel kills the link', async () => {
    const created = await invite()
    const token = tokenOfLastMail()
    const del = await request(app).delete(`${INVITES}/${created.body._id}`).set(asOwner())
    expect(del.status).toBe(200)
    expect((await accept(token)).status).toBe(404)
    expect((await request(app).get(INVITES).set(asOwner())).body).toEqual([])
  })

  it('answers 404 for an invite id of another business', async () => {
    await invitesCol().insertOne({ _id: 'other', businessId: 'b2', email: 'z@x.com', tokenHash: 'hz', invitedBy: 'own2', createdAt: 5, expiresAt: Date.now() + 1e9, lastSentAt: 1, usedAt: null, canceledAt: null })
    expect((await request(app).delete(`${INVITES}/other`).set(asOwner())).status).toBe(404)
    expect((await request(app).post(`${INVITES}/other/resend`).set(asOwner())).status).toBe(404)
    expect(await invitesCol().countDocuments({ canceledAt: null })).toBe(1)
  })

  it('refuses staff and consultant on every invite route', async () => {
    for (const who of [STAFF, CONSULTANT]) {
      for (const [method, url] of [['get', INVITES], ['post', INVITES], ['post', `${INVITES}/x/resend`], ['delete', `${INVITES}/x`]]) {
        const res = await request(app)[method](url).set(as(who)).send({ email: 'a@x.com' })
        expect(res.status).toBe(403)
        expect(res.body).toEqual(FORBIDDEN)
      }
    }
  })
})

describe('invite preview and accept', () => {
  it('previews the business name, email and inviting owner only, and 404s for a bad or unknown token', async () => {
    await invite('cook@x.com')
    const token = tokenOfLastMail()
    const res = await request(app).get(`/api/v1/auth/invite/${token}`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ businessName: 'business 1', email: 'cook@x.com', ownerName: 'owner1' })
    expect((await request(app).get('/api/v1/auth/invite/short')).body).toEqual({ error: 'INVITE_INVALID' })
    expect((await request(app).get(`/api/v1/auth/invite/${'a'.repeat(32)}`)).status).toBe(404)
  })

  it('accept creates a staff user in the right business and signs them in', async () => {
    await invite('cook@x.com')
    const res = await accept(tokenOfLastMail())
    expect(res.status).toBe(201)
    expect(jwt.decode(res.body.token)).toMatchObject({ businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false })
    expect(res.body.user).toMatchObject({ name: 'cook1', email: 'cook@x.com', businessRole: 'staff' })
    expect(String(res.headers['set-cookie'])).toContain('fv_refresh')
    const user = await usersCol().findOne({ name: 'cook1' })
    expect(user).toMatchObject({ businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false, lastSyncedMasterVersion: 4 })
    expect(user.termsAcceptedVersion).toBe(currentTermsVersion())
    // Plan 886: the invited person typed the password themselves.
    expect(user.mustChangePassword).toBe(false)
    expect(res.body.user.mustChangePassword).toBe(false)
    const login = await request(app).post('/api/v1/auth/login').send({ name: 'cook1', password: 'pw' })
    expect(login.status).toBe(200)
  })

  it('works exactly once', async () => {
    await invite()
    const token = tokenOfLastMail()
    expect((await accept(token)).status).toBe(201)
    const second = await accept(token, { name: 'cook2' })
    expect(second.status).toBe(404)
    expect(second.body).toEqual({ error: 'INVITE_INVALID' })
  })

  it('refuses an expired invite with 410', async () => {
    await invite()
    const token = tokenOfLastMail()
    await invitesCol().updateMany({}, { $set: { expiresAt: Date.now() - 1000 } })
    const res = await accept(token)
    expect(res.status).toBe(410)
    expect(res.body).toEqual({ error: 'INVITE_EXPIRED' })
    expect((await request(app).get(`/api/v1/auth/invite/${token}`)).status).toBe(410)
  })

  it('a taken username leaves the invite usable', async () => {
    await invite()
    const token = tokenOfLastMail()
    const taken = await accept(token, { name: 'owner1' })
    expect(taken.status).toBe(409)
    expect(taken.body).toEqual({ error: 'USERNAME_TAKEN' })
    expect((await accept(token)).status).toBe(201)
  })

  it('checks terms, username and password shape before using the invite', async () => {
    await invite()
    const token = tokenOfLastMail()
    expect((await accept(token, { termsVersion: 'old' })).body).toEqual({ error: 'TERMS_NOT_ACCEPTED' })
    expect((await accept(token, { name: 'a b' })).body).toEqual({ error: 'INVALID_USERNAME' })
    expect((await accept(token, { password: 'plain' })).body).toEqual({ error: 'INVALID_PASSWORD_FORMAT' })
    expect((await accept(token)).status).toBe(201)
  })
})

describe('ending sessions', () => {
  it('removing a staff member makes their old refresh token fail', async () => {
    const refresh = () => request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie('st1', longAgo()))
    expect((await refresh()).status).toBe(200)
    const del = await request(app).delete('/api/v1/business/team/st1').set(asOwner())
    expect(del.status).toBe(200)
    expect(del.body).toEqual({ ok: true })
    const after = await refresh()
    expect(after.status).toBe(401)
    expect(after.body).toEqual({ error: 'USER_REMOVED' })
    expect((await usersCol().findOne({ _id: 'st1' })).sessionsValidFrom).toEqual(expect.any(Number))
  })

  it('logout-all ends the caller refresh sessions and clears the cookie', async () => {
    const refresh = () => request(app).post('/api/v1/auth/refresh').set('Cookie', refreshCookie('st1', longAgo()))
    expect((await refresh()).status).toBe(200)
    const out = await request(app).post('/api/v1/auth/logout-all').set(as(STAFF))
    expect(out.status).toBe(200)
    expect(out.body).toEqual({ ok: true })
    expect(String(out.headers['set-cookie'])).toContain('fv_refresh')
    const after = await refresh()
    expect(after.status).toBe(401)
    expect(after.body).toEqual({ error: 'SESSION_ENDED' })
    expect((await request(app).post('/api/v1/auth/logout-all')).status).toBe(401)
  })
})
