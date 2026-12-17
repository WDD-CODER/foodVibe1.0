import {
  computeEventPricing,
  labourLineCost,
  labourTotal,
  storedVatRateOf,
  toPricingCache,
  toPricingEvent,
  vatRateOf,
  type PricingEvent
} from './event-pricing'
import { formatMoney, formatPct1 } from './rounding'
import type { MenuEvent } from '@models/menu-event.model'

const plan = { eventFoodCost: 4000, partial: false }
const settings = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 0 }
const event = (extra: Partial<PricingEvent> = {}): PricingEvent => ({
  guestCount: 50,
  extraCosts: { amount: 1000 },
  items: [],
  ...extra
})

describe('computeEventPricing (spec 03.2)', () => {
  it('price 200: meets the target', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 200 }), settings)
    expect(r.revenue).toBe(10000)
    expect(r.profit).toBe(5000)
    expect(r.profitPct).toBe(50)
    expect(r.profitPerGuest).toBe(100)
    expect(r.meetsTarget).toBe(true)
    expect(formatMoney(r.minPricePerGuest)).toBe('₪133.33')
    expect(r.safetyMarginAmount).toBe(1000)
    expect(r.revenueIsComputed).toBe(false)
    expect(r.shortfallPerGuest).toBe(0)
  })

  it('price 120: falls short', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 120 }), settings)
    expect(r.revenue).toBe(6000)
    expect(r.profit).toBe(1000)
    expect(formatPct1(r.profitPct as number)).toBe('16.7%')
    expect(r.meetsTarget).toBe(false)
    expect(formatMoney(r.shortfallPerGuest)).toBe('₪13.33')
  })

  it('an event target of 15 turns the verdict green and leaves the settings alone', () => {
    const own = { ...settings }
    const r = computeEventPricing(plan, event({ pricePerGuest: 120, targetsOverride: { profitTargetPct: 15 } }), own)
    expect(r.meetsTarget).toBe(true)
    expect(own.profitTargetPct).toBe(25)
  })

  it('empty price: revenue is the sum of sell price times portions', () => {
    const r = computeEventPricing(
      plan,
      event({
        items: [
          { sellPrice: 50, portions: 100 },
          { sellPrice: 20, portions: 50 }
        ]
      }),
      settings
    )
    expect(r.revenue).toBe(6000)
    expect(r.revenueIsComputed).toBe(true)
    expect(r.pricePerGuest).toBe(120)
  })

  it('price 0: revenue 0 and no profit %', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 0 }), settings)
    expect(r.revenue).toBe(0)
    expect(r.profitPct).toBeNull()
    expect(r.meetsTarget).toBe(false)
  })

  it('carries a partial plan', () => {
    const r = computeEventPricing({ eventFoodCost: 4000, partial: true }, event({ pricePerGuest: 200 }), settings)
    expect(r.partial).toBe(true)
  })

  it('no guests: per-guest numbers are 0', () => {
    const r = computeEventPricing(plan, event({ guestCount: 0, pricePerGuest: 200 }), settings)
    expect(r.pricePerGuest).toBe(0)
    expect(r.minPricePerGuest).toBe(0)
    expect(r.profitPerGuest).toBe(0)
  })
})

describe('computeEventPricing with VAT (plan 828)', () => {
  const vat18 = { profitTargetPct: 25, safetyMarginPct: 10, vatRatePct: 18, dealerType: 'murshe' }

  it('a typed price of 118 x 100 guests at 18%: gross 11,800, net 10,000, VAT 1,800', () => {
    const r = computeEventPricing(
      { eventFoodCost: 4000, partial: false },
      event({ guestCount: 100, pricePerGuest: 118, extraCosts: undefined }),
      vat18
    )
    expect(r.grossRevenue).toBeCloseTo(11800, 6)
    expect(r.revenue).toBeCloseTo(10000, 6)
    expect(r.vatAmount).toBeCloseTo(1800, 6)
    expect(r.vatRatePct).toBe(18)
    expect(r.pricePerGuest).toBeCloseTo(118, 6)
    expect(r.profit).toBeCloseTo(6000, 6)
    expect(r.profitPct).toBeCloseTo(60, 6)
    expect(r.safetyMarginAmount).toBeCloseTo(1000, 6)
  })

  it('dish prices are gross too', () => {
    const r = computeEventPricing(plan, event({ items: [{ sellPrice: 59, portions: 100 }] }), vat18)
    expect(r.revenueIsComputed).toBe(true)
    expect(r.grossRevenue).toBe(5900)
    expect(r.revenue).toBeCloseTo(5000, 6)
  })

  it('dealer type patur: no VAT', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 118 }), { ...vat18, dealerType: 'patur' })
    expect(r.vatRatePct).toBe(0)
    expect(r.vatAmount).toBe(0)
    expect(r.revenue).toBe(r.grossRevenue)
  })

  it('dealer type company charges the stored VAT rate (plan 879)', () => {
    expect(vatRateOf({ dealerType: 'company', vatRatePct: 18 })).toBe(18)
  })

  it('VAT 0: no VAT', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 118 }), { ...vat18, vatRatePct: 0 })
    expect(r.vatAmount).toBe(0)
    expect(r.revenue).toBe(5900)
  })

  it('settings without VAT fields: the business default 18 applies', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 118 }), { profitTargetPct: 25, safetyMarginPct: 10 })
    expect(r.vatRatePct).toBe(18)
    expect(r.revenue).toBeCloseTo(5000, 6)
  })

  it('the minimum price includes VAT and no rounding happens inside', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 118 }), vat18)
    expect(r.minPricePerGuest).toBeCloseTo((5000 / 0.75 / 50) * 1.18, 9)
    expect(r.vatAmount).toBe(r.grossRevenue - r.revenue)
  })

  it('the cache carries grossRevenue', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 118 }), vat18)
    const cache = toPricingCache(r, 5)
    expect(cache.grossRevenue).toBe(r.grossRevenue)
    expect(cache.revenue).toBe(r.revenue)
  })
})

