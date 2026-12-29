'use strict'
/**
 * Plan 1031 — POST /tours-seen records the guided tours a signed-in user has seen; every answer that carries the
 * public user carries `toursSeen`.
 */

const request = require('supertest')
const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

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

const SALT = 'c'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')

const send = (body, token) => {
  const r = request(app).post('/api/v1/auth/tours-seen')
  if (token) r.set('Authorization', `Bearer ${token}`)
  return r.send(body)
}

async function seedUser() {
  await testDb().collection('users').insertOne({ _id: 'u1', name: 'old', email: 'o@x.com', businessId: 'b_u1', businessRole: 'owner' })
  return signTestToken({ userId: 'u1', name: 'old' })
}

const stored = async () => (await testDb().collection('users').findOne({ _id: 'u1' })).toursSeen

describe('POST /tours-seen (plan 1031)', () => {
  it('signed in -> 200 and user.toursSeen holds the id', async () => {
    const res = await send({ ids: ['dashboard'] }, await seedUser())
    expect(res.status).toBe(200)
    expect(res.body.user.toursSeen).toEqual(['dashboard'])
    expect(await stored()).toEqual(['dashboard'])
  })

  it('the same call twice keeps one entry', async () => {
    const token = await seedUser()
    await send({ ids: ['dashboard'] }, token)
    const res = await send({ ids: ['dashboard'] }, token)
    expect(res.body.user.toursSeen).toEqual(['dashboard'])
    expect(await stored()).toEqual(['dashboard'])
  })

  it.each([
    [{ ids: ['Bad Id!'] }],
    [{ ids: [] }],
    [{ ids: ['dashboard'], userId: 'u2' }],
    [{}]
  ])('%j -> 400 INVALID_BODY and nothing is written', async body => {
    const res = await send(body, await seedUser())
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_BODY' })
    expect(await stored()).toBeUndefined()
  })

  it('without a token -> 401', async () => {
    expect((await send({ ids: ['dashboard'] })).status).toBe(401)
  })
})

describe('the public user carries toursSeen (plan 1031)', () => {
  it('login answers the stored list, and an empty one for a new account', async () => {
    const signup = await request(app).post('/api/v1/auth/signup')
      .send({ name: 'chefone', email: 'c@x.com', password: HASH, termsVersion: currentTermsVersion() })
    expect(signup.body.user.toursSeen).toEqual([])
    await testDb().collection('users').updateOne({ name: 'chefone' }, { $set: { toursSeen: ['dashboard'] } })
    const login = await request(app).post('/api/v1/auth/login').send({ name: 'chefone', password: 'pw' })
    expect(login.status).toBe(200)
    expect(login.body.user.toursSeen).toEqual(['dashboard'])
  })

  it('refresh answers the stored list', async () => {
    const token = await seedUser()
    await send({ ids: ['dashboard'] }, token)
    const cookie = jwt.sign({ userId: 'u1' }, process.env.JWT_REFRESH_SECRET, { expiresIn: '1h' })
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', [`fv_refresh_${process.env.PORT || 3000}=${cookie}`])
    expect(res.status).toBe(200)
    expect(res.body.user.toursSeen).toEqual(['dashboard'])
  })
})
