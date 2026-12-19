'use strict'
/** Plan 789 (server-auth): ends a user's sessions. Refresh cookies are stateless, so a cut-off time on the user is the revocation.
 *  Plan 871: the same cut-off ends access tokens, read from a small in-process cache (no database read per request). */

const crypto = require('crypto')
const User = require('../models/user.model')
const { logger } = require('../logger')
const { endUser } = require('./live-bus')

/** Plan 952: signed-out session ids kept per user, and for how long (the life of a refresh token). */
const MAX_REVOKED = 20
const REVOKED_MS = 30 * 24 * 60 * 60 * 1000

/** A new 24-character hex session id. */
const newSessionId = () => crypto.randomBytes(12).toString('hex')

/** Plan 952: ends one signed-in session; the user's other sessions stay. */
async function endSession(userId, sid) {
  const now = Date.now()
  await User.updateOne({ _id: userId }, { $pull: { revokedSessions: { until: { $lte: now } } } })
  await User.updateOne(
    { _id: userId, 'revokedSessions.sid': { $ne: sid } },
    { $push: { revokedSessions: { $each: [{ sid, until: now + REVOKED_MS }], $slice: -MAX_REVOKED } } },
  )
}

/** The cache refreshes from the database at most this often (a cut-off written by another process is honoured within it). */
const REFRESH_MS = 20 * 1000
/** Access tokens live 15 minutes; a cut-off older than this can no longer affect any live token. */
const WINDOW_MS = 16 * 60 * 1000

/** userId -> cut-off (ms) */
const cutoffs = new Map()
let loadedAt = 0
let loading = null
let warned = false

/** The cut-off value to put into a larger update. */
function sessionsCutoff() {
  return Date.now()
}

/** Reads the recent cut-offs from the database into the cache. Keeps the last cache (and logs once) on an error. */
async function loadCutoffs() {
  const now = Date.now()
  try {
    const rows = await User.find({ sessionsValidFrom: { $gte: now - WINDOW_MS } }).select('_id sessionsValidFrom').lean()
    const next = new Map()
    for (const row of rows) next.set(String(row._id), row.sessionsValidFrom)
    // A cut-off set in this process a moment ago stays until it ages out.
    for (const [id, at] of cutoffs) if (!next.has(id) && at >= now - WINDOW_MS) next.set(id, at)
    cutoffs.clear()
    for (const [id, at] of next) cutoffs.set(id, at)
    loadedAt = now
    warned = false
  } catch (err) {
    loadedAt = now
    if (!warned) {
      warned = true
      logger.error({ err, event: 'auth.cutoff_refresh.failed' })
    }
  }
}

/** The first call waits for the load; later calls only start a background refresh when the cache is 20 s old. */
async function ensureCutoffs() {
  if (loading) {
    if (loadedAt === 0) await loading
    return
  }
  if (loadedAt !== 0 && Date.now() - loadedAt < REFRESH_MS) return
  const first = loadedAt === 0
  loading = loadCutoffs().finally(() => { loading = null })
  if (first) await loading
}

/** Every refresh cookie and access token signed before now stops working. */
async function revokeAllSessions(userId, reason = 'signed-out-everywhere') {
  const at = sessionsCutoff()
  await User.updateOne({ _id: userId }, { $set: { sessionsValidFrom: at } })
  cutoffs.set(String(userId), at)
  // Plan 872: the person's open live streams hear it at once and close (the 30-second cut-off stays as the fallback).
  endUser(userId, reason)
}

/** True when the refresh token's session signed out, or it was signed (payload.iat, seconds) before the user's cut-off. */
function isSessionEnded(user, payload) {
  if (!user) return false
  if (payload?.sid && user.revokedSessions?.some((s) => s.sid === payload.sid)) return true
  if (user.sessionsValidFrom == null) return false
  return Number(payload && payload.iat) < Math.floor(user.sessionsValidFrom / 1000)
}

/** True when an access token signed at `iatSeconds` is older than the user's cut-off. No cut-off, never ended. */
function isAccessEnded(userId, iatSeconds) {
  const at = cutoffs.get(String(userId))
  if (at == null) return false
  return Number(iatSeconds) < Math.floor(at / 1000)
}

/** Test helper: forget the cache so the next call loads again. */
function resetCutoffCache() {
  cutoffs.clear()
  loadedAt = 0
  loading = null
  warned = false
}

module.exports = { newSessionId, endSession, sessionsCutoff, revokeAllSessions, isSessionEnded, isAccessEnded, ensureCutoffs, resetCutoffCache, REFRESH_MS }
