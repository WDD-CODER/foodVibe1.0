'use strict'
/** Plan 849 — POST /api/v1/customer-import/suppliers and /clients: bulk add from a customer's file. */

const request = require('supertest')

process.env.CUSTOMER_IMPORT_LIMIT_MAX = '40'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { supplierBody, stored } = require('./helpers/v2-docs')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner1', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff1', businessId: 'b1', businessRole: 'staff' }
const OWNER_NO_MODULES = { userId: 'own3', name: 'owner3', businessId: 'b3', businessRole: 'owner' }
const col = name => testDb().collection(name)

const suppliers = (rows, user = OWNER) => request(app).post('/api/v1/customer-import/suppliers').set(as(user)).send({ rows })
const clients = (rows, user = OWNER) => request(app).post('/api/v1/customer-import/clients').set(as(user)).send({ rows })

beforeEach(async () => {
  const db = testDb()
  for (const c of await db.listCollections().toArray()) if (c.type === 'collection') await db.collection(c.name).deleteMany({})
  await db.collection('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1 },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1 },
    { _id: 'b3', name: 'three', ownerId: 'own3', createdAt: 1, modules: [] },
  ])
  await db.collection('suppliers').insertMany([
    stored(supplierBody({ nameHebrew: 'ספק קיים' }), { _id: 'supA', userId: 'own1', businessId: 'b1' }),
    stored(supplierBody({ nameHebrew: 'ספק זר' }), { _id: 'supX', userId: 'own2', businessId: 'b2' }),
  ])
})

describe('POST /suppliers', () => {
  it('creates new names, skips an existing one as duplicate and an empty one as invalid', async () => {
    const res = await suppliers([
      { name: 'ספק חדש', phone: '03-1234567', contactPerson: 'דני', taxId: '123456789', minOrderMov: 200, leadTimeDays: 2 },
      { name: '  ספק   קיים ' },
      { name: '   ' },
      { name: 'ספק חדש' },
    ])
    expect(res.status).toBe(200)
    expect(res.body.created).toBe(1)
    expect(res.body.skippedRows).toEqual([
      { name: 'ספק קיים', reason: 'duplicate' },
      { name: '', reason: 'invalid' },
      { name: 'ספק חדש', reason: 'duplicate' },
    ])
    const made = await col('suppliers').findOne({ nameHebrew: 'ספק חדש' })
    expect(made).toMatchObject({ businessId: 'b1', deliveryDays: [], minOrderMov: 200, leadTimeDays: 2, taxId: '123456789', phone: '03-1234567' })
    expect(await col('suppliers').countDocuments({ businessId: 'b1' })).toBe(2)
  })

  it('defaults the numbers to 0 and drops a bad tax id but still creates the row', async () => {
    const res = await suppliers([{ name: 'ספק ב', taxId: '12-3' }])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ created: 1, skipped: 0, skippedRows: [{ name: 'ספק ב', reason: 'bad_tax_id' }] })
    const made = await col('suppliers').findOne({ nameHebrew: 'ספק ב' })
    expect(made).toMatchObject({ minOrderMov: 0, leadTimeDays: 0 })
    expect(made.taxId).toBeUndefined()
  })

  it('caps a very long name at 100 characters instead of refusing the row', async () => {
    const res = await suppliers([{ name: 'ש'.repeat(500) }])
    expect(res.body.created).toBe(1)
    expect(await col('suppliers').countDocuments({ businessId: 'b1', nameHebrew: 'ש'.repeat(100) })).toBe(1)
  })

  it('never reads or writes another business: the same name in b2 does not block b1', async () => {
    const res = await suppliers([{ name: 'ספק זר' }])
    expect(res.body.created).toBe(1)
    expect(await col('suppliers').countDocuments({ businessId: 'b2' })).toBe(1)
    expect(await col('suppliers').countDocuments({ businessId: 'b1', nameHebrew: 'ספק זר' })).toBe(1)
  })

  it('answers 400 for a body without rows and 400 TOO_MANY_ROWS above 200', async () => {
    const none = await request(app).post('/api/v1/customer-import/suppliers').set(as(OWNER)).send({})
    expect(none.status).toBe(400)
    const many = await suppliers(Array.from({ length: 201 }, (_, i) => ({ name: `ספק ${i}` })))
    expect(many.status).toBe(400)
    expect(many.body).toMatchObject({ error: 'TOO_MANY_ROWS', max: 200 })
    expect(await col('suppliers').countDocuments({ businessId: 'b1' })).toBe(1)
  })

  it('refuses staff with 403', async () => {
    const res = await suppliers([{ name: 'ספק חדש' }], STAFF)
    expect(res.status).toBe(403)
    expect(await col('suppliers').countDocuments({ businessId: 'b1' })).toBe(1)
  })

  it('refuses a request without a token', async () => {
    const res = await request(app).post('/api/v1/customer-import/suppliers').send({ rows: [] })
    expect(res.status).toBe(401)
  })
})

