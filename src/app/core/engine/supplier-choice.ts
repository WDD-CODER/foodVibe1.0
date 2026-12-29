import type { Product, ProductSource } from '@models/product.model'
import { UNPICKED_FROM } from '@models/menu-event.model'
import type { RawLine } from './event-plan.types'
import {
  convertWithinFamily,
  normalizeUnit,
  optionOfSupplier,
  optionSoldBy,
  unitRatesFrom,
  type UnitOption
} from '@schemas/units/to-base'
import { isRecipeMeasureUnit } from '../utils/supplier-unit.util'

export type PriceBasis = 'supplier' | 'average' | 'single' | 'general' | 'none'

export interface SupplierChoice {
  /** The chosen supplier when the price is one supplier's (`basis: 'supplier'`); null otherwise (an average, a single unchosen price, a general price). */
  supplierId: string | null
  pricePerBaseUnit: number | null
  basis: PriceBasis
}

type PricedSource = { supplierId: string; price: number }

/**
 * Plan 1028: true when this user may not see the source's price. A stored source always has a number, so an absent
 * `price` key means hidden (ADR 0038). The server sends such sources cheapest first.
 */
export function isPriceHidden(source: object): boolean {
  return !('price' in source)
}

function average(rows: readonly PricedSource[]): number {
  return rows.reduce((sum, r) => sum + r.price, 0) / rows.length
}

/**
 * The one price rule (plan 805), per base unit. Chosen suppliers that have a positive price give their price (the
 * average of them when several). With none chosen, or none of the chosen priced, the price is the simple average of
 * every positively priced named supplier; when only one supplier is priced, that is its price (`single`, plan 888), not an
 * average. With no priced supplier, a source without a supplier id is the product's
 * general price. A stale or unpriced choice never breaks a cost.
 * With hidden prices (plan 1028) there is no price: one chosen supplier is kept, else no supplier is chosen.
 */
export function chooseSupplier(
  product: Pick<Product, 'sources'>,
  chosen?: string | readonly string[] | null
): SupplierChoice {
  const chosenIds = new Set(typeof chosen === 'string' ? [chosen] : (chosen ?? []))
  const hidden = (product.sources ?? []).filter((s) => s.supplierId && isPriceHidden(s))
  if (hidden.length) {
    const kept = [...new Set(hidden.map((s) => s.supplierId).filter((id) => chosenIds.has(id)))]
    return kept.length === 1
      ? { supplierId: kept[0], pricePerBaseUnit: null, basis: 'supplier' }
      : { supplierId: null, pricePerBaseUnit: null, basis: 'none' }
  }
  const priced: PricedSource[] = []
  let general: number | null = null
  for (const s of product.sources ?? []) {
    if (!(s.price > 0)) continue
    if (!s.supplierId) {
      if (general == null) general = s.price
      continue
    }
    if (!priced.some((p) => p.supplierId === s.supplierId)) priced.push({ supplierId: s.supplierId, price: s.price })
  }
  const picked = priced.filter((p) => chosenIds.has(p.supplierId))
  if (picked.length === 1) {
    return { supplierId: picked[0].supplierId, pricePerBaseUnit: picked[0].price, basis: 'supplier' }
  }
  if (picked.length > 1) return { supplierId: null, pricePerBaseUnit: average(picked), basis: 'average' }
  if (priced.length === 1) return { supplierId: null, pricePerBaseUnit: priced[0].price, basis: 'single' }
  if (priced.length) return { supplierId: null, pricePerBaseUnit: average(priced), basis: 'average' }
  if (general != null) return { supplierId: null, pricePerBaseUnit: general, basis: 'general' }
  return { supplierId: null, pricePerBaseUnit: null, basis: 'none' }
}

/** What the order rules read of a product. */
export type OrderedProduct = Pick<Product, 'sources'> & Partial<Pick<Product, 'purchaseOptions' | 'baseUnit'>>

/** Whole packs of `size` for `qty` base units: float noise is dropped before rounding up (plan 843); no need, no pack. */
export function packCount(qty: number, size: number): number {
  return qty > 0 ? Math.max(1, Math.ceil(Math.round((qty / size) * 1e6) / 1e6)) : 0
}

interface SupplierPack {
  size: number
  unit: string
  price?: number
}

/**
 * Plan 881: the packs a supplier sells in: the purchase units that list the supplier and are measured in the base
 * unit, else the legacy fields of the source (data migration 0013 has not reached yet).
 */
function packsOf(product: OrderedProduct, source: ProductSource): SupplierPack[] {
  // Plan 930: a recipe measure is never a pack; an option that lists no supplier is sold by every supplier.
  const real = (product.purchaseOptions ?? []).filter(
    (o) => !isRecipeMeasureUnit(o.unitSymbol) && o.uom === product.baseUnit && o.conversionRate > 0
  )
  const listed = real.filter((o) => o.supplierIds?.includes(source.supplierId))
  const options = listed.length ? listed : real.filter((o) => !o.supplierIds?.length)
  if (options.length) {
    return options.map((o) => ({ size: o.conversionRate, unit: o.unitSymbol, price: o.priceOverride }))
  }
  const size = source.packSize
  if (typeof size !== 'number' || !(size > 0)) return []
  return [{ size, unit: source.packUnit ?? '', price: source.packPrice }]
}

