'use strict'
/**
 * Plan 848 (C-07): live prep sheets. One saved sheet per event (a snapshot of the event's prep lines by station) that
 * any member of the business ticks off with who and when. Any member may read, save, update and tick; delete is the
 * owner, a consultant or the staff member who created the sheet. The merge on update runs here, in one request.
 * Logs carry the sheet id, the event id and line counts only — never a name or a note.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { checkStoredDoc } = require('../middleware/validate')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { scopeFilter } = require('../utils/business-scope')
const { assertCan } = require('../utils/permissions')
const { actorOf } = require('../utils/actor')
const { newId } = require('../utils/id')
const { LIVE } = require('../jobs/purge-deleted')
const { publishAfterWrite } = require('../services/live-bus')
const {
  PREP_SHEET_LIST_MAX,
  PREP_SHEET_RANGE_DAYS_MAX,
  isPrepDay,
  israelDayOf,
  prepDaysBetween,
  prepSheetSaveInputSchema,
  prepSheetTickInputSchema,
} = require('../generated/schemas/entities')

const TYPE = 'prepSheets'
const ID_MAX = 80
const TICK_SLACK_MS = 60 * 1000
const TICK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const router = Router()

router.use(verifyToken, requireModule('events'))

// Plan 1050: a notice after each save, tick and delete (a save names the sheet, not the event in its path).
router.use(publishAfterWrite((path, req, body) => ({
  entity: TYPE,
  ids: [path.startsWith('/event/') ? body?._id : path.split('/').filter(Boolean)[0]],
  kind: req.method === 'DELETE' ? 'delete' : 'update',
})))

const col = () => mongoose.connection.db.collection(TYPE)

function invalid(req, res, event, parsed) {
  req.log.info({ event, reason: 'validation' })
  return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
}

function fail(req, res, event, err) {
  req.log.error({ err, event })
  return res.status(500).json({ error: 'Server error' })
}

const idOf = value => (typeof value === 'string' && value.length > 0 && value.length <= ID_MAX ? value : null)

/** Equal to 3 decimals: the same amount on the sheet. */
const sameQty = (a, b) => Math.round(a * 1000) === Math.round(b * 1000)

/**
 * Merges the sent lines into the stored ones by `key`: an equal quantity keeps its tick (and an earlier change marker);
 * a changed quantity loses its tick and remembers the old one; a new key comes in not done; a key not sent is dropped.
 */
function mergeLines(stored, sent) {
  const old = new Map(stored.map(line => [line.key, line]))
  let changed = 0
  let added = 0
  const lines = sent.map(line => {
    const before = old.get(line.key)
    if (!before) {
      added += 1
      return { ...line }
    }
    if (sameQty(before.qty, line.qty)) {
      const kept = { ...line }
      if (before.changedFrom !== undefined) kept.changedFrom = before.changedFrom
      if (before.done) kept.done = before.done
      return kept
    }
    changed += 1
    return { ...line, changedFrom: before.qty }
  })
  const sentKeys = new Set(sent.map(line => line.key))
  const removed = stored.filter(line => !sentKeys.has(line.key)).length
  return { lines, changed, added, removed }
}

// GET /api/v1/prep-sheets?from=YYYY-MM-DD&to=YYYY-MM-DD -> { sheets, from, to } by eventDate then eventName
router.get('/', async (req, res) => {
  const today = israelDayOf(Date.now())
  const from = req.query.from ?? req.query.to ?? today
  const to = req.query.to ?? req.query.from ?? today
  if (!isPrepDay(from) || !isPrepDay(to) || prepDaysBetween(from, to) < 0 || prepDaysBetween(from, to) + 1 > PREP_SHEET_RANGE_DAYS_MAX) {
    req.log.info({ event: 'prepSheets.list.failed', reason: 'bad_range' })
    return res.status(400).json({ error: 'BAD_RANGE' })
  }
  try {
    const sheets = await col()
      .find({ ...scopeFilter(req), eventDate: { $gte: from, $lte: to } })
      .sort({ eventDate: 1, eventName: 1 })
      .limit(PREP_SHEET_LIST_MAX)
      .toArray()
    res.json({ sheets, from, to })
  } catch (err) {
    fail(req, res, 'prepSheets.list.failed', err)
  }
})

// GET /api/v1/prep-sheets/event/:eventId -> the event's sheet, or 404 SHEET_NOT_FOUND
router.get('/event/:eventId', async (req, res) => {
  const eventId = idOf(req.params.eventId)
  if (!eventId) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
  try {
    const sheet = await col().findOne({ ...scopeFilter(req), eventId })
    if (!sheet) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
    res.json(sheet)
  } catch (err) {
    fail(req, res, 'prepSheets.get.failed', err)
  }
})

/** Writes `next` over the stored sheet after the stored-doc check; answers 200 with the merge counts. */
async function update(req, res, stored, body) {
  const actor = actorOf(req)
  const { lines, changed, added, removed } = mergeLines(stored.lines ?? [], body.lines)
  const now = Date.now()
  const next = {
    ...stored,
    eventName: body.eventName,
    eventDate: body.eventDate,
    eventUpdatedAt: body.eventUpdatedAt,
    savedAt: now,
    savedBy: actor.userId,
    savedByName: actor.name.slice(0, 120),
    lines,
    updatedAt: now,
  }
  if (body.guests !== undefined) next.guests = body.guests
  else delete next.guests
  const check = checkStoredDoc(TYPE, next)
  if (!check.ok) {
    req.log.warn({ event: 'prepSheets.saved.failed', reason: 'stored_doc', issues: check.issues.length })
    return res.status(400).json({ error: 'Validation failed', issues: check.issues })
  }
  const { _id, ...rest } = next
  await col().replaceOne({ _id, ...scopeFilter(req) }, rest)
  req.log.info({ event: 'prepSheets.updated', sheetId: _id, eventId: next.eventId, lines: lines.length, changed, added, removed })
  return res.json({ ...next, changed, removed, added })
}

