'use strict'
/** Plan 843 — an import row in another unit family never overwrites a stored price; gram/kg converts; a pack price follows. */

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
const line = (name, baseUnit, price) => ({ name, baseUnit, price, category: null, purchaseUnit: null, purchaseQty: null })
const col = name => testDb().collection(name)

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('suppliers').insertMany([
    stored(supplierBody({ nameHebrew: 'ספק א' }), { _id: 'supA', userId: 'own1', businessId: 'b1' }),
  ])
  await db.collection('products').insertMany([
    stored(productBody({ nameHebrew: 'קמח', baseUnit: 'kg', sources: [{ supplierId: 'supA', price: 4.5, addedBy: 'own1', addedAt: 1 }] }), { _id: 'p-flour', userId: 'own1', businessId: 'b1' }),
    stored(productBody({ nameHebrew: 'סוכר', baseUnit: 'kg', sources: [{ supplierId: 'supA', price: 6, packSize: 25, packUnit: 'שק', packPrice: 150, addedBy: 'own1', addedAt: 1 }] }), { _id: 'p-sugar', userId: 'own1', businessId: 'b1' }),
  ])
})

const priceOf = async (id) => (await col('products').findOne({ _id: id })).sources[0]

describe('apply: unit families', () => {
  it('skips a "unit" row on a kg product and leaves the price unchanged', async () => {
    const res = await apply({ supplierId: 'supA', rows: [line('קמח', 'unit', 54)] })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ created: 0, updated: 0, skipped: 1, skippedRows: [{ name: 'קמח', reason: 'unit_mismatch' }] })
    expect((await priceOf('p-flour')).price).toBe(4.5)
    expect(await col('priceHistory').countDocuments({})).toBe(0)
  })

  it('converts a gram row to the kg price', async () => {
    const res = await apply({ supplierId: 'supA', rows: [line('קמח', 'gram', 0.005)] })
    expect(res.body).toMatchObject({ updated: 1, skipped: 0 })
    expect((await priceOf('p-flour')).price).toBe(5)
  })

  it('a row in the same unit still updates', async () => {
    const res = await apply({ supplierId: 'supA', rows: [line('קמח', 'kg', 5.2)] })
    expect(res.body).toMatchObject({ updated: 1 })
    expect((await priceOf('p-flour')).price).toBe(5.2)
  })

  it('keeps the pack price in step with a new price', async () => {
    await apply({ supplierId: 'supA', rows: [line('סוכר', 'kg', 7)] })
    const source = await priceOf('p-sugar')
    expect(source.price).toBe(7)
    expect(source.packPrice).toBe(175)
  })

  it('an invoice line records unit_mismatch', async () => {
    const invoice = { supplierName: 'ספק א', source: 'photo', lines: [{ printedName: 'קמח 25 ק"ג', needsReview: false, row: 0 }] }
    const res = await apply({ supplierId: 'supA', rows: [line('קמח', 'unit', 54)], invoice })
    expect(res.status).toBe(200)
    const saved = await col('invoices').findOne({})
    expect(saved.lines[0].result).toBe('unit_mismatch')
    expect((await priceOf('p-flour')).price).toBe(4.5)
  })
})

describe('apply: a unit that does not fit becomes a purchase unit (plan 881)', () => {
  const asUnit = (price, amount) => ({ ...line('קמח', 'unit', price), asPurchaseUnit: { unitSymbol: 'unit', ...(amount ? { amount } : {}) } })
  const flour = () => col('products').findOne({ _id: 'p-flour' })

  it('without an amount it waits: no price changes and the invoice line says unit_pending', async () => {
    const invoice = { supplierName: 'ספק א', source: 'photo', lines: [{ printedName: 'קמח', needsReview: false, row: 0 }] }
    const res = await apply({ supplierId: 'supA', rows: [asUnit(54)], invoice })
    expect(res.body).toMatchObject({ updated: 0, skipped: 1, skippedRows: [{ name: 'קמח', reason: 'unit_pending' }] })
    const product = await flour()
    expect(product.sources[0].price).toBe(4.5)
    expect(product.purchaseOptions).toEqual([])
    expect(product.pendingUnits).toEqual([expect.objectContaining({ unitSymbol: 'unit', price: 54, supplierId: 'supA', invoiceId: res.body.invoiceId })])
    expect((await col('invoices').findOne({})).lines[0].result).toBe('unit_pending')
    expect(await col('priceHistory').countDocuments({})).toBe(0)
  })

  it('a second waiting line of the same unit replaces the first', async () => {
    await apply({ supplierId: 'supA', rows: [asUnit(54)] })
    await apply({ supplierId: 'supA', rows: [asUnit(56)] })
    expect((await flour()).pendingUnits).toEqual([expect.objectContaining({ price: 56 })])
  })

  it('with an amount it writes a complete unit and the price per base unit, and clears the waiting one', async () => {
    await apply({ supplierId: 'supA', rows: [asUnit(54)] })
    const res = await apply({ supplierId: 'supA', rows: [asUnit(54, 10)] })
    expect(res.body).toMatchObject({ updated: 1, skipped: 0 })
    const product = await flour()
    expect(product.purchaseOptions).toEqual([{ unitSymbol: 'unit', supplierIds: ['supA'], conversionRate: 10, uom: 'kg', priceOverride: 54 }])
    expect(product.pendingUnits).toEqual([])
    expect(product.sources[0].price).toBe(5.4)
    expect(await col('priceHistory').findOne({})).toMatchObject({ prevPrice: 4.5, price: 5.4 })
  })

  it('a known unit is reused: its amount prices the next line without one', async () => {
    await apply({ supplierId: 'supA', rows: [asUnit(54, 10)] })
    await apply({ supplierId: 'supA', rows: [asUnit(60)] })
    const product = await flour()
    expect(product.purchaseOptions).toHaveLength(1)
    expect(product.purchaseOptions[0].priceOverride).toBe(60)
    expect(product.sources[0].price).toBe(6)
  })

  it('a unit that is not in the registry is stored as "unit"', async () => {
    await apply({ supplierId: 'supA', rows: [{ ...line('קמח', 'unit', 54), asPurchaseUnit: { unitSymbol: 'שקשוק' } }] })
    expect((await flour()).pendingUnits[0].unitSymbol).toBe('unit')
  })
})
