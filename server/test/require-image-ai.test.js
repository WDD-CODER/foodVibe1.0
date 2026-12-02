'use strict'
/** Plan 808 — requireImageAi: only `imageAiEnabled === true` passes; it reads the user record on every request. */

const mongoose = require('mongoose')
const { buildTestApp, teardownTestApp, testDb } = require('./helpers/app')
const { requireImageAi } = require('../middleware/require-image-ai')

beforeAll(async () => {
  await buildTestApp()
}, 60000)
afterAll(async () => {
  await teardownTestApp()
})
beforeEach(async () => {
  await testDb().collection('users').deleteMany({})
})

const run = async userId => {
  const req = { user: { userId }, log: { info: vi.fn(), error: vi.fn() } }
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() }
  const next = vi.fn()
  await requireImageAi(req, res, next)
  return { req, res, next }
}

describe('requireImageAi (plan 808)', () => {
  it('lets a user with imageAiEnabled: true through and marks the request', async () => {
    await testDb().collection('users').insertOne({ _id: 'on1', imageAiEnabled: true })
    const { req, res, next } = await run('on1')
    expect(next).toHaveBeenCalledTimes(1)
    expect(req.imageAiAllowed).toBe(true)
    expect(res.status).not.toHaveBeenCalled()
  })

  it.each([
    ['false', { imageAiEnabled: false }],
    ['missing', {}],
    ['a truthy non-boolean', { imageAiEnabled: 'true' }],
  ])('refuses a user whose flag is %s with 403 IMAGE_AI_OFF', async (_name, fields) => {
    await testDb().collection('users').insertOne({ _id: 'u1', ...fields })
    const { req, res, next } = await run('u1')
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' })
    expect(req.log.info).toHaveBeenCalledWith({ event: 'ai.image_off.refused', userId: 'u1' })
  })

  it('refuses a user with no record', async () => {
    const { res, next } = await run('nobody')
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  it('answers 500 and logs an error when the database fails', async () => {
    const spy = vi.spyOn(mongoose.connection.db, 'collection').mockImplementation(() => {
      throw new Error('db down')
    })
    try {
      const { req, res, next } = await run('u1')
      expect(next).not.toHaveBeenCalled()
      expect(res.status).toHaveBeenCalledWith(500)
      expect(req.log.error).toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })
})
