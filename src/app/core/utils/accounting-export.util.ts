import { invoiceVatRule, lineAgorot, splitLines } from '@schemas/dish-analysis/purchase-vat'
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
  /** Is the line's product bought with no VAT; an unmarked line of such a product is listed to check. */
  isFreshLine?: (line: Invoice['lines'][number]) => boolean
}

/**
 * Why an invoice needs a look: its VAT mode or its date was assumed; no VAT is printed though some lines carry it
 * (`no_vat`); a VAT of 0 is printed over goods that usually carry it (`zero_vat`); an older invoice counts VAT on fresh
 * produce (`fresh`).
 */
export type CheckReason = 'vat' | 'date' | 'no_vat' | 'zero_vat' | 'fresh'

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

/** `12345` to `123.45`. */
function formatMoney(agorot: number): string {
  const sign = agorot < 0 ? '-' : ''
  const abs = Math.abs(agorot)
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * An older invoice has no marks: some of its lines are products bought with no VAT (fresh produce) and still count VAT.
 * The numbers stay; the owner is told. Not when the printed total holds that VAT, or when it changes nothing.
 */
function isFreshUnmarked(invoice: Invoice, options: JournalOptions, now: { net: number; gross: number }): boolean {
  const { isFreshLine } = options
  if (!isFreshLine) return false
  const lines = invoice.lines.map((line) =>
    line.vatZeroRated === undefined && isFreshLine(line) ? { ...line, vatZeroRated: true } : line
  )
  const marked = splitLines(lines, invoiceVatRule({ ...invoice, lines }, options.vatRatePct))
  // One agora may come from rounding alone.
  if (Math.abs(marked.grossAgorot - now.gross) > 1) {
    const printed = invoice.total === undefined ? null : Math.abs(invoice.total * 100)
    return printed === null || Math.abs(printed - Math.abs(now.gross)) > 100
  }
  return options.dealerType !== 'patur' && Math.abs(marked.netAgorot - now.net) > 1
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
    if (invoice.lines.every((line) => lineAgorot(line) === null)) {
      counts.left++
      continue
    }
    // Plan 921: an invoice keeps the rate it was made with; one without a stored rate uses the business rate.
    const rule = invoiceVatRule(invoice, options.vatRatePct)
    const { netAgorot, grossAgorot } = splitLines(invoice.lines, rule)
    const isCredit = invoice.isCreditNote === true
    // A credit note is booked by the absolute value of its lines, on the opposite sides.
    const net = isCredit ? Math.abs(netAgorot) : netAgorot
    const gross = isCredit ? Math.abs(grossAgorot) : grossAgorot
    const reasons: CheckReason[] = []
    if (rule.doubt) reasons.push(rule.doubt)
    // Goods with no VAT cost the same whether the prices include it or not.
    else if (invoice.vatIncluded === undefined && !rule.isIncluded && gross !== net) reasons.push('vat')
    if (!rule.doubt && isFreshUnmarked(invoice, options, { net: netAgorot, gross: grossAgorot })) reasons.push('fresh')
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