// PUT /api/v1/prep-sheets/event/:eventId -> 201 the new sheet / 200 the merged sheet, with { changed, removed, added }
router.put('/event/:eventId', dataWriteLimiter, async (req, res) => {
  const eventId = idOf(req.params.eventId)
  if (!eventId) return res.status(400).json({ error: 'INVALID_EVENT_ID' })
  const parsed = prepSheetSaveInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'prepSheets.saved.failed', parsed)
  const body = parsed.data
  try {
    const stored = await col().findOne({ ...scopeFilter(req), eventId })
    if (stored) return await update(req, res, stored, body)
    // Plan 953: a new sheet only for an event of the caller's own business.
    const event = await mongoose.connection.db.collection('menuEvents')
      .findOne({ _id: eventId, ...scopeFilter(req), ...LIVE }, { projection: { _id: 1 } })
    if (!event) return res.status(404).json({ error: 'Event not found' })
    if (!assertCan(req, res, 'create', { type: TYPE })) return
    const actor = actorOf(req)
    const now = Date.now()
    const doc = {
      _id: newId(),
      schemaVersion: 2,
      businessId: req.user.businessId,
      createdBy: actor.userId,
      createdAt: now,
      updatedAt: now,
      eventId,
      eventName: body.eventName,
      eventDate: body.eventDate,
      eventUpdatedAt: body.eventUpdatedAt,
      savedAt: now,
      savedBy: actor.userId,
      savedByName: actor.name.slice(0, 120),
      lines: body.lines.map(line => ({ ...line })),
    }
    if (body.guests !== undefined) doc.guests = body.guests
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) {
      req.log.warn({ event: 'prepSheets.saved.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    try {
      await col().insertOne(doc)
    } catch (err) {
      // A race on create: the other request made the sheet; this one becomes an update of it.
      if (err?.code !== 11000) throw err
      const raced = await col().findOne({ ...scopeFilter(req), eventId })
      if (!raced) throw err
      return await update(req, res, raced, body)
    }
    req.log.info({ event: 'prepSheets.created', sheetId: doc._id, eventId, lines: doc.lines.length })
    res.status(201).json({ ...doc, changed: 0, removed: 0, added: doc.lines.length })
  } catch (err) {
    fail(req, res, 'prepSheets.saved.failed', err)
  }
})

// PUT /api/v1/prep-sheets/:id/lines/done { key, done } -> { key, done } ; one atomic update of one line
router.put('/:id/lines/done', dataWriteLimiter, async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) return res.status(404).json({ error: 'LINE_NOT_FOUND' })
  // Plan 869: an optional `at` (the real time of a tick made offline) is split off and checked here; the rest of the
  // body still goes through the shared strict schema.
  const plain = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
  const { at: rawAt, ...rest } = plain ? req.body : {}
  if (rawAt !== undefined && !Number.isSafeInteger(rawAt)) {
    req.log.info({ event: 'prepSheets.tick.failed', reason: 'validation' })
    return res.status(400).json({ error: 'Validation failed', issues: [{ path: 'at', code: 'invalid_type', message: 'at must be an integer' }] })
  }
  const parsed = prepSheetTickInputSchema.safeParse(plain ? rest : req.body)
  if (!parsed.success) return invalid(req, res, 'prepSheets.tick.failed', parsed)
  const { key, done } = parsed.data
  try {
    const actor = actorOf(req)
    const now = Date.now()
    const at = rawAt !== undefined && rawAt <= now + TICK_SLACK_MS && rawAt >= now - TICK_MAX_AGE_MS ? rawAt : now
    const stamp = done ? { by: actor.userId, byName: actor.name.slice(0, 120), at } : null
    const change = stamp
      ? { $set: { 'lines.$.done': stamp, updatedAt: now } }
      : { $unset: { 'lines.$.done': '' }, $set: { updatedAt: now } }
    const result = await col().updateOne({ _id: id, ...scopeFilter(req), 'lines.key': key }, change)
    if (result.matchedCount === 0) {
      req.log.info({ event: 'prepSheets.tick.failed', reason: 'not_found', sheetId: id })
      return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    }
    req.log.info({ event: 'prepSheets.ticked', sheetId: id, done })
    res.json({ key, done: stamp })
  } catch (err) {
    fail(req, res, 'prepSheets.tick.failed', err)
  }
})

// DELETE /api/v1/prep-sheets/:id -> 204 ; owner, consultant, or the staff member who created it
router.delete('/:id', dataWriteLimiter, async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
  try {
    const doc = await col().findOne({ _id: id, ...scopeFilter(req) })
    if (!doc) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
    if (!assertCan(req, res, 'delete', { type: TYPE, doc })) return
    await col().deleteOne({ _id: id, ...scopeFilter(req) })
    req.log.info({ event: 'prepSheets.deleted', sheetId: id, eventId: doc.eventId, lines: (doc.lines ?? []).length })
    res.status(204).end()
  } catch (err) {
    fail(req, res, 'prepSheets.delete.failed', err)
  }
})

module.exports = router
module.exports.mergeLines = mergeLines
