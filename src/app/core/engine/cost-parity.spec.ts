import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import type { Ingredient } from '@models/ingredient.model'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { KitchenStateService } from '@services/kitchen-state.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { SYSTEM_UNITS } from '@schemas/units/to-base'
import { boughtCost } from '../utils/product-line-cost.util'
import { computeEventPlan } from './event-plan.engine'
import type { EventPlan } from './event-plan.types'
import {
  FIXTURE_UNITS,
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng,
  recipeIng
} from './testing/event-plan.fixture'

const at = (ing: Ingredient, supplierId: string): Ingredient => ({ ...ing, supplierId })
const from = (supplierId: string, price: number): Product['sources'][number] => ({ supplierId, price, addedAt: 0 })

/** Tomatoes: supplier A's box is 5 kg, supplier B's box is 10 kg, both 5 per kg. */
const tomato = makeProduct({
  _id: 'tomato',
  nameHebrew: 'עגבנייה',
  sources: [from('A', 5), from('B', 5)],
  purchaseOptions: [
    { unitSymbol: 'box', conversionRate: 5, uom: 'kg', supplierIds: ['A'] },
    { unitSymbol: 'box', conversionRate: 10, uom: 'kg', supplierIds: ['B'] }
  ]
})
/** Salmon: 60% is left after trimming; 80 per kg, a whole 5 kg fish has its own price, 350. */
const salmon = makeProduct({
  _id: 'salmon',
  nameHebrew: 'סלמון',
  yieldFactor: 0.6,
  sources: [from('A', 80)],
  purchaseOptions: [{ unitSymbol: 'fish', conversionRate: 5, uom: 'kg', supplierIds: ['A'], priceOverride: 350 }]
})
/** Rice: the sack's own price is supplier A's only; B sells by the kg. */
const rice = makeProduct({
  _id: 'rice',
  nameHebrew: 'אורז',
  sources: [from('A', 8), from('B', 6)],
  purchaseOptions: [{ unitSymbol: 'sack', conversionRate: 2, uom: 'kg', supplierIds: ['A'], priceOverride: 15 }]
})
/** Eggs: counted in pieces; a tray of 30 has its own price. */
const egg = makeProduct({
  _id: 'egg',
  nameHebrew: 'ביצה',
  baseUnit: 'unit',
  yieldFactor: 0.9,
  sources: [from('A', 1), from('B', 2)],
  purchaseOptions: [{ unitSymbol: 'tray', conversionRate: 30, uom: 'unit', priceOverride: 27 }]
})
/** Tahini: a jar written in grams on a product priced per kg. */
const tahini = makeProduct({
  _id: 'tahini',
  nameHebrew: 'טחינה',
  sources: [from('A', 30)],
  purchaseOptions: [{ unitSymbol: 'jar', conversionRate: 500, uom: 'gram' }]
})
/** Lemons: no supplier has a price; the crate's own price is the only one. */
const lemon = makeProduct({
  _id: 'lemon',
  nameHebrew: 'לימון',
  yieldFactor: 0.5,
  purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg', priceOverride: 50 }]
})
const salt = makeProduct({ _id: 'salt', nameHebrew: 'מלח', sources: [from('', 2)] })
const oil = makeProduct({ _id: 'oil', nameHebrew: 'שמן', baseUnit: 'liter', sources: [from('A', 40)] })
/** A price typed on the base unit itself. */
const cheese = makeProduct({
  _id: 'cheese',
  nameHebrew: 'גבינה',
  yieldFactor: 0.8,
  sources: [from('A', 50)],
  purchaseOptions: [{ unitSymbol: 'kg', conversionRate: 1, uom: 'kg', priceOverride: 40 }]
})
/** A product saved before suppliers had prices. */
const oldFlour = makeProduct({ _id: 'old', nameHebrew: 'קמח ישן', buy_price_global_: 3 })
const unpriced = makeProduct({ _id: 'unpriced', nameHebrew: 'בלי מחיר' })

