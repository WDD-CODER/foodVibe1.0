import { recipeUnitsOf } from './recipe-units.util'

describe('recipeUnitsOf (plan 883)', () => {
  it('offers the yield unit first, then each conversion unit', () => {
    expect(recipeUnitsOf({ yieldUnit: 'unit', yieldConversions: [{ amount: 1, unit: 'kg' }] })).toEqual(['unit', 'kg'])
  })

  it('lists a unit once, trimmed, and skips empty ones', () => {
    const yieldConversions = [
      { amount: 1, unit: 'unit' },
      { amount: 1, unit: ' kg ' },
      { amount: 2, unit: 'kg' },
      { amount: 1, unit: '' }
    ]
    expect(recipeUnitsOf({ yieldUnit: 'unit', yieldConversions })).toEqual(['unit', 'kg'])
  })

  it('a recipe with no yield unit is counted in units', () => {
    expect(recipeUnitsOf({ yieldUnit: '' })).toEqual(['unit'])
  })
})
