import { cheapestSupplier, chooseSupplier, isPriceHidden } from './supplier-choice'

const src = (prices: number[]) => prices.map((price, i) => ({ supplierId: 's' + i, price }))

describe('hidden prices (plan 1028: a staff read has no price key)', () => {
  const hidden = [{ supplierId: '' }, { supplierId: 'b' }, { supplierId: 'a' }] as Parameters<
    typeof chooseSupplier
  >[0]['sources']

  it('cheapestSupplier gives the first named supplier with a null price', () => {
    expect(cheapestSupplier({ sources: hidden })).toEqual({ supplierId: 'b', price: null })
  })

  it('a chosen supplier is kept with a null price', () => {
    expect(chooseSupplier({ sources: hidden }, 'a')).toEqual({
      supplierId: 'a',
      pricePerBaseUnit: null,
      basis: 'supplier'
    })
  })

  it('with nothing chosen there is no supplier and no price', () => {
    expect(chooseSupplier({ sources: hidden })).toEqual({ supplierId: null, pricePerBaseUnit: null, basis: 'none' })
  })

  it('a visible price of 0 is not hidden: the source is still skipped', () => {
    expect(isPriceHidden({ supplierId: 's0', price: 0 })).toBeFalse()
    expect(cheapestSupplier({ sources: src([0, 7]) })).toEqual({ supplierId: 's1', price: 7 })
    expect(cheapestSupplier({ sources: src([0]) })).toBeNull()
  })
})

describe('chooseSupplier (plan 805: average unless chosen)', () => {
  it('two suppliers 10 and 20, no choice -> 15 average', () => {
    expect(chooseSupplier({ sources: src([10, 20]) })).toEqual({
      supplierId: null,
      pricePerBaseUnit: 15,
      basis: 'average'
    })
  })

  it('chosen 20 -> 20 supplier', () => {
    expect(chooseSupplier({ sources: src([10, 20]) }, 's1')).toEqual({
      supplierId: 's1',
      pricePerBaseUnit: 20,
      basis: 'supplier'
    })
  })

  it('several chosen -> their average', () => {
    expect(chooseSupplier({ sources: src([10, 20, 60]) }, ['s1', 's2'])).toEqual({
      supplierId: null,
      pricePerBaseUnit: 40,
      basis: 'average'
    })
  })

  it('a chosen supplier with no price -> the average of all', () => {
    const sources = [...src([10, 20]), { supplierId: 'x', price: 0 }]
    expect(chooseSupplier({ sources }, 'x')).toEqual({ supplierId: null, pricePerBaseUnit: 15, basis: 'average' })
    expect(chooseSupplier({ sources }, 'gone').pricePerBaseUnit).toBe(15)
  })

  it('no choice (null or undefined) = average', () => {
    expect(chooseSupplier({ sources: src([4, 2]) }, null).pricePerBaseUnit).toBe(3)
    expect(chooseSupplier({ sources: src([4, 2]) }, undefined).basis).toBe('average')
  })

  // Plan 888: one price is that price, never an average.
  it('a single priced supplier, not chosen -> its price, basis single', () => {
    const single = { supplierId: null, pricePerBaseUnit: 7, basis: 'single' as const }
    expect(chooseSupplier({ sources: src([7]) })).toEqual(single)
    expect(chooseSupplier({ sources: src([7]) }, null)).toEqual(single)
    expect(chooseSupplier({ sources: src([7]) }, 'gone')).toEqual(single)
  })

  it('a single priced supplier, chosen -> its price, never average (an explicit pick stays supplier)', () => {
    const choice = chooseSupplier({ sources: src([7]) }, 's0')
    expect(choice.pricePerBaseUnit).toBe(7)
    expect(choice.basis).not.toBe('average')
    expect(choice).toEqual({ supplierId: 's0', pricePerBaseUnit: 7, basis: 'supplier' })
  })

  it('a chosen unpriced supplier with one priced supplier left -> single', () => {
    const sources = [...src([7]), { supplierId: 'x', price: 0 }]
    expect(chooseSupplier({ sources }, 'x')).toEqual({ supplierId: null, pricePerBaseUnit: 7, basis: 'single' })
  })

  it('two priced and two chosen -> average', () => {
    expect(chooseSupplier({ sources: src([10, 20]) }, ['s0', 's1']).basis).toBe('average')
  })

  it('never counts a source with price 0', () => {
    expect(chooseSupplier({ sources: src([0, 7]) }).pricePerBaseUnit).toBe(7)
    expect(chooseSupplier({ sources: src([0, 7]) }).basis).toBe('single')
  })

  it('no priced supplier -> the general price', () => {
    expect(chooseSupplier({ sources: [{ supplierId: '', price: 4 }] })).toEqual({
      supplierId: null,
      pricePerBaseUnit: 4,
      basis: 'general'
    })
  })

  it('prefers the average of priced suppliers over the general price', () => {
    expect(
      chooseSupplier({
        sources: [
          { supplierId: '', price: 4 },
          { supplierId: 'a', price: 9 }
        ]
      }).pricePerBaseUnit
    ).toBe(9)
  })

  it('returns none when nothing is priced', () => {
    expect(chooseSupplier({ sources: [] })).toEqual({ supplierId: null, pricePerBaseUnit: null, basis: 'none' })
    expect(chooseSupplier({ sources: [{ supplierId: 'a', price: 0 }] }).basis).toBe('none')
  })
})

describe('cheapestSupplier (orders keep the cheapest, plan 805)', () => {
  for (const prices of [
    [3, 4, 5],
    [5, 3, 4],
    [6, 7, 5, 3, 4]
  ]) {
    it('picks the cheapest of ' + prices.join(', '), () => {
      expect(cheapestSupplier({ sources: src(prices) })?.price).toBe(3)
    })
  }
  it('keeps the earlier source on a tie', () => {
    expect(cheapestSupplier({ sources: src([4, 3, 3]) })?.supplierId).toBe('s1')
  })
  it('ignores unpriced and unnamed sources, and returns null when none', () => {
    expect(
      cheapestSupplier({
        sources: [
          { supplierId: '', price: 1 },
          { supplierId: 'a', price: 0 }
        ]
      })
    ).toBeNull()
  })
})
