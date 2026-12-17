'use strict'
/**
 * Plan 864: daily dish sales and the POS file import. One document per business and date (`dishSalesDays`). Every route but
 * `/usage` is money: owner and a consultant with a live grant pass, staff are refused (reads too). Module gate `dish_analysis`.
 *
 * GET /api/v1/sales-days/usage?month=YYYY-MM -> { days: [{ date, rows: [{ menuDishId, nameSnapshot, sold }] }], dishes }
 *   Plan 867: open to whoever may count stock (staff too). Sold quantities and each sold dish's recipe or product link,
 *   so the stock variance page can work out usage. Never a price, a typed cost or sales money.
 * POST /api/v1/sales-days/import  { days: [{ date, rows: [{ menuDishId, sold, netSales? }] }], sourceFileId? } -> { saved, unchanged }
 *   Plan 885: every day of the request takes the request's file; a day sent without one loses its link.
 *   At most 31 days and 3,100 lines a request (400 TOO_MANY_ROWS), every dish must be a live dish of the business
 *   (400 UNKNOWN_DISH), dates between 2020-01-01 and today in Asia/Jerusalem, a day in a closed month answers
 *   409 MONTH_CLOSED for the whole request and nothing is written. The listed dishes of a day are REPLACED (never added).
 * GET /api/v1/sales-days?month=YYYY-MM -> { days }
 * GET /api/v1/sales-days/month-totals?month=YYYY-MM -> { month, dishes: [{ menuDishId, sold, netSales }] }
 * Logs hold counts and the month key only: never a dish name or an amount.
 */
const { Router } = require('express')
const mongoose = require('mongoose')
const { verifyToken } = require('../middleware/auth')
const { requireModule } = require('../middleware/require-module')
const { createRateLimiter } = require('../middleware/rate-limit')
const { checkStoredDoc } = require('../middleware/validate')
const { scopeFilter, stampNew } = require('../utils/business-scope')
const { assertCan } = require('../utils/permissions')
const { linkSourceFile } = require('../services/file-store')
const { newId } = require('../utils/id')
const { dishSalesImportInputSchema } = require('../generated/schemas/entities/dish-sales-day.schema')
const { MONTH_KEY_PATTERN } = require('../generated/schemas/entities/dish-sales-month.schema')

const TYPE = 'dishSalesDays'
const MAX_LINES = 3100
const MIN_DATE = '2020-01-01'
const router = Router()

const SALES_IMPORT_LIMIT_MAX = Number(process.env.SALES_IMPORT_LIMIT_MAX ?? 20)
const importLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: SALES_IMPORT_LIMIT_MAX,
  keyGenerator: req => String(req.user?.userId ?? 'anonymous'),
  validate: { keyGeneratorIpFallback: false },
  message: 'Too many imports, please try again later'
})

router.use(verifyToken, requireModule('dish_analysis'))

const col = name => mongoose.connection.db.collection(name)

const USAGE_LINK_FIELDS = { costSource: 1, recipeId: 1, productId: 1, productAmount: 1, productUnit: 1, components: 1 }

// Plan 867: registered above the money gate. The rows are built field by field, so a new stored field never leaks.
router.get('/usage', async (req, res) => {
  if (!assertCan(req, res, 'create', { type: 'stockCounts' })) return
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  try {
    const scope = scopeFilter(req)
    const stored = await col(TYPE).find({ ...scope, month }).sort({ date: 1 }).limit(31).toArray()
    const days = stored.map(day => ({
      date: day.date,
      rows: (day.rows ?? []).map(r => ({ menuDishId: r.menuDishId, nameSnapshot: r.nameSnapshot, sold: r.sold }))
    }))
    const ids = [...new Set(days.flatMap(d => d.rows.map(r => r.menuDishId)))]
    const dishes = ids.length ? await col('menuDishes').find({ ...scope, _id: { $in: ids }, deletedAt: { $exists: false } }, { projection: USAGE_LINK_FIELDS }).toArray() : []
    res.json({ days, dishes })
  } catch (err) {
    fail(req, res, 'sales_days.usage.failed', err)
  }
})

