'use strict'
/**
 * Plan 775 — POST /api/v1/ai/menu-design/from-words. Both models are faked by stubbing global fetch: this proves the
 * route, the prompt, the limits and the ledger rows, not what the real image model draws.
 */

const request = require('supertest')

process.env.GEMINI_API_KEY = 'test-key'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { resetForTests } = require('../services/ai/ai-client')
const { IMAGE_OUTPUT_MODELS, DEFAULT_MODELS } = require('../services/ai/adapters/gemini')
const { clearCapCache } = require('../services/ai-cap')
const { _waitForUsageWritesForTests } = require('../services/ai-usage')
const { clearModuleCache } = require('../middleware/require-module')
const { menuDesignDraftSchema } = require('../generated/schemas/entities/menu-design.schema')
const { menuDesignFromWordsResponseSchema, MENU_DESIGN_PENDING_IMAGE_URL } =
  require('../generated/schemas/ai-menu-design.schema')
const { newDesign } = require('../generated/schemas/menu-design/menu-base-templates')
const { menuDesignPrompt } = require('../utils/menu-design-ai')
const { captureLogs } = require('./helpers/log-capture')

const BUSINESS = 'b775'
/** The fixed words of the plan, with the chef's own where `<words>` stands. */
const promptWith = words =>
  'Design an empty restaurant menu page: A4 portrait, front-on, flat, no perspective. '
  + `Style: ${words}. It must contain NO text, letters, numbers, logos or placeholder lines anywhere. `
  + 'Decorations, illustrations, photos, frames and textures stay near the edges and corners; keep a calm, plain area '
  + 'in the middle covering about two thirds of the page, where dish names will be printed later, light enough for '
  + 'dark text (or dark enough for light text) to read clearly. Output: the image only.'
const COLORS = {
  page: '#102030', text: '#f0f0f0', title: '#ffcc00', section: '#ff9900', accent: '#cc8800', border: '#886600',
}
const LOOK = {
  colors: COLORS,
  fonts: {
    title: { kind: 'display', weight: 300 },
    section: { kind: 'serif', weight: 700 },
    dish: { kind: 'sans', weight: 400 },
  },
}

let app
let logs
let fetchMock

beforeAll(async () => {
  app = await buildTestApp()
  logs = captureLogs()
}, 60000)

afterAll(async () => {
  await teardownTestApp()
})

