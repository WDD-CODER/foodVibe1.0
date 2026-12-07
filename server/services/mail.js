'use strict'
/** Plan 789: the one place that sends email, over a provider's HTTPS API. Never throws; never logs a key, address or body in production. */

const { logger } = require('../logger')

/** `Name <address>` or a bare address -> { name, email }. */
function parseFrom(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(String(from || ''))
  if (m) {
    const name = m[1].replace(/^"|"$/g, '')
    return name ? { name, email: m[2].trim() } : { email: m[2].trim() }
  }
  return { email: String(from || '').trim() }
}

const ADAPTERS = {
  brevo: {
    build({ from, to, subject, html, text, key, replyTo }) {
      return {
        url: 'https://api.brevo.com/v3/smtp/email',
        headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
        body: {
          sender: parseFrom(from), to: [{ email: to }], subject, htmlContent: html, textContent: text,
          ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        },
      }
    },
  },
  resend: {
    build({ from, to, subject, html, text, key, replyTo }) {
      return {
        url: 'https://api.resend.com/emails',
        headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: { from, to: [to], subject, html, text, ...(replyTo ? { reply_to: replyTo } : {}) },
      }
    },
  },
}

/** Sends one email (plan 855: optional `replyTo` address). Returns { ok: true } | { ok: true, skipped: true } | { ok: false, error }. */
async function sendMail({ to, subject, html, text, replyTo }) {
  try {
    const providerName = (process.env.MAIL_PROVIDER || 'brevo').toLowerCase()
    const adapter = ADAPTERS[providerName]
    if (!adapter) {
      logger.warn({ event: 'mail.send.failed', error: 'MAIL_PROVIDER_UNKNOWN' })
      return { ok: false, error: 'MAIL_PROVIDER_UNKNOWN' }
    }
    const key = process.env.MAIL_API_KEY
    if (!key) {
      if (process.env.NODE_ENV === 'production') {
        logger.warn({ event: 'mail.send.failed', error: 'MAIL_NOT_CONFIGURED' })
        return { ok: false, error: 'MAIL_NOT_CONFIGURED' }
      }
      logger.info({ event: 'mail.skipped', subject })
      return { ok: true, skipped: true }
    }
    const { url, headers, body } = adapter.build({ from: process.env.MAIL_FROM, to, subject, html, text, key, replyTo })
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) })
    if (!res.ok) {
      logger.warn({ event: 'mail.send.failed', status: res.status })
      return { ok: false, error: `MAIL_HTTP_${res.status}` }
    }
    return { ok: true }
  } catch (err) {
    const error = err && err.name === 'TimeoutError' ? 'MAIL_TIMEOUT' : 'MAIL_NETWORK'
    logger.warn({ event: 'mail.send.failed', error })
    return { ok: false, error }
  }
}

module.exports = { sendMail, parseFrom }
