'use strict'
/**
 * Plan 773 — POST /api/v1/ai/menu-design/from-image. Both models are faked by stubbing global fetch: this proves the
 * route, the limits, the ledger rows and the cleaning, not what the real image model draws.
 */

const request = require('supertest')

process.env.GEMINI_API_KEY = 'test-key'
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app')
const { resetForTests } = require('../services/ai/ai-client')
const { IMAGE_OUTPUT_MODELS, DEFAULT_MODELS, parseResponse } = require('../services/ai/adapters/gemini')
const { clearCapCache } = require('../services/ai-cap')
const { _waitForUsageWritesForTests } = require('../services/ai-usage')
const { clearModuleCache } = require('../middleware/require-module')
const { menuDesignDraftSchema } = require('../generated/schemas/entities/menu-design.schema')
const { menuDesignFromImageResponseSchema, MENU_DESIGN_PENDING_IMAGE_URL, MENU_DESIGN_IMAGE_MAX_BASE64 } =
  require('../generated/schemas/ai-menu-design.schema')
const { baseDesign } = require('../generated/schemas/menu-design/menu-base-templates')
const { designFromMenuPicture, menuDesignPrompt } = require('../utils/menu-design-ai')

const BUSINESS = 'b773'
/** A real 1×1 PNG. */
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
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
let fetchMock

beforeAll(async () => {
  app = await buildTestApp()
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
  usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1120, totalTokenCount: 2120 },
})
const pictureAnswer = (mimeType = 'image/png') => modelParts([{ inlineData: { mimeType, data: PNG_BASE64 } }])
const textAnswer = value => modelParts([{ text: typeof value === 'string' ? value : JSON.stringify(value) }])
/** The image model answers `picture`, every text model answers `look`. */
const models = ({ picture = pictureAnswer(), look = textAnswer(LOOK) } = {}) => {
  fetchMock.mockImplementation(async url => (url.includes(IMAGE_OUTPUT_MODELS[0]) ? picture : look))
}
const modelOf = call => call[0].split('/models/')[1].split(':')[0]
const bodyOf = call => JSON.parse(call[1].body)

let userSeq = 0
const token = () =>
  signTestToken({ userId: `picture${++userSeq}`, name: 'owner', businessId: BUSINESS, businessRole: 'owner' })
const body = (extra = {}) => ({ imageBase64: 'aGVsbG8=', mimeType: 'image/jpeg', ...extra })
/** Plan 808: the picture routes need the platform admin's switch; `on` is the user's `imageAiEnabled`. */
const send = async (payload = body(), on = true) => {
  const auth = token()
  const _id = `picture${userSeq}`
  const fields = { name: _id, email: `${_id}@t.test` }
  await testDb().collection('users').updateOne({ _id }, { $set: { imageAiEnabled: on }, $setOnInsert: fields }, { upsert: true })
  return request(app).post('/api/v1/ai/menu-design/from-image').set('Authorization', `Bearer ${auth}`).send(payload)
}
const rows = async () => {
  await _waitForUsageWritesForTests()
  return testDb().collection('aiUsage').find({}).sort({ at: 1, _id: 1 }).toArray()
}

