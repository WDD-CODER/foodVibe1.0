'use strict'
/**
 * Plan 861: the stock ledger. Stock in hand = the newest finished count of a product + every movement after that count
 * (never the `count_adjustment` rows, which only record how far a count was from the expectation). Computed when read.
 */
const mongoose = require('mongoose')
const { checkStoredDoc } = require('../middleware/validate')
const { scopeFilter, stampNew } = require('./business-scope')
const { newId } = require('./id')
const { LIVE } = require('../jobs/purge-deleted')

const TYPE = 'stockMovements'
const db = () => mongoose.connection.db
const round = (n, digits = 6) => Math.round(n * 10 ** digits) / 10 ** digits

/** [{ productId, baseQuantity, countedAt }] sorted by productId: the newest finished count plus the later movements. */
async function onHandRows(req) {
  const counted = await db().collection('stockCounts').aggregate([
    { $match: { ...scopeFilter(req), ...LIVE, status: 'final' } },
    { $sort: { countedAt: -1, finalAt: -1 } },
    { $unwind: '$lines' },
    { $group: { _id: '$lines.productId', baseQuantity: { $first: '$lines.baseQuantity' }, countedAt: { $first: '$countedAt' } } },
    { $sort: { _id: 1 } },
  ]).toArray()
  if (!counted.length) return []
  const oldest = Math.min(...counted.map(r => r.countedAt))
  const moves = await db().collection(TYPE)
    .find({
      ...scopeFilter(req),
      productId: { $in: counted.map(r => r._id) },
      at: { $gt: oldest },
      kind: { $ne: 'count_adjustment' },
    }, { projection: { productId: 1, quantity: 1, at: 1 } })
    .toArray()
  const sums = new Map(counted.map(r => [r._id, r.baseQuantity]))
  const countedAt = new Map(counted.map(r => [r._id, r.countedAt]))
  for (const m of moves) {
    if (m.at > countedAt.get(m.productId)) sums.set(m.productId, sums.get(m.productId) + m.quantity)
  }
  return counted.map(r => ({
    productId: r._id,
    baseQuantity: moves.length ? round(sums.get(r._id)) : r.baseQuantity,
    countedAt: r.countedAt,
  }))
}

/** Movement bodies (not yet stamped) for the lines of a stored receipt. A line with no product, no base amount, a substitute or nothing kept writes none. */
function movementsFromReceipt(receipt) {
  const out = []
  for (const l of receipt.lines ?? []) {
    if (!l.productId || typeof l.baseQuantity !== 'number' || l.substituteName) continue
    if (!(l.receivedQty > 0)) continue
    const kept = l.receivedQty - (l.rejectedQty ?? 0)
    if (!(kept > 0)) continue
    const quantity = round(l.baseQuantity * (kept / l.receivedQty))
    if (!(quantity > 0)) continue
    out.push({
      productId: l.productId, kind: 'receipt', quantity, at: receipt.receivedAt,
      sourceType: 'goodsReceipt', sourceId: receipt._id, sourceLine: l.lineIndex,
    })
  }
  return out
}

/** Stamps, checks and stores the bodies in one insert. Throws when a body is invalid or the insert fails. */
async function recordMovements(req, bodies) {
  if (!bodies.length) return 0
  const docs = bodies.map(b => {
    const doc = stampNew(req, { _id: newId(), schemaVersion: 2, updatedAt: Date.now(), ...b })
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) throw new Error(`stockMovements invalid: ${JSON.stringify(check.issues)}`)
    return doc
  })
  await db().collection(TYPE).insertMany(docs)
  return docs.length
}

/** Newest first by `at`, then creation time. */
async function listMovements(req, { productId, limit = 50 } = {}) {
  return db().collection(TYPE)
    .find({ ...scopeFilter(req), ...(productId && { productId }) })
    .sort({ at: -1, createdAt: -1 })
    .limit(limit)
    .toArray()
}

/** The `count_adjustment` bodies for a count about to be finished: counted amount minus what the ledger expected. */
function adjustmentsForCount(count, lines, expectedRows) {
  const expected = new Map(expectedRows.map(r => [r.productId, r]))
  const out = []
  lines.forEach((l, sourceLine) => {
    const before = expected.get(l.productId)
    if (!before || !(before.countedAt < count.countedAt)) return
    const quantity = round(l.baseQuantity - before.baseQuantity)
    if (quantity === 0) return
    out.push({
      productId: l.productId, kind: 'count_adjustment', quantity, at: count.countedAt,
      sourceType: 'stockCount', sourceId: count._id, sourceLine,
    })
  })
  return out
}

module.exports = { onHandRows, movementsFromReceipt, recordMovements, listMovements, adjustmentsForCount }
