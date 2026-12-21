'use strict'
/**
 * Plan 727 (monthly plan): one document per business and month. Every route is money: the owner and a consultant with a
 * live grant pass, staff are refused (reads too). The module gate reads the ACTIVE business.
 * Plan 868: also closes a month (freezing its dish sales month in the same request), reopens it with a reason kept in
 * the month's history, and adds up the month's approved invoices. Plan 924: closes one invoice line flagged for
 * review. Logs carry ids and the month key only, never an amount or a reason.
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
const { getBusiness } = require('../services/business')
const { monthPurchases, isInMonth, isClosableLine } = require('../services/month-purchases')
const { BUSINESS_SETTINGS_DEFAULTS, monthPlanCreateInputSchema, monthPlanUpdateInputSchema, monthCloseInputSchema, monthReopenInputSchema } = require('../generated/schemas/entities')
const { MONTH_KEY_PATTERN, MONTH_TARGET_DEFAULTS, defaultFixed, defaultLabour } = require('../generated/schemas/month/month-rules')

const TYPE = 'monthPlans'
const LIST_CAP = 120
const router = Router()

router.use(verifyToken, requireModule('monthly_plan'), (req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: TYPE })) next()
}, dataWriteLimiter)

const col = () => mongoose.connection.db.collection(TYPE)

function invalid(req, res, event, parsed) {
  req.log.info({ event, reason: 'validation' })
  return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
}

function fail(req, res, event, err) {
  req.log.error({ err, event })
  return res.status(500).json({ error: 'Server error' })
}

const monthOf = req => (MONTH_KEY_PATTERN.test(req.params.month) ? req.params.month : null)

// GET /api/v1/month-plans -> { months } newest first
router.get('/', async (req, res) => {
  try {
    const months = await col().find(scopeFilter(req)).sort({ month: -1 }).limit(LIST_CAP).toArray()
    res.json({ months })
  } catch (err) {
    fail(req, res, 'month.list.failed', err)
  }
})

// GET /api/v1/month-plans/:month
router.get('/:month', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  try {
    const doc = await col().findOne({ ...scopeFilter(req), month })
    if (!doc) return res.status(404).json({ error: 'MONTH_NOT_FOUND' })
    res.json(doc)
  } catch (err) {
    fail(req, res, 'month.get.failed', err)
  }
})

// POST /api/v1/month-plans { month } -> 201 the new month (targets and VAT copied from the business settings)
router.post('/', async (req, res) => {
  const parsed = monthPlanCreateInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'month.created.failed', parsed)
  const { month } = parsed.data
  try {
    if (await col().findOne({ ...scopeFilter(req), month }, { projection: { _id: 1 } })) return res.status(409).json({ error: 'MONTH_EXISTS' })
    const settings = { ...BUSINESS_SETTINGS_DEFAULTS, ...((await getBusiness(req.user.businessId))?.settings ?? {}) }
    const now = Date.now()
    const doc = {
      _id: newId(),
      schemaVersion: 2,
      businessId: req.user.businessId,
      createdBy: actorOf(req).userId,
      createdAt: now,
      updatedAt: now,
      month,
      status: 'open',
      targets: { ...MONTH_TARGET_DEFAULTS, ...(settings.monthTargets ?? {}) },
      vatRatePct: settings.vatRatePct,
      dealerType: settings.dealerType,
      revenue: { plan: null, actual: null },
      fixed: defaultFixed(),
      labour: defaultLabour(),
      purchases: { actual: null }
    }
    const check = checkStoredDoc(TYPE, doc)
    if (!check.ok) {
      req.log.warn({ event: 'month.created.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    await col().insertOne(doc)
    req.log.info({ event: 'month.created', monthId: doc._id, month })
    res.status(201).json(doc)
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ error: 'MONTH_EXISTS' })
    fail(req, res, 'month.created.failed', err)
  }
})

// PUT /api/v1/month-plans/:month -> 200 the stored month; sets only the named paths
router.put('/:month', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  const parsed = monthPlanUpdateInputSchema.safeParse(req.body)
  if (!parsed.success) return invalid(req, res, 'month.saved.failed', parsed)
  try {
    const scope = { ...scopeFilter(req), month }
    const doc = await col().findOne(scope)
    if (!doc) return res.status(404).json({ error: 'MONTH_NOT_FOUND' })
    if (doc.status === 'closed') return res.status(409).json({ error: 'MONTH_CLOSED' })
    const set = {}
    for (const [key, value] of Object.entries(parsed.data.revenue ?? {})) if (value !== undefined) set[`revenue.${key}`] = value
    for (const [key, value] of Object.entries(parsed.data.targets ?? {})) if (value !== undefined) set[`targets.${key}`] = value
    // Plan 729: a named group (fixed, labour, purchases) is replaced as sent.
    const groups = {}
    for (const group of ['fixed', 'labour', 'purchases']) if (parsed.data[group] !== undefined) groups[group] = parsed.data[group]
    const updatedAt = Date.now()
    const next = { ...doc, revenue: { ...doc.revenue }, targets: { ...doc.targets }, ...groups, updatedAt }
    for (const [path, value] of Object.entries(set)) {
      const [group, key] = path.split('.')
      next[group][key] = value
    }
    const check = checkStoredDoc(TYPE, next)
    if (!check.ok) {
      req.log.warn({ event: 'month.saved.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    await col().updateOne({ _id: doc._id, ...scopeFilter(req), status: 'open' }, { $set: { ...set, ...groups, updatedAt } })
    req.log.info({ event: 'month.saved', monthId: doc._id, month, lines: groups.fixed?.lines.length })
    res.json(next)
  } catch (err) {
    fail(req, res, 'month.saved.failed', err)
  }
})

const DISH_MONTHS = 'dishSalesMonths'
const dishCol = () => mongoose.connection.db.collection(DISH_MONTHS)
const HISTORY_MAX = 200
const UNFREEZE = { $unset: { closedAt: '', closedBy: '', frozen: '' } }

const INVOICES = 'invoices'
const invoiceCol = () => mongoose.connection.db.collection(INVOICES)

// GET /api/v1/month-plans/:month/invoice-purchases -> { total, invoices, lines, undated, unfinished, unfinishedLines }
router.get('/:month/invoice-purchases', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  try {
    const doc = await col().findOne({ ...scopeFilter(req), month }, { projection: { dealerType: 1, vatRatePct: 1 } })
    if (!doc) return res.status(404).json({ error: 'MONTH_NOT_FOUND' })
    const invoices = await invoiceCol().find(scopeFilter(req)).toArray()
    res.json(monthPurchases(invoices, month, doc.dealerType, doc.vatRatePct))
  } catch (err) {
    fail(req, res, 'month.invoices.failed', err)
  }
})

/**
 * POST /api/v1/month-plans/:month/invoice-lines/close { invoiceId, line } -> 200 { ok: true } (plan 924). The owner
 * confirms the price of one line flagged for review, so the month counts it. 404 unless the invoice is the caller's,
 * dated in this month, and its line `line` is flagged and has an amount.
 */
