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

/** Plan 798: the kind of business. Stored only; it never grants or removes a module by itself. */
export const BUSINESS_KINDS = ['private_chef', 'catering', 'restaurant', 'combined'] as const
export type BusinessKind = (typeof BUSINESS_KINDS)[number]

const KIND_BASE: Record<Exclude<BusinessKind, 'combined'>, readonly ModuleKey[]> = {
  private_chef: ['events', 'event_logistics', 'frontdesk', 'ai_create'],
  catering: ['events', 'event_logistics', 'frontdesk', 'ai_create', 'menu_design', 'monthly_plan'],
  restaurant: ['frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan']
}

/** The modules each kind starts with (`consultant_diag` is never in a list; `combined` is the union in MODULE_KEYS order). */
export const MODULES_OF_KIND: Record<BusinessKind, readonly ModuleKey[]> = {
  ...KIND_BASE,
  combined: MODULE_KEYS.filter(key => Object.values(KIND_BASE).some(list => list.includes(key)))
}

export function modulesForKind(kind: BusinessKind): ModuleKey[] {
  return [...MODULES_OF_KIND[kind]]
}

/** The stored kind when it is one of the four, else null. */
export function businessKindOf(business: { businessKind?: unknown } | null | undefined): BusinessKind | null {
  const kind = business?.businessKind
  return typeof kind === 'string' && (BUSINESS_KINDS as readonly string[]).includes(kind) ? (kind as BusinessKind) : null
}

export function hasModule(business: { modules?: readonly string[] | null } | null | undefined, key: ModuleKey): boolean {
  return modulesOf(business).includes(key)
}

/** The generic API gates a type by this table (any one key of a list is enough). */
export const MODULE_OF_TYPE: Record<string, readonly ModuleKey[]> = {
  menuEvents: ['events'],
  eventTemplates: ['events'],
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
