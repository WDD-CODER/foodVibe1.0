'use strict'
/**
 * Plan 844: one priceHistory row for every supplier price a hand-typed product save created or changed.
 * Never throws: a failure is logged (counts only) and the product save is unaffected.
 */
const { newId } = require('../utils/id')
const { checkStoredDoc } = require('../middleware/validate')
const { changePct } = require('../utils/invoice-trail')
const { priceInProductUnit } = require('../generated/schemas/units/price-unit')

/** Pure: the history entries (without ids) for the supplier sources whose price is new or changed. */
function manualPriceEntries(before, after) {
  const prev = new Map()
  for (const s of Array.isArray(before?.sources) ? before.sources : []) {
    if (s && typeof s.supplierId === 'string') prev.set(s.supplierId, s.price)
  }
  const unitChanged =
    typeof before?.baseUnit === 'string' && typeof after?.baseUnit === 'string' && before.baseUnit !== after.baseUnit
  const entries = []
  for (const s of Array.isArray(after?.sources) ? after.sources : []) {
    if (!s || typeof s.supplierId !== 'string' || typeof s.price !== 'number' || !(s.price > 0)) continue
    let old = prev.get(s.supplierId)
    if (unitChanged && typeof old === 'number') {
      // Plan 929: the stored price was per the old base unit; compare in the new one (null across families).
      old = priceInProductUnit(old, before.baseUnit, after.baseUnit) ?? undefined
    }
    if (typeof old === 'number' && Math.abs(old - s.price) < 1e-9) continue
    const entry = { productId: after._id, supplierId: s.supplierId, price: s.price }
    const pct = changePct(old, s.price)
    if (pct !== undefined) {
      entry.prevPrice = old
      entry.changePct = pct
    }
    entries.push(entry)
  }
  return entries
}

async function recordManualPrices(db, { businessId, userId, before, after, log }) {
  try {
    const now = Date.now()
    const rows = []
    for (const entry of manualPriceEntries(before, after)) {
      const row = { _id: newId(), businessId, ...entry, at: now, by: userId, source: 'manual' }
      if (checkStoredDoc('priceHistory', row).ok) rows.push(row)
    }
    if (rows.length) await db.collection('priceHistory').insertMany(rows, { ordered: false })
    return rows.length
  } catch (err) {
    // Ids and counts only: the driver error carries the rows (prices), so it is not logged whole.
    try { log?.error({ event: 'price_history.manual.failed', productId: after?._id, count: manualPriceEntries(before, after).length, code: err?.code }) } catch { /* logging must not throw */ }
    return 0
  }
}

module.exports = { recordManualPrices, manualPriceEntries }
