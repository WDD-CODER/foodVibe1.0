'use strict'
/** Plan 848 (C-07): live prep sheets — save, merge on update, tick with who and when, the day list, roles, tenancy. */
const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { clearModuleCache } = require('../middleware/require-module')
const { deleteBusinessServerData } = require('../services/business')
const { israelDayOf, shiftPrepDay } = require('../generated/schemas/entities')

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
const URL = '/api/v1/prep-sheets'
const TODAY = israelDayOf(Date.now())

const line = (prepId, qty, extra = {}) => ({
  key: `${prepId}|kg|hot`, name: `prep ${prepId}`, qty, unit: 'kg', station: 'hot', category: '', forDishes: ['dish'], ...extra,
})
const body = (lines, extra = {}) => ({ eventName: 'Wedding', eventDate: TODAY, eventUpdatedAt: 10, guests: 80, lines, ...extra })
const save = (eventId, b, who = OWNER) => request(app).put(`${URL}/event/${eventId}`).set(as(who)).send(b)
const tick = (id, key, done, who = OWNER) => request(app).put(`${URL}/${id}/lines/done`).set(as(who)).send({ key, done })
const tickAt = (id, key, at, who = OWNER) => request(app).put(`${URL}/${id}/lines/done`).set(as(who)).send({ key, done: true, at })
const list = (query, who = OWNER) => request(app).get(`${URL}${query}`).set(as(who))
const remove = (id, who = OWNER) => request(app).delete(`${URL}/${id}`).set(as(who))
const lineOf = (sheet, key) => sheet.lines.find(l => l.key === key)

beforeEach(async () => {
  for (const c of await testDb().listCollections().toArray()) if (c.type === 'collection') await db(c.name).deleteMany({})
  await db('businesses').insertMany([
    { _id: 'b1', name: 'one', ownerId: 'own1', createdAt: 1, modules: ['events'] },
    { _id: 'b2', name: 'two', ownerId: 'own2', createdAt: 1, modules: ['events'] },
    { _id: 'b3', name: 'three', ownerId: 'own3', createdAt: 1, modules: ['monthly_plan'] },
    { _id: 'bHome', name: 'home', ownerId: 'cons1', createdAt: 1 },
  ])
  const own = ['e1', 'e2', 'e3', 'e-today', 'e-later', 'e-tomorrow-a', 'e-tomorrow-b'].map(_id => ({ _id, businessId: 'b1' }))
  await db('menuEvents').insertMany([...own, { _id: 'e-other', businessId: 'b2' }])
  await db('businessAccess').insertOne({ _id: 'g1', userId: 'cons1', businessId: 'b1', role: 'consultant', grantedBy: 'x', grantedByName: 'x', grantedAt: 1 })
  clearModuleCache()
})

