/**
 * GET /api/v1/monitor/errors?minutes= — plan 794: one number for the uptime workflow.
 * Machine caller only (header X-Monitor-Token = env MONITOR_TOKEN, at least 32 characters).
 * 404 when the secret is unset or short (fails closed), 401 for a missing or wrong token,
 * 200 { windowMinutes, errors } otherwise. Returns no message, context, user id, url or event.
 * A wrong token logs one `warn` (never `error`, no token, no IP) so guessing cannot raise the count.
 */

'use strict';

const crypto = require('crypto');
const { Router } = require('express');
const mongoose = require('mongoose');
const { createRateLimiter } = require('../middleware/rate-limit');
const sink = require('../services/log-sink');

const router = Router();

const MIN_TOKEN_LENGTH = 32;
const DEFAULT_MINUTES = 60;

const monitorLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many requests, please slow down',
});

const digest = value => crypto.createHash('sha256').update(String(value)).digest();

function tokenMatches(given, expected) {
  if (typeof given !== 'string' || !given) return false;
  return crypto.timingSafeEqual(digest(given), digest(expected));
}

function parseMinutes(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  const n = /^\d+$/.test(text) ? Number(text) : DEFAULT_MINUTES;
  return Math.min(1440, Math.max(5, n));
}

router.get('/errors', monitorLimiter, async (req, res, next) => {
  try {
    const expected = process.env.MONITOR_TOKEN;
    if (!expected || expected.length < MIN_TOKEN_LENGTH) return res.status(404).end();
    if (!tokenMatches(req.get('X-Monitor-Token'), expected)) {
      sink.write({ source: 'server', level: 'warn', event: 'monitor.auth_failed', message: 'monitor token rejected' });
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const windowMinutes = parseMinutes(req.query.minutes);
    const since = new Date(Date.now() - windowMinutes * 60 * 1000);
    const errors = await mongoose.connection.db
      .collection(sink.COLLECTION)
      .countDocuments({ level: 'error', createdAt: { $gte: since } });
    return res.json({ windowMinutes, errors });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
