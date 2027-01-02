import type { ModuleKey } from '@schemas/modules-pure'

// Plan 1058: the jobs the assistant's panel starts with, by the open page and by what the member may do. Pure.

export type StarterRole = 'owner' | 'consultant' | 'staff'

export interface StarterContext {
  /** The address of the open page. */
  route: string
  role: StarterRole | undefined
  /** The modules the business has. */
  modules: readonly ModuleKey[]
}

export interface StarterJob {
  icon: string
  /** A job stands in the list only when an eval case of its own shows the assistant does it today. */
  evalCase: string
  module?: ModuleKey
  /** For the owner and the consultant only: money and suppliers. */
  managersOnly?: true
}

/** The jobs by their dictionary key: the key's text is what is shown and what is sent. */
export const STARTER_JOBS = {
  op_start_waste_event: { icon: 'trash-2', evalCase: 'waste-last-event-percent', module: 'events' },
  op_start_waste_log: { icon: 'trash-2', evalCase: 'waste-missing-facts' },
  op_start_short_stock: { icon: 'package', evalCase: 'under-minimum' },
  op_start_last_event: { icon: 'calendar', evalCase: 'last-event', module: 'events' },
  op_start_event_supply: { icon: 'truck', evalCase: 'event-ordered-and-received', module: 'events' },
  op_start_price: { icon: 'history', evalCase: 'price-of-a-product', managersOnly: true },
  op_start_new_supplier: { icon: 'plus', evalCase: 'supplier-create-name-only', managersOnly: true },
  op_start_count_suppliers: { icon: 'truck', evalCase: 'count-suppliers' },
  op_start_numbers: { icon: 'layout-dashboard', evalCase: 'dashboard-numbers' }
} as const satisfies Record<string, StarterJob>

export type StarterKey = keyof typeof STARTER_JOBS

const MAX_STARTERS = 4

/** The jobs of a page, first match first. */
const PAGE_JOBS: readonly (readonly [RegExp, readonly StarterKey[]])[] = [
  [/^\/inventory\/(?:edit|price-history)\/[^/]+$/, ['op_start_price', 'op_start_short_stock', 'op_start_waste_log']],
  [/^\/inventory\/waste$/, ['op_start_waste_event', 'op_start_waste_log', 'op_start_short_stock']],
  [/^\/inventory(?:\/|$)/, ['op_start_short_stock', 'op_start_waste_log']],
  [/^\/suppliers(?:\/|$)/, ['op_start_new_supplier', 'op_start_count_suppliers', 'op_start_short_stock']],
  [
    /^\/(?:menu-library|menu-intelligence|events-calendar|day-schedule|daily-prep|prep-sheets)(?:\/|$)/,
    ['op_start_last_event', 'op_start_event_supply', 'op_start_waste_event']
  ]
]

/** For every page, after its own. */
const GENERAL_JOBS: readonly StarterKey[] = [
  'op_start_waste_event',
  'op_start_short_stock',
  'op_start_last_event',
  'op_start_waste_log',
  'op_start_numbers',
  'op_start_new_supplier'
]

/** At most four jobs: the page's first, then general ones, never one this member may not do. */
export function starterKeysFor({ route, role, modules }: StarterContext): StarterKey[] {
  const path = route.split(/[?#]/)[0]
  const own = PAGE_JOBS.find(([pattern]) => pattern.test(path))?.[1] ?? []
  const isManager = role === 'owner' || role === 'consultant'
  return [...new Set([...own, ...GENERAL_JOBS])]
    .filter((key) => {
      const job: StarterJob = STARTER_JOBS[key]
      return (!job.module || modules.includes(job.module)) && (!job.managersOnly || isManager)
    })
    .slice(0, MAX_STARTERS)
}
