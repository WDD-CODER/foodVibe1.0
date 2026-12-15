import { buildDataQualityReport } from './data-quality.util'
import type { MissingItem } from '../engine/event-plan.types'
import type { Product } from '../models/product.model'
import type { Recipe } from '../models/recipe.model'
import type { Ingredient } from '../models/ingredient.model'

const product = (id: string, name: string): Product => ({ _id: id, nameHebrew: name }) as Product
const ing = (over: Partial<Ingredient> & { _id: string }): Ingredient => ({ amount: 1, unit: 'kg', ...over })
const recipe = (id: string, name: string, ingredients: Ingredient[] = []): Recipe =>
  ({ _id: id, nameHebrew: name, ingredients }) as unknown as Recipe

describe('buildDataQualityReport (plan 827)', () => {
  const none = (): MissingItem[] => []
  const group = (r: ReturnType<typeof buildDataQualityReport>, key: string) =>
    r.groups.find((g) => g.key === key)!.items

  it('an empty catalog has five empty groups and a zero total', () => {
    const r = buildDataQualityReport([], [], none)
    expect(r.total).toBe(0)
    expect(r.groups.map((g) => g.key)).toEqual(['unpriced', 'unlinked', 'deleted', 'unit', 'zeroQty'])
    expect(r.groups.every((g) => g.items.length === 0)).toBe(true)
  })

  it('a recipe with no ingredients adds nothing', () => {
    expect(buildDataQualityReport([recipe('r', 'מנה')], [], none).total).toBe(0)
  })

  it('puts each missing kind in its group and links an unpriced product to its edit page', () => {
    const find = (): MissingItem[] => [
      { kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: ['r'] },
      { kind: 'unlinked', name: 'פטרוזיליה', recipeIds: ['r'] },
      { kind: 'deleted', productId: 'gone', name: 'נעלם', recipeIds: ['r'] },
      { kind: 'unit', productId: 'oil', name: 'שמן', unit: 'צרור', recipeIds: ['r'] }
    ]
    const r = buildDataQualityReport([recipe('r', 'סלט')], [product('oil', 'שמן')], find)
    expect(group(r, 'unpriced')[0].link).toEqual(['/inventory/edit', 'oil'])
    expect(group(r, 'unlinked')[0].link).toEqual(['/recipe-builder', 'r'])
    expect(group(r, 'deleted')[0].name).toBe('נעלם')
    expect(group(r, 'unit')[0]).toEqual(jasmine.objectContaining({ unit: 'צרור', link: ['/recipe-builder', 'r'] }))
    expect(r.total).toBe(4)
  })

  it('merges the same item across recipes into one row naming both recipes', () => {
    const find = (_rows: unknown, id: string): MissingItem[] => [
      { kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: [id] }
    ]
    const r = buildDataQualityReport([recipe('a', 'א'), recipe('b', 'ב')], [product('oil', 'שמן')], find)
    expect(group(r, 'unpriced').length).toBe(1)
    expect(group(r, 'unpriced')[0].recipes.map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('lists a linked row with a zero, negative, NaN or missing amount, and skips a good row', () => {
    const rows = [
      ing({ _id: '1', referenceId: 'oil', amount: 0 }),
      ing({ _id: '2', referenceId: 'oil', amount: -2 }),
      ing({ _id: '3', referenceId: 'oil', amount: NaN }),
      ing({ _id: '4', referenceId: 'oil', amount: undefined as unknown as number }),
      ing({ _id: '5', referenceId: 'oil', amount: 3 }),
      ing({ _id: '6', amount: 0, nameSnapshot: 'חופשי' })
    ]
    const r = buildDataQualityReport([recipe('r', 'סלט', rows)], [product('oil', 'שמן')], none)
    expect(group(r, 'zeroQty').length).toBe(4)
    expect(group(r, 'zeroQty')[0].name).toBe('שמן')
    expect(group(r, 'zeroQty')[0].link).toEqual(['/recipe-builder', 'r'])
  })

  it('sorts each group by name', () => {
    const find = (): MissingItem[] => [
      { kind: 'unlinked', name: 'תבלין', recipeIds: ['r'] },
      { kind: 'unlinked', name: 'אורז', recipeIds: ['r'] }
    ]
    const r = buildDataQualityReport([recipe('r', 'ר')], [], find)
    expect(group(r, 'unlinked').map((i) => i.name)).toEqual(['אורז', 'תבלין'])
  })
})
