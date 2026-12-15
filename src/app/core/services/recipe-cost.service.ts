import { Injectable, inject } from '@angular/core'
import { KitchenStateService } from './kitchen-state.service'
import { UnitRegistryService } from './unit-registry.service'
import { Recipe } from '../models/recipe.model'
import { Product } from '../models/product.model'
import { Ingredient } from '../models/ingredient.model'
import { getEffectivePrice } from '../utils/product-source.util'
import { isProductUnpriced } from '../utils/product-validation.util'
import type { MissingItem } from '../engine/event-plan.types'
import { optionRateInBase } from '../utils/purchase-option-rate.util'
import { pricedSupplierIds, purchaseOptionFor } from '../utils/supplier-unit.util'
import { isUnitRecognised, normalizeUnit } from '@schemas/units/to-base'
import { MAX_RECURSION_DEPTH, UNIT_ALIASES, MASS_UNITS, VOLUME_OR_WEIGHT_KEYS } from '../utils/recipe-cost.constants'

export type IngredientWeightRow = {
  amount_net?: number
  unit?: string
  referenceId?: string
  item_type?: string
  nameHebrew?: string
  /** Plan 889: the line's picked supplier, so its own purchase unit gives the weight. */
  supplierId?: string | null
}

/** The part of an ingredient row `findMissing` reads: a stored `Ingredient` or a recipe-builder form row. */
export interface MissingScanRow {
  referenceId?: string
  type?: string
  item_type?: string
  nameSnapshot?: string
  nameHebrew?: string
  unit?: string
}

/** A recipe cost plus what keeps it from being final (plan 444). */
export interface RecipeCostStatus {
  cost: number
  partial: boolean
  missing: MissingItem[]
}

@Injectable({ providedIn: 'root' })
export class RecipeCostService {
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly unitRegistry_ = inject(UnitRegistryService)

  /** The registry as the shared unit rule reads it (plan 827; plan 889: the table converts a line through it). */
  unitLookup_(): { getConversion(key: string): number; has(key: string): boolean } {
    const keys = new Set(this.unitRegistry_.allUnitKeys_())
    return { getConversion: (key) => this.unitRegistry_.getConversion(key), has: (key) => keys.has(key) }
  }

  /** A sub-recipe row's unit: its yield unit, one of its yield conversions, or a registry unit. */
  private isSubRecipeUnitRecognised_(unit: string, subRecipe: Recipe): boolean {
    const raw = (unit ?? '').trim()
    if (!raw) return false
    const key = normalizeUnit(raw)
    if (key === normalizeUnit(subRecipe.yieldUnit || 'unit')) return true
    if ((subRecipe.yieldConversions ?? []).some((c) => (c?.unit ?? '').trim().toLowerCase() === raw.toLowerCase())) {
      return true
    }
    const units = this.unitLookup_()
    return units.has(key) || units.has(raw)
  }

  /**
   * Cost for a single ingredient (used by export). Recursive for type 'recipe'.
   */
  getCostForIngredient(ing: Ingredient, depth = 0): number {
    if (depth >= MAX_RECURSION_DEPTH) return 0
    return this.computeIngredientCost(ing, depth)
  }

  /**
   * Computes the total cost of a recipe from its ingredients (recursive, max depth 5).
   */
  computeRecipeCost(recipe: Recipe, depth = 0): number {
    if (depth >= MAX_RECURSION_DEPTH) return 0
    if (!recipe?.ingredients?.length) return 0

    return recipe.ingredients.reduce((acc, ing) => {
      const cost = this.computeIngredientCost(ing, depth)
      return acc + (cost ?? 0)
    }, 0)
  }

  /**
   * The recipe's cost plus everything that makes it partial: unpriced products, free-text (unlinked)
   * ingredients and references to deleted products or preps, recursively through preps (plan 444).
   */
  computeRecipeCostStatus(recipe: Recipe): RecipeCostStatus {
    const missing = this.findMissing(recipe?.ingredients ?? [], recipe?._id ?? '')
    return { cost: this.computeRecipeCost(recipe), partial: missing.length > 0, missing }
  }

