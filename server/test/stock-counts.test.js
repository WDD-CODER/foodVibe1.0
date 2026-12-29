'use strict'
/** Plan 635 - /api/v1/stock: counts as draft and final, on-hand, one unit rule, creator-or-owner. */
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
const STAFF2 = { userId: 'st2', name: 'עובד ב', businessId: 'b1', businessRole: 'staff' }
const OUTSIDER = { userId: 'out1', name: 'זר', businessId: 'b2', businessRole: 'owner' }
const NOW = Date.now()
const HOUR = 3_600_000

const post = (user, body) => request(app).post('/api/v1/stock/counts').set(as(user)).send(body)
const put = (user, id, body) => request(app).put(`/api/v1/stock/counts/${id}`).set(as(user)).send(body)
const finalize = (user, id) => request(app).post(`/api/v1/stock/counts/${id}/finalize`).set(as(user)).send({})
const list = (user, qs) => request(app).get(`/api/v1/stock/counts${qs}`).set(as(user))
const onHand = user => request(app).get('/api/v1/stock/on-hand').set(as(user))
const line = (productId, quantity, unit) => ({ productId, quantity, unit })
const body = (lines, countedAt = NOW - HOUR, extra = {}) => ({ countedAt, lines, ...extra })

async function product(id, businessId, extra = {}) {
  await testDb().collection('products').insertOne({
    _id: id, businessId, schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1,
    name: id, baseUnit: 'kg', purchaseOptions: [], ...extra,
  })
}

beforeEach(async () => {
  for (const c of ['stockCounts', 'stockAreas', 'products', 'taxonomyTerms']) await testDb().collection(c).deleteMany({})
  await product('flour', 'b1')
  await product('rice', 'b1')
  await product('other', 'b2')
})

describe('on-hand', () => {
  it('follows the newest final count; drafts do not change it', async () => {
    const a = await post(OWNER, body([line('flour', 4, 'kg')], NOW - 3 * HOUR))
    expect(a.status).toBe(201)
    expect(a.body.status).toBe('draft')
    expect(a.body.lines[0].baseQuantity).toBe(4)
    expect((await finalize(OWNER, a.body._id)).status).toBe(200)
    expect((await onHand(OWNER)).body).toEqual([{ productId: 'flour', baseQuantity: 4, countedAt: NOW - 3 * HOUR }])

    const draft = await post(OWNER, body([line('flour', 9, 'kg')], NOW - 2 * HOUR))
    expect((await onHand(OWNER)).body[0].baseQuantity).toBe(4)
    expect((await finalize(OWNER, draft.body._id)).status).toBe(200)
    expect((await onHand(OWNER)).body[0].baseQuantity).toBe(9)

    const c = await post(OWNER, body([line('rice', 2000, 'gram')], NOW - HOUR))
    await finalize(OWNER, c.body._id)
    const rows = (await onHand(OWNER)).body
    expect(rows).toEqual([
      { productId: 'flour', baseQuantity: 9, countedAt: NOW - 2 * HOUR },
      { productId: 'rice', baseQuantity: 2, countedAt: NOW - HOUR },
    ])
  })

  it('answers 401 with no token', async () => {
    expect((await request(app).get('/api/v1/stock/on-hand')).status).toBe(401)
  })
})

