'use strict'
/** Plan 864: daily dish sales and the POS import: business scope, replace-not-add, closed months, limits, roles, module gate. */
process.env.SALES_IMPORT_LIMIT_MAX = '30'
const fs = require('fs')
const path = require('path')
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const OWNER_OFF = { userId: 'own3', name: 'owner3', businessId: 'b3', businessRole: 'owner' }
const LIMITED = { userId: 'lim1', name: 'limited', businessId: 'b1', businessRole: 'owner' }
const CONSULTANT = { userId: 'cons1', name: 'cons', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'bHome', acting: 'consultant' }
const URL = '/api/v1/sales-days'
const imp = (days, who = OWNER) => request(app).post(`${URL}/import`).set(as(who)).send({ days })
const get = (p, who = OWNER) => request(app).get(`${URL}${p}`).set(as(who))

const dish = (_id, businessId, name, extra = {}) => ({ _id, schemaVersion: 2, businessId, createdBy: 'x', createdAt: 1, updatedAt: 1, name, ...extra })

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b3', name: 'three', ownerId: 'own3', createdAt: 1, modules: ['events'] },
    { _id: 'bHome', name: 'home', ownerId: 'cons1', createdAt: 1 },
  ])
  await db('businessAccess').insertOne({ _id: 'g1', userId: 'cons1', businessId: 'b1', role: 'consultant', grantedBy: 'x', grantedByName: 'x', grantedAt: 1 })
  await db('menuDishes').insertMany([
    dish('d1', 'b1', 'Shakshuka'),
    dish('d2', 'b1', 'Burger'),
    dish('dx', 'b2', 'Other business dish'),
    dish('dgone', 'b1', 'Gone', { deletedAt: 5 }),
  ])
  clearModuleCache()
})

