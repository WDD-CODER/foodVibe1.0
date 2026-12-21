'use strict'
/** Plan 932 - the owner switches her front-desk page on (active) and off (draft) herself. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { templateFor } = require('../generated/schemas/front-desk-templates')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const ADMIN = { userId: 'boss', name: 'Dandan', role: 'admin', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true }
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const col = name => testDb().collection(name)
const put = (body, user = OWNER) => request(app).put('/api/v1/business/front-desk/status').set(as(user)).send(body)
const profile = () => col('frontDeskProfiles').findOne({ businessId: 'b1' })
const setProfile = set => col('frontDeskProfiles').updateOne({ businessId: 'b1' }, { $set: set })
const publicPage = () => request(app).get('/api/v1/public/my-catering')

beforeEach(async () => {
  for (const c of ['frontDeskProfiles', 'businesses', 'clients', 'requests', 'bookings']) await col(c).deleteMany({})
  await col('businesses').insertMany([
    { _id: 'b1', name: 'עסק', ownerId: 'own1', modules: ['frontdesk'] },
    { _id: 'b2', name: 'ללא פרופיל', ownerId: 'own2', modules: ['frontdesk'] }
  ])
  clearModuleCache()
  const created = await request(app).post('/api/v1/data/frontDeskProfiles').set(as(OWNER))
    .send({ ...templateFor('catering'), slug: 'my-catering', displayName: 'קייטרינג' })
  expect(created.status).toBe(201)
})

describe('PUT /business/front-desk/status', () => {
  it('the owner switches a draft page on and off; one history row each', async () => {
    expect((await profile()).status).toBe('draft')
    const on = await put({ status: 'active' })
    expect(on.status).toBe(200)
    expect(on.body).toEqual({ status: 'active' })
    let p = await profile()
    expect(p.status).toBe('active')
    expect(p.statusHistory).toHaveLength(1)
    expect(p.statusHistory[0]).toMatchObject({ from: 'draft', to: 'active', by: 'own1', byName: 'בעלים' })
    expect(typeof p.statusHistory[0].at).toBe('number')
    const page = await publicPage()
    expect(page.status).toBe(200)
    expect(page.body.available).toBe(true)

    const off = await put({ status: 'draft' })
    expect(off.status).toBe(200)
    expect(off.body).toEqual({ status: 'draft' })
    p = await profile()
    expect(p.status).toBe('draft')
    expect(p.statusHistory).toHaveLength(2)
    const closed = await publicPage()
    expect(closed.status === 404 || closed.body.available === false).toBe(true)
  })

  it('a pilot page switched off becomes draft; asking for the same state writes no row', async () => {
    await setProfile({ status: 'pilot' })
    const same = await put({ status: 'active' })
    expect(same.status).toBe(200)
    expect((await profile()).status).toBe('pilot')
    expect((await profile()).statusHistory).toBeUndefined()
    expect((await put({ status: 'draft' })).body).toEqual({ status: 'draft' })
    const p = await profile()
    expect(p.status).toBe('draft')
    expect(p.statusHistory[0]).toMatchObject({ from: 'pilot', to: 'draft' })
  })

  it('a suspended page answers 409 STATUS_SUSPENDED and stays suspended', async () => {
    await setProfile({ status: 'suspended' })
    for (const status of ['active', 'draft']) {
      const r = await put({ status })
      expect(r.status).toBe(409)
      expect(r.body.error).toBe('STATUS_SUSPENDED')
    }
    expect((await profile()).status).toBe('suspended')
  })

  it('refuses staff, no profile and a bad body', async () => {
    const staff = await put({ status: 'active' }, STAFF)
    expect(staff.status).toBe(403)
    expect((await profile()).status).toBe('draft')
    const none = await put({ status: 'active' }, { userId: 'own2', businessId: 'b2', businessRole: 'owner' })
    expect(none.status).toBe(404)
    expect(none.body.error).toBe('NO_PROFILE')
    for (const bad of [{ status: 'pilot' }, { status: 'suspended' }, {}, { status: 'active', extra: 1 }, { status: true }]) {
      const r = await put(bad)
      expect(r.status).toBe(400)
      expect(r.body.error).toBe('BAD_REQUEST_INPUT')
    }
    expect((await profile()).status).toBe('draft')
  })

  it('the platform admin route is unchanged', async () => {
    const res = await request(app).put('/api/v1/admin/businesses/b1/front-desk').set(as(ADMIN)).send({ status: 'pilot', reason: 'start' })
    expect(res.status).toBe(200)
    expect((await profile()).status).toBe('pilot')
  })
})
