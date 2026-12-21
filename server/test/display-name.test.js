'use strict'
/**
 * Plan 948 (C-40, findings F-006 / F-061): a person's real name. Sign-up and "add team member" take an optional
 * `displayName` (1-60 chars), the token carries it, and every new stamp (`actorOf`) uses it, else the login name.
 */

const crypto = require('crypto')
const request = require('supertest')
const jwt = require('jsonwebtoken')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { stored, menuEventBody } = require('./helpers/v2-docs')
const { clearModuleCache } = require('../middleware/require-module')
const { israelDayOf } = require('../generated/schemas/entities')
const { actorOf } = require('../utils/actor')
const { cleanDisplayName } = require('../utils/username')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const db = c => testDb().collection(c)

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  clearModuleCache()
})

const SALT = 'b'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const signup = body => request(app).post('/api/v1/auth/signup')
  .send({ name: 'rdpc_chef', email: 'chef@x.com', password: HASH, termsVersion: currentTermsVersion(), ...body })

const OWNER = { userId: 'own1', name: 'rdct_owner', businessId: 'b1', businessRole: 'owner' }
const MICHAL = { userId: 'st1', name: 'rdct_michal', displayName: 'מיכל סגל', businessId: 'b1', businessRole: 'staff' }
const MICHAL_NO_NAME = { userId: 'st1', name: 'rdct_michal', businessId: 'b1', businessRole: 'staff' }

describe('cleanDisplayName and actorOf', () => {
  it('trims; blank or non-string is null', () => {
    expect(cleanDisplayName('  נועם ברלב ')).toBe('נועם ברלב')
    for (const v of ['', '   ', null, undefined, 5, {}]) expect(cleanDisplayName(v)).toBeNull()
  })

  it('actorOf takes the real name, else the login name', () => {
    expect(actorOf({ user: { userId: 'u', name: 'login', displayName: 'Real' } })).toEqual({ userId: 'u', name: 'Real' })
    expect(actorOf({ user: { userId: 'u', name: 'login' } })).toEqual({ userId: 'u', name: 'login' })
    expect(actorOf({ user: { userId: 'u' } })).toEqual({ userId: 'u', name: '' })
  })
})

describe('POST /auth/signup displayName', () => {
  it('stores and answers the real name, and the token carries it', async () => {
    const res = await signup({ displayName: '  נועם ברלב ' })
    expect(res.status).toBe(201)
    expect(res.body.user.displayName).toBe('נועם ברלב')
    expect(res.body.user.name).toBe('rdpc_chef')
    expect(jwt.decode(res.body.token)).toMatchObject({ name: 'rdpc_chef', displayName: 'נועם ברלב' })
    expect(await db('users').findOne({ name: 'rdpc_chef' })).toMatchObject({ displayName: 'נועם ברלב' })
  })

  it('no displayName: 201 and no displayName key anywhere', async () => {
    const res = await signup({})
    expect(res.status).toBe(201)
    expect(res.body.user).not.toHaveProperty('displayName')
    expect(jwt.decode(res.body.token)).not.toHaveProperty('displayName')
    expect(await db('users').findOne({ name: 'rdpc_chef' })).not.toHaveProperty('displayName')
  })

  it('61 characters: 400 INVALID_DISPLAY_NAME and no user written', async () => {
    const res = await signup({ displayName: 'א'.repeat(61) })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_DISPLAY_NAME' })
    expect(await db('users').countDocuments()).toBe(0)
    expect(await db('businesses').countDocuments()).toBe(0)
  })
})

