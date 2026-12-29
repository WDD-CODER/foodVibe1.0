import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 615 (C-INVOICE): an invoice the owner approved. Written only by `product-import/apply` (plan 625). */
export const INVOICE_SOURCES = ['photo', 'pdf', 'text'] as const
export const INVOICE_LINE_RESULTS = ['created', 'updated', 'same_price', 'no_price', 'invalid', 'duplicate', 'unit_mismatch', 'unit_pending'] as const
export const INVOICE_LINES_MAX = 200

/** Plan 923: a day that exists, in the years the typed date box accepts (1900-2999). */
function isRealDay(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return false
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
}
const invoiceDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay)

export const invoiceLineSchema = z.strictObject({
  printedName: z.string().min(1).max(200),
  quantity: z.number().optional(),
  unit: z.string().max(40).optional(),
  unitPrice: z.number().optional(),
  lineTotal: z.number().optional(),
  price: z.number().nullable(),
  needsReview: z.boolean(),
  /** true = bought with no VAT (fresh produce); absent = the line carries VAT; false = the owner said it does. */
  vatZeroRated: z.boolean().optional(),
  productId: z.string().optional(),
  /** Plan 641: the supplier whose price this line changed (the target supplier when the owner chose to update it). */
  supplierId: z.string().optional(),
  result: z.enum(INVOICE_LINE_RESULTS)
})

export const invoiceSchema = z.strictObject({
  ...baseDocShape,
  supplierId: z.string().optional(),
  supplierName: z.string().min(1).max(200),
  supplierTaxId: z.string().regex(/^\d{9}$/).optional(),
  invoiceNumber: z.string().max(40).optional(),
  invoiceDate: invoiceDateSchema.optional(),
  vatIncluded: z.boolean().optional(),
  /** Plan 921: the business VAT rate this invoice was made with; missing on older ones until the rate changes. */
  vatRatePct: z.number().min(0).max(100).optional(),
  /** Plan 881: a credit / return note, and the totals the reader found (negative on a credit). */
  isCreditNote: z.boolean().optional(),
  total: z.number().optional(),
  vatAmount: z.number().optional(),
  source: z.enum(INVOICE_SOURCES),
  fileId: z.string().optional(),
  draftId: z.string().optional(),
  supplierKey: z.string().max(260).optional(),
  lines: z.array(invoiceLineSchema).max(INVOICE_LINES_MAX)
})
export type Invoice = z.infer<typeof invoiceSchema>

/** Plan 625: `supplierKey` format — a tax id, a phone or a normalised name (plan 627 shares it between businesses). */
export const SUPPLIER_KEY_PATTERN = /^(tax:\d{9}|phone:\d{9}|name:.{1,200})$/

/** Plan 625: the optional `invoice` header of `POST /api/v1/product-import/apply`. `row` = index into `rows`. */
export const invoiceApplyInputSchema = z.strictObject({
  supplierName: z.string().trim().min(1).max(200),
  supplierTaxId: z.string().regex(/^\d{9}$/).optional(),
  invoiceNumber: z.string().trim().min(1).max(40).optional(),
  invoiceDate: invoiceDateSchema.optional(),
  vatIncluded: z.boolean().optional(),
  isCreditNote: z.boolean().optional(),
  total: z.number().optional(),
  vatAmount: z.number().optional(),
  source: z.enum(INVOICE_SOURCES),
  fileId: z.string().min(1).max(64).optional(),
  draftId: z.string().min(1).max(64).optional(),
  supplierKey: z.string().regex(SUPPLIER_KEY_PATTERN).optional(),
  lines: z.array(z.strictObject({
    printedName: z.string().trim().min(1).max(200),
    // Plan 881: a credit note prints negative numbers.
    quantity: z.number().optional(),
    unit: z.string().max(40).optional(),
    unitPrice: z.number().optional(),
    lineTotal: z.number().optional(),
    needsReview: z.boolean(),
    row: z.number().int().min(0)
  })).min(1).max(INVOICE_LINES_MAX)
})
export type InvoiceApplyInput = z.infer<typeof invoiceApplyInputSchema>
