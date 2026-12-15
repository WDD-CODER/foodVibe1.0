'use strict'
/** Plan 881 - migration 0013: a source with a pack becomes a purchase unit; a second run changes nothing. */

const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')
const { productBody, stored } = require('./helpers/v2-docs')
const { plan, write, verify } = require('../migrations/0013-supplier-packs-to-purchase-options')

beforeAll(async () => {
  await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const col = () => testDb().collection('products')
const doc = (id, businessId, extra) => stored(
  productBody({ nameHebrew: id, baseUnit: 'kg', ...extra }),
  { _id: id, userId: 'own1', businessId },
)
const packed = { supplierId: 'supA', price: 6, packSize: 25, packUnit: 'שק', packPrice: 150, sku: 'K-25', addedAt: 1 }

beforeEach(async () => {
  await col().deleteMany({})
  await col().insertMany([
    doc('p1', 'b1', { sources: [packed, { supplierId: 'supB', price: 5, packSize: 10 }], purchaseOptions: [] }),
    doc('p2', 'b2', {
      sources: [packed],
      purchaseOptions: [{ unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['supA'] }],
    }),
    doc('p3', '__master__', { sources: [packed], purchaseOptions: [] }),
  ])
})

const run = async () => write(testDb(), { db: 'scratch' }, await plan(testDb()))

describe('migration 0013', () => {
  it('turns every source pack into a purchase unit and keeps the code of the supplier', async () => {
    expect(await run()).toEqual({ patched: 2 })
    const p1 = await col().findOne({ _id: 'p1' })
    expect(p1.purchaseOptions).toEqual([
      { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', priceOverride: 150, supplierIds: ['supA'] },
      { unitSymbol: 'pack', conversionRate: 10, uom: 'kg', supplierIds: ['supB'] },
    ])
    expect(p1.sources[0]).toEqual({ supplierId: 'supA', price: 6, sku: 'K-25', addedAt: 1 })
    expect(p1.sources[1]).toEqual({ supplierId: 'supB', price: 5 })
  })

  it('does not add a unit the supplier already has, and never touches the master catalog', async () => {
    await run()
    expect((await col().findOne({ _id: 'p2' })).purchaseOptions).toHaveLength(1)
    expect((await col().findOne({ _id: 'p3' })).sources[0].packSize).toBe(25)
  })

  it('a second run changes nothing and verify passes', async () => {
    await run()
    const before = await col().find().sort({ _id: 1 }).toArray()
    expect(await run()).toEqual({ patched: 0 })
    expect(await col().find().sort({ _id: 1 }).toArray()).toEqual(before)
    expect(await verify(testDb())).toEqual({ ok: true, failing: 0 })
  })
})
