import type { DietaryNeed } from '@schemas/entities/event-dietary'
import type { EventLogistics } from './logistics.model'

/** Plan 442: pipeline stage keys (mirror of shared/schemas/entities/event-stage.ts). */
export type EventStage =
  'inquiry' | 'quote_sent' | 'deposit_paid' | 'ordering' | 'execution' | 'post_production' | 'finished' | 'not_closed'

export type NotClosedReason = 'price' | 'date_taken' | 'no_reply' | 'other'

export interface EventStageEntry {
  stage: EventStage
  at: number
  by: string
  byName: string
  reason?: NotClosedReason
  reasonText?: string
}

export interface EventNote {
  _id: string
  /** 1 to 2,000 characters, plain text */
  text: string
  at: number
  by: string
  byName: string
  editedAt?: number
}

/** Dynamic menu types from registry; legacy values buffet_family | plated_course | cocktail_passed still name the serving styles. */
export type ServingType = string

export type DishFieldKey =
  'sell_price' | 'food_cost_money' | 'food_cost_pct' | 'serving_portions' | 'serving_portions_pct'

export const ALL_DISH_FIELDS: { key: DishFieldKey; labelKey: string; inputType: 'number' | 'select' }[] = [
  { key: 'sell_price', labelKey: 'dish_sell_price', inputType: 'number' },
  { key: 'food_cost_money', labelKey: 'dish_food_cost_money', inputType: 'number' },
  { key: 'food_cost_pct', labelKey: 'dish_food_cost_pct', inputType: 'number' },
  { key: 'serving_portions', labelKey: 'dish_serving_portions', inputType: 'number' },
  { key: 'serving_portions_pct', labelKey: 'dish_serving_portions_pct', inputType: 'number' }
]

export const DEFAULT_DISH_FIELDS: DishFieldKey[] = ['sell_price', 'food_cost_money', 'serving_portions']

export interface MenuTypeDefinition {
  key: string
  fields: DishFieldKey[]
}

export interface MenuFinancialTargets {
  targetFoodCostPct: number
  targetRevenuePerGuest?: number
}

/** Plan 445: the summary stored on every save (C-PRICING); other screens read it, never the engine. */
export interface MenuPricingCache {
  foodCost: number
  revenue: number
  /** Plan 828: what the client pays incl. VAT; missing on older caches. */
  grossRevenue?: number
  /** Plan 921: the VAT rate the cache was computed with; missing on older caches. */
  vatRatePct?: number
  profit: number
  profitPct: number | null
  partial: boolean
  computedAt: number
}

export interface MenuPerformanceTags {
  foodCostPct: number
  primaryServingStyle: ServingType
}

/** Plan 440: the name and coefficient of an event type / serving type, copied when it was selected. */
export interface TypeSnapshot {
  key: string
  name: string
  coefficient: number
}

export interface MenuItemSelection {
  recipeId: string
  recipeType: 'dish' | 'preparation'
  /** @deprecated legacy since plan 440, unused */
  predictedTakeRate?: number
  derivedPortions: number
  sellPrice?: number
  foodCostOverride?: number
  /** @deprecated replaced by portionsPerDiner (plan 440); read only as a fallback */
  servingPortions?: number
  /** Plan 440: portions of this item per diner (before the coefficient) */
  portionsPerDiner?: number
  /** Plan 440: replaces the event's default coefficient for this item (> 0, at most 2 decimals) */
  coefficientOverride?: number
  /** Plan 614: the name of a dish not built yet; set only while recipeId is '' */
  unlinkedName?: string
}

export interface MenuSection {
  _id: string
  name: string
  /** Plan 764: a menu-only section title; `name` is '' while it is set */
  unlinkedName?: string
  sortOrder: number
  items: MenuItemSelection[]
}

/** Plan 830: one staff line of an event by role (never a person). */
export interface LabourLine {
  roleKey: string
  roleName: string
  count: number
  hours?: number
  rate: number
  unit: 'hour' | 'event'
}

/** Plan 852: one person who works the event (a roster row, never pay). */
export interface CrewMember {
  id: string
  name: string
  roleKey?: string
  roleName?: string
  phone?: string
  callTime?: string
  note?: string
}

/** Plan 446 (C-SNAPSHOT): the plan as it stood when the event went into execution. */
export interface PlanSnapshot {
  at: number
  /** Set by the server when the snapshot is frozen */
  frozenAt?: number
  suppliers: { supplierId: string | null; name: string; plannedCost: number }[]
  extraCosts: number
  labourCost?: number
  plannedRevenue: number
  plannedProfit: number
  plannedProfitPct: number
}

export interface ClosingSupplier {
  supplierId: string | null
  name: string
  planned: number
  /** Empty = not typed yet; counts as the planned amount */
  actualPaid?: number
  arrived: boolean
  hasInvoice: boolean
  /** Cloudinary URLs, at most 10 */
  photos: string[]
}

/** Plan 446 (C-SNAPSHOT): what was really paid. Written only through the events route `:id/closing` (`API.events`). */
/** Plan 536: one item moved from the supplier its recipes use to another, for one event. */
/**
 * Plan 805: a move whose `fromSupplierId` is this value is the event's price choice for a product («plan on this
 * supplier's price instead of the average»). No entry = the average (the default).
 */
export const PRICE_CHOICE_FROM = 'average'

/** `fromSupplierId` of a move that takes the amount no recipe picked a supplier for, whoever is the cheapest for it. */
export const UNPICKED_FROM = 'unpicked'

export interface SupplierMove {
  productId: string
  fromSupplierId: string
  toSupplierId: string
}

