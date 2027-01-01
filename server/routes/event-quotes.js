'use strict'
/**
 * Plan 829: the client price quote of an event. `ownerRouter` (/api/v1/events/:id/quotes) is the owner's door: create a
 * numbered version, list, send by email, mark sent, withdraw. `pageRouter` (/q) is the client's public door: the quote
 * page and its PDF, guarded only by the unguessable token. Logs carry the event id and version, never a token,
 * an address, a name or an amount.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { publicReadLimiter } = require('../middleware/rate-limit')
const { scopeFilter } = require('../utils/business-scope')
const { assertCan } = require('../utils/permissions')
const { applyStageChange } = require('../utils/event-stage')
const { actorOf } = require('../utils/actor')
const { isPublicTokenShape } = require('../utils/public-token')
const { LIVE } = require('../jobs/purge-deleted')
const { buildQuote, renderQuoteHtml, quoteEmail, quoteFileName } = require('../services/event-quote')
const mail = require('../services/mail')
const menuPdf = require('../services/menu-pdf')
const liveBus = require('../services/live-bus')

const ownerRouter = Router({ mergeParams: true })
const pageRouter = Router()

const events = () => mongoose.connection.db.collection('menuEvents')
const quotes = () => mongoose.connection.db.collection('eventQuotes')
const businesses = () => mongoose.connection.db.collection('businesses')

const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const SENT_VIA = ['whatsapp', 'link']

ownerRouter.use(verifyToken, requireModule('events'), dataWriteLimiter)

/** The owner (never a consultant or staff member) of the business; sends the 403 otherwise. */
function ownerOnly(req, res) {
  if (!assertCan(req, res, 'editMoney')) return false
  if (req.user?.businessRole !== 'owner') {
    res.status(403).json({ error: 'FORBIDDEN', messageKey: 'no_permission' })
    return false
  }
  return true
}

async function loadEvent(req, res) {
  const event = await events().findOne({ _id: req.params.id, ...scopeFilter(req), ...LIVE })
  if (!event) res.status(404).json({ error: 'Event not found' })
  return event
}

async function loadQuote(req, res, event) {
  const quote = await quotes().findOne({ _id: req.params.qid, eventId: event._id, businessId: event.businessId })
  if (!quote) res.status(404).json({ error: 'Quote not found' })
  return quote
}

function fail(req, res, name, err) {
  req.log.error({ err, event: `eventQuotes.${name}.failed`, eventId: req.params.id })
  res.status(500).json({ error: 'Server error' })
}

/** The app address for the link: PUBLIC_BASE_URL, else (outside production) the first allowed origin. */
function baseUrl() {
  const own = (process.env.PUBLIC_BASE_URL || '').trim()
  if (own) return own.replace(/\/+$/, '')
  if (process.env.NODE_ENV === 'production') return null
  return (process.env.ALLOWED_ORIGIN || 'http://localhost:4200').split(',')[0].trim().replace(/\/+$/, '')
}

/**
 * The first send moves an inquiry (or an event with no stage) to "quote sent"; a later stage is left alone.
 * Plan 1048: a move tells the business's open windows (the event id only).
 */
async function moveToQuoteSent(req, event, now) {
  const stage = event.stage ?? 'inquiry'
  if (stage !== 'inquiry') return
  const change = applyStageChange(event, { stage: 'quote_sent' }, actorOf(req), now)
  if (!change.ok || !change.push) return
  const moved = await events().findOneAndUpdate(
    { _id: event._id, ...scopeFilter(req), ...LIVE, stage: event.stage ?? { $exists: false } },
    { $set: { ...change.set, updatedAt: now }, $push: { stageHistory: change.push } },
  )
  if (!moved) return
  const tab = typeof req.headers['x-tab-id'] === 'string' ? req.headers['x-tab-id'].slice(0, 64) : ''
  liveBus.publish(req.user.businessId, { entity: 'menuEvents', ids: [event._id], kind: 'update' }, tab)
}

async function markSent(req, event, quote, via, to, now) {
  const set = { sentAt: now, sentVia: via }
  if (to) set.sentTo = to.slice(0, 200)
  await quotes().updateOne({ _id: quote._id }, { $set: set })
  await moveToQuoteSent(req, event, now)
  req.log.info({ event: 'eventQuotes.sent', eventId: event._id, version: quote.version, via })
  return { ...quote, ...set }
}

