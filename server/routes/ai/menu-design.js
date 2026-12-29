'use strict'
// Plan 766 (C-AI): the menu designer's AI. POST /api/v1/ai/menu-design/refine (a design and a request in words -> the
// changed design), plan 773 /from-image (a picture of the chef's own menu -> that picture without its text, and a design
// on it) and plan 775 /from-words (a few words -> up to two empty menu pictures, each with a design). Nothing is stored
// but the usage rows callAi writes. Logs carry lengths and counts only: never the text or the picture.
// ai.js requires this file before it sets its own module.exports, so respondFromAiFailure, usageOf and
// requestedModel are read with require('../ai') INSIDE a handler, never at the top of this file.
const { Router } = require('express')
const { verifyToken } = require('../../middleware/auth')
const { requireModule } = require('../../middleware/require-module')
const { requireImageAi } = require('../../middleware/require-image-ai')
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit')
const { badRequest } = require('../../middleware/validate')
const { callAi } = require('../../services/ai/ai-client')
const { hasAiKey } = require('../../services/ai/provider-config')
const { requireAiCapability } = require('../../services/ai/capabilities')
const { markAiUsageRejected } = require('../../services/ai-usage')
const { extractJsonPayload } = require('../../services/ai-recipe-helpers')
const {
  menuDesignPrompt, cleanRefinedDesign, designFromMenuPicture, designsFromWords,
} = require('../../utils/menu-design-ai')
const {
  menuDesignRefineRequestSchema, menuDesignFromImageRequestSchema, menuDesignFromWordsRequestSchema,
  MENU_DESIGN_IMAGE_MAX_BASE64, MENU_DESIGN_IMAGE_MIME_TYPES,
} = require('../../generated/schemas/ai-menu-design.schema')

const TIMEOUT_MS = 45000
/** Drawing a picture takes longer than writing text. */
const IMAGE_TIMEOUT_MS = 90000

const router = Router()

// Its own budget, shared by the routes; MENU_DESIGN_AI_LIMIT_MAX lets tests lower it.
const menuDesignLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.MENU_DESIGN_AI_LIMIT_MAX ?? 30),
  keyGenerator: userOrIpKey,
  message: 'Too many design requests, please try again later',
})

function configured(req, res, next) {
  if (hasAiKey()) return next()
  return res.status(503).json({ error: 'AI generation is not configured on this server' })
}

const gate = [verifyToken, requireModule('menu_design'), menuDesignLimiter, configured]
// Plan 808: the two picture routes also need the platform admin's switch for this user; a refusal uses no rate-limit slot.
// Plan 1020: a provider that makes no pictures refuses first, whatever the user's switch says.
const pictureGate = [
  verifyToken, requireModule('menu_design'), requireAiCapability('imageOutput'), requireImageAi, menuDesignLimiter,
  configured,
]

/** The error code of a picture the routes do not take, or null; a missing value is left to the schema. */
function pictureRefusal(mimeType, imageBase64) {
  if (typeof mimeType === 'string' && !MENU_DESIGN_IMAGE_MIME_TYPES.includes(mimeType)) return 'UNSUPPORTED_FILE_TYPE'
  if (typeof imageBase64 === 'string' && imageBase64.length > MENU_DESIGN_IMAGE_MAX_BASE64) return 'IMAGE_TOO_LARGE'
  return null
}

function refusePicture(res, code) {
  return badRequest(res, code, code === 'IMAGE_TOO_LARGE' ? { max: MENU_DESIGN_IMAGE_MAX_BASE64 } : {})
}

/** The picture calls answered, but with no picture. */
function refuseNoImage(req, res) {
  req.log.warn({ event: 'ai.menu_design_background.no_image' })
  return res.status(502).json({ error: 'NO_IMAGE', code: 'NO_IMAGE' })
}