describe('POST /counts', () => {
  it('converts a counted box by the supplier it belongs to and keeps the supplier on the line', async () => {
    await product('salmon', 'b1', { purchaseOptions: [
      { unitSymbol: 'ארגז', conversionRate: 5, supplierIds: ['a'] },
      { unitSymbol: 'ארגז', conversionRate: 10, supplierIds: ['b'] },
    ] })
    const res = await post(OWNER, body([{ ...line('salmon', 2, 'ארגז'), supplierId: 'b' }]))
    expect(res.status).toBe(201)
    expect(res.body.lines[0]).toMatchObject({ unit: 'ארגז', supplierId: 'b', baseQuantity: 20 })
  })

  it('answers 400 UNIT_NOT_CONVERTIBLE with the line index and stores nothing', async () => {
    const res = await post(OWNER, body([line('flour', 1, 'kg'), line('rice', 1, 'liter')]))
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'UNIT_NOT_CONVERTIBLE', line: 1 })
    expect(await testDb().collection('stockCounts').countDocuments()).toBe(0)
  })

  it('answers 400 for a duplicate and an unknown product', async () => {
    expect((await post(OWNER, body([line('flour', 1, 'kg'), line('flour', 2, 'kg')]))).body).toEqual({ error: 'DUPLICATE_PRODUCT', line: 1 })
    expect((await post(OWNER, body([line('other', 1, 'kg')]))).body).toEqual({ error: 'UNKNOWN_PRODUCT', line: 0 })
  })

  it('answers 400 when the body carries a server-owned field', async () => {
    expect((await post(OWNER, body([line('flour', 1, 'kg')], NOW - HOUR, { baseQuantity: 1 }))).status).toBe(400)
    expect((await post(OWNER, body([line('flour', 1, 'kg')], NOW - HOUR, { status: 'final' }))).status).toBe(400)
  })

  it('uses a crate pack size and the business unit rate', async () => {
    await product('oil', 'b1', { baseUnit: 'liter', purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10, uom: 'liter' }] })
    const res = await post(OWNER, body([line('oil', 3, 'ארגז')]))
    expect(res.body.lines[0].baseQuantity).toBe(30)
  })

  it('answers 401 with no token', async () => {
    expect((await request(app).post('/api/v1/stock/counts').send(body([]))).status).toBe(401)
  })
})

describe('PUT and finalize', () => {
  it('lets staff edit and finalise his own draft', async () => {
    const d = await post(STAFF, body([line('flour', 1, 'kg')]))
    const upd = await put(STAFF, d.body._id, body([line('flour', 3, 'kg')]))
    expect(upd.status).toBe(200)
    expect(upd.body.lines[0].baseQuantity).toBe(3)
    expect((await finalize(STAFF, d.body._id)).status).toBe(200)
  })

  it('refuses staff on another member draft, lets the owner, hides it from another business', async () => {
    const d = await post(STAFF, body([line('flour', 1, 'kg')]))
    const a = await put(STAFF2, d.body._id, body([line('flour', 2, 'kg')]))
    expect(a.status).toBe(403)
    expect(a.body.error).toBe('FORBIDDEN')
    expect((await finalize(STAFF2, d.body._id)).status).toBe(403)
    expect((await put(OWNER, d.body._id, body([line('flour', 2, 'kg')]))).status).toBe(200)
    expect((await put(OUTSIDER, d.body._id, body([]))).status).toBe(404)
    expect((await finalize(OUTSIDER, d.body._id)).status).toBe(404)
    expect((await finalize(OWNER, d.body._id)).status).toBe(200)
  })

  it('answers 409 COUNT_FINAL on a final count', async () => {
    const d = await post(OWNER, body([line('flour', 1, 'kg')]))
    await finalize(OWNER, d.body._id)
    const p = await put(OWNER, d.body._id, body([line('flour', 2, 'kg')]))
    expect(p.status).toBe(409)
    expect(p.body).toEqual({ error: 'COUNT_FINAL' })
    expect((await finalize(OWNER, d.body._id)).body).toEqual({ error: 'COUNT_FINAL' })
  })

  it('answers 400 EMPTY_COUNT with no lines and 401 with no token', async () => {
    const d = await post(OWNER, body([]))
    expect(d.status).toBe(201)
    const f = await finalize(OWNER, d.body._id)
    expect(f.status).toBe(400)
    expect(f.body).toEqual({ error: 'EMPTY_COUNT' })
    expect((await request(app).post(`/api/v1/stock/counts/${d.body._id}/finalize`)).status).toBe(401)
  })

  it('removes the note when the body has none', async () => {
    const d = await post(OWNER, body([], NOW - HOUR, { note: 'hello' }))
    expect(d.body.note).toBe('hello')
    const upd = await put(OWNER, d.body._id, body([]))
    expect(upd.body.note).toBeUndefined()
  })
})

