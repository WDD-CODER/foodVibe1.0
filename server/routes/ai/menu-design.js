'use strict'
// Plan 766 (C-AI): the menu designer's AI. POST /api/v1/ai/menu-design/variants (a picture, a link or a description
// -> three designs), /refine (a design and a request in words -> the changed design) and, plan 773, /from-image (a
// picture of the chef's own menu -> that picture without its text, and a design on it). Nothing is stored but the usage
// rows callGemini writes. Logs carry kinds, lengths and counts only: never the text, the address or the picture.
// ai.js requires this file before it sets its own module.exports, so respondFromGeminiFailure, usageOf, requestedModel
// and isSafeUrl are read with require('../ai') INSIDE a handler, never at the top of this file.
const { Router } = require('express')
const { verifyToken } = require('../../middleware/auth')
const { requireModule } = require('../../middleware/require-module')
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit')
const { badRequest } = require('../../middleware/validate')
const { callGemini, responseText } = require('../../services/gemini-client')
const { extractJsonPayload } = require('../../services/ai-recipe-helpers')
const menuPdf = require('../../services/menu-pdf')
const {
  menuDesignPrompt, cleanDesignVariant, cleanRefinedDesign, designFromMenuPicture,
} = require('../../utils/menu-design-ai')
const {
  menuDesignVariantsRequestSchema, menuDesignRefineRequestSchema, menuDesignFromImageRequestSchema,
  MENU_DESIGN_IMAGE_MAX_BASE64, MENU_DESIGN_IMAGE_MIME_TYPES,
} = require('../../generated/schemas/ai-menu-design.schema')

const VARIANTS = 3
const SCREENSHOT_WIDTH = 1280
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
  if (process.env.GEMINI_API_KEY) return next()
  return res.status(503).json({ error: 'AI generation is not configured on this server' })
}

const gate = [verifyToken, requireModule('menu_design'), menuDesignLimiter, configured]

/** An https address that does not lead into a private network. */
async function isAllowedReferenceUrl(url) {
  return /^https:\/\//i.test(url) && require('../ai').isSafeUrl(url)
}

/** The error code of a picture the routes do not take, or null; a missing value is left to the schema. */
function pictureRefusal(mimeType, imageBase64) {
  if (typeof mimeType === 'string' && !MENU_DESIGN_IMAGE_MIME_TYPES.includes(mimeType)) return 'UNSUPPORTED_FILE_TYPE'
  if (typeof imageBase64 === 'string' && imageBase64.length > MENU_DESIGN_IMAGE_MAX_BASE64) return 'IMAGE_TOO_LARGE'
  return null
}

function refusePicture(res, code) {
  return badRequest(res, code, code === 'IMAGE_TOO_LARGE' ? { max: MENU_DESIGN_IMAGE_MAX_BASE64 } : {})
}

/** One model call, with the reference picture as an inline part when there is one. Answers the callGemini result. */
function askModel(req, { kind, text, image, temperature, feature }) {
  const ai = require('../ai')
  return callGemini({
    body: {
      system_instruction: { parts: [{ text: menuDesignPrompt(kind) }] },
      contents: [{ role: 'user', parts: [{ text }, ...(image ? [{ inlineData: image }] : [])] }],
      generationConfig: { temperature, maxOutputTokens: 8192 },
    },
    timeoutMs: TIMEOUT_MS,
    log: req.log,
    eventPrefix: `ai.${feature}`,
    needsMedia: image ? 'image' : undefined,
    model: ai.requestedModel(req),
    usage: { ...ai.usageOf(req), feature },
  })
}

