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

describe('goods with no VAT on a VAT-inclusive invoice', () => {
  const veg = extra => line('עגבניות', 10, { category: 'vegetables', ...extra })
  const oil = line('שמן', 11.8)
  const included = (rows, extra = {}) => invoice({ vatIncluded: true, ...extra }, rows)
  const savedLines = async () => (await col('invoices').findOne({})).lines
  const product = name => col('products').findOne({ nameHebrew: name })

  it('a 10 tomato price stays 10, the oil next to it is netted, and the line is marked', async () => {
    const res = await apply({ supplierId: 'supA', rows: [veg(), oil], invoice: included(2) })
    expect(res.status).toBe(200)
    expect([await priceOf('עגבניות'), await priceOf('שמן')]).toEqual([10, 10])
    const [tomato, other] = await savedLines()
    expect(tomato).toMatchObject({ price: 10, vatZeroRated: true })
    expect(other).not.toHaveProperty('vatZeroRated')
    expect(await product('עגבניות')).not.toHaveProperty('vatZeroRated')
  })

  it('reads the category and the mark of the existing product, and the owner mark wins over the category', async () => {
    const put = (id, name, extra) => col('products').insertOne(stored(productBody({ nameHebrew: name, baseUnit: 'kg', sources: [], ...extra }), { _id: id, userId: 'own1', businessId: 'b1' }))
    await put('p1', 'מלפפון', { categories: ['vegetables'] })
    await put('p2', 'חסה שטופה', { categories: ['vegetables'], vatZeroRated: false })
    await put('p3', 'ביצים', { categories: ['other'], vatZeroRated: true })
    const rows = ['מלפפון', 'חסה שטופה', 'ביצים'].map(name => line(name, 11.8))
    await apply({ supplierId: 'supA', rows, invoice: included(3) })
    expect([await priceOf('מלפפון'), await priceOf('חסה שטופה'), await priceOf('ביצים')]).toEqual([11.8, 10, 11.8])
  })

  it('a line that says the goods were peeled or cut carries VAT; the owner can still say it does not', async () => {
    const rows = [veg({ name: 'גזר קלוף' }), veg({ name: 'בצל קצוץ', vatZeroRated: true }), veg()].map(r => ({ ...r, price: 11.8 }))
    await apply({ supplierId: 'supA', rows, invoice: included(3) })
    expect([await priceOf('גזר קלוף'), await priceOf('בצל קצוץ'), await priceOf('עגבניות')]).toEqual([10, 11.8, 11.8])
    expect((await product('בצל קצוץ')).vatZeroRated).toBe(true)
  })

  it('the owner choice on the row wins, and a new product keeps it when it differs from its category', async () => {
    await apply({ supplierId: 'supA', rows: [veg({ vatZeroRated: false, price: 11.8 }), { ...oil, vatZeroRated: true }], invoice: included(2) })
    expect([await priceOf('עגבניות'), await priceOf('שמן')]).toEqual([10, 11.8])
    expect((await product('עגבניות')).vatZeroRated).toBe(false)
    expect((await product('שמן')).vatZeroRated).toBe(true)
    expect((await savedLines()).map(l => l.vatZeroRated)).toEqual([false, true])
  })

  it('a printed VAT of 0 is stored, but goods that are not fresh stay unmarked until the owner says so', async () => {
    await apply({ supplierId: 'supA', rows: [veg(), oil], invoice: included(2, { vatAmount: 0, total: 21.8 }) })
    expect([await priceOf('עגבניות'), await priceOf('שמן')]).toEqual([10, 10])
    expect(await col('invoices').findOne({})).toMatchObject({ vatAmount: 0 })
    expect((await savedLines()).map(l => l.vatZeroRated)).toEqual([true, undefined])
  })

  it('the owner says the whole invoice has no VAT: the price is kept, and the product learns nothing from it', async () => {
    await apply({ supplierId: 'supA', rows: [{ ...oil, vatZeroRated: true }], invoice: included(1, { vatAmount: 0, total: 11.8 }) })
    expect(await priceOf('שמן')).toBe(11.8)
    expect((await savedLines())[0].vatZeroRated).toBe(true)
    expect(await product('שמן')).not.toHaveProperty('vatZeroRated')
  })

  it('the choice on a row of an existing product is kept on the product, also when its price is the same', async () => {
    const put = (id, name, category) => col('products').insertOne(stored(productBody({ nameHebrew: name, baseUnit: 'kg', categories: [category], sources: [{ supplierId: 'supA', price: 10 }] }), { _id: id, userId: 'own1', businessId: 'b1' }))
    await put('p1', 'עגבניות', 'vegetables')
    await put('p2', 'ביצים', 'other')
    await put('p3', 'מלפפון', 'vegetables')
    const rows = [veg({ price: 11.8, vatZeroRated: false }), line('ביצים', 10, { vatZeroRated: true }), line('מלפפון', 10, { vatZeroRated: true })]
    const res = await apply({ supplierId: 'supA', rows, invoice: included(3) })
    expect(res.body.skippedRows.map(r => r.reason)).toEqual(['same_price', 'same_price', 'same_price'])
    expect((await product('עגבניות')).vatZeroRated).toBe(false)
    expect((await product('ביצים')).vatZeroRated).toBe(true)
    // the same as its category says: nothing to remember
    expect(await product('מלפפון')).not.toHaveProperty('vatZeroRated')
  })

  it('a credit note changes no product', async () => {
    await col('products').insertOne(stored(productBody({ nameHebrew: 'עגבניות', baseUnit: 'kg', categories: ['vegetables'], sources: [] }), { _id: 'p1', userId: 'own1', businessId: 'b1' }))
    await apply({ supplierId: 'supA', rows: [veg({ vatZeroRated: false })], invoice: included(1, { isCreditNote: true }) })
    expect(await product('עגבניות')).not.toHaveProperty('vatZeroRated')
  })

  it('the printed totals say whether the prices include VAT when the header does not', async () => {
    const lines = [{ printedName: 'שמן', needsReview: false, row: 0, lineTotal: 1180 }]
    await apply({ supplierId: 'supA', rows: [line('שמן', 1180)], invoice: invoice({ vatAmount: 180, total: 1180, lines }) })
    expect(await priceOf('שמן')).toBe(1000)
  })
})