describe('GET /counts', () => {
  it('lists drafts newest first, only the business, and only final when asked', async () => {
    const a = await post(OWNER, body([line('flour', 1, 'kg')], NOW - 3 * HOUR))
    await post(OWNER, body([line('flour', 2, 'kg')], NOW - HOUR))
    const f = await post(OWNER, body([line('rice', 1, 'kg')], NOW - 2 * HOUR))
    await finalize(OWNER, f.body._id)
    await post(OUTSIDER, body([line('other', 1, 'kg')]))
    const drafts = (await list(STAFF, '?status=draft')).body
    expect(drafts.map(c => c.countedAt)).toEqual([NOW - HOUR, NOW - 3 * HOUR])
    expect(drafts[1]._id).toBe(a.body._id)
    expect(drafts[0].lines).toHaveLength(1)
    expect((await list(STAFF, '?status=final')).body.map(c => c._id)).toEqual([f.body._id])
    expect((await list(STAFF, '?status=draft&limit=1')).body).toHaveLength(1)
    // Plan 651: status=all lists drafts and finished counts together.
    const all = (await list(STAFF, '?status=all')).body
    expect(all.map(c => c.status).sort()).toEqual(['draft', 'draft', 'final'])
  })

  it('answers 400 BAD_STATUS and BAD_LIMIT', async () => {
    expect((await list(OWNER, '')).body).toEqual({ error: 'BAD_STATUS' })
    expect((await list(OWNER, '?status=draft&limit=101')).body).toEqual({ error: 'BAD_LIMIT' })
    expect((await list(OWNER, '?status=draft&limit=0')).body).toEqual({ error: 'BAD_LIMIT' })
  })
})

describe('the generic data API', () => {
  it('answers 405 USE_ROUTER on writes and lists the business counts on read', async () => {
    const d = await post(OWNER, body([line('flour', 1, 'kg')]))
    await post(OUTSIDER, body([line('other', 1, 'kg')]))
    const h = as(OWNER)
    const w1 = await request(app).post('/api/v1/data/stockCounts').set(h).send({ _id: 'x' })
    const w2 = await request(app).put(`/api/v1/data/stockCounts/${d.body._id}`).set(h).send({ status: 'final' })
    const w3 = await request(app).delete(`/api/v1/data/stockCounts/${d.body._id}`).set(h)
    for (const w of [w1, w2, w3]) {
      expect(w.status).toBe(405)
      expect(JSON.stringify(w.body)).toContain('USE_ROUTER')
    }
    const read = await request(app).get('/api/v1/data/stockCounts').set(h)
    expect(read.status).toBe(200)
    const items = Array.isArray(read.body) ? read.body : read.body.items ?? read.body.data
    expect(items.map(c => c._id)).toEqual([d.body._id])
  })
})

