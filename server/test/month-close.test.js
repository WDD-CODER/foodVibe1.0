'use strict'
/** Plan 868: close, reopen and the invoice sum of a month plan. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { monthPurchases } = require('../services/month-purchases')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const OWNER_2 = { userId: 'own2', name: 'owner2', businessId: 'b2', businessRole: 'owner' }
const URL = '/api/v1/month-plans'
const open = (month, who = OWNER) => request(app).post(URL).set(as(who)).send({ month })
const close = (month, body = {}, who = OWNER) => request(app).post(`${URL}/${month}/close`).set(as(who)).send(body)
const reopen = (month, body, who = OWNER) => request(app).post(`${URL}/${month}/reopen`).set(as(who)).send(body)
const put = (month, body, who = OWNER) => request(app).put(`${URL}/${month}`).set(as(who)).send(body)
const invoicePurchases = (month, who = OWNER) => request(app).get(`${URL}/${month}/invoice-purchases`).set(as(who))

const DISH = { menuDishId: 'd1', name: 'Soup', priceWithVat: 59, costPerPortion: 11.5, costSource: 'recipe', partial: false }
const dishMonth = (businessId, month, extra = {}) => ({
  _id: `dm-${businessId}-${month}`, schemaVersion: 1, businessId, createdBy: 'own1', createdAt: 1, updatedAt: 1, month, rows: [], ...extra,
})

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['monthly_plan', 'dish_analysis'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['monthly_plan'] },
  ])
  clearModuleCache()
})

describe('close', () => {
  it('sets closed, closedAt, closedBy and one history row; a second close and a PUT answer 409', async () => {
    await open('2026-10')
    const res = await close('2026-10')
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'closed', closedBy: 'own1' })
    expect(typeof res.body.closedAt).toBe('number')
    expect(res.body.history).toHaveLength(1)
    expect(res.body.history[0]).toMatchObject({ action: 'closed', by: 'own1', byName: 'owner' })
    const stored = await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })
    expect(stored).toMatchObject({ status: 'closed', closedBy: 'own1' })
    const again = await close('2026-10')
    expect(again.status).toBe(409)
    expect(again.body.error).toBe('MONTH_CLOSED')
    expect((await put('2026-10', { revenue: { actual: 5 } })).status).toBe(409)
    expect((await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })).revenue.actual).toBeNull()
  })

  it('freezes the stored dish sales month in the same request, and a later generic PUT answers 409', async () => {
    await open('2026-10')
    await db('dishSalesMonths').insertOne(dishMonth('b1', '2026-10'))
    const res = await close('2026-10', { dishes: [DISH] })
    expect(res.status).toBe(200)
    const dm = await db('dishSalesMonths').findOne({ _id: 'dm-b1-2026-10' })
    expect(dm).toMatchObject({ closedBy: 'own1', frozen: { vatRatePct: 18, dealerType: 'murshe', dishes: [DISH] } })
    expect(dm.closedAt).toBe(res.body.closedAt)
    const generic = await request(app).put('/api/v1/data/dishSalesMonths/dm-b1-2026-10').set(as(OWNER)).send({ note: 'x' })
    expect(generic.status).toBe(409)
  })

  it('a month with no dish sales month gets one, already frozen, and a reopen thaws it (plan 924)', async () => {
    await open('2026-10')
    const res = await close('2026-10', { dishes: [DISH] })
    expect(res.status).toBe(200)
    const stored = await db('dishSalesMonths').find({}).toArray()
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ businessId: 'b1', month: '2026-10', rows: [], closedAt: res.body.closedAt, closedBy: 'own1', createdBy: 'own1', schemaVersion: 2 })
    expect(stored[0].frozen.dishes).toEqual([DISH])

    expect((await reopen('2026-10', { reason: 'תיקון' })).status).toBe(200)
    const thawed = await db('dishSalesMonths').find({}).toArray()
    expect(thawed).toHaveLength(1)
    expect(thawed[0].closedAt).toBeUndefined()
    expect(thawed[0].frozen).toBeUndefined()
    // The record is an ordinary open month: «מכירות החודש» fills it, and the next close freezes it again.
    const fill = await request(app).put(`/api/v1/data/dishSalesMonths/${thawed[0]._id}`).set(as(OWNER))
      .send({ month: '2026-10', rows: [{ menuDishId: 'd1', nameSnapshot: 'Soup', sold: 3, returned: null }] })
    expect(fill.status).toBe(200)
    expect((await close('2026-10', { dishes: [DISH] })).status).toBe(200)
    const again = await db('dishSalesMonths').find({}).toArray()
    expect(again).toHaveLength(1)
    expect(again[0].rows).toHaveLength(1)
    expect(again[0].frozen.dishes).toHaveLength(1)
  })

  it('removes the dish month it wrote when writing the month plan fails (plan 924)', async () => {
    await open('2026-10')
    const proto = Object.getPrototypeOf(db('monthPlans'))
    const real = proto.updateOne
    const spy = vi.spyOn(proto, 'updateOne').mockImplementation(function (...args) {
      if (this.collectionName === 'monthPlans') return Promise.reject(new Error('boom'))
      return real.apply(this, args)
    })
    let res
    try { res = await close('2026-10', { dishes: [DISH] }) } finally { spy.mockRestore() }
    expect(res.status).toBe(500)
    expect(await db('dishSalesMonths').countDocuments({})).toBe(0)
  })

  it('puts the dish month back open when writing the month plan fails', async () => {
    await open('2026-10')
    await db('dishSalesMonths').insertOne(dishMonth('b1', '2026-10'))
    const proto = Object.getPrototypeOf(db('monthPlans'))
    const real = proto.updateOne
    const spy = vi.spyOn(proto, 'updateOne').mockImplementation(function (...args) {
      if (this.collectionName === 'monthPlans') return Promise.reject(new Error('boom'))
      return real.apply(this, args)
    })
    let res
    try { res = await close('2026-10', { dishes: [DISH] }) } finally { spy.mockRestore() }
    expect(res.status).toBe(500)
    const dm = await db('dishSalesMonths').findOne({ _id: 'dm-b1-2026-10' })
    expect(dm.closedAt).toBeUndefined()
    expect(dm.closedBy).toBeUndefined()
    expect(dm.frozen).toBeUndefined()
    expect((await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })).status).toBe('open')
  })

  it('answers 404 for a missing month, 400 for a bad body, 403 for staff and 404 for another business', async () => {
    expect((await close('2026-10')).status).toBe(404)
    await open('2026-10')
    expect((await close('2026-10', { extra: 1 })).status).toBe(400)
    expect((await close('2026-10', {}, STAFF)).status).toBe(403)
    expect((await close('2026-10', {}, OWNER_2)).status).toBe(404)
    expect((await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })).status).toBe('open')
  })
})

describe('reopen', () => {
  it('needs a reason of 3 characters, and an open month answers 409 MONTH_OPEN', async () => {
    await open('2026-10')
    const open409 = await reopen('2026-10', { reason: 'fix it' })
    expect(open409.status).toBe(409)
    expect(open409.body.error).toBe('MONTH_OPEN')
    await close('2026-10')
    expect((await reopen('2026-10', {})).status).toBe(400)
    expect((await reopen('2026-10', { reason: ' ab ' })).status).toBe(400)
    expect((await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })).status).toBe('closed')
  })

  it('opens the month, thaws the dish month and keeps the close in the history', async () => {
    await open('2026-10')
    await db('dishSalesMonths').insertOne(dishMonth('b1', '2026-10'))
    await close('2026-10', { dishes: [DISH] })
    const res = await reopen('2026-10', { reason: '  תיקון חשבונית ' })
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('open')
    expect(res.body.closedAt).toBeUndefined()
    expect(res.body.history.map(h => h.action)).toEqual(['closed', 'reopened'])
    expect(res.body.history[1].reason).toBe('תיקון חשבונית')
    const stored = await db('monthPlans').findOne({ month: '2026-10', businessId: 'b1' })
    expect(stored.status).toBe('open')
    expect(stored.closedAt).toBeUndefined()
    expect(stored.closedBy).toBeUndefined()
    expect(stored.history).toHaveLength(2)
    const dm = await db('dishSalesMonths').findOne({ _id: 'dm-b1-2026-10' })
    expect(dm.closedAt).toBeUndefined()
    expect(dm.closedBy).toBeUndefined()
    expect(dm.frozen).toBeUndefined()
    expect((await put('2026-10', { revenue: { actual: 5 } })).status).toBe(200)
  })

  it('answers 403 for staff and 404 for another business', async () => {
    await open('2026-10')
    await close('2026-10')
    expect((await reopen('2026-10', { reason: 'abc' }, STAFF)).status).toBe(403)
    expect((await reopen('2026-10', { reason: 'abc' }, OWNER_2)).status).toBe(404)
  })
})

describe('invoice purchases', () => {
  const line = (lineTotal, extra = {}) => ({ printedName: 'x', lineTotal, price: null, needsReview: false, result: 'created', ...extra })
  const invoice = (businessId, extra) => ({ _id: `i-${Math.random()}`, schemaVersion: 1, businessId, createdBy: 'own1', createdAt: 1, updatedAt: 1, supplierName: 's', source: 'text', lines: [], ...extra })

  it('sums only the own business and the month, counts undated apart and leaves out unfinished lines', async () => {
    await open('2026-10')
    await db('invoices').insertMany([
      invoice('b1', { invoiceDate: '2026-10-05', lines: [line(100), line(50), line(undefined), line(70, { needsReview: true })] }),
      invoice('b1', { invoiceDate: '2026-11-01', lines: [line(999)] }),
      invoice('b1', { lines: [line(500)] }),
      invoice('b2', { invoiceDate: '2026-10-05', lines: [line(777)] }),
      invoice('b1', { invoiceDate: '2026-10-31', lines: [line(-20)] }),
    ])
    const res = await invoicePurchases('2026-10')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      total: 130, invoices: 2, lines: 3, undated: 1, unfinished: 2,
      unfinishedLines: [
        { invoiceId: expect.any(String), invoiceNumber: null, supplierName: 's', printedName: 'x', amount: null, line: 2 },
        { invoiceId: expect.any(String), invoiceNumber: null, supplierName: 's', printedName: 'x', amount: 70, line: 3 },
      ],
    })
    expect((await invoicePurchases('2026-10', STAFF)).status).toBe(403)
    expect((await invoicePurchases('2026-09')).status).toBe(404)
  })

  describe('closing a flagged line (plan 924)', () => {
    const closeLine = (month, body, who = OWNER) => request(app).post(`${URL}/${month}/invoice-lines/close`).set(as(who)).send(body)
    const rice = extra => line(275, { printedName: 'אורז', needsReview: true, ...extra })
    const inv88140 = (extra = {}) => invoice('b1', {
      _id: 'i-88140', schemaVersion: 2, invoiceNumber: '88140', invoiceDate: '2026-12-03', lines: [line(600), rice()], ...extra,
    })
    const stored = id => db('invoices').findOne({ _id: id })

    it('names the line; once closed the month counts it', async () => {
      await open('2026-12')
      await db('invoices').insertOne(inv88140())
      const before = await invoicePurchases('2026-12')
      expect(before.body).toMatchObject({ total: 600, unfinished: 1 })
      expect(before.body.unfinishedLines).toEqual([
        { invoiceId: 'i-88140', invoiceNumber: '88140', supplierName: 's', printedName: 'אורז', amount: 275, line: 1 },
      ])
      expect((await closeLine('2026-12', { invoiceId: 'i-88140', line: 1 })).status).toBe(200)
      const after = await invoicePurchases('2026-12')
      expect(after.body).toMatchObject({ total: 875, unfinished: 0, unfinishedLines: [] })
      const doc = await stored('i-88140')
      expect(doc.lines[1]).toEqual({ ...rice(), needsReview: false })
      expect(doc.lines[0]).toEqual(line(600))
    })

    it('refuses staff, and changes nothing for another business, another month, or a line that cannot be closed', async () => {
      await open('2026-12')
      await open('2026-11')
      await db('invoices').insertMany([
        inv88140({ lines: [line(600), rice(), rice({ lineTotal: undefined })] }),
        invoice('b2', { _id: 'i-b2', schemaVersion: 2, invoiceDate: '2026-12-03', lines: [rice()] }),
      ])
      const before = await db('invoices').find({}).sort({ _id: 1 }).toArray()
      expect((await closeLine('2026-12', { invoiceId: 'i-88140', line: 1 }, STAFF)).status).toBe(403)
      const refused = [
        ['2026-12', { invoiceId: 'i-b2', line: 0 }],
        ['2026-12', { invoiceId: 'i-88140', line: 0 }],
        ['2026-12', { invoiceId: 'i-88140', line: 2 }],
        ['2026-12', { invoiceId: 'i-88140', line: 9 }],
        ['2026-11', { invoiceId: 'i-88140', line: 1 }],
      ]
      for (const [month, body] of refused) expect((await closeLine(month, body)).status).toBe(404)
      for (const body of [{}, { invoiceId: { $ne: null }, line: 1 }, { invoiceId: 'i-88140', line: '1' }, { invoiceId: 'i-88140', line: -1 }]) {
        expect((await closeLine('2026-12', body)).status).toBe(400)
      }
      expect(await db('invoices').find({}).sort({ _id: 1 }).toArray()).toEqual(before)
    })

    it('the listed amount is what the month will count (VAT taken off), and at most 20 lines are listed', () => {
      const one = { _id: 'a', supplierName: 's', invoiceDate: '2026-12-03', vatIncluded: true, lines: [{ printedName: 'x', lineTotal: 118, needsReview: true }] }
      expect(monthPurchases([one], '2026-12', 'murshe', 18).unfinishedLines[0].amount).toBe(100)
      const many = { ...one, lines: Array.from({ length: 25 }, () => one.lines[0]) }
      const res = monthPurchases([many], '2026-12', 'murshe', 18)
      expect(res.unfinished).toBe(25)
      expect(res.unfinishedLines).toHaveLength(20)
    })
  })
})

describe('monthPurchases VAT', () => {
  const inv = (vatIncluded, total) => ({ invoiceDate: '2026-10-02', ...(vatIncluded === undefined ? {} : { vatIncluded }), lines: [{ lineTotal: total, needsReview: false }] })
  it('murshe strips VAT from an included invoice and takes the others as printed', () => {
    expect(monthPurchases([inv(true, 118)], '2026-10', 'murshe', 18).total).toBe(100)
    expect(monthPurchases([inv(false, 118)], '2026-10', 'murshe', 18).total).toBe(118)
    expect(monthPurchases([inv(undefined, 118)], '2026-10', 'murshe', 18).total).toBe(118)
  })
  it('a company month nets invoice VAT like a murshe month (plan 879)', () => {
    for (const included of [true, false, undefined]) {
      expect(monthPurchases([inv(included, 118)], '2026-10', 'company', 18).total)
        .toBe(monthPurchases([inv(included, 118)], '2026-10', 'murshe', 18).total)
    }
    expect(monthPurchases([inv(true, 118)], '2026-10', 'company', 18).total).toBe(100)
  })
  it('patur adds VAT to an invoice that does not include it', () => {
    expect(monthPurchases([inv(false, 100)], '2026-10', 'patur', 18).total).toBe(118)
    expect(monthPurchases([inv(undefined, 100)], '2026-10', 'patur', 18).total).toBe(118)
    expect(monthPurchases([inv(true, 118)], '2026-10', 'patur', 18).total).toBe(118)
  })
  it('uses quantity x unit price when there is no line total', () => {
    const one = { invoiceDate: '2026-10-02', lines: [{ quantity: 3, unitPrice: 2.5, needsReview: false }] }
    expect(monthPurchases([one], '2026-10', 'murshe', 18).total).toBe(7.5)
  })
})

describe('monthPurchases: credit notes and goods with no VAT', () => {
  const line = (lineTotal, extra = {}) => ({ printedName: 'x', lineTotal, needsReview: false, ...extra })
  const inv = (lines, extra = {}) => ({ _id: 'i', supplierName: 's', invoiceDate: '2026-12-05', vatIncluded: false, lines, ...extra })
  const total = (list, dealer = 'murshe') => monthPurchases(list, '2026-12', dealer, 18).total
  const zero = { vatZeroRated: true }

  it('a credit note is taken off the month, printed with a minus or without one', () => {
    const bought = inv([line(1000)])
    expect(total([bought, inv([line(300)], { isCreditNote: true })])).toBe(700)
    expect(total([bought, inv([line(-300)], { isCreditNote: true })])).toBe(700)
    expect(total([bought, inv([line(-300)])])).toBe(700)
    expect(total([bought, inv([line(354)], { isCreditNote: true, vatIncluded: true })])).toBe(700)
    expect(total([bought, inv([line(300)], { isCreditNote: true })], 'patur')).toBe(826)
  })

  it('an unfinished line of a credit note is listed as what closing it takes off', () => {
    const credit = inv([line(200), line(100, { needsReview: true })], { isCreditNote: true })
    const res = monthPurchases([credit], '2026-12', 'murshe', 18)
    expect(res.total).toBe(-200)
    expect(res.unfinishedLines[0].amount).toBe(-100)
  })

  it('an exempt dealer counts 1,000 for a 1,000 produce invoice, and VAT only on the other goods of a mixed one', () => {
    expect(total([inv([line(1000, zero)])], 'patur')).toBe(1000)
    expect(total([inv([line(1000)], { vatAmount: 0, total: 1000 })], 'patur')).toBe(1000)
    expect(total([inv([line(1000, zero), line(500)])], 'patur')).toBe(1590)
  })

  it('a dealer who claims VAT nets only the lines that carry it', () => {
    expect(total([inv([line(1000, zero), line(590)], { vatIncluded: true })])).toBe(1500)
    expect(total([inv([line(1000)], { vatIncluded: true, vatAmount: 0 })])).toBe(1000)
  })

  it('a discount line of a produce invoice carries no VAT either', () => {
    expect(total([inv([line(1000, zero), line(-100)])], 'patur')).toBe(900)
  })

  it('no VAT printed: a line nobody marked keeps its VAT; prices proven to include it are netted', () => {
    expect(total([inv([line(1000)], { total: 1000 })], 'patur')).toBe(1180)
    expect(total([inv([line(1180)], { vatIncluded: undefined, vatAmount: 180, total: 1180 })])).toBe(1000)
  })

  it('uses the VAT rate the invoice was made with, like the accountant file (plan 921)', () => {
    expect(total([inv([line(117)], { vatIncluded: true, vatRatePct: 17 })])).toBe(100)
  })
})
