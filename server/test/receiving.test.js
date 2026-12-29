'use strict'
/** Plan 846 - /api/v1/receiving: a receipt against a purchase order, outcomes, order status, credit. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }

const post = (user, body) => request(app).post('/api/v1/receiving').set(as(user)).send(body)
const read = (user, id) => request(app).get(`/api/v1/receiving/orders/${id}`).set(as(user))
const credit = (user, id) => request(app).post(`/api/v1/receiving/${id}/credit-received`).set(as(user)).send({})
const line = (lineIndex, receivedQty, extra = {}) => ({ lineIndex, receivedQty, ...extra })

async function product(id, businessId, extra = {}) {
  await testDb().collection('products').insertOne({
    _id: id, businessId, schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1,
    name: id, baseUnit: 'kg', purchaseOptions: [], ...extra,
  })
}

/** Three lines: tomatoes (product, kg, whole-line price 100 for 10), a line with no product, a pack line. */
async function order(id = 'o1', extra = {}) {
  await testDb().collection('purchaseOrders').insertOne({
    _id: id, businessId: 'b1', schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1,
    supplierId: 's1', supplierName: 'ספק', eventIds: ['e1'], source: 'event', status: 'sent', sendCount: 1,
    lines: [
      { productId: 'tom', name: 'עגבניות', unit: 'kg', buyQty: 10, expectedPrice: 100 },
      { productId: null, name: 'שונות', unit: 'יח', buyQty: 4 },
      { productId: 'rice', name: 'אורז', unit: 'kg', buyQty: 20, purchase: { unit: 'שק', count: 2 }, expectedPrice: 60 },
    ],
    ...extra,
  })
  return id
}

beforeEach(async () => {
  for (const c of ['goodsReceipts', 'purchaseOrders', 'products', 'taxonomyTerms', 'stockMovements', 'stockCounts']) await testDb().collection(c).deleteMany({})
  await product('tom', 'b1')
  await product('rice', 'b1', { purchaseOptions: [{ unitSymbol: 'שק', conversionRate: 25 }] })
})

const statusOf = async id => (await testDb().collection('purchaseOrders').findOne({ _id: id })).status

