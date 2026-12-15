'use strict'
/** Plan 838 - PUT /api/v1/events/:id/dietary: the guests' dietary needs, saved by their own route. */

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
const CONSULTANT = { userId: 'con1', name: 'יועץ', businessId: 'b1', businessRole: 'consultant' }
const CREATOR = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const OTHER_STAFF = { userId: 'st2', name: 'עובד אחר', businessId: 'b1', businessRole: 'staff' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }

async function seed(id, extra = {}) {
  const doc = stored(menuEventBody({ eventDate: '2026-12-01' }), {
    _id: id, userId: 'own1', businessId: 'b1', createdBy: 'st1', _masterId: id, _userModified: false,
    stage: 'inquiry', stageHistory: [], notes: [], ...extra,
  })
  await testDb().collection('menuEvents').insertOne(doc)
  return doc
}
const raw = id => testDb().collection('menuEvents').findOne({ _id: id })
const put = (id, user, body) => request(app).put(`/api/v1/events/${id}/dietary`).set(as(user)).send(body)

const gluten = { kind: 'allergy', allergenKey: 'gluten', label: 'גלוטן', guests: 2 }
const vegan = { kind: 'vegan', label: 'טבעוני', guests: 1, note: 'סודי-פתק' }

describe('PUT /api/v1/events/:id/dietary', () => {
  it('the owner saves two needs, each gets an id', async () => {
    await seed('e1')
    const res = await put('e1', OWNER, { needs: [gluten, vegan] })
    expect(res.status).toBe(200)
    const doc = await raw('e1')
    expect(doc.dietaryNeeds).toHaveLength(2)
    expect(doc.dietaryNeeds.every(n => typeof n._id === 'string' && n._id.length > 0)).toBe(true)
    expect(new Set(doc.dietaryNeeds.map(n => n._id)).size).toBe(2)
    expect(res.body.dietaryNeeds[0]).toMatchObject({ kind: 'allergy', allergenKey: 'gluten', guests: 2 })
  })

  it('a second save replaces the list and an empty list clears it', async () => {
    await seed('e1')
    await put('e1', OWNER, { needs: [gluten, vegan] })
    await put('e1', OWNER, { needs: [vegan] })
    expect((await raw('e1')).dietaryNeeds.map(n => n.kind)).toEqual(['vegan'])
    expect((await put('e1', OWNER, { needs: [] })).status).toBe(200)
    expect((await raw('e1')).dietaryNeeds).toEqual([])
  })

  it('duplicate ids are replaced', async () => {
    await seed('e1')
    await put('e1', OWNER, { needs: [{ ...gluten, _id: 'same' }, { ...vegan, _id: 'same' }] })
    const ids = (await raw('e1')).dietaryNeeds.map(n => n._id)
    expect(ids[0]).toBe('same')
    expect(new Set(ids).size).toBe(2)
  })

  it('the data API cannot write the field, and a form-style update keeps it', async () => {
    const doc = await seed('e1')
    await put('e1', OWNER, { needs: [gluten] })
    const { _id, ...rest } = (await raw('e1'))
    const sneaky = { ...rest, dietaryNeeds: [{ _id: 'x', kind: 'vegan', label: 'טבעוני', guests: 9 }] }
    await request(app).put('/api/v1/data/menuEvents/e1').set(as(OWNER)).send(sneaky)
    expect((await raw('e1')).dietaryNeeds.map(n => n.label)).toEqual(['גלוטן'])
    const { dietaryNeeds: _drop, ...form } = rest
    await request(app).put('/api/v1/data/menuEvents/e1').set(as(OWNER)).send({ ...form, _id })
    expect((await raw('e1')).dietaryNeeds.map(n => n.label)).toEqual(['גלוטן'])
    expect(doc._id).toBe('e1')
  })

  it('refuses bad needs with 400 BAD_DIETARY', async () => {
    await seed('e1')
    const bodies = [
      { needs: [{ kind: 'allergy', label: 'גלוטן', guests: 1 }] },
      { needs: Array.from({ length: 31 }, () => vegan) },
      { needs: [{ ...vegan, guests: 0 }] },
      { needs: [{ ...vegan, guests: 1.5 }] },
      { needs: [{ ...vegan, note: 'n'.repeat(201) }] },
      { needs: 'x' },
      {},
    ]
    for (const body of bodies) {
      const res = await put('e1', OWNER, body)
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('BAD_DIETARY')
    }
    expect((await raw('e1')).dietaryNeeds).toBeUndefined()
  })

  it('a consultant is refused', async () => {
    await seed('e1')
    expect((await put('e1', CONSULTANT, { needs: [vegan] })).status).toBe(403)
  })

  it('the creator-staff member saves, another staff member is refused', async () => {
    await seed('e1')
    expect((await put('e1', CREATOR, { needs: [vegan] })).status).toBe(200)
    expect((await put('e1', OTHER_STAFF, { needs: [] })).status).toBe(403)
    expect((await raw('e1')).dietaryNeeds).toHaveLength(1)
  })

  it('another business gets 404', async () => {
    await seed('e1')
    expect((await put('e1', OUTSIDER, { needs: [vegan] })).status).toBe(404)
  })

  it('a finished event is locked', async () => {
    await seed('e1', { stage: 'finished' })
    const res = await put('e1', OWNER, { needs: [vegan] })
    expect(res.status).toBe(409)
    expect(res.body.error).toBe('EVENT_FINISHED')
  })

  it('writes no note text to the log output', async () => {
    await seed('e1')
    const chunks = []
    const out = process.stdout.write.bind(process.stdout)
    const err = process.stderr.write.bind(process.stderr)
    process.stdout.write = (c, ...a) => (chunks.push(String(c)), out(c, ...a))
    process.stderr.write = (c, ...a) => (chunks.push(String(c)), err(c, ...a))
    try {
      expect((await put('e1', OWNER, { needs: [vegan] })).status).toBe(200)
    } finally {
      process.stdout.write = out
      process.stderr.write = err
    }
    expect(chunks.join('')).not.toContain('סודי-פתק')
  })
})
