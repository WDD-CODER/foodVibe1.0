import type { LabourLine, MenuEvent } from '@models/menu-event.model'
import type { EventPlan } from './event-plan.types'
import { BUSINESS_SETTINGS_DEFAULTS } from '@schemas/entities'

/** Contract C-PRICING (plan 445): the only place profit, profit %, minimum price and safety margin are computed. Its monthly counterpart is `month-plan.ts` (plan 728): a month's profit, prime cost and break-even are computed there, never here or in a component. */
export interface PricingEvent {
  guestCount: number
  pricePerGuest?: number
  extraCosts?: { amount: number; note?: string }
  /** Plan 830: staff by role */
  labour?: LabourLine[]
  targetsOverride?: { profitTargetPct?: number; safetyMarginPct?: number }
  items: { sellPrice?: number; portions: number }[]
}

export interface PricingSettings {
  profitTargetPct: number
  safetyMarginPct: number
  /** Plan 828: the business VAT rate; missing = the business default. */
  vatRatePct?: number
  /** Plan 921: the rate a finished event was made with; wins over the business rate and the dealer type. */
  fixedVatRatePct?: number
  /** Plan 828: `patur` = no VAT. */
  dealerType?: string
}

/** Plan 828: the VAT rate the engine applies: 0 for an exempt dealer, else the business rate (default when none stored). */
export function vatRateOf(settings: Pick<PricingSettings, 'vatRatePct' | 'dealerType' | 'fixedVatRatePct'>): number {
  if (settings.fixedVatRatePct !== undefined) return settings.fixedVatRatePct
  if (settings.dealerType === 'patur') return 0
  return settings.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct
}

export interface EventPricing {
  foodCost: number
  extraCost: number
  /** Plan 830: the staff total (inside totalCost) */
  labourCost: number
  totalCost: number
  /** Income WITHOUT VAT. */
  revenue: number
  /** What the client pays (including VAT). */
  grossRevenue: number
  vatAmount: number
  vatRatePct: number
  revenueIsComputed: boolean
  /** The effective price per guest (typed, or revenue ÷ guests when computed). */
  pricePerGuest: number
  profit: number
  profitPct: number | null
  profitPerGuest: number
  minPricePerGuest: number
  safetyMarginAmount: number
  meetsTarget: boolean
  shortfallPerGuest: number
  partial: boolean
}

/** What is stored on the event on every save (server dashboards read this, never run the engine). */
export interface PricingCache {
  foodCost: number
  revenue: number
  grossRevenue: number
  /** Plan 921: the VAT rate this cache was computed with. */
  vatRatePct: number
  profit: number
  profitPct: number | null
  partial: boolean
  computedAt: number
}

/** Business defaults used when the business has no settings yet. */
export const DEFAULT_PRICING_SETTINGS: PricingSettings = { profitTargetPct: 25, safetyMarginPct: 10 }

/** Maps every item by key `${section._id}|${itemIndex}` to its sell price and portions. */
export function toPricingEvent(
  event: Pick<MenuEvent, 'guestCount' | 'sections' | 'pricePerGuest' | 'extraCosts' | 'labour' | 'targetsOverride'>,
  portionsByItem: Map<string, { portions: number }>
): PricingEvent {
  const items: PricingEvent['items'] = []
  for (const section of event.sections ?? []) {
    ;(section.items ?? []).forEach((item, index) => {
      items.push({ sellPrice: item.sellPrice, portions: portionsByItem.get(`${section._id}|${index}`)?.portions ?? 0 })
    })
  }
  return {
    guestCount: event.guestCount ?? 0,
    ...(event.pricePerGuest != null && { pricePerGuest: event.pricePerGuest }),
    ...(event.extraCosts && { extraCosts: event.extraCosts }),
    ...(event.labour && { labour: event.labour }),
    ...(event.targetsOverride && { targetsOverride: event.targetsOverride }),
    items
  }
}

/** Plan 830: one staff line's cost. Per hour: count × hours × rate (no hours = 0); per event: count × rate. */
export function labourLineCost(line: Pick<LabourLine, 'count' | 'hours' | 'rate' | 'unit'>): number {
  return line.unit === 'hour' ? line.count * (line.hours ?? 0) * line.rate : line.count * line.rate
}

export function labourTotal(
  lines: readonly Pick<LabourLine, 'count' | 'hours' | 'rate' | 'unit'>[] | undefined
): number {
  return (lines ?? []).reduce((sum, line) => sum + labourLineCost(line), 0)
}

/** Pure: no rounding inside (display goes through `formatMoney` / `formatPct1`). Never changes its inputs. */
export function computeEventPricing(
  plan: Pick<EventPlan, 'eventFoodCost' | 'partial'>,
  event: PricingEvent,
  settings: PricingSettings
): EventPricing {
  const guests = event.guestCount > 0 ? event.guestCount : 0
  const foodCost = plan.eventFoodCost
  const extraCost = event.extraCosts?.amount ?? 0
  const labourCost = labourTotal(event.labour)
  const totalCost = foodCost + extraCost + labourCost
  const revenueIsComputed = event.pricePerGuest == null
  const grossRevenue = revenueIsComputed
    ? event.items.reduce((sum, item) => sum + (item.sellPrice ?? 0) * item.portions, 0)
    : (event.pricePerGuest as number) * guests
  const vatRatePct = vatRateOf(settings)
  const revenue = grossRevenue / (1 + vatRatePct / 100)
  const pricePerGuest = guests > 0 ? grossRevenue / guests : 0
  const profit = revenue - totalCost
  const profitPct = revenue > 0 ? (profit / revenue) * 100 : null
  const target = event.targetsOverride?.profitTargetPct ?? settings.profitTargetPct
  const margin = event.targetsOverride?.safetyMarginPct ?? settings.safetyMarginPct
  const minPricePerGuest = guests > 0 ? (totalCost / (1 - target / 100) / guests) * (1 + vatRatePct / 100) : 0
  const meetsTarget = profitPct !== null && profitPct >= target
  return {
    foodCost,
    extraCost,
    labourCost,
    totalCost,
    revenue,
    grossRevenue,
    vatAmount: grossRevenue - revenue,
    vatRatePct,
    revenueIsComputed,
    pricePerGuest,
    profit,
    profitPct,
    profitPerGuest: guests > 0 ? profit / guests : 0,
    minPricePerGuest,
    safetyMarginAmount: (revenue * margin) / 100,
    meetsTarget,
    shortfallPerGuest: meetsTarget ? 0 : Math.max(0, minPricePerGuest - pricePerGuest),
    partial: plan.partial
  }
}

export function toPricingCache(result: EventPricing, now: number): PricingCache {
  return {
    foodCost: result.foodCost,
    revenue: result.revenue,
    grossRevenue: result.grossRevenue,
    vatRatePct: result.vatRatePct,
    profit: result.profit,
    profitPct: result.profitPct,
    partial: result.partial,
    computedAt: now
  }
}

/** Plan 921: the VAT rate a stored cache was computed with — its own field, else derived from gross and net; undefined when neither is usable. */
export function storedVatRateOf(
  pricing: { revenue: number; grossRevenue?: number; vatRatePct?: number } | undefined | null
): number | undefined {
  if (!pricing) return undefined
  if (pricing.vatRatePct !== undefined) return pricing.vatRatePct
  if (pricing.grossRevenue === undefined || !(pricing.revenue > 0)) return undefined
  return Math.round((pricing.grossRevenue / pricing.revenue - 1) * 10000) / 100
}
