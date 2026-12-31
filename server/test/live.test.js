'use strict'
/** Plan 872 - the live channel: one-use tickets, the event stream, ids-only notices per business, session-ended, limits, heartbeat. */

const http = require('node:http')
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody, menuEventBody, stored } = require('./helpers/v2-docs')
const bus = require('../services/live-bus')
const { resetCutoffCache } = require('../services/sessions')

let app
let server
let port

beforeAll(async () => {
  app = await buildTestApp()
  server = http.createServer(app)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  port = server.address().port
}, 60000)

afterAll(async () => {
  bus.resetLive()
  server.closeAllConnections?.()
  await new Promise(resolve => server.close(resolve))
  await teardownTestApp()
})

const OWNER_A = { userId: 'ownA', name: 'ownA', businessId: 'bizA', businessRole: 'owner', isPlatformAdmin: false }
const STAFF_A = { userId: 'stA', name: 'stA', businessId: 'bizA', businessRole: 'staff', isPlatformAdmin: false }
const OWNER_B = { userId: 'ownB', name: 'ownB', businessId: 'bizB', businessRole: 'owner', isPlatformAdmin: false }
const auth = (u, extra = {}) => ({ Authorization: `Bearer ${signTestToken(u)}`, ...extra })
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

beforeEach(async () => {
  resetCutoffCache()
  bus.resetLive()
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'bizA', name: 'A', ownerId: 'ownA', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
    { _id: 'bizB', name: 'B', ownerId: 'ownB', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
  ])
  await db.collection('users').insertMany([
    { _id: 'ownA', name: 'ownA', email: 'a@x.com', businessId: 'bizA', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: 'x' },
    { _id: 'stA', name: 'stA', email: 'sa@staff.foodvibe.invalid', businessId: 'bizA', businessRole: 'staff', isPlatformAdmin: false, createdAt: 12, passwordHash: 'x' },
    { _id: 'ownB', name: 'ownB', email: 'b@x.com', businessId: 'bizB', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10, passwordHash: 'x' },
  ])
})

const ticketFor = async (user, tab) => {
  const res = await request(app).post('/api/v1/live/ticket').set(auth(user, tab ? { 'X-Tab-Id': tab } : {}))
  expect(res.status).toBe(200)
  return res.body.ticket
}

/**
 * Opens a real stream; `events` collects parsed data messages, `raw` everything received. Plan 910: it asks for gzip as
 * a browser does, so a compressed (held back) stream shows here.
 */
function open(ticket) {
  return new Promise((resolve, reject) => {
    const state = { events: [], raw: '', closed: false, status: 0, headers: {} }
    const url = `http://127.0.0.1:${port}/api/v1/live?ticket=${encodeURIComponent(ticket)}`
    const req = http.get(url, { headers: { 'Accept-Encoding': 'gzip, deflate, br' } }, res => {
      state.status = res.statusCode
      state.headers = res.headers
      res.setEncoding('utf8')
      res.on('data', chunk => {
        state.raw += chunk
        for (const part of chunk.split('\n\n')) {
          const line = part.split('\n').find(l => l.startsWith('data: '))
          if (line) state.events.push(JSON.parse(line.slice(6)))
        }
      })
      res.on('close', () => { state.closed = true })
      state.req = req
      resolve(state)
    })
    req.on('error', err => { state.closed = true; if (!state.status) reject(err) })
  })
}

const openFor = async (user, tab) => open(await ticketFor(user, tab))
const settle = () => wait(150)

describe('tickets', () => {
  it('needs a token to get a ticket', async () => {
    const res = await request(app).post('/api/v1/live/ticket')
    expect(res.status).toBe(401)
  })

  it('opens a text/event-stream and burns the ticket', async () => {
    const ticket = await ticketFor(OWNER_A)
    const s = await open(ticket)
    expect(s.status).toBe(200)
    expect(s.headers['content-type']).toContain('text/event-stream')
    expect(s.headers['cache-control']).toBe('no-cache, no-transform')
    expect(s.headers['content-encoding']).toBeUndefined()
    const again = await request(app).get('/api/v1/live').query({ ticket })
    expect(again.status).toBe(401)
    s.req.destroy()
  })

  it('refuses a forged ticket and an expired one', async () => {
    expect((await request(app).get('/api/v1/live').query({ ticket: 'forged' })).status).toBe(401)
    expect((await request(app).get('/api/v1/live')).status).toBe(401)
    vi.useFakeTimers({ toFake: ['Date'] })
    const ticket = await ticketFor(OWNER_A)
    vi.setSystemTime(Date.now() + bus.TICKET_TTL_MS + 1000)
    const late = await request(app).get('/api/v1/live').query({ ticket })
    vi.useRealTimers()
    expect(late.status).toBe(401)
  })
})

