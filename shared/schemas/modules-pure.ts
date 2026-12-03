/** Plan 620: the module helpers without zod, so the browser's first bundle does not pull the validation library. */

/**
 * Plan 615 (C-MODULES): the modules a business may have switched on. Plan 662 (C-REGISTRY-R) added `tables`; plans 724 and 727
 * added `dish_analysis` and `monthly_plan`, plan 764 added `menu_design` (all three off by default).
 */
export const MODULE_KEYS = ['events', 'event_logistics', 'frontdesk', 'ai_create', 'consultant_diag', 'dish_analysis', 'monthly_plan', 'menu_design', 'tables'] as const
export type ModuleKey = (typeof MODULE_KEYS)[number]

/** What a business that has no stored `modules` list gets. */
export const DEFAULT_MODULES: readonly ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create']

/**
 * The modules a business has: the stored list (known keys, no repeats, in MODULE_KEYS order) or the defaults.
 * `event_logistics` lives on an event, so it is dropped when `events` is not in the list. `tables` (plan 662) lives
 * on the front desk, so it is dropped when `frontdesk` is not in the list.
 */
export function modulesOf(business: { modules?: readonly string[] | null } | null | undefined): ModuleKey[] {
  const stored = business?.modules
  if (!Array.isArray(stored)) return [...DEFAULT_MODULES]
  const kept = MODULE_KEYS.filter(key => stored.includes(key))
  const withEvents = kept.includes('events') ? kept : kept.filter(key => key !== 'event_logistics')
  return withEvents.includes('frontdesk') ? withEvents : withEvents.filter(key => key !== 'tables')
}

export function hasModule(business: { modules?: readonly string[] | null } | null | undefined, key: ModuleKey): boolean {
  return modulesOf(business).includes(key)
}

/** The generic API gates a type by this table (any one key of a list is enough). */
export const MODULE_OF_TYPE: Record<string, readonly ModuleKey[]> = {
  menuEvents: ['events'],
  menuDesigns: ['menu_design'],
  venues: ['events'],
  requests: ['frontdesk'],
  bookings: ['frontdesk'],
  frontDeskProfiles: ['frontdesk'],
  knowledgeItems: ['frontdesk'],
  clients: ['events', 'frontdesk'],
  // Plan 662 (C-REGISTRY-R): the Restaurant program's two readable types.
  floorPlans: ['tables'],
  waitlistEntries: ['tables'],
  // Plan 724: the dish analysis store.
  menuDishes: ['dish_analysis'],
  dishSalesMonths: ['dish_analysis'],
  dishSalesAliases: ['dish_analysis']
}

/** Plan 798 (P-07): the type of a business. Stored only; it never grants or removes modules by itself. */
export const BUSINESS_KINDS = ['private_chef', 'catering', 'restaurant', 'combined'] as const
export type BusinessKind = (typeof BUSINESS_KINDS)[number]

const PRIVATE_CHEF_MODULES: readonly ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create']
const CATERING_MODULES: readonly ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create', 'monthly_plan', 'menu_design']
const RESTAURANT_MODULES: readonly ModuleKey[] = ['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan']

/**
 * Plan 798: the module set each business type fits (confirmed by the Human, 2026-12-02), in MODULE_KEYS order.
 * `combined` is the union of the other three; no type holds `consultant_diag`.
 */
export const MODULES_OF_KIND: Record<BusinessKind, readonly ModuleKey[]> = {
  private_chef: MODULE_KEYS.filter(key => PRIVATE_CHEF_MODULES.includes(key)),
  catering: MODULE_KEYS.filter(key => CATERING_MODULES.includes(key)),
  restaurant: MODULE_KEYS.filter(key => RESTAURANT_MODULES.includes(key)),
  combined: MODULE_KEYS.filter(key => [PRIVATE_CHEF_MODULES, CATERING_MODULES, RESTAURANT_MODULES].some(list => list.includes(key)))
}

function isBusinessKind(value: unknown): value is BusinessKind {
  return typeof value === 'string' && (BUSINESS_KINDS as readonly string[]).includes(value)
}

/** The modules a business type fits (a copy); an empty list for an unknown or missing type. */
export function modulesForKind(kind: string | null | undefined): ModuleKey[] {
  return isBusinessKind(kind) ? [...MODULES_OF_KIND[kind]] : []
}

/** The stored type of a business when it is one of the four, else `null` (not chosen). */
export function businessKindOf(business: { businessKind?: string | null } | null | undefined): BusinessKind | null {
  const stored = business?.businessKind
  return isBusinessKind(stored) ? stored : null
}
