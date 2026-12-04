'use strict'
/** Plan 833 - an event holds an optional start and serve time (24-hour HH:MM, '' = cleared). */

const request = require('supertest')
const { menuEventSchema } = require('../generated/schemas/entities')
const { menuEventBody, stored } = require('./helpers/v2-docs')
const { buildTestApp, teardownTestApp, signTestToken } = require('./helpers/app')

const base = () => stored(menuEventBody(), { _id: 'e1', userId: 'u1' })

describe('menu event times (schema)', () => {
  it.each(['19:30', '00:00', '23:59', ''])('accepts %p', time => {
    expect(menuEventSchema.safeParse({ ...base(), startTime: time, serveTime: time }).success).toBe(true)
  })

  it.each(['25:00', '7:30', '19:60', '19:30:00'])('refuses %p', time => {
    expect(menuEventSchema.safeParse({ ...base(), startTime: time }).success).toBe(false)
    expect(menuEventSchema.safeParse({ ...base(), serveTime: time }).success).toBe(false)
  })

  it('stays valid without either time', () => {
    expect(menuEventSchema.safeParse(base()).success).toBe(true)
  })
})

describe('menu event times (API)', () => {
  let app
  const OWNER = { userId: 'own1', name: 'בעלים', businessId: 'b1', businessRole: 'owner' }
  const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })

  beforeAll(async () => {
    app = await buildTestApp()
  }, 60000)

  afterAll(async () => {
    await teardownTestApp()
  })

  it('saves both times, reads them back, and clears one with an empty string', async () => {
    const body = { name: 'ערב', eventDate: '2026-12-24', guestCount: 40, eventType: 'wedding', servingType: '', sections: [], startTime: '19:00', serveTime: '20:30' }
    const created = await request(app).post('/api/v1/data/menuEvents').set(as(OWNER)).send(body)
    expect([created.status, created.body.issues]).toEqual([201, undefined])
    const id = created.body._id

    const got = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect(got.status).toBe(200)
    expect([got.body.startTime, got.body.serveTime]).toEqual(['19:00', '20:30'])

    const put = await request(app).put(`/api/v1/data/menuEvents/${id}`).set(as(OWNER)).send({ ...body, startTime: '' })
    expect(put.status).toBe(200)
    const after = await request(app).get(`/api/v1/data/menuEvents/${id}`).set(as(OWNER))
    expect([after.body.startTime, after.body.serveTime]).toEqual(['', '20:30'])
  })
})