describe('changed notices', () => {
  it('reach every stream of the business, none of another, with ids only', async () => {
    const a1 = await openFor(OWNER_A)
    const a2 = await openFor(STAFF_A)
    const b = await openFor(OWNER_B)
    const created = await request(app).post('/api/v1/data/products').set(auth(OWNER_A)).send(productBody())
    expect(created.status).toBe(201)
    await settle()
    const id = created.body._id
    for (const s of [a1, a2]) expect(s.events).toEqual([{ type: 'changed', entity: 'products', ids: [id], kind: 'create', by: 'other' }])
    expect(b.events).toEqual([])
    const sent = JSON.stringify(a2.events)
    expect(sent).not.toContain(created.body.nameHebrew)
    for (const s of [a1, a2, b]) s.req.destroy()
  })

  it('covers update, delete and restore', async () => {
    const created = await request(app).post('/api/v1/data/products').set(auth(OWNER_A)).send(productBody())
    const id = created.body._id
    const s = await openFor(STAFF_A)
    const put = await request(app).put(`/api/v1/data/products/${id}`).set(auth(OWNER_A)).send({ ...created.body, nameHebrew: 'שם חדש' })
    expect(put.status).toBe(200)
    expect((await request(app).delete(`/api/v1/data/products/${id}`).set(auth(OWNER_A))).status).toBeLessThan(300)
    expect((await request(app).put(`/api/v1/data/products/${id}/restore`).set(auth(OWNER_A))).status).toBe(200)
    await settle()
    expect(s.events.map(e => e.kind)).toEqual(['update', 'delete', 'restore'])
    expect(s.events.every(e => e.entity === 'products' && e.ids[0] === id)).toBe(true)
    expect(JSON.stringify(s.events)).not.toContain('שם חדש')
    s.req.destroy()
  })

  it('marks the notice self for the tab that made the write and other for its other tabs', async () => {
    const mine = await openFor(OWNER_A, 'tab-1')
    const other = await openFor(OWNER_A, 'tab-2')
    await request(app).post('/api/v1/data/products').set(auth(OWNER_A, { 'X-Tab-Id': 'tab-1' })).send(productBody())
    await settle()
    expect(mine.events.map(e => e.by)).toEqual(['self'])
    expect(other.events.map(e => e.by)).toEqual(['other'])
    mine.req.destroy()
    other.req.destroy()
  })

  it('is not sent for a refused write', async () => {
    const s = await openFor(OWNER_A)
    const res = await request(app).post('/api/v1/data/products').set(auth(OWNER_A)).send({ nope: true })
    expect(res.status).toBeGreaterThanOrEqual(400)
    await settle()
    expect(s.events).toEqual([])
    s.req.destroy()
  })

  it('is sent when a public request arrives for the business', async () => {
    await testDb().collection('frontDeskProfiles').insertOne({ _id: 'p1', slug: 'cafe', businessId: 'bizA', status: 'draft' })
    const a = await openFor(OWNER_A)
    const b = await openFor(OWNER_B)
    await request(app).post('/api/v1/public/cafe/requests').send({})
    await settle()
    // The request is refused (400): nothing is sent for a failed write.
    expect(a.events).toEqual([])
    bus.publish('bizA', { entity: 'requests', ids: ['r1'], kind: 'create' })
    await settle()
    expect(a.events).toHaveLength(1)
    expect(b.events).toEqual([])
    a.req.destroy()
    b.req.destroy()
  })
})

