import type { Invoice } from '@schemas/entities'
import { downloadCsv, toCsv, type CsvColumn } from './csv.util'

/** Plan 865: scanned supplier invoices as balanced journal entries in one generic CSV (see docs/finance/accounting-export-format.md). */

export type AccountRole = 'purchases' | 'input_vat' | 'supplier'

export interface JournalRow {
  entryNo: number
  date: string
  documentNo: string
  supplierName: string
  supplierTaxId: string
  role: AccountRole
  code: string
  /** Debit and credit in agorot (integers); the file writes them with two decimals. */
  debitAgorot: number
  creditAgorot: number
  description: string
}

export interface JournalCodes {
  purchases: string
  inputVat: string
  supplier: string
}

export interface JournalOptions {
  fromDate: string
  toDate: string
  vatRatePct: number
  dealerType: string
  codes: JournalCodes
}

/** Why an invoice needs a look: its VAT mode or its date was assumed. */
export type CheckReason = 'vat' | 'date'

/** The three amounts of an invoice or of the period, in agorot; a credit note's are negative. */
export interface JournalAmounts {
  purchasesAgorot: number
  vatAgorot: number
  creditAgorot: number
}

/** One invoice of the file, as the export dialog lists it (plan 922). */
export interface JournalInvoice extends JournalAmounts {
  id: string
  day: string
  documentNo: string
  supplierName: string
  reasons: CheckReason[]
}

export interface JournalCounts {
  /** Invoices written to the file. */
  invoices: number
  entries: number
  /** Invoices in the period with no line that has an amount. */
  left: number
  /** Invoices in the file whose VAT mode or date was assumed. */
  check: number
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

/** The day (`YYYY-MM-DD`) of a moment in Israel time. */
function israelDay(ms: number): string {
  return DAY_FORMAT.format(new Date(ms))
}

/** Sum of the line amounts in agorot, or null when no line has an amount. */
function linesTotalAgorot(invoice: Invoice): number | null {
  let total = 0
  let found = false
  for (const line of invoice.lines) {
    let amount: number | undefined
    if (typeof line.lineTotal === 'number') amount = line.lineTotal
    else if (typeof line.quantity === 'number' && typeof line.unitPrice === 'number')
      amount = line.quantity * line.unitPrice
    if (amount === undefined || !Number.isFinite(amount)) continue
    total += Math.round(amount * 100)
    found = true
  }
  return found ? total : null
}

/** `12345` to `123.45`. */
function formatMoney(agorot: number): string {
  const sign = agorot < 0 ? '-' : ''
  const abs = Math.abs(agorot)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

export function buildJournalRows(
  invoices: readonly Invoice[],
  options: JournalOptions
): { rows: JournalRow[]; counts: JournalCounts; invoices: JournalInvoice[]; totals: JournalAmounts } {
  const listed: JournalInvoice[] = []
  const totals: JournalAmounts = { purchasesAgorot: 0, vatAgorot: 0, creditAgorot: 0 }
  const counts: JournalCounts = { invoices: 0, entries: 0, left: 0, check: 0 }
  const dated = invoices
    .map((invoice) => ({ invoice, day: invoice.invoiceDate ?? israelDay(invoice.createdAt) }))
    .filter((x) => x.day >= options.fromDate && x.day <= options.toDate)
    .sort((a, b) => a.day.localeCompare(b.day) || a.invoice.createdAt - b.invoice.createdAt)
  const isPatur = options.dealerType === 'patur'
  const rows: JournalRow[] = []
  for (const { invoice, day } of dated) {
    const rawSum = linesTotalAgorot(invoice)
    if (rawSum === null) {
      counts.left++
      continue
    }
    // Plan 921: an invoice keeps the rate it was made with; one without a stored rate uses the business rate.
    const rate = invoice.vatRatePct ?? options.vatRatePct
    const isCredit = invoice.isCreditNote === true
    // A credit note is booked by the absolute value of its lines, on the opposite sides.
    const sum = isCredit ? Math.abs(rawSum) : rawSum
    let net: number
    let gross: number
    if (invoice.vatIncluded === true) {
      gross = sum
      net = Math.round(sum / (1 + rate / 100))
    } else {
      net = sum
      gross = sum + Math.round((sum * rate) / 100)
    }
    const reasons: CheckReason[] = []
    if (invoice.vatIncluded === undefined) reasons.push('vat')
    if (invoice.invoiceDate === undefined) reasons.push('date')
    if (reasons.length) counts.check++
    counts.invoices++
    counts.entries++
    const entryNo = counts.entries
    const documentNo = invoice.invoiceNumber ?? ''
    const base = {
      entryNo,
      date: day,
      documentNo,
      supplierName: invoice.supplierName,
      supplierTaxId: invoice.supplierTaxId ?? '',
      description: `${invoice.supplierName} ${documentNo}`.trim()
    }
    const vat = gross - net
    const side = (amount: number, onDebit: boolean) =>
      onDebit ? { debitAgorot: amount, creditAgorot: 0 } : { debitAgorot: 0, creditAgorot: amount }
    rows.push({
      ...base,
      role: 'purchases',
      code: options.codes.purchases,
      ...side(isPatur ? gross : net, !isCredit)
    })
    if (!isPatur && vat !== 0) {
      rows.push({ ...base, role: 'input_vat', code: options.codes.inputVat, ...side(vat, !isCredit) })
    }
    rows.push({ ...base, role: 'supplier', code: options.codes.supplier, ...side(gross, isCredit) })

    const sign = isCredit ? -1 : 1
    const amounts: JournalAmounts = {
      purchasesAgorot: sign * (isPatur ? gross : net),
      vatAgorot: isPatur ? 0 : sign * vat,
      creditAgorot: sign * gross
    }
    totals.purchasesAgorot += amounts.purchasesAgorot
    totals.vatAgorot += amounts.vatAgorot
    totals.creditAgorot += amounts.creditAgorot
    listed.push({ id: invoice._id, day, documentNo, supplierName: invoice.supplierName, reasons, ...amounts })
  }
  return { rows, counts, invoices: listed, totals }
}

export const JOURNAL_COLUMNS: CsvColumn<JournalRow>[] = [
  { header: 'EntryNo', value: (r) => r.entryNo },
  { header: 'Date', value: (r) => r.date },
  { header: 'DocumentNo', value: (r) => r.documentNo },
  { header: 'SupplierName', value: (r) => r.supplierName },
  { header: 'SupplierTaxId', value: (r) => r.supplierTaxId },
  { header: 'AccountRole', value: (r) => r.role },
  { header: 'AccountCode', value: (r) => r.code },
  { header: 'Debit', value: (r) => formatMoney(r.debitAgorot) },
  { header: 'Credit', value: (r) => formatMoney(r.creditAgorot) },
  { header: 'Description', value: (r) => r.description }
]

/** The file text (BOM, `\r\n`) for the rows. */
export function journalCsv(rows: JournalRow[]): string {
  return toCsv(JOURNAL_COLUMNS, rows)
}

/** Saves the rows as `accounting-export-<from>-<to>.csv`. */
export function exportToFile(rows: JournalRow[], fromDate: string, toDate: string): void {
  downloadCsv(journalCsv(rows), `accounting-export-${fromDate}-${toDate}.csv`)
}
