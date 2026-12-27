import { TestBed } from '@angular/core/testing'
import type { MenuEvent } from '@models/menu-event.model'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { SYSTEM_UNITS, UnitRegistryService } from '@services/unit-registry.service'
import { computeEventPlan } from './event-plan.engine'
import { EventPlanService } from './event-plan.service'
import { FIXTURE_IDS as ID, buildFixtureInput } from './testing/event-plan.fixture'

/** The fixture event restated through the one formula: 1 guest, portionsPerDiner = the fixture's portions. */
function viaFormula(event: MenuEvent): MenuEvent {
  return {
    ...event,
    guestCount: 1,
    sections: event.sections.map((section) => ({
      ...section,
      items: section.items.map((item) => ({ ...item, portionsPerDiner: item.derivedPortions }))
    }))
  }
}

describe('EventPlanService', () => {
  const input = buildFixtureInput()
  let service: EventPlanService
  let storedEvents: MenuEvent[]

  beforeEach(() => {
    storedEvents = []
    const kitchen = { products_: () => input.products, recipes_: () => input.recipes }
    const registry = {
      getConversion: (key: string): number => SYSTEM_UNITS[key] || 1,
      globalUnits_: () => ({ ...SYSTEM_UNITS })
    }
    TestBed.configureTestingModule({
      providers: [
        { provide: KitchenStateService, useValue: kitchen },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: () => storedEvents } },
        { provide: UnitRegistryService, useValue: registry }
      ]
    })
    service = TestBed.inject(EventPlanService)
  })

  it('planFor returns the same plan as the engine when the portions come from computePortions', () => {
    expect(service.planFor(viaFormula(input.event))).toEqual(
      computeEventPlan({ ...input, event: viaFormula(input.event) })
    )
  })

  it('planFor scales the plan with guests and the item coefficient override', () => {
    const base = viaFormula(input.event)
    const doubled: MenuEvent = {
      ...base,
      sections: base.sections.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, coefficientOverride: 2 })) }))
    }
    expect(service.planFor(doubled).eventFoodCost).toBeCloseTo(service.planFor(base).eventFoodCost * 2, 6)
  })

  it('planFor plans a stored event once while nothing changed, and a draft each time', () => {
    const units = { ...SYSTEM_UNITS }
    ;(TestBed.inject(UnitRegistryService) as unknown as { globalUnits_: () => object }).globalUnits_ = () => units
    const stored = { ...viaFormula(input.event), _id: 'kept' }
    storedEvents = [stored]
    const first = service.planFor(stored)
    expect(service.planFor(stored)).toBe(first)
    expect(service.planFor({ ...stored })).not.toBe(first)
    const kitchen = TestBed.inject(KitchenStateService) as unknown as { products_: () => unknown[] }
    kitchen.products_ = () => []
    expect(service.planFor(stored).eventFoodCost).not.toBe(first.eventFoodCost)
  })

  it('planFor accepts an unsaved event without an id', () => {
    const { _id, ...unsaved } = viaFormula(input.event)
    expect(_id).toBe(ID.event)
    expect(service.planFor(unsaved).eventFoodCost).toBeCloseTo(157.75, 9)
  })

  it('costFor prices one dish alone', () => {
    const salad = service.costFor(ID.salad, 100)
    expect(salad.cost).toBeCloseTo(95.25, 9)
    expect(salad.partial).toBeTrue()
    const pasta = service.costFor(ID.pasta, 50)
    expect(pasta.cost).toBeCloseTo(62.5, 9)
    expect(pasta.partial).toBeFalse()
  })

  it('costFor flags an unknown recipe as partial', () => {
    expect(service.costFor('missing', 10)).toEqual({ cost: 0, partial: true })
  })

  it('planFor uses the stored event supplierMoves when the draft has none (plan 536)', () => {
    const draft = viaFormula(input.event)
    const moves = [{ productId: ID.tomato, fromSupplierId: ID.supplierB, toSupplierId: ID.supplierA }]
    storedEvents = [{ ...draft, supplierMoves: moves }]
    const plan = service.planFor(draft)
    const tomato = plan.rawLines.find((l) => l.productId === ID.tomato)
    expect(tomato?.supplierId).toBe(ID.supplierA)
    expect(tomato?.movedFrom).toBe(ID.supplierB)
    storedEvents = [
      { ...draft, supplierMoves: [{ productId: ID.tomato, fromSupplierId: 'none', toSupplierId: ID.supplierA }] }
    ]
    expect(service.planFor(draft)).toEqual(computeEventPlan({ ...input, event: draft }))
  })

  it('costFor follows the open event saved supplier moves (plan 925)', () => {
    const base = service.costFor(ID.salad, 100).cost
    const draft = viaFormula(input.event)
    const moves = [{ productId: ID.tomato, fromSupplierId: ID.supplierB, toSupplierId: ID.supplierA }]
    storedEvents = [{ ...draft, supplierMoves: moves }]
    const moved = service.costFor(ID.salad, 100, draft._id).cost
    expect(moved).not.toBeCloseTo(base, 6)
    // an event with no stored moves, or an unknown id, costs the dish as before
    expect(service.costFor(ID.salad, 100, 'unknown').cost).toBeCloseTo(base, 9)
    storedEvents = [{ ...draft }]
    expect(service.costFor(ID.salad, 100, draft._id).cost).toBeCloseTo(base, 9)
  })

  it('planFor keeps a draft that carries its own supplierMoves (plan 536)', () => {
    const draft = { ...viaFormula(input.event), supplierMoves: [] }
    storedEvents = [
      { ...draft, supplierMoves: [{ productId: ID.tomato, fromSupplierId: ID.supplierB, toSupplierId: ID.supplierA }] }
    ]
    expect(service.planFor(draft)).toEqual(computeEventPlan({ ...input, event: draft }))
  })
})
