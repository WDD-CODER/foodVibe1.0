import type { Ingredient } from '@models/ingredient.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { optionRateInBase } from '../utils/purchase-option-rate.util'
import { isRecipeMeasureUnit } from '../utils/supplier-unit.util'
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
import { PRICE_CHOICE_FROM } from '@models/menu-event.model'
import { roundPortions } from './rounding'
import { cheapestSupplier, chooseSupplier, isPriceHidden } from './supplier-choice'
import { normalizeUnit, toBase, toYield } from './units'

/** One ingredient row's amount, before it is merged into a raw line. */
interface Contribution {
  key: string
  productId: string | null
  product: Product | null
  name: string
  unit: string
  net: number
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
  status: RawLineStatus
  dishIds: Set<string>
  recipeIds: Set<string>
  recipeSupplierId: string | null
}

interface Price {
  supplierId: string | null
  perBase: number | null
  /** Plan 536: the supplier the recipes use, before an event move. */
  recipeSupplierId: string | null
  /** Plan 536: set when the event moved this item from that supplier. */
  movedFrom: string | null
  /** Plan 805: the supplier the recipe line picked (null = none, so the average); never the cheapest order supplier. */
  chosen?: string | null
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

  const priceOf = (product: Product, chosenSupplierId?: string | null): Price => {
    const cacheKey = `${product._id}|${chosenSupplierId ?? ''}`
    const cached = priceCache.get(cacheKey)
    if (cached) return cached
    // Plan 805: the cost is the one price rule (the average unless a supplier is chosen); the order still goes to
    // the chosen supplier, else the cheapest one (orders keep ordering from the cheapest).
    const choice = chooseSupplier(product, chosenSupplierId)
    const orderSupplierId = choice.supplierId ?? cheapestSupplier(product)?.supplierId ?? null
    let price: Price = {
      supplierId: orderSupplierId,
      perBase: choice.pricePerBaseUnit,
      recipeSupplierId: orderSupplierId,
      movedFrom: null
    }
    if (price.perBase == null) {
      for (const opt of product.purchaseOptions ?? []) {
        if (!(opt.priceOverride != null && opt.priceOverride > 0)) continue
        const rate = optionRateInBase(product, opt, units)
        if (rate > 0) {
          price = { supplierId: null, perBase: opt.priceOverride / rate, recipeSupplierId: null, movedFrom: null }
          break
        }
      }
    }
    // Plan 536: an event move applies only when the target supplier still has a positive (or hidden) price on the product.
    const recipeSupplier = price.recipeSupplierId
    const move = recipeSupplier
      ? moves.find((m) => m.productId === product._id && m.fromSupplierId === recipeSupplier)
      : undefined
    if (move) {
      const target = targetSource(product, move.toSupplierId)
      if (target) {
        price = {
          supplierId: move.toSupplierId,
          perBase: target.price ?? null,
          recipeSupplierId: recipeSupplier,
          movedFrom: recipeSupplier
        }
      }
    }
    // Plan 805: the event's price choice for this product («ממוצע» is the default = no entry). A regular move above wins.
    if (!price.movedFrom) {
      const pick = moves.find((m) => m.productId === product._id && m.fromSupplierId === PRICE_CHOICE_FROM)
      const target = pick ? targetSource(product, pick.toSupplierId) : null
      if (pick && pick.toSupplierId === PRICE_CHOICE_FROM) {
        // Plan 815: a stored average choice (from 811) reads as no pick: the line orders at the cheapest supplier's price.
        const cheapest = cheapestSupplier(product)
        if (cheapest) {
          price = {
            supplierId: cheapest.supplierId,
            perBase: cheapest.price,
            recipeSupplierId: price.recipeSupplierId,
            movedFrom: null
          }
        }
      } else if (pick && target) {
        price = {
          supplierId: pick.toSupplierId,
          perBase: target.price ?? null,
          recipeSupplierId: price.recipeSupplierId,
          movedFrom: null
        }
      }
    }
    // `chosen` is what the recipes pick (a supplier id, or null for the average); it is what a line is merged by.
    const result: Price = { ...price, chosen: choice.basis === 'supplier' ? choice.supplierId : null }
    priceCache.set(cacheKey, result)
    return result
  }

  const wasteDivisor = (product: Product): number => (product.yieldFactor > 0 ? product.yieldFactor : 1)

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
        status: 'unlinked',
        recipeId: recipe._id,
        recipeSupplierId: null
      })
      return
    }

    const product = ing.type === 'recipe' ? undefined : productsById.get(ref)
    if (product) {
      const base = toBase(amount, unit, product, units)
      if (base == null) {
        ctx.contributions.push({
          key: `${product._id}|${normalizeUnit(unit)}`,
          productId: product._id,
          product,
          name: product.nameHebrew,
          unit,
          net: amount,
          status: 'no_conversion',
          recipeId: recipe._id,
          recipeSupplierId: null
        })
      } else {
        const recipeSupplierId = priceOf(product, ing.supplierId).chosen ?? null
        ctx.contributions.push({
          key: `${product._id}|${recipeSupplierId ?? ''}`,
          productId: product._id,
          product,
          name: product.nameHebrew,
          unit: product.baseUnit || 'gram',
          net: base,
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
      status: 'deleted',
      recipeId: recipe._id,
      recipeSupplierId: null
    })
  }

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

      let cost = 0
      let partial = ctx.errored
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
        if (acc) acc.net += c.net
        else {
          lines.set(c.key, {
            key: c.key,
            productId: c.productId,
            product: c.product,
            name: c.name,
            unit: c.unit,
            net: c.net,
            status: c.status,
            dishIds: new Set(),
            recipeIds: new Set(),
            recipeSupplierId: c.recipeSupplierId
          })
        }
        const line = lines.get(c.key) as LineAcc
        line.dishIds.add(recipe._id)
        line.recipeIds.add(c.recipeId)

        const perBase = c.status === 'ok' && c.product ? priceOf(c.product, c.recipeSupplierId).perBase : null
        if (perBase == null || !c.product) partial = true
        else cost += (c.net / wasteDivisor(c.product)) * perBase
      }
      dishCosts.push({ itemKey, recipeId: recipe._id, cost, partial })
    })
  })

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
    const buyQty = acc.net / wasteDivisor(product)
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
      lineCost: price.perBase == null ? null : buyQty * price.perBase,
      dishIds,
      status: 'ok'
    }
    const baseKey = normalizeUnit(product.baseUnit || 'gram')
    for (const opt of product.purchaseOptions ?? []) {
      if (normalizeUnit(opt.unitSymbol) === baseKey || isRecipeMeasureUnit(opt.unitSymbol)) continue
      const rate = optionRateInBase(product, opt, units)
      if (rate > 0) {
        line.purchase = { unit: opt.unitSymbol, count: buyQty / rate }
        break
      }
    }
    rawLines.push(line)
    if (line.lineCost == null) {
      addMissing({ kind: 'unpriced', productId: product._id, name: acc.name, recipeIds: [...acc.recipeIds] })
    }
  }

  const eventFoodCost = dishCosts.reduce((sum, d) => sum + d.cost, 0)
  const partial = dishCosts.some((d) => d.partial) || errors.length > 0 || missing.length > 0

  return { rawLines, prepLines, ingredientLines, dishCosts, eventFoodCost, partial, missing, errors }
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
