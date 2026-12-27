import type { Product } from '@models/product.model'
import {
  belowMinimum,
  countedAtFromIso,
  isoFromCountedAt,
  unitOptionsFor,
  unitPickLabel,
  unitPicksFor
} from './stock-count.util'

const product = (id: string, min: number, extra: Partial<Product> = {}): Product =>
  ({ _id: id, nameHebrew: id, baseUnit: 'kg', purchaseOptions: [], minStockLevel: min, ...extra }) as unknown as Product

describe('stock-count.util', () => {
  describe('belowMinimum', () => {
    const products = [product('a', 10), product('b', 10), product('c', 10), product('d', 10), product('e', 0)]
    const onHand = [
      { productId: 'a', baseQuantity: 4, countedAt: 1 },
      { productId: 'b', baseQuantity: 10, countedAt: 1 },
      { productId: 'c', baseQuantity: 12, countedAt: 1 },
      { productId: 'e', baseQuantity: 0, countedAt: 1 }
    ]

    it('lists on-hand 4 under minimum 10, not 10, not 12', () => {
      expect(belowMinimum(products, onHand).rows.map((r) => r.product._id)).toEqual(['a'])
    })

    it('does not list a product with no on-hand row and counts it as uncounted', () => {
      const result = belowMinimum(products, onHand)
      expect(result.rows.some((r) => r.product._id === 'd')).toBeFalse()
      expect(result.uncounted).toBe(1)
    })

    it('orders by how empty the product is', () => {
      const result = belowMinimum(
        [product('x', 10), product('y', 10)],
        [
          { productId: 'x', baseQuantity: 6, countedAt: 1 },
          { productId: 'y', baseQuantity: 1, countedAt: 1 }
        ]
      )
      expect(result.rows.map((r) => r.product._id)).toEqual(['y', 'x'])
    })
  })

  describe('unitOptionsFor', () => {
    it('gives the base unit, the crate, then gram for a kg product', () => {
      const p = product('k', 1, { purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 12 }] })
      expect(unitOptionsFor(p)).toEqual(['kg', 'crate', 'gram'])
    })

    it('skips a purchase option with no rate and gives ml and liter for a volume base', () => {
      const p = product('v', 1, { baseUnit: 'liter', purchaseOptions: [{ unitSymbol: 'bad', conversionRate: 0 }] })
      expect(unitOptionsFor(p)).toEqual(['liter', 'ml'])
    })
  })

  describe('unitPicksFor', () => {
    const units = { getConversion: () => 1, has: () => true }
    const box = (conversionRate: number, supplierIds?: string[]) => ({ unitSymbol: 'box', conversionRate, supplierIds })
    const picks = (...purchaseOptions: ReturnType<typeof box>[]) =>
      unitPicksFor(product('k', 1, { purchaseOptions } as never), ['kg', 'box'], units).map((p) => p.value)

    it('keeps one choice when the box is the same size for every supplier', () => {
      expect(picks(box(5, ['a']), box(5, ['b']))).toEqual(['kg', 'box'])
    })

    it('gives a choice per supplier when the sizes differ, and one more for a box anyone sells', () => {
      expect(picks(box(5, ['a']), box(10, ['b']))).toEqual(['kg', 'box|a', 'box|b'])
      expect(picks(box(5, ['a']), box(10))).toEqual(['kg', 'box|a', 'box'])
    })
  })

  describe('unitPickLabel', () => {
    const units = { getConversion: () => 1, has: () => true }
    const p = product('k', 1, {
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10, supplierIds: ['b'] }]
    } as never)
    const label = (names: [string, string][]) =>
      unitPickLabel(
        p,
        { unit: 'box', supplierId: 'b' },
        units,
        new Map(names.map(([_id, nameHebrew]) => [_id, { nameHebrew }])),
        (key: string) => key
      )

    it('names the supplier, or says it is unknown with the size, never a raw id', () => {
      expect(label([['b', 'השוק']])).toBe('box · השוק')
      expect(label([])).toBe('box · supplier_unknown (10 kg)')
    })
  })

  describe('countedAtFromIso', () => {
    it('returns now for today and noon local for another date', () => {
      const now = new Date(2026, 10, 19, 15, 30).getTime()
      expect(countedAtFromIso('2026-11-19', now)).toBe(now)
      expect(countedAtFromIso('2026-11-10', now)).toBe(new Date(2026, 10, 10, 12).getTime())
      expect(isoFromCountedAt(now)).toBe('2026-11-19')
    })
  })
})
