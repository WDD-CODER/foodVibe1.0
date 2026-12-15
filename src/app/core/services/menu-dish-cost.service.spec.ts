import { TestBed } from '@angular/core/testing'
import { signal, computed } from '@angular/core'
import { MenuDishCostService } from './menu-dish-cost.service'
import { RecipeCostService } from './recipe-cost.service'
import { KitchenStateService } from './kitchen-state.service'
import { UnitRegistryService } from './unit-registry.service'
import { BusinessService } from './business.service'
import type { Recipe } from '../models/recipe.model'
import type { Product } from '../models/product.model'
import type { MenuDish } from '../models/menu-dish.model'

describe('MenuDishCostService', () => {
  const productsSignal = signal<Product[]>([])
  const recipesSignal = signal<Recipe[]>([])
  const businessSignal = signal<{
    settings?: {
      vatRatePct?: number
      dealerType?: 'murshe' | 'patur'
      monthTargets?: { foodPct: number }
      deliveryCommission?: { woltPct: number; tenBisPct: number }
    }
  } | null>(null)
  let service: MenuDishCostService

  const product = (_id: string, price: number, baseUnit = 'liter'): Product =>
    ({
      _id,
      nameHebrew: 'p' + _id,
      baseUnit,
      sources: price > 0 ? [{ supplierId: '', price, addedAt: 0 }] : [],
      purchaseOptions: [],
      categories: [],
      yieldFactor: 1,
      allergens: [],
      minStockLevel: 0,
      expiryDaysDefault: 0
    }) as Product

  const recipe = (_id: string, productId: string, yieldAmount = 2): Recipe =>
    ({
      _id,
      nameHebrew: 'r' + _id,
      ingredients: [{ _id: 'i', referenceId: productId, type: 'product', amount: 1000, unit: 'gram' }],
      steps: [],
      yieldAmount,
      yieldUnit: 'unit',
      defaultStation: '',
      isApproved: true
    }) as Recipe

  const dish = (overrides: Partial<MenuDish>): MenuDish =>
    ({ _id: 'd1', name: 'dish', costSource: 'units', active: true, ...overrides }) as MenuDish

  beforeEach(() => {
    productsSignal.set([])
    recipesSignal.set([])
    businessSignal.set(null)
    const kitchenSpy = jasmine.createSpyObj('KitchenStateService', [], {
      products_: productsSignal,
      recipes_: recipesSignal,
      productsById_: computed(() => new Map(productsSignal().map((p) => [p._id, p]))),
      recipesById_: computed(() => new Map(recipesSignal().map((r) => [r._id, r])))
    })
    const unitRegistrySpy = jasmine.createSpyObj('UnitRegistryService', ['getConversion'], {
      allUnitKeys_: () => ['gram', 'g', 'kg', 'liter', 'l', 'ml', 'unit']
    })
    unitRegistrySpy.getConversion.and.callFake((key: string) => {
      const map: Record<string, number> = { gram: 1, g: 1, kg: 1000, liter: 1000, l: 1000, ml: 1, unit: 1 }
      return map[key] ?? 1
    })
    TestBed.configureTestingModule({
      providers: [
        MenuDishCostService,
        RecipeCostService,
        { provide: KitchenStateService, useValue: kitchenSpy },
        { provide: UnitRegistryService, useValue: unitRegistrySpy },
        { provide: BusinessService, useValue: { business_: businessSignal.asReadonly() } }
      ]
    })
    service = TestBed.inject(MenuDishCostService)
  })

  it('a recipe dish with every product priced is costed with the recipe cost per unit', () => {
    productsSignal.set([product('p1', 0.01, 'gram')])
    recipesSignal.set([recipe('r1', 'p1', 2)])
    const cost = service.costOf(dish({ costSource: 'recipe', recipeId: 'r1' }))
    const recipeCost = TestBed.inject(RecipeCostService).getRecipeCostPerUnit(recipesSignal()[0])
    expect(cost.state).toBe('costed')
    expect(cost.costPerPortion).toBe(recipeCost)
    expect(cost.costPerPortion).toBe(5)
    expect(cost.missing).toEqual([])
  })

  it('one unpriced ingredient makes the dish partial with the missing list', () => {
    productsSignal.set([product('p1', 0, 'gram')])
    recipesSignal.set([recipe('r1', 'p1')])
    const cost = service.costOf(dish({ costSource: 'recipe', recipeId: 'r1' }))
    expect(cost.state).toBe('partial')
    expect(cost.missing.length).toBe(1)
    expect(cost.missing[0].kind).toBe('unpriced')
  })

  it('a deleted recipe or product is missing with no number', () => {
    expect(service.costOf(dish({ costSource: 'recipe', recipeId: 'gone' }))).toEqual({
      state: 'missing',
      costPerPortion: null,
      missing: []
    })
    const gone = service.costOf(
      dish({ costSource: 'product', productId: 'gone', productAmount: 1, productUnit: 'liter' })
    )
    expect(gone.state).toBe('missing')
    expect(gone.costPerPortion).toBeNull()
  })

  it('0.33 of a 1-litre bottle at 12 costs 3.96', () => {
    productsSignal.set([product('juice', 12)])
    const cost = service.costOf(
      dish({ costSource: 'product', productId: 'juice', productAmount: 0.33, productUnit: 'liter' })
    )
    expect(cost.state).toBe('costed')
    expect(cost.costPerPortion).toBeCloseTo(3.96, 6)
  })

  it('an unpriced bought product is partial', () => {
    productsSignal.set([product('juice', 0)])
    const cost = service.costOf(
      dish({ costSource: 'product', productId: 'juice', productAmount: 1, productUnit: 'liter' })
    )
    expect(cost.state).toBe('partial')
    expect(cost.missing[0].productId).toBe('juice')
  })

  it('a typed dish costs its typed number; a units-only dish has no cost', () => {
    expect(service.costOf(dish({ costSource: 'typed', typedCost: 7.5 }))).toEqual({
      state: 'costed',
      costPerPortion: 7.5,
      missing: []
    })
    expect(service.costOf(dish({ costSource: 'units' }))).toEqual({ state: 'units', costPerPortion: null, missing: [] })
  })

  it('netPrice uses 18% murshe by default, the stored rate, and the price itself for patur', () => {
    expect(service.netPrice(dish({ priceWithVat: 118 }))).toBe(100)
    expect(service.netPrice(dish({}))).toBeNull()
    businessSignal.set({ settings: { vatRatePct: 17, dealerType: 'murshe' } })
    expect(service.netPrice(dish({ priceWithVat: 117 }))).toBe(100)
    businessSignal.set({ settings: { dealerType: 'patur' } })
    expect(service.netPrice(dish({ priceWithVat: 118 }))).toBe(118)
  })

  it('leftPerDish is net price − cost only for a costed dish', () => {
    expect(service.leftPerDish(dish({ costSource: 'typed', typedCost: 30, priceWithVat: 118 }))).toBe(70)
    expect(service.leftPerDish(dish({ costSource: 'units', priceWithVat: 118 }))).toBeNull()
    expect(service.leftPerDish(dish({ costSource: 'typed', typedCost: 30 }))).toBeNull()
    productsSignal.set([product('p1', 0, 'gram')])
    recipesSignal.set([recipe('r1', 'p1')])
    expect(service.leftPerDish(dish({ costSource: 'recipe', recipeId: 'r1', priceWithVat: 118 }))).toBeNull()
  })

  describe('cost changed since the snapshot (plan 884)', () => {
    const typed = (cost: number, snapshot?: number) =>
      dish({
        costSource: 'typed',
        typedCost: cost,
        priceWithVat: 118,
        ...(snapshot != null ? { costSnapshot: { cost: snapshot, left: 100 - snapshot, at: 1 } } : {})
      })

    it('snapshot 10, cost 12: changed, with old and new cost and profit', () => {
      expect(service.costChange(typed(12, 10))).toEqual({ costFrom: 10, costTo: 12, profitFrom: 90, profitTo: 88 })
    })

    it('a cost that went down is a change too', () => {
      expect(service.costChange(typed(8, 10))?.costTo).toBe(8)
    })

    it('an equal cost, or less than 0.01 apart, is not changed', () => {
      expect(service.costChange(typed(10, 10))).toBeNull()
      expect(service.costChange(typed(10.004, 10))).toBeNull()
      expect(service.costChange(typed(10.01, 10))).not.toBeNull()
    })

    it('no snapshot is not changed', () => {
      expect(service.costChange(typed(12))).toBeNull()
    })

    it('a dish that is not fully costed is not changed and has no snapshot', () => {
      productsSignal.set([product('p1', 0, 'gram')])
      recipesSignal.set([recipe('r1', 'p1')])
      const partial = dish({ costSource: 'recipe', recipeId: 'r1', costSnapshot: { cost: 10, left: null, at: 1 } })
      expect(service.costChange(partial)).toBeNull()
      expect(service.snapshotOf(partial)).toBeNull()
      expect(service.costChange(dish({ costSnapshot: { cost: 10, left: null, at: 1 } }))).toBeNull()
    })

    it('the snapshot holds the rounded cost, the profit (null without a price) and the time', () => {
      expect(service.snapshotOf(typed(10.456), 5)).toEqual({ cost: 10.46, left: 89.54, at: 5 })
      expect(service.snapshotOf(dish({ costSource: 'typed', typedCost: 3 }), 5)).toEqual({ cost: 3, left: null, at: 5 })
    })
  })

  // Frozen month costs (plan 868) and commission profit (plan 866) read `costOf`, so they need no case of their own.
  describe('several recipes and products (plan 883)', () => {
    type Part = NonNullable<MenuDish['components']>[number]
    const part = (kind: Part['kind'], id: string, amount: number, unit: string): Part => ({ kind, id, amount, unit })
    const of = (components: Part[], priceWithVat?: number) =>
      dish({ costSource: 'components', components, priceWithVat })
    // r1 and r2: 1000 g at 0.01 over 2 units = 5 a unit. juice: 12 a litre.
    const r1 = part('recipe', 'r1', 1, 'unit')
    const r2 = part('recipe', 'r2', 2, 'unit')
    const juice = part('product', 'juice', 0.5, 'liter')

    beforeEach(() => {
      productsSignal.set([product('p1', 0.01, 'gram'), product('juice', 12)])
      recipesSignal.set([recipe('r1', 'p1'), recipe('r2', 'p1')])
    })

    it('two recipes and a product add up; removing one lowers the cost', () => {
      expect(service.costOf(of([r1, r2, juice]))).toEqual({ state: 'costed', costPerPortion: 21, missing: [] })
      expect(service.costOf(of([r1, juice])).costPerPortion).toBe(11)
    })

    it('one gone component is partial with a deleted item; all gone is missing', () => {
      const partial = service.costOf(of([r1, part('recipe', 'gone', 1, 'unit')]))
      expect(partial.state).toBe('partial')
      expect(partial.costPerPortion).toBe(5)
      expect(partial.missing.map((m) => [m.kind, m.productId])).toEqual([['deleted', 'gone']])
      const all = service.costOf(of([part('recipe', 'gone', 1, 'unit'), part('product', 'gone2', 1, 'kg')]))
      expect(all.state).toBe('missing')
      expect(all.costPerPortion).toBeNull()
    })

    it('a unit the recipe does not know is partial with a unit item', () => {
      const cost = service.costOf(of([part('recipe', 'r1', 1, 'tray'), juice]))
      expect(cost.state).toBe('partial')
      expect(cost.costPerPortion).toBe(6)
      expect(cost.missing.map((m) => [m.kind, m.unit])).toEqual([['unit', 'tray']])
    })

    it("an amount in one of the recipe's own conversion units follows the conversion", () => {
      recipesSignal.set([{ ...recipe('r1', 'p1'), yieldConversions: [{ amount: 1000, unit: 'gram' }] }])
      expect(service.costOf(of([part('recipe', 'r1', 150, 'gram')])).costPerPortion).toBeCloseTo(1.5, 6)
    })

    it('old recipe and product dishes cost what they cost before', () => {
      expect(service.costOf(dish({ costSource: 'recipe', recipeId: 'r1' })).costPerPortion).toBe(5)
      const old = dish({ costSource: 'product', productId: 'juice', productAmount: 0.5, productUnit: 'liter' })
      expect(service.costOf(old).costPerPortion).toBe(6)
    })

    it('food cost % of a components dish', () => {
      expect(service.foodCostPct(of([r1, r2, juice], 118))).toBe(21)
    })
  })

  describe('delivery commission (plan 866)', () => {
    const typed = (cost: number, price?: number) => dish({ costSource: 'typed', typedCost: cost, priceWithVat: price })
    const withWolt = (woltPct: number, extra: { dealerType?: 'murshe' | 'patur' } = {}) =>
      businessSignal.set({ settings: { ...extra, deliveryCommission: { woltPct, tenBisPct: 12 } } })

    it('reads the stored percent, 0 when none', () => {
      expect(service.commissionPct('wolt')).toBe(0)
      withWolt(25)
      expect(service.commissionPct('wolt')).toBe(25)
      expect(service.commissionPct('tenbis')).toBe(12)
    })

    it('commission is net price × percent', () => {
      withWolt(25)
      expect(service.commissionOf(typed(10, 118), 'wolt')).toBe(25)
      expect(service.commissionOf(typed(10), 'wolt')).toBeNull()
    })

    it('profit after the commission', () => {
      withWolt(25)
      expect(service.leftOnPlatform(typed(10, 118), 'wolt')).toBe(65)
    })

    it('platform price keeps the profit: net 100 at 25% → 133.33 net, 157.33 with VAT', () => {
      withWolt(25)
      expect(service.platformPrice(typed(10, 118), 'wolt')).toBe(157.33)
    })

    it('commission 0 gives no platform price and zero commission', () => {
      expect(service.commissionOf(typed(10, 118), 'wolt')).toBe(0)
      expect(service.platformPrice(typed(10, 118), 'wolt')).toBeNull()
    })

    it('partial cost has no profit; no price has nothing', () => {
      withWolt(25)
      productsSignal.set([product('p1', 0, 'gram')])
      recipesSignal.set([recipe('r1', 'p1')])
      expect(
        service.leftOnPlatform(dish({ costSource: 'recipe', recipeId: 'r1', priceWithVat: 118 }), 'wolt')
      ).toBeNull()
      expect(service.leftOnPlatform(typed(10), 'wolt')).toBeNull()
      expect(service.platformPrice(typed(10), 'wolt')).toBeNull()
    })

    it('patur has no VAT in the platform price', () => {
      withWolt(25, { dealerType: 'patur' })
      expect(service.platformPrice(typed(10, 100), 'wolt')).toBe(133.33)
      expect(service.leftOnPlatform(typed(10, 100), 'wolt')).toBe(65)
    })
  })

  describe('food-cost target (plan 834)', () => {
    const typed = (cost: number, price?: number) => dish({ costSource: 'typed', typedCost: cost, priceWithVat: price })

    it('the target is the business month food target, else 32', () => {
      expect(service.foodTargetPct()).toBe(32)
      businessSignal.set({ settings: { monthTargets: { foodPct: 30 } } })
      expect(service.foodTargetPct()).toBe(30)
    })

    it('food-cost % is cost over the net price', () => {
      expect(service.foodCostPct(typed(40, 118))).toBe(40)
    })

    it('no price, no cost or a partial cost gives no percent and no flag', () => {
      expect(service.foodCostPct(typed(40))).toBeNull()
      expect(service.foodCostPct(dish({ costSource: 'units', priceWithVat: 118 }))).toBeNull()
      productsSignal.set([product('p1', 0, 'gram')])
      recipesSignal.set([recipe('r1', 'p1')])
      const partial = dish({ costSource: 'recipe', recipeId: 'r1', priceWithVat: 118 })
      expect(service.foodCostPct(partial)).toBeNull()
      expect(service.isOverTarget(partial)).toBeFalse()
      expect(service.isOverTarget(typed(40))).toBeFalse()
    })

    it('over target only when strictly above', () => {
      expect(service.isOverTarget(typed(33, 118))).toBeTrue()
      expect(service.isOverTarget(typed(32, 118))).toBeFalse()
      expect(service.isOverTarget(typed(20, 118))).toBeFalse()
    })

    it('patur counts the price as the net price', () => {
      businessSignal.set({ settings: { dealerType: 'patur' } })
      expect(service.foodCostPct(typed(40, 100))).toBe(40)
    })

    it('suggests the price that keeps the target and the raise', () => {
      // net 40 / 0.32 = 125; gross 125 × 1.18 = 147.5
      expect(service.suggestedPrice(typed(40, 118))).toEqual({ price: 147.5, raiseBy: 29.5 })
    })

    it('suggests without VAT for patur', () => {
      businessSignal.set({ settings: { dealerType: 'patur' } })
      expect(service.suggestedPrice(typed(40, 100))).toEqual({ price: 125, raiseBy: 25 })
    })

    it('no suggestion when the price holds, has no price or is not fully costed', () => {
      expect(service.suggestedPrice(typed(10, 118))).toBeNull()
      expect(service.suggestedPrice(typed(40))).toBeNull()
      expect(service.suggestedPrice(dish({ costSource: 'units', priceWithVat: 118 }))).toBeNull()
    })
  })
})
