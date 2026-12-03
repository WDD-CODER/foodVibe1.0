'use strict'
/** Plan 789 (server-auth): the password reset token — issue, mail, consume. Only the SHA-256 of a token is stored. */

const crypto = require('crypto')
const User = require('../models/user.model')
const mail = require('./mail')
const { sessionsCutoff } = require('./sessions')
const { logger } = require('../logger')

const TOKEN_LIFETIME_MS = 60 * 60 * 1000
/** A second request for the same account inside this window sends nothing new. */
const RESEND_WINDOW_MS = 2 * 60 * 1000

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex')

/** Stores a fresh token (replacing any older one) and returns the plain token. */
async function issueResetToken(user) {
  const token = crypto.randomBytes(32).toString('base64url')
  await User.updateOne(
    { _id: user._id },
    { $set: { resetTokenHash: sha256(token), resetTokenExpiresAt: Date.now() + TOKEN_LIFETIME_MS } },
  )
  return token
}

/** Sets the new password from a valid token. Returns the user id, or null when the token is not usable. */
async function consumeResetToken(token, clientHash) {
  if (typeof token !== 'string' || !token) return null
  const user = await User.findOne({ resetTokenHash: sha256(token) }).lean()
  if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < Date.now() || user.removedAt || !user.businessId) return null
  // The token hash is part of the filter, so two concurrent uses cannot both win.
  const res = await User.updateOne(
    { _id: user._id, resetTokenHash: user.resetTokenHash },
    {
      $set: {
        passwordHash: clientHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        resetRequestedAt: null,
        failedAttempts: 0,
        lockedUntil: null,
        sessionsValidFrom: sessionsCutoff(),
      },
    },
  )
  return res.modifiedCount === 1 ? user._id : null
}

function baseUrl() {
  const own = (process.env.PUBLIC_BASE_URL || '').trim()
  if (own) return own.replace(/\/+$/, '')
  if (process.env.NODE_ENV === 'production') return null
  const first = (process.env.ALLOWED_ORIGIN || 'http://localhost:4200').split(',')[0].trim()
  return first.replace(/\/+$/, '')
}

/** Mails the reset link. Returns the mail service's answer; no base address in production sends nothing. */
async function sendResetMail(user, token) {
  const base = baseUrl()
  if (!base) {
    logger.error({ event: 'auth.reset.no_base_url', userId: String(user._id) })
    return { ok: false, error: 'NO_BASE_URL' }
  }
  const link = `${base}/reset-password#token=${token}`
  const subject = 'איפוס סיסמה ל-FoodVibe'
  const line = 'קיבלנו בקשה לאיפוס הסיסמה. הקישור תקף לשעה ופועל פעם אחת. אם לא ביקשת — אפשר להתעלם מהמייל, הסיסמה לא תשתנה.'
  const html = `<div dir="rtl"><p>${line}</p><p><a href="${link}">${link}</a></p></div>`
  const text = `${line}\n\n${link}`
  return mail.sendMail({ to: user.email, subject, html, text })
}

/** True when this account asked for a link less than two minutes ago. */
function isTooSoon(user) {
  return Boolean(user.resetRequestedAt) && Date.now() - user.resetRequestedAt < RESEND_WINDOW_MS
}

module.exports = { issueResetToken, consumeResetToken, sendResetMail, isTooSoon, TOKEN_LIFETIME_MS, RESEND_WINDOW_MS }
