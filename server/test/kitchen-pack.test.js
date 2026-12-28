'use strict'
/** ADR 0041 — a kitchen file becomes one ready business: whole or not at all, never twice, its costs those of the file. */

process.env.KITCHEN_WRITE_LIMIT_MAX = '1000' // read once, when the route file loads
const crypto = require('crypto')
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { captureLogs } = require('./helpers/log-capture')
const { KITCHEN_PACK } = require('../generated/schemas/testing/kitchen-pack-fixture')
const { parseV2 } = require('../utils/schema-check')

let app
let logs
beforeAll(async () => {
  app = await buildTestApp()
  logs = captureLogs()
}, 60000)
afterAll(async () => { await teardownTestApp() })

const URL = '/api/v1/admin/kitchens'
const ADMIN = { userId: 'boss', name: 'boss', role: 'admin', businessId: 'bBoss', businessRole: 'owner', isPlatformAdmin: true }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const c = name => testDb().collection(name)
const load = (pack = KITCHEN_PACK, user = ADMIN) => request(app).post(URL).set(as(user)).send(pack)
const clone = () => structuredClone(KITCHEN_PACK)

const MASTER = { schemaVersion: 2, userId: '__master__', businessId: '__master__', createdBy: '__master__', createdAt: 1, updatedAt: 1 }
const masterProduct = (_id, nameHebrew, baseUnit, over = {}) => ({
  ...MASTER, _id, nameHebrew, baseUnit, sources: [{ supplierId: 'mSup', price: 99 }], purchaseOptions: [], categories: ['dry'],
  yieldFactor: 1, allergens: ['gluten'], minStockLevel: 0, expiryDaysDefault: 0, ...over,
})
const term = (kind, key, sortOrder = 0) => ({ ...MASTER, _id: `t-${kind}-${key}`, kind, key, sortOrder })