/**
 * An order of `qty` base units at this source: the pack kind that costs least for it (the same money: fewer packs),
 * or no pack and the exact amount. A line is ordered in one kind of pack, never in a mix.
 * With a hidden price (plan 1028) there is no cost: the pack kind that leaves least over.
 */
export function orderAtSource(
  product: OrderedProduct,
  source: ProductSource,
  qty: number
): { cost: number | null; pack: { count: number; size: number; unit: string } | null } {
  const isHidden = isPriceHidden(source)
  const perBase = isHidden ? 1 : source.price
  let best: { cost: number; pack: { count: number; size: number; unit: string } } | null = null
  for (const { size, unit, price } of packsOf(product, source)) {
    const count = packCount(qty, size)
    const cost = price && price > 0 ? count * price : count * size * perBase
    const gap = best ? cost - best.cost : -1
    if (!best || gap < -1e-9 || (gap <= 1e-9 && count < best.pack.count)) best = { cost, pack: { count, size, unit } }
  }
  const order = best ?? { cost: Math.max(0, qty) * perBase, pack: null }
  return isHidden ? { ...order, cost: null } : order
}

export interface CheapestOptions {
  /** The base-unit quantity to buy. Unknown (or 0): the price per base unit decides. */
  qty?: number
  /** What the same order already buys from each supplier (base units): packs opened for it are not paid twice. */
  already?: ReadonlyMap<string, number>
  /** Only these suppliers are considered. */
  only?: ReadonlySet<string>
}

/**
 * The supplier an order goes to when none was chosen by hand: the one where `qty` really costs least in whole packs,
 * or the lowest price per base unit when no quantity is known. A tie goes to the lower price per unit, then to the
 * earlier source. Null when no named supplier has a positive price. `price` is always per base unit.
 * With hidden prices (plan 1028): the first supplier, which the server puts cheapest first, with a null price.
 */
export function cheapestSupplier(
  product: OrderedProduct,
  { qty = 0, already, only }: CheapestOptions = {}
): { supplierId: string; price: number | null } | null {
  const isAllowed = (s: ProductSource): boolean => !!s.supplierId && (!only || only.has(s.supplierId))
  const hidden = (product.sources ?? []).find((s) => isAllowed(s) && isPriceHidden(s))
  if (hidden) return { supplierId: hidden.supplierId, price: null }
  let best: (PricedSource & { cost: number }) | null = null
  const seen = new Set<string>()
  for (const s of product.sources ?? []) {
    if (!isAllowed(s) || !(s.price > 0)) continue
    // An order is priced at a supplier's first price (priceAtSupplier).
    if (qty > 0 && seen.has(s.supplierId)) continue
    seen.add(s.supplierId)
    const has = already?.get(s.supplierId) ?? 0
    const costOf = (amount: number): number => orderAtSource(product, s, amount).cost ?? 0
    const cost = qty > 0 ? costOf(has + qty) - costOf(has) : 0
    const gap = best ? cost - best.cost : 0
    if (!best || gap < -1e-9 || (gap <= 1e-9 && s.price < best.price)) {
      best = { supplierId: s.supplierId, price: s.price, cost }
    }
  }
  return best && { supplierId: best.supplierId, price: best.price }
}

const SYSTEM_RATES = unitRatesFrom([])

/** Base units in one purchase unit, by the fixed rates alone (kg, gram, liter, ml); null for a unit the kitchen made. */
function fixedRate(product: OrderedProduct, option: UnitOption): number | null {
  const base = normalizeUnit(product.baseUnit || 'gram')
  const uom = normalizeUnit(option.uom || base)
  return uom === base ? option.conversionRate : convertWithinFamily(option.conversionRate, uom, base, SYSTEM_RATES)
}

/** `qty` base units in the purchase unit this supplier sells (none known: any of the product's); none when it has none. */
export function purchaseAt(
  product: OrderedProduct,
  supplierId: string | null,
  qty: number,
  rateOf: (option: UnitOption) => number | null = (option) => fixedRate(product, option)
): { unit: string; count: number } | undefined {
  const baseKey = normalizeUnit(product.baseUnit || 'gram')
  const packs = (product.purchaseOptions ?? []).filter(
    (o) => normalizeUnit(o.unitSymbol) !== baseKey && !isRecipeMeasureUnit(o.unitSymbol) && (rateOf(o) ?? 0) > 0
  )
  const pack = supplierId ? optionSoldBy(packs, supplierId) : optionOfSupplier(packs)
  return pack ? { unit: pack.unitSymbol, count: qty / (rateOf(pack) as number) } : undefined
}

/** Two amounts of one line in its purchase unit; none unless both are counted in the same one. */
export function addPurchases(a: RawLine['purchase'], b: RawLine['purchase']): RawLine['purchase'] {
  return a && b && a.unit === b.unit ? { ...a, count: a.count + b.count } : undefined
}