describe('plan 863: storage areas and the value of a count', () => {
  const price = (...prices) => ({ sources: prices.map((p, i) => ({ supplierId: `s${i}`, price: p })) })
  const area = (id, businessId, productIds, name = 'מקרר') =>
    testDb().collection('stockAreas').insertOne({
      _id: id, businessId, schemaVersion: 2, createdBy: 'own1', createdAt: 1, updatedAt: 1, name, productIds,
    })
  const data = (user, method, path = '') => request(app)[method](`/api/v1/data/stockAreas${path}`).set(as(user))

  beforeEach(async () => {
    await product('milk', 'b1', price(7, 5.557, 0))
    await product('salt', 'b1', price(3))
    await area('fridge', 'b1', ['milk', 'flour'])
    await area('theirs', 'b2', ['other'])
  })

  it('stores the area id and name on create and update; a PUT without areaId removes both', async () => {
    const d = await post(OWNER, body([line('milk', 1, 'kg')], NOW - HOUR, { areaId: 'fridge' }))
    expect(d.status).toBe(201)
    expect(d.body).toMatchObject({ areaId: 'fridge', areaName: 'מקרר' })
    const u = await put(OWNER, d.body._id, body([line('flour', 2, 'kg')], NOW - HOUR, { areaId: 'fridge' }))
    expect(u.body).toMatchObject({ areaId: 'fridge', areaName: 'מקרר' })
    const bare = await put(OWNER, d.body._id, body([line('flour', 2, 'kg')]))
    expect(bare.status).toBe(200)
    expect(bare.body.areaId).toBeUndefined()
    expect(bare.body.areaName).toBeUndefined()
  })

  it('answers 400 UNKNOWN_AREA for an unknown area and for another business area', async () => {
    for (const areaId of ['nope', 'theirs']) {
      const res = await post(OWNER, body([line('milk', 1, 'kg')], NOW - HOUR, { areaId }))
      expect(res.status).toBe(400)
      expect(res.body).toEqual({ error: 'UNKNOWN_AREA' })
    }
    expect(await testDb().collection('stockCounts').countDocuments()).toBe(0)
  })

  it('answers 400 LINE_OUTSIDE_AREA with the line position', async () => {
    const lines = [line('milk', 1, 'kg'), line('salt', 1, 'kg')]
    const res = await post(OWNER, body(lines, NOW - HOUR, { areaId: 'fridge' }))
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'LINE_OUTSIDE_AREA', line: 1 })
    const d = await post(OWNER, body([]))
    const upd = await put(OWNER, d.body._id, body(lines, NOW - HOUR, { areaId: 'fridge' }))
    expect(upd.body).toEqual({ error: 'LINE_OUTSIDE_AREA', line: 1 })
  })

  it('keeps a count without an area as before', async () => {
    const d = await post(OWNER, body([line('salt', 1, 'kg')]))
    expect(d.status).toBe(201)
    expect(d.body.areaId).toBeUndefined()
    expect(d.body.areaName).toBeUndefined()
  })

  it('stores line values and the total on finalize; a product with no price is left out and counted', async () => {
    const d = await post(OWNER, body([line('milk', 3, 'kg'), line('salt', 2, 'kg'), line('rice', 4, 'kg')]))
    expect(d.body.totalValue).toBeUndefined()
    const f = await finalize(OWNER, d.body._id)
    expect(f.status).toBe(200)
    expect(f.body.lines.map(l => l.value)).toEqual([16.67, 6, undefined])
    expect(f.body.totalValue).toBe(22.67)
    expect(f.body.unpricedLines).toBe(1)
    const stored = await testDb().collection('stockCounts').findOne({ _id: d.body._id })
    expect(stored.totalValue).toBe(22.67)
    expect('value' in stored.lines[2]).toBe(false)
    const mine = await list(OWNER, '?status=all')
    expect(mine.body[0].totalValue).toBe(22.67)
    expect(mine.body[0].lines[0].value).toBe(16.67)
  })

  it('stores a total of 0 when nothing is priced', async () => {
    const d = await post(OWNER, body([line('rice', 4, 'kg')]))
    const f = await finalize(OWNER, d.body._id)
    expect(f.body).toMatchObject({ totalValue: 0, unpricedLines: 1 })
  })

  it('never sends a value to staff: create, update, finalize and list', async () => {
    const d = await post(STAFF, body([line('milk', 1, 'kg')]))
    const upd = await put(STAFF, d.body._id, body([line('milk', 2, 'kg')]))
    const fin = await finalize(STAFF, d.body._id)
    expect(fin.status).toBe(200)
    const all = await list(STAFF, '?status=all')
    for (const count of [d.body, upd.body, fin.body, all.body[0]]) {
      expect(count.totalValue).toBeUndefined()
      expect(count.lines.some(l => 'value' in l)).toBe(false)
    }
    expect((await list(OWNER, '?status=all')).body[0].totalValue).toBe(11.11)
  })

  it('leaves on-hand as it was with final counts of two areas', async () => {
    await area('store', 'b1', ['salt'], 'מחסן')
    const a = await post(OWNER, body([line('milk', 3, 'kg')], NOW - 2 * HOUR, { areaId: 'fridge' }))
    await finalize(OWNER, a.body._id)
    const b = await post(OWNER, body([line('salt', 5, 'kg')], NOW - HOUR, { areaId: 'store' }))
    await finalize(OWNER, b.body._id)
    expect((await onHand(OWNER)).body).toEqual([
      { productId: 'milk', baseQuantity: 3, countedAt: NOW - 2 * HOUR },
      { productId: 'salt', baseQuantity: 5, countedAt: NOW - HOUR },
    ])
  })

  it('lets only the owner write areas through the generic API; staff read them', async () => {
    expect((await data(STAFF, 'post').send({ name: 'מקפיא', productIds: [] })).status).toBe(403)
    expect((await data(STAFF, 'put', '/fridge').send({ name: 'אחר' })).status).toBe(403)
    expect((await data(STAFF, 'delete', '/fridge')).status).toBe(403)
    const made = await data(OWNER, 'post').send({ name: 'מקפיא', productIds: ['milk'], cadence: 'weekly' })
    expect(made.status).toBe(201)
    const read = await data(STAFF, 'get')
    expect(read.status).toBe(200)
    expect(read.body.map(x => x.name).sort()).toEqual(['מקפיא', 'מקרר'].sort())
    expect(read.body.find(x => x.name === 'מקפיא').productIds).toEqual(['milk'])
  })

  it('removes the rhythm when the owner sends cadence null', async () => {
    await testDb().collection('stockAreas').updateOne({ _id: 'fridge' }, { $set: { cadence: 'weekly' } })
    const res = await data(OWNER, 'put', '/fridge').send({ name: 'מקרר', productIds: ['milk'], cadence: null })
    expect(res.status).toBe(200)
    expect(res.body.cadence).toBeUndefined()
  })
})