/** The tomato boxes again (A 5 kg, B 10 kg) at 5 per kg, but B is listed with no price. */
const pepper = makeProduct({ ...tomato, _id: 'pepper', nameHebrew: 'פלפל', sources: [from('A', 5), from('B', 0)] })
/** The same, after B was deleted: its name stays on its box. */
const carrot = makeProduct({ ...tomato, _id: 'carrot', nameHebrew: 'גזר', sources: [from('A', 5)] })
/** B has no price per kg, but its 10 kg box has its own price. */
const onion = makeProduct({
  ...tomato,
  _id: 'onion',
  nameHebrew: 'בצל',
  sources: [from('A', 5), from('B', 0)],
  purchaseOptions: [
    { unitSymbol: 'box', conversionRate: 5, uom: 'kg', supplierIds: ['A'] },
    { unitSymbol: 'box', conversionRate: 10, uom: 'kg', supplierIds: ['B'], priceOverride: 42 }
  ]
})

const products = [
  pepper,
  carrot,
  onion,
  tomato,
  salmon,
  rice,
  egg,
  tahini,
  lemon,
  salt,
  oil,
  cheese,
  oldFlour,
  unpriced
]

/** Sauce, 2 kg: one box of tomatoes from B and a 0.5 kg jar of tahini = 50 + 15 = 65. */
const sauce = makeRecipe({
  _id: 'sauce',
  nameHebrew: 'רוטב',
  yieldAmount: 2,
  yieldUnit: 'kg',
  yieldConversions: [
    { amount: 2, unit: 'kg' },
    { amount: 8, unit: 'ladle' }
  ],
  ingredients: [at(productIng('tomato', 1, 'box'), 'B'), productIng('tahini', 1, 'jar')]
})
/** Marinade, 1000 g: 500 g of sauce (16.25) and one whole fish as bought (350). */
const marinade = makeRecipe({
  _id: 'marinade',
  nameHebrew: 'מרינדה',
  yieldAmount: 1000,
  yieldUnit: 'gram',
  ingredients: [recipeIng('sauce', 500, 'gram'), productIng('salmon', 1, 'fish')]
})
const preps = [sauce, marinade]

interface Case {
  name: string
  ingredients: Ingredient[]
  /** The cost of one dish, worked out by hand. */
  cost: number
  /** Kilos (or the base unit) to buy of the first product, with the trim of a weighed amount. */
  buy?: number
  partial?: boolean
}

