'use strict'
/**
 * Plan 846: goods receiving against a purchase order. The generic data API only reads `goodsReceipts` (writes answer
 * 405 USE_ROUTER); this router works out each line's outcome, the order's new status and, for the owner, the credit.
 * Any member may save quantities; prices and credits need `editMoney` (owner and consultant).
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { checkStoredDoc } = require('../middleware/validate')
const { dataWriteLimiter } = require('../middleware/write-limit')
const { scopeFilter, stampNew } = require('../utils/business-scope')
const { assertCan, can, stripMoneyFields } = require('../utils/permissions')
const { actorOf } = require('../utils/actor')
const { newId } = require('../utils/id')
const { loadUnitRates } = require('../utils/unit-rates')
const { recordMovements, movementsFromReceipt } = require('../utils/stock-ledger')
const { publishAfterWrite } = require('../services/live-bus')
const { toBase } =require('../generated/schemas/units/to-base')
const {
  receivingInputSchema, deriveLineOutcome, remainingByLine, receivingUnitOf,
} = require('../generated/schemas/receiving/receiving-input.schema')

const TYPE = 'goodsReceipts'
const ORDERS = 'purchaseOrders'
const RECEIVABLE = ['sent', 'partially_received']
const router = Router()
router.use(dataWriteLimiter)

// Plan 1050: a notice after each write; a new receipt also moves its order's status.
router.use(publishAfterWrite((path, req, body) => {
  const id = path.split('/').filter(Boolean)[0]
  return id
    ? { entity: TYPE, ids: [id], kind: 'update' }
    : [{ entity: TYPE, ids: [body?.receipt?._id], kind: 'create' }, { entity: ORDERS, ids: [req.body?.orderId], kind: 'update' }]
}))

const db = () => mongoose.connection.db
const round = (n, digits = 6) => Math.round(n * 10 ** digits) / 10 ** digits

function fail(req, res, name, err) {
  req.log.error({ err, event: `receiving.${name}.failed` })
  res.status(500).json({ error: 'Server error' })
}

/** Base amounts (the product's base unit) per line position; a line with no product or a unit that does not convert has none. */
async function baseAmounts(req, order, items) {
  const ids = [...new Set(items.map(i => order.lines[i.lineIndex].productId).filter(Boolean))]
  if (!ids.length) return new Map()
  const products = await db().collection('products')
    .find({ _id: { $in: ids }, ...scopeFilter(req) }, { projection: { baseUnit: 1, purchaseOptions: 1 } })
    .toArray()
  const byId = new Map(products.map(p => [String(p._id), p]))
  const rates = await loadUnitRates(req)
  const out = new Map()
  for (const item of items) {
    const line = order.lines[item.lineIndex]
    const product = line.productId && byId.get(line.productId)
    if (!product) continue
    const { unit } = receivingUnitOf(line)
    const result = unit ? toBase(item.receivedQty, unit, product, rates, order.supplierId) : null
    if (result !== null && Number.isFinite(result) && result >= 0) out.set(item.lineIndex, round(result))
  }
  return out
}

