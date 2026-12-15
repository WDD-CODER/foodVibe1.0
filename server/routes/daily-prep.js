'use strict'
/**
 * Plan 859 (R-02): the daily prep sheet of a restaurant. One sheet per business and day, built from the pars the app
 * sends (plan 858), with `make` = par minus on hand rounded up to a whole batch, worked out here. Any member reads,
 * types the shelf amount and ticks; delete is the owner, a consultant or the staff member who created the sheet.
 * Create, update (merge), carry-over and the make formula run in one request each.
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
  DAILY_PREP_LINES_MAX,
  DAILY_PREP_DAYS_AHEAD_MAX,
  DAILY_PREP_CARRY_DAYS,
  dailyPrepKey,
  dailyPrepMake,
  dailyPrepSaveInputSchema,
  dailyPrepOnHandInputSchema,
  dailyPrepTickInputSchema,
  isPrepDay,
  israelDayOf,
  shiftPrepDay,
  prepDaysBetween,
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

function badDate(req, res, event) {
  req.log.info({ event, reason: 'bad_date' })
  return res.status(400).json({ error: 'BAD_DATE' })
}

const idOf = value => (typeof value === 'string' && value.length > 0 && value.length <= ID_MAX ? value : null)

/** A sent line as stored: its key and the make with no shelf amount. */
function lineFromInput(input) {
  const line = { ...input, key: dailyPrepKey(input), make: dailyPrepMake(input.par, undefined, input.batch) }
  return line
}

/**
 * Merges the sent lines into the stored ones by `key`. A kept line keeps its shelf amount and carry marker; it keeps
 * its tick only when its make did not change, otherwise it gets `changedFrom` = the old make. A new key comes in not
 * done; a key not sent is dropped unless it was carried over.
 */
function mergeLines(stored, sent) {
  const old = new Map(stored.map(line => [line.key, line]))
  const sentKeys = new Set()
  let changed = 0
  let added = 0
  const lines = []
  for (const input of sent) {
    const key = dailyPrepKey(input)
    if (sentKeys.has(key)) continue
    sentKeys.add(key)
    const before = old.get(key)
    if (!before) {
      added += 1
      lines.push(lineFromInput(input))
      continue
    }
    const next = { ...input, key }
    if (before.onHand !== undefined) next.onHand = before.onHand
    if (before.carriedFrom !== undefined) next.carriedFrom = before.carriedFrom
    next.make = dailyPrepMake(next.par, next.onHand, next.batch)
    if (next.make === before.make) {
      if (before.changedFrom !== undefined) next.changedFrom = before.changedFrom
      if (before.done) next.done = before.done
    } else {
      changed += 1
      next.changedFrom = before.make
    }
    lines.push(next)
  }
  let removed = 0
  for (const line of stored) {
    if (sentKeys.has(line.key)) continue
    if (line.carriedFrom !== undefined) lines.push(line)
    else removed += 1
  }
  return { lines, changed, added, removed }
}

/**
 * Carry-over at creation: the unticked lines with something to make of the newest sheet in the days before `day`.
 * A key already on the new sheet is marked; any other is added with its old par, batch, shelf amount and make.
 */
function carryOver(lines, previous) {
  if (!previous) return { lines, carried: 0 }
  const byKey = new Map(lines.map(line => [line.key, line]))
  const out = [...lines]
  let carried = 0
  for (const old of previous.lines ?? []) {
    if (old.done || !(old.make > 0)) continue
    const same = byKey.get(old.key)
    if (same) {
      same.carriedFrom = previous.sheetDate
      carried += 1
      continue
    }
    if (out.length >= DAILY_PREP_LINES_MAX) continue
    const { done, changedFrom, ...rest } = old
    out.push({ ...rest, carriedFrom: previous.sheetDate })
    carried += 1
  }
  return { lines: out, carried }
}

