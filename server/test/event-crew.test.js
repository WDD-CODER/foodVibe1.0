'use strict'
/** Plan 852 - the crew of an event: schema bounds, and crew as an owner-only (money) field. */

const request = require('supertest')
const { menuEventSchema } = require('../generated/schemas/entities')
const { crewMemberSchema } = require('../generated/schemas/entities/menu-event.schema')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { buildTestApp, teardownTestApp, signTestToken } = require('./helpers/app')

const base = () => stored(menuEventBody(), { _id: 'e1', userId: 'u1' })
const row = (extra = {}) => ({ id: 'c1', name: 'דני', roleKey: 'w', roleName: 'מלצר', phone: '0501234567', callTime: '17:30', note: 'עם רכב', ...extra })
const eventWith = crew => menuEventSchema.safeParse({ ...base(), crew })

describe('event crew (schema)', () => {
  it('accepts a full row, a name-only row and an empty call time', () => {
    expect(crewMemberSchema.safeParse(row()).success).toBe(true)
    expect(crewMemberSchema.safeParse({ id: 'c2', name: 'רוני' }).success).toBe(true)
    expect(crewMemberSchema.safeParse(row({ callTime: '' })).success).toBe(true)
  })

  it('refuses an empty name, a bad call time and an unknown field', () => {
    expect(crewMemberSchema.safeParse(row({ name: '' })).success).toBe(false)
    expect(crewMemberSchema.safeParse(row({ name: '   ' })).success).toBe(false)
    expect(crewMemberSchema.safeParse(row({ callTime: '25:00' })).success).toBe(false)
    expect(crewMemberSchema.safeParse(row({ callTime: '7:30' })).success).toBe(false)
    expect(crewMemberSchema.safeParse(row({ rate: 50 })).success).toBe(false)
  })

  it('refuses a 61st row on an event', () => {
    expect(eventWith(Array.from({ length: 60 }, (_, i) => row({ id: 'c' + i }))).success).toBe(true)
    expect(eventWith(Array.from({ length: 61 }, (_, i) => row({ id: 'c' + i }))).success).toBe(false)
  })

  it('an event without crew still validates', () => {
    expect(menuEventSchema.safeParse(base()).success).toBe(true)
  })
})

describe('event crew (API)', () => {
  let app
  const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
  const STAFF = { userId: 'st1', name: 'עובד', businessId: 'b1', businessRole: 'staff' }
  const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
  const body = { name: 'ערב', eventDate: '2026-12-24', guestCount: 40, eventType: 'wedding', servingType: '', sections: [] }

  beforeAll(async () => {
    app = await buildTestApp()
  }, 60000)

  afterAll(async () => {
    await teardownTestApp()
  })

  it('the owner saves the crew and reads it back', async () => {
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [row()] })
    expect([created.status, created.body.issues]).toEqual([201, undefined])
    const got = await request(app).get(`/api/v1/data/menuEvents/${created.body._id}`).set(as(OWNER))
    expect(got.status).toBe(200)
    expect(got.body.crew).toEqual([row()])
  })

  it('a staff write that changes the crew is refused or ignored', async () => {
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [row()] })
    const id = created.body._id
    const put = await request(app).put(`/api/v1/data/menuEvents/${id}`).set(as(STAFF)).send({ ...body, crew: [row({ name: 'אחר' })] })
    const after = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(after.status).toBe(200)
    expect(after.body.crew).toEqual([row()])
    expect([200, 403]).toContain(put.status)
  })

  it('the owner clears the crew with an empty array', async () => {
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send({ ...body, crew: [row()] })
    const id = created.body._id
    const put = await request(app).put(`/api/v1/data/menuEvents/${id}`).set(as(OWNER)).send({ ...body, crew: [] })
    expect(put.status).toBe(200)
    const after = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(after.body.crew).toEqual([])
  })
})
