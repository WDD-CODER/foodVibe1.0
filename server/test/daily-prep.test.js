'use strict'
/** Plan 859 (R-02): the daily prep sheet — create, make formula, on-hand, merge on update, carry-over, ticks, roles, tenancy. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { deleteBusinessServerData } = require('../services/business')
const { israelDayOf, shiftPrepDay, dailyPrepMake } = require('../generated/schemas/entities')

let app
beforeAll(async () => { app = await buildTestApp() }, 60000)
afterAll(async () => { await teardownTestApp() })

const db = c => testDb().collection(c)
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'Dana', businessId: 'b1', businessRole: 'staff' }
const STAFF_2 = { userId: 'st2', name: 'Avi', businessId: 'b1', businessRole: 'staff' }
const CONSULTANT = { userId: 'cons1', name: 'cons', businessId: 'b1', businessRole: 'consultant', homeBusinessId: 'bHome', acting: 'consultant' }
const OWNER_2 = { userId: 'own2', name: 'owner2', businessId: 'b2', businessRole: 'owner' }
const OWNER_OFF = { userId: 'own3', name: 'owner3', businessId: 'b3', businessRole: 'owner' }
const URL = '/api/v1/daily-prep'
const TODAY = israelDayOf(Date.now())

const line = (id, par, extra = {}) => ({ recipeId: id, name: `prep ${id}`, station: 'hot', unit: 'kg', par, ...extra })
const key = id => `${id}|kg|hot`
const save = (date, lines, who = OWNER) => request(app).put(`${URL}/${date}`).set(as(who)).send({ lines })
const read = (date, who = OWNER) => request(app).get(`${URL}?date=${date}`).set(as(who))
const onHand = (id, k, value, who = OWNER) => request(app).put(`${URL}/${id}/lines/on-hand`).set(as(who)).send({ key: k, onHand: value })
const tick = (id, k, done, who = OWNER) => request(app).put(`${URL}/${id}/lines/done`).set(as(who)).send({ key: k, done })
const remove = (id, who = OWNER) => request(app).delete(`${URL}/${id}`).set(as(who))
const lineOf = (sheet, k) => sheet.lines.find(l => l.key === k)

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b3', name: 'three', ownerId: 'own3', createdAt: 1, modules: ['monthly_plan'] },
    { _id: 'bHome', name: 'home', ownerId: 'cons1', createdAt: 1 },
  ])
  await db('businessAccess').insertOne({ _id: 'g1', userId: 'cons1', businessId: 'b1', role: 'consultant', grantedBy: 'x', grantedByName: 'x', grantedAt: 1 })
  clearModuleCache()
})

describe('daily prep sheet', () => {
  it('creates one sheet per day from the sent lines and answers it', async () => {
    const first = await save(TODAY, [line('a', 5), line('b', 2)])
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({ sheetDate: TODAY, businessId: 'b1', createdBy: 'own1', savedByName: 'owner', added: 2, changed: 0, removed: 0 })
    const again = await save(TODAY, [line('a', 5), line('b', 2)])
    expect(again.status).toBe(200)
    expect(await db('dailyPrepSheets').countDocuments({ businessId: 'b1' })).toBe(1)
    const got = await read(TODAY)
    expect(got.status).toBe(200)
    expect(got.body._id).toBe(first.body._id)
    expect(got.body.lines).toHaveLength(2)
    const noDate = await request(app).get(URL).set(as(OWNER))
    expect(noDate.body._id).toBe(first.body._id)
    const missing = await read(shiftPrepDay(TODAY, 1))
    expect(missing.status).toBe(404)
    expect(missing.body.error).toBe('SHEET_NOT_FOUND')
  })

  it('make is par minus on hand rounded up to the batch and never below zero', async () => {
    const table = [
      [5, undefined, undefined, 5],
      [5, 2, undefined, 3],
      [5, 6, undefined, 0],
      [0, undefined, 2, 0],
      [5, undefined, 2, 6],
      [5, 1, 2, 4],
      [5, 3, 2, 2],
      [5, 5, 2, 0],
      [1.1, undefined, 0.5, 1.5],
      [0.3, 0.1, undefined, 0.2],
    ]
    for (const [par, hand, batch, make] of table) expect(dailyPrepMake(par, hand, batch), `${par}/${hand}/${batch}`).toBe(make)
    const res = await save(TODAY, [line('a', 5, { batch: 2 }), line('b', 3)])
    expect(lineOf(res.body, key('a')).make).toBe(6)
    expect(lineOf(res.body, key('b')).make).toBe(3)
    const over = await onHand(res.body._id, key('a'), 9)
    expect(over.body.make).toBe(0)
  })

  it('typing on hand recomputes make and unticks a ticked line', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5, { batch: 2 }), line('b', 4)])
    await tick(sheet._id, key('a'), true)
    await tick(sheet._id, key('b'), true)
    const res = await onHand(sheet._id, key('a'), 1, STAFF)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ key: key('a'), onHand: 1, make: 4, done: null })
    const stored = await db('dailyPrepSheets').findOne({ _id: sheet._id })
    expect(lineOf(stored, key('a'))).toMatchObject({ onHand: 1, make: 4 })
    expect(lineOf(stored, key('a')).done).toBeUndefined()
    expect(lineOf(stored, key('b')).done).toBeDefined()
    // same make after the amount: the tick stays
    await tick(sheet._id, key('a'), true)
    const same = await onHand(sheet._id, key('a'), 1.5)
    expect(same.body.make).toBe(4)
    expect(same.body.done).toMatchObject({ by: 'own1' })
    const cleared = await onHand(sheet._id, key('a'), null)
    expect(cleared.body).toMatchObject({ onHand: null, make: 6, done: null })
    expect(lineOf(await db('dailyPrepSheets').findOne({ _id: sheet._id }), key('a')).onHand).toBeUndefined()
    expect((await onHand(sheet._id, key('a'), -1)).status).toBe(400)
  })

  it('updating keeps on hand and ticks of lines whose make did not change', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5), line('b', 4), line('c', 1)])
    await onHand(sheet._id, key('a'), 2)
    await tick(sheet._id, key('a'), true)
    await tick(sheet._id, key('b'), true)
    const res = await save(TODAY, [line('a', 5), line('b', 6), line('c', 1), line('d', 3)])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ changed: 1, added: 1, removed: 0 })
    const a = lineOf(res.body, key('a'))
    expect(a).toMatchObject({ onHand: 2, make: 3 })
    expect(a.done).toMatchObject({ by: 'own1' })
    const b = lineOf(res.body, key('b'))
    expect(b.done).toBeUndefined()
    expect(b).toMatchObject({ make: 6, changedFrom: 4 })
    expect(lineOf(res.body, key('d')).done).toBeUndefined()
  })

  it('a line that left the par list is dropped', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5), line('b', 4)])
    await tick(sheet._id, key('b'), true)
    const res = await save(TODAY, [line('a', 5)])
    expect(res.body).toMatchObject({ changed: 0, added: 0, removed: 1 })
    expect(res.body.lines.map(l => l.key)).toEqual([key('a')])
    expect((await db('dailyPrepSheets').findOne({ _id: sheet._id })).lines).toHaveLength(1)
  })

  it('unticked lines of the last seven days carry over once and are marked', async () => {
    const yesterday = shiftPrepDay(TODAY, -1)
    const old = (id, make, extra = {}) => ({ key: key(id), recipeId: id, name: `prep ${id}`, station: 'hot', unit: 'kg', par: make, make, ...extra })
    await db('dailyPrepSheets').insertMany([
      { _id: 'old-far', businessId: 'b1', sheetDate: shiftPrepDay(TODAY, -3), savedAt: 1, savedBy: 'x', savedByName: 'x', createdAt: 1, updatedAt: 1, createdBy: 'x', schemaVersion: 2, lines: [old('z', 9)] },
      {
        _id: 'old-1', businessId: 'b1', sheetDate: yesterday, savedAt: 1, savedBy: 'x', savedByName: 'x', createdAt: 1, updatedAt: 1, createdBy: 'x', schemaVersion: 2,
        lines: [old('a', 5), old('b', 3, { done: { by: 'x', byName: 'x', at: 1 } }), old('c', 0), old('d', 2)],
      },
      { _id: 'old-other', businessId: 'b2', sheetDate: yesterday, savedAt: 1, savedBy: 'x', savedByName: 'x', createdAt: 1, updatedAt: 1, createdBy: 'x', schemaVersion: 2, lines: [old('q', 7)] },
    ])
    const res = await save(TODAY, [line('a', 6)])
    expect(res.status).toBe(201)
    expect(res.body.lines.map(l => l.key).sort()).toEqual([key('a'), key('d')])
    expect(lineOf(res.body, key('a'))).toMatchObject({ par: 6, make: 6, carriedFrom: yesterday })
    expect(lineOf(res.body, key('d'))).toMatchObject({ make: 2, carriedFrom: yesterday })
    // refreshing does not carry again, and keeps the carried line even when it is not sent
    const refreshed = await save(TODAY, [line('a', 6)])
    expect(refreshed.body.lines.map(l => l.key).sort()).toEqual([key('a'), key('d')])
    expect(refreshed.body.removed).toBe(0)
    // a day with no sheet in the last seven days carries nothing
    await db('dailyPrepSheets').deleteOne({ businessId: 'b1', sheetDate: TODAY })
    const far = await save(shiftPrepDay(TODAY, 7), [line('a', 1)])
    expect(far.status).toBe(201)
    expect(far.body.lines.map(l => l.key)).toEqual([key('a')])
  })

  it('any member may tick and type on hand and the tick holds the name and the time', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5), line('b', 4)])
    const before = Date.now()
    const res = await tick(sheet._id, key('a'), true, STAFF_2)
    expect(res.status).toBe(200)
    expect(res.body.done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(res.body.done.at).toBeGreaterThanOrEqual(before)
    const stored = await db('dailyPrepSheets').findOne({ _id: sheet._id })
    expect(lineOf(stored, key('a')).done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(lineOf(stored, key('b')).done).toBeUndefined()
    expect((await tick(sheet._id, key('a'), true, CONSULTANT)).body.done.by).toBe('cons1')
    expect((await onHand(sheet._id, key('b'), 1, STAFF)).status).toBe(200)
    expect((await read(TODAY, STAFF_2)).status).toBe(200)
    const off = await tick(sheet._id, key('a'), false, STAFF)
    expect(off.body.done).toBeNull()
    const missingKey = await tick(sheet._id, 'zz|kg|hot', true)
    expect(missingKey.status).toBe(404)
    expect(missingKey.body.error).toBe('LINE_NOT_FOUND')
  })

  it('a tick on a line of another business is 404', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5)])
    const res = await tick(sheet._id, key('a'), true, OWNER_2)
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('LINE_NOT_FOUND')
    expect((await onHand(sheet._id, key('a'), 1, OWNER_2)).status).toBe(404)
    expect(lineOf(await db('dailyPrepSheets').findOne({ _id: sheet._id }), key('a')).done).toBeUndefined()
    expect((await remove(sheet._id, OWNER_2)).status).toBe(404)
    expect((await read(TODAY, OWNER_2)).status).toBe(404)
  })

  it("staff may not delete another member's sheet", async () => {
    const byStaff = await save(TODAY, [line('a', 5)], STAFF)
    expect(byStaff.status).toBe(201)
    expect(byStaff.body.createdBy).toBe('st1')
    expect((await remove(byStaff.body._id, STAFF_2)).status).toBe(403)
    expect(await db('dailyPrepSheets').countDocuments({})).toBe(1)
    expect((await remove(byStaff.body._id, STAFF)).status).toBe(204)
    const byOwner = await save(TODAY, [line('a', 5)])
    expect((await remove(byOwner.body._id, STAFF)).status).toBe(403)
    expect((await remove(byOwner.body._id, CONSULTANT)).status).toBe(204)
    const third = await save(TODAY, [line('a', 5)], STAFF)
    expect((await remove(third.body._id, OWNER)).status).toBe(204)
    expect(await db('dailyPrepSheets').countDocuments({})).toBe(0)
  })

  it('a bad date, a day more than 7 days ahead, or a sheet over 300 lines is 400', async () => {
    for (const date of ['2026-02-30', 'nope', shiftPrepDay(TODAY, 8), shiftPrepDay(TODAY, -1)]) {
      const res = await save(date, [line('a', 1)])
      expect(res.status, date).toBe(400)
      expect(res.body.error, date).toBe('BAD_DATE')
    }
    const bad = await read('2026-13-01')
    expect(bad.status).toBe(400)
    expect(bad.body.error).toBe('BAD_DATE')
    expect((await save(shiftPrepDay(TODAY, 7), [line('a', 1)])).status).toBe(201)
    const many = Array.from({ length: 301 }, (_, i) => line(`p${i}`, 1))
    expect((await save(TODAY, many)).status).toBe(400)
    const exact = Array.from({ length: 300 }, (_, i) => line(`p${i}`, 1))
    expect((await save(TODAY, exact)).status).toBe(201)
    await db('dailyPrepSheets').deleteMany({})
    expect((await request(app).put(`${URL}/${TODAY}`).set(as(OWNER)).send({ lines: [{ ...line('a', 1), done: { by: 'x', byName: 'x', at: 1 } }] })).status).toBe(400)
    expect((await request(app).put(`${URL}/${TODAY}`).set(as(OWNER)).send({ lines: [line('a', 1)], price: 5 })).status).toBe(400)
    expect(await db('dailyPrepSheets').countDocuments({})).toBe(0)
  })

  it('module dish_analysis off is 403', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 1)])
    expect((await read(TODAY, OWNER_OFF)).status).toBe(403)
    expect((await save(TODAY, [line('a', 1)], OWNER_OFF)).status).toBe(403)
    expect((await tick(sheet._id, key('a'), true, OWNER_OFF)).status).toBe(403)
    expect((await onHand(sheet._id, key('a'), 1, OWNER_OFF)).status).toBe(403)
    expect((await remove(sheet._id, OWNER_OFF)).status).toBe(403)
    expect(await db('dailyPrepSheets').countDocuments({ businessId: 'b3' })).toBe(0)
  })

  it('deleting a business removes its sheets', async () => {
    await save(TODAY, [line('a', 1)])
    await save(TODAY, [line('a', 1)], OWNER_2)
    const business = await db('businesses').findOne({ _id: 'b1' })
    const counts = await deleteBusinessServerData(testDb(), business)
    expect(counts.dailyPrepSheets).toBe(1)
    expect(await db('dailyPrepSheets').countDocuments({ businessId: 'b1' })).toBe(0)
    expect(await db('dailyPrepSheets').countDocuments({ businessId: 'b2' })).toBe(1)
  })
})
