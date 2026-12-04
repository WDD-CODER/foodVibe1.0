'use strict'
/** Plan 836 - PUT /api/v1/events/:id/shopping: ticks and manual items of the shopping trip, stamped by the server. */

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
const put = (id, user, body) => request(app).put(`/api/v1/events/${id}/shopping`).set(as(user)).send(body)

describe('PUT /api/v1/events/:id/shopping', () => {
  it('staff ticks and unticks a line', async () => {
    await seed('e1')
    const res = await put('e1', STAFF, { key: 'p:a', taken: true })
    expect(res.status).toBe(200)
    expect(res.body.shopping.taken[0]).toMatchObject({ key: 'p:a', by: 'st1', byName: 'עובד' })
    const off = await put('e1', STAFF, { key: 'p:a', taken: false })
    expect(off.status).toBe(200)
    expect((await raw('e1')).shopping.taken).toEqual([])
  })

  it('a second tick keeps the first stamp', async () => {
    await seed('e1')
    await put('e1', STAFF, { key: 'k', taken: true })
    const first = (await raw('e1')).shopping.taken
    expect((await put('e1', OWNER, { key: 'k', taken: true })).status).toBe(200)
    expect((await raw('e1')).shopping.taken).toEqual(first)
  })

  it('adds an extra with a server id and stamp', async () => {
    await seed('e1')
    const res = await put('e1', STAFF, { addExtra: { name: '  לימונים ', qtyText: '2 ק"ג' } })
    expect(res.status).toBe(200)
    const [x] = (await raw('e1')).shopping.extras
    expect(x.id).toEqual(expect.any(String))
    expect(x).toMatchObject({ name: 'לימונים', qtyText: '2 ק"ג', by: 'st1', byName: 'עובד' })
    expect(typeof x.at).toBe('number')
  })

  it('removing an extra also removes its tick', async () => {
    await seed('e1')
    await put('e1', OWNER, { addExtra: { name: 'נייר כסף' } })
    const id = (await raw('e1')).shopping.extras[0].id
    await put('e1', OWNER, { key: `x:${id}`, taken: true })
    await put('e1', OWNER, { key: 'p:other', taken: true })
    const res = await put('e1', OWNER, { removeExtra: id })
    expect(res.status).toBe(200)
    const doc = await raw('e1')
    expect(doc.shopping.extras).toEqual([])
    expect(doc.shopping.taken.map(r => r.key)).toEqual(['p:other'])
  })

  it('refuses an empty name, a name over 80 and bodies of an unknown shape', async () => {
    await seed('e1')
    const bodies = [
      { addExtra: { name: '   ' } },
      { addExtra: { name: 'x'.repeat(81) } },
      { addExtra: { name: 'a', qtyText: 'q'.repeat(41) } },
      { addExtra: { name: 'a', other: 1 } },
      { key: 'k' },
      { key: 'k', taken: 'yes' },
      { key: 'k', taken: true, addExtra: { name: 'a' } },
      { removeExtra: '' },
      { foo: 1 },
      {},
    ]
    for (const body of bodies) {
      const res = await put('e1', OWNER, body)
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('BAD_SHOPPING')
    }
  })

  it('refuses the 101st extra', async () => {
    const extras = Array.from({ length: 100 }, (_, i) => ({ id: `i${i}`, name: `n${i}`, at: 1, by: 'own1', byName: 'x' }))
    await seed('e1', { shopping: { extras } })
    const res = await put('e1', OWNER, { addExtra: { name: 'one more' } })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('BAD_SHOPPING')
  })

  it('refuses the 601st tick', async () => {
    const taken = Array.from({ length: 600 }, (_, i) => ({ key: `k${i}`, at: 1, by: 'own1', byName: 'x' }))
    await seed('e1', { shopping: { taken } })
    const res = await put('e1', OWNER, { key: 'extra', taken: true })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('BAD_SHOPPING')
  })

  it('a finished event refuses every change', async () => {
    await seed('e2', { stage: 'finished' })
    for (const body of [{ key: 'k', taken: true }, { addExtra: { name: 'a' } }, { removeExtra: 'z' }]) {
      const res = await put('e2', OWNER, body)
      expect(res.status).toBe(409)
      expect(res.body.error).toBe('EVENT_FINISHED')
    }
  })

  it('a user of another business gets 404', async () => {
    await seed('e1')
    expect((await put('e1', OUTSIDER, { key: 'k', taken: true })).status).toBe(404)
  })

  it('a generic event save does not overwrite the shopping state', async () => {
    await seed('e1')
    await put('e1', OWNER, { addExtra: { name: 'לימונים' } })
    const before = (await raw('e1')).shopping
    await request(app).put('/api/v1/data/menuEvents/e1').set(as(OWNER))
      .send({ ...menuEventBody({ eventDate: '2026-12-01' }), shopping: { extras: [], taken: [] } })
    expect((await raw('e1')).shopping).toEqual(before)
  })
})
