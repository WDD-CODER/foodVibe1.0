'use strict'
/**
 * Plan 965 - the run-4 check data: an invoice and a credit note of the current month for the catering business, and an
 * open month with one invoice holding a line flagged for review for the restaurant business. Pure: returns whole
 * documents, reads and writes no database, takes `now` as a parameter. Every id is fixed per month (`r4_*`).
 */

const { jerusalemDate } = require('../../middleware/usage')

const CATERING_SUPPLIER_NAME = 'ספק הדגמה — קייטרינג'
const RESTAURANT_SUPPLIER_NAME = 'ספק הדגמה — מסעדה'
const PLAN_DEFAULTS = {
  targets: { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 },
  vatRatePct: 18,
  dealerType: 'murshe',
}

/** `YYYY-MM` of `now` in Israel. */
const currentMonth = now => jerusalemDate(now).slice(0, 7)

/** The month after `month` (`YYYY-MM`). */
function nextMonth(month) {
  const [y, m] = month.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

const stampOf = (now, businessId, userId) => ({ schemaVersion: 2, businessId, createdBy: userId, createdAt: now, updatedAt: now })

/** `supplier` is the stored supplier of the business, or null: then only the fallback name is written. */
const supplierOf = (supplier, fallback) =>
  supplier ? { supplierId: supplier._id, supplierName: supplier.nameHebrew } : { supplierName: fallback }

/** A line that changes no price and no product. */
const line = (printedName, quantity, unit, unitPrice, extra) => ({
  printedName, quantity, unit, unitPrice, lineTotal: quantity * unitPrice, price: null, needsReview: false, result: 'no_price', ...extra,
})

/** The invoice and the credit note of the current month: 118.00 VAT included, and the same amount back. */
function buildCateringDocs({ now, businessId, userId, supplier }) {
  const month = currentMonth(now)
  const shared = {
    ...stampOf(now, businessId, userId), ...supplierOf(supplier, CATERING_SUPPLIER_NAME),
    invoiceDate: `${month}-01`, vatIncluded: true, source: 'text',
  }
  return [
    {
      _id: `r4_cat_invoice_${month}`, ...shared, invoiceNumber: 'R4-INV-1', total: 118, vatAmount: 18,
      lines: [line('ירקות טריים', 1, 'unit', 118)],
    },
    {
      _id: `r4_cat_credit_${month}`, ...shared, invoiceNumber: 'R4-CR-1', isCreditNote: true, total: -118, vatAmount: -18,
      lines: [line('ירקות טריים', -1, 'unit', 118)],
    },
  ]
}

/** An open month; targets, VAT rate and dealer type come from `latestPlan` (the business's latest month) when there is one. */
function buildMonthPlan({ now, businessId, userId, month, latestPlan }) {
  const from = latestPlan ?? PLAN_DEFAULTS
  return {
    _id: `r4_rest_month_${businessId}_${month}`, ...stampOf(now, businessId, userId), month, status: 'open',
    targets: { ...from.targets }, vatRatePct: from.vatRatePct, dealerType: from.dealerType,
    revenue: { plan: null, actual: null },
  }
}

/** One invoice of the 2nd of `month`: an 85.00 line waiting for review and an approved 120.00 line. */
function buildRestaurantInvoice({ now, businessId, userId, supplier, month }) {
  return {
    _id: `r4_rest_invoice_${month}`, ...stampOf(now, businessId, userId), ...supplierOf(supplier, RESTAURANT_SUPPLIER_NAME),
    invoiceNumber: 'R4-NR-1', invoiceDate: `${month}-02`, vatIncluded: false, source: 'text',
    lines: [
      line('שמן זית כתית', 2, 'kg', 42.5, { needsReview: true, result: 'unit_pending' }),
      line('לימון', 4, 'kg', 30),
    ],
  }
}

module.exports = { currentMonth, nextMonth, buildCateringDocs, buildMonthPlan, buildRestaurantInvoice }