/** A counted amount is as bought: 1 fish is one fish, whatever is left of it after trimming. */
const FISH = 350
const CASES: Case[] = [
  { name: 'a box of 10 kg from supplier B', ingredients: [at(productIng('tomato', 1, 'box'), 'B')], cost: 50, buy: 10 },
  { name: 'a box of 5 kg from supplier A', ingredients: [at(productIng('tomato', 1, 'box'), 'A')], cost: 25, buy: 5 },
  { name: 'a box with no supplier picked', ingredients: [productIng('tomato', 1, 'box')], cost: 37.5, buy: 7.5 },
  {
    name: 'the same product by box and by gram, from two suppliers',
    ingredients: [at(productIng('tomato', 1, 'box'), 'B'), at(productIng('tomato', 500, 'gram'), 'A')],
    cost: 52.5,
    buy: 10.5
  },
  {
    name: 'a whole fish with its own price, 60% yield',
    ingredients: [productIng('salmon', 1, 'fish')],
    cost: FISH,
    buy: 5
  },
  { name: 'the same fish by kg', ingredients: [productIng('salmon', 5, 'kg')], cost: 400 / 0.6, buy: 5 / 0.6 },
  { name: 'the same fish by gram', ingredients: [productIng('salmon', 600, 'gram')], cost: 80, buy: 1 },
  {
    name: 'one fish and one kg of it in the same dish',
    ingredients: [productIng('salmon', 1, 'fish'), productIng('salmon', 1, 'kg')],
    cost: FISH + 80 / 0.6,
    buy: 5 + 1 / 0.6
  },
  {
    name: "a sack at the listed supplier's own price",
    ingredients: [at(productIng('rice', 1, 'sack'), 'A')],
    cost: 15,
    buy: 2
  },
  {
    name: 'the same sack at a supplier it does not list',
    ingredients: [at(productIng('rice', 1, 'sack'), 'B')],
    cost: 12,
    buy: 2
  },
  { name: 'the same sack with no supplier picked', ingredients: [productIng('rice', 1, 'sack')], cost: 13.5, buy: 2 },
  {
    name: 'a pick of a supplier the product no longer has',
    ingredients: [at(productIng('rice', 1, 'kg'), 'gone')],
    cost: 7,
    buy: 1
  },
  { name: 'eggs by the piece', ingredients: [productIng('egg', 9, 'unit')], cost: 13.5, buy: 9 },
  {
    name: 'eggs by the tray, with its own price',
    ingredients: [productIng('egg', 1, 'tray')],
    cost: 27,
    buy: 30
  },
  { name: 'a jar written in grams', ingredients: [productIng('tahini', 2, 'jar')], cost: 30, buy: 1 },
  { name: 'a crate price is the only price: by kg', ingredients: [productIng('lemon', 0.4, 'kg')], cost: 4, buy: 0.8 },
  {
    name: 'a crate price is the only price: by crate',
    ingredients: [productIng('lemon', 1, 'crate')],
    cost: 50,
    buy: 10
  },
  { name: 'a price with no supplier, in gr', ingredients: [productIng('salt', 250, 'gr')], cost: 0.5, buy: 0.25 },
  {
    name: 'oil by ml and by spoon',
    ingredients: [productIng('oil', 85, 'ml'), productIng('oil', 1, 'tablespoon')],
    cost: 4,
    buy: 0.1
  },
  { name: 'a price typed on the kg itself', ingredients: [productIng('cheese', 1, 'kg')], cost: 50, buy: 1.25 },
  { name: 'a product saved before suppliers had prices', ingredients: [productIng('old', 2, 'kg')], cost: 6, buy: 2 },
  {
    name: 'a product with no price',
    ingredients: [productIng('unpriced', 1, 'kg'), productIng('salt', 1, 'kg')],
    cost: 2,
    partial: true
  },
  {
    name: 'a spoon of a product sold by weight',
    ingredients: [productIng('salt', 1, 'tablespoon'), productIng('salt', 1, 'kg')],
    cost: 2,
    partial: true
  },
  {
    name: "a box from a supplier with no price: its own size, the others' price per kg, not closed",
    ingredients: [at(productIng('pepper', 1, 'box'), 'B')],
    cost: 50,
    buy: 10,
    partial: true
  },
  {
    name: 'a kg from a supplier with no price',
    ingredients: [at(productIng('pepper', 2, 'kg'), 'B')],
    cost: 10,
    buy: 2,
    partial: true
  },
  {
    name: 'a box with no pick, one supplier has no price',
    ingredients: [productIng('pepper', 1, 'box')],
    cost: 37.5,
    buy: 7.5
  },
  { name: 'a box from a deleted supplier', ingredients: [at(productIng('carrot', 1, 'box'), 'B')], cost: 25, buy: 5 },
  {
    name: 'a box with no pick, one supplier was deleted',
    ingredients: [productIng('carrot', 1, 'box')],
    cost: 25,
    buy: 5
  },
  {
    name: 'a box with its own price from a supplier with no kg price',
    ingredients: [at(productIng('onion', 1, 'box'), 'B')],
    cost: 42,
    buy: 10
  },
  { name: 'a preparation by gram', ingredients: [recipeIng('sauce', 500, 'gram')], cost: 16.25, buy: 2.5 },
  { name: 'a preparation by its own unit', ingredients: [recipeIng('sauce', 2, 'ladle')], cost: 16.25, buy: 2.5 },
  {
    name: 'a preparation inside a preparation',
    ingredients: [recipeIng('marinade', 0.1, 'kg')],
    cost: (16.25 + FISH) / 10,
    buy: 0.25
  }
]