  /**
   * Walks ingredient rows (and, through prep rows, the preps' rows) and lists what is missing, once per item:
   * an unpriced product (merged by product id), an unlinked row or a deleted reference (merged by name).
   * `recipeIds` holds the ids of the recipes whose own rows hold the item. Same rules as the event engine.
   */
  findMissing(
    rows: readonly MissingScanRow[],
    ownerRecipeId: string,
    depth = 0,
    path: readonly string[] = [ownerRecipeId]
  ): MissingItem[] {
    const found: MissingItem[] = []
    this.collectMissing(rows, ownerRecipeId, depth, path, found)
    return found
  }

  private collectMissing(
    rows: readonly MissingScanRow[],
    ownerId: string,
    depth: number,
    path: readonly string[],
    found: MissingItem[]
  ): void {
    if (depth >= MAX_RECURSION_DEPTH || !rows.length) return
    const products = this.kitchenState_.productsById_()
    const recipes = this.kitchenState_.recipesById_()
    const add = (item: MissingItem): void => {
      const same = found.find(
        (m) => m.kind === item.kind && m.name === item.name && m.productId === item.productId && m.unit === item.unit
      )
      if (!same) found.push(item)
      else if (!same.recipeIds.includes(ownerId)) same.recipeIds.push(ownerId)
    }

    for (const row of rows) {
      const name = (row.nameSnapshot ?? row.nameHebrew ?? '').trim()
      const ref = row.referenceId
      if (!ref) {
        if (name) add({ kind: 'unlinked', name, recipeIds: [ownerId] })
        continue
      }
      const kind = row.type ?? row.item_type
      const product = kind === 'recipe' ? undefined : (products.get(ref) as Product | undefined)
      if (product) {
        if (isProductUnpriced(product)) {
          add({ kind: 'unpriced', productId: product._id, name: product.nameHebrew, recipeIds: [ownerId] })
        }
        // A row with no `unit` field at all is not checked; a cleared unit ('' or null) is.
        const rowUnit = row.unit ?? ''
        if (row.unit !== undefined && !isUnitRecognised(rowUnit, product, this.unitLookup_())) {
          add({
            kind: 'unit',
            productId: product._id,
            name: product.nameHebrew,
            unit: rowUnit.trim(),
            recipeIds: [ownerId]
          })
        }
        continue
      }
      const prep = kind === 'product' ? undefined : (recipes.get(ref) as Recipe | undefined)
      if (prep) {
        const rowUnit = row.unit ?? ''
        if (row.unit !== undefined && !this.isSubRecipeUnitRecognised_(rowUnit, prep)) {
          add({ kind: 'unit', productId: prep._id, name: prep.nameHebrew, unit: rowUnit.trim(), recipeIds: [ownerId] })
        }
        if (path.includes(prep._id)) continue
        const inner: MissingItem[] = []
        this.collectMissing(prep.ingredients ?? [], prep._id, depth + 1, [...path, prep._id], inner)
        for (const item of inner) {
          const same = found.find(
            (m) =>
              m.kind === item.kind && m.name === item.name && m.productId === item.productId && m.unit === item.unit
          )
          if (!same) found.push(item)
          else for (const id of item.recipeIds) if (!same.recipeIds.includes(id)) same.recipeIds.push(id)
        }
        continue
      }
      add({ kind: 'deleted', productId: ref, name: name || ref, recipeIds: [ownerId] })
    }
  }

  /**
   * Cost per unit of recipe output (in recipe's yieldUnit).
   * Used when recipe is used as an ingredient.
   */
  getRecipeCostPerUnit(recipe: Recipe, depth = 0): number {
    const totalCost = this.computeRecipeCost(recipe, depth)
    const yieldAmount = recipe.yieldAmount || 1
    return totalCost / yieldAmount
  }

  /**
   * Converts amount to base units (grams) using registry.
   */
  convertToBaseUnits(amount: number, unit: string): number {
    const key = UNIT_ALIASES[unit] ?? unit
    const factor = this.unitRegistry_.getConversion(key) || 1
    return amount * factor
  }