beforeEach(async () => {
  resetForTests()
  clearCapCache()
  clearModuleCache()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  // The last test's usage rows are written without waiting; a late one would land in this test.
  await _waitForUsageWritesForTests()
  const db = testDb()
  for (const name of ['businesses', 'aiUsage', 'GEMINI_USAGE', 'users']) await db.collection(name).deleteMany({})
  await seedBusiness(['events', 'menu_design'])
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const seedBusiness = modules => testDb().collection('businesses').insertOne({
  _id: BUSINESS, name: 'biz', ownerId: 'o', createdAt: 1, internal: false, lastSyncedMasterVersion: 0, modules,
})

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const modelParts = parts => jsonResponse(200, {
  candidates: [{ content: { parts } }],
  usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 1120, totalTokenCount: 1220 },
})
const pictureAnswer = (data = 'cGljdHVyZQ==') => modelParts([{ inlineData: { mimeType: 'image/png', data } }])
const textAnswer = value => modelParts([{ text: typeof value === 'string' ? value : JSON.stringify(value) }])
const refusal = () => jsonResponse(400, { error: { message: 'bad' } })
/** The image model answers `pictures` in turn, every text model answers `look`. */
const models = ({ pictures = [pictureAnswer('b25l'), pictureAnswer('dHdv')], look = textAnswer(LOOK) } = {}) => {
  const queue = [...pictures]
  fetchMock.mockImplementation(async url => (url.includes(IMAGE_OUTPUT_MODELS[0]) ? queue.shift() : look))
}
const modelOf = call => call[0].split('/models/')[1].split(':')[0]
const bodyOf = call => JSON.parse(call[1].body)
const pictureCalls = () => fetchMock.mock.calls.filter(call => modelOf(call) === IMAGE_OUTPUT_MODELS[0])
const lookCalls = () => fetchMock.mock.calls.filter(call => modelOf(call) !== IMAGE_OUTPUT_MODELS[0])

let userSeq = 0
const token = () =>
  signTestToken({ userId: `words${++userSeq}`, name: 'owner', businessId: BUSINESS, businessRole: 'owner' })
/** Plan 808: the picture routes need the platform admin's switch; `on` is the user's `imageAiEnabled`. */
const send = async (payload = { words: 'כפרי, חם, עץ' }, on = true) => {
  const auth = token()
  const _id = `words${userSeq}`
  const fields = { name: _id, email: `${_id}@t.test` }
  await testDb().collection('users').updateOne({ _id }, { $set: { imageAiEnabled: on }, $setOnInsert: fields }, { upsert: true })
  return request(app).post('/api/v1/ai/menu-design/from-words').set('Authorization', `Bearer ${auth}`).send(payload)
}
const rows = async () => {
  await _waitForUsageWritesForTests()
  return testDb().collection('aiUsage').find({}).toArray()
}
const outcomes = async () => (await rows()).map(r => [r.model === IMAGE_OUTPUT_MODELS[0], r.outcome, r.rejectCode])

describe('POST /from-words', () => {
  it('plan 808: a user whose pictures are off gets 403 IMAGE_AI_OFF, no model call and no allowance used', async () => {
    const res = await send({ words: 'כפרי, חם, עץ' }, false)
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' })
    expect(fetchMock).not.toHaveBeenCalled()
    const user = await testDb().collection('users').findOne({ _id: `words${userSeq}` })
    expect(user?.aiCallsUsed ?? 0).toBe(0)
  })

  it('answers two pictures, each with a design on it that passes the schema', async () => {
    models()
    const res = await send()
    expect(res.status).toBe(200)
    expect(menuDesignFromWordsResponseSchema.safeParse(res.body).success).toBe(true)
    expect(res.body.choices.map(c => c.image.base64).sort()).toEqual(['b25l', 'dHdv'])
    for (const { draft } of res.body.choices) {
      expect(menuDesignDraftSchema.safeParse(draft).success).toBe(true)
      expect(draft.background).toEqual({
        kind: 'image', imageUrl: MENU_DESIGN_PENDING_IMAGE_URL, imageFit: 'cover', veil: 0,
      })
      expect(draft.frame.style).toBe('none')
      expect(draft.divider).toBe('none')
      expect(draft.layout).toMatchObject({ density: 'normal', titleSize: 'm', sectionSize: 'm', dishSize: 'm' })
      expect(draft.origin).toBe('ai')
      expect(draft.colors).toEqual(COLORS)
      expect(draft.fonts).toEqual({ title: 'Karantina', section: 'Frank Ruhl Libre', dish: 'Heebo' })
    }
    expect(await testDb().collection('menuDesigns').countDocuments()).toBe(0)
  })

  it('sends the image model the fixed words with the chef\'s own, and reads the look of each picture', async () => {
    models()
    await send({ words: '  rustic, $& warm  ' })
    expect(pictureCalls()).toHaveLength(2)
    for (const call of pictureCalls()) {
      expect(bodyOf(call).contents).toEqual([{ role: 'user', parts: [{ text: promptWith('rustic, $& warm') }] }])
      expect(bodyOf(call).generationConfig.responseModalities).toEqual(['IMAGE'])
    }
    expect(lookCalls()).toHaveLength(2)
    for (const call of lookCalls()) {
      expect(DEFAULT_MODELS).toContain(modelOf(call))
      expect(bodyOf(call).system_instruction.parts[0].text).toBe(menuDesignPrompt('look'))
    }
    expect(lookCalls().map(call => bodyOf(call).contents[0].parts[1].inlineData.data).sort()).toEqual(['b25l', 'dHdv'])
  })

  it('records every call under menu_design_background, with no call marked as refused', async () => {
    models()
    await send()
    const all = await rows()
    expect(all.map(r => [r.feature, r.businessId])).toEqual(Array(4).fill(['menu_design_background', BUSINESS]))
    expect(all.map(r => r.outcome)).toEqual(Array(4).fill('accepted'))
    expect(all.filter(r => r.model === IMAGE_OUTPUT_MODELS[0])).toHaveLength(2)
  })

  it('answers the one picture that came when the other answer holds none', async () => {
    models({ pictures: [textAnswer('I cannot draw that.'), pictureAnswer('dHdv')] })
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.body.choices.map(c => c.image.base64)).toEqual(['dHdv'])
    expect(lookCalls()).toHaveLength(1)
    expect((await outcomes()).filter(([isPicture]) => isPicture).sort()).toEqual([
      [true, 'accepted', undefined],
      [true, 'rejected', 'NO_IMAGE'],
    ])
  })

  it('answers the one picture that came when the other call fails', async () => {
    models({ pictures: [pictureAnswer('b25l'), refusal()] })
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.body.choices.map(c => c.image.base64)).toEqual(['b25l'])
  })

  it('keeps the colors and fonts of a new design when the look cannot be read', async () => {
    models({ look: textAnswer('Sorry, I cannot read it.') })
    const res = await send()
    expect(res.status).toBe(200)
    for (const { draft } of res.body.choices) {
      expect(draft.colors).toEqual(newDesign().colors)
      expect(draft.fonts).toEqual(newDesign().fonts)
    }
  })

  it('answers 502 NO_IMAGE when no answer holds a picture, and asks nothing more', async () => {
    models({ pictures: [textAnswer('no'), textAnswer('no')] })
    const res = await send()
    expect(res.status).toBe(502)
    expect(res.body).toEqual({ error: 'NO_IMAGE', code: 'NO_IMAGE' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(await outcomes()).toEqual(Array(2).fill([true, 'rejected', 'NO_IMAGE']))
  })

  it('answers the daily limit when the image model is out of its quota', async () => {
    const quota = () => jsonResponse(429, {
      error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] }] },
    })
    models({ pictures: [quota(), quota()] })
    const res = await send()
    expect(res.status).toBe(429)
    expect(res.body.code).toBe('daily_limit_reached')
    expect(lookCalls()).toHaveLength(0)
  })

  it.each([
    ['no words', {}],
    ['only spaces', { words: '   ' }],
    ['over 300 characters', { words: 'a'.repeat(301) }],
  ])('refuses %s without a model call', async (_name, payload) => {
    const res = await send(payload)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('INVALID_REQUEST')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('takes exactly 300 characters', async () => {
    models()
    expect((await send({ words: 'a'.repeat(300) })).status).toBe(200)
  })

  it('is closed to a business without the menu design module', async () => {
    await testDb().collection('businesses').deleteMany({})
    await seedBusiness(['events'])
    const res = await send()
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'MODULE_OFF', module: 'menu_design' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a business over its monthly cap without a model call', async () => {
    await testDb().collection('businesses').updateOne({ _id: BUSINESS }, { $set: { aiMonthlyTokenCap: 0 } })
    const res = await send()
    expect(res.status).toBe(429)
    expect(res.body.error).toBe('ai_monthly_cap_reached')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('logs no words of the chef', async () => {
    models()
    await send({ words: 'secret-style-words' })
    expect(logs.byEvent('ai.menu_design_words.done').length).toBeGreaterThan(0)
    const own = logs.records.filter(r => String(r.event).startsWith('ai.menu_design'))
    expect(JSON.stringify(own)).not.toContain('secret-style-words')
  })
})