describe('import', () => {
  it('writes one document per date with only the caller\'s dishes, stamped import', async () => {
    const res = await imp([
      { date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 4, netSales: 200.5 }] },
      { date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 2.5 }, { menuDishId: 'd2', sold: 1 }] },
    ])
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ saved: 2, unchanged: 0 })
    const docs = await db('dishSalesDays').find({ businessId: 'b1' }).sort({ date: 1 }).toArray()
    expect(docs.map(d => [d.date, d.month, d.rows.length])).toEqual([['2026-10-30', '2026-10', 1], ['2026-10-31', '2026-10', 2]])
    expect(docs[0].rows[0]).toEqual({ menuDishId: 'd1', nameSnapshot: 'Shakshuka', sold: 4, netSales: 200.5, source: 'import' })
    expect(await db('dishSalesDays').countDocuments({ businessId: { $ne: 'b1' } })).toBe(0)
  })

  it('the same file twice gives the same totals (replace, never add)', async () => {
    const days = [{ date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 5, netSales: 100 }] }]
    await imp(days)
    const again = await imp(days)
    expect(again.body).toEqual({ saved: 0, unchanged: 1 })
    const totals = await get('/month-totals?month=2026-10')
    expect(totals.body).toEqual({ month: '2026-10', dishes: [{ menuDishId: 'd1', sold: 5, netSales: 100 }] })
  })

  it('replaces a told dish and keeps a dish it was not told about', async () => {
    await imp([{ date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 5 }, { menuDishId: 'd2', sold: 3 }] }])
    const res = await imp([{ date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 7 }] }])
    expect(res.body).toEqual({ saved: 1, unchanged: 0 })
    const doc = await db('dishSalesDays').findOne({ date: '2026-10-31' })
    expect(Object.fromEntries(doc.rows.map(r => [r.menuDishId, r.sold]))).toEqual({ d1: 7, d2: 3 })
  })

  it('a dish of another business, or a deleted one, answers 400 UNKNOWN_DISH and writes nothing', async () => {
    for (const id of ['dx', 'dgone', 'nope']) {
      const res = await imp([{ date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 1 }] }, { date: '2026-10-31', rows: [{ menuDishId: id, sold: 1 }] }])
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('UNKNOWN_DISH')
    }
    expect(await db('dishSalesDays').countDocuments({})).toBe(0)
  })

  it('refuses a future date, a date before 2020, an impossible date and a repeated date with 400', async () => {
    const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
    for (const date of [future, '2019-12-31', '2026-02-31']) {
      const res = await imp([{ date, rows: [{ menuDishId: 'd1', sold: 1 }] }])
      expect(res.status).toBe(400)
    }
    const dup = await imp([{ date: '2026-10-30', rows: [] }, { date: '2026-10-30', rows: [] }])
    expect(dup.status).toBe(400)
    expect(await db('dishSalesDays').countDocuments({})).toBe(0)
  })

  it('a date in a closed month answers 409 MONTH_CLOSED and no day of the request is written', async () => {
    await db('dishSalesMonths').insertOne({ _id: 'm1', schemaVersion: 2, businessId: 'b1', createdBy: 'x', createdAt: 1, updatedAt: 1, month: '2026-10', rows: [], closedAt: 10, closedBy: 'own1' })
    const res = await imp([{ date: '2026-09-30', rows: [{ menuDishId: 'd1', sold: 1 }] }, { date: '2026-10-01', rows: [{ menuDishId: 'd1', sold: 1 }] }])
    expect(res.status).toBe(409)
    expect(res.body.error).toBe('MONTH_CLOSED')
    expect(await db('dishSalesDays').countDocuments({})).toBe(0)
  })

  it('an open month document does not block the import', async () => {
    await db('dishSalesMonths').insertOne({ _id: 'm1', schemaVersion: 2, businessId: 'b1', createdBy: 'x', createdAt: 1, updatedAt: 1, month: '2026-10', rows: [] })
    expect((await imp([{ date: '2026-10-01', rows: [{ menuDishId: 'd1', sold: 1 }] }])).status).toBe(200)
  })

  it('more than 3,100 lines answers 400 TOO_MANY_ROWS', async () => {
    const rows = Array.from({ length: 101 }, () => ({ menuDishId: 'd1', sold: 1 }))
    const days = Array.from({ length: 31 }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}`, rows }))
    const res = await imp(days)
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'TOO_MANY_ROWS', max: 3100 })
    expect(await db('dishSalesDays').countDocuments({})).toBe(0)
  })

  it('a body without days answers 400', async () => {
    expect((await request(app).post(`${URL}/import`).set(as(OWNER)).send({})).status).toBe(400)
  })

  it('a consultant may import; staff get 403; a business without the module gets 403', async () => {
    const days = [{ date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 1 }] }]
    expect((await imp(days, CONSULTANT)).status).toBe(200)
    expect((await imp(days, STAFF)).status).toBe(403)
    expect((await imp(days, OWNER_OFF)).status).toBe(403)
  })

  it('the limiter answers 429 after its budget', async () => {
    let last
    for (let i = 0; i < 31; i += 1) last = await imp([{ date: '2026-10-30', rows: [] }], LIMITED)
    expect(last.status).toBe(429)
  })
})

describe('reads', () => {
  beforeEach(async () => {
    await imp([
      { date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 4, netSales: 80 }] },
      { date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 2.5, netSales: 50 }, { menuDishId: 'd2', sold: 1 }] },
      { date: '2026-11-01', rows: [{ menuDishId: 'd1', sold: 9 }] },
    ])
  })

  it('lists one month\'s days only, and sums per dish', async () => {
    const list = await get('?month=2026-10')
    expect(list.status).toBe(200)
    expect(list.body.days.map(d => d.date)).toEqual(['2026-10-30', '2026-10-31'])
    const totals = await get('/month-totals?month=2026-10')
    expect(totals.body.month).toBe('2026-10')
    expect([...totals.body.dishes].sort((a, b) => a.menuDishId.localeCompare(b.menuDishId))).toEqual([
      { menuDishId: 'd1', sold: 6.5, netSales: 130 },
      { menuDishId: 'd2', sold: 1, netSales: 0 },
    ])
  })

  it('never shows another business\'s days', async () => {
    await db('dishSalesDays').insertOne({ _id: 'x1', schemaVersion: 2, businessId: 'b2', createdBy: 'o', createdAt: 1, updatedAt: 1, date: '2026-10-30', month: '2026-10', rows: [] })
    expect((await get('?month=2026-10')).body.days.every(d => d.businessId === 'b1')).toBe(true)
  })

  it('a consultant reads, staff get 403, a bad month answers 400', async () => {
    expect((await get('?month=2026-10', CONSULTANT)).status).toBe(200)
    expect((await get('?month=2026-10', STAFF)).status).toBe(403)
    expect((await get('/month-totals?month=2026-10', STAFF)).status).toBe(403)
    expect((await get('?month=2026-13')).status).toBe(400)
    expect((await get('/month-totals')).status).toBe(400)
  })
})

describe('usage for the stock variance page (plan 867)', () => {
  beforeEach(async () => {
    await db('menuDishes').updateOne({ _id: 'd1' }, { $set: { costSource: 'recipe', recipeId: 'r1', priceWithVat: 48 } })
    await db('menuDishes').updateOne({ _id: 'd2' }, { $set: { costSource: 'product', productId: 'p1', productAmount: 2, productUnit: 'gram', priceWithVat: 12 } })
    await db('menuDishes').insertOne(dish('d3', 'b1', 'Never sold', { costSource: 'typed', typedCost: 9 }))
    await imp([
      { date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 4, netSales: 80 }, { menuDishId: 'd2', sold: 1, netSales: 12 }] },
      { date: '2026-11-01', rows: [{ menuDishId: 'd1', sold: 9 }] },
    ])
  })

  it('gives staff the sold quantities and the recipe links of the month, and nothing about money', async () => {
    const res = await get('/usage?month=2026-10', STAFF)
    expect(res.status).toBe(200)
    expect(res.body.days).toEqual([{ date: '2026-10-30', rows: [
      { menuDishId: 'd1', nameSnapshot: 'Shakshuka', sold: 4 },
      { menuDishId: 'd2', nameSnapshot: 'Burger', sold: 1 },
    ] }])
    expect([...res.body.dishes].sort((a, b) => a._id.localeCompare(b._id))).toEqual([
      { _id: 'd1', costSource: 'recipe', recipeId: 'r1' },
      { _id: 'd2', costSource: 'product', productId: 'p1', productAmount: 2, productUnit: 'gram' },
    ])
    expect(JSON.stringify(res.body)).not.toMatch(/netSales|price|typedCost/i)
  })

  it('gives staff the components of a dish built from components, and still no money', async () => {
    const components = [{ kind: 'recipe', id: 'r1', amount: 1, unit: 'portion' }, { kind: 'product', id: 'p1', amount: 20, unit: 'gram' }]
    await db('menuDishes').updateOne({ _id: 'd1' }, { $set: { costSource: 'components', components }, $unset: { recipeId: '' } })
    const res = await get('/usage?month=2026-10', STAFF)
    expect(res.status).toBe(200)
    expect(res.body.dishes.find(d => d._id === 'd1')).toEqual({ _id: 'd1', costSource: 'components', components })
    expect(JSON.stringify(res.body)).not.toMatch(/netSales|price|typedCost/i)
  })

  it('answers the owner and the consultant too', async () => {
    expect((await get('/usage?month=2026-10')).status).toBe(200)
    expect((await get('/usage?month=2026-10', CONSULTANT)).status).toBe(200)
  })

  it('never shows another business\'s days or dishes', async () => {
    await db('dishSalesDays').insertOne({ _id: 'x2', schemaVersion: 2, businessId: 'b2', createdBy: 'o', createdAt: 1, updatedAt: 1, date: '2026-10-29', month: '2026-10', rows: [{ menuDishId: 'dx', nameSnapshot: 'Other business dish', sold: 3, source: 'import' }] })
    const res = await get('/usage?month=2026-10', STAFF)
    expect(res.body.days.map(d => d.date)).toEqual(['2026-10-30'])
    expect(res.body.dishes.map(d => d._id)).not.toContain('dx')
  })

  it('refuses no token, an unknown role, a business without the module and a bad month', async () => {
    expect((await request(app).get(`${URL}/usage?month=2026-10`)).status).toBe(401)
    expect((await get('/usage?month=2026-10', { userId: 'nr1', name: 'norole', businessId: 'b1', businessRole: 'guest' })).status).toBe(403)
    expect((await get('/usage?month=2026-10', OWNER_OFF)).status).toBe(403)
    expect((await get('/usage?month=2026-13', STAFF)).status).toBe(400)
  })
})

describe('logs', () => {
  it('no log call of the router carries a dish name or an amount', () => {
    const source = fs.readFileSync(path.join(__dirname, '../routes/sales-days.js'), 'utf8')
    const calls = source.match(/req\.log\.\w+\(\{[^}]*\}\)/g) ?? []
    expect(calls.length).toBeGreaterThan(0)
    for (const call of calls) expect(call).not.toMatch(/name|sold|netSales|rows|names/i)
  })
})