router.post('/variants', ...gate, async (req, res) => {
  const reference = req.body?.reference
  if (reference?.kind === 'image') {
    const refusal = pictureRefusal(reference.mimeType, reference.imageBase64)
    if (refusal) return refusePicture(res, refusal)
  }
  const body = menuDesignVariantsRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const wanted = body.data.reference

  try {
    let text = 'Design three menu looks in the spirit of the attached picture.'
    let image = null
    if (wanted.kind === 'text') {
      text = `Design three menu looks from this description:\n${wanted.text}`
    } else if (wanted.kind === 'image') {
      image = { mimeType: wanted.mimeType, data: wanted.imageBase64 }
      if (wanted.note?.trim()) text += `\nThe chef's note about it:\n${wanted.note.trim()}`
    } else {
      if (!(await isAllowedReferenceUrl(wanted.url))) return badRequest(res, 'URL_NOT_ALLOWED')
      try {
        const png = await menuPdf.screenshotUrl(wanted.url, { width: SCREENSHOT_WIDTH })
        image = { mimeType: 'image/png', data: png.toString('base64') }
      } catch (err) {
        req.log.warn({
          event: 'ai.menu_design_variants.capture_failed',
          code: menuPdf.isMenuPdfError(err) ? err.code : 'unknown',
        })
        return res.status(502).json({ error: 'URL_CAPTURE_FAILED' })
      }
    }

    const call = await askModel(req, {
      kind: wanted.kind, text, image, temperature: 0.8, feature: 'menu_design_variants',
    })
    if (call.kind !== 'ok') return require('../ai').respondFromGeminiFailure(res, call)

    const raw = responseText(call.data)
    const answered = extractJsonPayload(raw).value?.variants
    const list = Array.isArray(answered) ? answered : []
    const variants = Array.from({ length: VARIANTS }, (_, i) => cleanDesignVariant(list[i], i))
    const fallbacks = variants.filter(variant => variant.fallback).length
    req.log[fallbacks ? 'warn' : 'info']({
      event: 'ai.menu_design_variants.done', kind: wanted.kind, rawLength: raw.length, fallbacks,
    })
    return res.json({ variants })
  } catch (err) {
    req.log.error({ err, event: 'ai.menu_design_variants.failed' })
    return res.status(500).json({ error: 'Server error' })
  }
})

router.post('/refine', ...gate, async (req, res) => {
  const body = menuDesignRefineRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const { design, request } = body.data

  try {
    const call = await askModel(req, {
      kind: 'refine',
      text: `CURRENT DESIGN:\n${JSON.stringify(design)}\n\nREQUEST:\n${request}`,
      image: null,
      temperature: 0.3,
      feature: 'menu_design_refine',
    })
    if (call.kind !== 'ok') return require('../ai').respondFromGeminiFailure(res, call)

    const raw = responseText(call.data)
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
 * The model call of one step of /from-image. Only the picture call is tied to the request's outcome: were the text call
 * a second tracked row, the picture's row would be marked as a retried one.
 */
function askAboutPicture(req, step, body) {
  const ai = require('../ai')
  const usage = { ...ai.usageOf(req), feature: 'menu_design_background' }
  const isCleaning = step === 'clean'
  return callGemini({
    body,
    timeoutMs: isCleaning ? IMAGE_TIMEOUT_MS : TIMEOUT_MS,
    log: req.log,
    eventPrefix: 'ai.menu_design_background',
    ...(isCleaning ? { imageOutput: true } : { needsMedia: 'image', model: ai.requestedModel(req) }),
    usage: isCleaning ? usage : { ...usage, ids: undefined },
  })
}

router.post('/from-image', ...gate, async (req, res) => {
  const refusal = pictureRefusal(req.body?.mimeType, req.body?.imageBase64)
  if (refusal) return refusePicture(res, refusal)
  const body = menuDesignFromImageRequestSchema.safeParse(req.body)
  if (!body.success) return badRequest(res, 'INVALID_REQUEST')
  const { mimeType, imageBase64 } = body.data

  try {
    const made = await designFromMenuPicture(
      { mimeType, data: imageBase64 },
      (step, requestBody) => askAboutPicture(req, step, requestBody),
    )
    if (made.failure) return require('../ai').respondFromGeminiFailure(res, made.failure)
    if (!made.image) {
      req.log.warn({ event: 'ai.menu_design_background.no_image' })
      return res.status(502).json({ error: 'NO_IMAGE', code: 'NO_IMAGE' })
    }
    req.log[made.lookRead ? 'info' : 'warn']({
      event: 'ai.menu_design_background.done', imageLength: made.image.base64.length, lookRead: made.lookRead,
    })
    return res.json({ image: made.image, draft: made.draft })
  } catch (err) {
    req.log.error({ err, event: 'ai.menu_design_background.failed' })
    return res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