beforeEach(async () => {
  vi.restoreAllMocks()
  const db = testDb()
  for (const col of await db.listCollections().toArray()) if (col.type === 'collection') await db.collection(col.name).deleteMany({})
  await c('users').insertOne({ _id: 'boss', name: 'boss', email: 'boss@x.com', role: 'admin', isPlatformAdmin: true, businessId: 'bBoss', businessRole: 'owner' })
  await c('businesses').insertOne({ _id: 'bBoss', name: 'boss', ownerId: 'boss', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
  await c('suppliers').insertOne({ ...MASTER, _id: 'mSup', nameHebrew: 'ספק הקטלוג', deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 })
  await c('products').insertMany([
    masterProduct('mOil', 'שמן  זית', 'ml', {
      purchaseOptions: [
        { unitSymbol: 'בקבוק', conversionRate: 750, priceOverride: 30, supplierIds: ['mSup'] },
        { unitSymbol: 'ml', conversionRate: 1, priceOverride: 5 },
      ],
      allergenSource: 'llm', minStockLevel: 500,
    }),
    masterProduct('mEgg', 'ביצה', 'unit', { categories: ['dairy'] }),
    masterProduct('mFlour', 'קמח', 'kg'),
  ])
  await c('recipes').insertOne({
    ...MASTER, _id: 'mRec', nameHebrew: 'סלט ירוק', ingredients: [], steps: [], yieldAmount: 1, yieldUnit: 'kg', defaultStation: '', isApproved: true,
  })
  await c('taxonomyTerms').insertMany([
    ...['fish', 'dry', 'vegetables', 'dairy'].map(k => term('ingredientCategory', k)), term('course', 'salads', 3),
  ])
})

/** Everything written for the kitchen, with stable ids and times, as the app's own cost test reads it. */
async function written(businessId) {
  const read = type => c(type).find({ businessId }).toArray()
  const [products, dishes, menuDishes] = await Promise.all([read('products'), read('dishes'), read('menuDishes')])
  return { products, dishes, menuDishes }
}

describe('POST /admin/kitchens', () => {
  it('makes one business with the products, the dishes and the menu of the file', async () => {
    const res = await load()
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ businessId: expect.any(String), name: 'ביסטרו הדוגמה', products: 8, dishes: 4, fromCatalogue: 1 })
    const { businessId } = res.body
    const business = await c('businesses').findOne({ _id: businessId })
    expect(business).toMatchObject({
      ownerId: 'boss', businessKind: 'restaurant', settings: { vatRatePct: 18 },
      modules: ['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan'], prepared: { by: 'boss' },
    })
    expect(business.prepared).not.toHaveProperty('handedOverAt')

    const { products, dishes, menuDishes } = await written(businessId)
    const byName = new Map(products.map(p => [p.nameHebrew, p]))
    const suppliers = await c('suppliers').find({ businessId }).toArray()
    const estimate = suppliers.find(s => s.nameHebrew === 'הערכה לפני הביקור')
    const fromFile = products.filter(p => p.allergensUnchecked)
    expect(fromFile).toHaveLength(8)
    for (const p of fromFile) {
      expect(p.sources).toEqual([expect.objectContaining({ supplierId: estimate._id })])
      expect(p.allergens).toEqual([])
    }
    // Two products of the file with one name, and one whose name the catalogue sells by another kind of unit.
    expect([...byName.keys()].sort()).toEqual(['ביצה', 'ביצה (2)', 'לחמנייה', 'לימון', 'פילה סלמון', 'קמח', 'רוטב הבית', 'רוטב הבית (2)', 'שמן  זית', 'תפוח אדמה'].sort())
    expect(byName.get('ביצה')).toMatchObject({ baseUnit: 'unit', _userModified: false, allergens: ['gluten'] })

    expect(dishes.map(d => d.nameHebrew).sort()).toEqual(['כריך ביצה', 'כריך ביצה (2)', 'סלט ירוק (2)', 'סלמון צלוי'].sort())
    expect(dishes.every(d => d.isApproved === false && d.yieldAmount === 1)).toBe(true)
    const salmon = dishes.find(d => d.nameHebrew === 'סלמון צלוי')
    expect(salmon.ingredients.map(i => i.note)).toEqual(['הכמות אושרה עם השף', 'כמות משוערת', 'כמות משוערת', 'כמות משוערת'])

    expect(menuDishes.map(d => [d.name, d.course, d.priceWithVat]).sort()).toEqual([
      ['סלמון צלוי', 'עיקריות', 92], ['סלט ירוק', 'salads', undefined], ['כריך ביצה', undefined, 48.5], ['כריך ביצה (2)', 'עיקריות', 54],
    ].sort())
    for (const d of menuDishes) {
      expect(d.note).toMatch(/^הערכה לפני הביקור/)
      expect(d.note).toContain('אלרגנים וכשרות לא נבדקו')
      expect(dishes.some(r => r._id === d.components[0].id)).toBe(true)
    }
    const courses = await c('taxonomyTerms').find({ businessId, kind: 'course' }).toArray()
    expect(courses.map(t => t.key)).toEqual(['עיקריות'])
  })

  it('every stored document passes its own schema (INV-4) and carries the business and the admin', async () => {
    const { businessId } = (await load()).body
    for (const type of ['suppliers', 'taxonomyTerms', 'products', 'dishes', 'menuDishes']) {
      for (const doc of await c(type).find({ businessId }).toArray()) {
        expect(parseV2(type, doc), `${type} ${doc._id}`).toEqual({ success: true, issues: [] })
        expect(doc.createdBy).toBe('boss')
      }
    }
  })

  it("takes the catalogue's own product over: same document, the file's price, no old price left, safe from a sync", async () => {
    const { businessId } = (await load()).body
    const oil = await c('products').findOne({ businessId, _masterId: 'mOil' })
    expect(oil).toMatchObject({ baseUnit: 'liter', yieldFactor: 1, _userModified: true, categories: ['dry'], minStockLevel: 0 })
    expect(oil.sources.map(s => s.price)).toEqual([38.5])
    expect(oil.purchaseOptions).toEqual([{ unitSymbol: 'בקבוק', conversionRate: 750, uom: 'ml' }])
    expect(oil).not.toHaveProperty('allergenSource')
    await c('products').updateOne({ _id: 'mOil' }, { $set: { sources: [{ supplierId: 'mSup', price: 1 }] } })
    await require('../services/sync-master').syncMasterToBusiness(businessId, { createdBy: 'boss' })
    const after = await c('products').find({ businessId }).toArray()
    expect(after.find(p => p._masterId === 'mOil').sources.map(s => s.price)).toEqual([38.5])
    expect(after).toHaveLength(10)
  })

  it('writes exactly what the app cost test reads', async () => {
    const { businessId } = (await load()).body
    const { products, dishes, menuDishes } = await written(businessId)
    const plain = docs => new Map(docs.map(d => [d.nameHebrew ?? d.name, d]))
    const { KITCHEN_PACK_WRITTEN } = require('../generated/schemas/testing/kitchen-pack-written')
    const names = new Map(products.map(p => [p._id, p.nameHebrew]))
    const got = {
      products: products.filter(p => p.allergensUnchecked).map(p => ({
        nameHebrew: p.nameHebrew, baseUnit: p.baseUnit, price: p.sources[0].price, yieldFactor: p.yieldFactor, purchaseOptions: p.purchaseOptions,
      })),
      dishes: dishes.map(d => ({
        nameHebrew: d.nameHebrew, yieldAmount: d.yieldAmount, yieldUnit: d.yieldUnit,
        lines: d.ingredients.map(i => ({ product: names.get(i.referenceId), amount: i.amount, unit: i.unit })),
      })),
      menuDishes: menuDishes.map(d => ({
        name: d.name, recipe: dishes.find(r => r._id === d.components[0].id).nameHebrew, amount: d.components[0].amount, unit: d.components[0].unit,
        ...(d.priceWithVat !== undefined && { priceWithVat: d.priceWithVat }),
      })),
    }
    for (const key of ['products', 'dishes', 'menuDishes']) {
      expect(Object.fromEntries(plain(got[key])), key).toEqual(Object.fromEntries(plain(KITCHEN_PACK_WRITTEN[key])))
    }
  })

  it('a catering kitchen gets its own modules and the dish analysis', async () => {
    const pack = clone()
    pack.kitchen.kind = 'catering'
    const { businessId } = (await load(pack)).body
    const business = await c('businesses').findOne({ _id: businessId })
    expect(business.modules).toEqual(expect.arrayContaining(['events', 'event_logistics', 'dish_analysis']))
  })

  it('two kitchens can share an own course name', async () => {
    const second = clone()
    second.kitchen.name = 'ביסטרו אחר'
    expect((await load()).status).toBe(201)
    expect((await load(second)).status).toBe(201)
  })

  it('is for a platform admin only', async () => {
    const owner = { userId: 'u1', name: 'u1', role: 'user', businessId: 'b1', businessRole: 'owner' }
    expect((await load(KITCHEN_PACK, owner)).status).toBe(403)
    expect((await request(app).post(URL).send(KITCHEN_PACK)).status).toBe(401)
    expect(await c('businesses').countDocuments()).toBe(1)
  })
})

