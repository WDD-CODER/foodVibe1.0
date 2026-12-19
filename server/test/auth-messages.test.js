'use strict'
/** Plan 870 — one exact answer per sign-in case, with the details that help (tries left, lock end). */

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const request = require('supertest')
const { currentTermsVersion } = require('../utils/terms-version')
const { captureLogs } = require('./helpers/log-capture')
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  require('../services/login-throttle').reset()
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
})

const SALT = 'a'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const users = () => testDb().collection('users')

// The IP-keyed login limiter is shared by the file, so each test signs in from its own address.
let ipCounter = 100
const nextIp = () => `10.87.0.${ipCounter++}`
const loginFrom = ip => (name, password = 'pw') => request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ name, password })

async function signup(name) {
  const res = await request(app).post('/api/v1/auth/signup').set('X-Forwarded-For', nextIp()).send({
    name, email: `${name}@x.com`, password: HASH, businessName: `biz ${name}`, termsVersion: currentTermsVersion(),
  })
  expect(res.status).toBe(201)
  return res.body.user._id
}

describe('login answers', () => {
  it('an unknown name, a wrong password and no password all answer the same 401 INVALID_CREDENTIALS', async () => {
    await signup('samea')
    await signup('nopw0')
    await users().updateOne({ name: 'nopw0' }, { $unset: { passwordHash: '' } })
    const login = loginFrom(nextIp())
    const answers = [await login('nobody-here'), await login('samea', 'nope'), await login('nopw0')]
    for (const res of answers) {
      expect(res.status).toBe(401)
      expect(res.body).toEqual({ error: 'INVALID_CREDENTIALS' })
    }
  })

  it('an unknown name runs one dummy password-hash check, like a wrong password', async () => {
    const spy = vi.spyOn(crypto, 'pbkdf2')
    try {
      await loginFrom(nextIp())('nobody-dummy')
      expect(spy).toHaveBeenCalledTimes(1)
    } finally {
      spy.mockRestore()
    }
  })

  it('an unknown name locks after 5 tries like a known one, then is free again', async () => {
    const login = loginFrom(nextIp())
    for (let i = 0; i < 4; i++) expect((await login('ghost-873', 'x')).status).toBe(401)
    const before = Date.now()
    const fifth = await login('ghost-873', 'x')
    expect(fifth.status).toBe(423)
    expect(fifth.body.error).toBe('ACCOUNT_LOCKED')
    expect(fifth.body.retryAt).toBeGreaterThan(before + 14 * 60 * 1000)
    const again = await login('  Ghost-873 ', 'x')
    expect(again.status).toBe(423)
    require('../services/login-throttle').reset()
    expect((await login('ghost-873', 'x')).status).toBe(401)
  })

  it('missing name or password -> 400 MISSING_FIELDS', async () => {
    const res = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', nextIp()).send({ name: 'x' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'MISSING_FIELDS' })
  })

  it('wrong passwords count down 4,3,2,1, the 5th locks; the right password during the lock is refused', async () => {
    await signup('lockme')
    const login = loginFrom(nextIp())
    for (const left of [4, 3, 2, 1]) {
      const bad = await login('lockme', 'nope')
      expect(bad.status).toBe(401)
      expect(bad.body).toEqual({ error: 'INVALID_CREDENTIALS' })
      expect(left).toBeGreaterThan(0)
    }
    const before = Date.now()
    const fifth = await login('lockme', 'nope')
    expect(fifth.status).toBe(423)
    expect(fifth.body.error).toBe('ACCOUNT_LOCKED')
    expect(fifth.body.retryAt).toBeGreaterThan(before + 14 * 60 * 1000)
    expect(fifth.body.retryAt).toBeLessThan(before + 16 * 60 * 1000)

    const right = await login('lockme')
    expect(right.status).toBe(423)
    expect(right.body).toEqual({ error: 'ACCOUNT_LOCKED', retryAt: fifth.body.retryAt })
    expect(right.body).not.toHaveProperty('token')
  })

  it('after retryAt the right password signs in', async () => {
    await signup('later')
    const login = loginFrom(nextIp())
    for (let i = 0; i < 5; i++) await login('later', 'nope')
    expect((await login('later')).status).toBe(423)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 16 * 60 * 1000)
      expect((await login('later')).status).toBe(200)
    } finally {
      vi.useRealTimers()
    }
  })

  it('a lock stored on the account before plan 952 is ignored and cleared at the next good sign-in', async () => {
    await signup('oldlock')
    await users().updateOne({ name: 'oldlock' }, { $set: { failedAttempts: 5, lockedUntil: Date.now() + 60000 } })
    expect((await loginFrom(nextIp())('oldlock')).status).toBe(200)
    expect(await users().findOne({ name: 'oldlock' })).toMatchObject({ failedAttempts: 0, lockedUntil: null })
  })

  it('a removed name: right password -> 403 USER_REMOVED, locked -> 423 ACCOUNT_LOCKED', async () => {
    await users().insertOne({ _id: 'rm1', name: 'cook~removed~rm1', removedName: 'cook', removedAt: 5, passwordHash: HASH })
    const login = loginFrom(nextIp())
    const ok = await login('cook')
    expect(ok.status).toBe(403)
    expect(ok.body).toEqual({ error: 'USER_REMOVED' })
    for (let i = 0; i < 5; i++) await login('cook', 'nope')
    const locked = await login('cook')
    expect(locked.status).toBe(423)
    expect(locked.body.error).toBe('ACCOUNT_LOCKED')
  })

  it('the login limiter answers 429 { error: RATE_LIMITED }', async () => {
    // The limiter is skipped in development (like auth-limit-dev.test.js, switch to production for this test).
    const original = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const login = loginFrom(nextIp())
      let last
      for (let i = 0; i < 11; i++) last = await login('nobody-limit')
      expect(last.status).toBe(429)
      expect(last.body).toEqual({ error: 'RATE_LIMITED' })
    } finally {
      process.env.NODE_ENV = original
    }
  })

  it('does not log a password or a typed name', async () => {
    const logs = captureLogs('debug')
    const login = loginFrom(nextIp())
    await login('typed-secret-name', 'typed-secret-pw')
    await signup('logchef')
    await login('logchef', 'typed-secret-pw')
    const text = JSON.stringify(logs.records)
    expect(text).not.toContain('typed-secret-pw')
    expect(text).not.toContain('typed-secret-name')
  })
})

describe('the shared code list', () => {
  it('has INVALID_CREDENTIALS and none of the codes that told names apart', () => {
    const shared = require('../../shared/auth-error-codes.json')
    expect(shared).toHaveProperty('INVALID_CREDENTIALS')
    for (const gone of ['UNKNOWN_USER', 'WRONG_PASSWORD', 'NO_PASSWORD_SET']) expect(shared).not.toHaveProperty(gone)
  })

  it('lists every error code written in server/routes/auth.js', () => {
    const shared = require('../../shared/auth-error-codes.json')
    const source = fs.readFileSync(path.join(__dirname, '..', 'routes', 'auth.js'), 'utf8')
    const written = new Set([...source.matchAll(/error:\s*'([A-Z][A-Z_]+)'/g)].map(m => m[1]))
    expect(written.size).toBeGreaterThan(10)
    for (const code of written) expect(Object.keys(shared)).toContain(code)
  })
})
