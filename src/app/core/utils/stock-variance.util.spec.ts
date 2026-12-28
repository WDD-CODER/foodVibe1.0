import type { MenuDish } from '@models/menu-dish.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { computeStockVariance, periodDays, type StockVarianceInput, type VarianceCount } from './stock-variance.util'

const at = (day: number, hour = 12): number => new Date(2026, 5, day, hour).getTime()
const iso = (day: number): string => `2026-06-${String(day).padStart(2, '0')}`

const product = (id: string, name = id): Product =>
  ({
    _id: id,
    nameHebrew: name,
    baseUnit: 'kg',
    purchaseOptions: [],
    yieldFactor: 1,
    sources: []
  }) as unknown as Product

/** One portion uses `kg` of each listed product. */
const recipe = (id: string, uses: Record<string, number>): Recipe =>
  ({
    _id: id,
    nameHebrew: id,
    recipeType: 'dish',
    yieldAmount: 1,
    yieldUnit: 'portion',
    ingredients: Object.entries(uses).map(([ref, amount], i) => ({
      _id: `${id}-${i}`,
      type: 'product',
      referenceId: ref,
      amount,
      unit: 'kg'
    }))
  }) as unknown as Recipe

const dish = (id: string, extra: Partial<MenuDish>): MenuDish =>
  ({ _id: id, name: id, costSource: 'recipe', active: true, ...extra }) as MenuDish

const count = (day: number, amounts: Record<string, number>): VarianceCount => ({
  countedAt: at(day),
  lines: Object.entries(amounts).map(([productId, baseQuantity]) => ({
    productId,
    quantity: baseQuantity,
    unit: 'kg',
    baseQuantity
  }))
})

const day = (d: number, sold: Record<string, number>, netSales?: number) => ({
  date: iso(d),
  rows: Object.entries(sold).map(([menuDishId, n]) => ({
    menuDishId,
    nameSnapshot: menuDishId,
    sold: n,
    ...(netSales !== undefined && { netSales })
  }))
})

const input = (over: Partial<StockVarianceInput> = {}): StockVarianceInput => ({
  opening: count(1, { flour: 10, oil: 5 }),
  closing: count(4, { flour: 10, oil: 5 }),
  received: [],
  waste: [],
  sales: [],
  menuDishes: [dish('pizza', { recipeId: 'r-pizza' }), dish('bread', { recipeId: 'r-bread' })],
  recipes: [recipe('r-pizza', { flour: 0.2, oil: 0.05 }), recipe('r-bread', { flour: 0.5 })],
  products: [product('flour'), product('oil')],
  units: { getConversion: () => 1, has: () => true },
  unitPrice: () => 4,
  netPrice: () => null,
  sortBy: 'money',
  ...over
})

const REAL_UNITS: StockVarianceInput['units'] = {
  getConversion: (key) => ({ kg: 1000, gram: 1, portion: 1 })[key as 'kg'] ?? 1,
  has: () => true
}

const rowOf = (over: Partial<StockVarianceInput>, id: string) =>
  computeStockVariance(input(over)).rows.find((r) => r.productId === id)!