describe('a file that is wrong writes nothing', () => {
  const cases = {
    'another format': p => { p.format = 'x' },
    'another version': p => { p.version = 2 },
    'an unknown field': p => { p.kitchen.kosher = true },
    'a line of an unknown product': p => { p.dishes[0].lines[0].key = 'nope' },
    'a line in another unit': p => { p.dishes[0].lines[0].unit = 'ml' },
    'one key twice': p => { p.products[1].key = 'salmon' },
    'a price of zero': p => { p.products[0].price = 0 },
    'a yield above one': p => { p.products[0].yield = 1.2 },
    'a cost that is not the sum of the lines': p => { p.dishes[0].cost.mid += 0.03 },
    'too many products': p => { p.products = Array.from({ length: 301 }, (_, i) => ({ ...p.products[0], key: `k${i}` })) },
    'too many lines': p => { p.dishes[0].lines = Array.from({ length: 41 }, () => p.dishes[0].lines[0]) },
    'a name that is too long': p => { p.dishes[0].name = 'א'.repeat(201) },
    'no dishes': p => { p.dishes = [] },
  }
  for (const [name, change] of Object.entries(cases)) {
    it(name, async () => {
      const pack = clone()
      change(pack)
      const res = await load(pack)
      expect(res.status).toBe(400)
      expect(res.body.error).toBe('KITCHEN_FILE_INVALID')
      expect(res.body.issues.length).toBeGreaterThan(0)
      expect(await c('businesses').countDocuments()).toBe(1)
      expect(await c('products').countDocuments()).toBe(3)
    })
  }
})