// GET /api/v1/daily-prep?date=YYYY-MM-DD -> the day's sheet, or 404 SHEET_NOT_FOUND; no date = today (Israel)
router.get('/', async (req, res) => {
  const date = req.query.date ?? israelDayOf(Date.now())
  if (!isPrepDay(date)) return badDate(req, res, 'dailyPrep.get.failed')
  try {
    const sheet = await col().findOne({ ...scopeFilter(req), sheetDate: date })
    if (!sheet) return res.status(404).json({ error: 'SHEET_NOT_FOUND' })
    res.json(sheet)
  } catch (err) {
    fail(req, res, 'dailyPrep.get.failed', err)
  }
})

/** Writes the merged sheet over the stored one after the stored-doc check; answers 200 with the merge counts. */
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

// PUT /api/v1/daily-prep/:date { lines } -> 201 the new sheet / 200 the merged sheet, with { changed, removed, added }
router.put('/:date', dataWriteLimiter, async (req, res) => {
  const date = req.params.date
  const today = israelDayOf(Date.now())
  if (!isPrepDay(date)) return badDate(req, res, 'dailyPrep.saved.failed')
  const ahead = prepDaysBetween(today, date)
  if (ahead < 0 || ahead > DAILY_PREP_DAYS_AHEAD_MAX) return badDate(req, res, 'dailyPrep.saved.failed')
  const parsed = dailyPrepSaveInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'dailyPrep.saved.failed', parsed)
  const body = parsed.data
  try {
    const stored = await col().findOne({ ...scopeFilter(req), sheetDate: date })
    if (stored) return await update(req, res, stored, body)
    if (!assertCan(req, res, 'create', { type: TYPE })) return
    const actor = actorOf(req)
    const now = Date.now()
    const seen = new Set()
    const fresh = []
    for (const input of body.lines) {
      const line = lineFromInput(input)
      if (seen.has(line.key)) continue
      seen.add(line.key)
      fresh.push(line)
    }
    const [previous] = await col()
      .find({ ...scopeFilter(req), sheetDate: { $gte: shiftPrepDay(date, -DAILY_PREP_CARRY_DAYS), $lt: date } })
      .sort({ sheetDate: -1 })
      .limit(1)
      .toArray()
    const { lines, carried } = carryOver(fresh, previous)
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
    req.log.info({ event: 'dailyPrep.created', sheetId: doc._id, date, lines: lines.length, carried })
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
  const notFound = () => {
    req.log.info({ event: 'dailyPrep.onHand.failed', reason: 'not_found', sheetId: id })
    return res.status(404).json({ error: 'LINE_NOT_FOUND' })
  }
  try {
    const sheet = await col().findOne({ _id: id, ...scopeFilter(req), 'lines.key': key }, { projection: { lines: { $elemMatch: { key } } } })
    const line = sheet?.lines?.[0]
    if (!line) return notFound()
    const make = dailyPrepMake(line.par, onHand, line.batch)
    const keepsTick = make === line.make && Boolean(line.done)
    const now = Date.now()
    const set = { 'lines.$.make': make, updatedAt: now }
    const unset = {}
    if (onHand === null) unset['lines.$.onHand'] = ''
    else set['lines.$.onHand'] = onHand
    if (!keepsTick) unset['lines.$.done'] = ''
    const change = Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set }
    // The filter pins the par and batch read above, so a refresh in between is not overwritten with a stale make.
    const match = { key, par: line.par, batch: line.batch === undefined ? { $exists: false } : line.batch }
    const result = await col().updateOne({ _id: id, ...scopeFilter(req), lines: { $elemMatch: match } }, change)
    if (result.matchedCount === 0) return notFound()
    req.log.info({ event: 'dailyPrep.onHand', sheetId: id, cleared: onHand === null, tickDropped: Boolean(line.done) && !keepsTick })
    res.json({ key, onHand, make, done: keepsTick ? line.done : null })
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
module.exports.carryOver = carryOver
