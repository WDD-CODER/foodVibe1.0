'use strict'
/** Plan 829: the client price quote: owner routes, the public page and PDF, the figure checks, the stage rule. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const mail = require('../services/mail')
const menuPdf = require('../services/menu-pdf')
const liveBus = require('../services/live-bus')
const { deleteBusinessServerData } = require('../services/business')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'cons1', name: 'cons', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'bHome', acting: 'consultant' }
const OTHER = { userId: 'own2', name: 'owner2', businessId: 'b2', businessRole: 'owner' }
const EVENT = 'ev1'
const url = (rest = '', id = EVENT) => `/api/v1/events/${id}/quotes${rest}`

/** A correct browser body: 50 guests at 118 including 18% VAT. */
const input = (extra = {}) => ({
  eventName: 'חתונה', eventDate: '2027-03-12', guestCount: 50, pricePerGuest: 118,
  vatRatePct: 18, total: 5900, vatAmount: 900, netTotal: 5000,
  sections: [{ title: 'ראשונות', dishes: ['סלט', '<b>x</b>'] }], validityDays: 14, ...extra,
})

async function seedEvent(extra = {}) {
  await db('menuEvents').insertOne(stored(menuEventBody({ eventDate: '2027-03-12' }), {
    _id: EVENT, userId: 'own1', businessId: 'b1', createdBy: 'own1', stage: 'inquiry', stageHistory: [], notes: [],
    guestCount: 50, pricePerGuest: 118, ...extra,
  }))
}

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'שף <אחד>', ownerId: 'own1', createdAt: 1, modules: ['events'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['events'] },
    { _id: 'bHome', name: 'home', ownerId: 'cons1', createdAt: 1 },
  ])
  await db('businessAccess').insertOne({ _id: 'g1', userId: 'cons1', businessId: 'b1', role: 'consultant', grantedBy: 'x', grantedByName: 'x', grantedAt: 1 })
  clearModuleCache()
  await seedEvent()
})
afterEach(() => { vi.restoreAllMocks() })

const create = (body = input(), who = OWNER) => request(app).post(url()).set(as(who)).send(body)

describe('create', () => {
  it('stores version 1 and then 2, and leaves 1 unchanged', async () => {
    const first = await create()
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({ version: 1, status: 'active', businessId: 'b1', eventId: EVENT })
    expect(first.body.token).toHaveLength(32)
    expect(first.body.snapshot.businessName).toBe('שף <אחד>')
    const before = await db('eventQuotes').findOne({ _id: first.body._id })
    const second = await create(input({ note: 'שלום' }))
    expect(second.body.version).toBe(2)
    expect(await db('eventQuotes').findOne({ _id: first.body._id })).toEqual(before)
    const list = await request(app).get(url()).set(as(OWNER))
    expect(list.body.map(q => q.version)).toEqual([2, 1])
    expect(list.body[0].snapshot).toEqual({ total: 5900 })
  })

  it('refuses a wrong total, wrong VAT, a changed guest count and a changed price', async () => {
    expect((await create(input({ total: 5901 }))).status).toBe(400)
    expect((await create(input({ vatAmount: 901 }))).status).toBe(400)
    expect((await create(input({ netTotal: 4999 }))).status).toBe(400)
    expect((await create(input({ guestCount: 51, total: 6018, vatAmount: 918, netTotal: 5100 }))).status).toBe(409)
    expect((await create(input({ pricePerGuest: 120, total: 6000, vatAmount: 915.25, netTotal: 5084.75 }))).status).toBe(409)
    expect((await create(input({ foodCost: 5 }))).status).toBe(400)
    expect(await db('eventQuotes').countDocuments({})).toBe(0)
  })

  it('accepts a price computed from dish prices (the event stores none)', async () => {
    await db('menuEvents').updateOne({ _id: EVENT }, { $unset: { pricePerGuest: '' } })
    expect((await create()).status).toBe(201)
  })
})

