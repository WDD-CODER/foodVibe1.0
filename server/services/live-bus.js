'use strict'
/**
 * Plan 872 (server-auth): the live channel. One in-process list of open Server-Sent-Events streams per business and user.
 * A notice carries an entity type, ids and the kind of change — never a field value — so the normal reads (and their
 * permission checks) still decide what each person sees. One server process only (ADR: a second process needs a shared channel).
 */
const crypto = require('node:crypto')
const mongoose = require('mongoose')
const { logger } = require('../logger')

const TICKET_TTL_MS = 30 * 1000
const HEARTBEAT_MS = 25 * 1000
const MAX_AGE_MS = 60 * 60 * 1000
const MAX_PER_USER = 5
const MAX_PER_BUSINESS = 200
/** More ids than this in one notice become "reload the list" (an empty ids list). */
const MAX_IDS = 100
const REASONS = ['removed', 'signed-out-everywhere', 'password-changed']
const KINDS = ['create', 'update', 'delete', 'restore']

/** ticket -> { userId, businessId, iat, tabId, exp } */
const tickets = new Map()
/** Open streams, oldest first. */
const streams = []
let timer = null

function sweepTickets(now = Date.now()) {
  for (const [id, t] of tickets) if (t.exp <= now) tickets.delete(id)
}

/** A random one-use ticket for this user, business and token `iat`. */
function issueTicket({ userId, businessId, iat, tabId }) {
  sweepTickets()
  const id = crypto.randomBytes(24).toString('base64url')
  tickets.set(id, { userId: String(userId), businessId: String(businessId), iat, tabId: tabId || '', exp: Date.now() + TICKET_TTL_MS })
  return id
}

/** Returns the ticket's data and burns it, or null when it is unknown, used or expired. */
function burnTicket(id) {
  if (typeof id !== 'string' || !id) return null
  const t = tickets.get(id)
  if (!t) return null
  tickets.delete(id)
  return t.exp > Date.now() ? t : null
}

function write(stream, text) {
  try {
    stream.res.write(text)
    return true
  } catch {
    return false
  }
}

function closeStream(stream) {
  const i = streams.indexOf(stream)
  if (i >= 0) streams.splice(i, 1)
  if (stream.ended) return
  stream.ended = true
  try { stream.res.end() } catch { /* already closed */ }
}

function startTimer() {
  if (timer) return
  timer = setInterval(heartbeat, HEARTBEAT_MS)
  if (timer.unref) timer.unref()
}

/** A comment line to every stream (keeps proxies from closing an idle one); streams older than an hour close. */
function heartbeat(now = Date.now()) {
  for (const stream of [...streams]) {
    if (now - stream.openedAt >= MAX_AGE_MS) closeStream(stream)
    else if (!write(stream, ': ping\n\n')) closeStream(stream)
  }
  if (!streams.length && timer) {
    clearInterval(timer)
    timer = null
  }
}

/** Starts the SSE response for an already checked ticket. Applies the 5-per-user and 200-per-business limits. */
function openStream(res, t) {
  res.status(200)
  // Plan 910: `no-transform` keeps compression (and any proxy) off the stream. The app's compression filter tests
  // `req.path`, which inside this router is `/`, so a browser asking for gzip got a buffered stream: no notice ever arrived.
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.flushHeaders?.()
  const stream = { res, userId: t.userId, businessId: t.businessId, iat: t.iat, tabId: t.tabId, openedAt: Date.now(), ended: false }
  const own = streams.filter(s => s.userId === stream.userId)
  if (own.length >= MAX_PER_USER) closeStream(own[0])
  const biz = streams.filter(s => s.businessId === stream.businessId)
  if (biz.length >= MAX_PER_BUSINESS) closeStream(biz[0])
  streams.push(stream)
  write(stream, 'retry: 2000\n: open\n\n')
  res.on('close', () => closeStream(stream))
  startTimer()
  return stream
}

function send(stream, notice) {
  if (!write(stream, `data: ${JSON.stringify(notice)}\n\n`)) closeStream(stream)
}

/**
 * Sends `{ type: 'changed', entity, ids, kind, by }` to every open stream of the business. `by` is `self` for the stream of
 * the tab that made the change (`originTabId`), else `other`. Never throws.
 */
