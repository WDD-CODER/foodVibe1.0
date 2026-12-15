import type { Recipe } from '@models/recipe.model'
import type { Product } from '@models/product.model'
import { resolveIngredientAllergens, resolveRecipeAllergens } from './recipe-allergens.util'

const prod = (id: string, allergens: string[]): Product => ({ _id: id, allergens }) as unknown as Product
const rec = (id: string, lines: { referenceId: string; type: 'product' | 'recipe' }[]): Recipe =>
  ({ _id: id, nameHebrew: id, ingredients: lines }) as unknown as Recipe

describe('recipe allergens util', () => {
  const products = new Map([
    ['p1', prod('p1', ['milk'])],
    ['p2', prod('p2', ['nuts'])]
  ])

  it('reads products only', () => {
    const out = resolveIngredientAllergens(
      [
        { referenceId: 'p1', type: 'product' },
        { referenceId: 'p2', type: 'product' }
      ],
      new Map(),
      products
    )
    expect(out.sort()).toEqual(['milk', 'nuts'])
  })

  it("adds a sub-recipe's allergens", () => {
    const sub = rec('S', [{ referenceId: 'p2', type: 'product' }])
    const out = resolveIngredientAllergens([{ referenceId: 'S', type: 'recipe' }], new Map([['S', sub]]), products)
    expect(out).toEqual(['nuts'])
  })

  it('ends on a loop between two recipes', () => {
    const a = rec('A', [
      { referenceId: 'B', type: 'recipe' },
      { referenceId: 'p1', type: 'product' }
    ])
    const b = rec('B', [{ referenceId: 'A', type: 'recipe' }])
    const out = resolveRecipeAllergens(
      a,
      new Map([
        ['A', a],
        ['B', b]
      ]),
      products
    )
    expect(out).toEqual(['milk'])
  })

  it('stops at the depth limit', () => {
    const sub = rec('S', [{ referenceId: 'p2', type: 'product' }])
    const out = resolveIngredientAllergens([{ referenceId: 'S', type: 'recipe' }], new Map([['S', sub]]), products, 1)
    expect(out).toEqual([])
  })

  it('gives an empty list when nothing is linked', () => {
    expect(resolveIngredientAllergens([{ type: 'product' }], new Map(), products)).toEqual([])
    expect(resolveIngredientAllergens(undefined, new Map(), products)).toEqual([])
  })
})