describe('prep sheets', () => {
  it('saves one live sheet per event and answers it on the day list', async () => {
    const first = await save('e1', body([line('a', 2), line('b', 1)]))
    expect(first.status).toBe(201)
    expect(first.body).toMatchObject({ eventId: 'e1', businessId: 'b1', createdBy: 'own1', savedBy: 'own1', savedByName: 'owner', added: 2, changed: 0, removed: 0 })
    const again = await save('e1', body([line('a', 2), line('b', 1)]))
    expect(again.status).toBe(200)
    expect(await db('prepSheets').countDocuments({ businessId: 'b1' })).toBe(1)
    const day = await list('')
    expect(day.status).toBe(200)
    expect(day.body.sheets.map(s => s.eventId)).toEqual(['e1'])
    expect(day.body.sheets[0].lines).toHaveLength(2)
    expect((await list('/event/e1')).body._id).toBe(first.body._id)
    const missing = await list('/event/e9')
    expect(missing.status).toBe(404)
    expect(missing.body.error).toBe('SHEET_NOT_FOUND')
  })

  it('a new sheet needs a live event of the caller\'s own business', async () => {
    await db('menuEvents').insertOne({ _id: 'e-trashed', businessId: 'b1', deletedAt: 1 })
    for (const eventId of ['e-other', 'made-up-id', 'e-trashed']) {
      const res = await save(eventId, body([line('a', 1)]))
      expect(res.status, eventId).toBe(404)
      expect(res.body, eventId).toEqual({ error: 'Event not found' })
    }
    expect(await db('prepSheets').countDocuments({})).toBe(0)
  })

  it('a tick with an earlier time keeps that time', async () => {
    const { body: sheet } = await save('e1', body([line('a', 1)]))
    const earlier = Date.now() - 3 * 60 * 60 * 1000
    const res = await tickAt(sheet._id, 'a|kg|hot', earlier)
    expect(res.status).toBe(200)
    expect(res.body.done).toMatchObject({ by: 'own1', at: earlier })
  })

  it('a tick time in the future or older than 7 days is replaced by the server time', async () => {
    const { body: sheet } = await save('e1', body([line('a', 1)]))
    const before = Date.now()
    const future = await tickAt(sheet._id, 'a|kg|hot', before + 60 * 60 * 1000)
    expect(future.status).toBe(200)
    expect(future.body.done.at).toBeGreaterThanOrEqual(before)
    expect(future.body.done.at).toBeLessThan(before + 60 * 1000)
    const old = await tickAt(sheet._id, 'a|kg|hot', before - 8 * 24 * 60 * 60 * 1000)
    expect(old.body.done.at).toBeGreaterThanOrEqual(before)
    expect((await tickAt(sheet._id, 'a|kg|hot', 'x')).status).toBe(400)
  })

  it('a tick without a time still gets the server time', async () => {
    const { body: sheet } = await save('e1', body([line('a', 1)]))
    const before = Date.now()
    const res = await tick(sheet._id, 'a|kg|hot', true)
    expect(res.body.done.at).toBeGreaterThanOrEqual(before)
  })

  it('saving again keeps the ticks of lines whose quantity did not change', async () => {
    const { body: sheet } = await save('e1', body([line('a', 2.5), line('b', 1)]))
    expect((await tick(sheet._id, 'a|kg|hot', true)).status).toBe(200)
    const res = await save('e1', body([line('a', 2.5004), line('b', 1)], { eventUpdatedAt: 20 }))
    expect(res.status).toBe(200)
    expect(res.body.changed).toBe(0)
    expect(lineOf(res.body, 'a|kg|hot').done).toMatchObject({ by: 'own1', byName: 'owner' })
    expect(lineOf(res.body, 'a|kg|hot').changedFrom).toBeUndefined()
    const stored = await db('prepSheets').findOne({ _id: sheet._id })
    expect(stored.eventUpdatedAt).toBe(20)
    expect(lineOf(stored, 'a|kg|hot').done.by).toBe('own1')
  })

  it('a line whose quantity changed is unticked and remembers the old quantity', async () => {
    const { body: sheet } = await save('e1', body([line('a', 2), line('b', 1)]))
    await tick(sheet._id, 'a|kg|hot', true)
    const res = await save('e1', body([line('a', 3), line('b', 1), line('c', 4)]))
    expect(res.body).toMatchObject({ changed: 1, added: 1, removed: 0 })
    const a = lineOf(res.body, 'a|kg|hot')
    expect(a.done).toBeUndefined()
    expect(a.qty).toBe(3)
    expect(a.changedFrom).toBe(2)
    expect(lineOf(res.body, 'c|kg|hot').done).toBeUndefined()
  })

  it('a line that left the event is dropped', async () => {
    const { body: sheet } = await save('e1', body([line('a', 2), line('b', 1)]))
    await tick(sheet._id, 'b|kg|hot', true)
    const res = await save('e1', body([line('a', 2)]))
    expect(res.body).toMatchObject({ changed: 0, added: 0, removed: 1 })
    expect(res.body.lines.map(l => l.key)).toEqual(['a|kg|hot'])
    expect((await db('prepSheets').findOne({ _id: sheet._id })).lines).toHaveLength(1)
  })

  it('any member may tick and untick a line, and the tick holds the name and the time', async () => {
    const { body: sheet } = await save('e1', body([line('a', 2), line('b', 1)]))
    const before = Date.now()
    const res = await tick(sheet._id, 'a|kg|hot', true, STAFF_2)
    expect(res.status).toBe(200)
    expect(res.body.done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(res.body.done.at).toBeGreaterThanOrEqual(before)
    const stored = await db('prepSheets').findOne({ _id: sheet._id })
    expect(lineOf(stored, 'a|kg|hot').done).toMatchObject({ by: 'st2', byName: 'Avi' })
    expect(lineOf(stored, 'b|kg|hot').done).toBeUndefined()
    expect((await tick(sheet._id, 'a|kg|hot', true, CONSULTANT)).body.done.by).toBe('cons1')
    const off = await tick(sheet._id, 'a|kg|hot', false, STAFF)
    expect(off.status).toBe(200)
    expect(off.body.done).toBeNull()
    expect(lineOf(await db('prepSheets').findOne({ _id: sheet._id }), 'a|kg|hot').done).toBeUndefined()
    const missingKey = await tick(sheet._id, 'zz|kg|hot', true)
    expect(missingKey.status).toBe(404)
    expect(missingKey.body.error).toBe('LINE_NOT_FOUND')
  })

  it('a tick on a line of another business is 404', async () => {
    const { body: sheet } = await save('e1', body([line('a', 2)]))
    const res = await tick(sheet._id, 'a|kg|hot', true, OWNER_2)
    expect(res.status).toBe(404)
    expect(res.body.error).toBe('LINE_NOT_FOUND')
    expect(lineOf(await db('prepSheets').findOne({ _id: sheet._id }), 'a|kg|hot').done).toBeUndefined()
    expect((await remove(sheet._id, OWNER_2)).status).toBe(404)
    expect((await list('/event/e1', OWNER_2)).status).toBe(404)
  })

  it('staff may save, tick and read but only the creator or the owner may delete', async () => {
    const byStaff = await save('e1', body([line('a', 2)]), STAFF)
    expect(byStaff.status).toBe(201)
    expect(byStaff.body.createdBy).toBe('st1')
    const updated = await save('e1', body([line('a', 3)]), STAFF_2)
    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({ createdBy: 'st1', savedBy: 'st2', savedByName: 'Avi' })
    expect((await tick(byStaff.body._id, 'a|kg|hot', true, STAFF_2)).status).toBe(200)
    expect((await list('', STAFF_2)).body.sheets).toHaveLength(1)
    const refused = await remove(byStaff.body._id, STAFF_2)
    expect(refused.status).toBe(403)
    expect(await db('prepSheets').countDocuments({})).toBe(1)
    expect((await remove(byStaff.body._id, STAFF)).status).toBe(204)
    const byOwner = await save('e2', body([line('a', 2)]))
    expect((await remove(byOwner.body._id, STAFF)).status).toBe(403)
    expect((await remove(byOwner.body._id, CONSULTANT)).status).toBe(204)
    const third = await save('e3', body([line('a', 2)]), STAFF)
    expect((await remove(third.body._id, OWNER)).status).toBe(204)
    expect(await db('prepSheets').countDocuments({})).toBe(0)
  })

  it('the list answers only the asked days, the caller\'s business only, ordered by event day', async () => {
    const tomorrow = shiftPrepDay(TODAY, 1)
    const later = shiftPrepDay(TODAY, 5)
    await save('e-later', body([line('a', 1)], { eventDate: later, eventName: 'Later' }))
    await save('e-tomorrow-b', body([line('a', 1)], { eventDate: tomorrow, eventName: 'Bat' }))
    await save('e-tomorrow-a', body([line('a', 1)], { eventDate: tomorrow, eventName: 'Alef' }))
    await save('e-today', body([line('a', 1)], { eventName: 'Today' }))
    await save('e-other', body([line('a', 1)], { eventName: 'Other' }), OWNER_2)
    expect((await list('')).body.sheets.map(s => s.eventId)).toEqual(['e-today'])
    const week = await list(`?from=${TODAY}&to=${shiftPrepDay(TODAY, 6)}`)
    expect(week.body.sheets.map(s => s.eventId)).toEqual(['e-today', 'e-tomorrow-a', 'e-tomorrow-b', 'e-later'])
    expect(week.body).toMatchObject({ from: TODAY, to: shiftPrepDay(TODAY, 6) })
    expect((await list(`?from=${tomorrow}&to=${tomorrow}`)).body.sheets.map(s => s.eventId)).toEqual(['e-tomorrow-a', 'e-tomorrow-b'])
    expect((await list('', OWNER_2)).body.sheets.map(s => s.eventId)).toEqual(['e-other'])
    expect((await list('', CONSULTANT)).body.sheets.map(s => s.eventId)).toEqual(['e-today'])
  })

  it('a bad date, from after to, more than 62 days, or a sheet over 400 lines is 400', async () => {
    for (const query of ['?from=2026-02-30&to=2026-03-01', '?from=2026-13-01&to=2026-13-02', '?from=nope', `?from=${TODAY}&to=${shiftPrepDay(TODAY, -1)}`, `?from=${TODAY}&to=${shiftPrepDay(TODAY, 62)}`]) {
      const res = await list(query)
      expect(res.status, query).toBe(400)
      expect(res.body.error, query).toBe('BAD_RANGE')
    }
    expect((await list(`?from=${TODAY}&to=${shiftPrepDay(TODAY, 61)}`)).status).toBe(200)
    const many = Array.from({ length: 401 }, (_, i) => line(`p${i}`, 1))
    expect((await save('e1', body(many))).status).toBe(400)
    expect((await save('e1', body([line('a', 1)], { eventDate: '2026-02-30' }))).status).toBe(400)
    expect((await save('e1', body([line('a', 1), line('a', 2)]))).status).toBe(400)
    expect((await save('e1', body([{ ...line('a', 1), done: { by: 'x', byName: 'x', at: 1 } }]))).status).toBe(400)
    expect((await save('e1', body([line('a', 1)], { price: 5 }))).status).toBe(400)
    expect(await db('prepSheets').countDocuments({})).toBe(0)
  })

  it('module events off is 403', async () => {
    const { body: sheet } = await save('e1', body([line('a', 1)]))
    expect((await list('', OWNER_OFF)).status).toBe(403)
    expect((await save('e2', body([line('a', 1)]), OWNER_OFF)).status).toBe(403)
    expect((await tick(sheet._id, 'a|kg|hot', true, OWNER_OFF)).status).toBe(403)
    expect((await remove(sheet._id, OWNER_OFF)).status).toBe(403)
    expect(await db('prepSheets').countDocuments({ businessId: 'b3' })).toBe(0)
  })

  it('deleting a business removes its sheets', async () => {
    await save('e1', body([line('a', 1)]))
    await save('e-other', body([line('a', 1)]), OWNER_2)
    const business = await db('businesses').findOne({ _id: 'b1' })
    const counts = await deleteBusinessServerData(testDb(), business)
    expect(counts.prepSheets).toBe(1)
    expect(await db('prepSheets').countDocuments({ businessId: 'b1' })).toBe(0)
    expect(await db('prepSheets').countDocuments({ businessId: 'b2' })).toBe(1)
  })
})
