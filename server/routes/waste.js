'use strict'
/**
 * Plan 862: waste logging. The generic data API only reads `wasteEntries` (writes answer 405 USE_ROUTER).
 * A product entry also takes its amount off the stock ledger (plan 861); cancelling it puts the amount back.
 */
const express = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { checkStoredDoc } = require('../middleware/validate')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { scopeFilter, stampNew } = require('../utils/business-scope')
const { assertCan } = require('../utils/permissions')
const { actorOf } = require('../utils/actor')
const { newId } = require('../utils/id')
const { loadUnitRates } = require('../utils/unit-rates')
const { recordMovements } = require('../utils/stock-ledger')
const { LIVE } = require('../jobs/purge-deleted')
const { publishAfterWrite } = require('../services/live-bus')
const { toBase } = require('../generated/schemas/units/to-base')
const { wasteInputSchema } = require('../generated/schemas/waste/waste-input.schema')

const TYPE = 'wasteEntries'
const COLLECTION_BY_KIND = { product: 'products', prep: 'recipes', dish: 'dishes' }
const DAY = 24 * 3_600_000
const MAX_BACK_DAYS = 30
const MAX_RANGE_DAYS = 92
const LIST_LIMIT = 2000
/** The most one ledger movement may hold (`stockMovementSchema`). */
const MAX_MOVEMENT = 1_000_000

const router = express.Router()
router.use(dataWriteLimiter)

// Plan 1050: a notice after a new entry and after a cancel.
router.use(publishAfterWrite((path, req, body) => {
  const id = path.split('/').filter(Boolean)[0]
  return { entity: TYPE, ids: [id ?? body?._id], kind: id ? 'update' : 'create' }
}))

const db = () => mongoose.connection.db

function fail(req, res, err) {
  req.log.error({ err, event: 'waste.failed' })
  res.status(500).json({ error: 'Server error' })
}

/** True when the top-level object of a JSON text names one key twice (JSON.parse would silently keep the last). */
function hasRepeatedKey(text) {
  const seen = new Set()
  let depth = 0
  for (const [token, string, colon] of text.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?|[{}[\]]/g)) {
    if (token === '{' || token === '[') depth++
    else if (token === '}' || token === ']') depth--
    else if (colon && depth === 1) {
      const key = string.slice(1, -1)
      if (seen.has(key)) return true
      seen.add(key)
    }
  }
  return false
}

/** Mounted before the app's own JSON parser, which would lose the repeated key. */
const bodyParser = express.json({
  limit: '16kb',
  verify: (req, _res, buf) => { req.repeatedKey = hasRepeatedKey(buf.toString('utf8')) },
})

/** The ledger body of an entry: minus when the goods leave (line 0), plus when the entry is cancelled (line 1). */
function movementOf(entry, sign, sourceLine) {
  return {
    productId: entry.itemId, kind: 'waste', quantity: sign * entry.baseQuantity, at: entry.wastedAt,
    sourceId: entry._id, sourceLine,
  }
}

