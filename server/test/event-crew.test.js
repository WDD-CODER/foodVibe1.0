'use strict'
/** Plan 852 - the crew list of an event: schema bounds, owner-only writes (a money field), read back. */

const request = require('supertest')
const { menuEventSchema, crewMemberSchema } = { ...require('../generated/schemas/entities'), ...require('../generated/schemas/entities/menu-event.schema') }
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { moneyFieldsChanged } = require('../utils/permissions')
const { buildTestApp, teardownTestApp, signTestToken } = require('./helpers/app')

const base = () => stored(menuEventBody(), { _id: 'e1', userId: 'u1' })
const person = (extra = {}) => ({ id: 'c1', name: 'דני', roleKey: 'w', roleName: 'מלצר', phone: '050-1234567', callTime: '17:30', note: 'עם רכב', ...extra })
const withCrew = crew => menuEventSchema.safeParse({ ...base(), crew })

describe('event crew (schema)', () => {
  it('accepts a crew row and an empty call time', () => {
    expect(withCrew([person()]).success).toBe(true)
    expect(withCrew([person({ callTime: '' })]).success).toBe(true)
    expect(withCrew([{ id: 'c2', name: 'רונית' }]).success).toBe(true)
  })

  it('an event without crew still validates', () => {
    expect(menuEventSchema.safeParse(base()).success).toBe(true)
  })

  it.each([
    ['an empty name', { name: '' }],
    ['a blank name', { name: '   ' }],
    ['a bad call time', { callTime: '25:00' }],
    ['a one-digit hour', { callTime: '7:30' }],
    ['an unknown field', { rate: 80 }]
  ])('refuses %s', (_label, extra) => {
    expect(crewMemberSchema.safeParse(person(extra)).success).toBe(false)
    expect(withCrew([person(extra)]).success).toBe(false)
  })

  it('refuses a 61st row', () => {
    const rows = n => Array.from({ length: n }, (_, i) => person({ id: 'c' + i }))
    expect(withCrew(rows(60)).success).toBe(true)
    expect(withCrew(rows(61)).success).toBe(false)
  })

  it('crew is a money field: a change of it is a money change', () => {
    const before = { ...base(), crew: [person()] }
    expect(moneyFieldsChanged('menuEvents', before, { ...before, crew: [person({ name: 'אחר' })] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', before, { ...before, crew: [] })).toBe(true)
    expect(moneyFieldsChanged('menuEvents', before, { ...before, name: 'שם אחר' })).toBe(false)
  })
})

describe('event crew (API)', () => {
  let app
  const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
  const STAFF = { userId: 'st1', name: 'staff', businessId: 'b1', businessRole: 'staff' }
  const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
  const body = { name: 'ערב', eventDate: '2026-12-24', guestCount: 40, eventType: 'wedding', servingType: '', sections: [] }

  beforeAll(async () => {
    app = await buildTestApp()
  }, 60000)

  afterAll(async () => {
    await teardownTestApp()
  })

  it('an owner saves the crew and reads it back; an empty array clears it', async () => {
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [person()] })
    expect([created.status, created.body.issues]).toEqual([201, undefined])
    const id = created.body._id
    const got = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(got.body.crew).toEqual([person()])

    const cleared = await request(app).put(`/api/v1/data/menuEvents/${id}`).set(as(OWNER)).send({ ...body, crew: [] })
    expect(cleared.status).toBe(200)
    const after = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(after.body.crew).toEqual([])
  })

  it('refuses a bad crew row with 400', async () => {
    const res = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [person({ callTime: '25:00' })] })
    expect(res.status).toBe(400)
  })

  it('a staff write that changes the crew does not change it', async () => {
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [person()] })
    const id = created.body._id
    const res = await request(app).put(`/api/v1/data/menuEvents/${id}`).set(as(STAFF)).send({ ...body, crew: [person({ name: 'מישהו אחר' })] })
    expect([200, 403]).toContain(res.status)
    const after = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(after.body.crew).toEqual([person()])
  })

  it('an event without crew still saves', async () => {
    const res = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send(body)
    expect(res.status).toBe(201)
  })
})
