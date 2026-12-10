import type { Product } from '@models/product.model'
import type { MetadataRegistryService } from '@services/metadata-registry.service'
import type { ApplyInvoice, ApplyRow, ImportRow, InvoiceReadResult } from '@services/product-import.service'
import { netCostOfVat } from '@schemas/dish-analysis/net-price'
import type { DealerType } from '@schemas/entities'
import { priceInProductUnit } from '@schemas/units/price-unit'
import { chooseSupplier } from 'src/app/core/engine/supplier-choice'
import { formatMoney, formatPct1 } from 'src/app/core/engine/rounding'
import { buildInvoiceLines, type KeptRow } from '@utils/invoice-lines.util'
import { aiCapErrorKey } from '@utils/ai-error.util'
import { normalizeProductName } from '@utils/product-name.util'
import { isBigPriceChange, isPriceRiseAlert, previousPriceOf, priceChangePct } from '@utils/price-change.util'
import { registerDraftMetadata, resolveDraftMetadata } from '../../services/ai-draft-metadata.util'
import { knownUnitAmount } from './pending-units.util'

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
  duplicate: boolean
  /** The product the AI step linked this row to; dropped as soon as the name is edited. */
  matchedId: string | null
  /** Plan 641: the owner's pick for a row compared with another supplier's price; null = the default. */
  supplierChoice: 'update' | 'add' | null
  /** Plan 881: base units in one of the new purchase unit, as typed; null = not known yet. */
  unitAmount: number | null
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

/** Plan 891: one invoice's review — what the single review keeps in its signals, as one object a batch entry owns. */
export interface InvoiceReview {
  rows: PreviewRow[]
  supplierId: string
  invoiceDate: string
  invoiceNumber: string
  /** Starts as the reader saw it; the owner can change it (plan 881). */
  isCreditNote: boolean
  invoice: InvoiceState
  truncated: boolean
}

/** A read row as an editable preview row with the given id. */
export function toPreviewRow(row: ImportRow, id: number): PreviewRow {
  return {
    id,
    name: row.name,
    printedName: row.name,
    baseUnit: row.baseUnit,
    price: row.price,
    purchaseUnit: row.purchaseUnit ?? '',
    purchaseQty: row.purchaseQty,
    category: row.category ?? '',
    needsReview: row.needsReview,
    duplicate: row.duplicate,
    matchedId: null,
    supplierChoice: null,
    unitAmount: null
  }
}

/** The review a file read starts with: the supplier the read recognised, the printed date and number. */
export function reviewFromRead(
  read: InvoiceReadResult,
  file: File,
  isSupplierKnown: boolean,
  nextRowId: () => number
): InvoiceReview {
  const invoice = invoiceStateFrom(read, file, isSupplierKnown)
  return {
    rows: read.rows.map((row) => toPreviewRow(row, nextRowId())),
    supplierId: invoice.suggestedSupplierId,
    invoiceDate: isIsoDate(read.header?.invoiceDate) ? read.header.invoiceDate! : '',
    invoiceNumber: (read.header?.invoiceNumber ?? '').slice(0, 40),
    isCreditNote: read.header?.isCreditNote === true,
    invoice,
    truncated: read.truncated
  }
}

/** One preview row with what the save would do to it (create, update the price, or nothing). */
export interface ReviewItem {
  row: PreviewRow
  status: ImportRowStatus
  match: Product | null
  oldPrice: number | null
  changePct: number | null
  isRiseAlert: boolean
  isBigChange: boolean
  hasUnknownPurchaseUnit: boolean
  unitHeld: boolean
  newUnit: { symbol: string; amount: number | null } | null
  /** The supplier the old price belongs to; null = it is the product's average. */
  comparedName: string | null
  printed: InvoiceReadResult['printed'][number] | null
  savePrice: number | null
  vatNetted: boolean
  invoiceUnit: string | null
  otherSupplierName: string | null
  targetSupplierId: string | null
  canChoose: boolean
  isSameSupplier: boolean
  choice: 'update' | 'add' | null
  invoiceSupplierName: string
}