// POST /api/v1/receiving
router.post('/', verifyToken, async (req, res) => {
  try {
    const parsed = receivingInputSchema.safeParse(req.body ?? {})
    if (!parsed.success) return res.status(400).json({ error: 'BAD_RECEIVING_INPUT', issues: parsed.error.issues })
    const input = parsed.data
    const order = await db().collection(ORDERS).findOne({ _id: input.orderId, ...scopeFilter(req) })
    if (!order) return res.status(404).json({ error: 'Order not found' })
    if (!assertCan(req, res, 'create', { type: TYPE })) return
    const hasMoney = input.lines.some(l => l.paidPrice !== undefined)
    if (hasMoney && !assertCan(req, res, 'editMoney')) return
    if (!RECEIVABLE.includes(order.status)) return res.status(409).json({ error: 'ORDER_NOT_RECEIVABLE' })

    const seen = new Set()
    for (const l of input.lines) {
      if (l.lineIndex >= order.lines.length || seen.has(l.lineIndex)) {
        return res.status(400).json({ error: 'BAD_LINE_INDEX', lineIndex: l.lineIndex })
      }
      seen.add(l.lineIndex)
    }

    const earlier = await db().collection(TYPE).find({ orderId: order._id, ...scopeFilter(req) }).toArray()
    const remaining = remainingByLine(order.lines, earlier)
    const canSeeMoney = can(req.user, 'editMoney').ok
    const base = await baseAmounts(req, order, input.lines)
    const hasExpected = order.lines.some(l => typeof l.expectedPrice === 'number')

    let credit = 0
    const lines = input.lines.map(l => {
      const src = order.lines[l.lineIndex]
      const { unit, count } = receivingUnitOf(src)
      const rejectedQty = l.rejectedQty ?? 0
      const left = remaining[l.lineIndex]
      const expected = typeof src.expectedPrice === 'number' && count > 0 ? round(src.expectedPrice / count) : undefined
      if (canSeeMoney && expected !== undefined) {
        credit += rejectedQty * expected
        if (input.closeOrder) credit += Math.max(0, left - l.receivedQty) * expected
      }
      return {
        lineIndex: l.lineIndex,
        ...(src.productId && { productId: src.productId }),
        name: src.name,
        unit,
        orderedQty: left,
        receivedQty: l.receivedQty,
        rejectedQty,
        outcome: deriveLineOutcome({ receivedQty: l.receivedQty, rejectedQty, substituteName: l.substituteName, remaining: left }),
        ...(l.substituteName && { substituteName: l.substituteName }),
        ...(l.note && { note: l.note }),
        ...(base.has(l.lineIndex) && { baseQuantity: base.get(l.lineIndex) }),
        ...(canSeeMoney && expected !== undefined && { expectedPrice: expected }),
        ...(canSeeMoney && l.paidPrice !== undefined && { paidPrice: l.paidPrice }),
      }
    })

    // After this receipt: is anything still expected?
    const after = remainingByLine(order.lines, [...earlier, { lines }])
    const status = input.closeOrder || after.every(n => n <= 0) ? 'received' : 'partially_received'

    const now = Date.now()
    const creditDue = canSeeMoney && hasExpected ? round(credit, 2) : undefined
    const doc = stampNew(req, {
      _id: newId(), schemaVersion: 2, updatedAt: now,
      supplierId: order.supplierId, orderId: order._id, receivedAt: now, receivedBy: actorOf(req).name,
      ...(input.note && { note: input.note }),
      closedOrder: input.closeOrder === true,
      lines,
      ...(creditDue !== undefined && { creditDue }),
      ...(creditDue > 0 && { creditStatus: 'open' }),
    })
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) return res.status(400).json({ error: 'Validation failed', issues: check.issues })

    const moved = await db().collection(ORDERS).findOneAndUpdate(
      { _id: order._id, ...scopeFilter(req), status: order.status },
      { $set: { status, updatedAt: now } },
      { returnDocument: 'after' })
    if (!moved) return res.status(409).json({ error: 'ORDER_NOT_RECEIVABLE' })
    try {
      await db().collection(TYPE).insertOne(doc)
    } catch (err) {
      await db().collection(ORDERS).updateOne({ _id: order._id, ...scopeFilter(req) }, { $set: { status: order.status, updatedAt: order.updatedAt } })
      throw err
    }
    // Plan 861: the stock goes up in the same request; if that fails the receipt is undone so a retry does not double it.
    try {
      await recordMovements(req, movementsFromReceipt(doc))
    } catch (err) {
      req.log.error({ err, event: 'receiving.stock_failed' })
      await db().collection('stockMovements').deleteMany({ sourceType: 'goodsReceipt', sourceId: doc._id, ...scopeFilter(req) })
      await db().collection(TYPE).deleteOne({ _id: doc._id, ...scopeFilter(req) })
      await db().collection(ORDERS).updateOne({ _id: order._id, ...scopeFilter(req) }, { $set: { status: order.status, updatedAt: order.updatedAt } })
      return res.status(500).json({ error: 'Server error' })
    }
    req.log.info({ event: 'receiving.created', lines: lines.length, status })
    res.status(201).json({ receipt: canSeeMoney ? doc : stripMoneyFields(TYPE, doc), status })
  } catch (err) {
    fail(req, res, 'create', err)
  }
})

// GET /api/v1/receiving/orders/:orderId
router.get('/orders/:orderId', verifyToken, async (req, res) => {
  try {
    const order = await db().collection(ORDERS).findOne({ _id: req.params.orderId, ...scopeFilter(req) })
    if (!order) return res.status(404).json({ error: 'Order not found' })
    const receipts = await db().collection(TYPE)
      .find({ orderId: order._id, ...scopeFilter(req) }).sort({ receivedAt: -1 }).toArray()
    const owner = can(req.user, 'editMoney').ok
    res.json(owner
      ? { order, receipts }
      : { order: stripMoneyFields(ORDERS, order), receipts: receipts.map(r => stripMoneyFields(TYPE, r)) })
  } catch (err) {
    fail(req, res, 'read', err)
  }
})

// POST /api/v1/receiving/:id/credit-received  (owner and consultant; one way)
router.post('/:id/credit-received', verifyToken, async (req, res) => {
  try {
    const scope = { _id: req.params.id, ...scopeFilter(req) }
    const current = await db().collection(TYPE).findOne(scope)
    if (!current) return res.status(404).json({ error: 'Receipt not found' })
    if (!assertCan(req, res, 'editMoney')) return
    if (current.creditStatus !== 'open') return res.status(409).json({ error: 'NO_OPEN_CREDIT' })
    const now = Date.now()
    const result = await db().collection(TYPE).findOneAndUpdate(
      { ...scope, creditStatus: 'open' },
      { $set: { creditStatus: 'received', creditReceivedAt: now, updatedAt: now } },
      { returnDocument: 'after' })
    if (!result) return res.status(409).json({ error: 'NO_OPEN_CREDIT' })
    req.log.info({ event: 'receiving.credit.received' })
    res.json(result)
  } catch (err) {
    fail(req, res, 'credit', err)
  }
})

module.exports = router