describe('all or nothing', () => {
  it.each(['dishes', 'menuDishes', 'businesses'])('a failure while writing %s leaves nothing behind', async type => {
    const proto = Object.getPrototypeOf(c('products'))
    for (const method of ['insertMany', 'insertOne']) {
      const real = proto[method]
      vi.spyOn(proto, method).mockImplementation(function (docs, ...rest) {
        const first = Array.isArray(docs) ? docs[0] : docs
        if (this.collectionName === type && first?.businessId !== '__master__' && !first?._masterId) return Promise.reject(new Error('disk full'))
        return real.call(this, docs, ...rest)
      })
    }
    const res = await load()
    vi.restoreAllMocks()
    expect(res.status).toBe(500)
    for (const col of await testDb().listCollections().toArray()) {
      if (col.type !== 'collection' || col.name === 'users' || col.name === 'usageDays') continue
      const left = await c(col.name).countDocuments({ businessId: { $exists: true, $nin: ['__master__', 'bBoss'] } })
      expect(left, col.name).toBe(0)
    }
    expect(await c('businesses').countDocuments()).toBe(1)
    expect((await load()).status).toBe(201)
  })
})

describe('the same file twice', () => {
  it('is refused with the name of the kitchen it made, also when exported again later', async () => {
    await load()
    const again = clone()
    again.madeAt += 5000
    const res = await load(again)
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ error: 'KITCHEN_FILE_LOADED', kitchen: 'ביסטרו הדוגמה' })
    expect(await c('businesses').countDocuments()).toBe(2)
  })

  it('at the same moment makes one kitchen', async () => {
    const statuses = (await Promise.all([load(), load()])).map(r => r.status).sort()
    expect(statuses).toEqual([201, 409])
    expect(await c('businesses').countDocuments()).toBe(2)
    const { _id } = await c('businesses').findOne({ prepared: { $exists: true } })
    expect(await c('products').countDocuments({ businessId: { $nin: ['__master__', _id] } })).toBe(0)
  })

  it('a changed file of a kitchen that is still waiting is refused by name; after deleting it, it loads', async () => {
    const { businessId } = (await load()).body
    const changed = clone()
    changed.dishes.pop()
    const res = await load(changed)
    expect([res.status, res.body]).toEqual([409, { error: 'KITCHEN_NAME_LOADED', kitchen: 'ביסטרו הדוגמה' }])
    expect((await request(app).delete(`${URL}/${businessId}`).set(as(ADMIN))).status).toBe(200)
    expect((await load(changed)).status).toBe(201)
    expect((await load(clone())).status).toBe(409)
  })
})

describe('the platform admin opens the kitchen', () => {
  it('sees it as waiting in the list, enters it and corrects a dish and a price', async () => {
    const { businessId } = (await load()).body
    const list = (await request(app).get('/api/v1/admin/businesses').set(as(ADMIN))).body.rows
    expect(list.find(r => r._id === businessId)).toMatchObject({ prepared: 'waiting', ownerName: null })
    expect(list.find(r => r._id === 'bBoss').prepared).toBeNull()

    const entered = await request(app).post('/api/v1/auth/switch-business').set(as(ADMIN)).send({ businessId })
    expect(entered.status).toBe(200)
    const inside = { Authorization: `Bearer ${entered.body.token}` }
    const dishes = (await request(app).get('/api/v1/data/dishes').set(inside)).body
    const salmon = dishes.find(d => d.nameHebrew === 'סלמון צלוי')
    const lines = salmon.ingredients.map((l, i) => (i === 0 ? { ...l, amount: 200 } : l))
    expect((await request(app).put(`/api/v1/data/dishes/${salmon._id}`).set(inside).send({ ...salmon, ingredients: lines })).status).toBe(200)
    const oil = await c('products').findOne({ businessId, _masterId: 'mOil' })
    const put = await request(app).put(`/api/v1/data/products/${oil._id}`).set(inside)
      .send({ ...oil, sources: [{ ...oil.sources[0], price: 41 }], allergensUnchecked: false })
    expect(put.status).toBe(200)
    expect(await c('products').findOne({ _id: oil._id })).toMatchObject({ allergensUnchecked: false, sources: [{ price: 41 }] })
    const own = (await request(app).get('/api/v1/business').set(inside)).body
    expect(own.name).toBe('ביסטרו הדוגמה')
    expect(own.prepared.by).toBe('boss')
  })
})

