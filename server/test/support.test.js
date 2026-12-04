'use strict'
/** Plan 840 - the support channel: create a report (person, business, own recent logs), email, WhatsApp config, the admin inbox. sendMail is stubbed. */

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

// The report limiter counts per signed-in user, so each request uses its own user id unless a test counts on purpose.
let seq = 0
const cookOf = (over = {}) => ({ userId: `cook-${++seq}`, name: 'cook1', businessId: 'b1', businessRole: 'staff', ...over })
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const ADMIN = { userId: 'boss', name: 'The Boss', role: 'admin', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const REPORTS = '/api/v1/support/reports'
const reportsCol = () => testDb().collection('supportReports')
const body = (over = {}) => ({ kind: 'problem', message: 'the button does nothing', page: '/dashboard', ...over })
const send = (user, payload = body()) => request(app).post(REPORTS).set(as(user)).send(payload)
const minutesAgo = n => new Date(Date.now() - n * 60 * 1000)

const envBefore = { email: process.env.SUPPORT_EMAIL, wa: process.env.SUPPORT_WHATSAPP }
function restoreEnv(name, value) {
  if (value === undefined) delete process.env[name]
  else process.env[name] = value
}

beforeEach(async () => {
  delete process.env.SUPPORT_EMAIL
  delete process.env.SUPPORT_WHATSAPP
  sendSpy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'business 1', ownerId: 'own1', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 },
    { _id: 'bBoss', name: 'platform', ownerId: 'boss', createdAt: 2, internal: true, lastSyncedMasterVersion: 0 },
  ])
  await db.collection('users').insertMany([
    { _id: 'own1', name: 'owner1', email: 'o1@x.com', businessId: 'b1', businessRole: 'owner', isPlatformAdmin: false, createdAt: 10 },
    { _id: 'st1', name: 'staff1', email: 'st1@x.com', businessId: 'b1', businessRole: 'staff', isPlatformAdmin: false, createdAt: 11 },
    { _id: 'boss', name: 'The Boss', email: 'boss@x.com', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true, createdAt: 12 },
  ])
})

afterEach(() => {
  vi.restoreAllMocks()
  restoreEnv('SUPPORT_EMAIL', envBefore.email)
  restoreEnv('SUPPORT_WHATSAPP', envBefore.wa)
})

describe('POST /support/reports', () => {
  it('stores the report with the person, the business name and only this user\'s recent warnings and errors', async () => {
    const cook = cookOf()
    await testDb().collection('app_logs').insertMany([
      { userId: cook.userId, level: 'error', event: 'old.error', message: 'too old', createdAt: minutesAgo(45) },
      { userId: cook.userId, level: 'info', event: 'info.line', message: 'just info', createdAt: minutesAgo(1) },
      { userId: 'someone-else', level: 'error', event: 'other.error', message: 'not mine', createdAt: minutesAgo(1) },
      { userId: cook.userId, level: 'error', event: 'recent.error', message: 'x'.repeat(400), createdAt: minutesAgo(2) },
      { userId: cook.userId, level: 'warn', event: 'recent.warn', message: 'a warning', createdAt: minutesAgo(1) },
    ])
    const res = await send(cook)
    expect(res.status).toBe(201)
    expect(typeof res.body.id).toBe('string')
    const row = await reportsCol().findOne({ _id: res.body.id })
    expect(row).toMatchObject({
      kind: 'problem', message: 'the button does nothing', page: '/dashboard', userId: cook.userId, userName: 'cook1',
      role: 'staff', businessId: 'b1', businessName: 'business 1', status: 'new', emailed: null,
    })
    expect(typeof row.createdAt).toBe('number')
    expect(row.logs.map(l => l.event)).toEqual(['recent.warn', 'recent.error'])
    expect(row.logs[1].message).toHaveLength(300)
    expect(typeof row.logs[0].createdAt).toBe('number')
    expect(sendSpy).not.toHaveBeenCalled()
  })

  it('stores the page without its query or hash', async () => {
    const res = await send(cookOf(), body({ page: '/reset?token=abc#top' }))
    expect(res.status).toBe(201)
    expect((await reportsCol().findOne({ _id: res.body.id })).page).toBe('/reset')
  })

  it('answers 400 for a too-short, a too-long message and an unknown field', async () => {
    expect((await send(cookOf(), body({ message: 'abcd' }))).status).toBe(400)
    expect((await send(cookOf(), body({ message: 'a'.repeat(2001) }))).status).toBe(400)
    const extra = await send(cookOf(), body({ userId: 'someone' }))
    expect(extra.status).toBe(400)
    expect(extra.body.error).toBe('Invalid report')
    expect(await reportsCol().countDocuments()).toBe(0)
  })

  it('answers 401 without a token', async () => {
    expect((await request(app).post(REPORTS).send(body())).status).toBe(401)
  })

  it('answers 429 on the 6th report in an hour by one user', async () => {
    const cook = cookOf()
    for (let i = 0; i < 5; i++) expect((await send(cook)).status).toBe(201)
    const sixth = await send(cook)
    expect(sixth.status).toBe(429)
    expect(sixth.body).toEqual({ error: 'Too many reports' })
  })

  it('emails the report to SUPPORT_EMAIL and stores emailed: true', async () => {
    process.env.SUPPORT_EMAIL = 'support@x.com'
    const res = await send(cookOf())
    expect(res.status).toBe(201)
    expect(sendSpy).toHaveBeenCalledTimes(1)
    const sent = sendSpy.mock.calls[0][0]
    expect(sent.to).toBe('support@x.com')
    expect(sent.subject).toBe('FoodVibe: problem from business 1')
    expect(sent.text).toContain('the button does nothing')
    expect((await reportsCol().findOne({ _id: res.body.id })).emailed).toBe(true)
  })

  it('still answers 201 with emailed: false when the email fails', async () => {
    process.env.SUPPORT_EMAIL = 'support@x.com'
    sendSpy.mockResolvedValue({ ok: false, error: 'MAIL_HTTP_500' })
    const res = await send(cookOf())
    expect(res.status).toBe(201)
    expect((await reportsCol().findOne({ _id: res.body.id })).emailed).toBe(false)
  })

  it('escapes the message in the email html', async () => {
    process.env.SUPPORT_EMAIL = 'support@x.com'
    await send(cookOf(), body({ message: '<b>bold</b> & "q"' }))
    expect(sendSpy.mock.calls[0][0].html).toContain('&lt;b&gt;bold&lt;/b&gt; &amp; &quot;q&quot;')
  })
})

