'use strict'
/** Plan 549 - /api/v1/bookings/:id/status: the Wave 1 moves, the no-show rule and the client's no-show counter. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { createRequest } = require('../utils/request-create')
const { profileWith } = require('../generated/schemas/testing/table-engine-fixtures')
const { jerusalemEpoch } = require('../generated/schemas/front-desk/local-time')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }
const HOUR = 3_600_000
const raw = id => testDb().collection('bookings').findOne({ _id: id })
const move = (user, id, status) => request(app).put(`/api/v1/bookings/${id}/status`).set(as(user)).send({ status })

async function seed(id, status, startAt = Date.now() - HOUR) {
  await testDb().collection('bookings').insertOne({
    _id: id, schemaVersion: 2, businessId: 'b1', createdBy: 'own1', createdAt: 1, updatedAt: 1,
    kind: 'table', status, source: 'request', date: '2026-12-01', time: '19:00', startAt, endAt: startAt + 90 * 60000,
    durationMinutes: 90, partySize: 4, clientId: 'c1', guestName: 'דנה', guestPhone: '0521234567',
    statusHistory: [{ status, at: 1, by: 'own1', byName: 'בעלים', via: 'server' }], publicToken: id.padEnd(32, 'B'),
  })
}

beforeEach(async () => {
  for (const c of ['bookings', 'clients']) await testDb().collection(c).deleteMany({})
  await testDb().collection('clients').insertOne({ _id: 'c1', businessId: 'b1', counters: { noShows: 0 } })
})

describe('PUT /:id/status', () => {
  it.each([
    ['confirmed', 'seated'], ['seated', 'finished'], ['confirmed', 'no_show'], ['confirmed', 'cancelled'], ['seated', 'cancelled'],
  ])('%s -> %s answers 200 and appends one history entry', async (from, to) => {
    await seed('b1x', from)
    const res = await move(STAFF, 'b1x', to)
    expect(res.status).toBe(200)
    expect(res.body.status).toBe(to)
    expect(res.body.statusHistory).toHaveLength(2)
    expect(res.body.statusHistory[1]).toMatchObject({ status: to, by: 'st1', byName: 'עובד', via: 'member' })
  })

  it.each([
    ['finished', 'seated'], ['cancelled', 'confirmed'], ['seated', 'no_show'], ['confirmed', 'finished'], ['no_show', 'seated'],
  ])('%s -> %s answers 409 BAD_STATUS and changes nothing', async (from, to) => {
    await seed('b1x', from)
    const before = await raw('b1x')
    const res = await move(OWNER, 'b1x', to)
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'BAD_STATUS' })
    expect(await raw('b1x')).toEqual(before)
  })

  it('no_show before startAt is 409 BAD_STATUS and the counter stays 0', async () => {
    await seed('b1x', 'confirmed', Date.now() + 5 * HOUR)
    const res = await move(OWNER, 'b1x', 'no_show')
    expect(res.status).toBe(409)
    expect(res.body.error).toBe('BAD_STATUS')
    expect((await testDb().collection('clients').findOne({ _id: 'c1' })).counters.noShows).toBe(0)
  })

  it('no_show after startAt adds 1 to the client\'s counters.noShows', async () => {
    await seed('b1x', 'confirmed')
    expect((await move(OWNER, 'b1x', 'no_show')).status).toBe(200)
    expect((await testDb().collection('clients').findOne({ _id: 'c1' })).counters.noShows).toBe(1)
  })

  it('another business gets 404 and an unknown status 400', async () => {
    await seed('b1x', 'confirmed')
    expect((await move(OUTSIDER, 'b1x', 'seated')).status).toBe(404)
    expect((await move(OWNER, 'b1x', 'bogus')).status).toBe(400)
    expect((await raw('b1x')).status).toBe('confirmed')
  })
})

describe('plan 954: change and cancel without the tables module', () => {
  const DATE = '2026-12-01'
  const when = (user, id, body) => request(app).put('/api/v1/bookings/' + id + '/when').set(as(user)).send(body)
  const seedFour = (id, status = 'confirmed') => seed(id, status, jerusalemEpoch(DATE, '19:00'))

  beforeEach(async () => {
    for (const c of ['businesses', 'requests', 'frontDeskProfiles']) await testDb().collection(c).deleteMany({})
    await testDb().collection('businesses').insertOne({ _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['frontdesk'] })
    clearModuleCache()
  })

  afterAll(async () => {
    await testDb().collection('businesses').deleteMany({})
    clearModuleCache()
  })

  it('a 4-diner booking becomes 5: updatedAt moves and the covers of the hour follow', async () => {
    await seedFour('b1x')
    const res = await when(STAFF, 'b1x', { partySize: 5 })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ partySize: 5, time: '19:00', date: DATE, durationMinutes: 90 })
    expect(res.body.updatedAt).toBeGreaterThan(1)
    const day = await request(app).get('/api/v1/bookings/day').query({ date: DATE }).set(as(STAFF))
    expect(day.body.coversByHour['19']).toBe(5)
  })

  it('a date and time change moves startAt and endAt by the Jerusalem wall clock', async () => {
    await seedFour('b1x')
    const res = await when(OWNER, 'b1x', { date: '2027-04-10', time: '20:30' })
    expect(res.status).toBe(200)
    expect(res.body.startAt).toBe(jerusalemEpoch('2027-04-10', '20:30'))
    expect(res.body.endAt).toBe(res.body.startAt + 90 * 60000)
    expect(res.body.partySize).toBe(4)
  })

  it('tableKeys answer 400 and held tables answer 403; nothing changes', async () => {
    await seedFour('b1x')
    const before = await raw('b1x')
    expect((await when(OWNER, 'b1x', { tableKeys: ['abcdef1'] })).status).toBe(400)
    expect(await raw('b1x')).toEqual(before)
    await testDb().collection('bookings').updateOne({ _id: 'b1x' }, { $set: { tableKeys: ['abcdef1'] } })
    const held = await when(OWNER, 'b1x', { partySize: 5 })
    expect([held.status, held.body]).toEqual([403, { error: 'MODULE_OFF', module: 'tables' }])
    expect((await raw('b1x')).partySize).toBe(4)
  })

  it.each(['seated', 'cancelled'])('a %s booking answers 409', async status => {
    await seedFour('b1x', status)
    expect((await when(OWNER, 'b1x', { partySize: 5 })).status).toBe(409)
    expect((await raw('b1x')).partySize).toBe(4)
  })

  it('another business gets 404', async () => {
    await seedFour('b1x')
    expect((await when(OUTSIDER, 'b1x', { partySize: 5 })).status).toBe(404)
  })

  async function approvedRequest(bookingId) {
    const profile = { ...profileWith(), _id: 'p1', businessId: 'b1' }
    await testDb().collection('frontDeskProfiles').insertOne(profile)
    const input = {
      kind: 'table', guestName: 'דנה', guestPhone: '0521234567', wanted: { date: DATE, time: '19:00', partySize: 4 }, answers: [],
    }
    const { request: doc } = await createRequest(testDb(), 'b1', profile, input, {
      channel: 'public_form', actor: 'public:form', via: 'guest', approvedBooking: { id: bookingId, at: 1 },
    })
    await testDb().collection('bookings').updateOne({ _id: bookingId }, { $set: { requestId: doc._id } })
    return { doc, profile }
  }

  it('the owner cancel moves the approved request to cancelled and the guest page says so', async () => {
    await seedFour('b1x')
    const { doc, profile } = await approvedRequest('b1x')
    expect((await move(STAFF, 'b1x', 'cancelled')).status).toBe(200)
    const stored = await testDb().collection('requests').findOne({ _id: doc._id })
    expect(stored.status).toBe('cancelled')
    expect(stored.statusHistory.at(-1)).toMatchObject({ status: 'cancelled', by: 'st1', byName: 'עובד', via: 'member' })
    const page = await request(app).get('/api/v1/public/' + profile.slug + '/requests/' + doc.publicToken)
    expect(page.status).toBe(200)
    expect(page.body.status).toBe('cancelled')
  })

  it('cancelling a booking with no request leaves every request as it was', async () => {
    await seedFour('b1x')
    await seedFour('b1y')
    const { doc } = await approvedRequest('b1y')
    const before = await testDb().collection('requests').findOne({ _id: doc._id })
    expect((await move(OWNER, 'b1x', 'cancelled')).status).toBe(200)
    expect(await testDb().collection('requests').findOne({ _id: doc._id })).toEqual(before)
  })
})