// GET /api/v1/events/:id/quotes
ownerRouter.get('/', async (req, res) => {
  try {
    if (!ownerOnly(req, res)) return
    const event = await loadEvent(req, res)
    if (!event) return
    const list = await quotes()
      .find({ eventId: event._id, businessId: event.businessId })
      .sort({ version: -1 })
      .project({ token: 1, version: 1, createdAt: 1, sentAt: 1, sentVia: 1, status: 1, 'snapshot.total': 1 })
      .toArray()
    res.json(list)
  } catch (err) {
    fail(req, res, 'list', err)
  }
})

// POST /api/v1/events/:id/quotes  { …eventQuoteInput }
ownerRouter.post('/', async (req, res) => {
  try {
    if (!ownerOnly(req, res)) return
    const event = await loadEvent(req, res)
    if (!event) return
    const business = await businesses().findOne({ _id: event.businessId }, { projection: { name: 1 } })
    const profile = await mongoose.connection.db.collection('frontDeskProfiles')
      .findOne({ businessId: event.businessId, ...LIVE }, { projection: { phone: 1, address: 1 } })
    const built = await buildQuote({ event, business, profile, input: req.body ?? {}, actor: actorOf(req), now: Date.now() })
    if (!built.ok) return res.status(built.status).json({ error: built.error })
    req.log.info({ event: 'eventQuotes.created', eventId: event._id, version: built.doc.version })
    res.status(201).json(built.doc)
  } catch (err) {
    fail(req, res, 'create', err)
  }
})

/**
 * The event and its quote that may be mailed; sends the refusal and returns null otherwise. The send and its preview
 * share it.
 */
async function loadActive(req, res) {
  if (!ownerOnly(req, res)) return null
  const event = await loadEvent(req, res)
  if (!event) return null
  const quote = await loadQuote(req, res, event)
  if (!quote) return null
  if (quote.status !== 'active') {
    res.status(409).json({ error: 'QUOTE_WITHDRAWN' })
    return null
  }
  return { event, quote }
}

/** The mail of one quote as it is sent; sends the 500 and returns null when the app has no address of its own. */
function mailOf(req, res, { event, quote }) {
  const base = baseUrl()
  if (!base) {
    req.log.error({ event: 'eventQuotes.email.no_base_url', eventId: event._id, version: quote.version })
    res.status(500).json({ error: 'NO_BASE_URL' })
    return null
  }
  return quoteEmail(quote, `${base}/q/${quote.token}`)
}

/** The e-mail saved on the event's client, or ''. */
async function clientEmail(event) {
  if (!event.clientId) return ''
  const client = await mongoose.connection.db.collection('clients')
    .findOne({ _id: event.clientId, businessId: event.businessId, ...LIVE }, { projection: { email: 1 } })
  const email = typeof client?.email === 'string' ? client.email.trim() : ''
  return email.length <= 200 && EMAIL_SHAPE.test(email) ? email : ''
}

// GET /api/v1/events/:id/quotes/:qid/email-preview — the e-mail to the saved client; it changes nothing.
ownerRouter.get('/:qid/email-preview', async (req, res) => {
  try {
    const found = await loadActive(req, res)
    if (!found) return
    const message = mailOf(req, res, found)
    if (!message) return
    res.json({ to: await clientEmail(found.event), subject: message.subject, text: message.text })
  } catch (err) {
    fail(req, res, 'email_preview', err)
  }
})

// POST /api/v1/events/:id/quotes/:qid/email  { to }
ownerRouter.post('/:qid/email', async (req, res) => {
  try {
    const found = await loadActive(req, res)
    if (!found) return
    const { event, quote } = found
    const to = typeof req.body?.to === 'string' ? req.body.to.trim() : ''
    if (!to || to.length > 200 || !EMAIL_SHAPE.test(to)) return res.status(400).json({ error: 'BAD_EMAIL' })
    const message = mailOf(req, res, found)
    if (!message) return
    const sent = await mail.sendMail({ to, ...message })
    if (!sent.ok) {
      req.log.warn({ event: 'eventQuotes.email.failed', eventId: event._id, version: quote.version })
      return res.status(502).json({ error: sent.error === 'MAIL_NOT_CONFIGURED' ? 'MAIL_NOT_CONFIGURED' : 'MAIL_FAILED' })
    }
    res.json(await markSent(req, event, quote, 'email', to, Date.now()))
  } catch (err) {
    fail(req, res, 'email', err)
  }
})