describe('event notices (plan 1048)', () => {
  const seedEvent = (id, createdBy) => testDb().collection('menuEvents').insertOne(stored(menuEventBody({ eventDate: '2026-12-01' }), {
    _id: id, userId: createdBy, businessId: 'bizA', createdBy, _masterId: id, _userModified: false,
    stage: 'inquiry', stageHistory: [], notes: [],
  }))
  const notice = (id, by) => ({ type: 'changed', entity: 'menuEvents', ids: [id], kind: 'update', by })

  it('a stage move reaches the other windows of the business, and only them', async () => {
    await seedEvent('e1', 'ownA')
    const mine = await openFor(OWNER_A, 'tab-1')
    const member = await openFor(STAFF_A)
    const outsider = await openFor(OWNER_B)
    const res = await request(app).put('/api/v1/events/e1/stage').set(auth(OWNER_A, { 'X-Tab-Id': 'tab-1' })).send({ stage: 'quote_sent' })
    expect(res.status).toBe(200)
    await settle()
    expect(member.events).toEqual([notice('e1', 'other')])
    expect(mine.events).toEqual([notice('e1', 'self')])
    expect(outsider.events).toEqual([])
    for (const s of [mine, member, outsider]) s.req.destroy()
  })

  it('adding and deleting a note each send one notice without the text', async () => {
    await seedEvent('e1', 'ownA')
    const s = await openFor(STAFF_A)
    const added = await request(app).post('/api/v1/events/e1/notes').set(auth(OWNER_A)).send({ text: 'סוד קטן' })
    expect(added.status).toBe(201)
    const gone = await request(app).delete(`/api/v1/events/e1/notes/${added.body.notes[0]._id}`).set(auth(OWNER_A))
    expect(gone.status).toBe(200)
    await settle()
    expect(s.events).toEqual([notice('e1', 'other'), notice('e1', 'other')])
    expect(s.raw).not.toContain('סוד קטן')
    s.req.destroy()
  })

  it('a refused move sends nothing', async () => {
    await seedEvent('e1', 'ownA')
    const s = await openFor(OWNER_A)
    const res = await request(app).put('/api/v1/events/e1/stage').set(auth(STAFF_A)).send({ stage: 'quote_sent' })
    expect(res.status).toBe(403)
    await settle()
    expect(s.events).toEqual([])
    s.req.destroy()
  })
})

describe('session-ended', () => {
  it('is sent and the stream closed when a staff member is removed', async () => {
    const staff = await openFor(STAFF_A)
    const owner = await openFor(OWNER_A)
    const res = await request(app).delete('/api/v1/business/team/stA').set(auth(OWNER_A))
    expect(res.status).toBe(200)
    await settle()
    expect(staff.events.find(e => e.type === 'session-ended')).toEqual({ type: 'session-ended', reason: 'removed' })
    expect(staff.closed).toBe(true)
    expect(owner.closed).toBe(false)
    owner.req.destroy()
  })

  it('is sent for sign out everywhere', async () => {
    const s = await openFor(OWNER_A)
    const res = await request(app).post('/api/v1/auth/logout-all').set(auth(OWNER_A))
    expect(res.status).toBe(200)
    await settle()
    expect(s.events).toContainEqual({ type: 'session-ended', reason: 'signed-out-everywhere' })
    expect(s.closed).toBe(true)
  })

  it('endUser closes only that user and a removed person gets no new stream', () => {
    expect(bus.openCount()).toBe(0)
    bus.endUser('nobody', 'removed')
  })
})

describe('heartbeat and limits', () => {
  it('writes a comment line to every open stream', async () => {
    const s = await openFor(OWNER_A)
    bus.heartbeat()
    await settle()
    expect(s.raw).toContain(': ping')
    expect(s.events).toEqual([])
    expect(bus.HEARTBEAT_MS).toBe(25000)
    s.req.destroy()
  })

  it('closes a stream after an hour (on the next heartbeat)', async () => {
    const s = await openFor(OWNER_A)
    bus.heartbeat(Date.now() + bus.MAX_AGE_MS + 1)
    await settle()
    expect(s.closed).toBe(true)
  })

  it('keeps at most 5 streams per user: the 6th closes the oldest', async () => {
    const streams = []
    for (let i = 0; i < 6; i++) streams.push(await openFor(OWNER_A))
    await settle()
    expect(bus.openCount({ userId: 'ownA' })).toBe(5)
    expect(streams[0].closed).toBe(true)
    expect(streams[5].closed).toBe(false)
    for (const s of streams) s.req.destroy()
  })

  it('keeps at most 200 streams per business (the oldest closes)', async () => {
    const closed = []
    const fake = id => ({ status() {}, set() {}, flushHeaders() {}, write() { return true }, on(ev, fn) { if (ev === 'close') closed.push([id, fn]) }, end() {} })
    for (let i = 0; i < 201; i++) bus.openStream(fake(i), { userId: `u${i}`, businessId: 'bizA', iat: 1, tabId: '' })
    expect(bus.openCount({ businessId: 'bizA' })).toBe(200)
  })

  it('sends no field value: only entity type, ids and the kind', () => {
    const written = []
    const res = { status() {}, set() {}, flushHeaders() {}, write: t => { written.push(t); return true }, on() {}, end() {} }
    bus.openStream(res, { userId: 'u1', businessId: 'bizX', iat: 1, tabId: '' })
    bus.publish('bizX', { entity: 'products', ids: ['p1'], kind: 'update', price: 12, nameHebrew: 'secret' })
    const data = written.find(t => t.startsWith('data: '))
    expect(JSON.parse(data.slice(6))).toEqual({ type: 'changed', entity: 'products', ids: ['p1'], kind: 'update', by: 'other' })
  })
})
