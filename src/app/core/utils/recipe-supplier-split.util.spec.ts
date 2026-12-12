import type { Product } from '@models/product.model'
import { groupRowsBySupplier, supplierIdOfProduct } from './recipe-supplier-split.util'

describe('recipe-supplier-split.util', () => {
  const names: Record<string, string> = { s1: 'בית הירקות', s2: 'אלון' }
  const supplierOf = (row: { productId?: string }): string | null =>
    ({ p1: 's1', p2: 's2', p3: 's1' })[row.productId ?? ''] ?? null

  const product = {
    sources: [
      { supplierId: 'a', price: 5 },
      { supplierId: 'b', price: 3 },
      { supplierId: '', price: 1 }
    ]
  } as unknown as Product

  it('picks the cheapest priced named supplier, null without one', () => {
    expect(supplierIdOfProduct(product)).toBe('b')
    expect(supplierIdOfProduct({ sources: [] } as unknown as Product)).toBeNull()
    expect(supplierIdOfProduct(undefined)).toBeNull()
  })

  it('the supplier chosen on the ingredient wins when it prices the product; a stale choice falls back to the cheapest', () => {
    expect(supplierIdOfProduct(product, 'a')).toBe('a')
    expect(supplierIdOfProduct(product, 'gone')).toBe('b')
    expect(supplierIdOfProduct(product, null)).toBe('b')
  })

  it('groups by supplier name, puts the no-supplier section last and keeps every row', () => {
    const rows = [
      { productId: 'p1', n: 1 },
      { productId: 'p2', n: 2 },
      { productId: undefined, n: 3 },
      { productId: 'p3', n: 4 },
      { productId: 'gone', n: 5 }
    ]
    const sections = groupRowsBySupplier(rows, supplierOf, (id) => names[id], 'ללא ספק')
    expect(sections.map((s) => s.name)).toEqual(['אלון', 'בית הירקות', 'ללא ספק'])
    expect(sections[1].rows.map((r) => r.n)).toEqual([1, 4])
    expect(sections[2].supplierId).toBeNull()
    expect(sections.flatMap((s) => s.rows).length).toBe(rows.length)
  })

  it('has no no-supplier section when every row has a supplier', () => {
    const sections = groupRowsBySupplier([{ productId: 'p1' }], supplierOf, (id) => names[id], 'ללא ספק')
    expect(sections.length).toBe(1)
  })
})