describe('POST /business/team displayName', () => {
  beforeEach(async () => {
    await db('businesses').insertOne({ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
    await db('users').insertOne({ _id: 'own1', name: 'rdct_owner', email: 'o1@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: HASH })
  })
  const add = body => request(app).post('/api/v1/business/team').set(as(OWNER)).send({ name: 'rdct_michal', password: HASH, ...body })

  it('stores the real name, answers it and lists it', async () => {
    const res = await add({ displayName: 'מיכל סגל' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'rdct_michal', displayName: 'מיכל סגל', businessRole: 'staff' })
    const list = await request(app).get('/api/v1/business/team').set(as(OWNER))
    expect(list.status).toBe(200)
    expect(list.body.find(r => r.name === 'rdct_michal')).toMatchObject({ displayName: 'מיכל סגל' })
    expect(list.body.find(r => r.name === 'rdct_owner')).not.toHaveProperty('displayName')
  })

  it('the new member signs in with a token that carries the real name', async () => {
    await add({ displayName: 'מיכל סגל' })
    const login = await request(app).post('/api/v1/auth/login').send({ name: 'rdct_michal', password: 'pw' })
    expect(login.status).toBe(200)
    expect(jwt.decode(login.body.token)).toMatchObject({ name: 'rdct_michal', displayName: 'מיכל סגל' })
    expect(login.body.user.displayName).toBe('מיכל סגל')
  })

  it('no real name: no displayName key; 61 characters: 400 and no user', async () => {
    const plain = await add({})
    expect(plain.status).toBe(201)
    expect(plain.body).not.toHaveProperty('displayName')
    const long = await request(app).post('/api/v1/business/team').set(as(OWNER))
      .send({ name: 'rdct_long', password: HASH, displayName: 'x'.repeat(61) })
    expect(long.status).toBe(400)
    expect(long.body).toEqual({ error: 'INVALID_DISPLAY_NAME' })
    expect(await db('users').findOne({ name: 'rdct_long' })).toBeNull()
  })
})

describe('stamps take the real name', () => {
  async function seedEvent(id) {
    const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
      _id: id, userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: id, _userModified: false,
      stage: 'inquiry', stageHistory: [], notes: [],
    })
    await db('menuEvents').insertOne(doc)
  }
  const load = (who) => request(app).put('/api/v1/events/e1/loading').set(as(who)).send({ key: 'chafing', loaded: true })

  it('a loading tick with a real name in the token stamps it', async () => {
    await seedEvent('e1')
    const res = await load(MICHAL)
    expect(res.status).toBe(200)
    const row = (await db('menuEvents').findOne({ _id: 'e1' })).siteLogistics.loaded[0]
    expect(row).toMatchObject({ key: 'chafing', by: 'st1', byName: 'מיכל סגל' })
  })

  it('a loading tick with no real name stamps the login name', async () => {
    await seedEvent('e1')
    expect((await load(MICHAL_NO_NAME)).status).toBe(200)
    expect((await db('menuEvents').findOne({ _id: 'e1' })).siteLogistics.loaded[0].byName).toBe('rdct_michal')
  })

  it('a new event stamps its first history entry with the real name', async () => {
    const res = await request(app).post('/api/v1/data/menuEvents').set(as(MICHAL)).send(menuEventBody({ eventDate: '2026-12-01' }))
    expect(res.status).toBe(201)
    const doc = await db('menuEvents').findOne({ _id: res.body._id })
    expect(doc.stageHistory[0]).toMatchObject({ by: 'st1', byName: 'מיכל סגל' })
  })

  it('a daily-prep done tick with no real name still stamps the login name', async () => {
    await db('businesses').insertOne({ _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['dish_analysis'] })
    clearModuleCache()
    const today = israelDayOf(Date.now())
    const key = 'a|kg|hot'
    const sheet = await request(app).put(`/api/v1/daily-prep/${today}`).set(as(OWNER))
      .send({ lines: [{ recipeId: 'a', name: 'prep a', station: 'hot', unit: 'kg', par: 2 }] })
    expect(sheet.status).toBe(201)
    const res = await request(app).put(`/api/v1/daily-prep/${sheet.body._id}/lines/done`).set(as(MICHAL_NO_NAME)).send({ key, done: true })
    expect(res.status).toBe(200)
    const line = (await db('dailyPrepSheets').findOne({ _id: sheet.body._id })).lines.find(l => l.key === key)
    expect(line.done).toMatchObject({ by: 'st1', byName: 'rdct_michal' })
  })
})
