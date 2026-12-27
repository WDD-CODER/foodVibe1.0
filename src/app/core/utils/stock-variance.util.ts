import type { MenuDish } from '@models/menu-dish.model'
import type { MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import type { StockCount } from '@schemas/entities/stock-count.schema'
import { computeEventPlan } from '../engine/event-plan.engine'
import type { UnitConversion } from '../engine/event-plan.types'
import { cleanFloat } from '../engine/rounding'
import { lineInBase, trimYield } from './product-line-cost.util'
import { convertWithinFamily, normalizeUnit } from '@schemas/units/to-base'
import { dishComponentsOf } from '@schemas/entities/menu-dish.schema'
import { isoFromCountedAt } from './stock-count.util'

/** A difference inside this share of the expected amount is normal counting noise. */
export const VARIANCE_TOLERANCE = 0.02

/** The engine rounds dish portions up; sales carry two decimals, so they go in as hundredths and come back. */
const PORTION_SCALE = 100

const SECTION_ID = 'sales'

/** An amount of one product, already in its base unit, at one moment. */
export interface StockAmount {
  productId: string
  quantity: number
  at: number
}

export interface VarianceSalesDay {
  /** `yyyy-mm-dd`. */
  date: string
  rows: readonly { menuDishId: string; nameSnapshot: string; sold: number; netSales?: number }[]
}

export type VarianceCount = Pick<StockCount, 'countedAt' | 'lines'>

export interface StockVarianceInput {
  opening: VarianceCount
  closing: VarianceCount
  /** `null` = the read failed: the column is unknown, never zero. The same for waste and sales. */
  received: readonly StockAmount[] | null
  waste: readonly StockAmount[] | null
  sales: readonly VarianceSalesDay[] | null
  menuDishes: readonly MenuDish[]
  /** Recipes and dishes together. */
  recipes: readonly Recipe[]
  products: readonly Product[]
  units: UnitConversion
  /** Money for one base unit as bought; null when the product has no price. */
  unitPrice: (product: Product) => number | null
  /** A menu dish's price without VAT; used for a sales row that carries no net sales. */
  netPrice: (dish: MenuDish) => number | null
  /** `money`: the biggest money loss first. `percent`: by the difference as a share of expected. */
  sortBy: 'money' | 'percent'
}

export type VarianceTone = 'loss' | 'surplus' | 'none'

export interface VarianceRow {
  productId: string
  name: string
  unit: string
  opening: number
  received: number | null
  waste: number | null
  used: number | null
  expected: number | null
  counted: number
  /** counted − expected: negative = missing. */
  difference: number | null
  money: number | null
  tone: VarianceTone
}

export interface VarianceSummary {
  actualCost: number | null
  theoryCost: number | null
  difference: number | null
  netSales: number | null
  actualPct: number | null
  theoryPct: number | null
  /** True when a compared product has no price. */
  partial: boolean
  /** Null when a read is missing: no difference is known, so there is nothing to count. */
  losses: number | null
  surpluses: number | null
}

export interface StockVarianceResult {
  rows: VarianceRow[]
  /** Dishes that sold in the period but add no usage. */
  skippedDishes: { name: string; sold: number }[]
  /** Names of the products counted in only one of the two counts. */
  skippedProducts: string[]
  summary: VarianceSummary
  /** The period: the opening count's day up to, not including, the closing count's day. */
  days: string[]
  noSalesDays: string[]
}

/** The days from the opening count's day up to, but not including, the closing count's day (a count precedes service). */
export function periodDays(openingAt: number, closingAt: number): string[] {
  const end = isoFromCountedAt(closingAt)
  const cursor = new Date(openingAt)
  cursor.setHours(12, 0, 0, 0)
  const days: string[] = []
  for (let day = isoFromCountedAt(cursor.getTime()); day < end; day = isoFromCountedAt(cursor.getTime())) {
    days.push(day)
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

function sumByProduct(amounts: readonly StockAmount[] | null, days: ReadonlySet<string>): Map<string, number> | null {
  if (!amounts) return null
  const out = new Map<string, number>()
  for (const a of amounts) {
    if (!days.has(isoFromCountedAt(a.at))) continue
    out.set(a.productId, (out.get(a.productId) ?? 0) + a.quantity)
  }
  return out
}

interface DishSales {
  name: string
  sold: number
  netSales: number | null
}

function salesByDish(
  input: StockVarianceInput,
  sales: readonly VarianceSalesDay[],
  days: ReadonlySet<string>
): Map<string, DishSales> {
  const dishes = new Map(input.menuDishes.map((d) => [d._id, d]))
  const out = new Map<string, DishSales>()
  for (const day of sales) {
    if (!days.has(day.date)) continue
    for (const row of day.rows) {
      const dish = dishes.get(row.menuDishId)
      const acc = out.get(row.menuDishId) ?? { name: dish?.name ?? row.nameSnapshot, sold: 0, netSales: null }
      acc.sold += row.sold
      const price = row.netSales === undefined && dish ? input.netPrice(dish) : null
      const net = row.netSales ?? (price === null ? null : row.sold * price)
      if (net !== null) acc.netSales = (acc.netSales ?? 0) + net
      out.set(row.menuDishId, acc)
    }
  }
  return out
}

/** Sales times recipe through the one quantity engine; a bought product sold as is adds its own amount. */
function theoreticalUsage(
  input: StockVarianceInput,
  sold: ReadonlyMap<string, DishSales>
): { used: Map<string, number>; skipped: { name: string; sold: number }[] } {
  const used = new Map<string, number>()
  const dishes = new Map(input.menuDishes.map((d) => [d._id, d]))
  const products = new Map(input.products.map((p) => [p._id, p]))
  const recipes = new Map(input.recipes.map((r) => [r._id, r]))
  const skipped: { name: string; sold: number }[] = []

  for (const [dishId, sales] of sold) {
    if (!(sales.sold > 0)) continue
    const dish = dishes.get(dishId)
    const components = dish ? dishComponentsOf(dish) : []
    const staged = new Map<string, number>()
    const items: { recipeId: string; derivedPortions: number }[] = []
    let ok = components.length > 0
    for (const c of components) {
      if (!ok) break
      if (c.kind === 'product') {
        const product = products.get(c.id)
        // The same reading as the dish's cost: the amount on the plate, so the trim left the shelf too.
        const base = product ? lineInBase(product, { amount: sales.sold * c.amount, unit: c.unit }, input.units) : null
        if (product && base !== null)
          staged.set(product._id, (staged.get(product._id) ?? 0) + base / trimYield(product))
        else ok = false
      } else {
        const recipe = recipes.get(c.id)
        const portions = recipe ? recipePortions(c.amount, c.unit, recipe, input.units) : null
        if (portions !== null && portions > 0)
          items.push({ recipeId: c.id, derivedPortions: sales.sold * portions * PORTION_SCALE })
        else ok = false
      }
    }
    if (ok && items.length > 0) {
      const plan = computeEventPlan({
        event: { sections: [{ _id: SECTION_ID, items }] } as unknown as MenuEvent,
        portionsByItem: new Map(items.map((item, i) => [`${SECTION_ID}|${i}`, item.derivedPortions])),
        products: [...input.products],
        recipes: [...input.recipes],
        units: input.units
      })
      const reached = new Set<string>()
      for (const line of plan.rawLines) {
        if (line.status !== 'ok' || !line.productId) continue
        // `buyQty` is the amount that leaves the shelf (trim included) and is never rounded to purchase packs.
        staged.set(line.productId, (staged.get(line.productId) ?? 0) + line.buyQty / PORTION_SCALE)
        for (const recipeId of line.dishIds) reached.add(recipeId)
      }
      if (!items.every((i) => reached.has(i.recipeId))) ok = false
    }
    if (!ok) {
      skipped.push({ name: sales.name, sold: cleanFloat(sales.sold) })
      continue
    }
    for (const [productId, qty] of staged) used.set(productId, (used.get(productId) ?? 0) + qty)
  }
  return { used, skipped }
}

/** The recipe portions one sale of a recipe component adds: its amount in the yield unit (or none), or converted in the same family. */
function recipePortions(amount: number, unit: string, recipe: Recipe, units: UnitConversion): number | null {
  const yieldUnit = normalizeUnit(recipe.yieldUnit || 'unit')
  if (!unit || normalizeUnit(unit) === yieldUnit) return amount
  return convertWithinFamily(amount, unit, yieldUnit, units)
}

function toneOf(difference: number | null, expected: number | null): VarianceTone {
  if (difference === null || expected === null) return 'none'
  if (Math.abs(difference) <= Math.abs(expected) * VARIANCE_TOLERANCE) return 'none'
  return difference < 0 ? 'loss' : 'surplus'
}

function shareOfExpected(row: VarianceRow): number {
  if (!row.difference || row.expected === null) return 0
  return row.difference / Math.abs(row.expected)
}

/** Rows with money first (ascending: the biggest loss on top); rows without money by their share of expected. */
function compareRows(sortBy: 'money' | 'percent'): (a: VarianceRow, b: VarianceRow) => number {
  return (a, b) => {
    if (sortBy === 'money' && (a.money !== null || b.money !== null)) {
      if (a.money === null) return 1
      if (b.money === null) return -1
      if (a.money !== b.money) return a.money - b.money
    }
    const byShare = shareOfExpected(a) - shareOfExpected(b)
    // Two rows missing everything they expected are both -Infinity: the name decides.
    return byShare || a.name.localeCompare(b.name, 'he')
  }
}

/**
 * Plan 867: what the shelves should hold against what was counted, for every product in both counts.
 * Pure: it reads, it never writes and never mutates its input.
 */
export function computeStockVariance(input: StockVarianceInput): StockVarianceResult {
  const days = periodDays(input.opening.countedAt, input.closing.countedAt)
  const inPeriod = new Set(days)
  const received = sumByProduct(input.received, inPeriod)
  const waste = sumByProduct(input.waste, inPeriod)
  const sold = input.sales ? salesByDish(input, input.sales, inPeriod) : null
  const usage = sold ? theoreticalUsage(input, sold) : null

  const products = new Map(input.products.map((p) => [p._id, p]))
  const opening = new Map(input.opening.lines.map((l) => [l.productId, l.baseQuantity]))
  const closing = new Map(input.closing.lines.map((l) => [l.productId, l.baseQuantity]))

  const rows: VarianceRow[] = []
  let actualCost = 0
  let theoryCost = 0
  let partial = false
  const skippedProducts: string[] = []

  for (const productId of new Set([...opening.keys(), ...closing.keys()])) {
    const product = products.get(productId)
    if (!product) continue
    const start = opening.get(productId)
    const counted = closing.get(productId)
    if (start === undefined || counted === undefined) {
      skippedProducts.push(product.nameHebrew)
      continue
    }
    const receivedQty = received ? cleanFloat(received.get(productId) ?? 0) : null
    const wasteQty = waste ? cleanFloat(waste.get(productId) ?? 0) : null
    const usedQty = usage ? cleanFloat(usage.used.get(productId) ?? 0) : null
    const expected =
      receivedQty === null || wasteQty === null || usedQty === null
        ? null
        : cleanFloat(start + receivedQty - wasteQty - usedQty)
    const difference = expected === null ? null : cleanFloat(counted - expected)
    const price = input.unitPrice(product)
    if (price === null) partial = true
    else {
      if (receivedQty !== null) actualCost += (start + receivedQty - counted) * price
      if (usedQty !== null) theoryCost += usedQty * price
    }
    rows.push({
      productId,
      name: product.nameHebrew,
      unit: product.baseUnit || 'gram',
      opening: start,
      received: receivedQty,
      waste: wasteQty,
      used: usedQty,
      expected,
      counted,
      difference,
      money: difference === null || price === null ? null : cleanFloat(difference * price),
      tone: toneOf(difference, expected)
    })
  }

  let netSales: number | null = null
  for (const sales of sold?.values() ?? []) {
    if (sales.netSales !== null) netSales = (netSales ?? 0) + sales.netSales
  }
  const actual = received ? cleanFloat(actualCost) : null
  const theory = usage ? cleanFloat(theoryCost) : null
  const pctOfSales = (cost: number | null): number | null =>
    cost === null || netSales === null || netSales <= 0 ? null : (cost / netSales) * 100

  const hasDifferences = received !== null && waste !== null && usage !== null
  const countTone = (tone: VarianceTone): number | null =>
    hasDifferences ? rows.filter((r) => r.tone === tone).length : null

  const salesDays = new Set((input.sales ?? []).filter((d) => d.rows.length > 0).map((d) => d.date))
  return {
    rows: rows.sort(compareRows(input.sortBy)),
    skippedDishes: usage?.skipped ?? [],
    skippedProducts: skippedProducts.sort((a, b) => a.localeCompare(b, 'he')),
    summary: {
      actualCost: actual,
      theoryCost: theory,
      difference: actual === null || theory === null ? null : cleanFloat(actual - theory),
      netSales,
      actualPct: pctOfSales(actual),
      theoryPct: pctOfSales(theory),
      partial,
      losses: countTone('loss'),
      surpluses: countTone('surplus')
    },
    days,
    noSalesDays: input.sales ? days.filter((d) => !salesDays.has(d)) : []
  }
}