describe('a receipt', () => {
  it('stores each line with its outcome and a full delivery moves the order to received', async () => {
    await order()
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 10), line(1, 4), line(2, 2)] })
    expect(r.status).toBe(201)
    expect(r.body.receipt.lines.map(l => l.outcome)).toEqual(['ok', 'ok', 'ok'])
    expect(r.body.receipt.lines[0]).toMatchObject({ lineIndex: 0, productId: 'tom', orderedQty: 10, unit: 'kg', baseQuantity: 10 })
    expect(await statusOf('o1')).toBe('received')
  })

  it('reads a box by the supplier of the order: 1 box of s1 is 10 kg, not the 5 kg of another supplier', async () => {
    await product('salmon', 'b1', { purchaseOptions: [
      { unitSymbol: 'ארגז', conversionRate: 5, supplierIds: ['s2'] },
      { unitSymbol: 'ארגז', conversionRate: 10, supplierIds: ['s1'] },
    ] })
    await order('o1', { lines: [{ productId: 'salmon', name: 'סלמון', unit: 'kg', buyQty: 10, purchase: { unit: 'ארגז', count: 1 } }] })
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 1)] })
    expect(r.body.receipt.lines[0]).toMatchObject({ unit: 'ארגז', baseQuantity: 10 })
  })

  it('a partial one moves to partially_received and a second receipt covers the rest', async () => {
    await order()
    const a = await post(OWNER, { orderId: 'o1', lines: [line(0, 8), line(1, 4), line(2, 2)] })
    expect(a.body.receipt.lines[0].outcome).toBe('short')
    expect(await statusOf('o1')).toBe('partially_received')
    const view = await read(OWNER, 'o1')
    expect(view.body.receipts).toHaveLength(1)
    const b = await post(OWNER, { orderId: 'o1', lines: [line(0, 2)] })
    expect(b.status).toBe(201)
    expect(b.body.receipt.lines[0]).toMatchObject({ orderedQty: 2, outcome: 'ok' })
    expect(await statusOf('o1')).toBe('received')
    expect((await post(OWNER, { orderId: 'o1', lines: [line(0, 1)] })).status).toBe(409)
  })

  it('stores over, damaged, substitute and not_delivered outcomes', async () => {
    await order()
    const r = await post(OWNER, {
      orderId: 'o1',
      lines: [line(0, 12), line(1, 0), line(2, 2, { rejectedQty: 1 })],
    })
    expect(r.body.receipt.lines.map(l => l.outcome)).toEqual(['over', 'not_delivered', 'damaged'])
    const s = await post(OWNER, { orderId: 'o1', lines: [line(1, 4, { substituteName: 'אחר' })] })
    expect(s.body.receipt.lines[0].outcome).toBe('substitute')
  })

  it('closeOrder closes an order with a shortage and stores the credit', async () => {
    await order()
    const r = await post(OWNER, { orderId: 'o1', closeOrder: true, lines: [line(0, 8, { rejectedQty: 1 }), line(1, 4), line(2, 2)] })
    expect(r.status).toBe(201)
    expect(await statusOf('o1')).toBe('received')
    // expected 10 per kg: 1 rejected + 2 missing = 3 units.
    expect(r.body.receipt).toMatchObject({ creditDue: 30, creditStatus: 'open', closedOrder: true })
  })

  it('a draft, cancelled or received order answers 409 ORDER_NOT_RECEIVABLE', async () => {
    for (const status of ['draft', 'cancelled', 'received']) {
      await testDb().collection('purchaseOrders').deleteMany({})
      await order('o1', { status })
      const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 1)] })
      expect(r.status).toBe(409)
      expect(r.body.error).toBe('ORDER_NOT_RECEIVABLE')
    }
  })

  it('refuses bad positions, repeats, negative amounts and unknown shapes with 400', async () => {
    await order()
    expect((await post(OWNER, { orderId: 'o1', lines: [line(7, 1)] })).status).toBe(400)
    expect((await post(OWNER, { orderId: 'o1', lines: [line(0, 1), line(0, 2)] })).status).toBe(400)
    expect((await post(OWNER, { orderId: 'o1', lines: [line(0, -1)] })).status).toBe(400)
    expect((await post(OWNER, { orderId: 'o1', lines: [line(0, 100001)] })).status).toBe(400)
    expect((await post(OWNER, { orderId: 'o1', lines: [line(0, 1)], extra: 1 })).status).toBe(400)
    expect((await post(OWNER, { orderId: 'o1', lines: [] })).status).toBe(400)
    expect(await statusOf('o1')).toBe('sent')
  })

  it('stores baseQuantity when the unit converts, and leaves it out otherwise', async () => {
    await order()
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 3), line(1, 1), line(2, 1)] })
    const [tom, none, rice] = r.body.receipt.lines
    expect(tom.baseQuantity).toBe(3)
    expect(none.baseQuantity).toBeUndefined()
    expect(none.productId).toBeUndefined()
    expect(rice.baseQuantity).toBe(25)
    await testDb().collection('products').updateOne({ _id: 'rice' }, { $set: { purchaseOptions: [] } })
    const again = await post(OWNER, { orderId: 'o1', lines: [line(2, 1)] })
    expect(again.body.receipt.lines[0].baseQuantity).toBeUndefined()
  })
})

describe('money', () => {
  it('staff may receive quantities, but paidPrice from staff answers 403 and their receipt has no money', async () => {
    await order()
    const denied = await post(STAFF, { orderId: 'o1', lines: [line(0, 8, { paidPrice: 11 })] })
    expect(denied.status).toBe(403)
    const ok = await post(STAFF, { orderId: 'o1', closeOrder: true, lines: [line(0, 8, { rejectedQty: 1 })] })
    expect(ok.status).toBe(201)
    const stored = await testDb().collection('goodsReceipts').findOne({ _id: ok.body.receipt._id })
    expect(stored.creditDue).toBeUndefined()
    expect(stored.creditStatus).toBeUndefined()
    expect(stored.lines[0].expectedPrice).toBeUndefined()
    expect(stored.lines[0].paidPrice).toBeUndefined()
    const view = await read(STAFF, 'o1')
    expect(view.body.order.lines[0].expectedPrice).toBeUndefined()
  })

  it('the owner paidPrice is stored with the expected price and the credit', async () => {
    await order()
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 9, { paidPrice: 12, rejectedQty: 2 })] })
    expect(r.status).toBe(201)
    expect(r.body.receipt.lines[0]).toMatchObject({ expectedPrice: 10, paidPrice: 12 })
    expect(r.body.receipt.creditDue).toBe(20)
    const view = await read(OWNER, 'o1')
    expect(view.body.order.lines[0].expectedPrice).toBe(100)
  })

  it('marking a credit received is owner only and one way', async () => {
    await order()
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 9, { rejectedQty: 1 })] })
    const id = r.body.receipt._id
    expect((await credit(STAFF, id)).status).toBe(403)
    const done = await credit(OWNER, id)
    expect(done.status).toBe(200)
    expect(done.body).toMatchObject({ creditStatus: 'received' })
    expect(done.body.creditReceivedAt).toBeGreaterThan(0)
    const again = await credit(OWNER, id)
    expect(again.status).toBe(409)
    expect(again.body.error).toBe('NO_OPEN_CREDIT')
  })
})

