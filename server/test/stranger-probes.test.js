'use strict'
/** Plan 953: a stranger or another business cannot probe record ids, plant a prep sheet, read AI use or reach the guest sign-in. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = name => testDb().collection(name)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER_A = { userId: 'ownA', name: 'a', businessId: 'bA', businessRole: 'owner' }
const MEMBER_A = { userId: 'stA', name: 'staff', businessId: 'bA', businessRole: 'staff' }
const SUPPLIERS = '/api/v1/data/suppliers'
const supplier = (extra = {}) => ({ nameHebrew: 'ספק', deliveryDays: [], minOrderMov: 0, leadTimeDays: 1, ...extra })
const post = body => request(app).post(SUPPLIERS).set(as(OWNER_A)).send(body)

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'bA', name: 'a', ownerId: 'ownA', createdAt: 1, modules: ['events'] },
    { _id: 'bB', name: 'b', ownerId: 'ownB', createdAt: 1, modules: ['events'] },
  ])
})

describe('F-048: a record id of another business cannot be probed', () => {
  it('a taken id and a free id are answered alike, with a server-made _id', async () => {
    const theirs = { _id: 'theirs', businessId: 'bB', userId: 'ownB', nameHebrew: 'של ב' }
    await db('suppliers').insertOne({ ...theirs })
    const taken = await post(supplier({ _id: 'theirs' }))
    expect(taken.status).toBe(201)
    expect(taken.body._id).not.toBe('theirs')
    expect(await db('suppliers').findOne({ _id: 'theirs' })).toEqual(theirs)
    expect(await db('suppliers').countDocuments({ businessId: 'bA' })).toBe(1)

    const free = await post(supplier({ _id: 'nobody-has-this' }))
    expect(free.status).toBe(201)
    expect(free.body._id).not.toBe('nobody-has-this')
    expect(Object.keys(free.body).sort()).toEqual(Object.keys(taken.body).sort())

    const none = await post(supplier())
    expect(none.status).toBe(201)
    expect(Object.keys(none.body).sort()).toEqual(Object.keys(taken.body).sort())
  })

  it('a type that is not allowed still answers its usual error', async () => {
    const res = await request(app).post('/api/v1/data/NOT_A_REAL_TYPE').set(as(OWNER_A)).send({ _id: 'theirs' })
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'Access to this entity type is not permitted' })
  })
})

describe('F-049: a prep sheet needs an event of the caller\'s own business', () => {
  const sheet = { eventName: 'x', eventDate: '2031-01-01', eventUpdatedAt: 1, lines: [] }
  const save = eventId => request(app).put(`/api/v1/prep-sheets/event/${eventId}`).set(as(OWNER_A)).send(sheet)

  it('a foreign or made-up event is 404 and nothing is stored', async () => {
    await db('menuEvents').insertOne({ _id: 'event-b', businessId: 'bB' })
    for (const eventId of ['event-b', 'made-up-id']) {
      const res = await save(eventId)
      expect(res.status, eventId).toBe(404)
      expect(res.body, eventId).toEqual({ error: 'Event not found' })
    }
    expect(await db('prepSheets').countDocuments({})).toBe(0)
  })

  it('an own event is 201, then 200; an existing sheet is still saved', async () => {
    await db('menuEvents').insertOne({ _id: 'event-a', businessId: 'bA' })
    expect((await save('event-a')).status).toBe(201)
    expect((await save('event-a')).status).toBe(200)
    await db('menuEvents').deleteMany({})
    expect((await save('event-a')).status).toBe(200)
  })
})

describe('F-050: the AI use needs a sign-in', () => {
  it('401 without a token, 200 with mine for a member', async () => {
    const anonymous = await request(app).get('/api/v1/ai/usage')
    expect(anonymous.status).toBe(401)
    expect(anonymous.body).toEqual({ error: 'No token provided' })
    const member = await request(app).get('/api/v1/ai/usage').set(as(MEMBER_A))
    expect(member.status).toBe(200)
    expect(member.body.mine).toMatchObject({ allowance: expect.any(Number), used: 0, remaining: expect.any(Number) })
  })
})

describe('F-153: no guest sign-in in production', () => {
  const before = process.env.NODE_ENV
  afterEach(() => { process.env.NODE_ENV = before })

  it('404 from loopback in production and no dev-guest user', async () => {
    process.env.NODE_ENV = 'production'
    const res = await request(app).post('/api/v1/auth/guest')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Not found' })
    expect(await db('users').countDocuments({ _id: 'dev-guest' })).toBe(0)
  })

  it('200 under NODE_ENV test', async () => {
    process.env.NODE_ENV = 'test'
    expect((await request(app).post('/api/v1/auth/guest')).status).toBe(200)
  })
})
