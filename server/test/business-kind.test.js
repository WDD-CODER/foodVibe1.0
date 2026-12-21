'use strict'
/**
 * Plan 798 - the business kind: stored at signup, set by the owner (PUT /api/v1/business/kind) and the platform admin,
 * and it never grants or removes a module by itself. Own file: the signup limiter allows 5 requests per app instance.
 */

const request = require('supertest')
const crypto = require('crypto')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { modulesOf, businessKindOf, DEFAULT_MODULES } = require('../generated/schemas/modules')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const SALT = 'b'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const signup = body => request(app).post('/api/v1/auth/signup').send({ name: 'chefone', email: 'c@x.com', password: HASH, termsVersion: currentTermsVersion(), ...body })
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const ADMIN = { userId: 'boss', name: 'The Boss', role: 'admin', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true }
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const putKind = (body, who = OWNER) => request(app).put('/api/v1/business/kind').set(as(who)).send(body)
const putPlatform = (body, id = 'b1') => request(app).put(`/api/v1/admin/businesses/${id}/platform`).set(as(ADMIN)).send(body)
const stored = id => testDb().collection('businesses').findOne({ _id: id })

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'bBoss', name: 'boss', ownerId: 'boss', createdAt: 1 },
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
  ])
  clearModuleCache()
})

describe('signup businessKind', () => {
  it('stores the type and the tools of that kind (plan 932)', async () => {
    const res = await signup({ businessKind: 'restaurant' })
    expect(res.status).toBe(201)
    const doc = await stored(res.body.user.businessId)
    expect(doc.businessKind).toBe('restaurant')
    expect(doc.modules).toEqual(['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan'])
  })

  it('catering, private chef and combined store their lists', async () => {
    const lists = {
      catering: ['events', 'event_logistics', 'frontdesk', 'ai_create', 'menu_design', 'monthly_plan'],
      private_chef: [...DEFAULT_MODULES]
    }
    for (const [kind, expected] of Object.entries(lists)) {
      const res = await signup({ businessKind: kind, email: `${kind}@x.com`, name: kind })
      expect(res.status).toBe(201)
      expect((await stored(res.body.user.businessId)).modules).toEqual(expected)
    }
    const res = await signup({ businessKind: 'combined', email: 'combined@x.com', name: 'combined' })
    expect(res.status).toBe(201)
    const union = new Set([...lists.catering, ...lists.private_chef, 'frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan'])
    expect(new Set((await stored(res.body.user.businessId)).modules)).toEqual(union)
  })

  it('no type stores neither field', async () => {
    const res = await signup({})
    expect(res.status).toBe(201)
    const doc = await stored(res.body.user.businessId)
    expect('businessKind' in doc).toBe(false)
    expect('modules' in doc).toBe(false)
    expect(businessKindOf(doc)).toBeNull()
  })

  it('an invalid type is 400 INVALID_BUSINESS_KIND and creates no user', async () => {
    const res = await signup({ businessKind: 'bakery' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_BUSINESS_KIND' })
    expect(await testDb().collection('users').countDocuments()).toBe(0)
    expect(await testDb().collection('businesses').countDocuments()).toBe(2)
  })
})

describe('PUT /api/v1/business/kind', () => {
  it('owner stores the type, leaves modules untouched and lists the missing modules', async () => {
    const res = await putKind({ kind: 'catering' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ businessKind: 'catering', missingModules: ['menu_design', 'monthly_plan'] })
    const doc = await stored('b1')
    expect(doc.businessKind).toBe('catering')
    expect('modules' in doc).toBe(false)
  })

  it('a hand-switched business keeps its modules', async () => {
    await testDb().collection('businesses').updateOne({ _id: 'b1' }, { $set: { modules: ['events', 'frontdesk', 'consultant_diag'] } })
    const res = await putKind({ kind: 'restaurant' })
    expect(res.status).toBe(200)
    expect(res.body.missingModules).toEqual(['ai_create', 'dish_analysis', 'monthly_plan'])
    expect((await stored('b1')).modules).toEqual(['events', 'frontdesk', 'consultant_diag'])
  })

  it('refuses a bad body with 400', async () => {
    expect((await putKind({ kind: 'bakery' })).status).toBe(400)
    expect((await putKind({})).status).toBe(400)
    expect('businessKind' in (await stored('b1'))).toBe(false)
  })

  it('staff and a consultant get 403 and nothing changes', async () => {
    expect((await putKind({ kind: 'catering' }, STAFF)).status).toBe(403)
    await testDb().collection('businessAccess').insertOne({ _id: 'g1', userId: 'c1', businessId: 'b1', role: 'consultant', grantedBy: 'own1', grantedByName: 'owner1', grantedAt: 1 })
    const consultant = { userId: 'c1', name: 'c', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'b2', acting: 'consultant' }
    expect((await putKind({ kind: 'catering' }, consultant)).status).toBe(403)
    expect('businessKind' in (await stored('b1'))).toBe(false)
  })

  it('404 when the business is missing', async () => {
    const res = await putKind({ kind: 'catering' }, { userId: 'x', name: 'x', businessId: 'nope', businessRole: 'owner' })
    expect(res.status).toBe(404)
  })
})

describe('platform admin and the kind', () => {
  it('stores the type, writes a history row and leaves modules untouched', async () => {
    const res = await putPlatform({ businessKind: 'combined', reason: 'pilot setup' })
    expect(res.status).toBe(200)
    const doc = await stored('b1')
    expect(doc.businessKind).toBe('combined')
    expect('modules' in doc).toBe(false)
    expect(doc.platformHistory).toHaveLength(1)
    expect(doc.platformHistory[0]).toMatchObject({ changed: ['businessKind'], changes: [{ field: 'businessKind', from: '', to: 'combined' }] })
  })

  it('the businesses list row carries the type, null when none', async () => {
    await putPlatform({ businessKind: 'restaurant', reason: 'pilot setup' })
    const res = await request(app).get('/api/v1/admin/businesses').set(as(ADMIN))
    expect(res.status).toBe(200)
    const rows = Array.isArray(res.body) ? res.body : res.body.rows ?? res.body.businesses
    expect(rows.find(r => r._id === 'b1').businessKind).toBe('restaurant')
    expect(rows.find(r => r._id === 'bBoss').businessKind).toBeNull()
  })

  it('a module the admin removed stays removed after owner and admin type changes', async () => {
    const removed = await putPlatform({ modules: ['events', 'event_logistics', 'ai_create'], reason: 'no frontdesk' })
    expect(removed.status).toBe(200)
    expect(removed.body.modules).not.toContain('frontdesk')
    const owner = await putKind({ kind: 'private_chef' })
    expect(owner.body.missingModules).toEqual(['frontdesk'])
    expect(modulesOf(await stored('b1'))).not.toContain('frontdesk')
    expect((await putPlatform({ businessKind: 'catering', reason: 'type only' })).status).toBe(200)
    expect(modulesOf(await stored('b1'))).not.toContain('frontdesk')
  })

  it('a business with no type reads as before', async () => {
    const doc = await stored('b1')
    expect(businessKindOf(doc)).toBeNull()
    expect(modulesOf(doc)).toEqual([...DEFAULT_MODULES])
  })
})
