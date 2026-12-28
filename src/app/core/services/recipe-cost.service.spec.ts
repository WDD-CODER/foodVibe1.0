import { TestBed } from '@angular/core/testing'
import { signal, computed } from '@angular/core'
import { RecipeCostService } from './recipe-cost.service'
import { KitchenStateService } from './kitchen-state.service'
import { UnitRegistryService } from './unit-registry.service'
import { Recipe } from '../models/recipe.model'
import { Product } from '../models/product.model'
import { Ingredient } from '../models/ingredient.model'
import { computeEventPlan } from '../engine/event-plan.engine'
import { makeEvent, makeInput } from '../engine/testing/event-plan.fixture'

describe('RecipeCostService', () => {
  let service: RecipeCostService
  const productsSignal = signal<Product[]>([])
  const recipesSignal = signal<Recipe[]>([])

  function createProduct(overrides: Partial<Product> & { _id: string }): Product {
    const price = overrides.buy_price_global_ ?? 0
    return {
      _id: overrides._id,
      nameHebrew: overrides.nameHebrew ?? 'Product',
      baseUnit: overrides.baseUnit ?? 'gram',
      sources: overrides.sources ?? (price > 0 ? [{ supplierId: '', price, addedAt: Date.now() }] : []),
      purchaseOptions: overrides.purchaseOptions ?? [],
      categories: overrides.categories ?? [],
      yieldFactor: overrides.yieldFactor ?? 1,
      allergens: overrides.allergens ?? [],
      minStockLevel: overrides.minStockLevel ?? 0,
      expiryDaysDefault: overrides.expiryDaysDefault ?? 0
    }
  }

  function createRecipe(overrides: Partial<Recipe> & { _id: string }): Recipe {
    return {
      _id: overrides._id,
      nameHebrew: overrides.nameHebrew ?? 'Recipe',
      ingredients: overrides.ingredients ?? [],
      steps: overrides.steps ?? [],
      yieldAmount: overrides.yieldAmount ?? 1,
      yieldUnit: overrides.yieldUnit ?? 'unit',
      ...(overrides.yieldConversions != null && { yieldConversions: overrides.yieldConversions }),
      defaultStation: overrides.defaultStation ?? '',
      isApproved: overrides.isApproved ?? false
    }
  }

  beforeEach(() => {
    productsSignal.set([])
    recipesSignal.set([])
    const kitchenSpy = jasmine.createSpyObj('KitchenStateService', [], {
      products_: productsSignal,
      recipes_: recipesSignal,
      productsById_: computed(() => new Map(productsSignal().map((p) => [p._id, p]))),
      recipesById_: computed(() => new Map(recipesSignal().map((r) => [r._id, r])))
    })
    const unitMap: Record<string, number> = {
      gram: 1,
      g: 1,
      kg: 1000,
      liter: 1000,
      l: 1000,
      ml: 1,
      unit: 1,
      tablespoon: 15,
      teaspoon: 5,
      cup: 240,
      pinch: 1,
      crate: 100
    }
    const unitRegistrySpy = jasmine.createSpyObj('UnitRegistryService', ['getConversion'], {
      allUnitKeys_: () => Object.keys(unitMap)
    })
    unitRegistrySpy.getConversion.and.callFake((key: string) => unitMap[key] ?? 1)
    TestBed.configureTestingModule({
      providers: [
        RecipeCostService,
        { provide: KitchenStateService, useValue: kitchenSpy },
        { provide: UnitRegistryService, useValue: unitRegistrySpy }
      ]
    })
    service = TestBed.inject(RecipeCostService)
  })

  describe('computeRecipeCost and getCostForIngredient', () => {
    it('costs each recipe line at its own supplier, the average when none (plan 536, 805)', () => {
      productsSignal.set([
        createProduct({
          _id: 'onion',
          baseUnit: 'gram',
          sources: [
            { supplierId: 'david', price: 4, addedAt: 0 },
            { supplierId: 'shuk', price: 6, addedAt: 0 }
          ]
        })
      ])
      const line = (supplierId?: string) => ({
        _id: 'i1',
        referenceId: 'onion',
        type: 'product' as const,
        amount: 2,
        unit: 'gram',
        ...(supplierId ? { supplierId } : {})
      })
      const auto = createRecipe({ _id: 'r1', ingredients: [line()] })
      const shuk = createRecipe({ _id: 'r2', ingredients: [line('shuk')] })
      const stale = createRecipe({ _id: 'r3', ingredients: [line('gone')] })
      expect(service.computeRecipeCost(auto)).toBe(10)
      expect(service.computeRecipeCost(shuk)).toBe(12)
      expect(service.computeRecipeCost(stale)).toBe(10)
    })

    it('should return 0 for recipe with no ingredients', () => {
      const recipe = createRecipe({ _id: 'r1', ingredients: [] })
      expect(service.computeRecipeCost(recipe)).toBe(0)
    })

    it('should return 0 when product is missing', () => {
      productsSignal.set([])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'missing', type: 'product', amount: 100, unit: 'gram' }]
      })
      expect(service.computeRecipeCost(recipe)).toBe(0)
    })

    it('should compute product cost: (amount / yieldFactor) * buy_price_global_ in base unit', () => {
      const product = createProduct({
        _id: 'p1',
        buy_price_global_: 10,
        baseUnit: 'gram',
        yieldFactor: 1,
        purchaseOptions: []
      })
      productsSignal.set([product])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 500, unit: 'gram' }]
      })
      expect(service.computeRecipeCost(recipe)).toBe(5000) // 500g * 10 per gram
    })

    it('should use yieldFactor for product cost', () => {
      const product = createProduct({
        _id: 'p1',
        buy_price_global_: 100,
        baseUnit: 'gram',
        yieldFactor: 0.8,
        purchaseOptions: []
      })
      productsSignal.set([product])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 100, unit: 'gram' }]
      })
      // (100 / 0.8) * (100/1000) if buy_price_global_ is per kg? Recipe cost service: normalizedAmount = ing.amount / (unitOption.conversionRate || 1) when unitOption exists; else normalizedAmount = ing.amount. Then return (normalizedAmount / yieldFactor) * price. So price is buy_price_global_ - need to see what that is per. In the code it's just price = product.buy_price_global_. So (100/0.8)*100 = 12500. That seems like price is per unit (gram). So 100g at 100 per gram with 0.8 yield = 100/0.8 * 100 = 12500. So buy_price_global_ might be per baseUnit (per gram). Let me use smaller numbers: buy_price_global_: 1 (per gram), 100g, yield 0.8 → (100/0.8)*1 = 125.
      product.sources = [{ supplierId: '', price: 1, addedAt: Date.now() }]
      expect(service.computeRecipeCost(recipe)).toBeCloseTo(125, 0)
    })
  })

  describe('getRecipeCostPerUnit', () => {
    it('should return totalCost / yieldAmount', () => {
      const product = createProduct({ _id: 'p1', buy_price_global_: 2, yieldFactor: 1, purchaseOptions: [] })
      productsSignal.set([product])
      const recipe = createRecipe({
        _id: 'r1',
        yieldAmount: 4,
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 400, unit: 'gram' }]
      })
      const total = service.computeRecipeCost(recipe) // 400*2 = 800
      expect(total).toBe(800)
      expect(service.getRecipeCostPerUnit(recipe)).toBe(200) // 800/4
    })
  })

  describe('computeTotalWeightG', () => {
    it('should sum weight in grams for rows with mass units', () => {
      const rows = [
        { amount_net: 100, unit: 'gram', referenceId: '', item_type: undefined as string | undefined },
        { amount_net: 1, unit: 'kg', referenceId: '', item_type: undefined as string | undefined }
      ]
      expect(service.computeTotalWeightG(rows)).toBe(1100) // 100 + 1000
    })

    it('should convert purchase unit to base (conversionRate = base per 1 purchase unit)', () => {
      const product = createProduct({
        _id: 'p1',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'unit', conversionRate: 0.3 }]
      })
      productsSignal.set([product])
      const rows = [{ amount_net: 1, unit: 'unit', referenceId: 'p1', item_type: 'product' }]
      // 1 unit * 0.3 kg/unit = 0.3 kg = 300 g
      expect(service.computeTotalWeightG(rows)).toBe(300)
    })

    it('plan 423: honors the unit after the colon (1 jar = 500 : gram on a kg product) -> 500 g', () => {
      productsSignal.set([
        createProduct({
          _id: 'p1',
          baseUnit: 'kg',
          purchaseOptions: [{ unitSymbol: 'jar', conversionRate: 500, uom: 'gram' }]
        })
      ])
      const rows = [{ amount_net: 1, unit: 'jar', referenceId: 'p1', item_type: 'product' }]
      expect(service.computeTotalWeightG(rows)).toBe(500)
    })

    it('should return 0 at max recursion depth', () => {
      const rows = [{ amount_net: 100, unit: 'gram' }]
      expect(service.computeTotalWeightG(rows, 5)).toBe(0)
    })
  })

  describe('computeTotalVolumeL and getUnconvertibleNamesForWeight', () => {
    it('should return totalL and unconvertibleNames', () => {
      const rows = [
        { amount_net: 500, unit: 'ml', nameHebrew: 'Milk' },
        { amount_net: 2, unit: 'liter', nameHebrew: 'Water' }
      ]
      const result = service.computeTotalVolumeL(rows)
      expect(result.totalL).toBeCloseTo(2.5, 4)
      expect(result.unconvertibleNames).toEqual([])
    })

    it('should list names that cannot be converted to volume', () => {
      const rows = [{ amount_net: 1, unit: 'portion', nameHebrew: 'Secret sauce' }]
      const result = service.computeTotalVolumeL(rows)
      expect(result.totalL).toBe(0)
      expect(result.unconvertibleNames).toContain('Secret sauce')
    })
  })

  describe('getCostForIngredient', () => {
    it('should return 0 for missing product', () => {
      productsSignal.set([])
      const ing: Ingredient = { _id: 'i1', referenceId: 'p1', type: 'product', amount: 100, unit: 'gram' }
      expect(service.getCostForIngredient(ing)).toBe(0)
    })

    /** r0 holds 1 of r1, r1 holds 1 of r2 and so on; the last one holds `last`. Each makes 1 unit. */
    function chain(count: number, last: Ingredient): Recipe[] {
      return Array.from({ length: count }, (_, i) => {
        const next: Ingredient = { _id: `i${i}`, referenceId: `r${i + 1}`, type: 'recipe', amount: 1, unit: 'unit' }
        return createRecipe({ _id: `r${i}`, ingredients: [i === count - 1 ? last : next] })
      })
    }

    it('counts a product 8 preps deep, and says when it has no price', () => {
      const line: Ingredient = { _id: 'i', referenceId: 'p1', type: 'product', amount: 2, unit: 'unit' }
      const recipes = chain(9, line)
      const product = { _id: 'p1', nameHebrew: 'ביצה', baseUnit: 'unit' }
      recipesSignal.set(recipes)
      productsSignal.set([createProduct({ ...product, buy_price_global_: 5 })])
      expect(service.computeRecipeCostStatus(recipes[0])).toEqual({ cost: 10, partial: false, missing: [] })
      productsSignal.set([createProduct(product)])
      expect(service.computeRecipeCostStatus(recipes[0]).missing.map((m) => m.name)).toEqual(['ביצה'])
    })

    it('a prep that uses itself ends, and costs 0 there', () => {
      const recipes = chain(3, { _id: 'i', referenceId: 'r0', type: 'recipe', amount: 1, unit: 'unit' })
      recipesSignal.set(recipes)
      expect(service.computeRecipeCost(recipes[0])).toBe(0)
    })

    it('should use purchase unit conversionRate as base per 1 unit (multiply)', () => {
      const product = createProduct({
        _id: 'p1',
        buy_price_global_: 10,
        baseUnit: 'kg',
        yieldFactor: 1,
        purchaseOptions: [{ unitSymbol: 'unit', conversionRate: 0.3 }]
      })
      productsSignal.set([product])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 1, unit: 'unit' }]
      })
      // 1 unit = 0.3 kg; cost = (0.3 / 1) * 10 = 3
      expect(service.computeRecipeCost(recipe)).toBe(3)
    })

    it('plan 423: 1 jar = 500 : gram on a kg-priced product costs half the kg price', () => {
      productsSignal.set([
        createProduct({
          _id: 'p1',
          buy_price_global_: 10,
          baseUnit: 'kg',
          purchaseOptions: [{ unitSymbol: 'jar', conversionRate: 500, uom: 'gram' }]
        })
      ])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 1, unit: 'jar' }]
      })
      expect(service.computeRecipeCost(recipe)).toBe(5)
    })

    it('should use priceOverride as price per 1 purchase unit', () => {
      const product = createProduct({
        _id: 'p1',
        buy_price_global_: 10,
        baseUnit: 'kg',
        yieldFactor: 1,
        purchaseOptions: [{ unitSymbol: 'unit', conversionRate: 0.3, priceOverride: 4.9 }]
      })
      productsSignal.set([product])
      const recipe = createRecipe({
        _id: 'r1',
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 1, unit: 'unit' }]
      })
      expect(service.computeRecipeCost(recipe)).toBe(4.9)
    })

    describe('plan 889: the supplier picked and its own unit', () => {
      const line = (unit: string, amount: number, supplierId?: string): Ingredient => ({
        _id: 'i1',
        referenceId: 'rice',
        type: 'product',
        amount,
        unit,
        ...(supplierId ? { supplierId } : {})
      })
      const rice = (purchaseOptions: Product['purchaseOptions']): Product =>
        createProduct({
          _id: 'rice',
          baseUnit: 'kg',
          sources: [
            { supplierId: 'a', price: 8 },
            { supplierId: 'b', price: 6 }
          ],
          purchaseOptions
        })
      const twoSacks = (): Product =>
        rice([
          { unitSymbol: 'שק', conversionRate: 10, uom: 'kg', supplierIds: ['a'] },
          { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['b'] }
        ])

      it("one supplier picked → that supplier's price through that supplier's unit", () => {
        productsSignal.set([twoSacks()])
        expect(service.getCostForIngredient(line('שק', 2, 'a'))).toBe(160) // 2 × 10 kg × 8
        expect(service.getCostForIngredient(line('שק', 2, 'b'))).toBe(300) // 2 × 25 kg × 6
        expect(service.getCostForIngredient(line('kg', 3, 'a'))).toBe(24)
      })

      it('no pick with two priced suppliers → the mean of each supplier’s cost for the same line', () => {
        productsSignal.set([twoSacks()])
        expect(service.getCostForIngredient(line('שק', 2))).toBe(230) // (160 + 300) / 2
        // A pick with no price is the same as no pick.
        expect(service.getCostForIngredient(line('שק', 2, 'gone'))).toBe(230)
        // Same unit for both: the old base-unit average (7 per kg).
        expect(service.getCostForIngredient(line('kg', 2))).toBe(14)
      })

      it('a unit with priceOverride and no suppliers costs amount × priceOverride for every choice', () => {
        productsSignal.set([rice([{ unitSymbol: 'unit', conversionRate: 0.3, priceOverride: 4.9 }])])
        expect(service.getCostForIngredient(line('unit', 2, 'a'))).toBeCloseTo(9.8, 10)
        expect(service.getCostForIngredient(line('unit', 2, 'b'))).toBeCloseTo(9.8, 10)
        expect(service.getCostForIngredient(line('unit', 2))).toBeCloseTo(9.8, 10)
      })

      it('a unit with priceOverride and a supplier list: the override for a listed supplier, the base unit for another', () => {
        productsSignal.set([
          rice([{ unitSymbol: 'box', conversionRate: 2, uom: 'kg', priceOverride: 15, supplierIds: ['a'] }])
        ])
        expect(service.getCostForIngredient(line('box', 1, 'a'))).toBe(15)
        expect(service.getCostForIngredient(line('box', 1, 'b'))).toBe(12) // 2 kg × 6
        expect(service.getCostForIngredient(line('box', 1))).toBe(13.5) // (15 + 12) / 2
      })

      it("a unit's own price still counts when the product has no priced supplier", () => {
        productsSignal.set([
          createProduct({
            _id: 'rice',
            baseUnit: 'kg',
            buy_price_global_: 10,
            purchaseOptions: [
              { unitSymbol: 'box', conversionRate: 2, uom: 'kg', priceOverride: 15, supplierIds: ['a'] }
            ]
          })
        ])
        expect(service.getCostForIngredient(line('box', 1))).toBe(15)
        expect(service.getCostForIngredient(line('kg', 1))).toBe(10)
      })

      it("the weight of a sack line follows the picked supplier's sack", () => {
        productsSignal.set([twoSacks()])
        expect(
          service.computeTotalWeightG([
            { amount_net: 1, unit: 'שק', referenceId: 'rice', item_type: 'product', supplierId: 'b' }
          ])
        ).toBe(25000)
        expect(
          service.computeTotalWeightG([
            { amount_net: 1, unit: 'שק', referenceId: 'rice', item_type: 'product', supplierId: 'a' }
          ])
        ).toBe(10000)
      })
    })
  })

  describe('amountInRecipeYieldUnit and yieldConversions', () => {
    it('should convert secondary units using yieldConversions (1 unit = 446g)', () => {
      const recipe = createRecipe({
        _id: 'r1',
        yieldAmount: 446,
        yieldUnit: 'gram',
        yieldConversions: [
          { amount: 446, unit: 'gram' },
          { amount: 1, unit: 'unit' },
          { amount: 1, unit: 'כפות' }
        ],
        ingredients: []
      })
      expect(service.amountInRecipeYieldUnit(1, 'unit', recipe)).toBe(446)
      expect(service.amountInRecipeYieldUnit(1, 'כפות', recipe)).toBe(446)
      expect(service.amountInRecipeYieldUnit(446, 'gram', recipe)).toBe(446)
      expect(service.amountInRecipeYieldUnit(2, 'unit', recipe)).toBe(892)
    })

    it('should fall back to registry when unit not in yieldConversions', () => {
      const recipe = createRecipe({
        _id: 'r1',
        yieldAmount: 446,
        yieldUnit: 'gram',
        yieldConversions: [
          { amount: 446, unit: 'gram' },
          { amount: 1, unit: 'unit' }
        ],
        ingredients: []
      })
      // kg not in conversions; registry has kg: 1000, gram: 1 → 1 kg = 1000 in gram terms
      expect(service.amountInRecipeYieldUnit(1, 'kg', recipe)).toBe(1000)
    })

    it('should give same cost for 1 unit as 446 gram when recipe has yieldConversions', () => {
      const product = createProduct({
        _id: 'p1',
        buy_price_global_: 0.01,
        baseUnit: 'gram',
        yieldFactor: 1,
        purchaseOptions: []
      })
      productsSignal.set([product])
      const subRecipe = createRecipe({
        _id: 'sub',
        yieldAmount: 446,
        yieldUnit: 'gram',
        yieldConversions: [
          { amount: 446, unit: 'gram' },
          { amount: 1, unit: 'unit' }
        ],
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 446, unit: 'gram' }]
      })
      recipesSignal.set([subRecipe])
      const costFor446Gram = service.getCostForIngredient({
        _id: 'i1',
        referenceId: 'sub',
        type: 'recipe',
        amount: 446,
        unit: 'gram'
      })
      const costFor1Unit = service.getCostForIngredient({
        _id: 'i2',
        referenceId: 'sub',
        type: 'recipe',
        amount: 1,
        unit: 'unit'
      })
      expect(costFor1Unit).toBe(costFor446Gram)
      expect(costFor446Gram).toBeCloseTo(4.46, 2) // 446 * 0.01
    })

    it('should give same row weight for 1 unit as 446 gram when recipe has yieldConversions', () => {
      const subRecipe = createRecipe({
        _id: 'sub',
        yieldAmount: 446,
        yieldUnit: 'gram',
        yieldConversions: [
          { amount: 446, unit: 'gram' },
          { amount: 1, unit: 'unit' }
        ],
        ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 446, unit: 'gram' }]
      })
      const product = createProduct({
        _id: 'p1',
        baseUnit: 'gram',
        purchaseOptions: []
      })
      productsSignal.set([product])
      recipesSignal.set([subRecipe])
      const rowGram = { amount_net: 446, unit: 'gram', referenceId: 'sub', item_type: 'recipe', nameHebrew: 'Sub' }
      const rowUnit = { amount_net: 1, unit: 'unit', referenceId: 'sub', item_type: 'recipe', nameHebrew: 'Sub' }
      const weightGram = service.computeTotalWeightG([rowGram])
      const weightUnit = service.computeTotalWeightG([rowUnit])
      expect(weightUnit).toBe(weightGram)
      expect(weightGram).toBe(446)
    })
  })
  describe('computeRecipeCostStatus (plan 444)', () => {
    const tomato = (): Product =>
      createProduct({ _id: 'tomato', nameHebrew: 'עגבנייה', baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5 }] })
    const oil = (): Product => createProduct({ _id: 'oil', nameHebrew: 'שמן', baseUnit: 'kg' })
    const ing = (
      referenceId: string,
      amount: number,
      unit: string,
      type: 'product' | 'recipe' = 'product'
    ): Ingredient => ({
      _id: `i-${referenceId}`,
      referenceId,
      type,
      amount,
      unit
    })
    const salad = (): Recipe =>
      createRecipe({
        _id: 'salad',
        nameHebrew: 'סלט',
        ingredients: [ing('tomato', 1, 'kg'), ing('oil', 100, 'gram')]
      })

    it('reports the unpriced oil of a recipe and still returns the known cost', () => {
      productsSignal.set([tomato(), oil()])
      const status = service.computeRecipeCostStatus(salad())
      expect(status.cost).toBe(5)
      expect(status.partial).toBe(true)
      expect(status.missing).toEqual([{ kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: ['salad'] }])
    })

    it('plan 917: a product whose sources come without a price (a staff read) costs 0 and marks the recipe partial', () => {
      const staffTomato = {
        ...tomato(),
        sources: [{ supplierId: 's1' }, { supplierId: 's2' }],
        purchaseOptions: [{ unitSymbol: 'box', conversionRate: 10 }]
      } as unknown as Product
      productsSignal.set([staffTomato])
      const recipe = createRecipe({ _id: 'r', ingredients: [ing('tomato', 1, 'kg'), ing('tomato', 2, 'box')] })
      const status = service.computeRecipeCostStatus(recipe)
      expect(status.cost).toBe(0)
      expect(Number.isNaN(status.cost)).toBeFalse()
      expect(status.partial).toBe(true)
      expect(status.missing).toEqual([{ kind: 'unpriced', productId: 'tomato', name: 'עגבנייה', recipeIds: ['r'] }])
      expect(service.getCostForIngredient(recipe.ingredients[0])).toBe(0)
    })

    it('is not partial when every product is priced', () => {
      productsSignal.set([tomato()])
      const status = service.computeRecipeCostStatus(createRecipe({ _id: 'r', ingredients: [ing('tomato', 1, 'kg')] }))
      expect(status).toEqual({ cost: 5, partial: false, missing: [] })
    })

    it('a dish using the salad as a prep carries the same oil entry with the prep id', () => {
      productsSignal.set([tomato(), oil()])
      const dish = createRecipe({ _id: 'dish', nameHebrew: 'מנה', ingredients: [ing('salad', 1, 'unit', 'recipe')] })
      recipesSignal.set([salad(), dish])
      const status = service.computeRecipeCostStatus(dish)
      expect(status.partial).toBe(true)
      expect(status.missing).toEqual([{ kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: ['salad'] }])
    })

    it('a free-text row is unlinked and a deleted product id is deleted', () => {
      productsSignal.set([])
      const recipe = createRecipe({
        _id: 'r',
        ingredients: [
          { _id: 'a', amount: 1, unit: 'unit', nameSnapshot: 'קצת פטרוזיליה' },
          { _id: 'b', referenceId: 'gone', type: 'product', amount: 1, unit: 'kg', nameSnapshot: 'נעלם' }
        ]
      })
      expect(service.computeRecipeCostStatus(recipe).missing).toEqual([
        { kind: 'unlinked', name: 'קצת פטרוזיליה', recipeIds: ['r'] },
        { kind: 'deleted', productId: 'gone', name: 'נעלם', recipeIds: ['r'] }
      ])
    })

    it('an unknown unit costs 0 and is listed as kind unit (plan 827)', () => {
      productsSignal.set([tomato()])
      const recipe = createRecipe({ _id: 'r', ingredients: [ing('tomato', 3, 'צרור'), ing('tomato', 1, 'kg')] })
      const status = service.computeRecipeCostStatus(recipe)
      expect(status.cost).toBe(5)
      expect(status.missing).toEqual([
        { kind: 'unit', productId: 'tomato', name: 'עגבנייה', unit: 'צרור', reason: 'unknown_unit', recipeIds: ['r'] }
      ])
    })

    it('an empty unit costs 0 and is listed as kind unit', () => {
      productsSignal.set([tomato()])
      const status = service.computeRecipeCostStatus(createRecipe({ _id: 'r', ingredients: [ing('tomato', 2, '')] }))
      expect(status.cost).toBe(0)
      expect(status.missing[0]).toEqual(jasmine.objectContaining({ kind: 'unit', unit: '' }))
    })

    it('a registry unit the product has no size for costs 0 and is listed as no_size (plan 928)', () => {
      productsSignal.set([createProduct({ _id: 'p', nameHebrew: 'קמח', baseUnit: 'gram', buy_price_global_: 0.01 })])
      const status = service.computeRecipeCostStatus(createRecipe({ _id: 'r', ingredients: [ing('p', 2, 'crate')] }))
      expect(status.cost).toBe(0)
      expect(status.missing).toEqual([
        { kind: 'unit', productId: 'p', name: 'קמח', unit: 'crate', reason: 'no_size', recipeIds: ['r'] }
      ])
    })

    describe('a unit with no size is never costed as grams (plan 928)', () => {
      const tahini = (extra: Partial<Product> = {}): Product =>
        createProduct({ _id: 'tahini', nameHebrew: 'טחינה', baseUnit: 'kg', buy_price_global_: 25, ...extra })

      it('PC-D03: a tablespoon and a pinch cost 0 and the recipe is partial', () => {
        const priced = createProduct({ _id: 'pr', nameHebrew: 'מחיר', baseUnit: 'kg', buy_price_global_: 1 })
        const salt = createProduct({ _id: 'salt', nameHebrew: 'מלח', baseUnit: 'kg', buy_price_global_: 10 })
        productsSignal.set([priced, tahini(), salt])
        const recipe = createRecipe({
          _id: 'r',
          ingredients: [
            ing('pr', 12.5, 'kg'),
            ing('pr', 0.9, 'kg'),
            ing('tahini', 3, 'tablespoon'),
            ing('salt', 1, 'pinch')
          ]
        })
        const status = service.computeRecipeCostStatus(recipe)
        expect(status.cost).toBeCloseTo(13.4, 5)
        expect(status.partial).toBe(true)
        expect(status.missing.map((m) => [m.kind, m.unit, m.reason])).toEqual([
          ['unit', 'tablespoon', 'no_size'],
          ['unit', 'pinch', 'no_size']
        ])
        expect(service.getCostForIngredient(recipe.ingredients[2])).toBe(0)
      })

      it('CT-D03: 3 tablespoons of oil on a liter product cost 1.26; 4 unit of tahini cost 0', () => {
        const oil = createProduct({ _id: 'oilL', nameHebrew: 'שמן', baseUnit: 'liter', buy_price_global_: 28 })
        const taj = tahini({ buy_price_global_: 22 })
        productsSignal.set([oil, taj])
        const oilStatus = service.computeRecipeCostStatus(
          createRecipe({ _id: 'a', ingredients: [ing('oilL', 3, 'tablespoon')] })
        )
        expect(oilStatus.cost).toBeCloseTo(1.26, 5)
        expect(oilStatus.partial).toBe(false)
        const tajStatus = service.computeRecipeCostStatus(
          createRecipe({ _id: 'b', ingredients: [ing('tahini', 4, 'unit')] })
        )
        expect(tajStatus.cost).toBe(0)
        expect(tajStatus.partial).toBe(true)
      })

      it("the product's own typed size costs: 3 tbsp with a purchase unit tbsp = 0.015 kg → 1.125", () => {
        productsSignal.set([
          tahini({ purchaseOptions: [{ unitSymbol: 'tbsp', conversionRate: 0.015, uom: 'kg' }] as never })
        ])
        const status = service.computeRecipeCostStatus(
          createRecipe({ _id: 'r', ingredients: [ing('tahini', 3, 'tbsp')] })
        )
        expect(status.cost).toBeCloseTo(1.125, 5)
        expect(status.partial).toBe(false)
      })

      it('RS-D03: 2 tablespoons of a prep with a kg yield cost 0 and are partial; a row with no unit is not checked', () => {
        productsSignal.set([tahini()])
        const pesto = createRecipe({
          _id: 'pesto',
          nameHebrew: 'פסטו',
          yieldAmount: 1,
          yieldUnit: 'kg',
          ingredients: [ing('tahini', 2.72, 'kg')]
        })
        recipesSignal.set([pesto])
        const dish = createRecipe({ _id: 'd', ingredients: [ing('pesto', 2, 'tablespoon', 'recipe')] })
        const status = service.computeRecipeCostStatus(dish)
        expect(status.cost).toBe(0)
        expect(status.partial).toBe(true)
        expect(status.missing[0]).toEqual(
          jasmine.objectContaining({ kind: 'unit', unit: 'tablespoon', reason: 'no_size' })
        )
        const noUnit = service.findMissing([{ referenceId: 'pesto', type: 'recipe' }], 'd')
        expect(noUnit).toEqual([])
      })
    })

    it('a sub-recipe row with an unknown unit costs 0 and is listed; its yield unit is fine', () => {
      productsSignal.set([tomato()])
      const prep = createRecipe({
        _id: 'prep',
        nameHebrew: 'רוטב',
        yieldUnit: 'portion',
        ingredients: [ing('tomato', 1, 'kg')]
      })
      recipesSignal.set([prep])
      const bad = createRecipe({ _id: 'd1', ingredients: [ing('prep', 1, 'זוג', 'recipe')] })
      const good = createRecipe({ _id: 'd2', ingredients: [ing('prep', 1, 'portion', 'recipe')] })
      expect(service.computeRecipeCostStatus(bad).cost).toBe(0)
      expect(service.computeRecipeCostStatus(bad).missing[0]).toEqual(
        jasmine.objectContaining({ kind: 'unit', unit: 'זוג', name: 'רוטב' })
      )
      expect(service.computeRecipeCostStatus(good)).toEqual({ cost: 5, partial: false, missing: [] })
    })

    it('the same unpriced product in two preps of one dish is one entry with both recipe ids', () => {
      productsSignal.set([oil()])
      const prepA = createRecipe({ _id: 'a', ingredients: [ing('oil', 10, 'gram')] })
      const prepB = createRecipe({ _id: 'b', ingredients: [ing('oil', 20, 'gram')] })
      const dish = createRecipe({
        _id: 'dish',
        ingredients: [ing('a', 1, 'unit', 'recipe'), ing('b', 1, 'unit', 'recipe')]
      })
      recipesSignal.set([prepA, prepB, dish])
      const missing = service.computeRecipeCostStatus(dish).missing
      expect(missing.length).toBe(1)
      expect(missing[0].recipeIds).toEqual(['a', 'b'])
    })

    it('does not loop on a recipe that contains itself', () => {
      productsSignal.set([oil()])
      const loop = createRecipe({ _id: 'loop', ingredients: [ing('loop', 1, 'unit', 'recipe'), ing('oil', 1, 'gram')] })
      recipesSignal.set([loop])
      expect(service.computeRecipeCostStatus(loop).missing.length).toBe(1)
    })

    it('reads blank builder form rows without a reference as nothing', () => {
      expect(service.findMissing([{ referenceId: '', item_type: '', nameHebrew: '' }], 'r')).toEqual([])
    })

    it('agrees with the event engine on which products are unpriced, including a purchase-option price', () => {
      const boxOnly = createProduct({
        _id: 'box',
        nameHebrew: 'שקית',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10, uom: 'kg', priceOverride: 12 }]
      })
      const products = [tomato(), oil(), boxOnly]
      const recipe = createRecipe({
        _id: 'dish',
        nameHebrew: 'מנה',
        recipeType: 'dish',
        yieldAmount: 10,
        yieldUnit: 'portion',
        ingredients: [ing('tomato', 1, 'kg'), ing('oil', 100, 'gram'), ing('box', 1, 'kg')]
      })
      productsSignal.set(products)
      recipesSignal.set([recipe])
      const event = makeEvent([{ recipeId: 'dish', derivedPortions: 10 }])
      const plan = computeEventPlan(makeInput(event, products, [recipe]))
      const engineIds = plan.missing.filter((m) => m.kind === 'unpriced').map((m) => m.productId)
      const costIds = service
        .computeRecipeCostStatus(recipe)
        .missing.filter((m) => m.kind === 'unpriced')
        .map((m) => m.productId)
      expect(engineIds).toEqual(['oil'])
      expect(costIds).toEqual(engineIds)
    })
  })
})
