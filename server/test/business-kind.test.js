'use strict'
/**
 * Plan 798 — the business type (`businessKind`): stored at signup, changed by the owner and the platform admin, and
 * never changes `modules` by itself; an admin's removed module stays removed. Own file: the signup limiter allows
 * 5 requests per app instance.
 */

const request = require('supertest')
const crypto = require('crypto')
const { currentTermsVersion } = require('../utils/terms-version')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { DEFAULT_MODULES, modulesOf } = require('../generated/schemas/modules')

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
  clearModuleCache()
})

const SALT = 'b'.repeat(32)
const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
const signup = (name, body = {}) => request(app).post('/api/v1/auth/signup').send({ name, email: `${name}@x.com`, password: HASH, termsVersion: currentTermsVersion(), ...body })

const ADMIN = { userId: 'boss', name: 'The Boss', role: 'admin', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true }
const OWNER = { userId: 'ownerA', name: 'Owner A', businessId: 'bA', businessRole: 'owner' }
const STAFF = { userId: 'staffA', name: 'Staff A', businessId: 'bA', businessRole: 'staff' }
const CONSULTANT = { userId: 'c1', name: 'c', businessId: 'bA', businessRole: 'consultant', homeBusinessId: 'bC', acting: 'consultant' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const ownerPut = (body, who = OWNER) => request(app).put('/api/v1/business/kind').set(as(who)).send(body)
const adminPut = body => request(app).put('/api/v1/admin/businesses/bA/platform').set(as(ADMIN)).send(body)
const businesses = () => testDb().collection('businesses')
const stored = () => businesses().findOne({ _id: 'bA' })

async function seed(extra = {}) {
  await businesses().insertMany([
    { _id: 'bBoss', name: 'boss', ownerId: 'boss', createdAt: 1, internal: true, lastSyncedMasterVersion: 0 },
    { _id: 'bA', name: 'A', ownerId: 'ownerA', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, ...extra },
  ])
}

describe('signup with a business type', () => {
  it('stores the type and no modules; the business reads as the default four', async () => {
    const res = await signup('chefkind', { businessKind: 'restaurant' })
    expect(res.status).toBe(201)
    const business = await businesses().findOne({ _id: res.body.user.businessId })
    expect(business.businessKind).toBe('restaurant')
    expect(business).not.toHaveProperty('modules')
    expect(modulesOf(business)).toEqual([...DEFAULT_MODULES])
  })

  it('with no type stores neither the type nor modules', async () => {
    const res = await signup('chefnone')
    expect(res.status).toBe(201)
    const business = await businesses().findOne({ _id: res.body.user.businessId })
    expect(business).not.toHaveProperty('businessKind')
    expect(business).not.toHaveProperty('modules')
  })

  it('an invalid type is 400 INVALID_BUSINESS_KIND and creates no user', async () => {
    const res = await signup('chefbad', { businessKind: 'bakery' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_BUSINESS_KIND' })
    expect(await testDb().collection('users').countDocuments()).toBe(0)
    expect(await businesses().countDocuments()).toBe(0)
  })
})

describe('PUT /api/v1/business/kind (owner)', () => {
  it('stores the type, leaves modules untouched and lists the modules the type would add', async () => {
    await seed()
    const res = await ownerPut({ kind: 'catering' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ businessKind: 'catering', missingModules: ['monthly_plan', 'menu_design'] })
    const after = await stored()
    expect(after.businessKind).toBe('catering')
    expect(after).not.toHaveProperty('modules')
  })

  it('a hand-switched business keeps its modules', async () => {
    await seed({ modules: ['frontdesk', 'consultant_diag'] })
    const res = await ownerPut({ kind: 'restaurant' })
    expect(res.status).toBe(200)
    expect(res.body.missingModules).toEqual(['ai_create', 'dish_analysis', 'monthly_plan'])
    expect((await stored()).modules).toEqual(['frontdesk', 'consultant_diag'])
  })

  it('an invalid body is 400 and nothing is stored', async () => {
    await seed()
    expect((await ownerPut({ kind: 'bakery' })).status).toBe(400)
    expect((await ownerPut({ kind: 'catering', modules: ['events'] })).status).toBe(400)
    expect(await stored()).not.toHaveProperty('businessKind')
  })

  it('staff and a consultant get 403 and nothing is stored', async () => {
    await seed()
    await testDb().collection('businessAccess').insertOne({ _id: 'g1', userId: 'c1', businessId: 'bA', role: 'consultant', grantedBy: 'ownerA', grantedByName: 'Owner A', grantedAt: 1 })
    expect((await ownerPut({ kind: 'catering' }, STAFF)).status).toBe(403)
    expect((await ownerPut({ kind: 'catering' }, CONSULTANT)).status).toBe(403)
    expect(await stored()).not.toHaveProperty('businessKind')
  })

  it('404 when the business is missing', async () => {
    expect((await ownerPut({ kind: 'catering' })).status).toBe(404)
  })
})

describe('the platform admin and the type', () => {
  it('stores the type, writes a history row and leaves modules untouched', async () => {
    await seed()
    const res = await adminPut({ businessKind: 'combined', reason: 'pilot setup' })
    expect(res.status).toBe(200)
    const after = await stored()
    expect(after.businessKind).toBe('combined')
    expect(after).not.toHaveProperty('modules')
    expect(after.platformHistory).toHaveLength(1)
    expect(after.platformHistory[0]).toMatchObject({ reason: 'pilot setup', changed: ['businessKind'], changes: [{ field: 'businessKind', from: '', to: 'combined' }] })
  })

  it('the businesses list carries the type, null when none was chosen', async () => {
    await seed({ businessKind: 'restaurant' })
    const res = await request(app).get('/api/v1/admin/businesses').set(as(ADMIN))
    expect(res.status).toBe(200)
    const rows = res.body.rows ?? res.body
    const byId = Object.fromEntries(rows.map(r => [r._id, r]))
    expect(byId.bA.businessKind).toBe('restaurant')
    expect(byId.bBoss.businessKind).toBeNull()
  })

  it('a removed module stays removed after later owner and admin type changes', async () => {
    await seed({ businessKind: 'private_chef' })
    const removed = await adminPut({ modules: ['events', 'event_logistics', 'ai_create'], reason: 'no front desk' })
    expect(removed.status).toBe(200)
    expect(removed.body.modules).not.toContain('frontdesk')

    const owner = await ownerPut({ kind: 'combined' })
    expect(owner.status).toBe(200)
    expect(owner.body.missingModules).toContain('frontdesk')
    expect((await stored()).modules).not.toContain('frontdesk')

    expect((await adminPut({ businessKind: 'restaurant', reason: 'type only' })).status).toBe(200)
    const after = await stored()
    expect(after.businessKind).toBe('restaurant')
    expect(after.modules).toEqual(['events', 'event_logistics', 'ai_create'])
  })
})

describe('a business with no type', () => {
  it('reads as before: businessKind null in the admin list, its own modules kept', async () => {
    await seed({ modules: ['events'] })
    const res = await request(app).get('/api/v1/admin/businesses').set(as(ADMIN))
    const rows = res.body.rows ?? res.body
    const row = rows.find(r => r._id === 'bA')
    expect(row.businessKind).toBeNull()
    expect(row.modules).toEqual(['events'])
    const member = await request(app).get('/api/v1/business').set(as(OWNER))
    expect(member.status).toBe(200)
    expect(member.body).not.toHaveProperty('businessKind')
    expect((await stored()).modules).toEqual(['events'])
  })
})
