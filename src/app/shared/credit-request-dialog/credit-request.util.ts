import { cleanFloat, formatMoney, formatPct1, formatQty, roundMoney } from 'src/app/core/engine/rounding'
import { purchaseOptionFor } from 'src/app/core/utils/supplier-unit.util'
import type { Product } from '@models/product.model'
import { convertWithinFamily, normalizeUnit, optionRateInBase } from '@schemas/units/to-base'
import type { UnitProduct, UnitRates } from '@schemas/units/to-base'
import { formatDate, unitLabel } from 'src/app/core/utils/supplier-orders.util'
import type { GoodsReceipt } from '@schemas/entities/goods-receipt.schema'

/** Plan 857: the gap rule, the lines of a credit request and the message to the supplier. Pure: no service. */
type Translate = (key: string) => string

const RLM = '‏'
const MIN_GAP = 0.01

export type CreditLineKind = 'price' | 'short' | 'damaged'

export interface CreditLine {
  id: string
  kind: CreditLineKind
  name: string
  unit: string
  agreedPrice?: number
  chargedPrice?: number
  /** Units charged (price line), missing or damaged. `null` = not known yet. */
  qty: number | null
}

export type CreditReference = { kind: 'invoice'; number?: string; date?: string } | { kind: 'delivery'; date?: string }

export interface CreditHeader {
  supplierName: string
  business: string
  reference: CreditReference
}

export interface PriceGap {
  diff: number
  pct: number
}

/** The charged price above the agreed one by at least 0.01; both must be above 0. Otherwise `null`. */
export function priceGap(agreed: number | null | undefined, charged: number | null | undefined): PriceGap | null {
  if (typeof agreed !== 'number' || typeof charged !== 'number') return null
  if (!(agreed > 0) || !(charged > 0)) return null
  const diff = charged - agreed
  if (diff < MIN_GAP - 1e-9) return null
  return { diff, pct: (diff / agreed) * 100 }
}

/**
 * Plan 937: an invoice's printed quantity in the product's base unit. The unit is read by the product's own purchase
 * option (the supplier's one), else inside its family (weight, volume); `null` when neither reads it — a count unit is
 * never a weight — or the quantity is not above 0.
 */
export function invoiceQtyInBase(
  quantity: number,
  unit: string,
  product: UnitProduct & Pick<Product, 'purchaseOptions'>,
  units: UnitRates,
  supplierId?: string | null
): number | null {
  if (!(quantity > 0)) return null
  const raw = unit.trim()
  const read = normalizeUnit(READ_UNITS[raw] ?? raw)
  const base = normalizeUnit(product.baseUnit || 'gram')
  if (read === base) return quantity
  const option = purchaseOptionFor(product, raw, supplierId) ?? purchaseOptionFor(product, read, supplierId)
  if (option) {
    const rate = optionRateInBase(product, option, units)
    return rate > 0 ? cleanFloat(quantity * rate) : null
  }
  const amount = convertWithinFamily(quantity, read, base, units)
  return amount === null ? null : cleanFloat(amount)
}

/** Hebrew and short spellings an invoice prints, as the unit keys of the registry. */
const READ_UNITS: Readonly<Record<string, string>> = {
  'ק"ג': 'kg',
  'ק״ג': 'kg',
  קג: 'kg',
  גרם: 'gram',
  'גר׳': 'gram',
  ליטר: 'liter',
  'ל׳': 'liter',
  'מ"ל': 'ml',
  'מ״ל': 'ml',
  'יח׳': 'unit',
  יחידה: 'unit'
}

/** The money of one line, or `null` when it cannot be worked out yet. */
export function lineAmount(line: CreditLine): number | null {
  if (line.qty === null || !(line.qty > 0)) return null
  if (line.kind === 'price') {
    const gap = priceGap(line.agreedPrice, line.chargedPrice)
    return gap ? roundMoney(gap.diff * line.qty) : null
  }
  return typeof line.agreedPrice === 'number' && line.agreedPrice > 0 ? roundMoney(line.qty * line.agreedPrice) : null
}

/** The sum of the known amounts; `isPartial` when any line had none; `hasAmount` when at least one had. */
export function creditTotal(lines: readonly CreditLine[]): { total: number; isPartial: boolean; hasAmount: boolean } {
  let total = 0
  let isPartial = false
  let hasAmount = false
  for (const line of lines) {
    const amount = lineAmount(line)
    if (amount === null) isPartial = true
    else {
      total += amount
      hasAmount = true
    }
  }
  return { total: roundMoney(total), isPartial, hasAmount }
}

