'use strict'
/** Plan 859 (R-02): the daily prep sheet by station — create, make formula, shelf amount, merge, carry-over, ticks, roles, tenancy. */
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

const line = (recipeId, par, extra = {}) => ({ recipeId, name: `prep ${recipeId}`, station: 'hot', unit: 'kg', par, ...extra })
const keyOf = recipeId => `${recipeId}|kg|hot`
const save = (date, lines, who = OWNER) => request(app).put(`${URL}/${date}`).set(as(who)).send({ lines })
const get = (query, who = OWNER) => request(app).get(`${URL}${query}`).set(as(who))
const tick = (id, key, done, who = OWNER) => request(app).put(`${URL}/${id}/lines/done`).set(as(who)).send({ key, done })
const onHand = (id, key, value, who = OWNER) => request(app).put(`${URL}/${id}/lines/on-hand`).set(as(who)).send({ key, onHand: value })
const remove = (id, who = OWNER) => request(app).delete(`${URL}/${id}`).set(as(who))
const lineOf = (sheet, recipeId) => sheet.lines.find(l => l.key === keyOf(recipeId))
const stored = id => db('dailyPrepSheets').findOne({ _id: id })

/** A past sheet put straight into the store (the route only creates today and ahead). */
const pastSheet = (date, lines, businessId = 'b1') => db('dailyPrepSheets').insertOne({
  _id: `past-${date}-${businessId}`, schemaVersion: 2, businessId, createdBy: 'own1', createdAt: 1, updatedAt: 1,
  sheetDate: date, savedAt: 1, savedBy: 'own1', savedByName: 'owner', lines,
})
const pastLine = (recipeId, make, extra = {}) => ({ key: keyOf(recipeId), recipeId, name: `prep ${recipeId}`, station: 'hot', unit: 'kg', par: make, make, ...extra })

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['dish_analysis'] },
    { _id: 'b3', name: 'three', ownerId: 'own3', createdAt: 1, modules: ['events'] },
    { _id: 'bHome', name: 'home', ownerId: 'cons1', createdAt: 1 },
  ])
  await db('businessAccess').insertOne({ _id: 'g1', userId: 'cons1', businessId: 'b1', role: 'consultant', grantedBy: 'x', grantedByName: 'x', grantedAt: 1 })
  clearModuleCache()
})

