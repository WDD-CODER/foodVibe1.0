import type { Product } from '@models/product.model'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { toBase, unitFamily, unitSizesDiffer, type UnitRates } from '@schemas/units/to-base'

/** Plan 636: the units a product can be counted in — exactly those the shared `toBase` rule can convert for it. */
export function unitOptionsFor(product: Pick<Product, 'baseUnit' | 'purchaseOptions'>): string[] {
  const out: string[] = []
  const add = (unit: string | undefined): void => {
    if (unit && !out.includes(unit)) out.push(unit)
  }
  add(product.baseUnit)
  for (const option of product.purchaseOptions ?? []) {
    if (option.conversionRate > 0) add(option.unitSymbol)
  }
  const family = unitFamily(product.baseUnit)
  if (family === 'mass') {
    add('gram')
    add('kg')
  } else if (family === 'volume') {
    add('ml')
    add('liter')
  }
  return out
}

/** One choice of a unit list. `supplierId` is set only when suppliers use this unit name for different sizes. */
export interface UnitPick {
  value: string
  unit: string
  supplierId?: string
}

/** The list value of a unit counted from a supplier's box (the unit itself when no supplier is needed). */
export function unitPickValue(line: { unit: string; supplierId?: string }): string {
  return line.supplierId ? `${line.unit}|${line.supplierId}` : line.unit
}

/** The units as list choices: a name with different sizes becomes one choice per supplier (and one for "any supplier"). */
export function unitPicksFor(
  product: Pick<Product, 'baseUnit' | 'purchaseOptions'>,
  symbols: readonly string[],
  units: UnitRates
): UnitPick[] {
  return symbols.flatMap((unit) => {
    if (!unitSizesDiffer(product, unit, units)) return [{ value: unit, unit }]
    const options = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol === unit)
    const suppliers = [...new Set(options.flatMap((o) => o.supplierIds ?? []))]
    const anyone = options.some((o) => !o.supplierIds?.length) ? [{ value: unit, unit }] : []
    return [
      ...suppliers.map((supplierId) => ({ value: unitPickValue({ unit, supplierId }), unit, supplierId })),
      ...anyone
    ]
  })
}

/** «box · supplier». A supplier that was deleted reads as unknown, with the size so two of them can be told apart. */
export function unitPickLabel(
  product: Pick<Product, 'baseUnit' | 'purchaseOptions'>,
  pick: { unit: string; supplierId?: string },
  units: UnitRates,
  suppliersById: ReadonlyMap<string, { nameHebrew: string }>,
  translate: (key: string) => string
): string {
  if (!pick.supplierId) return translate(pick.unit)
  const name = suppliersById.get(pick.supplierId)?.nameHebrew
  if (name) return `${translate(pick.unit)} · ${name}`
  const size = toBase(1, pick.unit, product, units, pick.supplierId)
  return `${translate(pick.unit)} · ${translate('supplier_unknown')} (${size} ${translate(product.baseUnit)})`
}

export interface BelowMinimumRow {
  product: Product
  baseQuantity: number
  minStockLevel: number
  countedAt: number
}

export interface BelowMinimumResult {
  rows: BelowMinimumRow[]
  /** Products with a minimum that no final count lists yet. */
  uncounted: number
}

/** Products whose counted stock is under their minimum (both in the product's base unit), the emptiest first. */
export function belowMinimum(products: readonly Product[], onHand: readonly OnHandRow[]): BelowMinimumResult {
  const byId = new Map(onHand.map((row) => [row.productId, row]))
  const rows: BelowMinimumRow[] = []
  let uncounted = 0
  for (const product of products) {
    if (!(product.minStockLevel > 0)) continue
    const row = byId.get(product._id)
    if (!row) {
      uncounted++
      continue
    }
    if (row.baseQuantity < product.minStockLevel) {
      rows.push({
        product,
        baseQuantity: row.baseQuantity,
        minStockLevel: product.minStockLevel,
        countedAt: row.countedAt
      })
    }
  }
  rows.sort((a, b) => a.baseQuantity / a.minStockLevel - b.baseQuantity / b.minStockLevel)
  return { rows, uncounted }
}

function isoOf(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${mm}-${dd}`
}

/** Today's date → `now`; any other date → 12:00 local time of that date. */
export function countedAtFromIso(iso: string, now: number): number {
  if (iso === isoOf(new Date(now))) return now
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0, 0).getTime()
}

/** The local ISO date (`yyyy-mm-dd`) of an epoch-ms value. */
export function isoFromCountedAt(ms: number): string {
  return isoOf(new Date(ms))
}
