import { Recipe } from '@models/recipe.model'
import { Product } from '@models/product.model'

export const MAX_ALLERGEN_RECURSION = 5

/** The part of an ingredient line the allergen walk reads. */
export interface AllergenLine {
  referenceId?: string
  type?: 'product' | 'recipe'
}

/**
 * Resolve all allergens for a list of ingredient lines, including sub-recipe allergens up to maxDepth.
 * Pure function — no Angular DI. Takes id-keyed Maps (not arrays) so callers can pass
 * KitchenStateService's memoized productsById_/recipesById_ for O(1) lookups (plan 303 M1)
 * instead of paying an O(n) scan per ingredient.
 */
export function resolveIngredientAllergens(
  ingredients: readonly AllergenLine[] | undefined,
  recipesById: Map<string, Recipe>,
  productsById: Map<string, Product>,
  maxDepth = MAX_ALLERGEN_RECURSION,
  depth = 0
): string[] {
  if (depth >= maxDepth || !ingredients?.length) return []
  const set = new Set<string>()

  for (const ing of ingredients) {
    if (ing.type === 'product') {
      const product = ing.referenceId ? productsById.get(ing.referenceId) : undefined
      ;(product?.allergens || []).forEach((a) => set.add(a))
    } else if (ing.type === 'recipe') {
      const subRecipe = ing.referenceId ? recipesById.get(ing.referenceId) : undefined
      if (subRecipe) {
        resolveIngredientAllergens(subRecipe.ingredients, recipesById, productsById, maxDepth, depth + 1).forEach((a) =>
          set.add(a)
        )
      }
    }
  }

  return Array.from(set)
}

/**
 * Resolve all allergens for a recipe, including sub-recipe allergens up to maxDepth.
 */
export function resolveRecipeAllergens(
  recipe: Recipe,
  recipesById: Map<string, Recipe>,
  productsById: Map<string, Product>,
  maxDepth = MAX_ALLERGEN_RECURSION,
  depth = 0
): string[] {
  return resolveIngredientAllergens(recipe?.ingredients, recipesById, productsById, maxDepth, depth)
}

/**
 * ADR 0041: true when any product of the lines, sub-recipes included, still waits for its allergens to be checked.
 * Then an allergen that is not listed is not known to be missing, and no screen may say it is.
 */
export function hasUncheckedAllergens(
  ingredients: readonly AllergenLine[] | undefined,
  recipesById: Map<string, Recipe>,
  productsById: Map<string, Product>,
  seen = new Set<string>()
): boolean {
  return (ingredients ?? []).some((line) => {
    if (!line.referenceId) return false
    if (line.type !== 'recipe') return productsById.get(line.referenceId)?.allergensUnchecked === true
    // Every sub-recipe is read once, however deep it sits: stopping at a depth would answer "checked" for what was not read.
    if (seen.has(line.referenceId)) return false
    seen.add(line.referenceId)
    return hasUncheckedAllergens(recipesById.get(line.referenceId)?.ingredients, recipesById, productsById, seen)
  })
}
