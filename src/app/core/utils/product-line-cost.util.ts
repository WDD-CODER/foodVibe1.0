/**
 * The one rule for an amount of a product: how much food it is and what it costs. The recipe page and the event plan
 * both read it, so the same dish costs the same on both.
 * - A unit is read by the supplier the line belongs to (`toBase`). With none picked, the food and the money are both the
 *   mean over the same suppliers (`lineSuppliers`), so the cost is always the price of the food that is ordered.
 *   Which suppliers those are never depends on prices: staff get no prices, and must cook the same amount of food.
 * - A weight or a volume in a recipe is what is left after trimming, so buying it takes amount ÷ yield. Anything counted
 *   (1 fish, 1 box, 3 onions) is taken as it is bought, so it is never divided (the owner's rule).
 */
import type { Product } from '@models/product.model'
import { normalizeUnit, purchaseOptionFor, optionRateInBase, toBase, type UnitRates } from '@schemas/units/to-base'
import { chooseSupplier } from '../engine/supplier-choice'

/** An amount as typed, and the supplier picked for it (null / absent = none). */
export interface ProductLine {
  amount: number
  unit: string
  supplierId?: string | null
}

/** The share of a bought amount that is left after trimming (0 or missing = all of it). */
export function trimYield(product: Pick<Product, 'yieldFactor'>): number {
  return product.yieldFactor > 0 ? product.yieldFactor : 1
}

const RECIPE_MEASURES = new Set([
  'tablespoon',
  'tbsp',
  'teaspoon',
  'tsp',
  'cup',
  'pinch',
  'gram',
  'gr',
  'grams',
  'g',
  'kg',
  'ml',
  'milliliter',
  'liter',
  'l',
  'כף',
  'כפית',
  'כוס',
  'קורט',
  'גרם',
  'ק"ג',
  'קילו',
  'ליטר',
  'מ"ל',
  'מיליליטר'
])

/** Plan 930: true for a recipe measure (spoon, cup, pinch, gram, kg, ml, liter): never an order pack. */
export function isRecipeMeasureUnit(symbol: string | null | undefined): boolean {
  return RECIPE_MEASURES.has((symbol ?? '').trim().toLowerCase())
}

/** What a recipe amount in this unit is divided by to buy it: the trim for a measure (gram, liter, spoon), nothing for a count. */
function lineYield(product: Product, unit: string): number {
  return isRecipeMeasureUnit(normalizeUnit(unit)) ? trimYield(product) : 1
}

function unique(ids: string[]): string[] {
  return [...new Set(ids.filter(Boolean))]
}

/** The suppliers with a positive price on the product, once each, in source order. */
export function pricedSupplierIds(product: Pick<Product, 'sources'>): string[] {
  return unique((product.sources ?? []).filter((s) => s.price > 0).map((s) => s.supplierId))
}

/**
 * The suppliers a recipe line is read by, for its food and for its money: the picked one while it still sells the
 * product, else all of them, with or without a price (one with no price counts its own unit size at the average price).
 * A deleted supplier is not in `sources`, so it never counts, though a purchase unit may still name it.
 */
function lineSuppliers(product: Product, supplierId: string | null | undefined): (string | null)[] {
  const sellers = unique((product.sources ?? []).map((s) => s.supplierId))
  // With no suppliers on the product at all, its purchase units are the only word on who sells what.
  return !sellers.length || (supplierId && sellers.includes(supplierId)) ? [supplierId ?? null] : sellers
}

/** The mean of the known values; equal values come back as they are. null when none is known. */
function mean(values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v != null)
  if (!known.length) return null
  if (known.every((v) => v === known[0])) return known[0]
  return known.reduce((sum, v) => sum + v, 0) / known.length
}

/** The line in the product's base unit, as it is written (a count is not trimmed yet); null when the product has no size for the unit. */
export function lineInBase(product: Product, line: ProductLine, units: UnitRates): number | null {
  return mean(lineSuppliers(product, line.supplierId).map((id) => toBase(line.amount, line.unit, product, units, id)))
}

/** What has to be bought for a recipe line, in the product's base unit; null when the product has no size for the unit. */
export function lineToBuy(product: Product, line: ProductLine, units: UnitRates): number | null {
  const base = lineInBase(product, line, units)
  return base == null ? null : base / lineYield(product, line.unit)
}

