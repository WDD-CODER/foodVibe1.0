'use strict'
/** Plan 791 (server-auth): the one owner of team invitations — create, resend, cancel, list, preview, claim, mail. Only a token's SHA-256 is stored; the token is never logged. */

const crypto = require('crypto')
const TeamInvite = require('../models/team-invite.model')
const User = require('../models/user.model')
const mail = require('./mail')
const { newPublicToken } = require('../utils/public-token')
const { newId } = require('../utils/id')
const { logger } = require('../logger')

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000
const RESEND_WINDOW_MS = 60 * 1000
const MAX_OPEN_INVITES = 20

const sha256 = value => crypto.createHash('sha256').update(value).digest('hex')

/** A thrown rule: the route turns `code` and `status` into the answer. */
function ruleError(code, status) {
  return Object.assign(new Error(code), { code, status })
}

/** The app address for links (same variable as the password reset link). Null in production when unset. */
function baseUrl() {
  const own = (process.env.PUBLIC_BASE_URL || '').trim()
  if (own) return own.replace(/\/+$/, '')
  if (process.env.NODE_ENV === 'production') return null
  const first = (process.env.ALLOWED_ORIGIN || 'http://localhost:4200').split(',')[0].trim()
  return first.replace(/\/+$/, '')
}

/** The row shape the owner's screen gets. The hash never leaves the service. */
function toInviteRow(invite, emailSent) {
  const row = {
    _id: invite._id,
    email: invite.email,
    createdAt: invite.createdAt,
    expiresAt: invite.expiresAt,
    lastSentAt: invite.lastSentAt ?? null,
    status: invite.expiresAt < Date.now() ? 'expired' : 'pending',
  }
  if (emailSent !== undefined) row.emailSent = emailSent
  return row
}

const openFilter = businessId => ({ businessId, usedAt: null, canceledAt: null })

/** Creates an invite (or treats an open one for the same email as a resend). Returns { invite, token }. */
async function createInvite(business, invitedBy, email) {
  const clean = String(email).trim().toLowerCase()
  if (await User.findOne({ email: clean }).select('_id').lean()) throw ruleError('EMAIL_TAKEN', 409)
  const existing = await TeamInvite.findOne({ ...openFilter(business._id), email: clean }).lean()
  if (existing) return resendInvite(business._id, existing._id)
  if (await TeamInvite.countDocuments(openFilter(business._id)) >= MAX_OPEN_INVITES) throw ruleError('TOO_MANY_INVITES', 409)
  const token = newPublicToken()
  const now = Date.now()
  const doc = await TeamInvite.create({
    _id: newId(),
    businessId: business._id,
    email: clean,
    tokenHash: sha256(token),
    invitedBy: String(invitedBy),
    createdAt: now,
    expiresAt: now + INVITE_LIFETIME_MS,
    lastSentAt: now,
  })
  return { invite: doc.toObject(), token }
}

/** New token (the old link dies), expiry reset. Refused inside 60 s of the last send. */
async function resendInvite(businessId, inviteId) {
  const invite = await TeamInvite.findOne({ _id: String(inviteId), ...openFilter(businessId) }).lean()
  if (!invite) throw ruleError('NOT_FOUND', 404)
  const now = Date.now()
  if (invite.lastSentAt && now - invite.lastSentAt < RESEND_WINDOW_MS) throw ruleError('TOO_SOON', 429)
  const token = newPublicToken()
  const updated = await TeamInvite.findOneAndUpdate(
    { _id: invite._id, ...openFilter(businessId) },
    { $set: { tokenHash: sha256(token), expiresAt: now + INVITE_LIFETIME_MS, lastSentAt: now } },
    { new: true },
  ).lean()
  if (!updated) throw ruleError('NOT_FOUND', 404)
  return { invite: updated, token }
}

/** Marks an open invite cancelled. False when it is not an open invite of this business. */
async function cancelInvite(businessId, inviteId) {
  const res = await TeamInvite.updateOne({ _id: String(inviteId), ...openFilter(businessId) }, { $set: { canceledAt: Date.now() } })
  return res.modifiedCount === 1
}

/** Open invites (pending and expired), newest first. */
async function listOpenInvites(businessId) {
  const rows = await TeamInvite.find(openFilter(businessId)).sort({ createdAt: -1 }).lean()
  return rows.map(r => toInviteRow(r))
}

/** What the join page may show: { businessName, email, businessId }. Throws INVITE_INVALID (404) or INVITE_EXPIRED (410). */
async function previewInvite(token, getBusiness) {
  const invite = await TeamInvite.findOne({ tokenHash: sha256(String(token)), usedAt: null, canceledAt: null }).lean()
  if (!invite) throw ruleError('INVITE_INVALID', 404)
  if (invite.expiresAt < Date.now()) throw ruleError('INVITE_EXPIRED', 410)
  const business = await getBusiness(invite.businessId)
  if (!business) throw ruleError('INVITE_INVALID', 404)
  return { businessName: business.name, email: invite.email }
}

/** Atomically uses the token once. Returns the invite, or null (unknown, used, cancelled, replaced or expired). */
async function claimInvite(token) {
  const now = Date.now()
  return TeamInvite.findOneAndUpdate(
    { tokenHash: sha256(String(token)), usedAt: null, canceledAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { new: true },
  ).lean()
}

/** Puts the invite back in use when creating the user failed. */
async function releaseClaim(inviteId) {
  await TeamInvite.updateOne({ _id: inviteId }, { $set: { usedAt: null } })
}

/** The join URL for a token (as mailed), or null when the app address is unknown. Plan 871: only the owner's answer carries it; never logged. */
function inviteLink(token) {
  const base = baseUrl()
  return base ? `${base}/join/${token}` : null
}

/** Mails the join link. Never throws; returns true when the mail went (or was skipped in development). */
async function sendInviteEmail(invite, token, businessName) {
  try {
    const base = baseUrl()
    if (!base) {
      logger.error({ event: 'business.team.invite_mail_failed', inviteId: invite._id, error: 'NO_BASE_URL' })
      return false
    }
    const link = `${base}/join/${token}`
    const subject = `הוזמנת להצטרף אל ${businessName} ב-FoodVibe`
    const line = `הוזמנת להצטרף אל ${businessName} ב-FoodVibe. בקישור תבחר שם משתמש וסיסמה. הקישור תקף לשבעה ימים ופועל פעם אחת.`
    const html = `<div dir="rtl"><p>${line}</p><p><a href="${link}">${link}</a></p></div>`
    const text = `${line}\n\n${link}`
    const result = await mail.sendMail({ to: invite.email, subject, html, text })
    // Plan 871: a skipped send (no mail key outside production) is not "sent": the owner is told to copy the link.
    if (result && result.skipped) return false
    if (!result || result.ok !== true) {
      logger.warn({ event: 'business.team.invite_mail_failed', inviteId: invite._id, error: result && result.error })
      return false
    }
    return true
  } catch {
    logger.warn({ event: 'business.team.invite_mail_failed', inviteId: invite._id })
    return false
  }
}

module.exports = {
  createInvite, resendInvite, cancelInvite, listOpenInvites, previewInvite, claimInvite, releaseClaim, sendInviteEmail,
  inviteLink, toInviteRow, INVITE_LIFETIME_MS, RESEND_WINDOW_MS, MAX_OPEN_INVITES,
}
