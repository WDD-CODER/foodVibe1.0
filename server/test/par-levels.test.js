'use strict'
/** Plan 858 - par levels (daily targets) and recipe shelf life through the generic data routes. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { productBody, recipeBody, stored } = require('./helpers/v2-docs')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  const db = testDb()
  for (const c of ['products', 'recipes', 'activity_log']) {
    await db.collection(c).deleteMany({})
  }
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', businessId: 'b1', businessRole: 'staff' }
const url = (type, id = '') => `/api/v1/data/${type}${id ? '/' + id : ''}`
const week = (...over) => {
  const w = [null, null, null, null, null, null, null]
  over.forEach(([i, v]) => { w[i] = v })
  return w
}

async function seed(type, body, _id, createdBy) {
  const doc = stored(body, { _id, userId: createdBy, businessId: 'b1', createdBy, _masterId: _id, _userModified: false })
  await testDb().collection(type).insertOne(doc)
  return doc
}
const raw = (type, _id) => testDb().collection(type).findOne({ _id })

describe('par levels', () => {
  it('a product accepts a par with a base and a weekday list and returns it', async () => {
    const par = { base: 3, byWeekday: week([5, 5]) }
    const created = await request(app).post(url('products')).set(as(OWNER)).send(productBody({ par }))
    expect(created.status).toBe(201)
    expect(created.body.par).toEqual(par)
    const got = await request(app).get(url('products')).set(as(OWNER))
    expect(got.body.find(d => d._id === created.body._id).par).toEqual(par)
  })

  it('a recipe accepts a par and a shelf life and returns them', async () => {
    const par = { base: 5, byWeekday: week([5, 8]) }
    const created = await request(app).post(url('recipes')).set(as(OWNER)).send(recipeBody({ par, shelfLifeDays: 3 }))
    expect(created.status).toBe(201)
    expect(created.body.par).toEqual(par)
    expect(created.body.shelfLifeDays).toBe(3)
  })

  it('a weekday override is cleared by sending null and stays cleared', async () => {
    await seed('products', productBody({ par: { base: 3, byWeekday: week([5, 5]) } }), 'p1', 'own1')
    const put = await request(app).put(url('products', 'p1')).set(as(OWNER)).send({ par: { base: 3, byWeekday: week() } })
    expect(put.status).toBe(200)
    expect((await raw('products', 'p1')).par).toEqual({ base: 3, byWeekday: week() })
    await request(app).put(url('products', 'p1')).set(as(OWNER)).send({ nameHebrew: 'שם אחר' })
    expect((await raw('products', 'p1')).par.byWeekday[5]).toBeNull()
  })

  it('a negative par is refused with 400', async () => {
    const res = await request(app).post(url('products')).set(as(OWNER)).send(productBody({ par: { base: -1 } }))
    expect(res.status).toBe(400)
  })

  it('a weekday list that is not seven long is refused with 400', async () => {
    const res = await request(app).post(url('recipes')).set(as(OWNER)).send(recipeBody({ par: { base: 1, byWeekday: [1, 2, 3] } }))
    expect(res.status).toBe(400)
  })

  it('a shelf life of 400 days is refused with 400', async () => {
    const res = await request(app).post(url('recipes')).set(as(OWNER)).send(recipeBody({ shelfLifeDays: 400 }))
    expect(res.status).toBe(400)
  })

  it('staff may not change a par on a product the owner created', async () => {
    await seed('products', productBody(), 'p-own', 'own1')
    const res = await request(app).put(url('products', 'p-own')).set(as(STAFF)).send({ par: { base: 9 } })
    expect(res.status).toBe(403)
    expect((await raw('products', 'p-own')).par).toBeUndefined()
  })
})
