import type { Product } from '@models/product.model'
import type { Recipe, RecipeStep } from '@models/recipe.model'
import type { Ingredient } from '@models/ingredient.model'
import type { AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { findIngredientMatch } from '@utils/ingredient-match.util'
import { isUnitRecognised } from '@schemas/units/to-base'
import type { MenuImportDish } from '@schemas/ai-menu-import.schema'

/** Plan 841: at most this many dishes are drafted in one round (one round + the menu read stays under the AI rate limit). */
export const MENU_IMPORT_MAX_PER_ROUND = 10

export type DraftBadge = 'linked' | 'unlinked' | 'unit'

export interface DraftLine {
  name: string
  amount: number
  unit: string
  badge: DraftBadge
  /** The product or recipe the line was linked to. */
  linkedName?: string
}

export interface DraftGaps {
  unlinked: number
  unitUnknown: number
}

export interface DraftConversion {
  recipe: Omit<Recipe, '_id'>
  lines: DraftLine[]
  gaps: DraftGaps
}

/** Client-side clean of the dish list: trim, drop empty names and repeats (first wins). */
export function cleanDishNames(dishes: readonly MenuImportDish[]): MenuImportDish[] {
  const seen = new Set<string>()
  const out: MenuImportDish[] = []
  for (const d of dishes) {
    const name = (d.nameHebrew ?? '').trim()
    const key = name.toLowerCase()
    if (!name || seen.has(key)) continue
    seen.add(key)
    const description = (d.description ?? '').trim()
    out.push(description ? { nameHebrew: name, description } : { nameHebrew: name })
  }
  return out
}

/** True when a recipe or dish with this exact (trimmed) name is already in the book. Same rule as `findDuplicateName`. */
export function findExistingRecipe(recipes: readonly Pick<Recipe, '_id' | 'nameHebrew'>[], name: string): boolean {
  const target = name.trim()
  if (!target) return false
  return recipes.some((r) => (r.nameHebrew?.trim() ?? '') === target)
}

/**
 * Maps one AI draft to the recipe shape the builder saves (not approved), linking each ingredient by name with
 * `findIngredientMatch`. A line linked to a product whose unit the app cannot read counts as `unitUnknown`; a line
 * with no (or an ambiguous) match counts as `unlinked` and keeps its text as `nameSnapshot`.
 */
export function draftToRecipe(
  draft: AiRecipeDraft,
  ctx: {
    products: readonly Product[]
    recipes: readonly Pick<Recipe, '_id' | 'nameHebrew'>[]
    units: { has(key: string): boolean }
  }
): DraftConversion {
  const gaps: DraftGaps = { unlinked: 0, unitUnknown: 0 }
  const lines: DraftLine[] = []
  const ingredients: Ingredient[] = []

  ;(draft.ingredients ?? []).forEach((ing, i) => {
    const name = (ing.name ?? '').trim()
    if (!name) return
    const amount = Number.isFinite(ing.amount) ? ing.amount : 0
    const unit = (ing.unit ?? '').trim()
    const match = findIngredientMatch(name, ctx.products, ctx.recipes)
    let badge: DraftBadge = 'unlinked'
    if (!match) {
      gaps.unlinked += 1
    } else if (match.type === 'product') {
      const product = ctx.products.find((p) => p._id === match.entity._id)
      if (!isUnitRecognised(unit, product, ctx.units)) {
        badge = 'unit'
        gaps.unitUnknown += 1
      } else {
        badge = 'linked'
      }
    } else {
      badge = 'linked'
    }
    lines.push({ name, amount, unit, badge, ...(match && { linkedName: match.entity.nameHebrew }) })
    ingredients.push({
      _id: 'ing_' + Math.random().toString(36).slice(2, 9) + i,
      ...(match ? { referenceId: match.entity._id, type: match.type } : {}),
      amount,
      unit,
      calculatedCost: 0,
      nameSnapshot: match ? match.entity.nameHebrew : name
    })
  })

  const stepTexts = (draft.steps ?? []).map((s) => (s ?? '').trim()).filter(Boolean)
  const isDish = draft.recipe_type === 'dish'
  const base = {
    nameHebrew: (draft.nameHebrew ?? '').trim(),
    ingredients,
    defaultStation: '',
    isApproved: false,
    recipeType: isDish ? ('dish' as const) : ('preparation' as const),
    logistics: { baseline: [] }
  }

  let recipe: Omit<Recipe, '_id'>
  if (isDish) {
    const prepItems = stepTexts.map((text) => ({ preparationName: text, categoryName: '', quantity: 1, unit: 'unit' }))
    recipe = {
      ...base,
      steps: [],
      yieldAmount: draft.yield_amount > 0 ? draft.yield_amount : 1,
      yieldUnit: 'מנה',
      ...(prepItems.length > 0 && {
        prepItems,
        prepCategories: [
          { categoryName: '', items: prepItems.map((p) => ({ itemName: p.preparationName, unit: p.unit })) }
        ]
      })
    } as Omit<Recipe, '_id'>
  } else {
    const steps: RecipeStep[] = stepTexts.map((instruction, i) => ({
      order: i + 1,
      instruction,
      laborTimeMinutes: 0,
      cookingTimeSecs: 0
    }))
    recipe = {
      ...base,
      steps,
      yieldAmount: draft.yield_amount > 0 ? draft.yield_amount : 0,
      yieldUnit: draft.yield_unit || 'gram'
    } as Omit<Recipe, '_id'>
  }
  return { recipe, lines, gaps }
}
