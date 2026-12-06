'use strict'
/**
 * Plan 859 (R-02): the restaurant's daily prep sheet. One saved sheet per business and day, made from the par levels the
 * app sends; any member types the shelf amount and ticks lines (who and when). The make formula, the merge on update and
 * the carry-over of unticked lines run here, in one request. Delete is the owner, a consultant or the creator.
 * Logs carry the sheet id, the date and line counts only — never a name.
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
const {
  DAILY_PREP_DAYS_AHEAD_MAX,
  DAILY_PREP_CARRY_DAYS,
  dailyPrepMake,
  dailyPrepSaveInputSchema,
  dailyPrepOnHandInputSchema,
  dailyPrepTickInputSchema,
  isPrepDay,
  israelDayOf,
  prepDaysBetween,
  shiftPrepDay,
} = require('../generated/schemas/entities')

const TYPE = 'dailyPrepSheets'
const ID_MAX = 80
const router = Router()

router.use(verifyToken, requireModule('dish_analysis'))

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
const sameQty = (a, b) => Math.round(a * 1000) === Math.round(b * 1000)
const keyOf = line => `${line.recipeId}|${line.unit}|${line.station}`.slice(0, 160)

/** A fresh line from a sent one: no shelf amount yet, nothing done. */
function freshLine(line) {
  const out = { key: keyOf(line), recipeId: line.recipeId, name: line.name, station: line.station, unit: line.unit, par: line.par }
  if (line.batch !== undefined) out.batch = line.batch
  out.make = dailyPrepMake(line.par, undefined, line.batch)
  return out
}

/** Unticked lines with something to make, from the newest sheet of the 7 days before `date`; none when there is no sheet. */
async function carryCandidates(req, date) {
  const from = shiftPrepDay(date, -DAILY_PREP_CARRY_DAYS)
  const prev = await col()
    .find({ ...scopeFilter(req), sheetDate: { $gte: from, $lt: date } })
    .sort({ sheetDate: -1 })
    .limit(1)
    .toArray()
  if (!prev[0]) return []
  return (prev[0].lines ?? [])
    .filter(l => !l.done && l.make > 0)
    .map(l => ({ ...l, carriedFrom: l.carriedFrom ?? prev[0].sheetDate }))
}

/** Creates the line list of a new day: the sent lines, then the carry-over (marked; added when not sent). */
function withCarryOver(lines, carry) {
  const byKey = new Map(lines.map(l => [l.key, l]))
  for (const old of carry) {
    const hit = byKey.get(old.key)
    if (hit) {
      hit.carriedFrom = old.carriedFrom
      continue
    }
    const added = { key: old.key, recipeId: old.recipeId, name: old.name, station: old.station, unit: old.unit, par: old.par }
    if (old.batch !== undefined) added.batch = old.batch
    added.make = old.make
    added.carriedFrom = old.carriedFrom
    lines.push(added)
    byKey.set(added.key, added)
  }
  return lines
}

/**
 * Merges the sent lines into the stored ones by `key`: a kept line keeps its shelf amount and carry marker; an equal make
 * keeps the tick, a different make loses it and remembers the old one; a new key comes in; a key not sent is dropped
 * unless it was carried over.
 */
function mergeLines(stored, sent) {
  const old = new Map(stored.map(l => [l.key, l]))
  let changed = 0
  let added = 0
  const lines = sent.map(input => {
    const next = freshLine(input)
    const before = old.get(next.key)
    if (!before) {
      added += 1
      return next
    }
    if (before.onHand !== undefined) next.onHand = before.onHand
    if (before.carriedFrom !== undefined) next.carriedFrom = before.carriedFrom
    next.make = dailyPrepMake(next.par, next.onHand, next.batch)
    if (sameQty(before.make, next.make)) {
      if (before.changedFrom !== undefined) next.changedFrom = before.changedFrom
      if (before.done) next.done = before.done
    } else {
      changed += 1
      next.changedFrom = before.make
    }
    return next
  })
  const sentKeys = new Set(lines.map(l => l.key))
  let removed = 0
  for (const before of stored) {
    if (sentKeys.has(before.key)) continue
    if (before.carriedFrom !== undefined) lines.push(before)
    else removed += 1
  }
  return { lines, changed, added, removed }
}

