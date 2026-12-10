import type { Product } from '../models/product.model'
import { convertLineAmount, purchaseOptionFor, supplierUnitOf } from './supplier-unit.util'

const rates: Record<string, number> = { gram: 1, kg: 1000, liter: 1000, ml: 1, unit: 1 }
const units = {
  getConversion: (key: string): number => rates[key] || 1,
  has: (key: string): boolean => key in rates
}

const TEN = { unitSymbol: 'שק', conversionRate: 10, uom: 'kg', supplierIds: ['a', 'c'] }
const SMALL = { unitSymbol: 'שק', conversionRate: 2.5, uom: 'kg', supplierIds: ['b'] }
const OPEN = { unitSymbol: 'שק', conversionRate: 5, uom: 'kg' }
const LITRE = { unitSymbol: 'liter', conversionRate: 0.92, uom: 'kg' }

const product = (purchaseOptions: unknown[]): Product => ({ baseUnit: 'kg', purchaseOptions }) as unknown as Product

describe('supplier unit (plan 889)', () => {
  it('prefers the option listing the supplier, then the one with no suppliers, then the first', () => {
    const p = product([TEN, SMALL, OPEN])
    expect(purchaseOptionFor(p, 'שק', 'b')).toBe(p.purchaseOptions[1])
    expect(purchaseOptionFor(p, 'שק', 'z')).toBe(p.purchaseOptions[2])
    expect(purchaseOptionFor(p, 'שק', null)).toBe(p.purchaseOptions[2])
    const listedOnly = product([TEN, SMALL])
    expect(purchaseOptionFor(listedOnly, 'שק', 'z')).toBe(listedOnly.purchaseOptions[0])
    expect(purchaseOptionFor(p, 'ארגז', 'a')).toBeNull()
  })

  it('finds the unit a supplier sells in, the first when several', () => {
    const p = product([OPEN, TEN, { ...SMALL, supplierIds: ['b', 'a'] }])
    expect(supplierUnitOf(p, 'a')).toBe(p.purchaseOptions[1])
    expect(supplierUnitOf(p, 'z')).toBeNull()
  })

  it('keeps the quantity of food when the unit changes', () => {
    const p = product([TEN, SMALL, LITRE])
    expect(convertLineAmount(p, 20, { unit: 'kg' }, { unit: 'שק', supplierId: 'a' }, units)).toBe(2)
    expect(convertLineAmount(p, 2, { unit: 'שק', supplierId: 'a' }, { unit: 'שק', supplierId: 'b' }, units)).toBe(8)
    expect(convertLineAmount(p, 5, { unit: 'kg' }, { unit: 'liter' }, units)).toBe(5.4348)
  })

  it('returns null for a unit the product does not know', () => {
    const p = product([TEN])
    expect(convertLineAmount(p, 5, { unit: 'jar' }, { unit: 'שק' }, units)).toBeNull()
    expect(convertLineAmount(p, 5, { unit: 'kg' }, { unit: 'jar' }, units)).toBeNull()
  })
})