describe('toPricingEvent / toPricingCache', () => {
  it('maps items by section id and index', () => {
    const e = {
      guestCount: 10,
      pricePerGuest: 90,
      sections: [
        {
          _id: 's1',
          name: '',
          sortOrder: 1,
          items: [
            { recipeId: 'a', recipeType: 'dish', derivedPortions: 0, sellPrice: 12 },
            { recipeId: 'b', recipeType: 'dish', derivedPortions: 0 }
          ]
        }
      ]
    } as MenuEvent
    const out = toPricingEvent(e, new Map([['s1|0', { portions: 7 }]]))
    expect(out.pricePerGuest).toBe(90)
    expect(out.items).toEqual([
      { sellPrice: 12, portions: 7 },
      { sellPrice: undefined, portions: 0 }
    ])
  })

  it('cache holds exactly the stored fields', () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 200 }), settings)
    expect(toPricingCache(r, 99)).toEqual({
      foodCost: 4000,
      revenue: 10000,
      grossRevenue: 10000,
      vatRatePct: 0,
      profit: 5000,
      profitPct: 50,
      partial: false,
      computedAt: 99
    })
  })
})

describe('a finished event keeps its VAT rate (plan 921)', () => {
  const at = (vatRatePct: number, fixedVatRatePct?: number) =>
    computeEventPricing(plan, event({ pricePerGuest: 100, guestCount: 50 }), {
      profitTargetPct: 25,
      safetyMarginPct: 10,
      vatRatePct,
      ...(fixedVatRatePct === undefined ? {} : { fixedVatRatePct })
    })

  it('100 per guest × 50 incl. VAT at 18% gives net 4,237.29 and VAT 762.71', () => {
    const r = at(18)
    expect(r.revenue).toBeCloseTo(4237.29, 2)
    expect(r.vatAmount).toBeCloseTo(762.71, 2)
  })

  it('the stored rate 18 wins while the settings say 17', () => {
    const r = at(17, 18)
    expect(r.revenue).toBeCloseTo(4237.29, 2)
    expect(r.vatAmount).toBeCloseTo(762.71, 2)
  })

  it('toPricingCache carries the rate', () => {
    expect(toPricingCache(at(17, 18), 1).vatRatePct).toBe(18)
  })

  it('storedVatRateOf reads the field, derives it from gross and net, or gives none', () => {
    expect(storedVatRateOf({ revenue: 4237.29, vatRatePct: 16 })).toBe(16)
    expect(storedVatRateOf({ revenue: 4237.29, grossRevenue: 5000 })).toBe(18)
    expect(storedVatRateOf({ revenue: 4237.29 })).toBeUndefined()
    expect(storedVatRateOf(undefined)).toBeUndefined()
  })
})

describe('labour in the profit maths (plan 830)', () => {
  const hour = { roleKey: 'c', roleName: 'טבח', count: 2, hours: 6, rate: 80, unit: 'hour' as const }
  const perEvent = { roleKey: 'w', roleName: 'מלצר', count: 3, rate: 200, unit: 'event' as const }

  it('an hour line is count × hours × rate', () => {
    expect(labourLineCost(hour)).toBe(960)
  })
  it('an event line is count × rate', () => {
    expect(labourLineCost(perEvent)).toBe(600)
  })
  it('a missing hours value counts 0', () => {
    expect(labourLineCost({ ...hour, hours: undefined })).toBe(0)
  })
  it('the total adds mixed lines', () => {
    expect(labourTotal([hour, perEvent])).toBe(1560)
    expect(labourTotal(undefined)).toBe(0)
  })
  it('total cost, profit and the minimum price include labour', () => {
    const base = computeEventPricing(plan, event({ pricePerGuest: 200 }), settings)
    const r = computeEventPricing(plan, event({ pricePerGuest: 200, labour: [hour, perEvent] }), settings)
    expect(r.labourCost).toBe(1560)
    expect(r.totalCost).toBe(base.totalCost + 1560)
    expect(r.profit).toBe(base.profit - 1560)
    expect(r.minPricePerGuest).toBeCloseTo(base.minPricePerGuest + 1560 / 0.75 / 50, 9)
  })
  it("an event without labour gives today's numbers", () => {
    const r = computeEventPricing(plan, event({ pricePerGuest: 200 }), settings)
    expect(r.labourCost).toBe(0)
    expect(r.totalCost).toBe(5000)
    expect(r.profit).toBe(5000)
  })
})