  /**
   * Converts amount in a given unit to the recipe's yield_unit quantity.
   * Uses recipe's yieldConversions when the unit is one of its declared units (primary or secondary)
   * otherwise falls back to global registry via normalizeToRecipeYieldUnit.
   */
  amountInRecipeYieldUnit(amount: number, unit: string, recipe: Recipe): number {
    const convs = recipe.yieldConversions
    if (convs?.length) {
      const u = (unit ?? '').trim().toLowerCase()
      const entry = convs.find((c) => (c?.unit ?? '').trim().toLowerCase() === u)
      if (entry != null && entry.amount != null && entry.amount > 0) {
        const yieldAmount = recipe.yieldAmount ?? 1
        return amount * (yieldAmount / entry.amount)
      }
    }
    const yieldUnit = recipe.yieldUnit || 'unit'
    return this.normalizeToRecipeYieldUnit(amount, unit, yieldUnit)
  }

  /**
   * Returns the weight in grams for a single row, or null if the unit cannot be converted to grams.
   */
  getRowWeightG(row: IngredientWeightRow, depth = 0): number | null {
    if (depth >= MAX_RECURSION_DEPTH) return null
    const contribution = this.getRowWeightContributionG(row, depth)
    return contribution === 0 && !this.hasGramConversion(row) ? null : contribution
  }

  /**
   * Computes total weight in grams from ingredient form rows.
   * Only includes ingredients that have a verifiable conversion path to grams.
   */
  computeTotalWeightG(ingredientRows: IngredientWeightRow[], depth = 0): number {
    if (depth >= MAX_RECURSION_DEPTH) return 0
    return ingredientRows.reduce((acc, row) => acc + this.getRowWeightContributionG(row, depth), 0)
  }

  private hasGramConversion(row: IngredientWeightRow): boolean {
    const unit = (row.unit ?? 'gr').trim().toLowerCase()
    const key = UNIT_ALIASES[unit] ?? unit
    if (MASS_UNITS.has(key) || MASS_UNITS.has(unit)) return true
    if (row.referenceId && row.item_type === 'product') {
      const product = this.kitchenState_.productsById_().get(row.referenceId) as Product | undefined
      if (product?.purchaseOptions?.length && product.baseUnit) {
        const baseKey = (UNIT_ALIASES[product.baseUnit] ?? product.baseUnit).toLowerCase()
        if (baseKey === 'gram' || baseKey === 'kg' || MASS_UNITS.has(baseKey)) return true
      }
    }
    if (row.referenceId && row.item_type === 'recipe') {
      const subRecipe = this.kitchenState_.recipesById_().get(row.referenceId) as Recipe | undefined
      if (subRecipe?.yieldUnit) {
        const yieldKey = (UNIT_ALIASES[subRecipe.yieldUnit] ?? subRecipe.yieldUnit).toLowerCase()
        if (yieldKey === 'gram' || yieldKey === 'kg' || MASS_UNITS.has(yieldKey)) return true
      }
    }
    return false
  }