describe('computeStockVariance', () => {
  it('uses sold times the recipe product amounts', () => {
    const sales = [day(1, { pizza: 10 })]
    expect(rowOf({ sales }, 'flour').used).toBe(2)
    expect(rowOf({ sales }, 'oil').used).toBe(0.5)
  })

  it('does not round a half portion up', () => {
    expect(rowOf({ sales: [day(1, { pizza: 2.5 })] }, 'flour').used).toBe(0.5)
  })

  it('counts the trim of a product with a yield factor', () => {
    const products = [{ ...product('flour'), yieldFactor: 0.5 }, product('oil')]
    expect(rowOf({ products, sales: [day(1, { pizza: 10 })] }, 'flour').used).toBe(4)
  })

  it('counts the trim of a product sold as it is, like the cost of that dish does', () => {
    const products = [{ ...product('flour'), yieldFactor: 0.5 }, product('oil')]
    const menuDishes = [
      dish('steak', { costSource: 'product', productId: 'flour', productAmount: 0.25, productUnit: 'kg' })
    ]
    expect(rowOf({ products, menuDishes, sales: [day(2, { steak: 2 })] }, 'flour').used).toBe(1)
  })

  it('uses the product amount of a dish whose cost source is product', () => {
    const menuDishes = [
      dish('cola', { costSource: 'product', productId: 'oil', productAmount: 0.33, productUnit: 'kg' })
    ]
    expect(rowOf({ menuDishes, sales: [day(2, { cola: 3 })] }, 'oil').used).toBe(0.99)
  })

  it('lists a typed or units dish as not tracked and adds no usage', () => {
    const menuDishes = [dish('soup', { costSource: 'typed', typedCost: 3 }), dish('water', { costSource: 'units' })]
    const result = computeStockVariance(input({ menuDishes, sales: [day(1, { soup: 4, water: 2 })] }))
    expect(result.skippedDishes).toEqual([
      { name: 'soup', sold: 4 },
      { name: 'water', sold: 2 }
    ])
    expect(result.rows.every((r) => r.used === 0)).toBeTrue()
  })

  it('counts a dish built from components: a recipe in its yield unit, a product in grams', () => {
    const menuDishes = [
      dish('plate', {
        costSource: 'components',
        components: [
          { kind: 'recipe', id: 'r-pizza', amount: 1, unit: 'portion' },
          { kind: 'product', id: 'oil', amount: 20, unit: 'gram' }
        ]
      })
    ]
    const sales = [day(1, { plate: 10 })]
    expect(rowOf({ menuDishes, sales }, 'flour').used).toBe(2)
    expect(rowOf({ menuDishes, sales, units: REAL_UNITS }, 'oil').used).toBeCloseTo(0.7, 6)
  })

  it('reads a recipe component in another mass unit of the yield family', () => {
    const sauce = { ...recipe('r-sauce', { flour: 1 }), yieldUnit: 'kg' } as Recipe
    const menuDishes = [
      dish('pasta', {
        costSource: 'components',
        components: [{ kind: 'recipe', id: 'r-sauce', amount: 200, unit: 'gram' }]
      })
    ]
    const used = rowOf(
      { menuDishes, recipes: [sauce], units: REAL_UNITS, sales: [day(1, { pasta: 10 })] },
      'flour'
    ).used
    expect(used).toBeCloseTo(2, 6)
  })

  it('skips a components dish whole when one component is gone', () => {
    const menuDishes = [
      dish('half', {
        costSource: 'components',
        components: [
          { kind: 'product', id: 'oil', amount: 20, unit: 'gram' },
          { kind: 'recipe', id: 'gone', amount: 1, unit: 'portion' }
        ]
      })
    ]
    const result = computeStockVariance(input({ menuDishes, sales: [day(1, { half: 5 })] }))
    expect(result.skippedDishes).toEqual([{ name: 'half', sold: 5 }])
    expect(result.rows.every((r) => r.used === 0)).toBeTrue()
  })

  it('lists a dish whose recipe is missing', () => {
    const menuDishes = [dish('ghost', { recipeId: 'gone' })]
    const result = computeStockVariance(input({ menuDishes, sales: [day(1, { ghost: 2 })] }))
    expect(result.skippedDishes).toEqual([{ name: 'ghost', sold: 2 }])
  })

  it('adds up the same product from two dishes', () => {
    expect(rowOf({ sales: [day(1, { pizza: 10 }), day(2, { bread: 4 })] }, 'flour').used).toBe(4)
  })

  it('ignores sales outside the period days and excludes the closing day', () => {
    const sales = [day(1, { bread: 2 }), day(4, { bread: 100 }), day(9, { bread: 100 })]
    expect(rowOf({ sales }, 'flour').used).toBe(1)
  })

  it('sums received and waste of the period days only', () => {
    const row = rowOf(
      {
        received: [
          { productId: 'flour', quantity: 3, at: at(1, 6) },
          { productId: 'flour', quantity: 50, at: at(4, 8) }
        ],
        waste: [
          { productId: 'flour', quantity: 1, at: at(3, 23) },
          { productId: 'flour', quantity: 50, at: new Date(2026, 4, 31, 12).getTime() }
        ]
      },
      'flour'
    )
    expect([row.received, row.waste]).toEqual([3, 1])
  })

  it('computes expected and the difference, a negative one being a loss', () => {
    const row = rowOf(
      {
        closing: count(4, { flour: 8, oil: 5 }),
        received: [{ productId: 'flour', quantity: 3, at: at(2) }],
        waste: [{ productId: 'flour', quantity: 1, at: at(2) }],
        sales: [day(2, { bread: 4 })]
      },
      'flour'
    )
    expect(row.expected).toBe(10)
    expect(row.difference).toBe(-2)
    expect(row.tone).toBe('loss')
    expect(row.money).toBe(-8)
  })

  it('marks a surplus over the tolerance and no colour inside it', () => {
    const closing = count(4, { flour: 11, oil: 5.1 })
    expect(rowOf({ closing }, 'flour').tone).toBe('surplus')
    expect(rowOf({ closing }, 'oil').tone).toBe('none')
  })

  it('gives difference 0 and no flag when nothing was used and nothing changed', () => {
    const row = rowOf({}, 'flour')
    expect([row.used, row.difference, row.tone]).toEqual([0, 0, 'none'])
  })

  it('lists a product that is in only one of the two counts apart', () => {
    const result = computeStockVariance(
      input({ opening: count(1, { flour: 1 }), closing: count(4, { flour: 1, oil: 2 }) })
    )
    expect(result.rows.map((r) => r.productId)).toEqual(['flour'])
    expect(result.skippedProducts).toEqual(['oil'])
  })

  it('gives null money and a partial summary when a product has no price', () => {
    const result = computeStockVariance(
      input({ closing: count(4, { flour: 8, oil: 5 }), unitPrice: (p) => (p._id === 'flour' ? null : 4) })
    )
    expect(result.rows.find((r) => r.productId === 'flour')!.money).toBeNull()
    expect(result.summary.partial).toBeTrue()
  })

  it('sorts by the biggest money loss first', () => {
    const closing = count(4, { flour: 9, oil: 2 })
    expect(computeStockVariance(input({ closing })).rows.map((r) => r.productId)).toEqual(['oil', 'flour'])
  })

  it('sorts by quantity percent when money is null', () => {
    const closing = count(4, { flour: 8, oil: 2 })
    const result = computeStockVariance(input({ closing, unitPrice: () => null }))
    expect(result.rows.map((r) => r.productId)).toEqual(['oil', 'flour'])
  })

  it('counts the days of the period with no sales row', () => {
    const result = computeStockVariance(input({ sales: [day(2, { bread: 1 })] }))
    expect(result.days).toEqual([iso(1), iso(2), iso(3)])
    expect(result.noSalesDays).toEqual([iso(1), iso(3)])
  })

  it('values the actual and the theoretical food cost and their share of net sales', () => {
    const { summary } = computeStockVariance(
      input({
        closing: count(4, { flour: 7, oil: 5 }),
        received: [{ productId: 'flour', quantity: 1, at: at(2) }],
        sales: [day(2, { bread: 4 }, 200)]
      })
    )
    expect(summary.actualCost).toBe(16)
    expect(summary.theoryCost).toBe(8)
    expect(summary.difference).toBe(8)
    expect(summary.netSales).toBe(200)
    expect([summary.actualPct, summary.theoryPct]).toEqual([8, 4])
  })

  it('takes sold times the dish net price when a row has no net sales', () => {
    const { summary } = computeStockVariance(input({ sales: [day(2, { bread: 4 })], netPrice: () => 30 }))
    expect(summary.netSales).toBe(120)
  })

  it('has no percent when there are no net sales and no price', () => {
    const { summary } = computeStockVariance(input({ sales: [day(2, { bread: 4 })] }))
    expect(summary.netSales).toBeNull()
    expect(summary.actualPct).toBeNull()
  })

  it('leaves what a failed read feeds unknown, never zero', () => {
    const noSales = computeStockVariance(input({ sales: null }))
    expect(noSales.rows[0].used).toBeNull()
    expect(noSales.rows[0].expected).toBeNull()
    expect(noSales.rows[0].difference).toBeNull()
    expect(noSales.summary.theoryCost).toBeNull()
    expect(noSales.noSalesDays).toEqual([])
    const noReceived = computeStockVariance(input({ received: null }))
    expect(noReceived.rows[0].received).toBeNull()
    expect(noReceived.summary.actualCost).toBeNull()
  })

  it('has no loss or surplus count while a read is missing', () => {
    for (const missing of [{ received: null }, { waste: null }, { sales: null }]) {
      const { summary } = computeStockVariance(input(missing))
      expect(summary.losses).toBeNull()
      expect(summary.surpluses).toBeNull()
    }
  })

  it('has no period days for two counts of the same day', () => {
    expect(periodDays(at(1, 8), at(1, 20))).toEqual([])
  })
})
