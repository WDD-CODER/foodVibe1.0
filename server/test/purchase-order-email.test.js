'use strict'
/** Plan 855: supplier email + cutoff fields, the order email send (stubbed mail), and the reply-to of sendMail. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { MODULE_KEYS } = require('../generated/schemas/modules')
const mail = require('../services/mail')

let app

beforeAll(async () => {
  process.env.ORDER_EMAIL_LIMIT_MAX = '1000'
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  delete process.env.ORDER_EMAIL_LIMIT_MAX
  await teardownTestApp()
})

const A = 'biz_mail_A'
const B = 'biz_mail_B'
const db = c => testDb().collection(c)
const OWNER = { userId: 'ownerA', name: 'owner', businessId: A, businessRole: 'owner' }
const STAFF = { userId: 'cookA', name: 'cook', businessId: A, businessRole: 'staff' }
const OTHER = { userId: 'ownerB', name: 'other', businessId: B, businessRole: 'owner' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const send = (id, body = {}, who = OWNER) => request(app).post(`/api/v1/purchase-orders/${id}/send-email`).set(as(who)).send(body)

const supplierBody = (over = {}) => ({ nameHebrew: 'ירקות כהן', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 1, ...over })

let seq = 0
async function seedOrder(over = {}, who = 'ownerA') {
  seq += 1
  const _id = `po${seq}`
  await db('purchaseOrders').insertOne({
    _id, schemaVersion: 2, createdAt: 1, updatedAt: 1, businessId: A, userId: who, createdBy: who,
    supplierId: 'sup1', supplierName: 'ירקות כהן', eventIds: ['evt1'], source: 'event', status: 'draft', sendCount: 0,
    lines: [
      { productId: 'p1', name: 'עגבניה <b>', unit: 'kg', buyQty: 4, purchase: { unit: 'box', count: 1 }, expectedPrice: 77 },
      { productId: 'p2', name: 'מלפפון', unit: 'kg', buyQty: 2, expectedPrice: 33 },
    ],
    expectedTotal: 110, ...over,
  })
  return _id
}

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([A, B].map((_id, i) => ({
    _id, name: i ? 'other biz' : 'מסעדת <שף>', ownerId: i ? 'ownerB' : 'ownerA', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, modules: [...MODULE_KEYS],
  })))
  await db('suppliers').insertMany([
    { _id: 'sup1', schemaVersion: 2, createdAt: 1, updatedAt: 1, businessId: A, userId: 'ownerA', createdBy: 'ownerA', nameHebrew: 'ירקות כהן', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 1, email: 'orders@example.com' },
    { _id: 'sup2', schemaVersion: 2, createdAt: 1, updatedAt: 1, businessId: A, userId: 'ownerA', createdBy: 'ownerA', nameHebrew: 'בלי מייל', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 1 },
  ])
  await db('menuEvents').insertOne({ _id: 'evt1', businessId: A, userId: 'ownerA', name: 'חתונה', eventDate: '2026-12-20', updatedAt: 1 })
  await db('users').insertMany([
    { _id: 'ownerA', name: 'owner', email: 'chef@example.com', businessId: A, businessRole: 'owner' },
    { _id: 'cookA', name: 'cook', email: 'cook-x@staff.foodvibe.invalid', businessId: A, businessRole: 'staff' },
  ])
  clearModuleCache()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('supplier fields', () => {
  it('a supplier saves with an email and a cutoff time', async () => {
    const res = await request(app).post('/api/v1/data/suppliers').set(as(OWNER)).send(supplierBody({ email: 'orders@example.com', orderCutoffTime: '14:00' }))
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ email: 'orders@example.com', orderCutoffTime: '14:00' })
  })

  it('a supplier with a bad email or a cutoff of 25:99 is 400', async () => {
    for (const bad of [{ email: 'not-an-email' }, { email: 'a b@x.com' }, { orderCutoffTime: '25:99' }, { orderCutoffTime: '9:00' }]) {
      const res = await request(app).post('/api/v1/data/suppliers').set(as(OWNER)).send(supplierBody(bad))
      expect(res.status).toBe(400)
    }
  })

  it('a supplier without either field still saves', async () => {
    const res = await request(app).post('/api/v1/data/suppliers').set(as(OWNER)).send(supplierBody())
    expect(res.status).toBe(201)
    expect(res.body.email).toBeUndefined()
  })
})

describe('send-email', () => {
  it("the email send mails the order to the supplier's saved address and marks it sent", async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder()
    const res = await send(id)
    expect(res.status).toBe(200)
    expect(res.body.sentTo).toBe('orders@example.com')
    expect(res.body.order).toMatchObject({ _id: id, status: 'sent', sentVia: 'email', sendCount: 1 })
    expect(spy).toHaveBeenCalledTimes(1)
    const arg = spy.mock.calls[0][0]
    expect(arg.to).toBe('orders@example.com')
    expect(arg.subject).toBe('הזמנה מ-מסעדת <שף> — חתונה 20.12.2026')
    expect(arg.text).toContain('מלפפון – 2 ק״ג')
    expect(arg.text).toContain('(1 box)')
    const stored = await db('purchaseOrders').findOne({ _id: id })
    expect(stored).toMatchObject({ status: 'sent', sentVia: 'email', sendCount: 1 })
    expect(stored.sentAt).toBeGreaterThan(1)
    expect(stored.sentLines).toHaveLength(2)
    expect(JSON.stringify(stored.sentLines)).not.toContain('expectedPrice')
  })

  it('writes each quantity rounded with its Hebrew unit name, the same in the text and the HTML', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const lines = [
      { productId: 'p1', name: 'בצל', unit: 'kg', buyQty: 0.3666666666666667 },
      { productId: 'p2', name: 'קמח', unit: 'gram', buyQty: 1500 },
      { productId: 'p3', name: 'תבנית', unit: 'tray', buyQty: 2.2 },
    ]
    expect((await send(await seedOrder({ lines, expectedTotal: 0 }))).status).toBe(200)
    const { text, html } = spy.mock.calls[0][0]
    for (const line of ['בצל – 0.37 ק״ג', 'קמח – 1.5 ק״ג', 'תבנית – 3 tray']) {
      expect(text).toContain(line)
      expect(html).toContain(line)
    }
  })

  it("the mail has no prices and no other supplier's lines", async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    await seedOrder({ supplierId: 'sup2', supplierName: 'בלי מייל', lines: [{ productId: 'p9', name: 'של ספק אחר', unit: 'kg', buyQty: 1 }] })
    const id = await seedOrder()
    await send(id)
    const { text, html } = spy.mock.calls[0][0]
    for (const body of [text, html]) {
      expect(body).not.toMatch(/77|33|110/)
      expect(body).not.toContain('של ספק אחר')
    }
  })

  it('an update send puts the change lines in the mail', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder()
    const res = await send(id, { update: true, changes: ['עגבניה: 3 ← 4 kg'] })
    expect(res.status).toBe(200)
    const arg = spy.mock.calls[0][0]
    expect(arg.subject.startsWith('עדכון להזמנה')).toBe(true)
    expect(arg.text).toContain('עגבניה: 3 ← 4 kg')
    expect(arg.html).toContain('עגבניה: 3 ← 4 kg')
  })

  it('a supplier without an email is 422 and nothing is sent', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder({ supplierId: 'sup2' })
    const res = await send(id)
    expect(res.status).toBe(422)
    expect(res.body.error).toBe('SUPPLIER_NO_EMAIL')
    expect(spy).not.toHaveBeenCalled()
  })

  it('an order of another business is 404', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder()
    const res = await send(id, {}, OTHER)
    expect(res.status).toBe(404)
    expect(spy).not.toHaveBeenCalled()
  })

  it('when the mail service fails the order stays unsent and the answer is 502', async () => {
    vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: false, error: 'MAIL_HTTP_500' })
    const id = await seedOrder()
    const res = await send(id)
    expect(res.status).toBe(502)
    expect(res.body.error).toBe('MAIL_FAILED')
    expect(await db('purchaseOrders').findOne({ _id: id })).toMatchObject({ status: 'draft', sendCount: 0 })
  })

  it('in development without a mail key nothing is sent and the order stays unsent', async () => {
    const saved = { key: process.env.MAIL_API_KEY, env: process.env.NODE_ENV }
    delete process.env.MAIL_API_KEY
    process.env.NODE_ENV = 'development'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    try {
      const id = await seedOrder()
      const res = await send(id)
      expect(res.status).toBe(200)
      expect(res.body).toEqual({ sent: false, reason: 'MAIL_NOT_CONFIGURED' })
      expect(fetchMock).not.toHaveBeenCalled()
      expect(await db('purchaseOrders').findOne({ _id: id })).toMatchObject({ status: 'draft', sendCount: 0 })
    } finally {
      if (saved.key === undefined) delete process.env.MAIL_API_KEY; else process.env.MAIL_API_KEY = saved.key
      process.env.NODE_ENV = saved.env
    }
  })

  it("the sender's real email is the reply-to and a staff placeholder is not", async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    await send(await seedOrder())
    expect(spy.mock.calls[0][0].replyTo).toBe('chef@example.com')
    await send(await seedOrder({}, 'cookA'), {}, STAFF)
    expect(spy.mock.calls[1][0].replyTo).toBeUndefined()
  })

  it('a staff member can send but the order keeps no price', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder({ lines: [{ productId: 'p1', name: 'עגבניה', unit: 'kg', buyQty: 4 }] }, 'cookA')
    await db('purchaseOrders').updateOne({ _id: id }, { $unset: { expectedTotal: '' } })
    const res = await send(id, {}, STAFF)
    expect(res.status).toBe(200)
    expect(spy).toHaveBeenCalledTimes(1)
    const stored = await db('purchaseOrders').findOne({ _id: id })
    expect(stored.status).toBe('sent')
    expect(JSON.stringify(stored)).not.toContain('expectedPrice')
    expect(stored.expectedTotal).toBeUndefined()
  })

  it('sending twice within a minute is refused', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const id = await seedOrder()
    expect((await send(id)).status).toBe(200)
    const again = await send(id)
    expect(again.status).toBe(429)
    expect(again.body.error).toBe('TOO_SOON')
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('the mail text escapes html in a product name', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    await send(await seedOrder())
    const { html } = spy.mock.calls[0][0]
    expect(html).toContain('עגבניה &lt;b&gt;')
    expect(html).not.toContain('<b>')
    expect(html).toContain('מסעדת &lt;שף&gt;')
  })

  it('a bad body is 400', async () => {
    const res = await send(await seedOrder(), { changes: Array(21).fill('x'), extra: 1 })
    expect(res.status).toBe(400)
  })
})

describe('sendMail reply-to', () => {
  const MAIL = { to: 'x@example.com', subject: 'S', html: '<p>h</p>', text: 'h', replyTo: 'chef@example.com' }
  const ENV = ['MAIL_PROVIDER', 'MAIL_API_KEY', 'MAIL_FROM']
  let saved
  beforeEach(() => { saved = Object.fromEntries(ENV.map(k => [k, process.env[k]])) })
  afterEach(() => { for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } })

  it('reply-to is sent in the Brevo body', async () => {
    process.env.MAIL_PROVIDER = 'brevo'
    process.env.MAIL_API_KEY = 'k'
    process.env.MAIL_FROM = 'FoodVibe <no-reply@x.com>'
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 })
    vi.stubGlobal('fetch', fetchMock)
    expect(await mail.sendMail(MAIL)).toEqual({ ok: true })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).replyTo).toEqual({ email: 'chef@example.com' })
    await mail.sendMail({ ...MAIL, replyTo: undefined })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty('replyTo')
  })

  it('reply-to is sent in the Resend body', async () => {
    process.env.MAIL_PROVIDER = 'resend'
    process.env.MAIL_API_KEY = 'k'
    process.env.MAIL_FROM = 'FoodVibe <no-reply@x.com>'
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal('fetch', fetchMock)
    expect(await mail.sendMail(MAIL)).toEqual({ ok: true })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).reply_to).toBe('chef@example.com')
    await mail.sendMail({ ...MAIL, replyTo: undefined })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty('reply_to')
  })
})
