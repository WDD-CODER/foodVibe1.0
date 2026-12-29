'use strict'
/** Plan 808 — callAi never reaches the paid picture model unless the caller passes `imageAllowed: true`. */

const { callAi, resetForTests } = require('../services/ai/ai-client')

const PICTURE = { messages: [], imageOutput: true }
const fakeLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() })
const call = (extra = {}, log = fakeLog()) => callAi({
  request: { messages: [] },
  timeoutMs: 1000,
  log,
  eventPrefix: 'ai.test',
  usage: { businessId: 'b1', feature: 'menu_design_background' },
  ...extra,
})

let fetchMock

beforeEach(() => {
  resetForTests()
  process.env.GEMINI_API_KEY = 'test-key'
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('callAi imageOutput without imageAllowed (plan 808)', () => {
  it('returns IMAGE_AI_OFF and never calls fetch', async () => {
    const log = fakeLog()
    const result = await call({ request: PICTURE }, log)
    expect(result).toEqual({ kind: 'image_off', code: 'IMAGE_AI_OFF' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(log.warn).toHaveBeenCalledWith({ event: 'ai.test.image_off' })
  })

  it('refuses an explicit imageAllowed: false too', async () => {
    const result = await call({ request: PICTURE, imageAllowed: false })
    expect(result.code).toBe('IMAGE_AI_OFF')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('calls the picture model when imageAllowed is true', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'eA==' } }] } }] }),
    })
    const result = await call({ request: PICTURE, imageAllowed: true })
    expect(result.kind).toBe('ok')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