describe('daily prep sheets', () => {
  it('creates one sheet per day from the sent lines and answers it', async () => {
    const first = await save(TODAY, [line('a', 2), line('b', 1, { station: '' })])
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({ sheetDate: TODAY, businessId: 'b1', createdBy: 'own1', savedByName: 'owner', added: 2, changed: 0, removed: 0 })
    expect(first.body.lines.map(l => l.key)).toEqual(['a|kg|hot', 'b|kg|'])
    const again = await save(TODAY, [line('a', 2), line('b', 1, { station: '' })])
    expect(again.status).toBe(200)
    expect(await db('dailyPrepSheets').countDocuments({ businessId: 'b1' })).toBe(1)
    const day = await get(`?date=${TODAY}`)
    expect(day.status).toBe(200)
    expect(day.body._id).toBe(first.body._id)
    expect((await get('')).body._id).toBe(first.body._id)
    const missing = await get(`?date=${shiftPrepDay(TODAY, 1)}`)
    expect(missing.status).toBe(404)
    expect(missing.body.error).toBe('SHEET_NOT_FOUND')
  })

  it('make is par minus on hand rounded up to the batch and never below zero', async () => {
    const table = [
      [5, undefined, undefined, 5],
      [5, 1, undefined, 4],
      [5, 1, 2, 4],
      [5, 1, 2.5, 5],
      [5, 0.5, 2, 6],
      [5, 6, 2, 0],
      [0, undefined, 2, 0],
      [1, 0.3333, undefined, 0.667],
    ]
    for (const [par, have, batch, make] of table) expect(dailyPrepMake(par, have, batch), `${par} ${have} ${batch}`).toBe(make)
    const res = await save(TODAY, [line('a', 5, { batch: 2 }), line('b', 3), line('c', 0, { batch: 1 })])
    expect(lineOf(res.body, 'a').make).toBe(6)
    expect(lineOf(res.body, 'b').make).toBe(3)
    expect(lineOf(res.body, 'c').make).toBe(0)
    const full = await onHand(res.body._id, keyOf('a'), 9)
    expect(full.body.make).toBe(0)
  })

  it('typing on hand recomputes make and unticks a ticked line', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5, { batch: 2 }), line('b', 3)])
    await tick(sheet._id, keyOf('a'), true)
    const res = await onHand(sheet._id, keyOf('a'), 1)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ key: keyOf('a'), onHand: 1, make: 4, done: null })
    let a = lineOf(await stored(sheet._id), 'a')
    expect(a).toMatchObject({ onHand: 1, make: 4 })
    expect(a.done).toBeUndefined()
    await tick(sheet._id, keyOf('a'), true)
    const same = await onHand(sheet._id, keyOf('a'), 1.5)
    expect(same.body.make).toBe(4)
    expect(same.body.done).toMatchObject({ by: 'own1' })
    const cleared = await onHand(sheet._id, keyOf('a'), null)
    expect(cleared.body).toMatchObject({ onHand: null, make: 6, done: null })
    a = lineOf(await stored(sheet._id), 'a')
    expect(a.onHand).toBeUndefined()
    expect(a.make).toBe(6)
    expect((await onHand(sheet._id, keyOf('a'), -1)).status).toBe(400)
    expect((await onHand(sheet._id, keyOf('zz'), 1)).status).toBe(404)
  })

  it('updating keeps on hand and ticks of lines whose make did not change', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 5, { batch: 2 }), line('b', 3)])
    await onHand(sheet._id, keyOf('a'), 1)
    await tick(sheet._id, keyOf('a'), true)
    await tick(sheet._id, keyOf('b'), true)
    const res = await save(TODAY, [line('a', 5, { batch: 2, name: 'renamed' }), line('b', 4), line('c', 1)])
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ changed: 1, added: 1, removed: 0 })
    const a = lineOf(res.body, 'a')
    expect(a).toMatchObject({ name: 'renamed', onHand: 1, make: 4 })
    expect(a.done).toMatchObject({ by: 'own1' })
    expect(a.changedFrom).toBeUndefined()
    const b = lineOf(res.body, 'b')
    expect(b.make).toBe(4)
    expect(b.changedFrom).toBe(3)
    expect(b.done).toBeUndefined()
    expect(lineOf(res.body, 'c').done).toBeUndefined()
    expect(lineOf(await stored(sheet._id), 'a').done.by).toBe('own1')
  })

  it('a line that left the par list is dropped', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 2), line('b', 1)])
    await tick(sheet._id, keyOf('b'), true)
    const res = await save(TODAY, [line('a', 2)])
    expect(res.body).toMatchObject({ changed: 0, added: 0, removed: 1 })
    expect(res.body.lines.map(l => l.key)).toEqual([keyOf('a')])
    expect((await stored(sheet._id)).lines).toHaveLength(1)
  })

  it('unticked lines of the last seven days carry over once and are marked', async () => {
    const twoDaysAgo = shiftPrepDay(TODAY, -2)
    await pastSheet(shiftPrepDay(TODAY, -9), [pastLine('old', 3)])
    await pastSheet(twoDaysAgo, [
      pastLine('a', 2),
      pastLine('x', 4, { batch: 2, onHand: 0 }),
      pastLine('done', 1, { done: { by: 'own1', byName: 'owner', at: 1 } }),
      pastLine('zero', 0),
    ])
    const res = await save(TODAY, [line('a', 2), line('b', 1)])
    expect(res.status).toBe(201)
    expect(res.body.lines.map(l => l.key)).toEqual([keyOf('a'), keyOf('b'), keyOf('x')])
    expect(lineOf(res.body, 'a').carriedFrom).toBe(twoDaysAgo)
    expect(lineOf(res.body, 'b').carriedFrom).toBeUndefined()
    expect(lineOf(res.body, 'x')).toMatchObject({ par: 4, batch: 2, make: 4, carriedFrom: twoDaysAgo })
    const refreshed = await save(TODAY, [line('a', 2), line('b', 1)])
    expect(refreshed.body.lines.map(l => l.key)).toEqual([keyOf('a'), keyOf('b'), keyOf('x')])
    expect(refreshed.body.removed).toBe(0)
    const tomorrow = await save(shiftPrepDay(TODAY, 1), [line('a', 2)])
    expect(tomorrow.body.lines.map(l => [l.key, l.carriedFrom])).toEqual([[keyOf('a'), TODAY], [keyOf('b'), TODAY], [keyOf('x'), TODAY]])
    await pastSheet(shiftPrepDay(TODAY, -3), [pastLine('q', 2)], 'b2')
    const other = await save(TODAY, [], OWNER_2)
    expect(other.body.lines.map(l => l.key)).toEqual([keyOf('q')])
  })

  it('any member may tick and type on hand and the tick holds the name and the time', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 2), line('b', 1)])
    const before = Date.now()
    const res = await tick(sheet._id, keyOf('a'), true, STAFF_2)
    expect(res.status).toBe(200)
    expect(res.body.done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(res.body.done.at).toBeGreaterThanOrEqual(before)
    expect(lineOf(await stored(sheet._id), 'a').done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(lineOf(await stored(sheet._id), 'b').done).toBeUndefined()
    expect((await tick(sheet._id, keyOf('a'), true, CONSULTANT)).body.done.by).toBe('cons1')
    expect((await onHand(sheet._id, keyOf('b'), 0.5, STAFF)).status).toBe(200)
    expect((await onHand(sheet._id, keyOf('b'), 0.25, CONSULTANT)).body.make).toBe(0.75)
    const off = await tick(sheet._id, keyOf('a'), false, STAFF)
    expect(off.body.done).toBeNull()
    expect(lineOf(await stored(sheet._id), 'a').done).toBeUndefined()
    expect((await get('', STAFF)).status).toBe(200)
    const missingKey = await tick(sheet._id, 'zz|kg|hot', true)
    expect(missingKey.status).toBe(404)
    expect(missingKey.body.error).toBe('LINE_NOT_FOUND')
  })

  it('a tick on a line of another business is 404', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 2)])
    const res = await tick(sheet._id, keyOf('a'), true, OWNER_2)
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('LINE_NOT_FOUND')
    expect((await onHand(sheet._id, keyOf('a'), 1, OWNER_2)).status).toBe(404)
    const kept = lineOf(await stored(sheet._id), 'a')
    expect(kept.done).toBeUndefined()
    expect(kept.onHand).toBeUndefined()
    expect((await remove(sheet._id, OWNER_2)).status).toBe(404)
    expect((await get('', OWNER_2)).status).toBe(404)
  })

  it('staff may not delete another member\'s sheet', async () => {
    const byStaff = await save(TODAY, [line('a', 2)], STAFF)
    expect(byStaff.status).toBe(201)
    expect(byStaff.body.createdBy).toBe('st1')
    expect((await remove(byStaff.body._id, STAFF_2)).status).toBe(403)
    expect(await db('dailyPrepSheets').countDocuments({})).toBe(1)
    expect((await remove(byStaff.body._id, STAFF)).status).toBe(204)
    const byOwner = await save(TODAY, [line('a', 2)])
    expect((await remove(byOwner.body._id, STAFF)).status).toBe(403)
    expect((await remove(byOwner.body._id, CONSULTANT)).status).toBe(204)
    const third = await save(TODAY, [line('a', 2)], STAFF)
    expect((await remove(third.body._id, OWNER)).status).toBe(204)
    expect(await db('dailyPrepSheets').countDocuments({})).toBe(0)
  })

  it('a bad date, a day more than 7 days ahead, or a sheet over 300 lines is 400', async () => {
    for (const query of ['?date=2026-02-30', '?date=2026-13-01', '?date=nope']) {
      const res = await get(query)
      expect(res.status, query).toBe(400)
      expect(res.body.error, query).toBe('BAD_DATE')
    }
    for (const date of ['2026-02-30', 'nope', shiftPrepDay(TODAY, 8), shiftPrepDay(TODAY, -1)]) {
      const res = await save(date, [line('a', 1)])
      expect(res.status, date).toBe(400)
      expect(res.body.error, date).toBe('BAD_DATE')
    }
    expect((await save(shiftPrepDay(TODAY, 7), [line('a', 1)])).status).toBe(201)
    const many = Array.from({ length: 301 }, (_, i) => line(`p${i}`, 1))
    expect((await save(TODAY, many)).status).toBe(400)
    expect((await save(TODAY, [{ ...line('a', 1), make: 3 }])).status).toBe(400)
    expect((await save(TODAY, [{ ...line('a', 1), done: { by: 'x', byName: 'x', at: 1 } }])).status).toBe(400)
    expect((await save(TODAY, [line('a', 1, { price: 5 })])).status).toBe(400)
    expect((await save(TODAY, [line('a', -1)])).status).toBe(400)
    expect(await db('dailyPrepSheets').countDocuments({ sheetDate: TODAY })).toBe(0)
  })

  it('module dish_analysis off is 403', async () => {
    const { body: sheet } = await save(TODAY, [line('a', 1)])
    expect((await get('', OWNER_OFF)).status).toBe(403)
    expect((await save(TODAY, [line('a', 1)], OWNER_OFF)).status).toBe(403)
    expect((await tick(sheet._id, keyOf('a'), true, OWNER_OFF)).status).toBe(403)
    expect((await onHand(sheet._id, keyOf('a'), 1, OWNER_OFF)).status).toBe(403)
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
