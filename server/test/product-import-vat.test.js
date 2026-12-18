'use strict'
/** Plan 950 — `apply` takes the VAT off printed row prices when the invoice says prices include it. */

const request = require('supertest')

process.env.GEMINI_API_KEY = 'test-key'
process.env.IMPORT_LIMIT_MAX = '200'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody, supplierBody, stored } = require('./helpers/v2-docs')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }

const apply = body => request(app).post('/api/v1/product-import/apply').set(as(OWNER)).send(body)
const line = (name, price, extra = {}) => ({ name, baseUnit: 'kg', price, category: null, purchaseUnit: null, purchaseQty: null, ...extra })
const col = name => testDb().collection(name)

const RECEIPT = () => [line('עגבניות', 14.16), line('אורז בסמטי', 17.70)]
const invoice = (extra = {}, rows = 2) => ({
  supplierName: 'סופר', source: 'photo',
  lines: Array.from({ length: rows }, (_, row) => ({ printedName: 'שורה', needsReview: false, row })),
  ...extra,
})

const setDealer = dealerType =>
  col('businesses').updateOne({ _id: 'b1' }, { $set: { settings: { dealerType, vatRatePct: 18 } } }, { upsert: true })

const priceOf = async name => (await col('products').findOne({ nameHebrew: name })).sources[0].price
const storedPrices = async () => [await priceOf('עגבניות'), await priceOf('אורז בסמטי')]
const historyPrices = async () => (await col('priceHistory').find({}).toArray()).map(row => row.price).sort((a, b) => a - b)

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('suppliers').insertOne(stored(supplierBody({ nameHebrew: 'סופר' }), { _id: 'supA', userId: 'own1', businessId: 'b1' }))
  await setDealer('murshe')
})

describe('apply with a VAT-inclusive invoice', () => {
  it('stores the prices without VAT, in the product, the history and the invoice trail', async () => {
    const res = await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true }) })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ created: 2 })
    expect(await storedPrices()).toEqual([12, 15])
    expect(await historyPrices()).toEqual([12, 15])
    const saved = await col('invoices').findOne({})
    expect(saved.lines.map(l => l.price)).toEqual([12, 15])
  })

  it('skips a row whose stored price already equals the net price', async () => {
    await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true }) })
    const res = await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true }) })
    expect(res.body).toMatchObject({ created: 0, updated: 0, skipped: 2 })
    expect(res.body.skippedRows.map(r => r.reason)).toEqual(['same_price', 'same_price'])
  })

  it.each([['false', { vatIncluded: false }], ['not stated', {}]])('vatIncluded %s stores the price as sent', async (_label, extra) => {
    await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice(extra) })
    expect(await storedPrices()).toEqual([14.16, 17.7])
  })

  it('an exempt dealer (patur) keeps the gross price', async () => {
    await setDealer('patur')
    await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true }) })
    expect(await storedPrices()).toEqual([14.16, 17.7])
  })

  it('a company nets like a murshe', async () => {
    await setDealer('company')
    await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true }) })
    expect(await storedPrices()).toEqual([12, 15])
  })

  it('nets a gram price before converting it to the product unit', async () => {
    await col('products').insertOne(stored(productBody({ nameHebrew: 'טחינה', baseUnit: 'kg', sources: [] }), { _id: 'p-tahini', userId: 'own1', businessId: 'b1' }))
    await apply({ supplierId: 'supA', rows: [line('טחינה', 0.0295, { baseUnit: 'gram' })], invoice: invoice({ vatIncluded: true }, 1) })
    expect(await priceOf('טחינה')).toBe(25)
  })

  it('a credit note writes no price', async () => {
    const res = await apply({ supplierId: 'supA', rows: RECEIPT(), invoice: invoice({ vatIncluded: true, isCreditNote: true }) })
    expect(res.status).toBe(200)
    expect(await col('products').countDocuments()).toBe(0)
    expect(await col('priceHistory').countDocuments()).toBe(0)
  })

  it('a body with no invoice stores the price as sent', async () => {
    await apply({ supplierId: 'supA', rows: RECEIPT() })
    expect(await storedPrices()).toEqual([14.16, 17.7])
  })
})
