'use strict'
/**
 * Plan 766 — POST /api/v1/ai/menu-design/refine and the gate of the designer's AI routes. The model is faked by
 * stubbing global fetch. This proves the plumbing and the cleaning, not the real model. Plan 775: the three-designs
 * route is gone, and with it every picture of a web page.
 */

const request = require('supertest')

process.env.GEMINI_API_KEY = 'test-key'
process.env.MENU_DESIGN_AI_LIMIT_MAX = '3'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { resetForTests } = require('../services/gemini-client')
const { clearCapCache } = require('../services/ai-cap')
const { _waitForUsageWritesForTests } = require('../services/ai-usage')
const { clearModuleCache } = require('../middleware/require-module')
const menuPdf = require('../services/menu-pdf')
const { baseDesign } = require('../generated/schemas/menu-design/menu-base-templates')
const { captureLogs } = require('./helpers/log-capture')

const PICTURE = 'https://res.cloudinary.com/demo/image/upload/bg.jpg'
const LOGO = 'https://res.cloudinary.com/demo/image/upload/logo.png'
const BUSINESS = 'b766'

let app
let logs
let fetchMock
let screenshot

beforeAll(async () => {
  app = await buildTestApp()
  logs = captureLogs()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const business = (extra = {}) => ({
  _id: BUSINESS, name: 'biz', ownerId: 'o', createdAt: 1, internal: false, lastSyncedMasterVersion: 0,
  modules: ['events', 'menu_design'], ...extra,
})

beforeEach(async () => {
  resetForTests()
  clearCapCache()
  clearModuleCache()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  screenshot = vi.spyOn(menuPdf, 'screenshotUrl')
  const db = testDb()
  for (const name of ['businesses', 'aiUsage', 'GEMINI_USAGE']) await db.collection(name).deleteMany({})
  await db.collection('businesses').insertOne(business())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const modelAnswer = text => jsonResponse(200, { candidates: [{ content: { parts: [{ text }] } }] })
const answers = value => fetchMock.mockResolvedValue(modelAnswer(typeof value === 'string' ? value : JSON.stringify(value)))
const sent = () => JSON.parse(fetchMock.mock.calls[0][1].body)

let userSeq = 0
const token = () => signTestToken({ userId: `design${++userSeq}`, name: 'owner', businessId: BUSINESS, businessRole: 'owner' })
/** Plan 808: the picture routes need the platform admin's switch, so the caller's user record has it on. */
const allowPictures = auth => {
  const _id = JSON.parse(Buffer.from(auth.split('.')[1], 'base64url').toString()).userId
  return testDb().collection('users').updateOne(
    { _id },
    { $set: { imageAiEnabled: true }, $setOnInsert: { name: _id, email: `${_id}@t.test` } },
    { upsert: true },
  )
}
const post = async (route, body, auth = token()) => {
  await allowPictures(auth)
  return request(app).post(`/api/v1/ai/menu-design/${route}`).set('Authorization', `Bearer ${auth}`).send(body)
}
const usage = async () => {
  await _waitForUsageWritesForTests()
  return testDb().collection('aiUsage').find({}).toArray()
}

const draft = (base = 'modern') => ({ ...baseDesign(base), origin: 'ai' })
const current = () => ({
  ...baseDesign('classic'),
  background: { kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0.2 },
  logo: { url: LOGO, size: 'm', placement: 'top' },
  fixedTexts: { businessName: 'מסעדת הים' },
})
const refine = (request_ = 'darker', auth) => post('refine', { design: current(), request: request_ }, auth)

describe('the removed link reference', () => {
  it.each(['https://example.com', 'http://127.0.0.1/x'])(
    'has no route for the link %s: no screenshot and no model call', async url => {
      const res = await post('variants', { reference: { kind: 'url', url } })
      expect(res.status).toBe(404)
      expect(screenshot).not.toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
    })
})

describe('POST /refine', () => {
  it("answers the changed design, keeps the chef's own parts and records one usage row", async () => {
    answers({ ...draft(), background: { kind: 'image', imageFit: 'cover', veil: 0.6 } })
    const res = await refine()
    expect(res.status).toBe(200)
    expect(res.body.fallback).toBe(false)
    expect(res.body.design.colors).toEqual(draft().colors)
    expect(res.body.design.background).toEqual({ kind: 'image', imageUrl: PICTURE, imageFit: 'cover', veil: 0.6 })
    expect(res.body.design.logo.url).toBe(LOGO)
    expect(res.body.design.fixedTexts).toEqual({ businessName: 'מסעדת הים' })
    expect((await usage()).map(r => [r.feature, r.businessId])).toEqual([['menu_design_refine', BUSINESS]])
    expect(sent().generationConfig.temperature).toBe(0.3)
    expect(sent().contents[0].parts).toHaveLength(1)
    expect(sent().contents[0].parts[0].text).toContain('darker')
    expect(sent().contents[0].parts[0].text).toContain('David Libre')
  })

  it('answers the sent design unchanged for an invalid answer', async () => {
    answers('nonsense')
    const res = await refine()
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ design: current(), fallback: true })
  })

  it('refuses an empty request and a design that is not valid, without a model call', async () => {
    for (const body of [{ design: current(), request: ' ' }, { design: { ...current(), x: 1 }, request: 'darker' }]) {
      const res = await post('refine', body)
      expect([res.status, res.body.error]).toEqual([400, 'INVALID_REQUEST'])
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('logs no words of the request', async () => {
    answers(draft())
    await refine('secret-request-words')
    expect(logs.byEvent('ai.menu_design_refine.done').length).toBeGreaterThan(0)
    const own = logs.records.filter(r => String(r.event).startsWith('ai.menu_design'))
    expect(JSON.stringify(own)).not.toContain('secret-request-words')
  })

  it('limits one user by the budget of the designer', async () => {
    answers(draft())
    const auth = token()
    for (let i = 0; i < 3; i++) expect((await refine('darker', auth)).status).toBe(200)
    expect((await refine('darker', auth)).status).toBe(429)
    expect((await refine()).status).toBe(200)
  })
})

describe('the gate', () => {
  const bodies = [
    ['refine', { design: baseDesign('classic'), request: 'darker' }],
    ['from-words', { words: 'rustic' }],
  ]

  it.each(bodies)('%s: a business without menu_design gets 403 MODULE_OFF', async (route, body) => {
    await testDb().collection('businesses').updateOne({ _id: BUSINESS }, { $set: { modules: ['events', 'ai_create'] } })
    const res = await post(route, body)
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'MODULE_OFF', module: 'menu_design' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(bodies)('%s: over the monthly cap gets the cap refusal and no model call', async (route, body) => {
    await testDb().collection('businesses').updateOne({ _id: BUSINESS }, { $set: { aiMonthlyTokenCap: 0 } })
    const res = await post(route, body)
    expect(res.status).toBe(429)
    expect(res.body.error).toBe('ai_monthly_cap_reached')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(bodies)('%s: no token gets 401', async (route, body) => {
    const res = await request(app).post(`/api/v1/ai/menu-design/${route}`).send(body)
    expect(res.status).toBe(401)
  })

  it('answers 503 without a model key', async () => {
    delete process.env.GEMINI_API_KEY
    try {
      expect((await refine()).status).toBe(503)
    } finally {
      process.env.GEMINI_API_KEY = 'test-key'
    }
  })
})