describe('GET /support/config', () => {
  const config = () => request(app).get('/api/v1/support/config').set(as(cookOf()))

  it('builds the WhatsApp link from a digits-only number', async () => {
    process.env.SUPPORT_WHATSAPP = '+972 50-123-4567'
    expect((await config()).body).toEqual({ whatsappUrl: 'https://wa.me/972501234567' })
  })

  it('answers null when the number is unset or not digits', async () => {
    expect((await config()).body).toEqual({ whatsappUrl: null })
    process.env.SUPPORT_WHATSAPP = 'abc'
    expect((await config()).body).toEqual({ whatsappUrl: null })
  })

  it('answers 401 without a token', async () => {
    expect((await request(app).get('/api/v1/support/config')).status).toBe(401)
  })
})

describe('the admin inbox', () => {
  async function seedReports() {
    await reportsCol().insertMany([
      { _id: 'r1', kind: 'problem', message: 'first', page: '/', userId: 'st1', status: 'new', createdAt: 1 },
      { _id: 'r2', kind: 'idea', message: 'second', page: '/', userId: 'st1', status: 'done', createdAt: 2 },
    ])
  }

  it('refuses staff and owners with 403 on list, patch and delete', async () => {
    await seedReports()
    for (const user of [STAFF, OWNER]) {
      expect((await request(app).get(REPORTS).set(as(user))).status).toBe(403)
      expect((await request(app).patch(`${REPORTS}/r1`).set(as(user)).send({ status: 'seen' })).status).toBe(403)
      expect((await request(app).delete(`${REPORTS}/r1`).set(as(user))).status).toBe(403)
    }
    expect(await reportsCol().countDocuments()).toBe(2)
  })

  it('lists newest first and filters by status', async () => {
    await seedReports()
    const all = await request(app).get(REPORTS).set(as(ADMIN))
    expect(all.status).toBe(200)
    expect(all.body.rows.map(r => r._id)).toEqual(['r2', 'r1'])
    const done = await request(app).get(`${REPORTS}?status=done`).set(as(ADMIN))
    expect(done.body.rows.map(r => r._id)).toEqual(['r2'])
    expect((await request(app).get(`${REPORTS}?status=x`).set(as(ADMIN))).body).toEqual({ error: 'BAD_STATUS' })
  })

  it('marks a report seen, refuses a bad status and an unknown id', async () => {
    await seedReports()
    const ok = await request(app).patch(`${REPORTS}/r1`).set(as(ADMIN)).send({ status: 'seen' })
    expect(ok.body).toEqual({ ok: true })
    expect((await reportsCol().findOne({ _id: 'r1' })).status).toBe('seen')
    expect((await request(app).patch(`${REPORTS}/r1`).set(as(ADMIN)).send({ status: 'x' })).status).toBe(400)
    expect((await request(app).patch(`${REPORTS}/nope`).set(as(ADMIN)).send({ status: 'seen' })).status).toBe(404)
  })

  it('deletes a report and answers 404 for an unknown id', async () => {
    await seedReports()
    expect((await request(app).delete(`${REPORTS}/r1`).set(as(ADMIN))).body).toEqual({ ok: true })
    expect(await reportsCol().findOne({ _id: 'r1' })).toBeNull()
    expect((await request(app).delete(`${REPORTS}/r1`).set(as(ADMIN))).status).toBe(404)
  })
})
