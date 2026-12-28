'use strict'
/** Plan 841 - POST /api/v1/ai/menu-import/dishes. Gemini is faked by stubbing global fetch. */
const request = require('supertest')

process.env.GEMINI_API_KEY = 'test-key'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { captureLogs } = require('./helpers/log-capture')
const { resetForTests } = require('../services/gemini-client')
const { _waitForUsageWritesForTests } = require('../services/ai-usage')

let app
let fetchMock
let logs

beforeAll(async () => {
  app = await buildTestApp()
  logs = captureLogs()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

const OWNER = { userId: 'own1', name: 'owner', businessId: 'b1', businessRole: 'owner' }
const as = user => ({ Authorization: `Bearer ${signTestToken(user)}` })
const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const modelAnswer = obj => jsonResponse(200, { candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] })
const post = (body, user = OWNER) => request(app).post('/api/v1/ai/menu-import/dishes').set(as(user)).send(body)
const sentBody = () => JSON.parse(fetchMock.mock.calls[0][1].body)

beforeEach(async () => {
  resetForTests()
  logs.records.length = 0
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  await testDb().collection('aiUsage').deleteMany({})
  await testDb().collection('businesses').deleteMany({})
  process.env.GEMINI_API_KEY = 'test-key'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('POST /ai/menu-import/dishes', () => {
  it('photo in, dishes out; the picture goes as inlineData', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: [{ nameHebrew: ' שניצל ', description: 'עם פירה' }, { nameHebrew: 'סלט' }] }))
    const res = await post({ imageBase64: 'QUJD', mimeType: 'image/jpeg' })
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ dishes: [{ nameHebrew: 'שניצל', description: 'עם פירה' }, { nameHebrew: 'סלט' }], truncated: false })
    const parts = sentBody().contents[0].parts
    expect(parts.some(p => p.inlineData && p.inlineData.data === 'QUJD')).toBe(true)
    expect(sentBody().generationConfig.temperature).toBe(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('text in, dishes out', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: [{ nameHebrew: 'חומוס' }] }))
    const res = await post({ text: 'חומוס 30' })
    expect(res.status).toBe(200)
    expect(res.body.dishes).toEqual([{ nameHebrew: 'חומוס' }])
    expect(JSON.stringify(sentBody().contents)).toContain('חומוס 30')
  })

  it('cleans repeats, empty and over-long names', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: [
      { nameHebrew: 'Pasta' }, { nameHebrew: ' pasta ' }, { nameHebrew: '   ' }, { nameHebrew: null }, { nameHebrew: 'x'.repeat(81) }, { nameHebrew: 'Soup' },
    ] }))
    const res = await post({ text: 'menu' })
    expect(res.body).toEqual({ dishes: [{ nameHebrew: 'Pasta' }, { nameHebrew: 'Soup' }], truncated: false })
  })

  it('caps at 40 dishes and says truncated', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: Array.from({ length: 41 }, (_, i) => ({ nameHebrew: `dish ${i}` })) }))
    const res = await post({ text: 'menu' })
    expect(res.body.dishes).toHaveLength(40)
    expect(res.body.truncated).toBe(true)
  })

  it('an unreadable answer is 502 Gemini returned invalid JSON', async () => {
    fetchMock.mockResolvedValue(modelAnswer('not json at all'))
    const res = await post({ text: 'menu' })
    expect(res.status).toBe(502)
    expect(res.body).toEqual({ error: 'Gemini returned invalid JSON' })
  })

  it('no key is 503', async () => {
    delete process.env.GEMINI_API_KEY
    const res = await post({ text: 'menu' })
    expect(res.status).toBe(503)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a wrong body is 400 INVALID_REQUEST and needs a token', async () => {
    expect((await request(app).post('/api/v1/ai/menu-import/dishes').send({ text: 'x' })).status).toBe(401)
    for (const body of [{}, { text: 'a', imageBase64: 'QQ==', mimeType: 'image/png' }, { imageBase64: 'QQ==' }, { imageBase64: 'QQ==', mimeType: 'image/gif' }, { text: '  ' }, { text: 'x'.repeat(20001) }]) {
      const res = await post(body)
      expect(res.status).toBe(400)
      expect(res.body).toEqual({ error: 'INVALID_REQUEST' })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('module ai_create off is 403 MODULE_OFF', async () => {
    await testDb().collection('businesses').insertOne({ _id: 'b1', modules: ['events'] })
    const { clearModuleCache } = require('../middleware/require-module')
    clearModuleCache()
    const res = await post({ text: 'menu' })
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'MODULE_OFF', module: 'ai_create' })
    expect(fetchMock).not.toHaveBeenCalled()
    clearModuleCache()
  })

  it('writes one usage row with feature menu_import_dishes and logs no menu text', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: [{ nameHebrew: 'secretdishname' }] }))
    await post({ text: 'secretmenutext' })
    await _waitForUsageWritesForTests()
    expect(await testDb().collection('aiUsage').countDocuments({ feature: 'menu_import_dishes' })).toBe(1)
    const logged = JSON.stringify(logs.records)
    expect(logged).not.toContain('secretmenutext')
    expect(logged).not.toContain('secretdishname')
  })

  it('reads the one printed price of a dish; two prices, zero or words are no price', async () => {
    fetchMock.mockResolvedValue(modelAnswer({ dishes: [
      { nameHebrew: 'a', price: 48 }, { nameHebrew: 'b', price: '₪ 52.50' }, { nameHebrew: 'c', price: '1,200' }, { nameHebrew: 'd', price: '39,9' },
      { nameHebrew: 'e', price: '48/62' }, { nameHebrew: 'f', price: 0 }, { nameHebrew: 'g', price: 'by weight' }, { nameHebrew: 'h', price: null }, { nameHebrew: 'i', price: -5 },
    ] }))
    const res = await post({ text: 'menu' })
    expect(res.body.dishes.map(d => d.price)).toEqual([48, 52.5, 1200, 39.9, undefined, undefined, undefined, undefined, undefined])
    const asked = sentBody().system_instruction.parts[0].text
    expect(asked).toContain('"price"')
    expect(asked).not.toContain('no prices')
  })
})
