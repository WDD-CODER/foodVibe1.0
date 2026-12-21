import { TestBed } from '@angular/core/testing'
import type { MenuEvent } from '@models/menu-event.model'
import { BusinessService } from '@services/business.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { EventSnapshotService } from './event-snapshot.service'
import { computeEventPricing, toPricingEvent } from '../../../core/engine/event-pricing'
import { computePortions } from '../../../core/engine/portions'
import { MenuEventSaveService } from './menu-event-save.service'

describe('MenuEventSaveService', () => {
  const logistics = { venueId: 'v1' } as unknown as MenuEvent['logistics']
  let settings: { profitTargetPct: number; safetyMarginPct: number; vatRatePct?: number } | undefined
  let stored: Partial<MenuEvent>
  let buildSpy: jasmine.Spy
  const freshSnapshot = {
    at: 7,
    suppliers: [],
    extraCosts: 0,
    plannedRevenue: 1,
    plannedProfit: 1,
    plannedProfitPct: 100
  }

  const event = (over: Partial<MenuEvent> = {}): Omit<MenuEvent, '_id'> => ({
    name: 'x',
    eventType: 'a',
    servingType: 'b',
    guestCount: 50,
    pricePerGuest: 200,
    extraCosts: { amount: 1000 },
    performanceTags: { foodCostPct: 0, primaryServingStyle: 'b' },
    sections: [
      {
        _id: 's1',
        name: '',
        sortOrder: 1,
        items: [{ recipeId: 'r1', recipeType: 'dish', derivedPortions: 0, sellPrice: 10, portionsPerDiner: 1 }]
      }
    ],
    ...over
  })

  beforeEach(() => {
    settings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 0 }
    stored = { logistics }
    buildSpy = jasmine.createSpy('build').and.resolveTo(freshSnapshot)
    TestBed.configureTestingModule({
      providers: [
        { provide: KitchenStateService, useValue: { recipes_: () => [] } },
        { provide: BusinessService, useValue: { business_: () => (settings ? { settings } : null) } },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: () => [{ _id: 'e1', ...stored }] } },
        { provide: EventSnapshotService, useValue: { build: buildSpy } }
      ]
    })
  })

  it('adds a pricing cache equal to computeEventPricing for the same inputs', async () => {
    const plan = { eventFoodCost: 4000, partial: false }
    const e = event()
    const out = await TestBed.inject(MenuEventSaveService).prepareForSave(e, plan, null)
    const expected = computeEventPricing(plan, toPricingEvent(e, computePortions({ ...e, _id: '' }, [])), {
      profitTargetPct: 25,
      safetyMarginPct: 10,
      vatRatePct: 0
    })
    expect(out.pricing).toEqual({
      foodCost: expected.foodCost,
      revenue: expected.revenue,
      grossRevenue: expected.grossRevenue,
      vatRatePct: 0,
      profit: expected.profit,
      profitPct: expected.profitPct,
      partial: false,
      computedAt: jasmine.any(Number)
    })
    expect(out.pricing?.revenue).toBe(10000)
    expect(out.performanceTags?.foodCostPct).toBe(40)
  })

  it('stores partial and uses the defaults when the business has no settings', async () => {
    settings = undefined
    const out = await TestBed.inject(MenuEventSaveService).prepareForSave(
      event(),
      { eventFoodCost: 10, partial: true },
      null
    )
    expect(out.pricing?.partial).toBe(true)
  })

  it('keeps the stored logistics of an edited event', async () => {
    const service = TestBed.inject(MenuEventSaveService)
    expect((await service.prepareForSave(event(), { eventFoodCost: 1, partial: false }, 'e1')).logistics).toEqual(
      logistics
    )
    expect(
      (await service.prepareForSave(event(), { eventFoodCost: 1, partial: false }, null)).logistics
    ).toBeUndefined()
  })

  describe('planning snapshot (plan 446)', () => {
    const plan = { eventFoodCost: 1, partial: false }
    const old = { ...freshSnapshot, at: 1, plannedProfit: 99 }

    it('a stored event in "ordering" that is not frozen gets a fresh snapshot', async () => {
      stored = { stage: 'ordering', planSnapshot: old }
      const out = await TestBed.inject(MenuEventSaveService).prepareForSave(event(), plan, 'e1')
      expect(out.planSnapshot).toEqual(freshSnapshot)
      expect(buildSpy).toHaveBeenCalledTimes(1)
    })

    it('a frozen snapshot is not sent', async () => {
      stored = { stage: 'execution', planSnapshot: { ...old, frozenAt: 5 } }
      const out = await TestBed.inject(MenuEventSaveService).prepareForSave(event(), plan, 'e1')
      expect('planSnapshot' in out).toBeFalse()
      expect(buildSpy).not.toHaveBeenCalled()
    })

    it('an event before "ordering" gets none', async () => {
      stored = { stage: 'quote_sent' }
      const out = await TestBed.inject(MenuEventSaveService).prepareForSave(event(), plan, 'e1')
      expect('planSnapshot' in out).toBeFalse()
      expect(buildSpy).not.toHaveBeenCalled()
    })

    it('a new event gets none, and a snapshot the form carried is dropped', async () => {
      const withSnapshot = { ...event(), planSnapshot: old }
      const out = await TestBed.inject(MenuEventSaveService).prepareForSave(withSnapshot, plan, null)
      expect('planSnapshot' in out).toBeFalse()
      expect(buildSpy).not.toHaveBeenCalled()
    })
  })
})
