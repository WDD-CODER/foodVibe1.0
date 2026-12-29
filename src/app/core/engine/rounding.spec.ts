import {
  cleanFloat,
  cookAmount,
  formatDecimal1,
  formatMoney,
  formatPct1,
  formatPctInt,
  formatQty,
  formatWeight,
  roundMoney,
  roundPortions
} from './rounding'

describe('rounding', () => {
  it('roundPortions drops float noise before rounding up', () => {
    expect(roundPortions(1.1 * 1.1 * 100)).toBe(121)
    expect(roundPortions(126.5)).toBe(127)
    expect(roundPortions(126.0000001)).toBe(126)
    expect(roundPortions(126.4)).toBe(127)
  })

  it('formatQty switches gram to kg only above 1000', () => {
    expect(formatQty(1500, 'gram')).toEqual({ qty: 1.5, unit: 'kg' })
    expect(formatQty(1000, 'gram')).toEqual({ qty: 1000, unit: 'gram' })
    expect(formatQty(499.6, 'g')).toEqual({ qty: 500, unit: 'gram' })
  })

  it('formatQty keeps kg and liter to 2 decimals and switches ml to liter above 1000', () => {
    expect(formatQty(18.754, 'kg')).toEqual({ qty: 18.75, unit: 'kg' })
    expect(formatQty(1500, 'ml')).toEqual({ qty: 1.5, unit: 'liter' })
    expect(formatQty(2.346, 'liter')).toEqual({ qty: 2.35, unit: 'liter' })
  })

  it('formatQty never turns a small amount into 0', () => {
    expect(formatQty(0.004, 'kg')).toEqual({ qty: 4, unit: 'gram' })
    expect(formatQty(0.014, 'kg')).toEqual({ qty: 14, unit: 'gram' })
    expect(formatQty(0.0025, 'liter')).toEqual({ qty: 3, unit: 'ml' })
    expect(formatQty(0.0004, 'kg')).toEqual({ qty: 0.4, unit: 'gram' })
    expect(formatQty(0.3, 'gram')).toEqual({ qty: 0.3, unit: 'gram' })
    expect(formatQty(0.001, 'ml')).toEqual({ qty: 0.01, unit: 'ml' })
    expect(formatQty(0.05, 'kg')).toEqual({ qty: 0.05, unit: 'kg' })
    expect(formatQty(0.125, 'kg')).toEqual({ qty: 0.13, unit: 'kg' })
    expect(formatQty(0, 'kg')).toEqual({ qty: 0, unit: 'kg' })
  })

  it('formatQty rounds countable units up and keeps the unit label', () => {
    expect(formatQty(2.1, 'unit')).toEqual({ qty: 3, unit: 'unit' })
    expect(formatQty(1.875, 'ארגז')).toEqual({ qty: 2, unit: 'ארגז' })
    expect(formatQty(3.0000001, 'unit')).toEqual({ qty: 3, unit: 'unit' })
  })

  it('formats money, percents and numeric money', () => {
    expect(formatMoney(1234.5)).toBe('₪1,234.50')
    expect(formatPct1(16.666)).toBe('16.7%')
    expect(formatPctInt(57.14)).toBe('57%')
    expect(roundMoney(93.745)).toBe(93.75)
  })

  it('writes a loss with the minus before the shekel sign (plan 945)', () => {
    expect(formatMoney(-51.6)).toBe('-₪51.60')
    expect(formatMoney(-86.42)).toBe('-₪86.42')
    expect(formatMoney(-0.004)).toBe('₪0.00')
  })

  it('formatWeight writes kg from 1,000 g and whole grams below (plan 945)', () => {
    const translate = (key: string) => (key === 'weight_kg_text' ? '{n} ק"ג' : '{n} גרם')
    expect(formatWeight(1270, translate)).toBe('1.27 ק"ג')
    expect(formatWeight(1000, translate)).toBe('1 ק"ג')
    expect(formatWeight(820, translate)).toBe('820 גרם')
  })

  it('formatDecimal1 keeps one decimal and drops a trailing .0', () => {
    expect(formatDecimal1(2.345)).toBe('2.3')
    expect(formatDecimal1(3)).toBe('3')
    expect(formatDecimal1(0.7)).toBe('0.7')
    expect(formatDecimal1(6.96)).toBe('7')
  })

  it('cleanFloat drops float noise and keeps real decimals', () => {
    expect(cleanFloat(1.1 * 100)).toBe(110)
    expect(cleanFloat(0.07 * 100)).toBe(7)
    expect(cleanFloat(5.2)).toBe(5.2)
    expect(cleanFloat(110.00000000000001, 2)).toBe(110)
    expect(cleanFloat(5.25, 2)).toBe(5.25)
  })

  it('a half goes away from 0, for a loss as for a profit', () => {
    expect(roundMoney(149.995)).toBe(150)
    expect(roundMoney(-149.995)).toBe(-150)
  })
})

describe('cookAmount (plan 942)', () => {
  it('writes kg as whole grams and liter as whole ml', () => {
    expect(cookAmount(2.4, 'kg')).toEqual({ qty: 2400, unit: 'gram' })
    expect(cookAmount(0.48, 'kg')).toEqual({ qty: 480, unit: 'gram' })
    expect(cookAmount(1.7, 'kg')).toEqual({ qty: 1700, unit: 'gram' })
    expect(cookAmount(1.36, 'kg')).toEqual({ qty: 1360, unit: 'gram' })
    expect(cookAmount(0.12, 'liter')).toEqual({ qty: 120, unit: 'ml' })
    expect(cookAmount(0.17, 'liter')).toEqual({ qty: 170, unit: 'ml' })
  })

  it('writes less than 1 g as part of a gram, never 0', () => {
    expect(cookAmount(0.0004, 'kg')).toEqual({ qty: 0.4, unit: 'gram' })
    expect(cookAmount(0.0002, 'kg')).toEqual({ qty: 0.2, unit: 'gram' })
    expect(cookAmount(0.0009996, 'liter')).toEqual({ qty: 1, unit: 'ml' })
    expect(cookAmount(0.000001, 'kg')).toEqual({ qty: 0.01, unit: 'gram' })
    expect(cookAmount(0, 'kg')).toEqual({ qty: 0, unit: 'gram' })
  })

  it('leaves other units as they are', () => {
    expect(cookAmount(2.5, 'unit')).toEqual({ qty: 2.5, unit: 'unit' })
    expect(cookAmount(1.5, 'tablespoon')).toEqual({ qty: 1.5, unit: 'tablespoon' })
  })
})