describe('the shared catalogue', () => {
  it('an old or broken catalogue product never stops the load', async () => {
    await c('products').updateOne({ _id: 'mOil' }, { $set: { buy_price_old: 12 } })
    await c('products').insertOne(masterProduct('mLemon', 'לימון', 'unit', { categories: 'fruits' }))
    const res = await load()
    expect(res.status).toBe(201)
    const { businessId } = res.body
    const oil = await c('products').findOne({ businessId, _masterId: 'mOil' })
    expect(oil).toMatchObject({ allergensUnchecked: true, sources: [{ price: 38.5 }] })
    expect(oil).not.toHaveProperty('buy_price_old')
    expect(await c('products').findOne({ businessId, nameHebrew: 'לימון (2)' })).toMatchObject({ allergensUnchecked: true, sources: [{ price: 1.15 }] })
  })

  it('never takes a price of a prepared kitchen, also when the admin asks for it', async () => {
    const { businessId } = (await load()).body
    const inside = { ...ADMIN, businessId, acting: 'platform' }
    const oil = await c('products').findOne({ businessId, _masterId: 'mOil' })
    const res = await request(app).put(`/api/v1/data/products/${oil._id}/push-to-master`).set(as(inside))
    expect([res.status, res.body]).toEqual([409, { error: 'PREPARED_KITCHEN' }])
    expect(await c('products').findOne({ _id: 'mOil' })).toMatchObject({ allergens: ['gluten'], sources: [{ price: 99 }] })
  })
})