  private getRowWeightContributionG(row: IngredientWeightRow, depth: number): number {
    const net = row.amount_net ?? 0
    const unit = (row.unit ?? 'gr').trim().toLowerCase()
    const key = UNIT_ALIASES[unit] ?? unit

    if (MASS_UNITS.has(key) || MASS_UNITS.has(unit)) {
      const factor = this.unitRegistry_.getConversion(key) || this.unitRegistry_.getConversion(unit)
      if (factor && factor > 0) return net * factor
    }

    if (row.referenceId && row.item_type === 'product') {
      const product = this.kitchenState_.productsById_().get(row.referenceId) as Product | undefined
      if (product) {
        const symbol = (product.purchaseOptions ?? [])
          .map((o) => o.unitSymbol ?? '')
          .find((sym) => sym.toLowerCase() === unit || sym.toLowerCase() === key)
        const opt = symbol ? purchaseOptionFor(product, symbol, row.supplierId) : null
        if (opt?.conversionRate && product.baseUnit) {
          const baseKey = (UNIT_ALIASES[product.baseUnit] ?? product.baseUnit).toLowerCase()
          if (baseKey === 'gram' || baseKey === 'kg' || MASS_UNITS.has(baseKey)) {
            const amountInBaseUnits = net * optionRateInBase(product, opt, this.unitRegistry_)
            const gramsPerBaseUnit = baseKey === 'kg' ? 1000 : 1
            return amountInBaseUnits * gramsPerBaseUnit
          }
        }
      }
    }

    if (row.referenceId && row.item_type === 'recipe') {
      const subRecipe = this.kitchenState_.recipesById_().get(row.referenceId) as Recipe | undefined
      if (subRecipe?.yieldUnit) {
        const yieldKey = UNIT_ALIASES[subRecipe.yieldUnit] ?? subRecipe.yieldUnit
        const yieldFactor = this.unitRegistry_.getConversion(yieldKey)
        if (yieldFactor && (yieldKey === 'gram' || yieldKey === 'kg' || MASS_UNITS.has(yieldKey))) {
          const amountInYield = this.amountInRecipeYieldUnit(net, unit, subRecipe)
          const totalRecipeG = this.computeTotalWeightG(
            subRecipe.ingredients?.map((i: Ingredient) => ({
              amount_net: i.amount,
              unit: i.unit,
              referenceId: i.referenceId,
              item_type: i.type,
              supplierId: i.supplierId
            })) ?? [],
            depth + 1
          )
          const yieldAmount = subRecipe.yieldAmount || 1
          return (totalRecipeG / yieldAmount) * amountInYield
        }
      }
    }

    if (VOLUME_OR_WEIGHT_KEYS.has(key) || VOLUME_OR_WEIGHT_KEYS.has(unit)) {
      const factor = this.unitRegistry_.getConversion(key) || this.unitRegistry_.getConversion(unit)
      if (factor && factor > 0) return net * factor
    }

    return 0
  }

  /**
   * Returns net weight in grams for the row divided by yield (bruto weight in g).
   */
  getRowBrutoWeightG(row: IngredientWeightRow, depth = 0): number {
    const netG = this.getRowWeightContributionG(row, depth)
    if (netG <= 0) return 0
    const yieldFactor = this.getYieldFactorForRow(row)
    return netG / yieldFactor
  }

  private getYieldFactorForRow(row: IngredientWeightRow): number {
    if (row.referenceId && row.item_type === 'product') {
      const product = this.kitchenState_.productsById_().get(row.referenceId) as Product | undefined
      return product?.yieldFactor ?? 1
    }
    if (row.referenceId && row.item_type === 'recipe') {
      return 1
    }
    return 1
  }

  /**
   * Total bruto (gross) weight in grams from ingredient rows.
   */
  computeTotalBrutoWeightG(rows: IngredientWeightRow[], depth = 0): number {
    if (depth >= MAX_RECURSION_DEPTH) return 0
    return rows.reduce((acc, row) => acc + this.getRowBrutoWeightG(row, depth), 0)
  }

  /**
   * Returns ingredient names that could not be converted to weight (grams).
   */
  getUnconvertibleNamesForWeight(rows: IngredientWeightRow[], depth = 0): string[] {
    if (depth >= MAX_RECURSION_DEPTH) return []
    const names: string[] = []
    for (const row of rows) {
      const contrib = this.getRowWeightContributionG(row, depth)
      if (contrib <= 0 && (row.amount_net ?? 0) > 0) {
        const name = row.nameHebrew?.trim()
        if (name && !names.includes(name)) names.push(name)
      }
    }
    return names
  }