router.use((req, res, next) => {
  if (assertCan(req, res, 'editMoney', { type: TYPE })) next()
})

const round2 = n => Math.round(n * 100) / 100

/** Today in Jerusalem as YYYY-MM-DD. */
function todayJerusalem(ms = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
}

/** A real calendar date: 2026-02-31 is refused. */
function isRealDate(key) {
  const d = new Date(`${key}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === key
}

function fail(req, res, event, err) {
  req.log.error({ err, event })
  return res.status(500).json({ error: 'Server error' })
}

const sameRows = (a, b) => JSON.stringify(a) === JSON.stringify(b)

router.post('/import', importLimiter, async (req, res) => {
  try {
    const rawDays = req.body?.days
    if (!Array.isArray(rawDays)) return res.status(400).json({ error: 'days is required' })
    const lines = rawDays.reduce((sum, d) => sum + (Array.isArray(d?.rows) ? d.rows.length : 0), 0)
    if (lines > MAX_LINES) return res.status(400).json({ error: 'TOO_MANY_ROWS', max: MAX_LINES })
    const parsed = dishSalesImportInputSchema.safeParse(req.body)
    if (!parsed.success) {
      req.log.info({ event: 'sales_days.import.failed', reason: 'validation' })
      return res.status(400).json({ error: 'Validation failed', issues: parsed.error.issues.map(i => ({ path: i.path.join('.'), code: i.code, message: i.message })) })
    }
    const { days } = parsed.data
    const today = todayJerusalem()
    const dates = days.map(d => d.date)
    if (new Set(dates).size !== dates.length) return res.status(400).json({ error: 'Validation failed', issues: [{ path: 'days', code: 'custom', message: 'a date repeats' }] })
    if (dates.some(d => !isRealDate(d) || d < MIN_DATE || d > today)) {
      req.log.info({ event: 'sales_days.import.failed', reason: 'bad_date' })
      return res.status(400).json({ error: 'INVALID_DATE' })
    }

    const scope = scopeFilter(req)
    const dishIds = [...new Set(days.flatMap(d => d.rows.map(r => r.menuDishId)))]
    const dishes = dishIds.length ? await col('menuDishes').find({ ...scope, _id: { $in: dishIds }, deletedAt: { $exists: false } }, { projection: { name: 1 } }).toArray() : []
    const names = new Map(dishes.map(d => [d._id, String(d.name ?? '')]))
    if (dishIds.some(id => !names.has(id))) {
      req.log.info({ event: 'sales_days.import.failed', reason: 'unknown_dish' })
      return res.status(400).json({ error: 'UNKNOWN_DISH' })
    }
    for (const d of days) if (new Set(d.rows.map(r => r.menuDishId)).size !== d.rows.length) return res.status(400).json({ error: 'Validation failed', issues: [{ path: 'days.rows', code: 'custom', message: 'a dish repeats' }] })

    const months = [...new Set(dates.map(d => d.slice(0, 7)))]
    const closed = await col('dishSalesMonths').findOne({ ...scope, month: { $in: months }, closedAt: { $exists: true } }, { projection: { _id: 1 } })
    if (closed) {
      req.log.info({ event: 'sales_days.import.failed', reason: 'month_closed' })
      return res.status(409).json({ error: 'MONTH_CLOSED' })
    }

    const sourceFileId = await linkSourceFile(req, parsed.data.sourceFileId, ['sales'])
    let saved = 0
    let unchanged = 0
    for (const day of days) {
      const result = await writeDay(req, scope, day, names, sourceFileId)
      if (result === 'bad') return res.status(400).json({ error: 'Validation failed' })
      if (result === 'same') unchanged += 1
      else saved += 1
    }
    req.log.info({ event: 'sales_days.imported', days: days.length, lines, saved, unchanged })
    res.json({ saved, unchanged })
  } catch (err) {
    fail(req, res, 'sales_days.import.failed', err)
  }
})

/** Replaces the told dishes of one day, keeps the others. Returns 'saved', 'same' or 'bad'. Retries once on the unique-index race. */
async function writeDay(req, scope, day, names, sourceFileId, retry = true) {
  const incoming = day.rows.map(r => ({
    menuDishId: r.menuDishId,
    nameSnapshot: names.get(r.menuDishId),
    sold: round2(r.sold),
    ...(r.netSales !== undefined && { netSales: round2(r.netSales) }),
    source: 'import'
  }))
  const stored = await col(TYPE).findOne({ ...scope, date: day.date })
  const told = new Set(incoming.map(r => r.menuDishId))
  const kept = (stored?.rows ?? []).filter(r => !told.has(r.menuDishId))
  const rows = [...kept, ...incoming]
  if (stored) {
    const next = { ...stored, rows }
    if (sourceFileId) next.sourceFileId = sourceFileId
    else delete next.sourceFileId
    if (sameRows(stored.rows, rows) && stored.sourceFileId === next.sourceFileId) return 'same'
    next.updatedAt = Date.now()
    const check = checkStoredDoc(TYPE, next)
    if (!check.ok) {
      req.log.warn({ event: 'sales_days.import.failed', reason: 'stored_doc', issues: check.issues.length })
      return 'bad'
    }
    await col(TYPE).updateOne({ _id: stored._id, ...scope }, {
      $set: { rows, updatedAt: next.updatedAt, ...(sourceFileId && { sourceFileId }) },
      ...(!sourceFileId && { $unset: { sourceFileId: '' } })
    })
    return 'saved'
  }
  const now = Date.now()
  const doc = stampNew(req, { _id: newId(), schemaVersion: 2, date: day.date, month: day.date.slice(0, 7), rows, createdAt: now, updatedAt: now, ...(sourceFileId && { sourceFileId }) })
  const check = checkStoredDoc(TYPE, doc)
  if (!check.ok) {
    req.log.warn({ event: 'sales_days.import.failed', reason: 'stored_doc', issues: check.issues.length })
    return 'bad'
  }
  try {
    await col(TYPE).insertOne(doc)
  } catch (err) {
    if (err?.code === 11000 && retry) return writeDay(req, scope, day, names, sourceFileId, false)
    throw err
  }
  return 'saved'
}

const monthOf = req => (typeof req.query.month === 'string' && MONTH_KEY_PATTERN.test(req.query.month) ? req.query.month : null)

// GET /api/v1/sales-days?month=YYYY-MM -> { days } (at most 31)
router.get('/', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  try {
    const days = await col(TYPE).find({ ...scopeFilter(req), month }).sort({ date: 1 }).limit(31).toArray()
    res.json({ days })
  } catch (err) {
    fail(req, res, 'sales_days.list.failed', err)
  }
})

// GET /api/v1/sales-days/month-totals?month=YYYY-MM -> { month, dishes }
router.get('/month-totals', async (req, res) => {
  const month = monthOf(req)
  if (!month) return res.status(400).json({ error: 'INVALID_MONTH' })
  try {
    const days = await col(TYPE).find({ ...scopeFilter(req), month }).limit(31).toArray()
    const totals = new Map()
    for (const day of days) {
      for (const row of day.rows ?? []) {
        const t = totals.get(row.menuDishId) ?? { menuDishId: row.menuDishId, sold: 0, netSales: 0 }
        t.sold += row.sold ?? 0
        t.netSales += row.netSales ?? 0
        totals.set(row.menuDishId, t)
      }
    }
    const dishes = [...totals.values()].map(t => ({ ...t, sold: round2(t.sold), netSales: round2(t.netSales) }))
    res.json({ month, dishes })
  } catch (err) {
    fail(req, res, 'sales_days.totals.failed', err)
  }
})

module.exports = router
