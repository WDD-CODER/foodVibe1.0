import { signal, computed } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { KITCHEN_PACK } from '@schemas/testing/kitchen-pack-fixture'
import { KITCHEN_PACK_WRITTEN } from '@schemas/testing/kitchen-pack-written'
import { SYSTEM_UNITS } from '@schemas/units/to-base'
import type { MenuDish } from '../models/menu-dish.model'
import type { Product } from '../models/product.model'
import type { Recipe } from '../models/recipe.model'
import { BusinessService } from './business.service'
import { KitchenStateService } from './kitchen-state.service'
import { MenuDishCostService } from './menu-dish-cost.service'
import { RecipeCostService } from './recipe-cost.service'
import { UnitRegistryService } from './unit-registry.service'

/**
 * ADR 0041: a dish of a prepared kitchen costs in the app what the file says. The documents are the ones the server
 * writes (server/test/kitchen-pack.test.js holds it to them); the cost is the app's own code, nothing is stubbed in it.
 */
describe('the cost of a prepared kitchen', () => {
  const products = KITCHEN_PACK_WRITTEN.products.map((p): Product => ({
    _id: p.nameHebrew,
    nameHebrew: p.nameHebrew,
    baseUnit: p.baseUnit,
    sources: [{ supplierId: 'estimate', price: p.price }],
    purchaseOptions: p.purchaseOptions,
    categories: [],
    yieldFactor: p.yieldFactor,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 0
  }))
  const recipes = KITCHEN_PACK_WRITTEN.dishes.map((d): Recipe => ({
    _id: d.nameHebrew,
    nameHebrew: d.nameHebrew,
    ingredients: d.lines.map((line, i) => ({
      _id: `l${i}`,
      referenceId: line.product,
      type: 'product',
      amount: line.amount,
      unit: line.unit
    })),
    steps: [],
    yieldAmount: d.yieldAmount,
    yieldUnit: d.yieldUnit,
    defaultStation: '',
    isApproved: false
  }))

  let costs: MenuDishCostService

  beforeEach(() => {
    const kitchen = {
      products_: signal(products),
      recipes_: signal(recipes),
      productsById_: computed(() => new Map(products.map((p) => [p._id, p]))),
      recipesById_: computed(() => new Map(recipes.map((r) => [r._id, r])))
    }
    TestBed.configureTestingModule({
      providers: [
        MenuDishCostService,
        RecipeCostService,
        { provide: KitchenStateService, useValue: kitchen },
        { provide: UnitRegistryService, useValue: { getConversion: (key: string) => SYSTEM_UNITS[key] ?? 1 } },
        { provide: BusinessService, useValue: { business_: signal({ settings: { vatRatePct: KITCHEN_PACK.vatPct } }) } }
      ]
    })
    costs = TestBed.inject(MenuDishCostService)
  })

  it('has every dish of the file', () => {
    expect(KITCHEN_PACK_WRITTEN.menuDishes.length).toBe(KITCHEN_PACK.dishes.length)
  })

  KITCHEN_PACK_WRITTEN.menuDishes.forEach((written) => {
    it(`${written.name}: the app's cost is the file's, to the agora`, () => {
      const dish = {
        _id: written.name,
        name: written.name,
        costSource: 'components',
        components: [{ kind: 'recipe', id: written.recipe, amount: written.amount, unit: written.unit }],
        priceWithVat: 'priceWithVat' in written ? written.priceWithVat : undefined,
        active: true
      } as MenuDish
      // The second dish of a name is "name (2)", in the order of the file.
      const [, name, twin] = /^(.*?)(?: \((\d+)\))?$/.exec(written.name)!
      const inFile = KITCHEN_PACK.dishes.filter((d) => d.name === name)[twin ? Number(twin) - 1 : 0]

      const cost = costs.costOf(dish)
      expect(cost.state).toBe('costed')
      expect(Math.round(cost.costPerPortion! * 100) / 100).toBe(inFile.cost.mid)
    })
  })
})
