'use strict'
/**
 * Plan 868: adds up the approved invoices of one month (the purchases box of the monthly plan). Pure: the route reads
 * the invoices and calls this. An invoice counts by its own `invoiceDate` (never the day it was saved); a line with no
 * amount or flagged `needsReview` is left out and counted. VAT follows the month's dealer type: a murshe business
 * counts net, a patur business counts gross. The VAT of each line and the sign of a credit note come from the same rule
 * as the accountant file (`purchase-vat`), so the two agree.
 */

const { invoiceVatRule, lineAgorot, splitLines } = require('../generated/schemas/dish-analysis/purchase-vat')

/** These lines of the invoice as the month counts them, in agorot: a credit note is below 0. */
function countedAgorot(lines, rule, dealerType) {
  const { netAgorot, grossAgorot } = splitLines(lines, rule)
  return dealerType === 'patur' ? grossAgorot : netAgorot
}

/** Plan 924: at most this many lines are named; `unfinished` still counts them all. */
const UNFINISHED_LINES_MAX = 20

/** Is the invoice dated inside the month? */
const isInMonth = (invoice, month) =>
  !!invoice.invoiceDate && invoice.invoiceDate >= `${month}-01` && invoice.invoiceDate <= `${month}-31`

/** Plan 924: a line the owner can close by confirming its price: flagged for review, with an amount. */
const isClosableLine = line => !!line && line.needsReview === true && lineAgorot(line) !== null

/**
 * Plan 924: `unfinishedLines` names the lines left out. `amount` is what closing the line adds to the total (the same
 * VAT rule), or null when the line has no amount and so cannot be closed.
 * @returns {{ total: number, invoices: number, lines: number, undated: number, unfinished: number,
 *   unfinishedLines: { invoiceId: string, invoiceNumber: string | null, supplierName: string, printedName: string, amount: number | null, line: number }[] }}
 */
function monthPurchases(invoices, month, dealerType, vatRatePct) {
  const unfinishedLines = []
  let total = 0
  let counted = 0
  let lines = 0
  let undated = 0
  let unfinished = 0
  for (const invoice of invoices) {
    if (!invoice.invoiceDate) {
      undated++
      continue
    }
    if (!isInMonth(invoice, month)) continue
    const rule = invoiceVatRule(invoice, vatRatePct)
    const kept = []
    for (const [index, line] of (invoice.lines ?? []).entries()) {
      const hasAmount = lineAgorot(line) !== null
      if (!hasAmount || line.needsReview) {
        unfinished++
        if (unfinishedLines.length < UNFINISHED_LINES_MAX) {
          unfinishedLines.push({
            invoiceId: invoice._id,
            invoiceNumber: invoice.invoiceNumber ?? null,
            supplierName: invoice.supplierName,
            printedName: line.printedName,
            amount: hasAmount ? countedAgorot([line], rule, dealerType) / 100 : null,
            line: index
          })
        }
        continue
      }
      kept.push(line)
      lines++
    }
    counted++
    total += countedAgorot(kept, rule, dealerType)
  }
  return { total: total / 100, invoices: counted, lines, undated, unfinished, unfinishedLines }
}

module.exports = { monthPurchases, isInMonth, isClosableLine }
