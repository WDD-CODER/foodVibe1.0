import { FIXTURE_UNITS, makeProduct, makeRecipe } from './testing/event-plan.fixture'
import { isUnitConvertible } from '@schemas/units/to-base'
import { readYield, toBase, toYield, unitFamily, yieldConversionIsPlausible } from './units'

describe('units', () => {
  const kgProduct = makeProduct({
    _id: 'p',
    nameHebrew: 'עגבנייה',
    baseUnit: 'kg',
    purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10, uom: 'kg' }]
  })

  it('classifies unit families', () => {
    expect(unitFamily('gram')).toBe('mass')
    expect(unitFamily('g')).toBe('mass')
    expect(unitFamily('ml')).toBe('volume')
    expect(unitFamily('unit')).toBe('count')
    expect(unitFamily('ארגז')).toBe('custom')
  })

  it('converts inside a family and through a purchase option', () => {
    expect(toBase(500, 'gram', kgProduct, FIXTURE_UNITS)).toBe(0.5)
    expect(toBase(2, 'kg', kgProduct, FIXTURE_UNITS)).toBe(2)
    expect(toBase(3, 'ארגז', kgProduct, FIXTURE_UNITS)).toBe(30)
  })

  it('does not convert mass to volume or an unknown unit', () => {
    expect(toBase(1, 'liter', kgProduct, FIXTURE_UNITS)).toBeNull()
    expect(toBase(3, 'unit', kgProduct, FIXTURE_UNITS)).toBeNull()
  })

  describe('isUnitConvertible (plan 928)', () => {
    it('a weight product has no size for a spoon, pinch, cup or plain unit', () => {
      for (const u of ['tablespoon', 'pinch', 'cup', 'unit']) {
        expect(isUnitConvertible(u, kgProduct, FIXTURE_UNITS)).toBe(false)
      }
    })

    it('a weight product reads gram and kg', () => {
      expect(isUnitConvertible('gram', kgProduct, FIXTURE_UNITS)).toBe(true)
      expect(isUnitConvertible('kg', kgProduct, FIXTURE_UNITS)).toBe(true)
    })

    it('a liter product reads a spoon as volume', () => {
      const oil = makeProduct({ _id: 'o', nameHebrew: 'שמן', baseUnit: 'liter' })
      expect(isUnitConvertible('tablespoon', oil, FIXTURE_UNITS)).toBe(true)
    })

    it('a purchase unit of the product is readable', () => {
      const tahini = makeProduct({
        _id: 't',
        nameHebrew: 'טחינה',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'כף', conversionRate: 0.015, uom: 'kg' }]
      })
      expect(isUnitConvertible('כף', tahini, FIXTURE_UNITS)).toBe(true)
    })

    it('a unit product reads unit; an empty unit is false', () => {
      const egg = makeProduct({ _id: 'e', nameHebrew: 'ביצה', baseUnit: 'unit' })
      expect(isUnitConvertible('unit', egg, FIXTURE_UNITS)).toBe(true)
      expect(isUnitConvertible('', kgProduct, FIXTURE_UNITS)).toBe(false)
    })
  })

  it('converts into a prep yield unit, yield conversions first', () => {
    const sauce = makeRecipe({ _id: 'r', nameHebrew: 'רוטב', yieldAmount: 1, yieldUnit: 'kg' })
    expect(toYield(200, 'gram', sauce, FIXTURE_UNITS)).toBe(0.2)
    expect(toYield(1, 'liter', sauce, FIXTURE_UNITS)).toBeNull()
    const withConv = makeRecipe({
      _id: 'r2',
      nameHebrew: 'לחם',
      yieldAmount: 1,
      yieldUnit: 'kg',
      yieldConversions: [{ amount: 4, unit: 'unit' }]
    })
    expect(toYield(2, 'unit', withConv, FIXTURE_UNITS)).toBe(0.5)
  })

  // Plan 908: «ממרח פלפלים וטופו» — 750 g yield written as «40 ml» too; 300 ml used read as 7.5 batches.
  const spread = makeRecipe({
    _id: 'r3',
    nameHebrew: 'ממרח',
    yieldAmount: 750,
    yieldUnit: 'gram',
    yieldConversions: [
      { amount: 750, unit: 'gram' },
      { amount: 40, unit: 'ml' },
      { amount: 1, unit: 'dish' }
    ]
  })

  it('reads a yield conversion as the whole batch in that unit', () => {
    const soup = makeRecipe({
      _id: 'r4',
      nameHebrew: 'מרק',
      yieldAmount: 2000,
      yieldUnit: 'gram',
      yieldConversions: [
        { amount: 2000, unit: 'gram' },
        { amount: 2, unit: 'liter' }
      ]
    })
    expect(toYield(500, 'ml', soup, FIXTURE_UNITS)).toBe(500)
    expect(toYield(1, 'cup', soup, FIXTURE_UNITS)).toBeCloseTo(240, 9)
    expect(toYield(1, 'liter', soup, FIXTURE_UNITS)).toBe(1000)
    expect(toYield(1, 'dish', spread, FIXTURE_UNITS)).toBe(750)
  })

  it('does not trust a conversion that makes the batch an impossible density, and says why', () => {
    expect(yieldConversionIsPlausible({ amount: 40, unit: 'ml' }, spread, FIXTURE_UNITS)).toBeFalse()
    expect(yieldConversionIsPlausible({ amount: 750, unit: 'gram' }, spread, FIXTURE_UNITS)).toBeTrue()
    expect(yieldConversionIsPlausible({ amount: 700, unit: 'ml' }, spread, FIXTURE_UNITS)).toBeTrue()
    expect(yieldConversionIsPlausible({ amount: 4, unit: 'unit' }, spread, FIXTURE_UNITS)).toBeTrue()
    expect(yieldConversionIsPlausible({ amount: 300, unit: 'gram' }, spread, FIXTURE_UNITS)).toBeFalse()
    expect(readYield(300, 'ml', spread, FIXTURE_UNITS)).toEqual({ qty: null, reason: 'bad-conversion' })
    expect(toYield(300, 'ml', spread, FIXTURE_UNITS)).toBeNull()
    expect(readYield(0.3, 'liter', spread, FIXTURE_UNITS)).toEqual({ qty: null, reason: 'bad-conversion' })
  })

  it('says there is no unit path when ml meets a gram yield with no ml conversion', () => {
    const salsa = makeRecipe({
      _id: 'r5',
      nameHebrew: 'סלסה',
      yieldAmount: 700,
      yieldUnit: 'gram',
      yieldConversions: [
        { amount: 700, unit: 'gram' },
        { amount: 30, unit: 'dish' }
      ]
    })
    expect(readYield(300, 'ml', salsa, FIXTURE_UNITS)).toEqual({ qty: null, reason: 'no-unit-path' })
    expect(readYield(350, 'gram', salsa, FIXTURE_UNITS)).toEqual({ qty: 350 })
  })
})