/** The lines a joined line is made of; the line itself when it was not joined. */
export const partsOf = (line: RawLine): RawLine[] => line.parts ?? [line]

/** One product from one supplier is one order line, whoever picked the supplier: its packs are rounded up once. */
export function joinLines(a: RawLine, b: RawLine): RawLine {
  const parts = [...partsOf(a), ...partsOf(b)]
  // A move of a supplier some recipe picked is the one the line speaks of.
  const moved = [a, b].find((l) => l.movedFrom && !l.moveKeys?.includes(UNPICKED_FROM)) ?? (a.movedFrom ? a : b)
  const picked = moved.movedFrom ? moved : a.isAutoSupplier ? b : a
  const { isAutoSupplier: _auto, purchase: _purchase, ...line } = a
  void _auto
  void _purchase
  const purchase = addPurchases(a.purchase, b.purchase)
  return {
    ...line,
    netQty: a.netQty + b.netQty,
    buyQty: a.buyQty + b.buyQty,
    recipeSupplierId: picked.recipeSupplierId,
    movedFrom: moved.movedFrom,
    lineCost: a.lineCost == null || b.lineCost == null ? null : a.lineCost + b.lineCost,
    dishIds: [...new Set([...a.dishIds, ...b.dishIds])],
    ...(purchase ? { purchase } : {}),
    ...(a.isAutoSupplier && b.isAutoSupplier ? { isAutoSupplier: true } : {}),
    moveKeys: [...new Set([...(a.moveKeys ?? []), ...(b.moveKeys ?? [])])],
    parts
  }
}

/** Joins the `ok` lines of one product (in one unit) at one supplier; everything else stays as it is, in order. */
export function joinSameSupplier(lines: readonly RawLine[]): RawLine[] {
  const out: RawLine[] = []
  const at = new Map<string, number>()
  for (const line of lines) {
    const key = line.status === 'ok' ? `${line.productId}|${line.unit}|${line.supplierId ?? ''}` : null
    const same = key === null ? undefined : at.get(key)
    if (same !== undefined) {
      out[same] = joinLines(out[same], line)
      continue
    }
    if (key !== null) at.set(key, out.length)
    out.push(line)
  }
  return out
}

/**
 * The supplier of every amount nobody chose one for, set again for what is really left to buy: one supplier per
 * product over all the events in `plans` (events bought together), after the shelf stock in `free` (base units per
 * product). Amounts with a chosen supplier use the stock first, supplier by supplier in the order of `compare`: the
 * order of the cards, so `applyStockOffset` spends it on the same lines. A chosen supplier never changes.
 */
export function settleAutoSuppliers(
  plans: readonly (readonly RawLine[])[],
  productsById: ReadonlyMap<string, OrderedProduct>,
  free: ReadonlyMap<string, number> = new Map(),
  compare: (a: string, b: string) => number = () => 0
): RawLine[][] {
  const isAuto = (l: RawLine): boolean => !!l.isAutoSupplier && l.status === 'ok' && !!l.supplierId
  const needs = new Map<string, { auto: number; chosen: { supplierId: string; qty: number }[] }>()
  for (const part of plans.flat().flatMap(partsOf)) {
    if (!part.productId || !part.supplierId || part.status !== 'ok') continue
    const need = needs.get(part.productId) ?? { auto: 0, chosen: [] }
    if (isAuto(part)) need.auto += part.buyQty
    else need.chosen.push({ supplierId: part.supplierId, qty: part.buyQty })
    needs.set(part.productId, need)
  }
  const supplierOf = new Map<string, string>()
  for (const [productId, need] of needs) {
    const product = productsById.get(productId)
    if (!product || !(need.auto > 0)) continue
    let stock = free.get(productId) ?? 0
    const already = new Map<string, number>()
    for (const { supplierId, qty } of need.chosen.sort((a, b) => compare(a.supplierId, b.supplierId))) {
      const used = Math.min(stock, qty)
      stock -= used
      already.set(supplierId, (already.get(supplierId) ?? 0) + qty - used)
    }
    const left = need.auto - stock
    // Nothing left to buy: the supplier for the whole need, so the covered amount is still one line.
    const best = cheapestSupplier(product, { qty: left > 1e-9 ? left : need.auto, already })
    if (best) supplierOf.set(productId, best.supplierId)
  }
  return plans.map((lines) => {
    const settled = lines.flatMap((line) =>
      supplierOf.has(line.productId ?? '')
        ? partsOf(line).map((part) => {
            const product = productsById.get(part.productId ?? '')
            const supplierId = isAuto(part) ? supplierOf.get(part.productId ?? '') : null
            if (!product || !supplierId || supplierId === part.supplierId) return part
            // The old supplier's box is not the new one's.
            const { purchase: _left, ...rest } = part
            void _left
            const purchase = purchaseAt(product, supplierId, part.buyQty)
            return { ...rest, supplierId, recipeSupplierId: supplierId, ...(purchase ? { purchase } : {}) }
          })
        : [line]
    )
    return joinSameSupplier(settled)
  })
}
