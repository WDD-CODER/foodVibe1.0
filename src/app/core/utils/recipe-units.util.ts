import type { Recipe } from '../models/recipe.model'

/** Plan 883: the units a recipe or dish declares — its yield unit first, then its yield conversions, once each. */
export function recipeUnitsOf(recipe: Pick<Recipe, 'yieldUnit' | 'yieldConversions'>): string[] {
  const units = [
    recipe.yieldUnit?.trim() || 'unit',
    ...(recipe.yieldConversions ?? []).map((c) => c?.unit?.trim() ?? '')
  ]
  return [...new Set(units.filter(Boolean))]
}
