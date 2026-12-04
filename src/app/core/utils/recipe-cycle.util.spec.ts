import type { Recipe } from '@models/recipe.model'
import { findRecipeCycle } from './recipe-cycle.util'

function rec(id: string, subs: string[] = []): Recipe {
  return {
    _id: id,
    nameHebrew: id,
    ingredients: subs.map((s) => ({ _id: 'i' + s, referenceId: s, type: 'recipe', amount: 1, unit: 'unit' }))
  } as unknown as Recipe
}

function mapOf(...recipes: Recipe[]): Map<string, Recipe> {
  return new Map(recipes.map((r) => [r._id, r]))
}

describe('findRecipeCycle', () => {
  it('treats the recipe itself as a loop', () => {
    const a = rec('A')
    expect(findRecipeCycle('A', a, mapOf(a))).toEqual(['A', 'A'])
  })

  it('finds a direct loop', () => {
    const a = rec('A', ['B'])
    const b = rec('B', ['A'])
    expect(findRecipeCycle('A', b, mapOf(a, b))).toEqual(['A', 'B', 'A'])
  })

  it('finds a loop through two levels', () => {
    const a = rec('A', ['B'])
    const b = rec('B', ['C'])
    const c = rec('C', ['A'])
    expect(findRecipeCycle('A', b, mapOf(a, b, c))).toEqual(['A', 'B', 'C', 'A'])
  })

  it('finds a loop deeper than five levels', () => {
    const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const all = ids.map((id, i) => rec(id, [ids[(i + 1) % ids.length]]))
    expect(findRecipeCycle('A', all[1], mapOf(...all))?.length).toBe(ids.length + 1)
  })

  it('returns null for a pick that is not a loop', () => {
    const a = rec('A', ['X'])
    const b = rec('B', ['C'])
    const c = rec('C')
    expect(findRecipeCycle('A', b, mapOf(a, b, c))).toBeNull()
  })

  it('ends on a loop that does not include the root', () => {
    const b = rec('B', ['C'])
    const c = rec('C', ['B'])
    expect(findRecipeCycle('A', b, mapOf(b, c))).toBeNull()
  })

  it('has no loop for a root without an id', () => {
    const b = rec('B', ['A'])
    expect(findRecipeCycle(null, b, mapOf(b))).toBeNull()
  })

  it('skips a missing sub-recipe', () => {
    const b = rec('B', ['GONE'])
    expect(findRecipeCycle('A', b, mapOf(b))).toBeNull()
  })
})
