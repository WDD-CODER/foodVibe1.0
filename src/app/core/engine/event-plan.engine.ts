import type { Ingredient } from '@models/ingredient.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { optionRateInBase } from '../utils/purchase-option-rate.util'
import {
  isLineCostEstimated,
  lineInBase,
  lineToBuy,
  recipeLineCost,
  recipeLineCostAt,
  type ProductLine
} from '../utils/product-line-cost.util'
import type {
  DishCost,
  EngineError,
  EventPlan,
  EventPlanInput,
  IngredientLine,
  MissingItem,
  PrepLine,
  RawLine,
  RawLineStatus
} from './event-plan.types'
import { PRICE_CHOICE_FROM, UNPICKED_FROM, type SupplierMove } from '@models/menu-event.model'
import { roundPortions } from './rounding'
import { cheapestSupplier, chooseSupplier, isPriceHidden, joinSameSupplier, purchaseAt } from './supplier-choice'
import { normalizeUnit, toYield } from './units'

/** One ingredient row's amount, before it is merged into a raw line. */
interface Contribution {
  key: string
  productId: string | null
  product: Product | null
  name: string
  unit: string
  /** The amount as the recipe writes it, in `unit`. */
  net: number
  /** What has to be bought for it, in `unit` (trim included). */
  buy: number
  /** The recipe's own product row, priced after the walk; missing = not a product with a known amount. */
  line?: ProductLine
  status: RawLineStatus
  /** The recipe whose ingredient row this came from. */
  recipeId: string
  /** Plan 536/805: the supplier the recipe line picked; null = none picked (the average). */
  recipeSupplierId: string | null
}

interface LineAcc {
  key: string
  productId: string | null
  product: Product | null
  name: string
  unit: string
  net: number
  buy: number
  /** The sum of its contributions' costs; null as soon as one has none. */
  cost: number | null
  status: RawLineStatus
  dishIds: Set<string>
  recipeIds: Set<string>
  recipeSupplierId: string | null
}

interface Price {
  supplierId: string | null
  /** The supplier the event itself chose to price this item by; null = the recipe line's own price rule. */
  pricedAt: string | null
  /** Plan 536: the supplier the recipes use, before an event move. */
  recipeSupplierId: string | null
  /** Plan 536: set when the event moved this item from that supplier. */
  movedFrom: string | null
  /** Nobody chose the supplier: neither a recipe line nor the event. */
  isAuto: boolean
  /** The `fromSupplierId` this item's move is stored under. */
  moveKey: string
}

interface ItemContext {
  dish: Recipe
  contributions: Contribution[]
  errored: boolean
}

/** The source an event move or price choice may point at: priced, or its price hidden from this user (plan 1028). */
function targetSource(product: Product, supplierId: string) {
  return (product.sources ?? []).find((s) => s.supplierId === supplierId && (s.price > 0 || isPriceHidden(s)))
}

function isDish(recipe: Recipe): boolean {
  return recipe.recipeType === 'dish' || !!recipe.prepItems?.length || !!recipe.prepCategories?.length
}

/**
 * Plan 433 — the one quantity and cost engine (spec 04.1). Pure: no I/O, no Angular, never mutates its input.
 * Expands preps (any depth) into raw product lines, prep lines and a cost per dish and per event.
 */