/** The day must be real and from today up to 7 days ahead (Israel calendar). */
function writableDay(date) {
  if (!isPrepDay(date)) return false
  const diff = prepDaysBetween(israelDayOf(Date.now()), date)
  return diff >= 0 && diff <= DAILY_PREP_DAYS_AHEAD_MAX
}

// GET /api/v1/daily-prep?date=YYYY-MM-DD -> the day's sheet, or 404 SHEET_NOT_FOUND
router.get('/', async (req, res) => {
  const date = req.query.date ?? israelDayOf(Date.now())
  if (!isPrepDay(date)) {
    req.log.info({ event: 'dailyPrep.get.failed', reason: 'bad_date' })
    return res.status(400).json({ error: 'BAD_DATE' })
  }
  try {
    const sheet = await col().findOne({ ...scopeFilter(req), sheetDate: date })
    if (!sheet) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
    res.json(sheet)
  } catch (err) {
    fail(req, res, 'dailyPrep.get.failed', err)
  }
})

/** Writes the merged lines over the stored sheet after the stored-doc check; answers 200 with the merge counts. */
async function update(req, res, stored, body) {
  const actor = actorOf(req)
  const { lines, changed, added, removed } = mergeLines(stored.lines ?? [], body.lines)
  const now = Date.now()
  const next = { ...stored, savedAt: now, savedBy: actor.userId, savedByName: actor.name.slice(0, 120), lines, updatedAt: now }
  const check = checkStoredDoc(TYPE, next)
  if (!check.ok) {
    req.log.warn({ event: 'dailyPrep.saved.failed', reason: 'stored_doc', issues: check.issues.length })
    return res.status(400).json({ error: 'Validation failed', issues: check.issues })
  }
  const { _id, ...rest } = next
  await col().replaceOne({ _id, ...scopeFilter(req) }, rest)
  req.log.info({ event: 'dailyPrep.updated', sheetId: _id, date: next.sheetDate, lines: lines.length, changed, added, removed })
  return res.json({ ...next, changed, removed, added })
}

// PUT /api/v1/daily-prep/:date -> 201 the new sheet / 200 the merged sheet, with { changed, removed, added }
router.put('/:date', dataWriteLimiter, async (req, res) => {
  const date = req.params.date
  if (!writableDay(date)) {
    req.log.info({ event: 'dailyPrep.saved.failed', reason: 'bad_date' })
    return res.status(400).json({ error: 'BAD_DATE' })
  }
  const parsed = dailyPrepSaveInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'dailyPrep.saved.failed', parsed)
  const body = parsed.data
  try {
    const stored = await col().findOne({ ...scopeFilter(req), sheetDate: date })
    if (stored) return await update(req, res, stored, body)
    if (!assertCan(req, res, 'create', { type: TYPE })) return
    const actor = actorOf(req)
    const now = Date.now()
    const sent = []
    const seen = new Set()
    for (const input of body.lines) {
      const line = freshLine(input)
      if (seen.has(line.key)) continue
      seen.add(line.key)
      sent.push(line)
    }
    const lines = withCarryOver(sent, await carryCandidates(req, date))
    const doc = {
      _id: newId(),
      schemaVersion: 2,
      businessId: req.user.businessId,
      createdBy: actor.userId,
      createdAt: now,
      updatedAt: now,
      sheetDate: date,
      savedAt: now,
      savedBy: actor.userId,
      savedByName: actor.name.slice(0, 120),
      lines,
    }
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) {
      req.log.warn({ event: 'dailyPrep.saved.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    try {
      await col().insertOne(doc)
    } catch (err) {
      // A race on create: the other request made the sheet; this one becomes an update of it.
      if (err?.code !== 11000) throw err
      const raced = await col().findOne({ ...scopeFilter(req), sheetDate: date })
      if (!raced) throw err
      return await update(req, res, raced, body)
    }
    req.log.info({ event: 'dailyPrep.created', sheetId: doc._id, date, lines: lines.length })
    res.status(201).json({ ...doc, changed: 0, removed: 0, added: lines.length })
  } catch (err) {
    fail(req, res, 'dailyPrep.saved.failed', err)
  }
})

