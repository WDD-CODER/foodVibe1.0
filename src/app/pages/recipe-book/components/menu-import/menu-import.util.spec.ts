import type { Product } from '@models/product.model'
import type { AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { cleanDishNames, closestRecipeMatches, draftToRecipe, findExistingRecipe } from './menu-import.util'

const product = (id: string, nameHebrew: string, baseUnit = 'gram'): Product =>
  ({ _id: id, nameHebrew, baseUnit, purchaseOptions: [], sources: [] }) as unknown as Product

const units = { has: (k: string) => ['gram', 'kg', 'ml', 'unit'].includes(k) }

const draft = (over: Partial<AiRecipeDraft> = {}): AiRecipeDraft => ({
  nameHebrew: 'שניצל',
  recipe_type: 'dish',
  yield_amount: 4,
  yield_unit: 'unit',
  ingredients: [],
  steps: [],
  ...over
})

describe('menu-import.util', () => {
  const products = [product('p1', 'קמח'), product('p2', 'סוכר'), product('p3', 'עגבניה'), product('p4', 'עגבניות שרי')]

  it('cleanDishNames trims, drops empty names and repeats', () => {
    expect(
      cleanDishNames([
        { nameHebrew: ' א ' },
        { nameHebrew: 'א' },
        { nameHebrew: ' ' },
        { nameHebrew: 'ב', description: ' x ' }
      ])
    ).toEqual([{ nameHebrew: 'א' }, { nameHebrew: 'ב', description: 'x' }])
  })

  it('findExistingRecipe matches the trimmed exact name', () => {
    expect(findExistingRecipe([{ _id: 'r', nameHebrew: ' שניצל ' }], 'שניצל')).toBeTrue()
    expect(findExistingRecipe([{ _id: 'r', nameHebrew: 'שניצל' }], 'שניצלים')).toBeFalse()
    expect(findExistingRecipe([], '')).toBeFalse()
  })

  it('links an exact product and counts nothing', () => {
    const r = draftToRecipe(draft({ ingredients: [{ name: 'קמח', amount: 200, unit: 'gram' }] }), {
      products,
      recipes: [],
      units
    })
    expect(r.lines[0].badge).toBe('linked')
    expect(r.recipe.ingredients[0]).toEqual(
      jasmine.objectContaining({ referenceId: 'p1', type: 'product', amount: 200, unit: 'gram' })
    )
    expect(r.gaps).toEqual({ unlinked: 0, unitUnknown: 0 })
  })

  it('links a spelling variant of a product', () => {
    const r = draftToRecipe(draft({ ingredients: [{ name: 'סוכרים', amount: 1, unit: 'kg' }] }), {
      products,
      recipes: [],
      units
    })
    expect(r.recipe.ingredients[0].referenceId).toBe('p2')
  })

  it('an unmatched ingredient stays unlinked and keeps its text', () => {
    const r = draftToRecipe(draft({ ingredients: [{ name: 'זעפרן', amount: 1, unit: 'gram' }] }), {
      products,
      recipes: [],
      units
    })
    expect(r.lines[0].badge).toBe('unlinked')
    expect(r.recipe.ingredients[0].referenceId).toBeUndefined()
    expect(r.recipe.ingredients[0].nameSnapshot).toBe('זעפרן')
    expect(r.gaps.unlinked).toBe(1)
  })

  it('an ambiguous product match stays unlinked', () => {
    const two = [product('a', 'עגבניות מיובשות'), product('b', 'עגבניות מרוסקות')]
    const r = draftToRecipe(draft({ ingredients: [{ name: 'עגבניות', amount: 1, unit: 'gram' }] }), {
      products: two,
      recipes: [],
      units
    })
    expect(r.gaps.unlinked).toBe(1)
  })

  it('counts an unknown unit on a linked product line', () => {
    const r = draftToRecipe(draft({ ingredients: [{ name: 'קמח', amount: 2, unit: 'כוסית-קסם' }] }), {
      products,
      recipes: [],
      units
    })
    expect(r.lines[0].badge).toBe('unit')
    expect(r.gaps).toEqual({ unlinked: 0, unitUnknown: 1 })
  })

  it('a dish: not approved, portions, steps as prep items', () => {
    const r = draftToRecipe(draft({ steps: ['לטגן', ' '] }), { products, recipes: [], units })
    expect(r.recipe.isApproved).toBeFalse()
    expect(r.recipe.recipeType).toBe('dish')
    expect(r.recipe.yieldAmount).toBe(4)
    expect(r.recipe.yieldUnit).toBe('מנה')
    expect(r.recipe.steps).toEqual([])
    expect(r.recipe.prepItems?.map((p) => p.preparationName)).toEqual(['לטגן'])
  })

  it('a preparation: steps as steps and the draft yield', () => {
    const r = draftToRecipe(
      draft({ recipe_type: 'preparation', yield_amount: 500, yield_unit: 'gram', steps: ['לערבב', 'לאפות'] }),
      {
        products,
        recipes: [],
        units
      }
    )
    expect(r.recipe.recipeType).toBe('preparation')
    expect(r.recipe.steps.map((s) => s.instruction)).toEqual(['לערבב', 'לאפות'])
    expect(r.recipe.steps[1].order).toBe(2)
    expect(r.recipe.yieldAmount).toBe(500)
    expect(r.recipe.yieldUnit).toBe('gram')
  })

  it('empty ingredients and steps give an empty but valid recipe', () => {
    const r = draftToRecipe(draft(), { products, recipes: [], units })
    expect(r.recipe.ingredients).toEqual([])
    expect(r.recipe.prepItems).toBeUndefined()
    expect(r.gaps).toEqual({ unlinked: 0, unitUnknown: 0 })
  })

  describe('closestRecipeMatches (plan 882)', () => {
    const book = (...names: string[]) => names.map((nameHebrew, i) => ({ _id: 'r' + i, nameHebrew }))

    it('scores an identical name 1', () => {
      expect(closestRecipeMatches(book('שקשוקה'), ' שקשוקה ')).toEqual([{ recipeId: 'r0', name: 'שקשוקה', score: 1 }])
    })

    it('offers the three hummus names in score order and not an unrelated one', () => {
      const found = closestRecipeMatches(book('שקשוקה', 'חומוס ביתי', 'חומוס חם', 'סלט חומוס'), 'חומוס')
      expect(found.map((m) => m.name)).toEqual(['חומוס ביתי', 'חומוס חם', 'סלט חומוס'])
      expect(found.every((m) => m.score >= 0.4 && m.score < 1)).toBeTrue()
      expect(found.map((m) => m.score)).toEqual([...found.map((m) => m.score)].sort((a, b) => b - a))
    })

    it('offers no match that scores 0.59 and one that scores 0.6 (plan 890)', () => {
      // 3 of 6 typed words, 4 of 5 dish words = 0.59; 3 of 5 typed words, 3 of 5 dish words = 0.6.
      expect(closestRecipeMatches(book('aaa bbb ccc aaa xxx'), 'aaa bbb ccc ddd eee fff')).toEqual([])
      const found = closestRecipeMatches(book('aaa bbb ccc xxx yyy'), 'aaa bbb ccc ddd eee')
      expect(found.map((m) => m.score)).toEqual([jasmine.any(Number)])
      expect(found[0].score).toBeCloseTo(0.6, 10)
    })

    it('answers an empty list when no name is similar', () => {
      expect(closestRecipeMatches(book('שקשוקה', 'עוגת שוקולד'), 'חומוס')).toEqual([])
    })

    it('keeps at most three, best first, one per name, over recipes and dishes together', () => {
      const all = book('חומוס ביתי', 'חומוס חם', 'חומוס ביתי', 'חומוס', 'סלט חומוס')
      const found = closestRecipeMatches(all, 'חומוס')
      expect(found.length).toBe(3)
      expect(found[0]).toEqual({ recipeId: 'r3', name: 'חומוס', score: 1 })
      expect(new Set(found.map((m) => m.name)).size).toBe(3)
    })
  })
})
