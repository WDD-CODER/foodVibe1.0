import type { Product } from '@models/product.model'
import {
  convertLineAmount,
  isRecipeMeasureUnit,
  pricedSupplierIds,
  purchaseOptionFor,
  sharedSymbolSupplierIds,
  supplierUnitOf,
  type UnitLookup
} from './supplier-unit.util'

const RATES: Record<string, number> = { gram: 1, kg: 1000, liter: 1000, ml: 1, unit: 1 }
const units: UnitLookup = {
  getConversion: (k) => RATES[k] || 1,
  has: (k) => k in RATES
}

const rice = (): Product =>
  ({
    _id: 'rice',
    nameHebrew: 'אורז',
    baseUnit: 'kg',
    sources: [
      { supplierId: 'a', price: 8 },
      { supplierId: 'b', price: 7 },
      { supplierId: 'b', price: 9 },
      { supplierId: '', price: 5 }
    ],
    purchaseOptions: [
      { unitSymbol: 'שק', conversionRate: 10, uom: 'kg', supplierIds: ['a'] },
      { unitSymbol: 'שק', conversionRate: 2.5, uom: 'kg', supplierIds: ['b'] },
      { unitSymbol: 'שק', conversionRate: 25, uom: 'kg' },
      { unitSymbol: 'liter', conversionRate: 0.92, uom: 'kg', supplierIds: ['c', 'a'] }
    ]
  }) as unknown as Product

describe('supplier-unit util (plan 889)', () => {
  describe('purchaseOptionFor', () => {
    it('returns the option of that symbol listing the supplier', () => {
      expect(purchaseOptionFor(rice(), 'שק', 'b')?.conversionRate).toBe(2.5)
    })
    it('else the option of that symbol with no suppliers', () => {
      expect(purchaseOptionFor(rice(), 'שק', 'zz')?.conversionRate).toBe(25)
      expect(purchaseOptionFor(rice(), 'שק', null)?.conversionRate).toBe(25)
    })
    it('else the first option of that symbol', () => {
      expect(purchaseOptionFor(rice(), 'liter', 'zz')?.conversionRate).toBe(0.92)
    })
    it('else null', () => {
      expect(purchaseOptionFor(rice(), 'box', 'a')).toBeNull()
      expect(purchaseOptionFor({ purchaseOptions: undefined } as unknown as Product, 'שק', 'a')).toBeNull()
    })
  })

  describe('supplierUnitOf', () => {
    it('returns the option listing the supplier, the first when several', () => {
      expect(supplierUnitOf(rice(), 'a')?.conversionRate).toBe(10)
      expect(supplierUnitOf(rice(), 'c')?.unitSymbol).toBe('liter')
    })
    it('else null (the supplier sells in the base unit)', () => {
      expect(supplierUnitOf(rice(), 'zz')).toBeNull()
      expect(supplierUnitOf(rice(), null)).toBeNull()
    })
  })

  it('pricedSupplierIds lists each priced named supplier once', () => {
    expect(pricedSupplierIds(rice())).toEqual(['a', 'b'])
  })

  it('sharedSymbolSupplierIds names the suppliers of a symbol only when several options share it', () => {
    expect(sharedSymbolSupplierIds(rice(), 'שק')).toEqual(['a', 'b'])
    expect(sharedSymbolSupplierIds(rice(), 'liter')).toEqual([])
  })

  describe('convertLineAmount', () => {
    it('one whole fish of 5 kg with 60% left is 3 kg of cleaned fish: the same food is bought', () => {
      const fish = {
        ...rice(),
        yieldFactor: 0.6,
        purchaseOptions: [{ unitSymbol: 'fish', conversionRate: 5, uom: 'kg' }]
      } as Product
      expect(convertLineAmount(fish, 1, { unit: 'fish' }, { unit: 'kg' }, units)).toBe(3)
      expect(convertLineAmount(fish, 3000, { unit: 'gram' }, { unit: 'fish' }, units)).toBe(1)
    })

    it('turns 20 kg into 2 sacks of 10 kg', () => {
      expect(convertLineAmount(rice(), 20, { unit: 'kg' }, { unit: 'שק', supplierId: 'a' }, units)).toBe(2)
    })
    it('turns 2 sacks of 10 kg into 8 sacks of 2.5 kg', () => {
      expect(
        convertLineAmount(rice(), 2, { unit: 'שק', supplierId: 'a' }, { unit: 'שק', supplierId: 'b' }, units)
      ).toBe(8)
    })
    it('turns 5 kg into 5.4348 litres through a litre unit of 0.92 kg', () => {
      expect(convertLineAmount(rice(), 5, { unit: 'kg' }, { unit: 'liter', supplierId: 'c' }, units)).toBe(5.4348)
    })
    it('converts a registry unit through the base unit', () => {
      expect(convertLineAmount(rice(), 500, { unit: 'gram' }, { unit: 'kg' }, units)).toBe(0.5)
    })
    it('returns null for a unit the product does not know (the amount is kept)', () => {
      expect(convertLineAmount(rice(), 5, { unit: 'kg' }, { unit: 'box' }, units)).toBeNull()
      expect(convertLineAmount(rice(), 5, { unit: 'box' }, { unit: 'kg' }, units)).toBeNull()
    })
  })
})

describe('isRecipeMeasureUnit (plan 930)', () => {
  const measures = [
    'tablespoon',
    'tbsp',
    'teaspoon',
    'tsp',
    'cup',
    'pinch',
    'gram',
    'kg',
    'ml',
    'liter',
    'כף',
    'כפית',
    'כוס',
    'קורט',
    'גרם'
  ]
  const packs = ['crate', 'carton', 'tray', 'ארגז', 'מגש', 'unit']

  it('knows the recipe measures', () => {
    for (const m of measures) expect(isRecipeMeasureUnit(m)).withContext(m).toBeTrue()
  })

  it('does not take a pack for a recipe measure', () => {
    for (const p of packs) expect(isRecipeMeasureUnit(p)).withContext(p).toBeFalse()
  })
})