  /**
   * Total volume in liters and list of ingredient names that could not be converted to volume.
   * Only rows with a volume unit (L, ml) contribute; weight-only rows are not converted (no 1g=1ml).
   * Returns totalL rounded to 4 decimal places for display consistency (B3 volume conversion spec).
   */
  computeTotalVolumeL(rows: IngredientWeightRow[], depth = 0): { totalL: number; unconvertibleNames: string[] } {
    if (depth >= MAX_RECURSION_DEPTH) return { totalL: 0, unconvertibleNames: [] }
    let totalMl = 0
    const unconvertibleNames: string[] = []
    const unit = (v: string) => (UNIT_ALIASES[v] ?? v).toLowerCase()

    for (const row of rows) {
      const net = row.amount_net ?? 0
      if (net <= 0) continue
      const rowUnit = (row.unit ?? '').trim().toLowerCase()
      const key = unit(rowUnit)

      const volFactor = this.unitRegistry_.getConversion(key) ?? 0
      if (key === 'liter' || key === 'l') {
        totalMl += net * (volFactor || 1000)
        continue
      }
      if (key === 'ml') {
        totalMl += net * (volFactor || 1)
        continue
      }
      const name = row.nameHebrew?.trim()
      if (name && !unconvertibleNames.includes(name)) unconvertibleNames.push(name)
    }
    const totalL = Math.round((totalMl / 1000) * 10000) / 10000
    return { totalL, unconvertibleNames }
  }

  private computeIngredientCost(ing: Ingredient, depth: number): number {
    if (ing.type === 'product') {
      const product = this.kitchenState_.productsById_().get(ing.referenceId ?? '') as Product | undefined
      if (!product) return 0
      if (!isUnitRecognised(ing.unit, product, this.unitLookup_())) return 0
      const priced = pricedSupplierIds(product)
      if (ing.supplierId && priced.includes(ing.supplierId)) return this.productLineCost_(product, ing, ing.supplierId)
      if (!priced.length) return this.productLineCost_(product, ing, null)
      // Plan 889: no pick (or a pick with no price) — the mean of what each priced supplier charges for this same
      // line, each through its own purchase unit, so the average is taken on base units.
      return priced.reduce((sum, id) => sum + this.productLineCost_(product, ing, id), 0) / priced.length
    }

    if (ing.type === 'recipe') {
      const subRecipe = this.kitchenState_.recipesById_().get(ing.referenceId ?? '') as Recipe | undefined
      if (!subRecipe) return 0
      if (!this.isSubRecipeUnitRecognised_(ing.unit, subRecipe)) return 0
      const costPerUnit = this.getRecipeCostPerUnit(subRecipe, depth + 1)
      const amountInYieldUnit = this.amountInRecipeYieldUnit(ing.amount, ing.unit, subRecipe)
      return amountInYieldUnit * costPerUnit
    }

    return 0
  }

  /**
   * Plan 889 — one product line bought from one supplier. `supplierId` null = the product has no priced supplier,
   * so the general price (and any unit's own price) is all there is.
   */
  private productLineCost_(product: Product, ing: Ingredient, supplierId: string | null): number {
    const unitOption = purchaseOptionFor(product, ing.unit, supplierId)
    let normalizedAmount: number
    if (unitOption) {
      // A unit's own price counts for a supplier the unit lists, for every supplier when it lists none, and when
      // no supplier is priced at all (it is then the only price the unit has).
      const override = unitOption.priceOverride ?? 0
      const sold = !unitOption.supplierIds?.length || supplierId == null || unitOption.supplierIds.includes(supplierId)
      if (override > 0 && sold) return ing.amount * override
      normalizedAmount = ing.amount * (optionRateInBase(product, unitOption, this.unitRegistry_) || 1)
    } else {
      // Custom/registry unit not in purchaseOptions: convert to product base unit.
      const amountG = this.convertToBaseUnits(ing.amount, ing.unit)
      const baseUnit = product.baseUnit || 'gram'
      const baseFactor = this.unitRegistry_.getConversion(baseUnit) || 1
      normalizedAmount = amountG / baseFactor
    }
    return (normalizedAmount / (product.yieldFactor || 1)) * getEffectivePrice(product, supplierId)
  }

  /** Normalizes amount to recipe's yield_unit for cost scaling. */
  private normalizeToRecipeYieldUnit(amount: number, fromUnit: string, toUnit: string): number {
    if (fromUnit === toUnit) return amount
    const fromFactor = this.unitRegistry_.getConversion(UNIT_ALIASES[fromUnit] ?? fromUnit) || 1
    const toFactor = this.unitRegistry_.getConversion(UNIT_ALIASES[toUnit] ?? toUnit) || 1
    if (toFactor === 0) return amount
    return (amount * fromFactor) / toFactor
  }
}
