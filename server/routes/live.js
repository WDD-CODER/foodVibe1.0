'use strict'
/** Plan 872 (server-auth): the live channel — a one-use ticket (behind the token) and the event stream (behind the ticket). */
const { Router } = require('express')
const { verifyToken } = require('../middleware/auth')
const { createRateLimiter, userOrIpKey } = require('../middleware/rate-limit')
const bus = require('../services/live-bus')

const router = Router()

const ticketLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: Number(process.env.LIVE_TICKET_LIMIT_MAX ?? 30),
  keyGenerator: userOrIpKey,
  message: 'RATE_LIMITED',
})
const streamLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 60, message: 'RATE_LIMITED' })

// POST /api/v1/live/ticket — the access token never goes into a URL: it buys a 30-second one-use ticket.
router.post('/ticket', verifyToken, ticketLimiter, (req, res) => {
  const tabId = typeof req.headers['x-tab-id'] === 'string' ? req.headers['x-tab-id'].slice(0, 64) : ''
  const ticket = bus.issueTicket({ userId: req.user.userId, businessId: req.user.businessId, iat: req.user.iat, tabId })
  res.json({ ticket, expiresInMs: bus.TICKET_TTL_MS })
})

// GET /api/v1/live?ticket= — the business and user come from the ticket, never from the query.
router.get('/', streamLimiter, (req, res) => {
  const t = bus.burnTicket(req.query.ticket)
  if (!t) return res.status(401).json({ error: 'INVALID_TICKET' })
  bus.openStream(res, t)
  req.log.info({ event: 'live.stream.opened', open: bus.openCount({ businessId: t.businessId }) })
})

module.exports = router
