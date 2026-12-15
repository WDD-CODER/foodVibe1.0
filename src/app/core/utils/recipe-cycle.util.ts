import type { Recipe } from '@models/recipe.model'

/**
 * Finds a way back from `candidate` to the recipe being edited (`rootId`) through sub-recipe lines.
 * Returns the chain of recipe names (for example ['A', 'B', 'A']) or null when there is no loop.
 * Pure function; a visited set makes it end on any data, so it also finds loops deeper than the
 * five levels of the cost maths. A root without an id (not saved yet) has no loop.
 */
export function findRecipeCycle(
  rootId: string | null | undefined,
  candidate: Recipe,
  recipesById: Map<string, Recipe>
): string[] | null {
  if (!rootId) return null
  const rootName = recipesById.get(rootId)?.nameHebrew ?? candidate.nameHebrew
  if (candidate._id === rootId) return [rootName, candidate.nameHebrew]

  const visited = new Set<string>([candidate._id])

  const walk = (recipe: Recipe, path: string[]): string[] | null => {
    for (const ing of recipe.ingredients ?? []) {
      if (ing.type !== 'recipe' || !ing.referenceId) continue
      if (ing.referenceId === rootId) return [...path, rootName]
      if (visited.has(ing.referenceId)) continue
      visited.add(ing.referenceId)
      const sub = recipesById.get(ing.referenceId)
      if (!sub) continue
      const found = walk(sub, [...path, sub.nameHebrew])
      if (found) return found
    }
    return null
  }

  const chain = walk(candidate, [candidate.nameHebrew])
  return chain ? [rootName, ...chain] : null
}