describe('plan 947: the document reads as a finished quote', () => {
  const small = (extra = {}) => input({
    eventName: 'ארוחת אירוסין - משפחת מזרחי', guestCount: 14, pricePerGuest: 250, total: 3500, vatAmount: 533.9, netTotal: 2966.1, ...extra,
  })
  const seedSmall = (extra = {}) => db('menuEvents').updateOne({ _id: EVENT }, { $set: { guestCount: 14, pricePerGuest: 250, ...extra } })

  it('names the stored client when the request has none and shows two decimals', async () => {
    await seedSmall({ clientName: 'משפחת מזרחי' })
    const made = (await create(small())).body
    expect(made.snapshot.clientName).toBe('משפחת מזרחי')
    const page = (await request(app).get(`/q/${made.token}`)).text
    expect(page).toContain('הצעת מחיר למשפחת מזרחי · ארוחת אירוסין - משפחת מזרחי')
    for (const amount of ['₪2,966.10', '₪533.90', '₪3,500.00']) expect(page).toContain(amount)
    expect(page).not.toContain('₪2,966.1<')
  })

  it('shows the Ofek figures and a whole sum with two decimals', async () => {
    await db('menuEvents').updateOne({ _id: EVENT }, { $set: { guestCount: 1, pricePerGuest: 4800 } })
    const ofek = (await create(input({ guestCount: 1, pricePerGuest: 4800, total: 4800, vatAmount: 732.2, netTotal: 4067.8 }))).body
    const page = (await request(app).get(`/q/${ofek.token}`)).text
    expect(page).toContain('₪4,067.80')
    expect(page).toContain('₪732.20')
    await db('menuEvents').updateOne({ _id: EVENT }, { $set: { guestCount: 1, pricePerGuest: 7350 } })
    const whole = (await create(input({ guestCount: 1, pricePerGuest: 7350, vatRatePct: 0, total: 7350, vatAmount: 0, netTotal: 7350 }))).body
    expect((await request(app).get(`/q/${whole.token}`)).text).toContain('₪7,350.00')
  })

  it('draws no heading for a course with no name, and keeps its dishes', async () => {
    const made = (await create(input({ sections: [{ title: '', dishes: ['מרק'] }] }))).body
    const page = (await request(app).get(`/q/${made.token}`)).text
    expect(page).not.toContain('<h2></h2>')
    expect(page).toContain('<li>מרק</li>')
  })

  it('fills the footer from the front-desk profile; the owner line wins; none means the date only', async () => {
    const none = (await create()).body
    expect(none.snapshot.contactLine).toBeUndefined()
    expect((await request(app).get(`/q/${none.token}`)).text).toMatch(/<footer>ההצעה בתוקף עד [\d.]+<\/footer>/)
    await db('frontDeskProfiles').insertOne({ _id: 'p1', businessId: 'b1', phone: '03-5551234', address: 'הרצל 5, תל אביב' })
    const made = (await create()).body
    expect(made.snapshot.contactLine).toBe('03-5551234 · הרצל 5, תל אביב')
    expect((await request(app).get(`/q/${made.token}`)).text).toContain('03-5551234 · הרצל 5, תל אביב')
    const typed = (await create(input({ contactLine: 'דנה 050-1112222' }))).body
    expect(typed.snapshot.contactLine).toBe('דנה 050-1112222')
  })

  it('names the PDF after the event and the version, safely', async () => {
    vi.spyOn(menuPdf, 'renderPdf').mockResolvedValue(Buffer.from('%PDF-fake'))
    await create()
    const made = (await create(input({ eventName: 'יום הולדת 40 - משפחת כהן' }))).body
    const header = (await request(app).get(`/q/${made.token}/pdf`)).headers['content-disposition']
    expect(header).toContain('filename="quote-2.pdf"')
    expect(header).toContain(`filename*=UTF-8''${encodeURIComponent('יום הולדת 40 - משפחת כהן - הצעה 2.pdf')}`)
    const { quoteFileName } = require('../services/event-quote')
    const name = quoteFileName('a/b\\c:d"e*f', 3)
    expect(name).not.toMatch(/[\\/:"]/)
    expect(quoteFileName('x'.repeat(200), 1).length).toBeLessThan(100)
  })
})

describe('permissions', () => {
  it('refuses staff, a consultant and another business on every owner route', async () => {
    const made = (await create()).body
    const calls = who => [
      request(app).get(url()).set(as(who)),
      request(app).post(url()).set(as(who)).send(input()),
      request(app).post(url(`/${made._id}/email`)).set(as(who)).send({ to: 'a@b.co' }),
      request(app).post(url(`/${made._id}/sent`)).set(as(who)).send({ via: 'link' }),
      request(app).post(url(`/${made._id}/withdraw`)).set(as(who)),
    ]
    for (const who of [STAFF, CONSULTANT]) {
      for (const res of await Promise.all(calls(who))) expect(res.status).toBe(403)
    }
    for (const res of await Promise.all(calls(OTHER))) expect([403, 404]).toContain(res.status)
    expect((await db('eventQuotes').findOne({ _id: made._id })).status).toBe('active')
    expect(await db('eventQuotes').countDocuments({})).toBe(1)
  })
})

describe('the public page and PDF', () => {
  it('serve the document without a token header and never carry an internal field', async () => {
    vi.spyOn(menuPdf, 'renderPdf').mockResolvedValue(Buffer.from('%PDF-fake'))
    const made = (await create()).body
    const page = await request(app).get(`/q/${made.token}`)
    expect(page.status).toBe(200)
    expect(page.headers['content-type']).toMatch(/text\/html/)
    expect(page.headers['cache-control']).toBe('no-store')
    expect(page.headers['content-security-policy']).toContain("default-src 'none'")
    expect(page.headers['x-robots-tag']).toContain('noindex')
    expect(page.text).toContain('סה״כ לתשלום')
    const pdf = await request(app).get(`/q/${made.token}/pdf`)
    expect(pdf.status).toBe(200)
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/)
    expect(pdf.headers['content-disposition']).toContain('quote-1.pdf')
    const list = await request(app).get(url()).set(as(OWNER))
    const visible = page.text.replace(/<style>[\s\S]*?<\/style>/g, '')
    for (const text of [visible, JSON.stringify(list.body)]) {
      for (const word of ['foodCost', 'profit', 'margin', 'supplier', 'recipeId']) expect(text).not.toContain(word)
    }
  })

  it('escapes HTML-looking text in a dish name and in the business name', async () => {
    const made = (await create()).body
    const page = await request(app).get(`/q/${made.token}`)
    expect(page.text).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(page.text).not.toContain('<b>x</b>')
    expect(page.text).toContain('שף &lt;אחד&gt;')
  })

  it('answers the same 404 for a bad shape, an unknown token and a withdrawn version', async () => {
    const made = (await create()).body
    await request(app).post(url(`/${made._id}/withdraw`)).set(as(OWNER)).expect(200)
    await request(app).post(url(`/${made._id}/withdraw`)).set(as(OWNER)).expect(200)
    const bodies = []
    for (const token of ['short', 'A'.repeat(32), made.token]) {
      const res = await request(app).get(`/q/${token}`)
      expect(res.status).toBe(404)
      bodies.push(res.text)
    }
    expect(new Set(bodies).size).toBe(1)
    expect(bodies[0]).toContain('הקישור אינו פעיל')
    expect((await request(app).get(`/q/${made.token}/pdf`)).status).toBe(404)
  })

  it('shows the expiry banner and the newer-version banner', async () => {
    const old = (await create()).body
    await db('eventQuotes').updateOne({ _id: old._id }, { $set: { 'snapshot.validUntil': '2020-01-01' } })
    await create()
    const page = (await request(app).get(`/q/${old.token}`)).text
    expect(page).toContain('ההצעה פגה תוקף')
    expect(page).toContain('קיימת גרסה חדשה יותר של ההצעה')
  })

  it('answers 503 with a Hebrew page when the PDF service is busy', async () => {
    vi.spyOn(menuPdf, 'renderPdf').mockRejectedValue(Object.assign(new Error('PDF_BUSY'), { code: 'PDF_BUSY' }))
    const made = (await create()).body
    const res = await request(app).get(`/q/${made.token}/pdf`)
    expect(res.status).toBe(503)
    expect(res.text).toContain('לא ניתן להפיק PDF')
  })
})

describe('sending', () => {
  it('email calls sendMail with the link, marks it sent and moves inquiry to quote_sent', async () => {
    const spy = vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    const made = (await create()).body
    const res = await request(app).post(url(`/${made._id}/email`)).set(as(OWNER)).send({ to: 'client@example.com' })
    expect(res.status).toBe(200)
    expect(spy).toHaveBeenCalledTimes(1)
    const sent = spy.mock.calls[0][0]
    expect(sent.to).toBe('client@example.com')
    expect(sent.text).toContain(`/q/${made.token}`)
    expect(sent.text).not.toContain('5,900')
    const stored = await db('eventQuotes').findOne({ _id: made._id })
    expect(stored).toMatchObject({ sentVia: 'email', sentTo: 'client@example.com' })
    expect(stored.sentAt).toBeTypeOf('number')
    const event = await db('menuEvents').findOne({ _id: EVENT })
    expect(event.stage).toBe('quote_sent')
    expect(event.stageHistory).toHaveLength(1)
  })

  it('leaves a later stage alone', async () => {
    vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: true })
    await db('menuEvents').updateOne({ _id: EVENT }, { $set: { stage: 'deposit_paid' } })
    const made = (await create()).body
    await request(app).post(url(`/${made._id}/sent`)).set(as(OWNER)).send({ via: 'whatsapp' }).expect(200)
    expect((await db('menuEvents').findOne({ _id: EVENT })).stage).toBe('deposit_paid')
    expect((await db('eventQuotes').findOne({ _id: made._id })).sentVia).toBe('whatsapp')
  })

  it('tells the open windows about the event only when the send moved it (plan 1048)', async () => {
    const publish = vi.spyOn(liveBus, 'publish')
    const made = (await create()).body
    const send = () => request(app).post(url(`/${made._id}/sent`)).set({ ...as(OWNER), 'X-Tab-Id': 'tab-1' }).send({ via: 'link' }).expect(200)
    await send()
    expect(publish.mock.calls).toEqual([[OWNER.businessId, { entity: 'menuEvents', ids: [EVENT], kind: 'update' }, 'tab-1']])
    publish.mockClear()
    await send()
    expect(publish).not.toHaveBeenCalled()
  })

  it('refuses a bad address and a bad "via"', async () => {
    const made = (await create()).body
    expect((await request(app).post(url(`/${made._id}/email`)).set(as(OWNER)).send({ to: 'nope' })).status).toBe(400)
    expect((await request(app).post(url(`/${made._id}/sent`)).set(as(OWNER)).send({ via: 'sms' })).status).toBe(400)
  })

  it('answers 502 MAIL_NOT_CONFIGURED and sets no sentAt', async () => {
    vi.spyOn(mail, 'sendMail').mockResolvedValue({ ok: false, error: 'MAIL_NOT_CONFIGURED' })
    const made = (await create()).body
    const res = await request(app).post(url(`/${made._id}/email`)).set(as(OWNER)).send({ to: 'client@example.com' })
    expect(res.status).toBe(502)
    expect(res.body.error).toBe('MAIL_NOT_CONFIGURED')
    expect((await db('eventQuotes').findOne({ _id: made._id })).sentAt).toBeUndefined()
    expect((await db('menuEvents').findOne({ _id: EVENT })).stage).toBe('inquiry')
  })
})

describe('request log', () => {
  it('never logs the token of a quote link', () => {
    const { redactUrl } = require('../utils/redact-url')
    expect(redactUrl('/q/abc')).toBe('/q/abc') // the shared redactor is untouched; app.js masks /q/ in its serializer
    const src = require('node:fs').readFileSync(require.resolve('../app'), 'utf8')
    expect(src).toContain("replace(/^(\\/q\\/)[^/?#]+/, '$1:token')")
  })
})

describe('business delete', () => {
  it('removes the quotes of the business', async () => {
    await create()
    expect(await db('eventQuotes').countDocuments({ businessId: 'b1' })).toBe(1)
    await deleteBusinessServerData(testDb(), { _id: 'b1' }, undefined)
    expect(await db('eventQuotes').countDocuments({ businessId: 'b1' })).toBe(0)
  })
})
