'use strict'
/**
 * Plan 855: POST /api/v1/purchase-orders/:id/send-email mails a saved supplier order to the address saved on its
 * supplier (never an address from the request) and marks the order sent. The mail is built here from the stored order
 * and carries no price, total or cost. Logs name the order id and the result, never the address or the body.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { z } = require('zod')
const { verifyToken } = require('../middleware/auth')
const { checkStoredDoc } = require('../middleware/validate')
const { createRateLimiter, userOrIpKey } = require('../middleware/rate-limit')
const { scopeFilter } = require('../utils/business-scope')
const { assertCan, hideMoneyFromStaff } = require('../utils/permissions')
const { orderQtyText } = require('../utils/order-text')
const { hasRealEmail } = require('../utils/user-email')
const { LIVE } = require('../jobs/purge-deleted')
const mail = require('../services/mail')
const { publishAfterWrite } = require('../services/live-bus')
const User = require('../models/user.model')

const TYPE = 'purchaseOrders'
const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/
const SAME_ORDER_GAP_MS = 60 * 1000
const router = Router()

// Plan 1050: a notice only when the mail went out and the order changed (an unsent mail answers 200 with no order).
router.use(publishAfterWrite((path, req, body) =>
  body?.order ? { entity: TYPE, ids: [path.split('/').filter(Boolean)[0]], kind: 'update' } : null))

/** Hebrew texts of the mail. */
const TEXT = {
  hello: 'שלום,',
  intro: 'להלן הזמנה מ-{business} עבור {event}.',
  updateIntro: 'עדכון להזמנה קודמת מ-{business} עבור {event}. השינויים:',
  full: 'ההזמנה כפי שהיא עכשיו:',
  thanks: 'תודה רבה',
  subject: 'הזמנה מ-{business} — {event}',
  updateSubject: 'עדכון להזמנה — {business} — {event}',
}

const bodySchema = z.strictObject({
  update: z.boolean().optional(),
  changes: z.array(z.string().max(200)).max(20).optional(),
})

const userLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.ORDER_EMAIL_LIMIT_MAX ?? 10),
  keyGenerator: userOrIpKey,
  message: 'TOO_MANY_SENDS',
})

/** Orders being mailed right now: a second press while the first runs is refused. */
const inFlight = new Set()

const db = () => mongoose.connection.db

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** yyyy-mm-dd as dd.mm.yyyy; empty when it is not a date. */
function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  return m ? `${m[3]}.${m[2]}.${m[1]}` : ''
}

function lineText(l) {
  const pack = l.purchase ? ` (${[l.purchase.count, l.purchase.unit].filter((p) => p !== '').join(' ')})` : ''
  return `${l.name} – ${orderQtyText(l.buyQty, l.unit)}${pack}`
}

/** The mail's subject, text and HTML; only name, quantity, unit and pack of each line, never a price. */
function buildMail({ business, event, order, update, changes }) {
  const eventLabel = [event?.name, formatDate(event?.eventDate)].filter(Boolean).join(' ')
  const fill = (tpl) => tpl.replace('{business}', business).replace('{event}', eventLabel)
  const subject = fill(update ? TEXT.updateSubject : TEXT.subject).replace(/ —\s*$/, '')
  const lines = order.lines.map(lineText)
  const parts = [TEXT.hello, '', fill(update ? TEXT.updateIntro : TEXT.intro)]
  if (update && changes.length) parts.push(...changes.map((c) => `• ${c}`), '', TEXT.full)
  parts.push(...lines.map((l) => `• ${l}`), '', TEXT.thanks, business)
  const text = parts.join('\n')
  const li = (s) => `<li>${escapeHtml(s)}</li>`
  const html =
    `<div dir="rtl"><p>${escapeHtml(TEXT.hello)}</p><p>${escapeHtml(fill(update ? TEXT.updateIntro : TEXT.intro))}</p>` +
    (update && changes.length ? `<ul>${changes.map(li).join('')}</ul><p>${escapeHtml(TEXT.full)}</p>` : '') +
    `<ul>${lines.map(li).join('')}</ul><p>${escapeHtml(TEXT.thanks)}<br>${escapeHtml(business)}</p></div>`
  return { subject, text, html }
}

/**
 * The order of this business the caller may edit, and the address saved on its supplier; sends the refusal and returns
 * null otherwise. The send and its preview share it.
 */
