'use strict'
/**
 * Plan 868: adds up the approved invoices of one month (the purchases box of the monthly plan). Pure: the route reads
 * the invoices and calls this. An invoice counts by its own `invoiceDate` (never the day it was saved); a line with no
 * amount or flagged `needsReview` is left out and counted. VAT follows the month's dealer type: a murshe business
 * counts net, a patur business counts gross.
 */

const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100

function lineAmount(line) {
  if (typeof line.lineTotal === 'number') return line.lineTotal
  if (typeof line.quantity === 'number' && typeof line.unitPrice === 'number') return line.quantity * line.unitPrice
  return null
}

/** The invoice amount as the month counts it. */
function netOfVat(sum, invoice, dealerType, vatRatePct) {
  const factor = 1 + vatRatePct / 100
  if (dealerType === 'patur') return invoice.vatIncluded === true ? sum : sum * factor
  return invoice.vatIncluded === true ? sum / factor : sum
}

/** Plan 924: at most this many lines are named; `unfinished` still counts them all. */
const UNFINISHED_LINES_MAX = 20

/** Is the invoice dated inside the month? */
const isInMonth = (invoice, month) =>
  !!invoice.invoiceDate && invoice.invoiceDate >= `${month}-01` && invoice.invoiceDate <= `${month}-31`

/** Plan 924: a line the owner can close by confirming its price: flagged for review, with an amount. */
const isClosableLine = line => !!line && line.needsReview === true && lineAmount(line) !== null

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
    let sum = 0
    for (const [index, line] of (invoice.lines ?? []).entries()) {
      const amount = lineAmount(line)
      if (amount === null || line.needsReview) {
        unfinished++
        if (unfinishedLines.length < UNFINISHED_LINES_MAX) {
          unfinishedLines.push({
            invoiceId: invoice._id,
            invoiceNumber: invoice.invoiceNumber ?? null,
            supplierName: invoice.supplierName,
            printedName: line.printedName,
            amount: amount === null ? null : round2(netOfVat(amount, invoice, dealerType, vatRatePct)),
            line: index
          })
        }
        continue
      }
      sum += amount
      lines++
    }
    counted++
    total += round2(netOfVat(sum, invoice, dealerType, vatRatePct))
  }
  return { total: round2(total), invoices: counted, lines, undated, unfinished, unfinishedLines }
}

module.exports = { monthPurchases, isInMonth, isClosableLine }
