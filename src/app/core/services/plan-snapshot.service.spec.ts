import { TestBed } from '@angular/core/testing'
import type { MenuEvent } from '@models/menu-event.model'
import { computeEventPlan } from '../engine/event-plan.engine'
import { EventPlanService } from '../engine/event-plan.service'
import {
  FIXTURE_SUPPLIERS,
  buildFixtureInput,
  makeEvent,
  makeInput,
  makeProduct,
  makeRecipe,
  productIng
} from '../engine/testing/event-plan.fixture'
import { BusinessService } from './business.service'
import { KitchenStateService } from './kitchen-state.service'
import { MenuEventDataService } from './menu-event-data.service'
import { PlanSnapshotService } from './plan-snapshot.service'
import { TranslationService } from './translation.service'

describe('PlanSnapshotService', () => {
  const input = buildFixtureInput()
  const plan = computeEventPlan(input)
  let planFor: jasmine.Spy
  let events: MenuEvent[]

  beforeEach(() => {
    events = []
    planFor = jasmine.createSpy('planFor').and.returnValue(plan)
    TestBed.configureTestingModule({
      providers: [
        { provide: EventPlanService, useValue: { planFor } },
        {
          provide: KitchenStateService,
          useValue: {
            recipes_: () => [],
            productsById_: () => new Map(input.products.map((p) => [p._id, p])),
            suppliersById_: () => new Map(FIXTURE_SUPPLIERS.map((s) => [s._id, s]))
          }
        },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: () => events } },
        { provide: BusinessService, useValue: { business_: () => null } },
        {
          provide: TranslationService,
          useValue: { translate: (key: string) => (key === 'no_supplier' ? 'ללא ספק' : key) }
        }
      ]
    })
  })

  it('builds one row per supplier order card, adding up to the event food cost', () => {
    const snapshot = TestBed.inject(PlanSnapshotService).buildFor(input.event)
    expect(planFor).toHaveBeenCalledWith(input.event)
    expect(snapshot.suppliers.find((s) => s.name === 'ירקן')?.plannedCost).toBeCloseTo(164, 2)
    expect(snapshot.suppliers.some((s) => s.supplierId === null && s.name === 'ללא ספק')).toBeTrue()
    const total = snapshot.suppliers.reduce((sum, s) => sum + s.plannedCost, 0)
    // Plan 930: whole crates for the tomatoes: 6.25 more than the plan's food cost.
    expect(total).toBeCloseTo(plan.eventFoodCost + 6.25, 6)
    expect(snapshot.frozenAt).toBeUndefined()
    expect(snapshot.at).toBeGreaterThan(0)
  })

  it('takes the counted stock off the supplier rows, like the order card (plan 925)', () => {
    const service = TestBed.inject(PlanSnapshotService)
    const full = service.buildFor(input.event).suppliers.find((s) => s.name === 'ירקן')?.plannedCost ?? 0
    const counted = [{ productId: input.products[0]._id, baseQuantity: 1000, countedAt: Date.now() }]
    const offset = service.buildFor(input.event, undefined, counted).suppliers.find((s) => s.name === 'ירקן')
    expect(full).toBeCloseTo(164, 2)
    expect(offset?.plannedCost).toBeLessThan(full)
    // no counts (a role that may not read them): the full amounts
    expect(
      service.buildFor(input.event, undefined, []).suppliers.find((s) => s.name === 'ירקן')?.plannedCost
    ).toBeCloseTo(full, 9)
  })

  it('leaves the stock an earlier event uses to that event, like the order card', () => {
    const service = TestBed.inject(PlanSnapshotService)
    const veg = (): number | undefined =>
      service.buildFor(input.event, undefined, counted).suppliers.find((s) => s.name === 'ירקן')?.plannedCost
    const countedAt = new Date('2026-11-15T08:00:00Z').getTime()
    const counted = [{ productId: 'p-tomato', baseQuantity: 18.75, countedAt }]
    expect(veg()).toBeCloseTo(64, 2)
    events = [{ ...input.event, _id: 'earlier', eventDate: '2026-11-19', stage: 'deposit_paid' }]
    expect(veg()).toBeCloseTo(164, 2)
  })

  it('orders only what the shelf lacks from the supplier that is cheapest for it', () => {
    const flour = makeProduct({
      _id: 'flour',
      nameHebrew: 'קמח',
      sources: [
        { supplierId: 'sack', price: 4 },
        { supplierId: 'bag', price: 4.4 }
      ],
      purchaseOptions: [
        { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['sack'] },
        { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['bag'] }
      ]
    })
    const bread = makeRecipe({
      _id: 'bread',
      nameHebrew: 'לחם',
      recipeType: 'dish',
      ingredients: [productIng('flour', 25, 'kg')]
    })
    const event = makeEvent([{ recipeId: 'bread', derivedPortions: 1 }])
    const kitchen = TestBed.inject(KitchenStateService) as unknown as Record<string, unknown>
    kitchen['productsById_'] = () => new Map([['flour', flour]])
    kitchen['suppliersById_'] = () => new Map(['sack', 'bag'].map((id) => [id, { _id: id, nameHebrew: id }]))
    const counted = [{ productId: 'flour', baseQuantity: 22, countedAt: Date.now() }]
    const rows = TestBed.inject(PlanSnapshotService).buildFor(
      event,
      computeEventPlan(makeInput(event, [flour], [bread])),
      counted
    ).suppliers
    expect(rows.map((r) => r.supplierId)).toEqual(['bag'])
    expect(rows[0].plannedCost).toBeCloseTo(13.2, 9)
  })

  it('uses the live plan it is given instead of running the engine again', () => {
    const snapshot = TestBed.inject(PlanSnapshotService).buildFor(input.event, plan)
    expect(planFor).not.toHaveBeenCalled()
    expect(snapshot.suppliers.length).toBeGreaterThan(0)
  })

  it('runs the engine when the plan it is given has no raw lines', () => {
    TestBed.inject(PlanSnapshotService).buildFor(input.event, { eventFoodCost: 1, partial: false })
    expect(planFor).toHaveBeenCalledTimes(1)
  })
})
