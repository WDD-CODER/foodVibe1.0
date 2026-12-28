import type { Product } from '@models/product.model'
import type { Recipe, RecipeStep } from '@models/recipe.model'
import type { Ingredient } from '@models/ingredient.model'
import type { AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { findIngredientMatch } from '@utils/ingredient-match.util'
import { normalizeHebrew, scoreDishName } from '@utils/recipe-match.util'
import { isUnitRecognised } from '@schemas/units/to-base'
import { readMenuPrice, type MenuImportDish } from '@schemas/ai-menu-import.schema'
import { NAME_MAX_LENGTH } from '@schemas/base.schema'
import { MENU_IMPORT_LIMITS } from '@schemas/entities/menu-import.schema'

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
    const price = readMenuPrice(d.price)
    out.push({ nameHebrew: name, ...(description && { description }), ...(price && { price }) })
  }
  return out
}

/** True when a recipe or dish with this exact (trimmed) name is already in the book. Same rule as `findDuplicateName`. */
export function findExistingRecipe(recipes: readonly Pick<Recipe, '_id' | 'nameHebrew'>[], name: string): boolean {
  const target = name.trim()
  if (!target) return false
  return recipes.some((r) => (r.nameHebrew?.trim() ?? '') === target)
}

/** Plan 882: how many of the user's own recipes and dishes a row offers, and the lowest score worth offering. */
const MATCHES_MAX = 3
const MATCH_FLOOR = 0.6

export interface RecipeMatch {
  recipeId: string
  name: string
  /** 0–1; only an identical name is 1. */
  score: number
}

/** The closest recipes and dishes by name, best first, one per distinct name. */
export function closestRecipeMatches(
  recipes: readonly Pick<Recipe, '_id' | 'nameHebrew'>[],
  name: string
): RecipeMatch[] {
  if (!name.trim()) return []
  const seen = new Set<string>()
  return recipes
    .map((r) => ({ recipeId: r._id, name: r.nameHebrew ?? '', score: scoreDishName(name, r.nameHebrew ?? '') }))
    .filter((m) => m.score >= MATCH_FLOOR)
    .sort((a, b) => b.score - a.score)
    .filter((m) => {
      const key = normalizeHebrew(m.name)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MATCHES_MAX)
}

/** The AI draft cut to the stored shape: known fields only, within the schema's limits. */
export function toStoredDraft(draft: AiRecipeDraft): AiRecipeDraft {
  const text = (value: unknown, max: number) => String(value ?? '').slice(0, max)
  const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0)
  return {
    nameHebrew: text(draft.nameHebrew, NAME_MAX_LENGTH),
    recipe_type: draft.recipe_type === 'dish' ? 'dish' : 'preparation',
    yield_amount: num(draft.yield_amount),
    yield_unit: text(draft.yield_unit, MENU_IMPORT_LIMITS.unit),
    ingredients: (draft.ingredients ?? []).slice(0, MENU_IMPORT_LIMITS.ingredients).map((i) => ({
      name: text(i.name, NAME_MAX_LENGTH),
      amount: num(i.amount),
      unit: text(i.unit, MENU_IMPORT_LIMITS.unit)
    })),
    steps: (draft.steps ?? []).slice(0, MENU_IMPORT_LIMITS.steps).map((s) => text(s, MENU_IMPORT_LIMITS.step)),
    ...(draft.equipment && {
      equipment: draft.equipment.slice(0, MENU_IMPORT_LIMITS.equipment).map((e) => ({
        name: text(e.name, NAME_MAX_LENGTH),
        quantity: num(e.quantity)
      }))
    })
  }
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
