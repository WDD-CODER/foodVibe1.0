'use strict'
/** Plan 788 — a legacy unsalted password hash is re-stored in the salted format after a verified login, never on a wrong password. */

const request = require('supertest')
const crypto = require('crypto')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
})

const SALT = 'a'.repeat(32)
const SIGNUP_HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const sha256 = plain => crypto.createHash('sha256').update(plain).digest('hex')

/** Signs a user up, then sets its stored value to the legacy bare SHA-256 of `plain`. */
async function legacyUser(name, plain) {
  const res = await request(app).post('/api/v1/auth/signup').send({
    name, email: `${name}@x.com`, password: SIGNUP_HASH, businessName: `biz ${name}`, termsVersion: currentTermsVersion(),
  })
  expect(res.status).toBe(201)
  await testDb().collection('users').updateOne({ name }, { $set: { passwordHash: sha256(plain) } })
}
const stored = async name => (await testDb().collection('users').findOne({ name })).passwordHash

describe('legacy password hash upgrade at login', () => {
  it('upgrades on a good login and the next login uses the new format', async () => {
    await legacyUser('oldchef', 'secret-pw')
    const first = await request(app).post('/api/v1/auth/login').send({ name: 'oldchef', password: 'secret-pw' })
    expect(first.status).toBe(200)
    const after = await stored('oldchef')
    expect(after).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/)

    const second = await request(app).post('/api/v1/auth/login').send({ name: 'oldchef', password: 'secret-pw' })
    expect(second.status).toBe(200)
    expect(await stored('oldchef')).toBe(after)
  })

  it('a wrong password gets 401 and leaves the legacy value alone', async () => {
    await legacyUser('otherchef', 'secret-pw')
    const res = await request(app).post('/api/v1/auth/login').send({ name: 'otherchef', password: 'wrong-pw' })
    expect(res.status).toBe(401)
    expect(await stored('otherchef')).toBe(sha256('secret-pw'))
  })
})
