'use strict'
/** Plan 861 - the stock ledger: on-hand = last count + later movements, count adjustments, the movements list. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { movementsFromReceipt } = require('../utils/stock-ledger')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }
const NOBODY = { userId: 'nb1', name: 'ללא', businessId: 'b1', businessRole: 'viewer' }
const NOW = Date.now()
const HOUR = 3_600_000

const onHand = user => request(app).get('/api/v1/stock/on-hand').set(as(user))
const movements = (user, qs = '') => request(app).get(`/api/v1/stock/movements${qs}`).set(as(user))

async function finalCount(productId, quantity, countedAt, user = OWNER) {
  const c = await request(app).post('/api/v1/stock/counts').set(as(user)).send({ countedAt, lines: [{ productId, quantity, unit: 'kg' }] })
  expect(c.status).toBe(201)
  const f = await request(app).post(`/api/v1/stock/counts/${c.body._id}/finalize`).set(as(user)).send({})
  expect(f.status).toBe(200)
  return c.body._id
}

let seq = 0
async function move(productId, quantity, at, extra = {}) {
  seq += 1
  await testDb().collection('stockMovements').insertOne({
    _id: `m${seq}`, businessId: 'b1', schemaVersion: 2, createdBy: 'own1', createdAt: at + seq, updatedAt: at,
    productId, kind: 'receipt', quantity, at, ...extra,
  })
}

async function product(id, businessId) {
  await testDb().collection('products').insertOne({
    _id: id, businessId, schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1,
    name: id, baseUnit: 'kg', purchaseOptions: [],
  })
}

beforeEach(async () => {
  for (const c of ['stockCounts', 'stockMovements', 'products', 'taxonomyTerms']) await testDb().collection(c).deleteMany({})
  await product('flour', 'b1')
  await product('rice', 'b1')
  await product('other', 'b2')
})

describe('on-hand with the ledger', () => {
  it('with no movements it is exactly the count', async () => {
    await finalCount('flour', 4, NOW - 3 * HOUR)
    expect((await onHand(OWNER)).body).toEqual([{ productId: 'flour', baseQuantity: 4, countedAt: NOW - 3 * HOUR }])
  })

  it('adds a movement after the count, not one at or before it, and never a count_adjustment', async () => {
    await finalCount('flour', 4, NOW - 3 * HOUR)
    await move('flour', 5, NOW - 2 * HOUR)
    await move('flour', 100, NOW - 3 * HOUR)
    await move('flour', 100, NOW - 4 * HOUR)
    await move('flour', 100, NOW - HOUR, { kind: 'count_adjustment' })
    expect((await onHand(OWNER)).body[0].baseQuantity).toBe(9)
  })

  it('two movements add up and are rounded to 6 decimals', async () => {
    await finalCount('flour', 0, NOW - 3 * HOUR)
    await move('flour', 0.1, NOW - 2 * HOUR)
    await move('flour', 0.2, NOW - HOUR)
    const row = (await onHand(OWNER)).body[0]
    expect(row.baseQuantity).toBe(0.3)
    expect(row.countedAt).toBe(NOW - 3 * HOUR)
  })

  it('a product with a movement but no count has no row', async () => {
    await move('rice', 5, NOW - HOUR)
    expect((await onHand(OWNER)).body).toEqual([])
  })

  it('does not touch another business', async () => {
    await finalCount('flour', 4, NOW - 3 * HOUR)
    await testDb().collection('stockMovements').insertOne({
      _id: 'x1', businessId: 'b2', schemaVersion: 2, createdBy: 'out1', createdAt: 1, updatedAt: 1,
      productId: 'flour', kind: 'receipt', quantity: 50, at: NOW - HOUR,
    })
    expect((await onHand(OWNER)).body[0].baseQuantity).toBe(4)
    expect((await onHand(OUTSIDER)).body).toEqual([])
  })
})

describe('count adjustments', () => {
  it('writes the difference against the expected stock, none for a first count or a zero difference', async () => {
    const first = await finalCount('flour', 4, NOW - 4 * HOUR)
    expect(await testDb().collection('stockMovements').countDocuments({})).toBe(0)
    await move('flour', 5, NOW - 3 * HOUR)
    const second = await finalCount('flour', 7, NOW - 2 * HOUR)
    const rows = await testDb().collection('stockMovements').find({ kind: 'count_adjustment' }).toArray()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ productId: 'flour', quantity: -2, at: NOW - 2 * HOUR, sourceType: 'stockCount', sourceId: second, sourceLine: 0 })
    expect(first).not.toBe(second)
    expect((await onHand(OWNER)).body[0].baseQuantity).toBe(7)
    await finalCount('flour', 7, NOW - HOUR)
    expect(await testDb().collection('stockMovements').countDocuments({ kind: 'count_adjustment' })).toBe(1)
  })

  it('writes none when this count is older than the one in force', async () => {
    await finalCount('flour', 4, NOW - HOUR)
    await finalCount('flour', 9, NOW - 3 * HOUR)
    expect(await testDb().collection('stockMovements').countDocuments({})).toBe(0)
  })

  it('a failure writing the rows does not fail the finish', async () => {
    await finalCount('flour', 4, NOW - 4 * HOUR)
    const c = await request(app).post('/api/v1/stock/counts').set(as(OWNER))
      .send({ countedAt: NOW - 3 * HOUR, lines: [{ productId: 'flour', quantity: 6, unit: 'kg' }] })
    await testDb().collection('stockMovements').insertOne({
      _id: 'clash', businessId: 'b1', schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1,
      productId: 'flour', kind: 'count_adjustment', quantity: 1, at: 1, sourceType: 'stockCount', sourceId: c.body._id, sourceLine: 0,
    })
    const f = await request(app).post(`/api/v1/stock/counts/${c.body._id}/finalize`).set(as(OWNER)).send({})
    expect(f.status).toBe(200)
  })
})

describe('GET /stock/movements', () => {
  it('lists newest first, filters by product and honours the limit', async () => {
    await move('flour', 1, NOW - 3 * HOUR)
    await move('flour', 2, NOW - HOUR)
    await move('rice', 3, NOW - 2 * HOUR)
    const all = await movements(OWNER)
    expect(all.status).toBe(200)
    expect(all.body.map(m => m.quantity)).toEqual([2, 3, 1])
    expect((await movements(OWNER, '?productId=flour')).body.map(m => m.quantity)).toEqual([2, 1])
    expect((await movements(OWNER, '?limit=1')).body).toHaveLength(1)
  })

  it('answers 400 BAD_QUERY for a bad productId or limit', async () => {
    for (const qs of ['?limit=0', '?limit=201', '?limit=x', '?limit=1.5', `?productId=${'p'.repeat(65)}`]) {
      const r = await movements(OWNER, qs)
      expect(r.status).toBe(400)
      expect(r.body.error).toBe('BAD_QUERY')
    }
    expect((await movements(OWNER, '?limit=200')).status).toBe(200)
  })

  it('shows nothing of another business, 403 for a role that may not count, 401 with no token', async () => {
    await move('flour', 1, NOW - HOUR)
    expect((await movements(OUTSIDER)).body).toEqual([])
    expect((await movements(NOBODY)).status).toBe(403)
    expect((await request(app).get('/api/v1/stock/movements')).status).toBe(401)
  })
})

describe('the unique source index', () => {
  it('refuses the same receipt line twice', async () => {
    const src = { sourceType: 'goodsReceipt', sourceId: 'r1', sourceLine: 0 }
    await move('flour', 1, NOW, src)
    await expect(move('flour', 1, NOW, src)).rejects.toThrow()
  })
})

describe('movementsFromReceipt', () => {
  it('keeps received minus rejected, scaled to the base amount', () => {
    const receipt = {
      _id: 'r1', receivedAt: 5,
      lines: [
        { lineIndex: 0, productId: 'a', receivedQty: 4, rejectedQty: 1, baseQuantity: 8 },
        { lineIndex: 1, productId: 'a', receivedQty: 1, rejectedQty: 1, baseQuantity: 2 },
        { lineIndex: 2, receivedQty: 1, baseQuantity: 2 },
      ],
    }
    expect(movementsFromReceipt(receipt)).toEqual([
      { productId: 'a', kind: 'receipt', quantity: 6, at: 5, sourceType: 'goodsReceipt', sourceId: 'r1', sourceLine: 0 },
    ])
  })
})