describe('another business', () => {
  it('answers 404 for a receipt, a read and a credit', async () => {
    await order()
    expect((await post(OUTSIDER, { orderId: 'o1', lines: [line(0, 1)] })).status).toBe(404)
    expect((await read(OUTSIDER, 'o1')).status).toBe(404)
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 9, { rejectedQty: 1 })] })
    expect((await credit(OUTSIDER, r.body.receipt._id)).status).toBe(404)
    expect(await statusOf('o1')).toBe('partially_received')
  })

  it('the generic data API cannot write goodsReceipts', async () => {
    const r = await request(app).post('/api/v1/data/goodsReceipts').set(as(OWNER)).send({})
    expect(r.status).toBe(405)
  })
})

describe('plan 861: the stock goes up', () => {
  const moves = () => testDb().collection('stockMovements').find({}).sort({ sourceLine: 1 }).toArray()
  const count = async (qty, countedAt) => {
    const c = await request(app).post('/api/v1/stock/counts').set(as(OWNER)).send({ countedAt, lines: [{ productId: 'tom', quantity: qty, unit: 'kg' }] })
    await request(app).post(`/api/v1/stock/counts/${c.body._id}/finalize`).set(as(OWNER)).send({})
  }
  const onHand = async () => (await request(app).get('/api/v1/stock/on-hand').set(as(OWNER))).body

  it('a receipt line with a product writes one receipt movement and the on-hand grows', async () => {
    await order()
    await count(2, Date.now() - 3_600_000)
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 10)] })
    expect(r.status).toBe(201)
    const rows = await moves()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      productId: 'tom', kind: 'receipt', quantity: 10, sourceType: 'goodsReceipt',
      sourceId: r.body.receipt._id, sourceLine: 0, at: r.body.receipt.receivedAt, businessId: 'b1',
    })
    expect((await onHand())[0].baseQuantity).toBe(12)
  })

  it('rejected units are taken off; substitute, no-product and zero lines write nothing; staff writes the same', async () => {
    await order()
    const r = await post(STAFF, {
      orderId: 'o1',
      lines: [line(0, 10, { rejectedQty: 3 }), line(1, 4), line(2, 1, { substituteName: 'אחר' })],
    })
    expect(r.status).toBe(201)
    const rows = await moves()
    expect(rows.map(m => [m.productId, m.quantity, m.sourceLine])).toEqual([['tom', 7, 0]])
    await testDb().collection('stockMovements').deleteMany({})
    const z = await post(OWNER, { orderId: 'o1', lines: [line(0, 0)] })
    expect(z.status).toBe(201)
    expect(await moves()).toHaveLength(0)
  })

  it('a line with no baseQuantity writes no movement', async () => {
    await order()
    await testDb().collection('products').updateOne({ _id: 'rice' }, { $set: { purchaseOptions: [] } })
    const r = await post(OWNER, { orderId: 'o1', lines: [line(2, 1)] })
    expect(r.status).toBe(201)
    expect(await moves()).toHaveLength(0)
  })

  it('when writing the movements fails the receipt is removed, the status put back and the answer is 500', async () => {
    const long = 'p'.repeat(70)
    await product(long, 'b1')
    await order('o1', { lines: [{ productId: long, name: 'ארוך', unit: 'kg', buyQty: 5 }] })
    const r = await post(OWNER, { orderId: 'o1', lines: [line(0, 5)] })
    expect(r.status).toBe(500)
    expect(await statusOf('o1')).toBe('sent')
    expect(await testDb().collection('goodsReceipts').countDocuments({})).toBe(0)
    expect(await moves()).toHaveLength(0)
  })
})
