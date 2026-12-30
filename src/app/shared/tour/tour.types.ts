import type { ModuleKey } from '@schemas/modules-pure'

/** One step of a guided tour, as written in the guide (`docs/app-guide`). */
export interface TourStep {
  /** The name in a `data-tour="…"`, or null for a box in the middle of the screen. */
  anchor: string | null
  title: string
  text: string
  side?: 'top' | 'bottom'
  /** Dropped for a staff user. */
  ownerOnly?: boolean
  /** Dropped when the business does not have this module. */
  module?: ModuleKey
}

/** One entry of `public/assets/data/tours.he.json`, written by `scripts/app-guide.mjs`. */
export interface TourDef {
  id: string
  /** The URL paths that have this tour, matched segment by segment; `:id` stands for any one segment. */
  routes: string[]
  /** `name=value` the URL must have. */
  query?: string
  /** The tour does not belong to the URL while it has this query parameter. */
  notWithQuery?: string
  /** The `data-tour` name of an element every role sees once the page is loaded. */
  readyAnchor: string
  steps: TourStep[]
}