describe('finalize confirms the AI drafts of the count (plan 637)', () => {
  const drafts = () => testDb().collection('aiDrafts')
  const aiDraft = (...lines) => ({ lines, unmatched: [] })
  const seed = (_id, businessId, extra = {}) => drafts().insertOne({
    _id, businessId, userId: 'own1', feature: 'stock_extract', subject: { type: 'stockCount' }, input: { text: 't' },
    aiDraft: aiDraft(line('flour', 4, 'kg'), line('rice', 2, 'kg')), status: 'pending', at: 1, ...extra,
  })

  beforeEach(async () => {
    await drafts().deleteMany({})
  })

  it('confirms two pending drafts, each with its own keptRatio, and skips a confirmed one', async () => {
    await seed('d1', 'b1')
    await seed('d2', 'b1', { aiDraft: aiDraft(line('flour', 4, 'kg')) })
    await seed('d3', 'b1', { status: 'confirmed', confirmedAt: 7, keptRatio: 0.25 })
    const c = await post(OWNER, body([line('flour', 4, 'kg'), line('rice', 3, 'kg')], NOW - HOUR, {
      source: 'voice', draftIds: ['d1', 'd2', 'd3'],
    }))
    expect(c.status).toBe(201)
    const res = await finalize(OWNER, c.body._id)
    expect(res.status).toBe(200)
    const d1 = await drafts().findOne({ _id: 'd1' })
    const d2 = await drafts().findOne({ _id: 'd2' })
    const d3 = await drafts().findOne({ _id: 'd3' })
    expect(d1).toMatchObject({ status: 'confirmed', keptRatio: 0.5 })
    expect(d2).toMatchObject({ status: 'confirmed', keptRatio: 1 })
    expect(d1.saved.lines).toEqual([line('flour', 4, 'kg'), line('rice', 3, 'kg')])
    expect(d3).toMatchObject({ status: 'confirmed', confirmedAt: 7, keptRatio: 0.25 })
  })

  it('leaves a draft of another business pending and still answers 200', async () => {
    await seed('d1', 'b1')
    await seed('foreign', 'b2')
    const c = await post(OWNER, body([line('flour', 4, 'kg')], NOW - HOUR, { draftIds: ['foreign', 'nope', 'd1'] }))
    const res = await finalize(OWNER, c.body._id)
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('final')
    expect((await drafts().findOne({ _id: 'foreign' })).status).toBe('pending')
    expect((await drafts().findOne({ _id: 'd1' })).status).toBe('confirmed')
  })
})
