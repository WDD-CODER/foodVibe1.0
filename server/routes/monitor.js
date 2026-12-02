/**
 * GET /api/v1/monitor/errors?minutes= — plan 794: one number for the uptime workflow.
 * Machine caller only (header X-Monitor-Token = env MONITOR_TOKEN); no user session.
 * 404 when the token is unset or under 32 characters (fails closed), 401 for a missing or wrong
 * token, 200 { windowMinutes, errors } otherwise. Reads only a count of `app_logs` level 'error'
 * rows; never returns a message, context, user id, url or event name.
 */

'use strict';

const { Router } = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { createRateLimiter } = require('../middleware/rate-limit');
const sink = require('../services/log-sink');

const router = Router();

const MIN_TOKEN_LENGTH = 32;

const monitorLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'Too many requests, please slow down',
});

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();

function tokenMatches(given, expected) {
  if (typeof given !== 'string' || !given) return false;
  return crypto.timingSafeEqual(digest(given), digest(expected));
}

function clampMinutes(raw) {
  const n = typeof raw === 'string' && /^-?\d+$/.test(raw) ? Number(raw) : 60;
  return Math.min(1440, Math.max(5, n));
}

router.get('/errors', monitorLimiter, async (req, res) => {
  const expected = process.env.MONITOR_TOKEN;
  if (!expected || expected.length < MIN_TOKEN_LENGTH) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (!tokenMatches(req.get('X-Monitor-Token'), expected)) {
    // warn, never error: guessing must not raise the spike count. No token, no IP.
    sink.write({ source: 'server', level: 'warn', event: 'monitor.auth_failed', message: 'monitor token rejected' });
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const windowMinutes = clampMinutes(req.query.minutes);
  try {
    const since = new Date(Date.now() - windowMinutes * 60 * 1000);
    const errors = await mongoose.connection.db
      .collection(sink.COLLECTION)
      .countDocuments({ level: 'error', createdAt: { $gte: since } });
    return res.json({ windowMinutes, errors });
  } catch (_err) {
    return res.status(500).json({ error: 'Count failed' });
  }
});

module.exports = router;
