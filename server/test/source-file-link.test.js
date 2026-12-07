'use strict'
/** Plan 885: keeping an uploaded file, linking it to what it created, and who may open it. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { setFileStoreForTests, createMemoryFileStore } = require('../services/file-store')
const { clearModuleCache } = require('../middleware/require-module')
const { resetRetentionThrottle } = require('../jobs/retention')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const OTHER = { userId: 'own2', name: 'other', businessId: 'b2', businessRole: 'owner' }
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const DATA = Buffer.from('a,b\n1,2\n').toString('base64')

let store
beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['dish_analysis', 'events'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['dish_analysis', 'events'] },
  ])
  await db('menuDishes').insertOne({ _id: 'd1', schemaVersion: 2, businessId: 'b1', createdBy: 'x', createdAt: 1, updatedAt: 1, name: 'Burger' })
  clearModuleCache()
  resetRetentionThrottle()
  store = createMemoryFileStore()
  setFileStoreForTests(store)
})
afterEach(() => setFileStoreForTests(null))

const upload = (purpose, mimeType = 'text/csv', who = OWNER, base64 = DATA) =>
  request(app).post('/api/v1/files').set(as(who)).send({ purpose, name: 'list.csv', mimeType, base64 })
const idOf = async (purpose, who = OWNER) => (await upload(purpose, 'text/csv', who)).body.fileId
const open = (id, who) => request(app).get(`/api/v1/files/${id}`).set(as(who))
const access = (id, who) => request(app).get(`/api/v1/files/${id}/access`).set(as(who))

describe('POST /api/v1/files', () => {
  it('keeps a CSV, an XLSX and a JPEG and answers a file id', async () => {
    for (const [purpose, mime, resourceType] of [['prices', 'text/csv', 'raw'], ['sales', XLSX, 'raw'], ['product-photo', 'image/jpeg', 'image']]) {
      const res = await upload(purpose, mime)
      expect(res.status).toBe(200)
      const doc = await db('storedFiles').findOne({ _id: res.body.fileId })
      expect(doc).toMatchObject({ businessId: 'b1', kind: 'source', purpose, name: 'list.csv', mimeType: mime, resourceType })
      expect(doc.deleteAfter).toBeUndefined()
    }
    expect([...store.files.keys()].filter(k => k.endsWith('.csv') || k.endsWith('.xlsx'))).toHaveLength(2)
  })

  it('a too-large or wrong-type file, or storage off, answers calmly and stores nothing', async () => {
    const large = await upload('prices', 'text/csv', OWNER, 'A'.repeat(1_800_004))
    expect([large.status, large.body]).toEqual([200, { fileId: null, reason: 'FILE_TOO_LARGE' }])
    const wrong = await upload('prices', 'application/zip')
    expect([wrong.status, wrong.body]).toEqual([200, { fileId: null, reason: 'BAD_MIME' }])
    store.failNextUpload = true
    expect((await upload('prices')).body).toEqual({ fileId: null, reason: 'UPLOAD_FAILED' })
    setFileStoreForTests(null)
    for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) delete process.env[k]
    expect((await upload('prices')).body).toEqual({ fileId: null, reason: 'FILE_STORE_OFF' })
    expect(await db('storedFiles').countDocuments()).toBe(0)
  })

  it('refuses an unknown purpose, and a money file from staff', async () => {
    expect((await upload('other')).status).toBe(400)
    expect((await upload('prices', 'text/csv', STAFF)).status).toBe(403)
    expect((await upload('recipe-photo', 'image/png', STAFF)).body.fileId).toBeTruthy()
    expect(await db('storedFiles').countDocuments()).toBe(1)
  })
})

describe('opening', () => {
  it('the owner opens a price list; staff get 403 for it and 200 for a recipe photo; another business 404', async () => {
    const prices = await idOf('prices')
    const photo = (await upload('recipe-photo', 'image/png')).body.fileId
    expect((await open(prices, OWNER)).status).toBe(200)
    expect((await open(prices, STAFF)).status).toBe(403)
    expect((await open(photo, STAFF)).status).toBe(200)
    expect((await open(prices, OTHER)).status).toBe(404)
    expect((await access(prices, STAFF)).body).toEqual({ openable: false })
    expect((await access(photo, STAFF)).body).toEqual({ openable: true, name: 'list.csv' })
    expect((await access(prices, OWNER)).body).toEqual({ openable: true, name: 'list.csv' })
    expect((await access(prices, OTHER)).body).toEqual({ openable: false })
  })
})

describe('linking', () => {
  const row = name => ({ name, baseUnit: 'kg', price: 5, category: null, purchaseUnit: null, purchaseQty: null })
  const apply = (rows, sourceFileId) => request(app).post('/api/v1/product-import/apply').set(as(OWNER)).send({ supplierId: null, rows, sourceFileId })

  it('apply stamps only the products it creates', async () => {
    const first = await idOf('prices')
    await apply([row('קמח')], first)
    const second = await idOf('prices')
    const res = await apply([{ ...row('קמח'), price: 7 }, row('סוכר')], second)
    expect(res.body).toMatchObject({ created: 1, updated: 1 })
    const products = Object.fromEntries((await db('products').find().toArray()).map(p => [p.nameHebrew, p.sourceFileId]))
    expect(products).toEqual({ 'קמח': first, 'סוכר': second })
  })

  it('a file of another business, or of another purpose, is never stamped', async () => {
    await apply([row('קמח')], await idOf('prices', OTHER))
    await apply([row('סוכר')], await idOf('sales'))
    expect(await db('products').countDocuments()).toBe(2)
    expect(await db('products').countDocuments({ sourceFileId: { $exists: true } })).toBe(0)
  })

  it('stamps the suppliers and the clients a file created', async () => {
    const suppliers = await idOf('suppliers')
    await request(app).post('/api/v1/customer-import/suppliers').set(as(OWNER)).send({ rows: [{ name: 'ירקן' }], sourceFileId: suppliers })
    expect((await db('suppliers').findOne({ nameHebrew: 'ירקן' })).sourceFileId).toBe(suppliers)
    const clients = await idOf('clients')
    const body = { rows: [{ name: 'דנה', phone: '052-1234567' }], sourceFileId: clients }
    await request(app).post('/api/v1/customer-import/clients').set(as(OWNER)).send(body)
    await request(app).post('/api/v1/customer-import/clients').set(as(OWNER)).send({ ...body, sourceFileId: await idOf('clients') })
    expect((await db('clients').find().toArray()).map(c => c.sourceFileId)).toEqual([clients])
  })

  it('stamps every sales day of the request; a day saved without a file loses the link', async () => {
    const days = [
      { date: '2026-10-30', rows: [{ menuDishId: 'd1', sold: 4 }] },
      { date: '2026-10-31', rows: [{ menuDishId: 'd1', sold: 2 }] },
    ]
    const imp = body => request(app).post('/api/v1/sales-days/import').set(as(OWNER)).send(body)
    const fileId = await idOf('sales')
    expect((await imp({ days, sourceFileId: fileId })).body).toEqual({ saved: 2, unchanged: 0 })
    expect((await db('dishSalesDays').find().toArray()).map(d => d.sourceFileId)).toEqual([fileId, fileId])
    await imp({ days: [days[0]] })
    const after = await db('dishSalesDays').find().sort({ date: 1 }).toArray()
    expect(after.map(d => d.sourceFileId)).toEqual([undefined, fileId])
  })

  it('a spoken stock count takes the recording of its drafts, only from its own business', async () => {
    const voice = (_id, businessId) => ({ _id, businessId, kind: 'voice' })
    await db('storedFiles').insertMany([voice('v1', 'b1'), voice('vx', 'b2')])
    await db('aiDrafts').insertMany([
      { _id: 'dr1', businessId: 'b1', input: { fileId: 'v1' } },
      { _id: 'dr2', businessId: 'b1', input: { fileId: 'vx' } },
    ])
    const count = draftIds => request(app).post('/api/v1/stock/counts').set(as(OWNER)).send({ countedAt: Date.now(), source: 'voice', draftIds, lines: [] })
    const own = await count(['dr1', 'dr2'])
    expect(own.status).toBe(201)
    expect(own.body.sourceFileId).toBe('v1')
    expect((await count(['dr2'])).body.sourceFileId).toBeUndefined()
  })
})

describe('push-to-master', () => {
  it('never copies the file link onto the shared item', async () => {
    const ADMIN = { ...OWNER, role: 'admin', isPlatformAdmin: true }
    const fileId = await idOf('product-photo')
    const body = {
      nameHebrew: 'בזיליקום', baseUnit: 'kg', sources: [], purchaseOptions: [], categories: [], yieldFactor: 1,
      allergens: [], minStockLevel: 0, expiryDaysDefault: 0, sourceFileId: fileId,
    }
    const created = await request(app).post('/api/v1/data/products').set(as(ADMIN)).send(body)
    expect(created.body.sourceFileId).toBe(fileId)
    const push = await request(app).put(`/api/v1/data/products/${created.body._id}/push-to-master`).set(as(ADMIN))
    expect(push.status).toBe(200)
    const master = await db('products').findOne({ businessId: '__master__' })
    expect(master.nameHebrew).toBe('בזיליקום')
    expect(master.sourceFileId).toBeUndefined()
  })
})