router.post('/refine', ...gate, async (req, res) => {
  const body = menuDesignRefineRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const { design, request } = body.data

  try {
    const ai = require('../ai')
    const text = `CURRENT DESIGN:\n${JSON.stringify(design)}\n\nREQUEST:\n${request}`
    const call = await callAi({
      request: {
        system: menuDesignPrompt('refine'),
        messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
        temperature: 0.3, maxOutputTokens: 8192,
      },
      timeoutMs: TIMEOUT_MS,
      log: req.log,
      eventPrefix: 'ai.menu_design_refine',
      model: ai.requestedModel(req),
      usage: { ...ai.usageOf(req), feature: 'menu_design_refine' },
    })
    if (call.kind !== 'ok') return ai.respondFromAiFailure(res, call)

    const raw = call.answer.text
    const refined = cleanRefinedDesign(extractJsonPayload(raw).value, design)
    req.log[refined.fallback ? 'warn' : 'info']({
      event: 'ai.menu_design_refine.done',
      requestLength: request.length,
      rawLength: raw.length,
      fallback: refined.fallback,
    })
    return res.json(refined)
  } catch (err) {
    req.log.error({ err, event: 'ai.menu_design_refine.failed' })
    return res.status(500).json({ error: 'Server error' })
  }
})

/**
 * The model call of one step of /from-image and /from-words: `look` asks a text model, any other step the image model.
 * `ids` collects the usage rows the request's outcome is tied to; a call without it is not tied to the outcome (were the
 * text call a second tracked row, the picture's row would be marked as a retried one).
 */
function askAboutPicture(req, step, request, ids) {
  const ai = require('../ai')
  const isLook = step === 'look'
  return callAi({
    request,
    timeoutMs: isLook ? TIMEOUT_MS : IMAGE_TIMEOUT_MS,
    log: req.log,
    eventPrefix: 'ai.menu_design_background',
    ...(isLook ? { needsMedia: 'image', model: ai.requestedModel(req) } : { imageAllowed: req.imageAiAllowed === true }),
    usage: { ...ai.usageOf(req), feature: 'menu_design_background', ids },
  })
}

router.post('/from-image', ...pictureGate, async (req, res) => {
  const refusal = pictureRefusal(req.body?.mimeType, req.body?.imageBase64)
  if (refusal) return refusePicture(res, refusal)
  const body = menuDesignFromImageRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const { mimeType, imageBase64 } = body.data

  try {
    const made = await designFromMenuPicture(
      { mimeType, data: imageBase64 },
      (step, request) => askAboutPicture(req, step, request, step === 'look' ? undefined : req.aiUsageIds),
    )
    if (made.failure) return require('../ai').respondFromAiFailure(res, made.failure)
    if (!made.image) return refuseNoImage(req, res)
    req.log[made.lookRead ? 'info' : 'warn']({
      event: 'ai.menu_design_background.done', imageLength: made.image.base64.length, lookRead: made.lookRead,
    })
    return res.json({ image: made.image, draft: made.draft })
  } catch (err) {
    req.log.error({ err, event: 'ai.menu_design_background.failed' })
    return res.status(500).json({ error: 'Server error' })
  }
})

router.post('/from-words', ...pictureGate, async (req, res) => {
  const body = menuDesignFromWordsRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const { words } = body.data

  try {
    // The usage rows of each picture call on their own: both pictures are wanted, so neither is a retry of the other.
    const rowsOf = []
    const { answers, choices } = await designsFromWords(words, (step, request, i) => {
      if (step !== 'look') rowsOf[i] = []
      return askAboutPicture(req, step, request, step === 'look' ? undefined : rowsOf[i])
    })
    if (choices.length === 0) {
      // A refused answer marks all of the request's rows with its code.
      req.aiUsageIds.push(...rowsOf.flat())
      const failed = answers.find(answer => answer.call.kind !== 'ok')
      if (failed) return require('../ai').respondFromAiFailure(res, failed.call)
      return refuseNoImage(req, res)
    }
    answers.forEach((answer, i) => {
      if (!answer.image) markAiUsageRejected({ ids: rowsOf[i], code: 'NO_IMAGE', log: req.log })
    })
    const looksRead = choices.filter(choice => choice.lookRead).length
    req.log[looksRead === answers.length ? 'info' : 'warn']({
      event: 'ai.menu_design_words.done', wordsLength: words.length, pictures: choices.length, looksRead,
    })
    return res.json({ choices: choices.map(({ image, draft }) => ({ image, draft })) })
  } catch (err) {
    req.log.error({ err, event: 'ai.menu_design_words.failed' })
    return res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