router.post('/:month/invoice-lines/close', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  const { invoiceId, line } = req.body ?? {}
  if (typeof invoiceId !== 'string' || !invoiceId || !Number.isInteger(line) || line < 0) {
    req.log.info({ event: 'month.invoice_line.failed', reason: 'validation' })
    return res.status(400).json({ error: 'INVALID_LINE' })
  }
  try {
    const invoice = await invoiceCol().findOne({ ...scopeFilter(req), _id: invoiceId })
    if (!invoice || !isInMonth(invoice, month) || !isClosableLine(invoice.lines?.[line])) {
      return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    }
    const updatedAt = Date.now()
    const lines = invoice.lines.map((l, i) => (i === line ? { ...l, needsReview: false } : l))
    const check = checkStoredDoc(INVOICES, { ...invoice, lines, updatedAt })
    if (!check.ok) {
      req.log.warn({ event: 'month.invoice_line.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    const flag = `lines.${line}.needsReview`
    const done = await invoiceCol().updateOne(
      { ...scopeFilter(req), _id: invoiceId, [flag]: true },
      { $set: { [flag]: false, updatedAt } }
    )
    if (done.matchedCount !== 1) return res.status(404).json({ error: 'LINE_NOT_FOUND' })
    req.log.info({ event: 'month.invoice_line.closed', invoiceId, month })
    res.json({ ok: true })
  } catch (err) {
    fail(req, res, 'month.invoice_line.failed', err)
  }
})

/**
 * Plan 924: freezes the month's dish sales, writing an empty month first when none was saved (so a close always keeps
 * the dish costs). @returns the undo of what it did, or null when it changed nothing.
 */
async function freezeDishMonth(scope, stored, freeze) {
  const unfreeze = () => dishCol().updateOne(scope, UNFREEZE)
  if (!(await dishCol().findOne(scope, { projection: { _id: 1 } }))) {
    try {
      await dishCol().insertOne(stored)
      return () => dishCol().deleteOne({ ...scope, _id: stored._id })
    } catch (err) {
      // A month saved from «מכירות החודש» at the same moment: freeze that one instead.
      if (err?.code !== 11000) throw err
    }
  }
  const hit = await dishCol().updateOne({ ...scope, closedAt: { $exists: false } }, { $set: freeze })
  return hit.modifiedCount === 1 ? unfreeze : null
}

// POST /api/v1/month-plans/:month/close { dishes? } -> 200 the stored month; freezes the dish sales month with it
router.post('/:month/close', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  const parsed = monthCloseInputSchema.safeParse(req.body ?? {})
  if (!parsed.success) return invalid(req, res, 'month.closed.failed', parsed)
  let undoFreeze = null
  const dishScope = { ...scopeFilter(req), month }
  try {
    const doc = await col().findOne({ ...scopeFilter(req), month })
    if (!doc) return res.status(404).json({ error: 'MONTH_NOT_FOUND' })
    if (doc.status === 'closed') return res.status(409).json({ error: 'MONTH_CLOSED' })
    const actor = actorOf(req)
    const now = Date.now()
    const row = { action: 'closed', at: now, by: actor.userId, ...(actor.name ? { byName: actor.name } : {}) }
    const history = [...(doc.history ?? []), row].slice(-HISTORY_MAX)
    const next = { ...doc, status: 'closed', closedAt: now, closedBy: actor.userId, history, updatedAt: now }
    const check = checkStoredDoc(TYPE, next)
    if (!check.ok) {
      req.log.warn({ event: 'month.closed.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    const freeze = {
      closedAt: now,
      closedBy: actor.userId,
      frozen: { at: now, vatRatePct: doc.vatRatePct, dealerType: doc.dealerType, dishes: parsed.data.dishes ?? [] }
    }
    // The same fields the generic route gives a new dish month, so a later save of «מכירות החודש» fills this record.
    const dishMonth = {
      _id: newId(),
      schemaVersion: 2,
      userId: actor.userId,
      businessId: req.user.businessId,
      createdBy: actor.userId,
      createdAt: now,
      updatedAt: now,
      month,
      rows: [],
      ...freeze
    }
    const dishCheck = checkStoredDoc(DISH_MONTHS, dishMonth)
    if (!dishCheck.ok) {
      req.log.warn({ event: 'month.closed.failed', reason: 'stored_dish_month', issues: dishCheck.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: dishCheck.issues })
    }
    undoFreeze = await freezeDishMonth(dishScope, dishMonth, freeze)
    const done = await col().updateOne(
      { _id: doc._id, ...scopeFilter(req), status: 'open' },
      { $set: { status: 'closed', closedAt: now, closedBy: actor.userId, history, updatedAt: now } }
    )
    if (done.matchedCount !== 1) {
      await undoFreeze?.()
      return res.status(409).json({ error: 'MONTH_CLOSED' })
    }
    req.log.info({ event: 'month.closed', monthId: doc._id, month })
    res.json(next)
  } catch (err) {
    if (undoFreeze) {
      try {
        await undoFreeze()
      } catch (undoErr) {
        req.log.error({ err: undoErr, event: 'month.closed.undo_failed' })
      }
    }
    fail(req, res, 'month.closed.failed', err)
  }
})

// POST /api/v1/month-plans/:month/reopen { reason } -> 200 the stored month; the dish sales month is thawed with it
router.post('/:month/reopen', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  const parsed = monthReopenInputSchema.safeParse(req.body ?? {})
  if (!parsed.success) return invalid(req, res, 'month.reopened.failed', parsed)
  try {
    const doc = await col().findOne({ ...scopeFilter(req), month })
    if (!doc) return res.status(404).json({ error: 'MONTH_NOT_FOUND' })
    if (doc.status !== 'closed') return res.status(409).json({ error: 'MONTH_OPEN' })
    const actor = actorOf(req)
    const now = Date.now()
    const row = {
      action: 'reopened',
      at: now,
      by: actor.userId,
      ...(actor.name ? { byName: actor.name } : {}),
      reason: parsed.data.reason
    }
    const history = [...(doc.history ?? []), row].slice(-HISTORY_MAX)
    const { closedAt: _closedAt, closedBy: _closedBy, ...rest } = doc
    const next = { ...rest, status: 'open', history, updatedAt: now }
    const check = checkStoredDoc(TYPE, next)
    if (!check.ok) {
      req.log.warn({ event: 'month.reopened.failed', reason: 'stored_doc', issues: check.issues.length })
      return res.status(400).json({ error: 'Validation failed', issues: check.issues })
    }
    const done = await col().updateOne(
      { _id: doc._id, ...scopeFilter(req), status: 'closed' },
      { $set: { status: 'open', history, updatedAt: now }, $unset: { closedAt: '', closedBy: '' } }
    )
    if (done.matchedCount !== 1) return res.status(409).json({ error: 'MONTH_OPEN' })
    await dishCol().updateOne({ ...scopeFilter(req), month }, UNFREEZE)
    req.log.info({ event: 'month.reopened', monthId: doc._id, month })
    res.json(next)
  } catch (err) {
    fail(req, res, 'month.reopened.failed', err)
  }
})

module.exports = router
