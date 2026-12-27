'use strict'
/** Plan 635 - the shared unit rule as the server loads it. */
const { toBase, unitRatesFrom, isUnitRecognised, unitNeedsSupplier } = require('../generated/schemas/units/to-base')

const rates = unitRatesFrom([])
const kgProduct = {
  baseUnit: 'kg',
  purchaseOptions: [
    { unitSymbol: 'ארגז', conversionRate: 10, uom: 'kg' },
    { unitSymbol: 'צנצנת', conversionRate: 500, uom: 'gram' },
  ],
}
const gramProduct = { baseUnit: 'gram', purchaseOptions: [] }

describe('toBase', () => {
  it('converts gram to kg', () => expect(toBase(500, 'gram', kgProduct, rates)).toBe(0.5))
  it('converts kg to gram', () => expect(toBase(2, 'kg', gramProduct, rates)).toBe(2000))
  it('converts a crate', () => expect(toBase(3, 'ארגז', kgProduct, rates)).toBe(30))
  it('converts a jar typed in grams on a kilo product', () => expect(toBase(2, 'צנצנת', kgProduct, rates)).toBe(1))
  it('never converts mass to volume', () => expect(toBase(1, 'liter', kgProduct, rates)).toBeNull())
  it('answers null for an unknown unit', () => expect(toBase(1, 'zzz', kgProduct, rates)).toBeNull())
})

describe('a unit name two suppliers use for different sizes', () => {
  const boxes = (...options) => ({
    baseUnit: 'kg',
    purchaseOptions: options.map(([conversionRate, ...supplierIds]) => ({ unitSymbol: 'ארגז', conversionRate, supplierIds })),
  })
  const salmon = boxes([5, 'a'], [10, 'b'])
  it('converts by the supplier it belongs to', () => {
    expect(toBase(1, 'ארגז', salmon, rates, 'a')).toBe(5)
    expect(toBase(1, 'ארגז', salmon, rates, 'b')).toBe(10)
  })
  it('a supplier with no box of its own gets the one anyone sells', () => {
    expect(toBase(1, 'ארגז', boxes([5, 'a'], [8]), rates, 'c')).toBe(8)
  })
  it('needs the supplier only when the sizes differ and nobody sells an open one', () => {
    expect(unitNeedsSupplier(salmon, 'ארגז', rates)).toBe(true)
    expect(unitNeedsSupplier(boxes([5, 'a'], [5, 'b']), 'ארגז', rates)).toBe(false)
    expect(unitNeedsSupplier(boxes([5, 'a'], [8]), 'ארגז', rates)).toBe(false)
    expect(unitNeedsSupplier(salmon, 'kg', rates)).toBe(false)
  })
})

describe('unitRatesFrom', () => {
  it('keeps the system units over a stored term', () => {
    expect(unitRatesFrom([{ key: 'kg', gramRate: 5 }]).getConversion('kg')).toBe(1000)
  })
  it('lets a later term replace an earlier one (own over master)', () => {
    const r = unitRatesFrom([{ key: 'crate', gramRate: 100 }, { key: 'crate', gramRate: 250 }])
    expect(r.getConversion('crate')).toBe(250)
  })
  it('reads an unknown key as 1', () => {
    const r = unitRatesFrom([])
    expect(r.getConversion('nope')).toBe(1)
    expect(r.has('nope')).toBe(false)
  })
})

describe('isUnitRecognised', () => {
  const r = unitRatesFrom([{ key: 'crate', gramRate: 100 }])
  it('knows a system unit', () => expect(isUnitRecognised('kg', gramProduct, r)).toBe(true))
  it('knows an alias', () => expect(isUnitRecognised('gr', gramProduct, r)).toBe(true))
  it('knows a purchase option', () => expect(isUnitRecognised('ארגז', kgProduct, r)).toBe(true))
  it('knows a stored custom unit', () => expect(isUnitRecognised('crate', gramProduct, r)).toBe(true))
  it('does not know an unknown unit', () => expect(isUnitRecognised('צרור', gramProduct, r)).toBe(false))
  it('does not know an empty unit', () => {
    expect(isUnitRecognised('', gramProduct, r)).toBe(false)
    expect(isUnitRecognised('  ', gramProduct, r)).toBe(false)
  })
})