/** The recipe page and the event must show the same cost for the same dish. */
describe('cost parity: recipe page and event', () => {
  let recipeCost: RecipeCostService
  const dishOf = (c: Case): Recipe =>
    makeRecipe({ _id: 'dish', nameHebrew: c.name, recipeType: 'dish', yieldUnit: 'dish', ingredients: c.ingredients })
  const planOf = (dish: Recipe, portions: number): EventPlan =>
    computeEventPlan(
      makeInput(makeEvent([{ recipeId: 'dish', derivedPortions: portions }]), products, [dish, ...preps])
    )

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RecipeCostService,
        {
          provide: KitchenStateService,
          useValue: {
            productsById_: signal(new Map(products.map((p) => [p._id, p]))),
            recipesById_: signal(new Map(preps.map((r) => [r._id, r])))
          }
        },
        {
          provide: UnitRegistryService,
          useValue: { getConversion: FIXTURE_UNITS.getConversion, allUnitKeys_: () => Object.keys(SYSTEM_UNITS) }
        }
      ]
    })
    recipeCost = TestBed.inject(RecipeCostService)
  })

  for (const c of CASES) {
    it(c.name, () => {
      const dish = dishOf(c)
      const onRecipePage = recipeCost.computeRecipeCostStatus(dish)
      const plan = planOf(dish, 1)
      expect(onRecipePage.cost).withContext('recipe page').toBeCloseTo(c.cost, 8)
      expect(plan.eventFoodCost).withContext('event').toBeCloseTo(c.cost, 8)
      expect(planOf(dish, 40).eventFoodCost)
        .withContext('event, 40 portions')
        .toBeCloseTo(c.cost * 40, 6)
      expect(onRecipePage.partial).withContext('recipe page partial').toBe(!!c.partial)
      expect(plan.partial).withContext('event partial').toBe(!!c.partial)
      const lines = plan.rawLines.filter((l) => l.productId === plan.rawLines[0].productId)
      if (c.buy !== undefined) {
        expect(lines.reduce((sum, l) => sum + l.buyQty, 0))
          .withContext('to buy')
          .toBeCloseTo(c.buy, 8)
      }
      const lineSum = plan.rawLines.reduce((sum, l) => sum + (l.lineCost ?? 0), 0)
      expect(lineSum).withContext('sum of the lines').toBeCloseTo(plan.eventFoodCost, 8)
    })
  }

  it('the kitchen reads the same amount of food with and without prices', () => {
    const line = productIng('pepper', 2, 'box')
    const noPrices = { ...pepper, sources: pepper.sources.map(({ supplierId, addedAt }) => ({ supplierId, addedAt })) }
    const kg = [pepper, noPrices as Product].map((product) => {
      const dish = dishOf({ name: 'staff', ingredients: [line], cost: 0 })
      const event = makeEvent([{ recipeId: 'dish', derivedPortions: 1 }])
      return computeEventPlan(makeInput(event, [product], [dish])).ingredientLines?.[0].qty
    })
    expect(kg).toEqual([15, 15])
  })

  it('the order counts the boxes of the supplier it goes to', () => {
    const dish = dishOf({ name: 'order', ingredients: [at(productIng('tomato', 10, 'kg'), 'B')], cost: 50 })
    expect(planOf(dish, 1).rawLines[0].purchase).toEqual({ unit: 'box', count: 1 })
  })

  it('one whole fish orders one fish, and 40 dishes order 40', () => {
    const dish = dishOf({ name: 'fish', ingredients: [productIng('salmon', 1, 'fish')], cost: FISH })
    expect(planOf(dish, 1).rawLines[0].purchase).toEqual({ unit: 'fish', count: 1 })
    expect(planOf(dish, 40).rawLines[0].purchase).toEqual({ unit: 'fish', count: 40 })
  })

  it('a spoon of a trimmed product is a measure, not a whole piece, also when the product says how much it weighs', () => {
    const garlic = makeProduct({
      ...lemon,
      _id: 'garlic',
      purchaseOptions: [{ unitSymbol: 'כף', conversionRate: 10, uom: 'gram' }],
      sources: [from('A', 20)]
    })
    const dish = dishOf({ name: 'garlic', ingredients: [productIng('garlic', 5, 'כף')], cost: 2 })
    const plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'dish', derivedPortions: 1 }]), [garlic], [dish]))
    expect(plan.rawLines[0].buyQty).toBeCloseTo(0.1, 8)
    expect(plan.eventFoodCost).toBeCloseTo(2, 8)
  })

  it('the order names no pack that its supplier does not sell', () => {
    const dish = dishOf({ name: 'order', ingredients: [productIng('rice', 4, 'kg')], cost: 28 })
    const [line] = planOf(dish, 1).rawLines
    expect(line.supplierId).toBe('B')
    expect(line.purchase).toBeUndefined()
  })

  it('goods on a shelf are read like the server reads them: by the supplier named, else the box anyone sells', () => {
    const boughtOf = (product: Product, amount: number, unit: string, supplierId?: string): number | null =>
      boughtCost(product, { amount, unit, supplierId }, FIXTURE_UNITS)
    const open = { ...tomato, purchaseOptions: [tomato.purchaseOptions![0], { unitSymbol: 'box', conversionRate: 10 }] }
    expect(boughtOf(open, 1, 'box')).toBe(50)
    expect(boughtOf(pepper, 1, 'box', 'B')).toBe(50)
    expect(boughtOf(carrot, 1, 'box', 'B')).toBe(50)
    expect(boughtOf(salmon, 1, 'fish')).toBe(350)
    expect(boughtOf(salmon, 1, 'kg')).toBe(80)
  })

  it('moving a line to another supplier changes its price and never the amount of food', () => {
    const dish = dishOf({ name: 'move', ingredients: [at(productIng('rice', 1, 'sack'), 'A')], cost: 15 })
    const event = makeEvent([{ recipeId: 'dish', derivedPortions: 1 }])
    event.supplierMoves = [{ productId: 'rice', fromSupplierId: 'A', toSupplierId: 'B' }]
    const plan = computeEventPlan(makeInput(event, products, [dish]))
    expect(plan.rawLines[0].buyQty).toBeCloseTo(2, 8)
    expect(plan.eventFoodCost).toBeCloseTo(12, 8)
  })

  it('the weight on the recipe page is the food the event counts', () => {
    const row = { amount_net: 1, unit: 'box', referenceId: 'tomato', item_type: 'product' }
    expect(recipeCost.computeTotalWeightG([{ ...row, supplierId: 'B' }])).toBe(10000)
    expect(recipeCost.computeTotalWeightG([row])).toBe(7500)
    expect(
      recipeCost.computeTotalBrutoWeightG([{ amount_net: 3, unit: 'kg', referenceId: 'salmon', item_type: 'product' }])
    ).toBeCloseTo(5000, 8)
    const fish = { amount_net: 1, unit: 'fish', referenceId: 'salmon', item_type: 'product' }
    expect(recipeCost.computeTotalBrutoWeightG([fish])).toBeCloseTo(5000, 8)
    expect(recipeCost.computeTotalWeightG([fish])).toBeCloseTo(3000, 8)
  })

  /** Random products with unpriced and deleted suppliers: the food that is ordered × its price is the cost shown. */
  it('fuzz: food × price = cost, on both screens', () => {
    let seed = 11
    const rnd = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]
    const num = (min: number, max: number): number => Math.round((min + rnd() * (max - min)) * 1000) / 1000
    let ambiguous = 0
    let estimated = 0
    for (let n = 0; n < 4000; n++) {
      const sellers = ['A', 'B', 'C'].filter(() => rnd() < 0.7)
      const product = makeProduct({
        _id: 'x',
        nameHebrew: 'x',
        yieldFactor: pick([1, num(0.3, 1)]),
        sources: sellers.map((id) => from(id, rnd() < 0.3 ? 0 : num(1, 50))),
        purchaseOptions: ['A', 'B', 'C', '']
          .filter(() => rnd() < 0.6)
          .map((id) => ({
            unitSymbol: 'box',
            conversionRate: num(1, 20),
            uom: 'kg',
            ...(id && { supplierIds: [id] })
          }))
      })
      const options = product.purchaseOptions ?? []
      const unit = options.length ? pick(['box', 'box', 'kg', 'gram']) : pick(['kg', 'gram'])
      const picked = pick([undefined, 'A', 'B', 'C', 'gone'])
      const amount = num(0.1, 9)

      // The rule, written again without the app's code: one list of suppliers for the food and for the money, the same
      // whether prices are known or not (staff get none).
      const priced = product.sources.filter((s) => s.price > 0)
      const average = priced.reduce((sum, s) => sum + s.price, 0) / priced.length
      const chosen = product.sources.filter((s) => s.supplierId === picked)
      const list = chosen.length ? chosen : product.sources
      const kgAt = (id?: string): number => {
        if (unit !== 'box') return unit === 'kg' ? amount : amount / 1000
        const box =
          options.find((o) => id && o.supplierIds?.includes(id)) ?? options.find((o) => !o.supplierIds) ?? options[0]
        return amount * box.conversionRate
      }
      const shares = list.length
        ? list.map((s) => ({ kg: kgAt(s.supplierId), price: s.price || average }))
        : [{ kg: kgAt(picked), price: 0 }]
      // A box is as bought; a weight is what is left after trimming.
      const left = unit === 'box' ? 1 : product.yieldFactor
      const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length / left
      const food = mean(shares.map((s) => s.kg))
      const cost = priced.length ? mean(shares.map((s) => s.kg * s.price)) : 0
      const partial = !priced.length || (chosen.length > 0 && !(chosen[0].price > 0))
      if (new Set(shares.map((s) => s.kg)).size > 1) ambiguous++
      if (partial && priced.length) estimated++

      const line: Ingredient = { ...productIng('x', amount, unit), ...(picked && { supplierId: picked }) }
      const dish = dishOf({ name: 'fuzz', ingredients: [line], cost })
      ;(TestBed.inject(KitchenStateService).productsById_ as unknown as { set(v: Map<string, Product>): void }).set(
        new Map([['x', product]])
      )
      const page = recipeCost.computeRecipeCostStatus(dish)
      const plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'dish', derivedPortions: 1 }]), [product], [dish]))
      const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b))
      const asStaff = { ...product, sources: product.sources.map((s) => ({ ...s, price: 0 })) }
      const staffPlan = computeEventPlan(
        makeInput(makeEvent([{ recipeId: 'dish', derivedPortions: 1 }]), [asStaff], [dish])
      )
      const ok =
        near(page.cost, cost) &&
        near(plan.eventFoodCost, cost) &&
        near(plan.rawLines[0].buyQty, food) &&
        near(staffPlan.rawLines[0].buyQty, food) &&
        page.partial === partial &&
        plan.partial === partial
      if (!ok) {
        fail(
          JSON.stringify({ product, line, food, cost, partial, page, event: plan.eventFoodCost, buy: plan.rawLines[0] })
        )
        return
      }
    }
    expect(ambiguous).toBeGreaterThan(100)
    expect(estimated).toBeGreaterThan(100)
  })
})
