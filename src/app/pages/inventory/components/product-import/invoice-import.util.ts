import type { ApplyInvoice, InvoiceReadResult, ReviewReason } from '@services/product-import.service'
import { netCostOfVat } from '@schemas/dish-analysis/net-price'
import { isZeroRatedProduct, type VatInvoice, type VatProduct } from '@schemas/dish-analysis/purchase-vat'
import type { DealerType } from '@schemas/entities'
import { formatPct1 } from 'src/app/core/engine/rounding'
import { buildInvoiceLines, type KeptRow } from '@utils/invoice-lines.util'
import { aiCapErrorKey } from '@utils/ai-error.util'
import { normalizeProductName } from '@utils/product-name.util'

/** `matching`: the AI step has not settled this row yet, so neither `new` nor an existing status is claimed. */
export type ImportRowStatus = 'new' | 'update' | 'same' | 'matching'

/** One editable line of the preview. `id` keeps the row stable while its siblings are deleted. */
export interface PreviewRow {
  id: number
  name: string
  /** The name as the file printed it; an edit of `name` never changes it (plan 628). */
  printedName: string
  baseUnit: string
  price: number | null
  purchaseUnit: string
  purchaseQty: number | null
  category: string
  needsReview: boolean
  reviewReason?: ReviewReason
  duplicate: boolean
  /** The product the AI step linked this row to; dropped as soon as the name is edited. */
  matchedId: string | null
  /** Plan 641: the owner's pick for a row compared with another supplier's price; null = the default. */
  supplierChoice: 'update' | 'add' | null
  /** Plan 881: base units in one of the new purchase unit, as typed; null = not known yet. */
  unitAmount: number | null
  /** The owner's choice of "no VAT" for this line; null = as the invoice, the product or the category says. */
  vatZeroRated: boolean | null
}

/** Plan 890: the dictionary key that explains a row's «לבדיקה» flag; null when the row is not flagged. */
export function importFlagReason(row: Pick<PreviewRow, 'needsReview' | 'reviewReason'>): string | null {
  if (!row.needsReview) return null
  return `import_review_${row.reviewReason ?? 'ai_unsure'}`
}

export interface ImportSummary {
  created: number
  updated: number
  skipped: number
  /** Plan 881: the rows whose price was saved without a supplier. */
  noSupplier?: string[]
}

/** What a file read told us about the invoice (plan 628); the import screen holds null after a pasted list. */
export interface InvoiceState {
  source: 'photo' | 'pdf'
  header: InvoiceReadResult['header']
  supplierKey: string
  draftId: string | null
  fileId: string | null
  printed: InvoiceReadResult['printed']
  /** The supplier id the read recognised ('' when none or not in the supplier list). */
  suggestedSupplierId: string
}