describe('POST /clients', () => {
  it('creates a client by phone and sets email, company and notes on it', async () => {
    const res = await clients([{ name: 'דנה', phone: '052-123 4567', email: 'd@x.com', companyName: 'חברה', notes: 'הערה' }])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ created: 1, skipped: 0 })
    const made = await col('clients').findOne({ businessId: 'b1' })
    expect(made).toMatchObject({ name: 'דנה', source: 'manual', email: 'd@x.com', companyName: 'חברה', notes: 'הערה' })
  })

  it('reports a phone held by a live client as existing and does not change it', async () => {
    await clients([{ name: 'דנה', phone: '052-123 4567' }])
    const res = await clients([{ name: 'שם אחר', phone: '+972 52 123 4567', email: 'new@x.com' }])
    expect(res.body).toMatchObject({ created: 0, skipped: 1, skippedRows: [{ name: 'שם אחר', reason: 'existing' }] })
    const made = await col('clients').find({ businessId: 'b1' }).toArray()
    expect(made).toHaveLength(1)
    expect(made[0].name).toBe('דנה')
    expect(made[0].email).toBeUndefined()
  })

  it('reports a bad phone as invalid', async () => {
    const res = await clients([{ name: 'דנה', phone: 'abc' }, { name: 'ללא', phone: '' }])
    expect(res.body).toMatchObject({ created: 0, skipped: 2 })
    expect(res.body.skippedRows.map(r => r.reason)).toEqual(['invalid', 'invalid'])
  })

  it('does not see the same phone in another business', async () => {
    await clients([{ name: 'דנה', phone: '052-123 4567' }], { ...OWNER, businessId: 'b2' })
    const res = await clients([{ name: 'דנה', phone: '052-123 4567' }])
    expect(res.body.created).toBe(1)
    expect(await col('clients').countDocuments({ businessId: 'b1' })).toBe(1)
    expect(await col('clients').countDocuments({ businessId: 'b2' })).toBe(1)
  })

  it('answers 403 for a business without the events and front-desk modules', async () => {
    const res = await clients([{ name: 'דנה', phone: '052-123 4567' }], OWNER_NO_MODULES)
    expect(res.status).toBe(403)
    expect(await col('clients').countDocuments()).toBe(0)
  })

  it('refuses staff with 403 and caps rows at 200', async () => {
    expect((await clients([{ name: 'דנה', phone: '052-123 4567' }], STAFF)).status).toBe(403)
    const many = await clients(Array.from({ length: 201 }, (_, i) => ({ name: `n${i}`, phone: '052-123 4567' })))
    expect(many.status).toBe(400)
    expect(many.body.error).toBe('TOO_MANY_ROWS')
  })
})

describe('the limiter', () => {
  it('answers 429 after its budget of requests per user', async () => {
    const user = { userId: 'own9', name: 'o9', businessId: 'b1', businessRole: 'owner' }
    let last = 200
    for (let i = 0; i < 41; i += 1) last = (await suppliers([], user)).status
    expect(last).toBe(429)
  })
})