async function loadSendable(req, res, orderId) {
  const order = await db().collection(TYPE).findOne({ _id: orderId, ...scopeFilter(req), ...LIVE })
  if (!order) {
    res.status(404).json({ error: 'Order not found' })
    return null
  }
  if (!assertCan(req, res, 'edit', { type: TYPE, doc: order })) return null

  const supplier = await db().collection('suppliers').findOne({ _id: order.supplierId, ...scopeFilter(req), ...LIVE })
  const to = typeof supplier?.email === 'string' ? supplier.email.trim() : ''
  if (!to || to.length > 200 || !EMAIL_SHAPE.test(to)) {
    res.status(422).json({ error: 'SUPPLIER_NO_EMAIL' })
    return null
  }
  return { order, to }
}

/** The mail of one order as it is sent. */
async function mailOf(req, order, { update = false, changes = [] } = {}) {
  const business = (await db().collection('businesses').findOne({ _id: order.businessId }, { projection: { name: 1 } }))?.name ?? ''
  const event = order.eventIds?.[0]
    ? await db().collection('menuEvents').findOne({ _id: order.eventIds[0], ...scopeFilter(req), ...LIVE }, { projection: { name: 1, eventDate: 1 } })
    : null
  return buildMail({ business, event, order, update, changes })
}

// GET /api/v1/purchase-orders/:id/email-preview — what send-email would mail; it changes nothing.
router.get('/:id/email-preview', verifyToken, async (req, res) => {
  const orderId = String(req.params.id)
  try {
    const found = await loadSendable(req, res, orderId)
    if (!found) return
    const { subject, text } = await mailOf(req, found.order)
    return res.json({ to: found.to, subject, text })
  } catch (err) {
    req.log.error({ err, event: 'purchaseOrders.email_preview.error', orderId })
    return res.status(500).json({ error: 'Server error' })
  }
})

// POST /api/v1/purchase-orders/:id/send-email  { update?, changes? }
router.post('/:id/send-email', verifyToken, userLimiter, async (req, res) => {
  const orderId = String(req.params.id)
  try {
    const parsed = bodySchema.safeParse(req.body ?? {})
    if (!parsed.success) return res.status(400).json({ error: 'BAD_SEND_INPUT', issues: parsed.error.issues })
    const { update = false, changes = [] } = parsed.data
    const orders = db().collection(TYPE)
    const found = await loadSendable(req, res, orderId)
    if (!found) return
    const { order, to } = found

    if (inFlight.has(orderId) || (order.sentAt && Date.now() - order.sentAt < SAME_ORDER_GAP_MS)) {
      return res.status(429).json({ error: 'TOO_SOON' })
    }
    inFlight.add(orderId)
    try {
      const user = await User.findById(String(req.user.userId)).lean()
      const replyTo = hasRealEmail(user) ? String(user.email).trim() : undefined
      const content = await mailOf(req, order, { update, changes })
      const sent = await mail.sendMail({ to, ...content, ...(replyTo ? { replyTo } : {}) })

      if (!sent.ok) {
        req.log.warn({ event: 'purchaseOrders.send_email.failed', orderId, error: sent.error })
        return sent.error === 'MAIL_NOT_CONFIGURED'
          ? res.status(503).json({ error: 'MAIL_NOT_CONFIGURED' })
          : res.status(502).json({ error: 'MAIL_FAILED' })
      }
      if (sent.skipped) {
        req.log.info({ event: 'purchaseOrders.send_email.skipped', orderId })
        return res.json({ sent: false, reason: 'MAIL_NOT_CONFIGURED' })
      }

      const now = Date.now()
      const sentLines = order.lines.map(({ expectedPrice: _price, ...rest }) => rest)
      const merged = { ...order, status: 'sent', sentAt: now, sentVia: 'email', sentLines, sendCount: (order.sendCount ?? 0) + 1, updatedAt: now }
      const check = checkStoredDoc(TYPE, merged)
      if (!check.ok) {
        req.log.error({ event: 'purchaseOrders.send_email.invalid_doc', orderId })
        return res.status(500).json({ error: 'Server error' })
      }
      const saved = await orders.findOneAndUpdate(
        { _id: orderId, ...scopeFilter(req), ...LIVE },
        { $set: { status: merged.status, sentAt: now, sentVia: 'email', sentLines, sendCount: merged.sendCount, updatedAt: now } },
        { returnDocument: 'after' },
      )
      req.log.info({ event: 'purchaseOrders.send_email.sent', orderId, update })
      return res.json({ order: hideMoneyFromStaff(req.user, TYPE, saved), sentTo: to })
    } finally {
      inFlight.delete(orderId)
    }
  } catch (err) {
    req.log.error({ err, event: 'purchaseOrders.send_email.error', orderId })
    return res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