export function computeEventPlan(input: EventPlanInput): EventPlan {
  const productsById = new Map(input.products.map((p) => [p._id, p]))
  const recipesById = new Map(input.recipes.map((r) => [r._id, r]))
  const units = input.units

  const lines = new Map<string, LineAcc>()
  const prepLines: PrepLine[] = []
  const dishCosts: DishCost[] = []
  const ingredientLines: IngredientLine[] = []
  const errors: EngineError[] = []
  const missing: MissingItem[] = []
  const priceCache = new Map<string, Price>()

  const moves = input.event.supplierMoves ?? []

  /** Plan 805: the supplier a recipe line picks (null = none, so the average); it is what a line is merged by. */
  const chosenOf = (product: Product, supplierId?: string | null): string | null =>
    chooseSupplier(product, supplierId).supplierId

  /** What the whole event buys of a product, per recipe pick (null = none picked). Complete only after the walk. */
  const boughtOf = (product: Product): { chosen: string | null; qty: number }[] =>
    [...lines.values()]
      .filter((l) => l.status === 'ok' && l.productId === product._id)
      .map((l) => ({ chosen: l.recipeSupplierId, qty: l.buy }))

  /**
   * The supplier for the unpicked amount: where it adds least to what the event already buys there, in whole packs.
   * `isUnmoved`: as if the event had no moves (what a moved amount is said to come from).
   */
  const autoSupplierOf = (product: Product, isUnmoved = false): string | null => {
    const already = new Map<string, number>()
    let qty = 0
    for (const part of boughtOf(product)) {
      if (!part.chosen) {
        qty += part.qty
        continue
      }
      const supplierId = isUnmoved ? part.chosen : priceOf(product, part.chosen).supplierId
      if (supplierId) already.set(supplierId, (already.get(supplierId) ?? 0) + part.qty)
    }
    return cheapestSupplier(product, { qty, already })?.supplierId ?? null
  }

  /**
   * The event's move for the unpicked amount. Its own entry (UNPICKED_FROM) holds whatever supplier the quantity makes
   * cheapest. Moves saved before that key existed carry the automatic supplier of that time, always the lowest price
   * per base unit: such an entry counts while no recipe line of the event picks that supplier (else it is that line's
   * move). An entry from any other supplier is left over from a dish that picked it, and is not ours.
   */
  const unpickedMoveOf = (product: Product): SupplierMove | undefined => {
    const own = moves.filter((m) => m.productId === product._id)
    const cheapest = cheapestSupplier(product)?.supplierId
    const isPicked = boughtOf(product).some((part) => part.chosen === cheapest)
    return (
      own.find((m) => m.fromSupplierId === UNPICKED_FROM) ??
      (isPicked ? undefined : own.find((m) => m.fromSupplierId === cheapest))
    )
  }

  /** Call only after the walk: the automatic supplier depends on the event's whole quantity. */
  const priceOf = (product: Product, chosenSupplierId?: string | null): Price => {
    const cacheKey = `${product._id}|${chosenSupplierId ?? ''}`
    const cached = priceCache.get(cacheKey)
    if (cached) return cached
    // Plan 805: the cost is the one price rule (the average unless a supplier is chosen); the order still goes to
    // the chosen supplier, else the cheapest one for the event's quantity.
    const choice = chooseSupplier(product, chosenSupplierId)
    const orderSupplierId = choice.supplierId ?? autoSupplierOf(product)
    let price: Price = {
      supplierId: orderSupplierId,
      pricedAt: null,
      recipeSupplierId: orderSupplierId,
      movedFrom: null,
      isAuto: !choice.supplierId,
      moveKey: choice.supplierId ?? UNPICKED_FROM
    }
    // Plan 536: an event move applies only when the target supplier still has a positive (or hidden) price on the product.
    const move = choice.supplierId
      ? moves.find((m) => m.productId === product._id && m.fromSupplierId === choice.supplierId)
      : unpickedMoveOf(product)
    let isMoved = false
    if (move) {
      const target = targetSource(product, move.toSupplierId)
      if (target) {
        isMoved = true
        const from = move.fromSupplierId === UNPICKED_FROM ? autoSupplierOf(product, true) : move.fromSupplierId
        price = {
          moveKey: move.fromSupplierId,
          supplierId: move.toSupplierId,
          pricedAt: move.toSupplierId,
          recipeSupplierId: from,
          movedFrom: from === move.toSupplierId && !choice.supplierId ? null : from,
          isAuto: false
        }
      }
    }
    // Plan 805: the event's price choice for this product («ממוצע» is the default = no entry). A regular move above wins.
    if (!isMoved) {
      const pick = moves.find((m) => m.productId === product._id && m.fromSupplierId === PRICE_CHOICE_FROM)
      const target = pick ? targetSource(product, pick.toSupplierId) : null
      if (pick && pick.toSupplierId === PRICE_CHOICE_FROM) {
        // Plan 815: a stored average choice (from 811) reads as no pick: the line orders at the cheapest supplier's price.
        const qty = boughtOf(product).reduce((sum, part) => sum + part.qty, 0)
        const cheapest = cheapestSupplier(product, { qty })
        if (cheapest) {
          price = {
            ...price,
            supplierId: cheapest.supplierId,
            pricedAt: cheapest.supplierId,
            isAuto: true
          }
        }
      } else if (pick && target) {
        price = { ...price, supplierId: pick.toSupplierId, pricedAt: pick.toSupplierId, isAuto: false }
      }
    }
    priceCache.set(cacheKey, price)
    return price
  }

  /** The recipe page's own line cost; an event's price choice only changes which supplier the same food is priced at. */
  const costOf = (product: Product, line: ProductLine): number | null => {
    const { pricedAt } = priceOf(product, line.supplierId)
    return pricedAt ? recipeLineCostAt(product, line, pricedAt, units) : recipeLineCost(product, line, units)
  }

  const addError = (ctx: ItemContext, error: EngineError): void => {
    ctx.errored = true
    if (!errors.some((e) => e.kind === error.kind && e.name === error.name)) errors.push(error)
  }

  const addMissing = (item: MissingItem): void => {
    const found = missing.find((m) => m.kind === item.kind && m.name === item.name && m.productId === item.productId)
    if (!found) {
      missing.push({ ...item, recipeIds: [...new Set(item.recipeIds)] })
      return
    }
    for (const id of item.recipeIds) if (!found.recipeIds.includes(id)) found.recipeIds.push(id)
  }

  const walk = (recipe: Recipe, factor: number, path: string[], ctx: ItemContext): void => {
    const ingredients = recipe.ingredients ?? []
    const mise = isDish(recipe) ? collectMise(recipe) : []
    if (!ingredients.length && !mise.length) addError(ctx, { kind: 'no_ingredients', name: recipe.nameHebrew })

    for (const ing of ingredients) walkIngredient(recipe, ing, factor, path, ctx)

    for (const row of mise) {
      prepLines.push({
        prepId: 'mise:' + row.name,
        name: row.name,
        qty: row.quantity * factor,
        unit: row.unit,
        dishId: ctx.dish._id,
        station: (ctx.dish.defaultStation ?? '').trim(),
        category: row.categoryName,
        source: 'mise'
      })
    }
  }

  const walkIngredient = (recipe: Recipe, ing: Ingredient, factor: number, path: string[], ctx: ItemContext): void => {
    const amount = (ing.amount ?? 0) * factor
    const unit = ing.unit ?? ''
    const ref = ing.referenceId

    if (!ref) {
      const name = (ing.nameSnapshot ?? '').trim()
      ctx.contributions.push({
        key: `unlinked|${name}|${unit}`,
        productId: null,
        product: null,
        name,
        unit,
        net: amount,
        buy: amount,
        status: 'unlinked',
        recipeId: recipe._id,
        recipeSupplierId: null
      })
      return
    }

    const product = ing.type === 'recipe' ? undefined : productsById.get(ref)
    if (product) {
      const line: ProductLine = { amount, unit, supplierId: ing.supplierId }
      const base = lineInBase(product, line, units)
      if (base == null) {
        ctx.contributions.push({
          key: `${product._id}|${normalizeUnit(unit)}`,
          productId: product._id,
          product,
          name: product.nameHebrew,
          unit,
          net: amount,
          buy: amount,
          status: 'no_conversion',
          recipeId: recipe._id,
          recipeSupplierId: null
        })
      } else {
        const recipeSupplierId = chosenOf(product, ing.supplierId)
        ctx.contributions.push({
          key: `${product._id}|${recipeSupplierId ?? ''}`,
          productId: product._id,
          product,
          name: product.nameHebrew,
          unit: product.baseUnit || 'gram',
          net: base,
          buy: lineToBuy(product, line, units) ?? base,
          line,
          status: 'ok',
          recipeId: recipe._id,
          recipeSupplierId
        })
      }
      return
    }

    const prep = ing.type === 'product' ? undefined : recipesById.get(ref)
    if (prep) {
      if (path.includes(prep._id)) {
        addError(ctx, { kind: 'cycle', name: prep.nameHebrew })
        return
      }
      if (!(prep.yieldAmount > 0)) {
        addError(ctx, { kind: 'no_yield', name: prep.nameHebrew })
        return
      }
      const qty = toYield(amount, unit, prep, units)
      if (qty == null) {
        addError(ctx, { kind: 'no_conversion', name: prep.nameHebrew })
        return
      }
      const prepLine: PrepLine = {
        prepId: prep._id,
        name: prep.nameHebrew,
        qty,
        unit: prep.yieldUnit || 'unit',
        dishId: ctx.dish._id,
        station: (ctx.dish.defaultStation ?? '').trim(),
        category: prep.course ?? '',
        source: 'prep'
      }
      if (ing.note) prepLine.note = ing.note
      prepLines.push(prepLine)
      walk(prep, qty / prep.yieldAmount, [...path, prep._id], ctx)
      return
    }

    ctx.contributions.push({
      key: `deleted|${ref}`,
      productId: null,
      product: null,
      name: (ing.nameSnapshot ?? '').trim() || ref,
      unit,
      net: amount,
      buy: amount,
      status: 'deleted',
      recipeId: recipe._id,
      recipeSupplierId: null
    })
  }

  /** Dishes are priced after the walk, when the event's quantity of every product is known. */
  const toPrice: { dishCost: DishCost; contributions: Contribution[] }[] = []

  input.event.sections.forEach((section) => {
    section.items.forEach((item, index) => {
      const itemKey = `${section._id}|${index}`
      // Plan 614: a dish not built yet has no cost and is not a missing recipe
      if (!item.recipeId) return
      const recipe = recipesById.get(item.recipeId)
      if (!recipe) {
        addMissing({ kind: 'deleted', name: item.recipeId, recipeIds: [item.recipeId] })
        dishCosts.push({ itemKey, recipeId: item.recipeId, cost: 0, partial: true })
        return
      }
      const ctx: ItemContext = { dish: recipe, contributions: [], errored: false }
      const dish = isDish(recipe)
      const rawPortions = input.portionsByItem.get(itemKey) ?? 0
      const portions = dish ? roundPortions(rawPortions) : rawPortions

      if (!(recipe.yieldAmount > 0)) {
        addError(ctx, { kind: 'no_yield', name: recipe.nameHebrew })
        dishCosts.push({ itemKey, recipeId: recipe._id, cost: 0, partial: true })
        return
      }

      if (portions > 0) {
        if (!dish) {
          prepLines.push({
            prepId: recipe._id,
            name: recipe.nameHebrew,
            qty: portions,
            unit: recipe.yieldUnit || 'unit',
            dishId: recipe._id,
            station: (recipe.defaultStation ?? '').trim(),
            category: recipe.course ?? '',
            source: 'prep'
          })
        }
        walk(recipe, portions / recipe.yieldAmount, [recipe._id], ctx)
      }

      const dishCost: DishCost = { itemKey, recipeId: recipe._id, cost: 0, partial: ctx.errored }
      dishCosts.push(dishCost)
      toPrice.push({ dishCost, contributions: ctx.contributions })
      for (const c of ctx.contributions) {
        ingredientLines.push({
          productId: c.productId,
          name: c.name,
          qty: c.net,
          unit: c.unit,
          dishId: recipe._id,
          ownerId: c.recipeId
        })
        const acc = lines.get(c.key)
        if (acc) {
          acc.net += c.net
          acc.buy += c.buy
        } else {
          lines.set(c.key, {
            key: c.key,
            productId: c.productId,
            product: c.product,
            name: c.name,
            unit: c.unit,
            net: c.net,
            buy: c.buy,
            cost: 0,
            status: c.status,
            dishIds: new Set(),
            recipeIds: new Set(),
            recipeSupplierId: c.recipeSupplierId
          })
        }
        const line = lines.get(c.key) as LineAcc
        line.dishIds.add(recipe._id)
        line.recipeIds.add(c.recipeId)
      }
    })
  })

  for (const { dishCost, contributions } of toPrice) {
    for (const c of contributions) {
      const cost = c.product && c.line ? costOf(c.product, c.line) : null
      const acc = lines.get(c.key) as LineAcc
      acc.cost = acc.cost == null || cost == null ? null : acc.cost + cost
      if (cost == null) dishCost.partial = true
      else dishCost.cost += cost
      if (
        c.product &&
        c.line &&
        !priceOf(c.product, c.line.supplierId).pricedAt &&
        isLineCostEstimated(c.product, c.line)
      ) {
        dishCost.partial = true
        addMissing({ kind: 'unpriced', productId: c.productId ?? undefined, name: c.name, recipeIds: [c.recipeId] })
      }
    }
  }

  const rawLines: RawLine[] = []
  for (const acc of lines.values()) {
    const dishIds = [...acc.dishIds]
    if (acc.status !== 'ok' || !acc.product) {
      rawLines.push({
        productId: acc.productId,
        name: acc.name,
        unit: acc.unit,
        netQty: acc.net,
        buyQty: acc.net,
        supplierId: null,
        recipeSupplierId: null,
        movedFrom: null,
        lineCost: null,
        dishIds,
        status: acc.status
      })
      if (acc.status === 'unlinked' || acc.status === 'deleted') {
        const item: MissingItem = { kind: acc.status, name: acc.name, recipeIds: [...acc.recipeIds] }
        if (acc.status === 'deleted') item.productId = acc.key.slice('deleted|'.length)
        addMissing(item)
      }
      continue
    }
    const product = acc.product
    const buyQty = acc.buy
    const price = priceOf(product, acc.recipeSupplierId)
    const line: RawLine = {
      productId: acc.productId,
      name: acc.name,
      unit: acc.unit,
      netQty: acc.net,
      buyQty,
      supplierId: price.supplierId,
      recipeSupplierId: price.recipeSupplierId,
      movedFrom: price.movedFrom,
      lineCost: acc.cost,
      dishIds,
      status: 'ok',
      ...(price.isAuto ? { isAutoSupplier: true } : {}),
      moveKeys: [price.moveKey]
    }
    const purchase = purchaseAt(product, price.supplierId, buyQty, (o) => optionRateInBase(product, o, units))
    if (purchase) line.purchase = purchase
    rawLines.push(line)
    if (line.lineCost == null) {
      addMissing({ kind: 'unpriced', productId: product._id, name: acc.name, recipeIds: [...acc.recipeIds] })
    }
  }

  const eventFoodCost = dishCosts.reduce((sum, d) => sum + d.cost, 0)
  const partial = dishCosts.some((d) => d.partial) || errors.length > 0 || missing.length > 0

  return {
    rawLines: joinSameSupplier(rawLines),
    prepLines,
    ingredientLines,
    dishCosts,
    eventFoodCost,
    partial,
    missing,
    errors
  }
}

interface MiseRow {
  name: string
  quantity: number
  unit: string
  categoryName: string
}

/** A dish's own prepItems and prepCategories, de-duplicated like `ScalingService.getScaledPrepItems`. */
function collectMise(recipe: Recipe): MiseRow[] {
  const rows: MiseRow[] = []
  for (const p of recipe.prepItems ?? []) {
    rows.push({
      name: p.preparationName,
      quantity: p.quantity ?? 0,
      unit: p.unit ?? 'unit',
      categoryName: p.categoryName ?? ''
    })
  }
  for (const cat of recipe.prepCategories ?? []) {
    for (const it of cat.items ?? []) {
      if (rows.some((r) => r.name === it.itemName && r.categoryName === (cat.categoryName ?? ''))) continue
      rows.push({
        name: it.itemName,
        quantity: it.quantity ?? 0,
        unit: it.unit ?? 'unit',
        categoryName: cat.categoryName ?? ''
      })
    }
  }
  return rows
}