// PUT /api/v1/daily-prep/:id/lines/on-hand { key, onHand } -> { key, onHand, make, done } ; one atomic update of one line
router.put('/:id/lines/on-hand', dataWriteLimiter, async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) return res.status(404).json({ error: 'LINE_NOT_FOUND' })
  const parsed = dailyPrepOnHandInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'dailyPrep.onHand.failed', parsed)
  const { key, onHand } = parsed.data
  try {
    const sheet = await col().findOne({ _id: id, ...scopeFilter(req), 'lines.key': key })
    const line = sheet?.lines.find(l => l.key === key)
    if (!sheet || !line) {
      req.log.info({ event: 'dailyPrep.onHand.failed', reason: 'not_found', sheetId: id })
      return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    }
    const make = dailyPrepMake(line.par, onHand ?? undefined, line.batch)
    const makeChanged = !sameQty(make, line.make)
    const now = Date.now()
    const set = { 'lines.$.make': make, updatedAt: now }
    const unset = {}
    if (onHand === null) unset['lines.$.onHand'] = ''
    else set['lines.$.onHand'] = onHand
    if (makeChanged && line.done) unset['lines.$.done'] = ''
    const change = Object.keys(unset).length > 0 ? { $set: set, $unset: unset } : { $set: set }
    const result = await col().updateOne({ _id: id, ...scopeFilter(req), 'lines.key': key }, change)
    if (result.matchedCount === 0) return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    req.log.info({ event: 'dailyPrep.onHand', sheetId: id, cleared: onHand === null, makeChanged })
    const done = makeChanged ? null : (line.done ?? null)
    res.json({ key, onHand, make, done })
  } catch (err) {
    fail(req, res, 'dailyPrep.onHand.failed', err)
  }
})

// PUT /api/v1/daily-prep/:id/lines/done { key, done } -> { key, done } ; one atomic update of one line
router.put('/:id/lines/done', dataWriteLimiter, async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) return res.status(404).json({ error: 'LINE_NOT_FOUND' })
  const parsed = dailyPrepTickInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'dailyPrep.tick.failed', parsed)
  const { key, done } = parsed.data
  try {
    const actor = actorOf(req)
    const now = Date.now()
    const stamp = done ? { by: actor.userId, byName: actor.name.slice(0, 120), at: now } : null
    const change = stamp
      ? { $set: { 'lines.$.done': stamp, updatedAt: now } }
      : { $unset: { 'lines.$.done': '' }, $set: { updatedAt: now } }
    const result = await col().updateOne({ _id: id, ...scopeFilter(req), 'lines.key': key }, change)
    if (result.matchedCount === 0) {
      req.log.info({ event: 'dailyPrep.tick.failed', reason: 'not_found', sheetId: id })
      return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    }
    req.log.info({ event: 'dailyPrep.ticked', sheetId: id, done })
    res.json({ key, done: stamp })
  } catch (err) {
    fail(req, res, 'dailyPrep.tick.failed', err)
  }
})

// DELETE /api/v1/daily-prep/:id -> 204 ; owner, consultant, or the staff member who created it
router.delete('/:id', dataWriteLimiter, async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
  try {
    const doc = await col().findOne({ _id: id, ...scopeFilter(req) })
    if (!doc) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
    if (!assertCan(req, res, 'delete', { type: TYPE, doc })) return
    await col().deleteOne({ _id: id, ...scopeFilter(req) })
    req.log.info({ event: 'dailyPrep.deleted', sheetId: id, date: doc.sheetDate, lines: (doc.lines ?? []).length })
    res.status(204).end()
  } catch (err) {
    fail(req, res, 'dailyPrep.delete.failed', err)
  }
})

module.exports = router
module.exports.mergeLines = mergeLines
