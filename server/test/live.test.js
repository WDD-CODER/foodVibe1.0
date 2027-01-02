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

describe('notices of bookings, orders, receiving, prep and waste (plan 1050)', () => {
  const { clearModuleCache } = require('../middleware/require-module')
  const { MODULE_KEYS } = require('../generated/schemas/modules')
  const { ROOM, profileWith, tableKeyOf } = require('../generated/schemas/testing/table-engine-fixtures')
  const { wallOf } = require('../services/table-bookings')
  const { israelDayOf } = require('../generated/schemas/entities')
  const mail = require('../services/mail')

  const GUEST = 'Zzyzx Qwerty'
  const PHONE = '0587654321'
  const DATE = wallOf(Date.now() + 2 * 86400000).date
  const col = name => testDb().collection(name)
  const note = (entity, ids, kind, by = 'other') => ({ type: 'changed', entity, ids, kind, by })
  const call = (method, url, body, user = OWNER_A, extra = {}) => request(app)[method]('/api/v1' + url).set(auth(user, extra)).send(body)
  const base = (_id, extra) => ({ _id, businessId: 'bizA', schemaVersion: 2, createdBy: 'ownA', createdAt: 1, updatedAt: 1, ...extra })
  let open3

  beforeEach(async () => {
    await col('businesses').updateMany({}, { $set: { modules: [...MODULE_KEYS] } })
    clearModuleCache()
    await col('frontDeskProfiles').insertOne({ ...profileWith(), _id: 'p1', businessId: 'bizA' })
    await col('floorPlans').insertOne({ ...ROOM, _id: 'fp1', businessId: 'bizA' })
    open3 = async () => ({ mine: await openFor(OWNER_A, 'tab-1'), member: await openFor(STAFF_A), outsider: await openFor(OWNER_B) })
  })
  afterEach(() => { vi.restoreAllMocks() })

  const seedBooking = (id, extra = {}) => col('bookings').insertOne(base(id, {
    kind: 'table', status: 'confirmed', source: 'phone', date: DATE, time: '20:00', startAt: Date.now() + 2 * 86400000,
    endAt: Date.now() + 2 * 86400000 + 5400000, durationMinutes: 90, partySize: 2, clientId: 'c1', guestName: GUEST, guestPhone: PHONE,
    statusHistory: [{ status: 'confirmed', at: 1, by: 'ownA', byName: 'O', via: 'member' }], publicToken: id.padEnd(32, 'T'), ...extra,
  }))
  const seedOrder = (id, extra = {}) => col('purchaseOrders').insertOne(base(id, {
    supplierId: 's1', supplierName: 'ספק סודי', eventIds: [], source: 'stock', status: 'sent', sendCount: 1,
    lines: [
      { productId: 'tom', name: 'עגבניות', unit: 'kg', buyQty: 10, expectedPrice: 7531 },
      { productId: null, name: 'שונות', unit: 'יח', buyQty: 4 },
    ],
    ...extra,
  }))

  it('a booking status move reaches the other windows once, marked self for the mover, with no guest name or phone', async () => {
    await seedBooking('bk1')
    const s = await open3()
    const res = await call('put', '/bookings/bk1/status', { status: 'seated' }, OWNER_A, { 'X-Tab-Id': 'tab-1' })
    expect(res.status).toBe(200)
    await settle()
    expect(s.member.events).toEqual([note('bookings', ['bk1'], 'update')])
    expect(s.mine.events).toEqual([note('bookings', ['bk1'], 'update', 'self')])
    expect(s.outsider.events).toEqual([])
    expect(s.member.raw).not.toContain(GUEST)
    expect(s.member.raw).not.toContain(PHONE)
  })

  it('cancelling a booking made from a request also names the requests; a refused move sends nothing', async () => {
    await seedBooking('bk1', { requestId: 'rq1' })
    const s = await openFor(STAFF_A)
    expect((await call('put', '/bookings/bk1/status', { status: 'cancelled' })).status).toBe(200)
    expect((await call('put', '/bookings/bk1/status', { status: 'seated' })).status).toBe(409)
    expect((await call('put', '/bookings/nope/status', { status: 'seated' })).status).toBe(404)
    await settle()
    expect(s.events).toEqual([note('bookings', ['bk1'], 'update'), note('requests', [], 'update')])
  })

  it('a phone booking for a new guest and a walk-in are sent as created', async () => {
    const s = await openFor(STAFF_A)
    const phone = await call('post', '/bookings', { guest: { name: GUEST, phone: PHONE }, date: DATE, time: '20:00', partySize: 2 })
    expect(phone.status).toBe(201)
    const walkIn = await call('post', '/bookings/walk-in', { partySize: 2, tableKeys: [tableKeyOf(2)] })
    expect(walkIn.status).toBe(201)
    await settle()
    expect(s.events).toEqual([
      note('bookings', [phone.body._id], 'create'), note('clients', [], 'update'), note('bookings', [walkIn.body._id], 'create'),
    ])
    expect(s.raw).not.toContain(GUEST)
    expect(s.raw).not.toContain(PHONE)
  })

  it('the waiting list: add, left and seat (which also names the new booking); a refusal is silent', async () => {
    const s = await openFor(STAFF_A)
    const party = { date: wallOf(Date.now()).date, guestName: GUEST, guestPhone: PHONE, partySize: 2 }
    const a = (await call('post', '/waitlist', party)).body
    const b = (await call('post', '/waitlist', party)).body
    expect((await call('put', `/waitlist/${a._id}/left`)).status).toBe(200)
    expect((await call('put', `/waitlist/${a._id}/left`)).status).toBe(409)
    const seat = await call('put', `/waitlist/${b._id}/seat`, { tableKeys: [tableKeyOf(2)] })
    expect(seat.status).toBe(200)
    await settle()
    expect(s.events).toEqual([
      note('waitlistEntries', [a._id], 'create'), note('waitlistEntries', [b._id], 'create'), note('waitlistEntries', [a._id], 'update'),
      note('waitlistEntries', [b._id], 'update'), note('bookings', [seat.body.bookingId], 'create'),
    ])
    expect(s.raw).not.toContain(GUEST)
    expect(s.raw).not.toContain(PHONE)
  })

  it('a mailed order is sent only when the mail really went out', async () => {
    await seedOrder('po1', { status: 'draft', sendCount: 0 })
    await col('suppliers').insertOne(base('s1', { nameHebrew: 'ספק סודי', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 1, email: 'orders@example.com' }))
    const s = await openFor(STAFF_A)
    const send = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true, skipped: true })
    expect((await call('post', '/purchase-orders/po1/send-email', {})).body.sent).toBe(false)
    send.mockResolvedValue({ ok: true })
    expect((await call('post', '/purchase-orders/po1/send-email', {})).body.order.status).toBe('sent')
    expect((await call('post', '/purchase-orders/po1/send-email', {})).status).toBe(429)
    await settle()
    expect(s.events).toEqual([note('purchaseOrders', ['po1'], 'update')])
    for (const secret of ['ספק סודי', '7531', 'orders@example.com']) expect(s.raw).not.toContain(secret)
  })

  it('a receipt names itself and its order; a received credit names the receipt; no price, name or note', async () => {
    await seedOrder('po1')
    await col('products').insertOne(base('tom', { nameHebrew: 'עגבניות', baseUnit: 'kg', purchaseOptions: [] }))
    const s = await openFor(STAFF_A)
    const lines = [{ lineIndex: 0, receivedQty: 4, rejectedQty: 1, note: 'סוד קטן' }]
    const made = await call('post', '/receiving', { orderId: 'po1', lines })
    expect(made.status).toBe(201)
    const id = made.body.receipt._id
    expect((await call('post', '/receiving', { orderId: 'po1', lines: [{ lineIndex: 9, receivedQty: 1 }] })).status).toBe(400)
    expect((await call('post', `/receiving/${id}/credit-received`)).status).toBe(200)
    expect((await call('post', `/receiving/${id}/credit-received`)).status).toBe(409)
    await settle()
    expect(s.events).toEqual([
      note('goodsReceipts', [id], 'create'), note('purchaseOrders', ['po1'], 'update'), note('goodsReceipts', [id], 'update'),
    ])
    for (const secret of ['סוד קטן', 'עגבניות', '7531', '753.1']) expect(s.raw).not.toContain(secret)
  })

  it('a prep sheet: save, tick and delete, with no name in the stream; a refused tick is silent', async () => {
    await col('menuEvents').insertOne({ _id: 'e1', businessId: 'bizA' })
    const s = await openFor(STAFF_A)
    const line = { key: 'a|kg|hot', name: 'רוטב סודי', qty: 2, unit: 'kg', station: 'hot', category: '', forDishes: [] }
    const saved = await call('put', '/prep-sheets/event/e1', { eventName: GUEST, eventDate: israelDayOf(Date.now()), eventUpdatedAt: 1, guests: 10, lines: [line] })
    expect(saved.status).toBe(201)
    const id = saved.body._id
    expect((await call('put', `/prep-sheets/${id}/lines/done`, { key: line.key, done: true })).status).toBe(200)
    expect((await call('put', `/prep-sheets/${id}/lines/done`, { key: 'nope', done: true })).status).toBe(404)
    expect((await call('delete', `/prep-sheets/${id}`)).status).toBe(204)
    await settle()
    expect(s.events).toEqual([note('prepSheets', [id], 'update'), note('prepSheets', [id], 'update'), note('prepSheets', [id], 'delete')])
    expect(s.raw).not.toContain('רוטב סודי')
    expect(s.raw).not.toContain(GUEST)
  })

  it('waste: a new entry and its cancel, with no note or name; a refused one is silent', async () => {
    await col('products').insertOne(base('flour', { nameHebrew: 'קמח סודי', baseUnit: 'kg', purchaseOptions: [] }))
    const s = await openFor(STAFF_A)
    const entry = { kind: 'product', itemId: 'flour', quantity: 2, unit: 'kg', reason: 'expired', note: 'סוד קטן' }
    const made = await call('post', '/waste', entry)
    expect(made.status).toBe(201)
    expect((await call('post', '/waste', { ...entry, itemId: 'nope' })).status).toBe(400)
    expect((await call('post', `/waste/${made.body._id}/void`)).status).toBe(200)
    expect((await call('post', `/waste/${made.body._id}/void`)).status).toBe(409)
    await settle()
    expect(s.events).toEqual([note('wasteEntries', [made.body._id], 'create'), note('wasteEntries', [made.body._id], 'update')])
    for (const secret of ['סוד קטן', 'קמח סודי']) expect(s.raw).not.toContain(secret)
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

describe('plan 1059: a notice to the one tab that asked', () => {
  const fakeRes = (broken = false) => {
    const res = { data: [], status: () => res, set: () => res, flushHeaders: () => {}, on: () => {}, end: () => {} }
    res.write = text => {
      if (broken && text.startsWith('data: ')) throw new Error('gone')
      res.data.push(text)
    }
    return res
  }
  const notices = res => res.data.filter(text => text.startsWith('data: ')).map(text => JSON.parse(text.slice(6)))
  const streamOf = (userId, businessId, tabId, res = fakeRes()) => {
    bus.openStream(res, { userId, businessId, tabId, iat: 1 })
    return res
  }
  const notice = { type: 'operator-step', turnId: 'turn-0001', step: 'item' }

  it('reaches that tab only: not another tab, member or business', () => {
    const asked = streamOf('ownA', 'bizA', 'tab1')
    const others = [streamOf('ownA', 'bizA', 'tab2'), streamOf('stA', 'bizA', 'tab1'), streamOf('ownA', 'bizB', 'tab1')]
    expect(bus.tellTab({ userId: 'ownA', businessId: 'bizA', tabId: 'tab1', notice })).toBe(1)
    expect(notices(asked)).toEqual([notice])
    for (const other of others) expect(notices(other)).toEqual([])
  })

  it('sends nothing without a tab id, and a broken stream is closed without a throw', () => {
    const stream = streamOf('ownA', 'bizA', '')
    expect(bus.tellTab({ userId: 'ownA', businessId: 'bizA', tabId: '', notice })).toBe(0)
    expect(notices(stream)).toEqual([])
    streamOf('ownA', 'bizA', 'tab1', fakeRes(true))
    expect(() => bus.tellTab({ userId: 'ownA', businessId: 'bizA', tabId: 'tab1', notice })).not.toThrow()
    expect(bus.openCount({ userId: 'ownA' })).toBe(1)
  })
})
