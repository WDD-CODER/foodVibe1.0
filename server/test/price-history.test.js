'use strict'
/** Plan 844: netCostOfVat and the history rows of a hand-typed price on the generic products route. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody } = require('./helpers/v2-docs')
const { netCostOfVat } = require('../generated/schemas/dish-analysis/net-price')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
})

const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const auth = () => ({ Authorization: `Bearer ${signTestToken(OWNER)}` })
const rows = () => testDb().collection('priceHistory').find({}).toArray()
const create = body => request(app).post('/api/v1/data/products').set(auth()).send(productBody(body))
const update = (id, body) => request(app).put(`/api/v1/data/products/${id}`).set(auth()).send(body)

describe('netCostOfVat', () => {
  it('takes 18 percent off 118', () => expect(netCostOfVat(118, 18, 'murshe')).toBe(100))
  it('leaves an exempt dealer unchanged', () => expect(netCostOfVat(118, 18, 'patur')).toBe(118))
  it('leaves 0 percent unchanged', () => expect(netCostOfVat(50, 0, 'murshe')).toBe(50))
  it('does not round to 2 decimals', () => expect(netCostOfVat(1, 18, 'murshe')).toBe(0.847458))
})

describe('history of a hand-typed price', () => {
  it('a new product with a price writes one row without prevPrice', async () => {
    const res = await create({ nameHebrew: 'חדש', sources: [{ supplierId: 's1', price: 10 }] })
    expect(res.status).toBe(201)
    const all = await rows()
    expect(all.length).toBe(1)
    expect(all[0]).toMatchObject({ productId: res.body._id, supplierId: 's1', price: 10, source: 'manual', by: 'own1', businessId: 'b1' })
    expect(all[0].prevPrice).toBeUndefined()
  })

  it('a changed price writes one manual row with prevPrice and changePct', async () => {
    const made = await create({ nameHebrew: 'עגבנייה', sources: [{ supplierId: 's1', price: 10 }] })
    const res = await update(made.body._id, { sources: [{ supplierId: 's1', price: 12 }] })
    expect(res.status).toBe(200)
    const all = await rows()
    expect(all.length).toBe(2)
    const last = all.find(r => r.price === 12)
    expect(last).toMatchObject({ source: 'manual', prevPrice: 10, changePct: 20 })
  })

  it('a new supplier source on an existing product writes one row', async () => {
    const made = await create({ nameHebrew: 'מלפפון', sources: [{ supplierId: 's1', price: 10 }] })
    await update(made.body._id, { sources: [{ supplierId: 's1', price: 10 }, { supplierId: 's2', price: 9 }] })
    const all = await rows()
    expect(all.length).toBe(2)
    expect(all.find(r => r.supplierId === 's2')).toMatchObject({ price: 9, source: 'manual' })
  })

  it('an edit that changes no price writes nothing', async () => {
    const made = await create({ nameHebrew: 'בצל', sources: [{ supplierId: 's1', price: 10 }] })
    const res = await update(made.body._id, { minStockLevel: 3 })
    expect(res.status).toBe(200)
    expect((await rows()).length).toBe(1)
  })

  it('an edit that removes a supplier writes nothing', async () => {
    const made = await create({ nameHebrew: 'גזר', sources: [{ supplierId: 's1', price: 10 }, { supplierId: 's2', price: 8 }] })
    const before = (await rows()).length
    await update(made.body._id, { sources: [{ supplierId: 's1', price: 10 }] })
    expect((await rows()).length).toBe(before)
  })

  it('plan 929: gram to kg with the price 0.005 turned to 5 writes no row', async () => {
    const made = await create({ nameHebrew: 'סוכר', baseUnit: 'gram', sources: [{ supplierId: 's1', price: 0.005 }] })
    const res = await update(made.body._id, { baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5 }] })
    expect(res.status).toBe(200)
    expect((await rows()).length).toBe(1)
  })

  it('plan 929: the same unit change with the price typed as 5.5 writes one row from 5 at +10%', async () => {
    const made = await create({ nameHebrew: 'סוכר', baseUnit: 'gram', sources: [{ supplierId: 's1', price: 0.005 }] })
    await update(made.body._id, { baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5.5 }] })
    const all = await rows()
    expect(all.length).toBe(2)
    expect(all.find(r => r.price === 5.5)).toMatchObject({ prevPrice: 5, changePct: 10 })
  })

  it('plan 929: a change to another unit family writes a row without prevPrice', async () => {
    const made = await create({ nameHebrew: 'ביצים', baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5 }] })
    await update(made.body._id, { baseUnit: 'unit', sources: [{ supplierId: 's1', price: 5 }] })
    const all = await rows()
    expect(all.length).toBe(2)
    expect(all.every(r => r.prevPrice === undefined)).toBe(true)
  })

  it('plan 929: a failing history write still answers 200', async () => {
    const made = await create({ nameHebrew: 'פלפל', sources: [{ supplierId: 's1', price: 10 }] })
    const db = testDb()
    await db.collection('priceHistory').drop()
    await db.createCollection('priceHistory', { validator: { neverThere: { $exists: true } } })
    try {
      const res = await update(made.body._id, { sources: [{ supplierId: 's1', price: 11 }] })
      expect(res.status).toBe(200)
      expect(res.body.sources[0].price).toBe(11)
    } finally {
      await db.collection('priceHistory').drop()
    }
  })
})
