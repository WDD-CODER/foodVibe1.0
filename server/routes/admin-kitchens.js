'use strict'
/**
 * ADR 0041: the kitchens a platform admin prepares before the first visit — load the file, make and end the one-time
 * owner link, delete one nobody took. Every route is platform admin only; the link's token is never logged.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken, requirePlatformAdmin } = require('../middleware/auth')
const { createRateLimiter } = require('../middleware/rate-limit')
const { kitchenPackSchema } = require('../generated/schemas/kitchen-pack.schema')
const { createKitchenFromPack } = require('../services/kitchen-pack')
const { getBusiness, deletePreparedBusiness } = require('../services/business')
const invites = require('../services/team-invites')

const router = Router()
router.use(verifyToken, requirePlatformAdmin)

const MAX_ISSUES = 20

const writeLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.KITCHEN_WRITE_LIMIT_MAX ?? 60), // KITCHEN_WRITE_LIMIT_MAX lets tests change it
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'RATE_LIMITED',
})

const fail = (req, res, err, action) => {
  if (err?.code && err.status) return res.status(err.status).json({ error: err.code, ...(err.kitchen && { kitchen: err.kitchen }) })
  req.log.error({ err, event: 'admin.kitchens.failed', action, ...(err?.issues && { type: err.type, issues: err.issues.slice(0, MAX_ISSUES) }) })
  return res.status(500).json({ error: 'Server error' })
}

// POST /api/v1/admin/kitchens — the body is the kitchen file itself. Everything in it is written, or nothing.
router.post('/', writeLimiter, async (req, res) => {
  const parsed = kitchenPackSchema.safeParse(req.body)
  if (!parsed.success) {
    req.log.info({ event: 'admin.kitchens.refused', issues: parsed.error.issues.length })
    return res.status(400).json({
      error: 'KITCHEN_FILE_INVALID',
      issues: parsed.error.issues.slice(0, MAX_ISSUES).map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })),
    })
  }
  try {
    const { business, counts } = await createKitchenFromPack(parsed.data, { createdBy: String(req.user.userId) })
    req.log.info({ event: 'admin.kitchens.created', businessId: business._id, ...counts })
    res.status(201).json({ businessId: business._id, name: business.name, ...counts })
  } catch (err) {
    fail(req, res, err, 'create')
  }
})

// GET /api/v1/admin/kitchens/:id/owner-link — is a link open, and until when. The link itself is shown once, when made.
router.get('/:id/owner-link', async (req, res) => {
  try {
    const business = await getBusiness(req.params.id)
    if (!business?.prepared) return res.status(404).json({ error: 'NOT_FOUND' })
    res.json({ link: null, open: await invites.openOwnerLink(business._id) })
  } catch (err) {
    fail(req, res, err, 'link_read')
  }
})

// POST /api/v1/admin/kitchens/:id/owner-link — a new one-time link (7 days); the one before stops working.
router.post('/:id/owner-link', writeLimiter, async (req, res) => {
  try {
    const business = await getBusiness(req.params.id)
    if (!business?.prepared) return res.status(404).json({ error: 'NOT_FOUND' })
    const { invite, token } = await invites.createOwnerLink(business, req.user.userId)
    const link = invites.inviteLink(token)
    if (!link) {
      await invites.cancelOwnerLinks(business._id)
      return res.status(503).json({ error: 'NO_BASE_URL' })
    }
    req.log.info({ event: 'admin.kitchens.link_made', businessId: business._id, inviteId: invite._id })
    res.status(201).json({ link, open: invites.toOwnerLinkRow(invite) })
  } catch (err) {
    fail(req, res, err, 'link_make')
  }
})

// DELETE /api/v1/admin/kitchens/:id/owner-link — ends the open link.
router.delete('/:id/owner-link', async (req, res) => {
  try {
    const canceled = await invites.cancelOwnerLinks(String(req.params.id))
    if (!canceled) return res.status(404).json({ error: 'NOT_FOUND' })
    req.log.info({ event: 'admin.kitchens.link_canceled', businessId: String(req.params.id) })
    res.json({ ok: true })
  } catch (err) {
    fail(req, res, err, 'link_cancel')
  }
})

// DELETE /api/v1/admin/kitchens/:id — a prepared kitchen nobody took yet, with everything in it.
router.delete('/:id', async (req, res) => {
  const id = String(req.params.id)
  if (id === req.user.businessId) return res.status(403).json({ error: 'Cannot delete your own business' })
  try {
    if (!(await deletePreparedBusiness(mongoose.connection.db, id, req.log))) return res.status(404).json({ error: 'NOT_FOUND' })
    req.log.info({ event: 'admin.kitchens.deleted', businessId: id })
    res.json({ ok: true })
  } catch (err) {
    fail(req, res, err, 'delete')
  }
})

module.exports = router