function publish(businessId, { entity, ids = [], kind = 'update' }, originTabId = '') {
  try {
    if (!businessId || typeof entity !== 'string' || !entity) return 0
    const clean = Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && id) : []
    const notice = { type: 'changed', entity, ids: clean.length > MAX_IDS ? [] : clean, kind: KINDS.includes(kind) ? kind : 'update' }
    let sent = 0
    for (const stream of [...streams]) {
      if (stream.businessId !== String(businessId)) continue
      send(stream, { ...notice, by: originTabId && stream.tabId === originTabId ? 'self' : 'other' })
      sent++
    }
    return sent
  } catch (err) {
    logger.error({ err, event: 'live.publish.failed' })
    return 0
  }
}

/**
 * Plan 1059: one notice to the one tab that asked: the member, the business and the tab id must all match, and without a
 * tab id nothing is sent. Never throws.
 */
function tellTab({ userId, businessId, tabId, notice }) {
  try {
    if (!userId || !businessId || !tabId) return 0
    let sent = 0
    for (const stream of [...streams]) {
      if (stream.userId !== String(userId) || stream.businessId !== String(businessId) || stream.tabId !== tabId) continue
      send(stream, notice)
      sent++
    }
    return sent
  } catch (err) {
    logger.error({ err, event: 'live.tell.failed' })
    return 0
  }
}

/** Sends `session-ended` to every stream of the user and closes them. */
function endUser(userId, reason) {
  const why = REASONS.includes(reason) ? reason : 'signed-out-everywhere'
  for (const stream of [...streams]) {
    if (stream.userId !== String(userId)) continue
    send(stream, { type: 'session-ended', reason: why })
    closeStream(stream)
  }
}

/** Counts only, for logs and tests. */
function openCount(filter = {}) {
  return streams.filter(s => (!filter.userId || s.userId === filter.userId) && (!filter.businessId || s.businessId === filter.businessId)).length
}

/** Test helper: close everything and forget the tickets. */
function resetLive() {
  for (const stream of [...streams]) closeStream(stream)
  tickets.clear()
  if (timer) clearInterval(timer)
  timer = null
}

/**
 * Router-level middleware: after a successful write, `describe(path, req, body)` names what changed — one
 * `{ entity, ids, kind }` or a list — and each is published to the writer's business. `path` is the path as the router saw it.
 */
function publishAfterWrite(describe) {
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next()
    const path = req.path
    let body
    const json = res.json.bind(res)
    res.json = payload => {
      body = payload
      return json(payload)
    }
    res.on('finish', () => {
      try {
        if (res.statusCode < 200 || res.statusCode >= 300 || !req.user?.businessId) return
        const found = describe(path, req, body)
        const list = Array.isArray(found) ? found : found ? [found] : []
        const tab = typeof req.headers['x-tab-id'] === 'string' ? req.headers['x-tab-id'].slice(0, 64) : ''
        for (const notice of list) publish(req.user.businessId, notice, tab)
      } catch (err) {
        logger.error({ err, event: 'live.publish.failed' })
      }
    })
    next()
  }
}

/** The public request form writes without a token: the business comes from the slug in the path. */
function publishPublicWrites(req, res, next) {
  if (req.method !== 'POST') return next()
  const slug = req.path.split('/')[1]
  res.on('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300 || !slug) return
    mongoose.connection.db.collection('frontDeskProfiles').findOne({ slug: slug.toLowerCase() }, { projection: { businessId: 1 } })
      .then(profile => {
        if (!profile?.businessId) return
        for (const entity of ['requests', 'bookings', 'clients']) publish(profile.businessId, { entity, ids: [], kind: 'update' })
        publish(profile.businessId, { entity: 'notifications', ids: [], kind: 'create' })
      })
      .catch(err => logger.error({ err, event: 'live.publish.failed' }))
  })
  next()
}

module.exports = {
  TICKET_TTL_MS, HEARTBEAT_MS, MAX_AGE_MS, MAX_PER_USER, MAX_PER_BUSINESS, MAX_IDS,
  issueTicket, burnTicket, openStream, publish, tellTab, endUser, heartbeat, openCount, resetLive,
  publishAfterWrite, publishPublicWrites,
}
