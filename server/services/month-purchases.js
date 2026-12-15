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

/** @returns {{ total: number, invoices: number, lines: number, undated: number, unfinished: number }} */
function monthPurchases(invoices, month, dealerType, vatRatePct) {
  const from = `${month}-01`
  const to = `${month}-31`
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
    if (invoice.invoiceDate < from || invoice.invoiceDate > to) continue
    let sum = 0
    for (const line of invoice.lines ?? []) {
      const amount = lineAmount(line)
      if (amount === null || line.needsReview) {
        unfinished++
        continue
      }
      sum += amount
      lines++
    }
    counted++
    total += round2(netOfVat(sum, invoice, dealerType, vatRatePct))
  }
  return { total: round2(total), invoices: counted, lines, undated, unfinished }
}

module.exports = { monthPurchases }
