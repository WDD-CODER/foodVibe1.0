'use strict'
/** Plan 808 — the platform admin turns paid AI pictures on or off for one user; the list shows the flag. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)
afterAll(async () => {
  await teardownTestApp()
})
beforeEach(async () => {
  await testDb().collection('users').deleteMany({})
})

const as = (userId, extra = {}) => ({ Authorization: `Bearer ${signTestToken({ userId, name: userId, ...extra })}` })
const ADMIN = () => as('platAdmin', { role: 'admin', isPlatformAdmin: true })
const addUser = (_id, fields = {}) => testDb().collection('users').insertOne({ _id, name: _id, email: `${_id}@t.test`, ...fields })
const userDoc = id => testDb().collection('users').findOne({ _id: id })
const put = (userId, body, headers = ADMIN()) =>
  request(app).put(`/api/v1/admin/users/${userId}/image-ai`).set(headers).send(body)

describe('PUT /api/v1/admin/users/:userId/image-ai (plan 808)', () => {
  it('sets the flag, writes one history row, then clears it', async () => {
    await addUser('u1')
    const on = await put('u1', { imageAiEnabled: true })
    expect(on.status).toBe(200)
    expect(on.body).toEqual({ ok: true, imageAiEnabled: true })
    let doc = await userDoc('u1')
    expect(doc.imageAiEnabled).toBe(true)
    expect(doc.imageAiHistory).toHaveLength(1)
    expect(doc.imageAiHistory[0]).toMatchObject({ by: 'platAdmin', byName: 'platAdmin', from: false, to: true })

    const off = await put('u1', { imageAiEnabled: false })
    expect(off.body).toEqual({ ok: true, imageAiEnabled: false })
    doc = await userDoc('u1')
    expect(doc.imageAiEnabled).toBe(false)
    expect(doc.imageAiHistory).toHaveLength(2)
    expect(doc.imageAiHistory[1]).toMatchObject({ from: true, to: false })
  })

  it('keeps the last 20 history rows', async () => {
    await addUser('u1')
    for (let n = 0; n < 21; n++) expect((await put('u1', { imageAiEnabled: n % 2 === 0 })).status).toBe(200)
    expect((await userDoc('u1')).imageAiHistory).toHaveLength(20)
  })

  it('answers 403 to a non-admin and changes nothing', async () => {
    await addUser('u1')
    expect((await put('u1', { imageAiEnabled: true }, as('u1'))).status).toBe(403)
    expect((await userDoc('u1')).imageAiEnabled).toBeUndefined()
  })

  it.each([[{}], [{ imageAiEnabled: 'yes' }], [{ imageAiEnabled: true, extra: 1 }]])('answers 400 to a bad body %j', async body => {
    await addUser('u1')
    const res = await put('u1', body)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
  })

  it('answers 404 for no such user', async () => {
    expect((await put('ghost', { imageAiEnabled: true })).status).toBe(404)
  })
})

describe('GET /api/v1/admin/users (plan 808)', () => {
  it('returns imageAiEnabled, false when the field is missing', async () => {
    await addUser('on1', { imageAiEnabled: true })
    await addUser('off1', { imageAiEnabled: false })
    await addUser('none1')
    const res = await request(app).get('/api/v1/admin/users').set(ADMIN())
    expect(res.status).toBe(200)
    const flag = id => res.body.find(u => u._id === id).imageAiEnabled
    expect(flag('on1')).toBe(true)
    expect(flag('off1')).toBe(false)
    expect(flag('none1')).toBe(false)
  })
})