describe('POST /from-image', () => {
  it('answers the picture without text and a design on it that passes the schema', async () => {
    models()
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.body.image).toEqual({ mimeType: 'image/png', base64: PNG_BASE64 })
    expect(menuDesignFromImageResponseSchema.safeParse(res.body).success).toBe(true)
    const { draft } = res.body
    expect(menuDesignDraftSchema.safeParse(draft).success).toBe(true)
    expect(draft.background).toEqual({
      kind: 'image', imageUrl: MENU_DESIGN_PENDING_IMAGE_URL, imageFit: 'cover', veil: 0,
    })
    expect(draft.frame.style).toBe('none')
    expect(draft.divider).toBe('none')
    expect(draft.origin).toBe('ai')
    expect(draft.colors).toEqual(COLORS)
    expect(draft.fonts).toEqual({ title: 'Karantina', section: 'Frank Ruhl Libre', dish: 'Heebo' })
  })

  it('asks the image model for a picture with the cleaning words, then a text model for the look', async () => {
    models()
    await send()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [clean, look] = fetchMock.mock.calls
    expect(modelOf(clean)).toBe(IMAGE_OUTPUT_MODELS[0])
    expect(bodyOf(clean).generationConfig.responseModalities).toEqual(['IMAGE'])
    const [prompt, inline] = bodyOf(clean).contents[0].parts
    expect(prompt.text).toContain('TEXT REMOVAL ONLY')
    expect(prompt.text).toContain('Do not add anything new')
    expect(inline).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'aGVsbG8=' } })
    expect(DEFAULT_MODELS).toContain(modelOf(look))
    expect(bodyOf(look).system_instruction.parts[0].text).toBe(menuDesignPrompt('look'))
    expect(bodyOf(look).contents[0].parts[1]).toEqual(inline)
  })

  it('records both calls under menu_design_background with the picture price', async () => {
    models()
    await send()
    const all = await rows()
    expect(all.map(r => [r.feature, r.businessId, r.outcome])).toEqual([
      ['menu_design_background', BUSINESS, 'accepted'],
      ['menu_design_background', BUSINESS, 'accepted'],
    ])
    const picture = all.find(r => r.model === IMAGE_OUTPUT_MODELS[0])
    expect(picture.estCostUsd).toBeCloseTo((1000 * 0.25 + 1120 * 30) / 1e6, 6)
  })

  it('keeps the base colors and fonts when the look answer is not valid', async () => {
    models({ look: textAnswer('Sorry, I cannot read it.') })
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.body.draft.colors).toEqual(baseDesign('classic').colors)
    expect(res.body.draft.fonts).toEqual(baseDesign('classic').fonts)
    expect(res.body.draft.background.kind).toBe('image')
  })

  it('takes the known fonts when one color is not a color, and keeps all base colors', async () => {
    models({ look: textAnswer({ ...LOOK, colors: { ...COLORS, title: 'gold' } }) })
    const res = await send()
    expect(res.body.draft.colors).toEqual(baseDesign('classic').colors)
    expect(res.body.draft.fonts.title).toBe('Karantina')
  })

  it('still answers the picture when the text call fails', async () => {
    models({ look: jsonResponse(400, { error: { message: 'bad' } }) })
    const res = await send()
    expect(res.status).toBe(200)
    expect(res.body.image.base64).toBe(PNG_BASE64)
    expect(res.body.draft.colors).toEqual(baseDesign('classic').colors)
  })

  it('answers 502 NO_IMAGE for an answer without a picture, asks nothing more and stores no design', async () => {
    models({ picture: textAnswer('I cannot edit this picture.') })
    const res = await send()
    expect(res.status).toBe(502)
    expect(res.body).toEqual({ error: 'NO_IMAGE', code: 'NO_IMAGE' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((await rows()).map(r => [r.feature, r.outcome, r.rejectCode])).toEqual([
      ['menu_design_background', 'rejected', 'NO_IMAGE'],
    ])
    expect(await testDb().collection('menuDesigns').countDocuments()).toBe(0)
  })

  it('plan 808: a user whose pictures are off gets 403 IMAGE_AI_OFF, no model call and no allowance used', async () => {
    const res = await send(body(), false)
    expect(res.status).toBe(403)
    expect(res.body).toEqual({ error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' })
    expect(fetchMock).not.toHaveBeenCalled()
    const user = await testDb().collection('users').findOne({ _id: `picture${userSeq}` })
    expect(user?.aiCallsUsed ?? 0).toBe(0)
  })

  it('refuses a picture over the size limit without a model call', async () => {
    const res = await send(body({ imageBase64: 'a'.repeat(MENU_DESIGN_IMAGE_MAX_BASE64 + 1) }))
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'IMAGE_TOO_LARGE', max: MENU_DESIGN_IMAGE_MAX_BASE64 })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses another file type and an empty body without a model call', async () => {
    const type = await send(body({ mimeType: 'application/pdf' }))
    expect(type.status).toBe(400)
    expect(type.body.error).toBe('UNSUPPORTED_FILE_TYPE')
    const empty = await send({})
    expect(empty.status).toBe(400)
    expect(empty.body.error).toBe('INVALID_REQUEST')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is closed to a business without the menu design module', async () => {
    await testDb().collection('businesses').deleteMany({})
    await seedBusiness(['events'])
    const res = await send()
    expect(res.status).toBe(403)
    expect(res.body.error).toBe('MODULE_OFF')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers the daily limit when the image model is out of its quota', async () => {
    const quota = jsonResponse(429, {
      error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] }] },
    })
    models({ picture: quota })
    const res = await send()
    expect(res.status).toBe(429)
    expect(res.body.code).toBe('daily_limit_reached')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('the picture answer', () => {
  it('keeps the image model out of the text catalog', () => {
    for (const model of IMAGE_OUTPUT_MODELS) expect(DEFAULT_MODELS).not.toContain(model)
  })

  it('reads the last picture that is not a thought, of a PNG or JPEG type only', () => {
    const part = (mimeType, data, extra = {}) => ({ inlineData: { mimeType, data }, ...extra })
    const data = parts => ({ candidates: [{ content: { parts } }] })
    const imageOf = body => parseResponse(body).image
    expect(imageOf(data([
      { text: 'here' }, part('image/jpeg', 'bbb'), part('image/png', 'ttt', { thought: true }),
    ]))).toEqual({ mimeType: 'image/jpeg', base64: 'bbb' })
    expect(imageOf(data([part('image/gif', 'ggg')]))).toBeNull()
    expect(imageOf(data([]))).toBeNull()
    expect(imageOf({})).toBeNull()
  })

  it('makes no second call when the picture call fails', async () => {
    const ask = vi.fn().mockResolvedValue({ kind: 'timeout' })
    expect(await designFromMenuPicture({ mimeType: 'image/png', data: 'x' }, ask)).toEqual({
      failure: { kind: 'timeout' },
    })
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
