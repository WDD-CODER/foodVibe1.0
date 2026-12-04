'use strict'
/**
 * Plan 840: support and feedback channel.
 * GET /config -> { whatsappUrl }; POST /reports (any signed-in user); admin only: GET /reports, PATCH/DELETE /reports/:id.
 * The server, not the browser, adds the person, the business and the caller's own recent warn/error log lines.
 * The create log line carries the id and kind only, never the message text.
 */
const crypto = require('crypto')
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken, requirePlatformAdmin } = require('../middleware/auth')
const { createRateLimiter, userOrIpKey } = require('../middleware/rate-limit')
const { supportReportCreateSchema, supportReportStatusSchema } = require('../generated/schemas/support-report.schema')
const mail = require('../services/mail')

const router = Router()
const col = name => mongoose.connection.db.collection(name)

const STATUSES = ['new', 'seen', 'done']
const LOG_WINDOW_MS = 30 * 60 * 1000
const LOG_LIMIT = 15
const LOG_MESSAGE_MAX = 300

const reportLimiter = createRateLimiter({ windowMs: 3600000, max: 5, message: 'Too many reports', keyGenerator: userOrIpKey })

const escapeHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** `https://wa.me/<digits>` from SUPPORT_WHATSAPP (8 to 15 digits after removing spaces, + and -), else null. */
function whatsappUrl() {
  const digits = String(process.env.SUPPORT_WHATSAPP ?? '').replace(/[\s+-]/g, '')
  return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}` : null
}

function mailBody(doc) {
  const lines = [
    `Kind: ${doc.kind}`,
    `Message: ${doc.message}`,
    `Screen: ${doc.page}`,
    `Person: ${doc.userName}`,
    `Role: ${doc.role}`,
    `Business: ${doc.businessName}`,
    'Recent errors:',
    ...(doc.logs.length ? doc.logs.map(l => `- ${new Date(l.createdAt).toISOString()} ${l.event}: ${l.message}`) : ['- none']),
  ]
  return { text: lines.join('\n'), html: lines.map(l => `<p>${escapeHtml(l)}</p>`).join('') }
}

router.get('/config', verifyToken, (req, res) => {
  res.json({ whatsappUrl: whatsappUrl() })
})

router.post('/reports', verifyToken, reportLimiter, async (req, res) => {
  try {
    const parsed = supportReportCreateSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Invalid report', issues: parsed.error.issues })
    const { kind, message } = parsed.data
    const page = parsed.data.page.split(/[?#]/)[0]
    const userId = String(req.user.userId)
    const businessId = req.user.businessId ?? ''
    const business = businessId ? await col('businesses').findOne({ _id: businessId }, { projection: { name: 1 } }) : null
    const logRows = await col('app_logs')
      .find({ userId, level: { $in: ['warn', 'error'] }, createdAt: { $gte: new Date(Date.now() - LOG_WINDOW_MS) } })
      .sort({ createdAt: -1 })
      .limit(LOG_LIMIT)
      .toArray()
    const id = crypto.randomUUID()
    const supportEmail = process.env.SUPPORT_EMAIL
    const doc = {
      _id: id,
      kind,
      message,
      page,
      userId,
      userName: req.user.name ?? '',
      role: req.user.businessRole ?? '',
      businessId,
      businessName: business?.name ?? '',
      logs: logRows.map(l => ({
        event: String(l.event ?? ''),
        message: String(l.message ?? '').slice(0, LOG_MESSAGE_MAX),
        createdAt: new Date(l.createdAt).getTime(),
      })),
      status: 'new',
      emailed: null,
      createdAt: Date.now(),
    }
    await col('supportReports').insertOne(doc)
    if (supportEmail) {
      let emailed = false
      try {
        const { text, html } = mailBody(doc)
        const result = await mail.sendMail({ to: supportEmail, subject: `FoodVibe: ${kind} from ${doc.businessName}`, text, html })
        emailed = result?.ok === true
      } catch (err) {
        req.log.warn({ err, event: 'support.report.email_failed', id })
      }
      await col('supportReports').updateOne({ _id: id }, { $set: { emailed } })
    }
    req.log.info({ event: 'support.report.created', id, kind })
    res.status(201).json({ id })
  } catch (err) {
    req.log.error({ err, event: 'support.report.create_failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.get('/reports', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const { status } = req.query
    if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: 'BAD_STATUS' })
    const rows = await col('supportReports').find(status === undefined ? {} : { status }).sort({ createdAt: -1 }).limit(200).toArray()
    res.json({ rows })
  } catch (err) {
    req.log.error({ err, event: 'support.report.list_failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.patch('/reports/:id', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const parsed = supportReportStatusSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status', issues: parsed.error.issues })
    const result = await col('supportReports').updateOne({ _id: String(req.params.id) }, { $set: { status: parsed.data.status } })
    if (result.matchedCount === 0) return res.status(404).json({ error: 'Not found' })
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'support.report.status_failed', id: req.params.id })
    res.status(500).json({ error: 'Server error' })
  }
})

router.delete('/reports/:id', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const result = await col('supportReports').deleteOne({ _id: String(req.params.id) })
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Not found' })
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'support.report.delete_failed', id: req.params.id })
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