/** What the rows of one review are compared against. */
export interface ReviewContext {
  supplierKey: string
  products: readonly Product[]
  knownUnits: ReadonlySet<string>
  pendingIds: ReadonlySet<number>
  suppliers: ReadonlyMap<string, { nameHebrew: string }>
  threshold: number
  vatIncluded: boolean | undefined
  vatRatePct: number
  dealerType: DealerType
  isCredit: boolean
  printed: InvoiceReadResult['printed']
  /** The existing product a row stands for, or null. */
  matchOf: (row: PreviewRow) => Product | null
}

/** Plan 891 (moved from the import component): the preview rows with what the save would do to each. */
export function reviewItems(rows: readonly PreviewRow[], ctx: ReviewContext): ReviewItem[] {
  const { supplierKey, knownUnits, pendingIds, suppliers, threshold, vatIncluded, vatRatePct, dealerType } = ctx
  const sameName = (a: string | null | undefined, b: string | null | undefined) =>
    !!a?.trim() && !!b?.trim() && a.trim().toLowerCase() === b.trim().toLowerCase()
  // Plan 844: VAT comes off the printed price when the invoice says prices include it (not for an exempt dealer).
  const vatNetted = isVatNetted(vatIncluded, dealerType)
  const isCredit = ctx.isCredit
  return rows.map((row) => {
    const match = ctx.matchOf(row)
    let status: ImportRowStatus = !match && pendingIds.has(row.id) ? 'matching' : 'new'
    let oldPrice: number | null = null
    let comparedName: string | null = null
    let otherSupplierName: string | null = null
    let targetSupplierId: string | null = null
    let canChoose = false
    let isSameSupplier = false
    let choice: 'update' | 'add' | null = null
    let unitHeld = false
    // Plan 881: a unit that does not fit the product becomes its purchase unit; the amount makes it priceable.
    let newUnit: { symbol: string; amount: number | null } | null = null
    // Plan 843: compare at the price per the product's own unit; another unit family is held (the server holds it too).
    let rowPrice = row.price
    if (match && row.price !== null && !isCredit) {
      const converted = priceInProductUnit(row.price, row.baseUnit, match.baseUnit)
      if (converted === null) {
        const symbol = knownUnits.has(row.baseUnit) ? row.baseUnit : 'unit'
        const amount = row.unitAmount ?? knownUnitAmount(match, symbol, supplierKey)
        newUnit = { symbol, amount }
        unitHeld = amount === null
      } else rowPrice = converted
    }
    if (rowPrice !== null && !unitHeld) rowPrice = priceToSave(rowPrice, vatIncluded, vatRatePct, dealerType)
    if (rowPrice !== null && newUnit?.amount) rowPrice = Math.round((rowPrice / newUnit.amount) * 1e6) / 1e6
    if (match) {
      const previous = previousPriceOf(match, supplierKey)
      if (previous && !previous.isOwnSupplier && supplierKey !== '') {
        // Plan 641: the price comes from another supplier; the owner updates it or adds the invoice's one.
        otherSupplierName = suppliers.get(previous.supplierId)?.nameHebrew ?? ''
        canChoose = true
        // Plan 645: a supplier with the same name is the same supplier — only "update" exists.
        isSameSupplier = sameName(otherSupplierName, suppliers.get(supplierKey)?.nameHebrew)
        choice = isSameSupplier ? 'update' : (row.supplierChoice ?? 'add')
        if (choice === 'update') targetSupplierId = previous.supplierId
      }
      // Plan 881: against that supplier's own price when it is the one written, else against the average.
      if (previous?.isOwnSupplier && supplierKey !== '') {
        oldPrice = previous.price
        comparedName = suppliers.get(supplierKey)?.nameHebrew ?? ''
      } else if (previous && choice === 'update') {
        oldPrice = previous.price
        comparedName = otherSupplierName
      } else {
        oldPrice = chooseSupplier(match).pricePerBaseUnit
      }
      const written = match.sources?.find((s) => s.supplierId === (targetSupplierId ?? supplierKey))?.price
      const isUnchanged = rowPrice === null || unitHeld || (written === rowPrice && !newUnit)
      status = isUnchanged || isCredit ? 'same' : 'update'
    }
    if (isCredit) status = 'same'
    const unitText = row.purchaseUnit.trim()
    const hasUnknownPurchaseUnit = !match && status !== 'matching' && unitText !== '' && !knownUnits.has(unitText)
    const changePct = status === 'update' ? priceChangePct(oldPrice, rowPrice) : null
    return {
      row,
      status,
      match,
      oldPrice,
      changePct,
      isRiseAlert: isPriceRiseAlert(changePct, threshold),
      isBigChange: isBigPriceChange(changePct, threshold),
      hasUnknownPurchaseUnit,
      unitHeld,
      newUnit,
      comparedName,
      printed: printedLineOf(ctx.printed, row.printedName),
      savePrice: rowPrice,
      vatNetted: vatNetted && rowPrice !== null,
      invoiceUnit: match && row.baseUnit !== match.baseUnit ? row.baseUnit : null,
      otherSupplierName,
      targetSupplierId,
      canChoose,
      isSameSupplier,
      choice,
      invoiceSupplierName: suppliers.get(supplierKey)?.nameHebrew ?? ''
    }
  })
}

