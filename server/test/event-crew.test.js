'use strict'
/** Plan 852 - the crew roster of an event: schema bounds and the owner-only (money-class) write rule. */

const request = require('supertest')
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const S = { ...require('../generated/schemas/entities'), ...require('../generated/schemas/entities/menu-event.schema') }

let app

beforeAll(async () => {
  app = await buildTestApp()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  await testDb().collection('menuEvents').deleteMany({})
})

const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
const URL = '/api/v1/data/menuEvents'

const ROW = { id: 'm1', name: 'דני', roleKey: 'w', roleName: 'מלצר', phone: '050-1234567', callTime: '17:30', note: 'בר' }
const raw = _id => testDb().collection('menuEvents').findOne({ _id })

async function seed(_id, createdBy, body = {}) {
  await testDb().collection('menuEvents').insertOne(
    stored(menuEventBody({ eventDate: '2026-12-01', ...body }), { _id, userId: createdBy, businessId: 'b1', createdBy, _masterId: _id, _userModified: false })
  )
}

describe('crew schema', () => {
  const eventWith = crew => S.menuEventSchema.safeParse(stored(menuEventBody({ eventDate: '2026-12-01' }), {
    _id: 'e1', userId: 'own1', businessId: 'b1', createdBy: 'own1', _masterId: 'e1', _userModified: false,
    stageHistory: [], notes: [], ...(crew !== undefined && { crew }),
  }))
  const row = (extra = {}) => ({ ...ROW, ...extra })

  it('accepts a crew row, a minimal row and a cleared call time', () => {
    expect(S.crewMemberSchema.safeParse(row()).success).toBe(true)
    expect(S.crewMemberSchema.safeParse({ id: 'm2', name: 'רון' }).success).toBe(true)
    expect(S.crewMemberSchema.safeParse(row({ callTime: '' })).success).toBe(true)
  })

  it.each([
    ['an empty name', { name: '' }],
    ['a blank name', { name: '   ' }],
    ['a call time of 25:00', { callTime: '25:00' }],
    ['a call time without a colon', { callTime: '1730' }],
    ['a name over 80 characters', { name: 'א'.repeat(81) }],
    ['a phone over 30 characters', { phone: '0'.repeat(31) }],
    ['a note over 200 characters', { note: 'א'.repeat(201) }],
    ['an unknown field (pay)', { rate: 80 }],
  ])('refuses %s', (_name, extra) => {
    expect(S.crewMemberSchema.safeParse(row(extra)).success).toBe(false)
  })

  it('refuses a 61st row on an event', () => {
    expect(eventWith(Array.from({ length: 60 }, (_, i) => row({ id: 'm' + i }))).success).toBe(true)
    expect(eventWith(Array.from({ length: 61 }, (_, i) => row({ id: 'm' + i }))).success).toBe(false)
  })

  it('an event without crew still validates', () => {
    expect(eventWith(undefined).success).toBe(true)
  })

  it('crew is an owner-only money field', () => {
    const { MONEY_FIELDS } = require('../generated/schemas/money-fields')
    expect(MONEY_FIELDS.menuEvents).toContain('crew')
  })
})

describe('crew through the generic menuEvents routes', () => {
  it('the owner saves a crew and reads it back', async () => {
    await seed('e1', 'own1')
    const res = await request(app).put(`${URL}/e1`).set(as(OWNER)).send({ crew: [ROW] })
    expect(res.status).toBe(200)
    expect((await raw('e1')).crew).toEqual([ROW])
    const get = await request(app).get(`${URL}/e1`).set(as(OWNER))
    expect(get.status).toBe(200)
    expect(get.body.crew).toEqual([ROW])
  })

  it('an empty array clears the stored crew', async () => {
    await seed('e1', 'own1', { crew: [ROW] })
    const res = await request(app).put(`${URL}/e1`).set(as(OWNER)).send({ crew: [] })
    expect(res.status).toBe(200)
    expect((await raw('e1')).crew).toEqual([])
  })

  it('the owner write of a bad row is refused (400) and nothing is stored', async () => {
    await seed('e1', 'own1')
    const res = await request(app).put(`${URL}/e1`).set(as(OWNER)).send({ crew: [{ ...ROW, callTime: '25:00' }] })
    expect(res.status).toBe(400)
    expect((await raw('e1')).crew).toBeUndefined()
  })

  it('a staff change of the crew on his own event is refused (403) and nothing is stored', async () => {
    await seed('e-st', 'st1', { crew: [ROW] })
    const res = await request(app).put(`${URL}/e-st`).set(as(STAFF)).send({ crew: [{ ...ROW, name: 'אחר' }] })
    expect(res.status).toBe(403)
    expect((await raw('e-st')).crew).toEqual([ROW])
  })

  it('a staff save that sends the crew unchanged keeps working', async () => {
    await seed('e-st', 'st1', { crew: [ROW] })
    const res = await request(app).put(`${URL}/e-st`).set(as(STAFF)).send({ name: 'שם חדש', crew: [ROW] })
    expect(res.status).toBe(200)
    const doc = await raw('e-st')
    expect(doc.name).toBe('שם חדש')
    expect(doc.crew).toEqual([ROW])
  })
})