// POST /api/v1/waste
router.post('/', verifyToken, async (req, res) => {
  try {
    const parsed = wasteInputSchema.safeParse(req.body ?? {})
    if (req.repeatedKey || !parsed.success) {
      return res.status(400).json({ error: 'BAD_WASTE_INPUT', issues: parsed.error?.issues ?? [] })
    }
    const input = parsed.data
    const now = Date.now()
    const wastedAt = input.wastedAt ?? now
    if (wastedAt > now + DAY || wastedAt < now - MAX_BACK_DAYS * DAY) return res.status(400).json({ error: 'BAD_WASTED_AT' })
    if (!assertCan(req, res, 'create', { type: TYPE })) return

    const item = await db().collection(COLLECTION_BY_KIND[input.kind]).findOne(
      { _id: input.itemId, ...scopeFilter(req), ...LIVE },
      { projection: { nameHebrew: 1, baseUnit: 1, purchaseOptions: 1 } })
    if (!item) return res.status(400).json({ error: 'UNKNOWN_ITEM' })

    let baseQuantity
    if (input.kind === 'product') {
      const result = toBase(input.quantity, input.unit, item, await loadUnitRates(req), input.supplierId)
      if (result === null || !Number.isFinite(result) || result < 0) return res.status(400).json({ error: 'UNIT_NOT_CONVERTIBLE' })
      baseQuantity = Math.round(result * 1e6) / 1e6
      if (baseQuantity > MAX_MOVEMENT) return res.status(400).json({ error: 'BAD_QUANTITY' })
    }

    // Plan 1057: only a live event of this business; its name is copied, as the item's is.
    let event
    if (input.eventId !== undefined) {
      event = await db().collection('menuEvents').findOne(
        { _id: input.eventId, ...scopeFilter(req), ...LIVE }, { projection: { name: 1 } })
      if (!event) return res.status(400).json({ error: 'UNKNOWN_EVENT' })
    }

    const doc = stampNew(req, {
      _id: newId(), schemaVersion: 2, updatedAt: now,
      kind: input.kind, itemId: input.itemId, itemName: item.nameHebrew ?? '',
      quantity: input.quantity, unit: input.unit,
      ...(input.kind === 'product' && input.supplierId && { supplierId: input.supplierId }),
      ...(baseQuantity !== undefined && { baseQuantity }),
      reason: input.reason,
      ...(input.station && { station: input.station }),
      ...(input.note && { note: input.note }),
      ...(event && { eventId: input.eventId, eventName: event.name ?? '' }),
      wastedAt, createdByName: actorOf(req).name,
    })
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    await db().collection(TYPE).insertOne(doc)
    if (doc.kind === 'product') {
      try {
        await recordMovements(req, [movementOf(doc, -1, 0)])
      } catch (err) {
        await db().collection(TYPE).deleteOne({ _id: doc._id, ...scopeFilter(req) })
        throw err
      }
    }
    req.log.info({ event: 'waste.created', kind: doc.kind })
    res.status(201).json(doc)
  } catch (err) {
    fail(req, res, err)
  }
})

// POST /api/v1/waste/:id/void  (the creator; the owner and consultant any)
router.post('/:id/void', verifyToken, async (req, res) => {
  try {
    const scope = { _id: req.params.id, ...scopeFilter(req) }
    const current = await db().collection(TYPE).findOne(scope)
    if (!current) return res.status(404).json({ error: 'Entry not found' })
    if (!assertCan(req, res, 'delete', { type: TYPE, doc: current })) return
    const now = Date.now()
    const result = await db().collection(TYPE).findOneAndUpdate(
      { ...scope, voidedAt: { $exists: false } },
      { $set: { voidedAt: now, voidedBy: actorOf(req).userId, updatedAt: now } },
      { returnDocument: 'after' })
    if (!result) return res.status(409).json({ error: 'ALREADY_VOIDED' })
    if (result.kind === 'product') {
      try {
        await recordMovements(req, [movementOf(result, 1, 1)])
      } catch (err) {
        await db().collection(TYPE).updateOne(scope, { $unset: { voidedAt: '', voidedBy: '' }, $set: { updatedAt: current.updatedAt } })
        throw err
      }
    }
    req.log.info({ event: 'waste.voided', kind: result.kind })
    res.json(result)
  } catch (err) {
    fail(req, res, err)
  }
})

/** A query value that is one whole number of milliseconds; a repeated key (an array) is not. */
const msOf = value => (typeof value === 'string' && /^\d{1,15}$/.test(value) ? Number(value) : null)

/** The entries asked for: those of one event, or of a range of dates; `null` for a bad query. */
function wantedOf({ eventId, from: fromText, to: toText }) {
  if (eventId !== undefined) {
    const alone = fromText === undefined && toText === undefined
    return alone && typeof eventId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(eventId) ? { eventId } : null
  }
  const from = msOf(fromText)
  const to = msOf(toText)
  if (from === null || to === null || to < from || to - from > MAX_RANGE_DAYS * DAY) return null
  return { wastedAt: { $gte: from, $lte: to } }
}

// GET /api/v1/waste?from=<ms>&to=<ms>, or ?eventId=<id> (plan 1057)
router.get('/', verifyToken, async (req, res) => {
  try {
    const wanted = wantedOf(req.query)
    if (!wanted) return res.status(400).json({ error: 'BAD_RANGE' })
    const entries = await db().collection(TYPE)
      .find({ ...scopeFilter(req), ...wanted, voidedAt: { $exists: false } })
      .sort({ wastedAt: -1, createdAt: -1 })
      .limit(LIST_LIMIT)
      .toArray()
    res.json(entries)
  } catch (err) {
    fail(req, res, err)
  }
})

module.exports = router
module.exports.bodyParser = bodyParser