/** The rows of the apply body: the net price in the row's unit (plan 844); the server converts the unit. */
export function applyRowsOf(
  items: readonly ReviewItem[],
  categoryKeys: ReadonlyMap<string, string>,
  vatIncluded: boolean | undefined,
  vatRatePct: number,
  dealerType: DealerType
): ApplyRow[] {
  return items.map(({ row, status, match, targetSupplierId, newUnit }) => ({
    name: match ? match.nameHebrew : row.name.trim(),
    baseUnit: row.baseUnit,
    price: row.price === null ? null : priceToSave(row.price, vatIncluded, vatRatePct, dealerType),
    category: status === 'new' ? (categoryKeys.get(row.category) ?? null) : null,
    purchaseUnit: status === 'new' && row.purchaseUnit.trim() ? row.purchaseUnit.trim() : null,
    purchaseQty: status === 'new' ? row.purchaseQty : null,
    ...(targetSupplierId ? { targetSupplierId } : {}),
    ...(newUnit
      ? { asPurchaseUnit: { unitSymbol: newUnit.symbol, ...(row.unitAmount ? { amount: row.unitAmount } : {}) } }
      : {})
  }))
}

/**
 * Category texts of the rows about to be created that are not known keys yet go through the canonical
 * flow once each (the translation-key modal for an unknown Hebrew value), then are registered before the save.
 * Returns text -> canonical key; a cancelled text is missing (the product is created without it).
 */
export async function resolveImportCategories(
  items: readonly ReviewItem[],
  registry: MetadataRegistryService
): Promise<Map<string, string>> {
  const known = new Set(registry.allCategories_())
  const resolved = new Map<string, string>()
  const unknown = new Set<string>()
  for (const { row, status } of items) {
    if (status !== 'new' || !row.category) continue
    if (known.has(row.category)) resolved.set(row.category, row.category)
    else unknown.add(row.category)
  }
  const keys: string[] = []
  for (const text of unknown) {
    const [key] = (await resolveDraftMetadata({ categories: [text] }, registry)).categories
    if (key) {
      resolved.set(text, key)
      keys.push(key)
    }
  }
  await registerDraftMetadata({ categories: keys, allergens: [] }, registry)
  return resolved
}

/**
 * Plan 645: a price that moves by the business threshold or more, up or down, is saved only after one confirm
 * that lists each such item (one line each, from the `import_confirm_big_change_row` text). Null when no row needs it.
 */
export function bigChangeMessage(items: readonly ReviewItem[], line: string): string | null {
  const big = items.filter((item) => item.status === 'update' && item.isBigChange)
  if (big.length === 0) return null
  return big
    .map((item) =>
      line
        .replace('{name}', item.match?.nameHebrew ?? item.row.name.trim())
        .replace('{from}', formatMoney(item.oldPrice ?? 0))
        .replace('{to}', formatMoney(item.savePrice ?? 0))
        .replace('{pct}', changeText(item.changePct ?? 0))
    )
    .join('\n')
}
