'use strict'
/** Plan 886 — a person whose password the owner typed chooses their own, once, on their own record only. */

const crypto = require('crypto')
const request = require('supertest')
const { currentTermsVersion } = require('../utils/terms-version')
const { captureLogs } = require('./helpers/log-capture')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const hashOf = pw => {
  const salt = 'e'.repeat(32)
  return salt + ':' + crypto.pbkdf2Sync(pw, Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex')
}
const OLD = hashOf('ownerpw1')
const URL = '/api/v1/auth/change-own-password'
const as = (userId, name) => ({ Authorization: `Bearer ${signTestToken({ userId, name, businessId: 'b1', businessRole: 'staff' })}` })
const users = () => testDb().collection('users')
const user = id => users().findOne({ _id: id })
const change = (password, headers = as('st1', 'staff1')) => request(app).post(URL).set(headers).send({ password })
const login = (name, password) => request(app).post('/api/v1/auth/login').send({ name, password })

beforeEach(async () => {
  require('../services/login-throttle').reset()
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  const staff = (id, name, mustChangePassword) => ({
    _id: id, name, email: `${id}@staff.foodvibe.invalid`, businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false,
    createdAt: 1, passwordHash: OLD, mustChangePassword, failedAttempts: 3, lockedUntil: null,
  })
  await users().insertMany([staff('st1', 'staff1', true), staff('st2', 'staff2', true), staff('st3', 'staff3', false)])
})

describe('POST /auth/change-own-password', () => {
  it('stores a new hash that signs in, clears the flag and answers the public user', async () => {
    const res = await change('mineonly9')
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ _id: 'st1', businessId: 'b1', businessRole: 'staff', mustChangePassword: false })
    expect(res.body.user).not.toHaveProperty('passwordHash')
    expect(await user('st1')).toMatchObject({ mustChangePassword: false, failedAttempts: 0, lockedUntil: null })
    expect((await user('st1')).passwordHash).not.toBe(OLD)
    expect((await login('staff1', 'mineonly9')).status).toBe(200)
    expect((await login('staff1', 'ownerpw1')).status).toBe(401)
  })

  it('changes only the caller record, whatever the body names', async () => {
    const res = await request(app).post(URL).set(as('st1', 'staff1')).send({ password: 'mineonly9', userId: 'st2', _id: 'st2' })
    expect(res.status).toBe(200)
    expect(await user('st2')).toMatchObject({ passwordHash: OLD, mustChangePassword: true })
  })

  it('answers 409 NOT_REQUIRED when the flag is not set, and a second use', async () => {
    const res = await change('mineonly9', as('st3', 'staff3'))
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'NOT_REQUIRED' })
    expect((await user('st3')).passwordHash).toBe(OLD)
    expect((await change('mineonly9')).status).toBe(200)
    expect((await change('another99')).status).toBe(409)
  })

  it('refuses a weak password and the same password', async () => {
    const weak = await change('short')
    expect(weak.status).toBe(400)
    expect(weak.body).toEqual({ error: 'INVALID_PASSWORD_FORMAT' })
    const same = await change('ownerpw1')
    expect(same.status).toBe(400)
    expect(same.body).toEqual({ error: 'PASSWORD_SAME_AS_OLD' })
    expect(await user('st1')).toMatchObject({ passwordHash: OLD, mustChangePassword: true })
  })

  it('answers 401 without a token', async () => {
    expect((await request(app).post(URL).send({ password: 'mineonly9' })).status).toBe(401)
  })

  it('logs the event with the user id and never the password', async () => {
    const logs = captureLogs('debug')
    await change('mineonly9')
    const text = JSON.stringify(logs.records)
    expect(text).toContain('auth.change_own_password.done')
    expect(text).not.toContain('mineonly9')
  })
})

describe('the flag on the user the client gets', () => {
  it('is carried by login and by accept-terms', async () => {
    const signedIn = await login('staff1', 'ownerpw1')
    expect(signedIn.body.user.mustChangePassword).toBe(true)
    const accepted = await request(app).post('/api/v1/auth/accept-terms').set(as('st1', 'staff1')).send({ termsVersion: currentTermsVersion() })
    expect(accepted.status).toBe(200)
    expect(accepted.body.user.mustChangePassword).toBe(true)
    expect((await login('staff3', 'ownerpw1')).body.user.mustChangePassword).toBe(false)
  })
})
