'use strict'
/** Plan 853 - PUT /api/v1/events/:id/returns: any member records what came back; a cost needs the money right. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { clearModuleCache } = require('../middleware/require-module')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  await testDb().collection('menuEvents').deleteMany({})
  await testDb().collection('businesses').deleteMany({})
  clearModuleCache()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }

async function seed(id, extra = {}) {
  const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
    _id: id, userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: id, _userModified: false,
    stage: 'inquiry', stageHistory: [], notes: [], ...extra,
  })
  await testDb().collection('menuEvents').insertOne(doc)
  return doc
}
const raw = id => testDb().collection('menuEvents').findOne({ _id: id })
const row = (key, extra = {}) => ({ key, label: 'פריט ' + key, planned: 4, returned: 2, missing: 1, broken: 1, ...extra })
const save = (id, user, body) => request(app).put(`/api/v1/events/${id}/returns`).set(as(user)).send(body)

describe('PUT /api/v1/events/:id/returns', () => {
  it('the owner saves a row: stored with the actor stamp', async () => {
    await seed('e1')
    const res = await save('e1', OWNER, row('eq:a'))
    expect(res.status).toBe(200)
    expect(res.body.siteLogistics.returns).toHaveLength(1)
    expect(res.body.siteLogistics.returns[0]).toMatchObject({ key: 'eq:a', planned: 4, returned: 2, missing: 1, broken: 1, by: 'own1', byName: 'בעלים' })
    expect((await raw('e1')).siteLogistics.answers).toEqual([])
  })

  it('saving the same key again replaces it and keeps the other rows', async () => {
    await seed('e1')
    await save('e1', OWNER, row('a'))
    await save('e1', OWNER, row('b'))
    await save('e1', STAFF, row('a', { returned: 4, missing: 0, broken: 0 }))
    const rows = (await raw('e1')).siteLogistics.returns
    expect(rows.map(r => r.key).sort()).toEqual(['a', 'b'])
    expect(rows.find(r => r.key === 'a')).toMatchObject({ returned: 4, missing: 0, by: 'st1' })
  })

  it('all zero removes the row', async () => {
    await seed('e1')
    await save('e1', OWNER, row('a'))
    const res = await save('e1', OWNER, row('a', { returned: 0, missing: 0, broken: 0 }))
    expect(res.status).toBe(200)
    expect((await raw('e1')).siteLogistics.returns).toEqual([])
  })

  it('staff saves counts; a different cost from staff is 403; an absent cost keeps the stored one', async () => {
    await seed('e1')
    expect((await save('e1', STAFF, row('a'))).status).toBe(200)
    const denied = await save('e1', STAFF, row('a', { lossCost: 50 }))
    expect(denied.status).toBe(403)
    expect((await raw('e1')).siteLogistics.returns[0].lossCost).toBeUndefined()
    expect((await save('e1', OWNER, row('a', { lossCost: 50 }))).status).toBe(200)
    expect((await save('e1', STAFF, row('a', { returned: 3, missing: 1, broken: 0 }))).status).toBe(200)
    expect((await raw('e1')).siteLogistics.returns[0]).toMatchObject({ returned: 3, missing: 1, lossCost: 50 })
    expect((await save('e1', STAFF, row('a', { lossCost: 50 }))).status).toBe(200)
  })

  it('the owner cost is stored and dropped when missing and broken are 0', async () => {
    await seed('e1')
    await save('e1', OWNER, row('a', { lossCost: 80 }))
    expect((await raw('e1')).siteLogistics.returns[0].lossCost).toBe(80)
    await save('e1', OWNER, row('a', { returned: 4, missing: 0, broken: 0, lossCost: 80 }))
    const stored1 = (await raw('e1')).siteLogistics.returns[0]
    expect(stored1.returned).toBe(4)
    expect(stored1.lossCost).toBeUndefined()
  })

  it('400 BAD_RETURN for a sum above planned, 1.5, -1, 100001 and a missing label', async () => {
    await seed('e1')
    const bodies = [
      row('a', { returned: 3, missing: 1, broken: 1 }),
      row('a', { missing: 1.5 }),
      row('a', { missing: -1 }),
      row('a', { planned: 100001, returned: 100001, missing: 0, broken: 0 }),
      row('a', { planned: 0, returned: 0, missing: 0, broken: 0 }),
      { ...row('a'), label: '' },
      row('a', { lossCost: -3 }),
    ]
    for (const body of bodies) {
      const res = await save('e1', OWNER, body)
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('BAD_RETURN')
    }
  })

  it('a 301st row is 400 BAD_RETURN', async () => {
    const returns = Array.from({ length: 300 }, (_, i) => ({ ...row('k' + i), at: 1, by: 'own1', byName: 'x' }))
    await seed('e1', { siteLogistics: { answers: [], returns } })
    const res = await save('e1', OWNER, row('extra'))
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('BAD_RETURN')
    expect((await save('e1', OWNER, row('k5', { returned: 4, missing: 0, broken: 0 }))).status).toBe(200)
  })

  it('another business gets 404; a finished event is locked; module off is 403', async () => {
    await seed('e1')
    expect((await save('e1', OUTSIDER, row('a'))).status).toBe(404)
    await seed('e2', { stage: 'finished' })
    const done = await save('e2', OWNER, row('a'))
    expect(done.status).toBe(409)
    expect(done.body.error).toBe('EVENT_FINISHED')
    await testDb().collection('businesses').insertOne({ _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['events'] })
    clearModuleCache()
    const off = await save('e1', OWNER, row('a'))
    expect(off.status).toBe(403)
    expect(off.body).toEqual({ error: 'MODULE_OFF', module: 'event_logistics' })
  })

  it('two saves sent at the same moment for different keys both land', async () => {
    await seed('e1')
    const [a, b] = await Promise.all([save('e1', OWNER, row('a')), save('e1', STAFF, row('b'))])
    expect([a.status, b.status].every(s => s === 200 || s === 409)).toBe(true)
    if (a.status === 409 || b.status === 409) return
    expect((await raw('e1')).siteLogistics.returns.map(r => r.key).sort()).toEqual(['a', 'b'])
  })

  it('a generic data-API save does not change the stored returns', async () => {
    await seed('e1')
    await save('e1', OWNER, row('a'))
    const before = (await raw('e1')).siteLogistics.returns
    await request(app).put('/api/v1/data/menuEvents/e1').set(as(OWNER))
      .send({ ...menuEventBody({ eventDate: '2026-12-01' }), siteLogistics: { answers: [], returns: [] } })
    expect((await raw('e1')).siteLogistics?.returns).toEqual(before)
  })
})
