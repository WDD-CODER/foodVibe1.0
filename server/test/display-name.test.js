'use strict'
/**
 * Plan 948 (F-006, F-061): an optional real name on sign-up and "add team member", carried in the access token and
 * used as the name of every new stamp; with no real name the stamp keeps the login name.
 */
const crypto = require('crypto')
const request = require('supertest')
const jwt = require('jsonwebtoken')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { clearModuleCache } = require('../middleware/require-module')
const { currentTermsVersion } = require('../utils/terms-version')
const { israelDayOf } = require('../generated/schemas/entities')
const { cleanDisplayName } = require('../utils/username')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const SALT = 'c'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'rdct_owner', businessId: 'b1', businessRole: 'owner' }
const MICHAL = { userId: 'st1', name: 'rdct_michal', displayName: 'מיכל סגל', businessId: 'b1', businessRole: 'staff' }
const PLAIN = { userId: 'st1', name: 'rdct_michal', businessId: 'b1', businessRole: 'staff' }
const LONG = 'א'.repeat(61)

const signup = (extra = {}) => request(app).post('/api/v1/auth/signup')
  .send({ name: 'rdpc_noam', email: 'noam@x.com', password: HASH, termsVersion: currentTermsVersion(), ...extra })

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertOne({ _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, lastSyncedMasterVersion: 0 })
  await db('users').insertOne({ _id: 'own1', name: 'rdct_owner', email: 'o@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 1, passwordHash: HASH })
  clearModuleCache()
})

describe('cleanDisplayName', () => {
  it('trims, and gives null for blank or non-string', () => {
    expect(cleanDisplayName('  נועם ברלב ')).toBe('נועם ברלב')
    for (const v of ['', '   ', null, undefined, 5, {}]) expect(cleanDisplayName(v)).toBeNull()
  })
})

describe('sign-up with a real name', () => {
  it('stores and answers displayName, and the token carries it', async () => {
    const res = await signup({ displayName: 'נועם ברלב' })
    expect(res.status).toBe(201)
    expect(res.body.user.displayName).toBe('נועם ברלב')
    expect(res.body.user.name).toBe('rdpc_noam')
    expect(jwt.decode(res.body.token).displayName).toBe('נועם ברלב')
    expect((await db('users').findOne({ name: 'rdpc_noam' })).displayName).toBe('נועם ברלב')
  })

  it('no displayName: 201 and no displayName key in the answer or the token', async () => {
    const res = await signup()
    expect(res.status).toBe(201)
    expect(res.body.user).not.toHaveProperty('displayName')
    expect(jwt.decode(res.body.token)).not.toHaveProperty('displayName')
  })

  it('61 characters: 400 INVALID_DISPLAY_NAME and no user written', async () => {
    const res = await signup({ displayName: LONG })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('INVALID_DISPLAY_NAME')
    expect(await db('users').findOne({ name: 'rdpc_noam' })).toBeNull()
  })
})

describe('add team member with a real name', () => {
  const add = body => request(app).post('/api/v1/business/team').set(as(OWNER)).send({ password: HASH, ...body })

  it('the team row and the team list carry displayName', async () => {
    const res = await add({ name: 'rdct_michal', displayName: 'מיכל סגל' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'rdct_michal', displayName: 'מיכל סגל', businessRole: 'staff' })
    const list = await request(app).get('/api/v1/business/team').set(as(OWNER))
    expect(list.status).toBe(200)
    expect(list.body.find(r => r.name === 'rdct_michal')).toMatchObject({ displayName: 'מיכל סגל' })
    expect(list.body.find(r => r.name === 'rdct_owner')).not.toHaveProperty('displayName')
  })

  it('61 characters: 400 INVALID_DISPLAY_NAME and no user written', async () => {
    const res = await add({ name: 'rdct_michal', displayName: LONG })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('INVALID_DISPLAY_NAME')
    expect(await db('users').findOne({ name: 'rdct_michal' })).toBeNull()
  })
})

describe('stamps take the real name from the token', () => {
  async function seedEvent(id) {
    const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
      _id: id, userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: id, _userModified: false,
      stage: 'inquiry', stageHistory: [], notes: [],
    })
    await db('menuEvents').insertOne(doc)
  }
  const load = (id, user) => request(app).put(`/api/v1/events/${id}/loading`).set(as(user)).send({ key: 'chafing', loaded: true })

  it('a loading tick with a real name stores it as byName', async () => {
    await seedEvent('e1')
    expect((await load('e1', MICHAL)).status).toBe(200)
    const ev = await db('menuEvents').findOne({ _id: 'e1' })
    expect(ev.siteLogistics.loaded[0]).toMatchObject({ key: 'chafing', by: 'st1', byName: 'מיכל סגל' })
  })

  it('a loading tick with no real name stores the login name', async () => {
    await seedEvent('e1')
    expect((await load('e1', PLAIN)).status).toBe(200)
    expect((await db('menuEvents').findOne({ _id: 'e1' })).siteLogistics.loaded[0].byName).toBe('rdct_michal')
  })

  it('a daily-prep done tick with no real name still stamps the login name', async () => {
    await db('businesses').updateOne({ _id: 'b1' }, { $set: { modules: ['dish_analysis'] } })
    clearModuleCache()
    const line = { recipeId: 'a', name: 'prep a', station: 'hot', unit: 'kg', par: 2 }
    const sheet = await request(app).put(`/api/v1/daily-prep/${israelDayOf(Date.now())}`).set(as(OWNER)).send({ lines: [line] })
    expect(sheet.status).toBe(201)
    const res = await request(app).put(`/api/v1/daily-prep/${sheet.body._id}/lines/done`).set(as(PLAIN)).send({ key: 'a|kg|hot', done: true })
    expect(res.status).toBe(200)
    expect(res.body.done).toMatchObject({ by: 'st1', byName: 'rdct_michal' })
  })
})
