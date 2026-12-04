'use strict'
/** Plan 840 - support reports: create, scoping of log lines, limits, email, WhatsApp config and the admin list. sendMail is stubbed. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const mail = require('../services/mail')

let app
let sendSpy

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

let seq = 0
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
// The create limiter counts per user, so most cases use a fresh user id (same business).
const owner = (userId = `own-${++seq}`) => ({ userId, name: 'owner1', businessId: 'b1', businessRole: 'owner' })
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const ADMIN = { userId: 'adm1', name: 'admin1', businessId: 'b1', businessRole: 'owner', role: 'admin' }
const CONSULTANT = { userId: 'con1', name: 'consultant1', businessId: 'b1', businessRole: 'consultant' }
const URL = '/api/v1/support'
const reports = () => testDb().collection('supportReports')
const create = (body, user = owner()) => request(app).post(`${URL}/reports`).set(as(user)).send(body)
const GOOD = { kind: 'problem', message: 'the button does not work', page: '/dashboard' }

beforeEach(async () => {
  sendSpy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
  delete process.env.SUPPORT_EMAIL
  delete process.env.SUPPORT_WHATSAPP
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([{ _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false }])
})

afterEach(() => {
  vi.restoreAllMocks()
  delete process.env.SUPPORT_EMAIL
  delete process.env.SUPPORT_WHATSAPP
})

describe('POST /reports', () => {
  it('stores the report with the person, the business and only this user\'s recent warnings and errors', async () => {
    const user = owner('own-logs')
    const now = Date.now()
    const log = (over = {}) => ({ userId: 'own-logs', level: 'error', event: 'x.failed', message: 'boom', createdAt: new Date(now - 60_000), ...over })
    await testDb().collection('app_logs').insertMany([
      log({ createdAt: new Date(now - 31 * 60_000) }),
      log({ level: 'info' }),
      log({ userId: 'someone-else' }),
      log({ message: 'recent error' }),
      log({ level: 'warn', message: 'x'.repeat(500), createdAt: new Date(now - 120_000) }),
    ])
    const res = await create(GOOD, user)
    expect(res.status).toBe(201)
    const row = await reports().findOne({ _id: res.body.id })
    expect(row).toMatchObject({ kind: 'problem', message: GOOD.message, page: '/dashboard', userId: 'own-logs', userName: 'owner1', role: 'owner', businessId: 'b1', businessName: 'business 1', status: 'new', emailed: null })
    expect(typeof row.createdAt).toBe('number')
    expect(row.logs).toHaveLength(2)
    expect(row.logs[0].message).toBe('recent error')
    expect(row.logs[1].message).toHaveLength(300)
    expect(typeof row.logs[0].createdAt).toBe('number')
  })

  it('stores the page without its query or hash', async () => {
    const res = await create({ ...GOOD, page: '/book/x/r/abc?token=abc#top' })
    expect((await reports().findOne({ _id: res.body.id })).page).toBe('/book/x/r/abc')
  })

  it('refuses short, long and unknown-field bodies with 400', async () => {
    expect((await create({ ...GOOD, message: 'four' })).status).toBe(400)
    expect((await create({ ...GOOD, message: 'a'.repeat(2001) })).status).toBe(400)
    expect((await create({ ...GOOD, extra: 1 })).status).toBe(400)
    expect(await reports().countDocuments()).toBe(0)
  })

  it('answers 401 without a token', async () => {
    expect((await request(app).post(`${URL}/reports`).send(GOOD)).status).toBe(401)
  })

  it('answers 429 on the 6th report of one user in an hour', async () => {
    const user = owner('own-spam')
    for (let i = 0; i < 5; i++) expect((await create(GOOD, user)).status).toBe(201)
    const res = await create(GOOD, user)
    expect(res.status).toBe(429)
    expect(res.body.error).toBeTruthy()
  })

  it('emails SUPPORT_EMAIL with the message and keeps emailed true', async () => {
    process.env.SUPPORT_EMAIL = 'help@x.com'
    const res = await create({ ...GOOD, message: 'a <b> & "c" problem' })
    expect(res.status).toBe(201)
    expect(sendSpy).toHaveBeenCalledTimes(1)
    const sent = sendSpy.mock.calls[0][0]
    expect(sent.to).toBe('help@x.com')
    expect(sent.text).toContain('a <b> & "c" problem')
    expect(sent.html).toContain('a &lt;b&gt; &amp; &quot;c&quot; problem')
    expect((await reports().findOne({ _id: res.body.id })).emailed).toBe(true)
  })

  it('still answers 201 with emailed false when the email fails', async () => {
    process.env.SUPPORT_EMAIL = 'help@x.com'
    sendSpy.mockResolvedValue({ ok: false })
    const res = await create(GOOD)
    expect(res.status).toBe(201)
    expect((await reports().findOne({ _id: res.body.id })).emailed).toBe(false)
  })

  it('sends nothing and stores emailed null when SUPPORT_EMAIL is unset', async () => {
    const res = await create(GOOD)
    expect(res.status).toBe(201)
    expect(sendSpy).not.toHaveBeenCalled()
    expect((await reports().findOne({ _id: res.body.id })).emailed).toBeNull()
  })
})

describe('GET /config', () => {
  it('builds the WhatsApp link from digits only, else null', async () => {
    process.env.SUPPORT_WHATSAPP = '+972 50-123-4567'
    expect((await request(app).get(`${URL}/config`).set(as(owner()))).body).toEqual({ whatsappUrl: 'https://wa.me/972501234567' })
    process.env.SUPPORT_WHATSAPP = 'abc'
    expect((await request(app).get(`${URL}/config`).set(as(owner()))).body).toEqual({ whatsappUrl: null })
    delete process.env.SUPPORT_WHATSAPP
    expect((await request(app).get(`${URL}/config`).set(as(owner()))).body).toEqual({ whatsappUrl: null })
  })

  it('answers 401 without a token', async () => {
    expect((await request(app).get(`${URL}/config`)).status).toBe(401)
  })
})

describe('admin list, status and delete', () => {
  it('answers 403 to staff, owner and consultant', async () => {
    await reports().insertOne({ _id: 'r1', status: 'new', createdAt: 1 })
    for (const user of [STAFF, owner('own-x'), CONSULTANT]) {
      expect((await request(app).get(`${URL}/reports`).set(as(user))).status).toBe(403)
      expect((await request(app).patch(`${URL}/reports/r1`).set(as(user)).send({ status: 'seen' })).status).toBe(403)
      expect((await request(app).delete(`${URL}/reports/r1`).set(as(user))).status).toBe(403)
    }
    expect(await reports().countDocuments()).toBe(1)
  })

  it('lets the admin list newest first, filter, mark seen and delete', async () => {
    await reports().insertMany([
      { _id: 'r1', status: 'new', createdAt: 1 },
      { _id: 'r2', status: 'done', createdAt: 2 },
    ])
    const all = await request(app).get(`${URL}/reports`).set(as(ADMIN))
    expect(all.status).toBe(200)
    expect(all.body.rows.map(r => r._id)).toEqual(['r2', 'r1'])
    expect((await request(app).get(`${URL}/reports?status=new`).set(as(ADMIN))).body.rows.map(r => r._id)).toEqual(['r1'])
    expect((await request(app).get(`${URL}/reports?status=x`).set(as(ADMIN))).body).toEqual({ error: 'BAD_STATUS' })
    expect((await request(app).patch(`${URL}/reports/r1`).set(as(ADMIN)).send({ status: 'seen' })).body).toEqual({ ok: true })
    expect((await reports().findOne({ _id: 'r1' })).status).toBe('seen')
    expect((await request(app).patch(`${URL}/reports/r1`).set(as(ADMIN)).send({ status: 'x' })).status).toBe(400)
    expect((await request(app).patch(`${URL}/reports/nope`).set(as(ADMIN)).send({ status: 'seen' })).status).toBe(404)
    expect((await request(app).delete(`${URL}/reports/nope`).set(as(ADMIN))).status).toBe(404)
    expect((await request(app).delete(`${URL}/reports/r1`).set(as(ADMIN))).body).toEqual({ ok: true })
    expect(await reports().countDocuments({ _id: 'r1' })).toBe(0)
  })
})