/** Plan 831: a purchase outside the planned suppliers (a market, a bakery), with its receipt photos. */
export interface ClosingPurchase {
  _id: string
  store: string
  place?: string
  amount: number
  note?: string
  photos: string[]
}

export interface EventClosing {
  suppliers: ClosingSupplier[]
  actualExtraCosts?: number
  actualLabourCosts?: number
  actualRevenue?: number
  /** Plan 831: ad-hoc purchases (money: owner only) */
  purchases?: ClosingPurchase[]
  finishedAt?: number
  finishedBy?: string
}

/** Plan 518: one answer to a logistics checklist item. Written only through the events route (plan 519). */
export interface LogisticsAnswer {
  itemKey: string
  label?: string
  phase: 'intake' | 'site_visit'
  /** One of the nine built-in section keys or a business's own (plan 579). */
  section: string
  status: 'unchecked' | 'needed' | 'not_needed' | 'client_provides'
  quantity?: number
  text?: string
  payer?: 'client' | 'quoted' | 'chef' | 'ours'
  showToClient?: boolean
  at: number
  by: string
  byName: string
}

export interface ShoppingExtra {
  id: string
  name: string
  qtyText?: string
  note?: string
  at: number
  by: string
  byName: string
}
export interface EventShopping {
  taken?: { key: string; at: number; by: string; byName: string }[]
  extras?: ShoppingExtra[]
}

export interface SiteLogistics {
  answers: LogisticsAnswer[]
  /** Plan 579: questions hidden on this event only. */
  hiddenKeys?: string[]
  meetingAt?: string
  meetingWith?: string
  phaseDone?: { intake?: number; site_visit?: number }
  /** Plan 624: loading-list ticks; server-owned, written by `PUT /events/:id/loading`. */
  loaded?: { key: string; at: number; by: string; byName: string }[]
  /** Plan 853: what came back after the event; server-owned, written by `PUT /events/:id/returns`. */
  returns?: {
    key: string
    label: string
    planned: number
    returned: number
    missing: number
    broken: number
    lossCost?: number
    at: number
    by: string
    byName: string
  }[]
}

/** Plan 851: kinds of a day-schedule step. */
export type EventTimelineKey =
  'prep' | 'loading' | 'departure' | 'arrival' | 'setup' | 'serving' | 'teardown' | 'return' | 'custom'

/** Plan 851: one step of an event's day schedule (`time` is 24-hour `HH:MM`; a custom step has a `label`). */
export interface EventTimelineStep {
  _id: string
  key: EventTimelineKey
  label?: string
  time: string
  note?: string
}

export interface MenuEvent {
  _id: string
  name: string
  eventType: string
  eventDate?: string
  timeline?: EventTimelineStep[]
  startTime?: string
  serveTime?: string
  servingType: ServingType
  eventTypeSnapshot?: TypeSnapshot
  servingTypeSnapshot?: TypeSnapshot
  guestCount: number
  /** @deprecated legacy since plan 440, unused */
  piecesPerPerson?: number
  sections: MenuSection[]
  /** @deprecated legacy since plan 445: no longer written */
  financialTargets?: MenuFinancialTargets
  /** Plan 445 money fields (owner only) */
  pricePerGuest?: number
  extraCosts?: { amount: number; note?: string }
  /** Plan 830 (money: owner only): staff by role */
  labour?: LabourLine[]
  /** Plan 852 (money: owner only): who works the event */
  crew?: CrewMember[]
  targetsOverride?: { profitTargetPct?: number; safetyMarginPct?: number }
  /** Plan 445: derived on every save */
  pricing?: MenuPricingCache
  performanceTags?: MenuPerformanceTags
  cuisineTags?: string[]
  createdAt?: number
  updatedAt?: number
  createdFromTemplateId?: string
  /** Plan 764: the menu design this menu wears; missing = the business default */
  designId?: string
  /** Plan 764: printed on the menu */
  subtitle?: string
  bottomNote?: string
  /** Plan 764: the last exported file (server-owned) */
  latestExport?: { fileId: string; at: number; designId: string }
  /** Resolved equipment + venue context (contextual logistics) */
  logistics?: EventLogistics
  /** Plan 442: set and changed only by the server (`API.events`) */
  stage?: EventStage
  stageHistory?: EventStageEntry[]
  /** First move to deposit_paid or later; never changes */
  closedAt?: number
  notClosedAt?: number
  notClosedReason?: NotClosedReason
  notClosedText?: string
  /** Events that existed before stages ("ישן"); dashboards never count them */
  legacy?: boolean
  notes?: EventNote[]
  /** Plan 446 */
  planSnapshot?: PlanSnapshot
  closing?: EventClosing
  /** Plan 518: phone-intake and site-visit answers (server-owned) */
  siteLogistics?: SiteLogistics
  /** Plan 838: guests' dietary needs (server-owned) */
  dietaryNeeds?: DietaryNeed[]
  /** Plan 836: shopping-trip ticks and manual items (server-owned) */
  shopping?: EventShopping
  /** Plan 536: items moved to another supplier for this event only (owner-only). */
  supplierMoves?: SupplierMove[]
  /** Plan 514: the client record this event is for. clientName / clientPhone stay as a snapshot. */
  clientId?: string
  clientName?: string
  clientPhone?: string
  deposit?: { amount?: number; date?: string }
  /** Plan 835 (money field): payments on the event; a paid date means received. */
  payments?: EventPayment[]
}

export type EventPaymentMethod = 'cash' | 'transfer' | 'card' | 'bit' | 'paybox' | 'cheque' | 'other'

export interface EventPayment {
  _id: string
  amount: number
  dueDate?: string
  paidDate?: string
  method?: EventPaymentMethod
  note?: string
}
