'use strict'
/** Plan 842: the owner's usage report — what one business did in a period (counts only, never any cost). */
const { jerusalemDate } = require('../middleware/usage')
const { aggregateAiUsage } = require('./ai-usage')

const MAX_DAYS = 366
const DAY_MS = 86400000
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

class BadRangeError extends Error {
  constructor() {
    super('BAD_RANGE')
    this.code = 'BAD_RANGE'
  }
}

/** Epoch ms (UTC midnight) of a real `YYYY-MM-DD` calendar date, or null. */
function dayNumber(text) {
  if (typeof text !== 'string' || !DATE_RE.test(text)) return null
  const ms = Date.parse(`${text}T00:00:00Z`)
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text) return null
  return ms
}

/** Validated `{ from, to, days }`; both missing = the last 30 days ending today (Israel). Throws BadRangeError. */
function resolveRange(from, to, now = Date.now()) {
  const missingFrom = from === undefined || from === ''
  const missingTo = to === undefined || to === ''
  if (missingFrom && missingTo) {
    const today = jerusalemDate(now)
    const start = new Date(dayNumber(today) - 29 * DAY_MS).toISOString().slice(0, 10)
    return { from: start, to: today, days: 30 }
  }
  if (missingFrom || missingTo) throw new BadRangeError()
  const a = dayNumber(from)
  const b = dayNumber(to)
  if (a === null || b === null || a > b) throw new BadRangeError()
  const days = Math.round((b - a) / DAY_MS) + 1
  if (days > MAX_DAYS) throw new BadRangeError()
  return { from, to, days }
}

const emptyKind = () => ({ calls: 0, failedCalls: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0 })

function sumKind(rows) {
  const out = emptyKind()
  for (const r of rows) {
    out.calls += r.calls - r.failedCalls
    out.failedCalls += r.failedCalls
    out.inputTokens += r.inputTokens
    out.outputTokens += r.outputTokens
    out.totalTokens += r.totalTokens
  }
  return out
}

/** The report of one business for [from, to] (Israel dates, inclusive). No money field is ever copied. */
async function buildUsageReport(db, { businessId, from, to }) {
  const range = resolveRange(from, to)
  const [usage, regular, scans] = await Promise.all([
    db.collection('usageDays').aggregate([
      { $match: { businessId, date: { $gte: range.from, $lte: range.to } } },
      { $group: { _id: null, writes: { $sum: '$writeCount' }, dates: { $addToSet: '$date' }, users: { $addToSet: '$userId' } } },
    ]).toArray(),
    aggregateAiUsage(db, { from: range.from, to: range.to, groupBy: 'month', businessId, kind: 'regular' }),
    aggregateAiUsage(db, { from: range.from, to: range.to, groupBy: 'month', businessId, kind: 'scan' }),
  ])
  const u = usage[0]
  const byMonth = new Map()
  const slot = key => {
    if (!byMonth.has(key)) byMonth.set(key, { month: key, regularCalls: 0, scans: 0, totalTokens: 0 })
    return byMonth.get(key)
  }
  for (const r of regular.rows) {
    const m = slot(r.key)
    m.regularCalls += r.calls - r.failedCalls
    m.totalTokens += r.totalTokens
  }
  for (const r of scans.rows) {
    const m = slot(r.key)
    m.scans += r.calls - r.failedCalls
    m.totalTokens += r.totalTokens
  }
  const regularSum = sumKind(regular.rows)
  const scanSum = sumKind(scans.rows)
  return {
    from: range.from,
    to: range.to,
    days: range.days,
    actions: { writes: u?.writes ?? 0, activeDays: u?.dates.length ?? 0, activePeople: u?.users.length ?? 0 },
    ai: { regular: regularSum, scans: scanSum, totalTokens: regularSum.totalTokens + scanSum.totalTokens },
    months: [...byMonth.values()].sort((a, b) => (a.month < b.month ? -1 : 1)),
  }
}

module.exports = { buildUsageReport, resolveRange, BadRangeError }