describe('the owner link', () => {
  const SALT = 'd'.repeat(32)
  const HASH = SALT + ':' + crypto.pbkdf2Sync('pw', Buffer.from(SALT, 'hex'), 100000, 32, 'sha256').toString('hex')
  const { currentTermsVersion } = require('../utils/terms-version')
  const makeLink = id => request(app).post(`${URL}/${id}/owner-link`).set(as(ADMIN))
  const tokenOf = res => /\/join\/([A-Za-z0-9_-]+)$/.exec(res.body.link)[1]
  const accept = (token, over = {}) => request(app).post('/api/v1/auth/accept-invite')
    .send({ token, name: 'chef1', email: 'Chef@Example.com', password: HASH, termsVersion: currentTermsVersion(), ...over })
  const preview = token => request(app).get(`/api/v1/auth/invite/${token}`)
  const owners = businessId => c('users').countDocuments({ businessId, businessRole: 'owner' })

  it('makes its reader the owner once, with their own email and password', async () => {
    const { businessId } = (await load()).body
    expect(await c('users').countDocuments({ businessId })).toBe(0)
    const made = await makeLink(businessId)
    expect(made.status).toBe(201)
    expect(made.body.open.expiresAt - made.body.open.createdAt).toBe(7 * 24 * 60 * 60 * 1000)
    const token = tokenOf(made)
    expect((await preview(token)).body).toEqual({ businessName: 'ביסטרו הדוגמה', role: 'owner', ownerName: null })

    const res = await accept(token)
    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({ businessId, businessRole: 'owner' })
    const user = await c('users').findOne({ businessId })
    expect(user).toMatchObject({ name: 'chef1', email: 'chef@example.com', businessRole: 'owner', isPlatformAdmin: false })
    const business = await c('businesses').findOne({ _id: businessId })
    expect(business.ownerId).toBe(user._id)
    expect(business.prepared.handedOverAt).toEqual(expect.any(Number))
    const mine = await request(app).get('/api/v1/data/menuDishes').set({ Authorization: `Bearer ${res.body.token}` })
    expect(mine.body).toHaveLength(4)
    const own = await request(app).get('/api/v1/business').set({ Authorization: `Bearer ${res.body.token}` })
    expect([own.status, own.body.name, 'prepared' in own.body]).toEqual([200, 'ביסטרו הדוגמה', false])

    // Used: dead for reading, for a second person, for a new link and for deleting the kitchen.
    expect((await preview(token)).status).toBe(404)
    expect((await accept(token, { name: 'chef2', email: 'two@example.com' })).status).toBe(404)
    expect((await makeLink(businessId)).body).toEqual({ error: 'NOT_PREPARED' })
    expect((await request(app).delete(`${URL}/${businessId}`).set(as(ADMIN))).status).toBe(404)
    expect(await owners(businessId)).toBe(1)
    const list = (await request(app).get('/api/v1/admin/businesses').set(as(ADMIN))).body.rows
    expect(list.find(r => r._id === businessId)).toMatchObject({ prepared: 'handed_over', ownerName: 'chef1' })
  })

  it('stores only a hash and never logs the token', async () => {
    const { businessId } = (await load()).body
    const token = tokenOf(await makeLink(businessId))
    await preview(token)
    await accept(token)
    const stored = await c('teamInvites').findOne({ businessId })
    expect(stored.tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'))
    expect(JSON.stringify(stored)).not.toContain(token)
    expect(logs.byEvent('admin.kitchens.link_made').length).toBeGreaterThan(0)
    expect(logs.byEvent('auth.handover.done').length).toBeGreaterThan(0)
    expect(JSON.stringify(logs.records)).not.toContain(token)
    const open = await request(app).get(`${URL}/${businessId}/owner-link`).set(as(ADMIN))
    expect(JSON.stringify(open.body)).not.toContain(token)
  })

  it('dies when it expires, is cancelled, is replaced, or its kitchen is deleted', async () => {
    const { businessId } = (await load()).body
    const first = tokenOf(await makeLink(businessId))
    const second = tokenOf(await makeLink(businessId))
    expect((await accept(first)).status).toBe(404)
    await c('teamInvites').updateOne({ businessId, canceledAt: null }, { $set: { expiresAt: Date.now() - 1 } })
    expect([(await preview(second)).status, (await accept(second)).status]).toEqual([410, 410])
    expect((await request(app).get(`${URL}/${businessId}/owner-link`).set(as(ADMIN))).body.open.status).toBe('expired')
    const third = tokenOf(await makeLink(businessId))
    expect((await request(app).delete(`${URL}/${businessId}/owner-link`).set(as(ADMIN))).status).toBe(200)
    expect((await accept(third)).status).toBe(404)
    const fourth = tokenOf(await makeLink(businessId))
    expect((await request(app).delete(`${URL}/${businessId}`).set(as(ADMIN))).status).toBe(200)
    expect((await accept(fourth)).status).toBe(404)
    expect(await c('users').countDocuments()).toBe(1)
  })

  it('needs a real, free email and leaves the link open when it is not', async () => {
    const { businessId } = (await load()).body
    const token = tokenOf(await makeLink(businessId))
    expect((await accept(token, { email: undefined })).body).toEqual({ error: 'INVALID_EMAIL' })
    expect((await accept(token, { email: { $ne: 1 } })).body).toEqual({ error: 'INVALID_EMAIL' })
    expect((await accept(token, { email: 'boss@x.com' })).body).toEqual({ error: 'EMAIL_TAKEN' })
    expect((await accept(token)).status).toBe(201)
  })

  it('of two people at the same moment only one becomes the owner', async () => {
    const { businessId } = (await load()).body
    const token = tokenOf(await makeLink(businessId))
    const both = await Promise.all([accept(token), accept(token, { name: 'chef2', email: 'two@example.com' })])
    expect(both.map(r => r.status).sort()).toEqual([201, 404])
    expect(await owners(businessId)).toBe(1)
  })

  it('leaves no owner behind when the kitchen was handed over a moment before', async () => {
    const { businessId } = (await load()).body
    const token = tokenOf(await makeLink(businessId))
    const business = require('../services/business')
    // The conditional write finds the kitchen taken: the person made a moment ago is removed again.
    await c('businesses').updateOne({ _id: businessId }, { $set: { 'prepared.handedOverAt': 5 } })
    expect(await business.handOverBusiness(businessId, 'x')).toBe(false)
    expect((await accept(token)).status).toBe(404)
    expect(await owners(businessId)).toBe(0)
  })

  it('keeps the owner when the handover was written but its answer was lost, or when it only worked the second time', async () => {
    const mongoose = require('mongoose')
    for (const isWritten of [true, false]) {
      const pack = clone()
      pack.kitchen.name = `קו נפל ${isWritten}`
      const { businessId } = (await load(pack)).body
      const token = tokenOf(await makeLink(businessId))
      const proto = Object.getPrototypeOf(mongoose.connection.db.collection('businesses'))
      const real = proto.updateOne
      let isBroken = false
      const spy = vi.spyOn(proto, 'updateOne').mockImplementation(async function (filter, update, ...rest) {
        if (isBroken || !update.$set?.['prepared.handedOverAt']) return real.call(this, filter, update, ...rest)
        isBroken = true
        if (isWritten) await real.call(this, filter, update, ...rest)
        throw new Error('connection lost')
      })
      const res = await accept(token, { name: `chef-${isWritten}`, email: `${isWritten}@example.com` })
      spy.mockRestore()
      expect([isBroken, res.status]).toEqual([true, 201])
      const user = await c('users').findOne({ businessId })
      expect(await c('businesses').findOne({ _id: businessId })).toMatchObject({ ownerId: user._id, prepared: { handedOverAt: expect.any(Number) } })
    }
  })

  it('never deletes a kitchen that already has an owner, even if the handover was not marked', async () => {
    const { businessId } = (await load()).body
    await c('users').insertOne({ _id: 'o1', name: 'o1', email: 'o1@x.com', businessId, businessRole: 'owner' })
    expect((await request(app).delete(`${URL}/${businessId}`).set(as(ADMIN))).status).toBe(404)
    expect([await owners(businessId), await c('businesses').countDocuments({ _id: businessId })]).toEqual([1, 1])
  })

  it('is refused for a business that was not prepared, or that has an owner', async () => {
    await c('businesses').insertOne({ _id: 'bReal', name: 'real', ownerId: 'r', createdAt: 1, internal: false, lastSyncedMasterVersion: 0 })
    expect((await makeLink('bReal')).status).toBe(404)
    expect((await request(app).delete(`${URL}/bReal`).set(as(ADMIN))).status).toBe(404)
    expect(await c('businesses').countDocuments({ _id: 'bReal' })).toBe(1)
    const { businessId } = (await load()).body
    await c('users').insertOne({ _id: 'o1', name: 'o1', email: 'o1@x.com', businessId, businessRole: 'owner' })
    expect((await makeLink(businessId)).status).toBe(409)
  })

  it('is for a platform admin only, and a team invite of the same kitchen still makes staff', async () => {
    const { businessId } = (await load()).body
    const inside = { userId: 'boss', name: 'boss', role: 'admin', businessId, businessRole: 'owner', isPlatformAdmin: true, acting: 'platform' }
    const owner = { userId: 'u1', name: 'u1', role: 'user', businessId, businessRole: 'owner' }
    expect((await request(app).post(`${URL}/${businessId}/owner-link`).set(as(owner))).status).toBe(403)

    await makeLink(businessId)
    const invited = await request(app).post('/api/v1/business/team/invites').set(as(inside)).send({ email: 'cook@x.com', role: 'owner' })
    expect(invited.status).toBe(201)
    const invites = (await request(app).get('/api/v1/business/team/invites').set(as(inside))).body
    expect(invites.map(i => i.email)).toEqual(['cook@x.com'])
    const ownerRow = await c('teamInvites').findOne({ businessId, role: 'owner' })
    expect((await request(app).post(`/api/v1/business/team/invites/${ownerRow._id}/resend`).set(as(inside))).status).toBe(404)
    expect((await request(app).delete(`/api/v1/business/team/invites/${ownerRow._id}`).set(as(inside))).status).toBe(404)

    const res = await accept(tokenOf(invited), { name: 'cook1', email: 'other@x.com', role: 'owner', businessRole: 'owner' })
    expect(res.status).toBe(201)
    expect(await c('users').findOne({ name: 'cook1' })).toMatchObject({ businessRole: 'staff', email: 'cook@x.com' })
    expect(await owners(businessId)).toBe(0)
  })
})

describe('DELETE /admin/kitchens/:id', () => {
  it('removes the whole kitchen, not the admin and not another business', async () => {
    const { businessId } = (await load()).body
    await request(app).post(`${URL}/${businessId}/owner-link`).set(as(ADMIN))
    expect((await request(app).delete(`${URL}/${businessId}`).set(as(ADMIN))).status).toBe(200)
    for (const type of ['products', 'dishes', 'menuDishes', 'suppliers', 'taxonomyTerms', 'recipes', 'teamInvites']) {
      expect(await c(type).countDocuments({ businessId }), type).toBe(0)
    }
    expect((await c('businesses').find().toArray()).map(b => b._id)).toEqual(['bBoss'])
    expect(await c('users').countDocuments({ _id: 'boss' })).toBe(1)
  })

  it('is refused while the admin works in it', async () => {
    const { businessId } = (await load()).body
    const inside = { ...ADMIN, businessId, acting: 'platform' }
    const res = await request(app).delete(`${URL}/${businessId}`).set(as(inside))
    expect([res.status, res.body]).toEqual([403, { error: 'Cannot delete your own business' }])
    expect(await c('businesses').countDocuments({ _id: businessId })).toBe(1)
  })
})
