'use strict'
/** Plan 948 — one optional real name on a user: sign-up, team add and list, and the stamps that name who did it. */

const crypto = require('crypto')
const jwt = require('jsonwebtoken')
const request = require('supertest')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { clearModuleCache } = require('../middleware/require-module')
const { israelDayOf } = require('../generated/schemas/entities')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const SALT = 'b'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const MICHAL = { userId: 'st1', name: 'rdct_michal', displayName: 'מיכל סגל', businessId: 'b1', businessRole: 'staff' }
const PLAIN = { userId: 'st2', name: 'rdct_michal', businessId: 'b1', businessRole: 'staff' }
const TEAM = '/api/v1/business/team'

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertOne({ _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['events', 'event_logistics', 'dish_analysis'], lastSyncedMasterVersion: 0 })
  clearModuleCache()
})

const signup = body => request(app).post('/api/v1/auth/signup')
  .send({ name: 'chefone', email: 'c@x.com', password: HASH, termsVersion: currentTermsVersion(), ...body })

describe('sign-up', () => {
  it('stores the real name and answers it, in the user and in the token', async () => {
    const res = await signup({ displayName: '  נועם ברלב ' })
    expect(res.status).toBe(201)
    expect(res.body.user.displayName).toBe('נועם ברלב')
    expect(jwt.decode(res.body.token).displayName).toBe('נועם ברלב')
    const login = await request(app).post('/api/v1/auth/login').send({ name: 'chefone', password: 'pw' })
    expect(login.body.user.displayName).toBe('נועם ברלב')
  })

  it('with no real name the answer and the token have no displayName key', async () => {
    const res = await signup({})
    expect(res.status).toBe(201)
    expect(res.body.user).not.toHaveProperty('displayName')
    expect(jwt.decode(res.body.token)).not.toHaveProperty('displayName')
  })

  it('a 61-character real name answers 400 INVALID_DISPLAY_NAME and writes no user', async () => {
    const res = await signup({ displayName: 'א'.repeat(61) })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_DISPLAY_NAME' })
    expect(await db('users').countDocuments({})).toBe(0)
  })
})

describe('team', () => {
  const add = body => request(app).post(TEAM).set(as(OWNER)).send({ name: 'rdct_michal', password: HASH, ...body })

  it('adds staff with a real name and lists it', async () => {
    const res = await add({ displayName: 'מיכל סגל' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'rdct_michal', displayName: 'מיכל סגל' })
    const list = await request(app).get(TEAM).set(as(OWNER))
    expect(list.body).toEqual([expect.objectContaining({ name: 'rdct_michal', displayName: 'מיכל סגל' })])
  })

  it('a row with no real name has no displayName key; 61 characters is refused', async () => {
    const bad = await add({ displayName: 'x'.repeat(61) })
    expect(bad.status).toBe(400)
    expect(bad.body).toEqual({ error: 'INVALID_DISPLAY_NAME' })
    expect(await db('users').countDocuments({})).toBe(0)
    const res = await add({ displayName: '   ' })
    expect(res.status).toBe(201)
    expect(res.body).not.toHaveProperty('displayName')
  })
})

describe('stamps', () => {
  async function loadedName(user) {
    const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
      _id: 'e1', userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: 'e1', _userModified: false,
      stage: 'inquiry', stageHistory: [], notes: [],
    })
    await db('menuEvents').insertOne(doc)
    const res = await request(app).put('/api/v1/events/e1/loading').set(as(user)).send({ key: 'chafing', loaded: true })
    expect(res.status).toBe(200)
    return (await db('menuEvents').findOne({ _id: 'e1' })).siteLogistics.loaded[0].byName
  }

  it('a loading tick is stamped with the real name', async () => {
    expect(await loadedName(MICHAL)).toBe('מיכל סגל')
  })

  it('a loading tick by a token with no real name is stamped with the login name', async () => {
    expect(await loadedName(PLAIN)).toBe('rdct_michal')
  })

  it('a daily-prep done tick by a token with no real name stamps the login name', async () => {
    const day = israelDayOf(Date.now())
    const saved = await request(app).put(`/api/v1/daily-prep/${day}`).set(as(OWNER))
      .send({ lines: [{ recipeId: 'a', name: 'prep a', station: 'hot', unit: 'kg', par: 1 }] })
    expect(saved.status).toBe(201)
    const res = await request(app).put(`/api/v1/daily-prep/${saved.body._id}/lines/done`).set(as(PLAIN))
      .send({ key: 'a|kg|hot', done: true })
    expect(res.status).toBe(200)
    expect(res.body.done.byName).toBe('rdct_michal')
  })
})
