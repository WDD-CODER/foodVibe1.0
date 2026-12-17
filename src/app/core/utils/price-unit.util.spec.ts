import { priceForReading, priceInProductUnit } from '@schemas/units/price-unit'

describe('priceInProductUnit (plan 843, 929)', () => {
  it('converts inside a family with 6 decimals', () => {
    expect(priceInProductUnit(0.025, 'gram', 'kg')).toBe(25)
    expect(priceInProductUnit(0.005, 'gram', 'kg')).toBe(5)
    expect(priceInProductUnit(0.012, 'gram', 'kg')).toBe(12)
    expect(priceInProductUnit(12, 'kg', 'gram')).toBe(0.012)
  })
  it('is null across families', () => {
    expect(priceInProductUnit(5, 'unit', 'kg')).toBeNull()
  })
})

describe('priceForReading (plan 929)', () => {
  it('reads a gram product per kg and an ml product per liter', () => {
    expect(priceForReading(0.012, 'gram')).toEqual({ price: 12, unit: 'kg' })
    expect(priceForReading(0.015, 'gram')).toEqual({ price: 15, unit: 'kg' })
    expect(priceForReading(0.02, 'ml')).toEqual({ price: 20, unit: 'liter' })
  })
  it('returns kg, liter and unit products unchanged', () => {
    expect(priceForReading(5.5, 'kg')).toEqual({ price: 5.5, unit: 'kg' })
    expect(priceForReading(7, 'liter')).toEqual({ price: 7, unit: 'liter' })
    expect(priceForReading(3, 'unit')).toEqual({ price: 3, unit: 'unit' })
  })
})
