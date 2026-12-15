'use strict'
/**
 * Plan 840: the support and feedback channel.
 * GET /config -> { whatsappUrl }; POST /reports (every signed-in role, 5 per user per hour) -> 201 { id };
 * platform admin only: GET /reports?status=, PATCH /reports/:id, DELETE /reports/:id.
 * The server adds the person, the business and the caller's own recent warn/error log lines. Log lines carry ids only.
 */
const crypto = require('node:crypto')
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken, requirePlatformAdmin } = require('../middleware/auth')
const { createRateLimiter, userOrIpKey } = require('../middleware/rate-limit')
const mail = require('../services/mail')
const { supportReportCreateSchema, supportReportStatusSchema } = require('../generated/schemas/support-report.schema')

const router = Router()
const col = name => mongoose.connection.db.collection(name)
const REPORTS = 'supportReports'
const STATUSES = ['new', 'seen', 'done']
const LOG_WINDOW_MS = 30 * 60 * 1000

const reportLimiter = createRateLimiter({ windowMs: 3600000, max: 5, message: 'Too many reports', keyGenerator: userOrIpKey })

/** `https://wa.me/<digits>` from SUPPORT_WHATSAPP (spaces, + and - removed; 8 to 15 digits), else null. */
function whatsappUrl() {
  const digits = String(process.env.SUPPORT_WHATSAPP ?? '').replace(/[\s+-]/g, '')
  return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}` : null
}

/** The screen address without its query and hash. */
function cutPage(page) {
  return String(page).split(/[?#]/)[0]
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function mailBody(report) {
  const lines = [
    `Kind: ${report.kind}`,
    `Message: ${report.message}`,
    `Page: ${report.page}`,
    `Person: ${report.userName} (${report.userId})`,
    `Role: ${report.role}`,
    `Business: ${report.businessName} (${report.businessId})`,
    'Recent log lines:',
    ...(report.logs.length
      ? report.logs.map(l => `- ${new Date(l.createdAt).toISOString()} ${l.event}: ${l.message}`)
      : ['- none']),
  ]
  const text = lines.join('\n')
  return { text, html: `<pre>${escapeHtml(text)}</pre>` }
}

router.get('/config', verifyToken, (_req, res) => {
  res.json({ whatsappUrl: whatsappUrl() })
})

router.post('/reports', verifyToken, reportLimiter, async (req, res) => {
  const parsed = supportReportCreateSchema.safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: 'Invalid report', issues: parsed.error.issues })
  try {
    const userId = String(req.user.userId)
    const businessId = String(req.user.businessId ?? '')
    const business = businessId ? await col('businesses').findOne({ _id: businessId }, { projection: { name: 1 } }) : null
    const rawLogs = await col('app_logs')
      .find({ userId, level: { $in: ['warn', 'error'] }, createdAt: { $gte: new Date(Date.now() - LOG_WINDOW_MS) } })
      .sort({ createdAt: -1 })
      .limit(15)
      .toArray()
    const report = {
      _id: crypto.randomUUID(),
      kind: parsed.data.kind,
      message: parsed.data.message,
      page: cutPage(parsed.data.page),
      userId,
      userName: String(req.user.name ?? ''),
      role: String(req.user.businessRole ?? ''),
      businessId,
      businessName: business?.name ?? '',
      logs: rawLogs.map(l => ({
        event: String(l.event ?? ''),
        message: String(l.message ?? '').slice(0, 300),
        createdAt: new Date(l.createdAt).getTime(),
      })),
      status: 'new',
      emailed: null,
      createdAt: Date.now(),
    }
    await col(REPORTS).insertOne(report)
    const to = process.env.SUPPORT_EMAIL
    if (to) {
      const { text, html } = mailBody(report)
      const result = await mail.sendMail({ to, subject: `FoodVibe: ${report.kind} from ${report.businessName}`, text, html })
      const emailed = result?.ok === true
      await col(REPORTS).updateOne({ _id: report._id }, { $set: { emailed } })
    }
    req.log.info({ event: 'support.report.created', id: report._id, kind: report.kind })
    res.status(201).json({ id: report._id })
  } catch (err) {
    req.log.error({ err, event: 'support.report.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.get('/reports', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const status = req.query.status
    if (status !== undefined && !STATUSES.includes(status)) return res.status(400).json({ error: 'BAD_STATUS' })
    const filter = status ? { status } : {}
    const rows = await col(REPORTS).find(filter).sort({ createdAt: -1, _id: -1 }).limit(200).toArray()
    res.json({ rows })
  } catch (err) {
    req.log.error({ err, event: 'support.list.failed' })
    res.status(500).json({ error: 'Server error' })
  }
})

router.patch('/reports/:id', verifyToken, requirePlatformAdmin, async (req, res) => {
  const parsed = supportReportStatusSchema.safeParse(req.body ?? {})
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status', issues: parsed.error.issues })
  try {
    const result = await col(REPORTS).updateOne({ _id: String(req.params.id) }, { $set: { status: parsed.data.status } })
    if (result.matchedCount === 0) return res.status(404).json({ error: 'Not found' })
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'support.status.failed', id: req.params.id })
    res.status(500).json({ error: 'Server error' })
  }
})

router.delete('/reports/:id', verifyToken, requirePlatformAdmin, async (req, res) => {
  try {
    const result = await col(REPORTS).deleteOne({ _id: String(req.params.id) })
    if (result.deletedCount === 0) return res.status(404).json({ error: 'Not found' })
    res.json({ ok: true })
  } catch (err) {
    req.log.error({ err, event: 'support.delete.failed', id: req.params.id })
    res.status(500).json({ error: 'Server error' })
  }
})

module.exports = router
