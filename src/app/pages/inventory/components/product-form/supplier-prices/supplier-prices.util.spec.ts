import type { Product } from '@models/product.model'
import {
  buildSources,
  cheapestPrice,
  fillSupplierPrices,
  packNeedsName,
  packsFromProduct,
  pricesFromProduct,
  reconcilePack,
  type SupplierPack
} from './supplier-prices.util'

describe('fillSupplierPrices', () => {
  it('starts the first supplier from the existing price', () => {
    expect(fillSupplierPrices(['a'], {}, 4)).toEqual({ a: 4 })
  })

  it('leaves the first row empty (waiting for price) when there is no price', () => {
    expect(fillSupplierPrices(['a'], {}, 0)).toEqual({ a: null })
  })

  it('copies the first row price into a new supplier and keeps filled rows', () => {
    expect(fillSupplierPrices(['a', 'b', 'c'], { a: 4, b: 5 }, 4)).toEqual({ a: 4, b: 5, c: 4 })
  })

  it('does not change filled rows when row 1 changes later', () => {
    expect(fillSupplierPrices(['a', 'b'], { a: 9, b: 5 }, 9)).toEqual({ a: 9, b: 5 })
  })

  it('drops a removed supplier and copies row 1 again when it is re-added', () => {
    const afterRemove = fillSupplierPrices(['a'], { a: 4, b: 5 }, 4)
    expect(afterRemove).toEqual({ a: 4 })
    expect(fillSupplierPrices(['a', 'b'], afterRemove, 4)).toEqual({ a: 4, b: 4 })
  })
})

describe('cheapestPrice', () => {
  it('is the lowest positive row, or 0', () => {
    expect(cheapestPrice({ a: 4, b: 5, c: null })).toBe(4)
    expect(cheapestPrice({ a: null })).toBe(0)
    expect(cheapestPrice({})).toBe(0)
  })
})

describe('pricesFromProduct', () => {
  it('reads each supplier its own price', () => {
    const product = {
      sources: [
        { supplierId: 'a', price: 4, addedAt: 0 },
        { supplierId: 'b', price: 5, addedAt: 0 }
      ]
    } as unknown as Product
    expect(pricesFromProduct(product)).toEqual({ a: 4, b: 5 })
  })

  it('shows a source with no price as waiting', () => {
    const product = { sources: [{ supplierId: 'a', price: 0, addedAt: 0 }] } as unknown as Product
    expect(pricesFromProduct(product)).toEqual({ a: null })
  })
})

describe('buildSources', () => {
  it('saves each supplier its own price and keeps who added it', () => {
    const existing = [{ supplierId: 'a', price: 1, addedBy: 'u1', addedAt: 7 }]
    const out = buildSources({ supplierIds_: ['a', 'b'], supplierPrices_: { a: 4, b: 5 } }, existing)
    expect(out.map((s) => [s.supplierId, s.price])).toEqual([
      ['a', 4],
      ['b', 5]
    ])
    expect(out[0].addedBy).toBe('u1')
    expect(out[0].addedAt).toBe(7)
  })

  it('saves an empty row as no price', () => {
    expect(buildSources({ supplierIds_: ['a'], supplierPrices_: { a: null } }, [])[0].price).toBe(0)
  })

  it('without suppliers keeps the single price as the general price', () => {
    expect(buildSources({ buy_price_global_: 6 }, []).map((s) => [s.supplierId, s.price])).toEqual([['', 6]])
    expect(buildSources({}, [])).toEqual([])
  })
})

const pack = (over: Partial<SupplierPack> = {}): SupplierPack => ({
  size: null,
  unit: '',
  price: null,
  sku: '',
  name: '',
  ...over
})

describe('reconcilePack', () => {
  it('pack price and size derive the per-unit price', () => {
    expect(reconcilePack(null, pack({ size: 25, unit: 'שק', price: 150 }), 'packPrice').price).toBe(6)
  })

  it('per-unit price and size derive the pack price', () => {
    const out = reconcilePack(6, pack({ size: 25, unit: 'שק' }), 'price')
    expect(out.pack.price).toBe(150)
    expect(out.price).toBe(6)
  })

  it('a new size re-derives the per-unit price from a pack price, else the pack price from the unit price', () => {
    expect(reconcilePack(6, pack({ size: 10, unit: 'שק', price: 150 }), 'size').price).toBe(15)
    expect(reconcilePack(6, pack({ size: 10, unit: 'שק' }), 'size').pack.price).toBe(60)
  })

  it('does nothing without a size', () => {
    expect(reconcilePack(6, pack({ price: 150 }), 'packPrice').price).toBe(6)
  })
})

describe('packNeedsName', () => {
  it('is true for a size without a name only', () => {
    expect(packNeedsName(pack({ size: 25 }))).toBe(true)
    expect(packNeedsName(pack({ size: 25, unit: 'שק' }))).toBe(false)
    expect(packNeedsName(pack())).toBe(false)
  })
})

describe('packs in sources', () => {
  it('reads the pack of a source and saves it back', () => {
    const product = {
      sources: [{ supplierId: 'a', price: 6, packSize: 25, packUnit: 'שק', packPrice: 150, sku: 'K-25', addedAt: 1 }]
    } as unknown as Product
    const packs = packsFromProduct(product)
    expect(packs['a']).toEqual({ size: 25, unit: 'שק', price: 150, sku: 'K-25', name: '' })
    const out = buildSources({ supplierIds_: ['a'], supplierPrices_: { a: 6 }, supplierPacks_: packs }, product.sources)
    expect(out[0]).toEqual(jasmine.objectContaining({ packSize: 25, packUnit: 'שק', packPrice: 150, sku: 'K-25' }))
    expect('supplierProductName' in out[0]).toBe(false)
  })

  it('drops empty pack fields when saving', () => {
    const existing = [{ supplierId: 'a', price: 6, packSize: 25, packUnit: 'שק', addedAt: 1 }]
    const out = buildSources(
      { supplierIds_: ['a'], supplierPrices_: { a: 6 }, supplierPacks_: { a: pack() } },
      existing
    )
    expect(out[0].packSize).toBeUndefined()
    expect(out[0].packUnit).toBeUndefined()
    expect(Object.keys(out[0])).not.toContain('sku')
  })
})