const COMPANY_SUFFIX = /(^|\s)(בע"מ|בע״מ|בעמ|ltd\.?|inc\.?)(?=\s|$)/gi

/** A supplier name for comparing: quotes, company suffix and extra spaces removed. */
function supplierKey(name: string): string {
  return normalizeProductName(
    String(name ?? '')
      .replace(COMPANY_SUFFIX, ' ')
      .replace(/["'״׳]/g, '')
  )
}

/**
 * Plan 944: the one supplier whose name starts with the printed name, or the printed name starts with the supplier's
 * (company suffix and quotes ignored). Two fits, or none, give ''.
 */
export function nearSupplierId(
  printedName: string | undefined,
  suppliers: { _id: string; nameHebrew: string }[]
): string {
  const printed = supplierKey(printedName ?? '')
  if (printed.length < 3) return ''
  const fits = suppliers.filter((s) => {
    const name = supplierKey(s.nameHebrew)
    return name.length >= 3 && (name.startsWith(printed) || printed.startsWith(name))
  })
  return fits.length === 1 ? fits[0]._id : ''
}

export function isIsoDate(value: string | undefined): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function invoiceStateFrom(read: InvoiceReadResult, file: File, isSupplierKnown: boolean): InvoiceState {
  return {
    source: file.type === 'application/pdf' ? 'pdf' : 'photo',
    header: read.header ?? {},
    supplierKey: read.supplier.supplierKey,
    suggestedSupplierId: isSupplierKnown ? (read.supplier.supplierId ?? '') : '',
    draftId: read.draftId,
    fileId: read.fileId,
    printed: read.printed ?? []
  }
}

/** The `invoice` header of the apply body: empty values are left out, one line per kept row. */
export function buildApplyInvoice(
  state: InvoiceState,
  supplierName: string,
  invoiceNumber: string,
  invoiceDate: string,
  keptRows: KeptRow[],
  isCreditNote = false
): ApplyInvoice {
  const number = invoiceNumber.trim()
  const { header } = state
  return {
    supplierName,
    ...(header.supplierTaxId ? { supplierTaxId: header.supplierTaxId } : {}),
    ...(number ? { invoiceNumber: number } : {}),
    ...(invoiceDate ? { invoiceDate } : {}),
    ...(typeof header.vatIncluded === 'boolean' ? { vatIncluded: header.vatIncluded } : {}),
    ...(isCreditNote ? { isCreditNote } : {}),
    ...(typeof header.total === 'number' ? { total: header.total } : {}),
    ...(typeof header.vatAmount === 'number' ? { vatAmount: header.vatAmount } : {}),
    source: state.source,
    ...(state.fileId ? { fileId: state.fileId } : {}),
    ...(state.draftId ? { draftId: state.draftId } : {}),
    supplierKey: state.supplierKey,
    lines: withMinusSigns(buildInvoiceLines(keptRows, state.printed), state.printed)
  }
}

/** The printed line a preview row came from: same normalised name, the last one wins. */
export function printedLineOf(
  printed: InvoiceReadResult['printed'],
  name: string
): InvoiceReadResult['printed'][number] | null {
  const key = normalizeProductName(name)
  return [...printed].reverse().find((line) => normalizeProductName(line.name) === key) ?? null
}

/** Plan 881: `buildInvoiceLines` keeps numbers above 0; a credit's negative numbers are put back as printed. */
function withMinusSigns(lines: ApplyInvoice['lines'], printed: InvoiceReadResult['printed']): ApplyInvoice['lines'] {
  return lines.map((line) => {
    const source = printedLineOf(printed, line.printedName)
    const out = { ...line }
    for (const key of ['quantity', 'unitPrice', 'lineTotal'] as const) {
      const value = source?.[key]
      if (typeof value === 'number' && value < 0) out[key] = value
    }
    return out
  })
}

/** The message key for a failed read: a pasted list or a file. */
export function importErrorKey(fromFile: boolean, status: number, code: string, reason: string): string {
  // Plan 736: the monthly cap and the user's own AI allowance read through the shared helper first.
  const capKey = aiCapErrorKey({ status, error: { error: code, code } })
  if (capKey) return capKey
  if (status === 429 || code.includes('daily_limit_reached')) return 'ai_daily_limit_reached_all'
  if (!fromFile) return 'import_ai_failed'
  if (reason === 'FILE_TOO_LARGE' || code === 'FILE_TOO_LARGE' || status === 413) return 'import_file_too_big'
  if (reason === 'FILE_TYPE_UNSUPPORTED' || code === 'UNSUPPORTED_FILE_TYPE') return 'import_file_unsupported'
  return 'import_file_failed'
}

/** `+6.0%` / `-4.0%`. */
export function changeText(pct: number): string {
  return `${pct > 0 ? '+' : ''}${formatPct1(pct)}`
}

/** A typed price or quantity as a number above 0 (a comma counts as the decimal point), else null. */
export function positiveNumber(value: string | number | null): number | null {
  const n =
    typeof value === 'number'
      ? value
      : Number(
          String(value ?? '')
            .trim()
            .replace(',', '.')
        )
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Is a row bought with no VAT: the owner's choice, else its product or its own category. */
export function isRowZeroRated(
  row: Pick<PreviewRow, 'vatZeroRated' | 'category' | 'name'>,
  product: VatProduct | null | undefined
): boolean {
  return row.vatZeroRated ?? isZeroRatedProduct(product ?? { categories: [row.category], nameHebrew: row.name })
}

/** The invoice as the VAT rule reads it: its printed totals, and each kept row's line with the mark it will be saved with. */
export function vatInvoiceOf(state: InvoiceState, rows: { row: PreviewRow; isZeroRated: boolean }[]): VatInvoice {
  const lines = withMinusSigns(
    buildInvoiceLines(
      rows.map(({ row }) => row),
      state.printed
    ),
    state.printed
  )
  const { vatIncluded, vatAmount, total } = state.header
  return {
    vatIncluded,
    vatAmount,
    total,
    lines: lines.map((line, i) => ({ ...line, vatZeroRated: vatMarkOf(rows[i].row, rows[i].isZeroRated) }))
  }
}

/** The mark a row's line is saved with; undefined = it carries VAT and the owner did not say so. */
export function vatMarkOf(row: Pick<PreviewRow, 'vatZeroRated'>, isZeroRated: boolean): boolean | undefined {
  return isZeroRated || row.vatZeroRated === false ? isZeroRated : undefined
}

/** Plan 844: the price to save for a printed price: without VAT when the invoice says prices include it (an exempt dealer keeps the gross). */
export function priceToSave(
  price: number,
  vatIncluded: boolean | undefined,
  vatRatePct: number,
  dealerType: DealerType
): number {
  return vatIncluded === true ? netCostOfVat(price, vatRatePct, dealerType) : price
}

/** Plan 844: true when the saved price differs from the printed one because VAT was taken off. */
export function isVatNetted(vatIncluded: boolean | undefined, dealerType: DealerType): boolean {
  return vatIncluded === true && dealerType !== 'patur'
}