function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.split(`{${key}}`).join(value), template)
}

/** The quantity of a price line: rounded as `formatQty` does, but kept in the unit its two prices are per. */
function pricedQtyText(qty: number, unit: string): string {
  const shown = formatQty(qty, unit)
  const perBase = formatQty(1, unit).unit
  // Under 0.1 kg formatQty switches to grams, but this line's price is per kg: keep the kg with 4 decimals.
  return String(shown.unit === perBase ? shown.qty : Math.round(qty) || cleanFloat(qty, 4))
}

function lineText(line: CreditLine, t: Translate): string {
  const amount = lineAmount(line)
  if (line.kind === 'price') {
    const gap = priceGap(line.agreedPrice, line.chargedPrice)
    const values = {
      name: line.name,
      unit: unitLabel(line.unit, t),
      charged: formatMoney(line.chargedPrice ?? 0),
      agreed: formatMoney(line.agreedPrice ?? 0),
      diff: formatMoney(gap?.diff ?? 0),
      pct: formatPct1(gap?.pct ?? 0),
      qty: line.qty === null ? '' : pricedQtyText(line.qty, line.unit),
      amount: amount === null ? '' : formatMoney(amount)
    }
    return RLM + fill(t(amount === null ? 'credit_request_line_price' : 'credit_request_line_price_qty'), values)
  }
  const shown = formatQty(line.qty ?? 0, line.unit)
  const base = fill(t(line.kind === 'short' ? 'credit_request_line_short' : 'credit_request_line_damaged'), {
    name: line.name,
    qty: String(shown.qty),
    unit: unitLabel(shown.unit, t)
  })
  const extra = amount === null ? '' : fill(t('credit_request_line_amount'), { amount: formatMoney(amount) })
  return RLM + base + extra
}

function introText(reference: CreditReference, t: Translate): string {
  const date = formatDate(reference.date)
  if (reference.kind === 'invoice') {
    const number = reference.number?.trim() ?? ''
    if (!number && !date) return t('credit_request_intro_invoice_plain')
    return fill(t('credit_request_intro_invoice'), { number: number || '—', date: date || '—' })
  }
  return date ? fill(t('credit_request_intro_delivery'), { date }) : t('credit_request_intro_delivery_plain')
}

/** The message to the supplier: greeting, intro, one bullet per line, the total, the closing. */
export function buildCreditRequestMessage(header: CreditHeader, lines: readonly CreditLine[], t: Translate): string {
  const parts = [
    RLM + fill(t('credit_request_greeting'), { supplier: header.supplierName }),
    RLM + introText(header.reference, t),
    lines.map((line) => lineText(line, t)).join('\n')
  ]
  const { total, isPartial, hasAmount } = creditTotal(lines)
  if (hasAmount) {
    parts.push(
      RLM + fill(t(isPartial ? 'credit_request_total_partial' : 'credit_request_total'), { amount: formatMoney(total) })
    )
  }
  parts.push(RLM + fill(t('credit_request_closing'), { business: header.business }))
  return parts.join('\n\n')
}

/** The lines a saved receipt gives: damaged units, units missing from a closed order, a paid price above the order. */
export function creditLinesFromReceipt(receipt: GoodsReceipt): CreditLine[] {
  const lines: CreditLine[] = []
  for (const l of receipt.lines) {
    const base = { name: l.name, unit: l.unit }
    const agreed = typeof l.expectedPrice === 'number' && l.expectedPrice > 0 ? { agreedPrice: l.expectedPrice } : {}
    if (l.rejectedQty > 0) {
      lines.push({ id: `${l.lineIndex}-damaged`, kind: 'damaged', ...base, ...agreed, qty: l.rejectedQty })
    }
    if (receipt.closedOrder) {
      const missing = l.orderedQty - l.receivedQty - l.rejectedQty
      if (missing > 0) {
        lines.push({ id: `${l.lineIndex}-short`, kind: 'short', ...base, ...agreed, qty: missing })
      }
    }
    if (priceGap(l.expectedPrice, l.paidPrice)) {
      lines.push({
        id: `${l.lineIndex}-price`,
        kind: 'price',
        ...base,
        agreedPrice: l.expectedPrice,
        chargedPrice: l.paidPrice,
        qty: l.receivedQty > 0 ? l.receivedQty : null
      })
    }
  }
  return lines
}