// POST /api/v1/events/:id/quotes/:qid/sent  { via: 'whatsapp' | 'link' }
ownerRouter.post('/:qid/sent', async (req, res) => {
  try {
    if (!ownerOnly(req, res)) return
    const via = req.body?.via
    if (!SENT_VIA.includes(via)) return res.status(400).json({ error: 'BAD_VIA' })
    const event = await loadEvent(req, res)
    if (!event) return
    const quote = await loadQuote(req, res, event)
    if (!quote) return
    if (quote.status !== 'active') return res.status(409).json({ error: 'QUOTE_WITHDRAWN' })
    res.json(await markSent(req, event, quote, via, null, Date.now()))
  } catch (err) {
    fail(req, res, 'sent', err)
  }
})

// POST /api/v1/events/:id/quotes/:qid/withdraw
ownerRouter.post('/:qid/withdraw', async (req, res) => {
  try {
    if (!ownerOnly(req, res)) return
    const event = await loadEvent(req, res)
    if (!event) return
    const quote = await loadQuote(req, res, event)
    if (!quote) return
    if (quote.status === 'withdrawn') return res.json(quote)
    const set = { status: 'withdrawn', withdrawnAt: Date.now() }
    await quotes().updateOne({ _id: quote._id }, { $set: set })
    req.log.info({ event: 'eventQuotes.withdrawn', eventId: event._id, version: quote.version })
    res.json({ ...quote, ...set })
  } catch (err) {
    fail(req, res, 'withdraw', err)
  }
})

// ---------------------------------------------------------------------------
// The client's door
// ---------------------------------------------------------------------------
const PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'"

function messagePage(res, status, text) {
  res.status(status)
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': PAGE_CSP })
  res.send(`<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="robots" content="noindex"></head><body style="font-family:Arial,sans-serif;padding:32px"><p>${text}</p></body></html>`)
}

/** The active quote of a token, or null (a bad shape is answered before any read). */
async function activeQuote(token) {
  if (!isPublicTokenShape(token)) return null
  return quotes().findOne({ token, status: 'active' })
}

function pageHeaders(res, type) {
  res.set({
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': PAGE_CSP,
  })
}

async function hasNewer(quote) {
  return !!(await quotes().findOne({
    eventId: quote.eventId, businessId: quote.businessId, status: 'active', version: { $gt: quote.version },
  }, { projection: { _id: 1 } }))
}

pageRouter.get('/:token', publicReadLimiter, async (req, res) => {
  try {
    const quote = await activeQuote(req.params.token)
    if (!quote) return messagePage(res, 404, 'הקישור אינו פעיל')
    pageHeaders(res, 'text/html; charset=utf-8')
    res.send(renderQuoteHtml(quote, { fonts: 'embedded', newerExists: await hasNewer(quote) }))
  } catch (err) {
    req.log.error({ err, event: 'eventQuotes.page.failed' })
    messagePage(res, 500, 'שגיאה, נסו שוב בעוד רגע')
  }
})

pageRouter.get('/:token/pdf', publicReadLimiter, async (req, res) => {
  try {
    const quote = await activeQuote(req.params.token)
    if (!quote) return messagePage(res, 404, 'הקישור אינו פעיל')
    const html = renderQuoteHtml(quote, { fonts: 'embedded', newerExists: await hasNewer(quote) })
    let pdf
    try {
      pdf = await menuPdf.renderPdf(html)
    } catch (err) {
      if (err && (err.code === 'PDF_BUSY' || err.code === 'PDF_UNAVAILABLE')) {
        return messagePage(res, 503, 'לא ניתן להפיק PDF כרגע, אפשר לנסות שוב בעוד רגע')
      }
      throw err
    }
    pageHeaders(res, 'application/pdf')
    const fileName = quoteFileName(quote.snapshot?.eventName, quote.version)
    res.set('Content-Disposition', `attachment; filename="quote-${quote.version}.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}`)
    res.send(Buffer.from(pdf))
  } catch (err) {
    req.log.error({ err, event: 'eventQuotes.pdf.failed' })
    messagePage(res, 500, 'שגיאה, נסו שוב בעוד רגע')
  }
})

module.exports = { ownerRouter, pageRouter }