/** True when the line's amount and cost are an average of different sizes: the supplier should be picked. */
export function lineNeedsSupplier(product: Product, line: ProductLine, units: UnitRates): boolean {
  const sizes = lineSuppliers(product, line.supplierId).map((id) =>
    toBase(1, line.unit, product, units, id)?.toFixed(6)
  )
  return new Set(sizes).size > 1
}

/** The unit's own price at this supplier: for one the unit names, for all when it names none, for any when no supplier is priced. */
function ownUnitPrice(product: Product, unit: string, supplierId: string | null): number | null {
  const option = purchaseOptionFor(product, unit, supplierId)
  if (!option || !((option.priceOverride ?? 0) > 0)) return null
  const sold =
    !option.supplierIds?.length ||
    (supplierId != null && option.supplierIds.includes(supplierId)) ||
    !pricedSupplierIds(product).length
  return sold ? (option.priceOverride as number) : null
}

/** Price of one base unit at a supplier (one with no price: the average of the others); with no priced supplier the general price, else what a purchase unit's price comes to. */
function basePrice(product: Product, supplierId: string | null, units: UnitRates): number | null {
  const price = chooseSupplier(product, supplierId).pricePerBaseUnit ?? product.buy_price_global_ ?? 0
  if (price > 0) return price
  for (const option of product.purchaseOptions ?? []) {
    const rate = optionRateInBase(product, option, units)
    if ((option.priceOverride ?? 0) > 0 && rate > 0) return (option.priceOverride as number) / rate
  }
  return null
}

function costAtSupplier(
  product: Product,
  line: ProductLine,
  supplierId: string | null,
  units: UnitRates
): number | null {
  const base = toBase(line.amount, line.unit, product, units, supplierId)
  if (base == null) return null
  const own = ownUnitPrice(product, line.unit, supplierId)
  if (own != null) return line.amount * own
  const price = basePrice(product, supplierId, units)
  return price == null ? null : base * price
}

/** The price of `base` base units of food, bought in this unit from this supplier: its own price of the unit, else by the base unit. */
function costOfFood(
  product: Product,
  base: number | null,
  unit: string,
  supplierId: string,
  units: UnitRates
): number | null {
  const perUnit = costAtSupplier(product, { amount: 1, unit }, supplierId, units)
  const unitSize = toBase(1, unit, product, units, supplierId)
  return base == null || perUnit == null || !unitSize ? null : (base / unitSize) * perUnit
}

/**
 * What goods on a shelf cost (thrown away, counted): as bought, with no trimming. The amount is read as the server reads
 * it into the stock ledger: by the supplier named on it, else by the unit anyone sells. Its price is that supplier's, else
 * the average of the priced ones for the same food. null = no price, or no size for the unit.
 */
export function boughtCost(product: Product, line: ProductLine, units: UnitRates): number | null {
  const supplierId = line.supplierId ?? null
  const priced = pricedSupplierIds(product)
  const hasPrice = !!supplierId && (priced.includes(supplierId) || ownUnitPrice(product, line.unit, supplierId) != null)
  if (hasPrice || !priced.length) return costAtSupplier(product, line, supplierId, units)
  const base = toBase(line.amount, line.unit, product, units, supplierId)
  return mean(priced.map((id) => costOfFood(product, base, line.unit, id, units)))
}

/**
 * True when the picked supplier has no price for the line, so its cost uses the other suppliers' price: an estimate.
 * (A product with no price at all is the caller's `isProductUnpriced`.)
 */
export function isLineCostEstimated(product: Product, line: ProductLine): boolean {
  const { supplierId } = line
  const priced = pricedSupplierIds(product)
  return (
    !!supplierId &&
    (product.sources ?? []).some((s) => s.supplierId === supplierId) &&
    priced.length > 0 &&
    !priced.includes(supplierId) &&
    ownUnitPrice(product, line.unit, supplierId) == null
  )
}

/** What a recipe's amount costs, trim included. null = no price, or no size for the unit. */
export function recipeLineCost(product: Product, line: ProductLine, units: UnitRates): number | null {
  const cost = mean(lineSuppliers(product, line.supplierId).map((id) => costAtSupplier(product, line, id, units)))
  return cost == null ? null : cost / lineYield(product, line.unit)
}

/** The same food as `line`, bought from another supplier: its own price of that unit when it has one, else its base price. */
export function recipeLineCostAt(
  product: Product,
  line: ProductLine,
  supplierId: string,
  units: UnitRates
): number | null {
  const cost = costOfFood(product, lineInBase(product, line, units), line.unit, supplierId, units)
  return cost == null ? null : cost / lineYield(product, line.unit)
}
