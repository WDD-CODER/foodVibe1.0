'use strict'
/** Plan 882: the stored shape of a kept menu import (compiled shared schemas), and which menu file a write may link. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const S = require('../generated/schemas/entities')
const { COLLECTIONS } = require('../constants/collections')

const base = { _id: 'mi1', schemaVersion: 2, businessId: 'b1', createdBy: 'u1', createdAt: 1, updatedAt: 1 }
const row = (id, changes = {}) => ({ id, name: `מנה ${id}`, description: '', selected: false, state: 'idle', ...changes })
const draft = {
  nameHebrew: 'מנה 2', recipe_type: 'dish', yield_amount: 2, yield_unit: 'unit',
  ingredients: [{ name: 'קמח', amount: 100, unit: 'gram' }], steps: ['לבשל'],
}
const doc = (changes = {}) => ({
  ...base,
  fileName: 'menu.jpg',
  done: false,
  rows: [row(1, { linkedRecipeId: 'r1' }), row(2, { state: 'ready', selected: true, draft }), row(3, { state: 'saved', fixed: true, savedRecipeId: 'r3' })],
  ...changes,
})
const accepts = changes => S.menuImportSchema.safeParse(doc(changes)).success

describe('menuImportSchema', () => {
  it('accepts a 3-row import, with or without a menu picture', () => {
    expect(accepts()).toBe(true)
    expect(accepts({ sourceFileId: 'file1' })).toBe(true)
  })

  it.each(['sent', 'waiting', 'drafting', 'other'])('refuses the row state %s', state => {
    expect(accepts({ rows: [row(1, { state })] })).toBe(false)
  })

  it('keeps a price per row; an import from before prices has none', () => {
    expect(accepts({ rows: [row(1, { price: 48 }), row(2)] })).toBe(true)
    for (const price of [0, -1, '48', 100001]) expect(accepts({ rows: [row(1, { price })] })).toBe(false)
  })

  it('refuses an unknown field and more than 40 rows', () => {
    expect(accepts({ extra: 1 })).toBe(false)
    expect(accepts({ rows: [row(1, { exists: true })] })).toBe(false)
    expect(accepts({ rows: Array.from({ length: 41 }, (_, i) => row(i + 1)) })).toBe(false)
  })

  it('is registered for menuImports: not cloneable, not searchable, soft delete', () => {
    expect(S.SCHEMA_BY_COLLECTION.menuImports).toBe(S.menuImportSchema)
    expect(COLLECTIONS.find(c => c.name === 'menuImports')).toEqual({
      name: 'menuImports', userData: true, cloneable: false, backup: true, searchable: false, softDelete: true,
    })
  })
})

describe('sourceFileId through the generic data API', () => {
  const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
  const file = (_id, businessId, purpose) => ({ _id, businessId, kind: 'source', purpose })
  const refused = ['other-business', 'other-purpose', 'unknown', null, 7]
  let app
  const auth = () => ({ Authorization: `Bearer ${signTestToken(OWNER)}` })
  const create = changes => request(app).post('/api/v1/data/menuImports').set(auth())
    .send({ fileName: 'menu.jpg', done: false, rows: [row(1)], ...changes })
  const update = (id, changes) => request(app).put(`/api/v1/data/menuImports/${id}`).set(auth()).send(changes)
  const stored = id => testDb().collection('menuImports').findOne({ _id: id })

  beforeAll(async () => {
    app = await buildTestApp()
    await testDb().collection('storedFiles').insertMany([
      file('mine', 'b1', 'menu'), file('mine-2', 'b1', 'menu'), file('other-business', 'b2', 'menu'), file('other-purpose', 'b1', 'prices'),
    ])
  }, 60000)
  afterAll(async () => { await teardownTestApp() })

  it('POST and PUT keep a menu file of this business', async () => {
    const created = await create({ sourceFileId: 'mine' })
    expect([created.status, created.body.sourceFileId]).toEqual([201, 'mine'])
    expect((await update(created.body._id, { sourceFileId: 'mine-2' })).status).toBe(200)
    expect((await stored(created.body._id)).sourceFileId).toBe('mine-2')
  })

  it.each(refused)('POST saves the import without the file %s', async sourceFileId => {
    const created = await create({ sourceFileId })
    expect(created.status).toBe(201)
    expect(await stored(created.body._id)).not.toHaveProperty('sourceFileId')
  })

  it.each(refused)('PUT drops the file %s and keeps the stored one', async sourceFileId => {
    const { _id } = (await create({ sourceFileId: 'mine' })).body
    expect((await update(_id, { sourceFileId, done: true })).status).toBe(200)
    expect(await stored(_id)).toMatchObject({ sourceFileId: 'mine', done: true })
  })
})
