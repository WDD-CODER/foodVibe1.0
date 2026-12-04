'use strict'
/**
 * Plan 832: the eventTemplates collection. Owner-only writes, staff read base fields only,
 * a strict schema, and a hard delete (no Trash entry).
 */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { MODULE_KEYS } = require('../generated/schemas/modules')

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
  await db.collection('businesses').insertOne({
    _id: 'biz_T', name: 'biz_T', ownerId: 'o_T', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, modules: [...MODULE_KEYS],
  })
  clearModuleCache()
})

const OWNER = { userId: 'ownerT', role: 'user', businessId: 'biz_T', businessRole: 'owner' }
const STAFF = { userId: 'staffT', role: 'user', businessId: 'biz_T', businessRole: 'staff' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const URL = '/api/v1/data/eventTemplates'
const body = (extra = {}) => ({
  name: 'חתונה סטנדרטית', eventType: 'wedding', servingType: 'plated', guestCount: 120, sections: [], pricePerGuest: 250, ...extra,
})

describe('eventTemplates', () => {
  it('an owner POST works and stamps the business', async () => {
    const res = await request(app).post(URL).set(as(OWNER)).send(body())
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ businessId: 'biz_T', name: 'חתונה סטנדרטית' })
  })

  it('a staff POST answers 403', async () => {
    const res = await request(app).post(URL).set(as(STAFF)).send(body())
    expect(res.status).toBe(403)
    expect(await testDb().collection('eventTemplates').countDocuments()).toBe(0)
  })

  it('a staff GET returns base fields only', async () => {
    const created = await request(app).post(URL).set(as(OWNER)).send(body())
    const list = await request(app).get(URL).set(as(STAFF))
    expect(list.status).toBe(200)
    const doc = list.body.find(d => d._id === created.body._id)
    expect(doc).toBeTruthy()
    expect(doc.sections).toBeUndefined()
    expect(doc.pricePerGuest).toBeUndefined()
  })

  it('a body with an unknown key answers 400', async () => {
    const res = await request(app).post(URL).set(as(OWNER)).send(body({ eventDate: '2026-12-01', bogus: 1 }))
    expect(res.status).toBe(400)
  })

  it('DELETE removes the doc for good', async () => {
    const created = await request(app).post(URL).set(as(OWNER)).send(body())
    const del = await request(app).delete(`${URL}/${created.body._id}`).set(as(OWNER))
    expect(del.status).toBe(200)
    expect(await testDb().collection('eventTemplates').countDocuments({ _id: created.body._id })).toBe(0)
    const trash = await request(app).get('/api/v1/data/trash').set(as(OWNER))
    if (trash.status === 200 && Array.isArray(trash.body)) expect(trash.body.map(d => d._id)).not.toContain(created.body._id)
  })
})
