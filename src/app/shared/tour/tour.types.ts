/** Plan 1031: one step of a guided tour. */
export interface TourStep {
  /** A `[data-tour="…"]` selector, or null for a box in the middle of the screen. */
  anchor: string | null
  titleKey: string
  textKey: string
  side?: 'top' | 'bottom'
  /** Dropped for a staff user. */
  ownerOnly?: boolean
}

export interface TourDef {
  id: string
  /** The URL path that has this tour: equal to it, or followed by `/`. */
  route: string
  /** An element every role sees once the page is loaded. */
  readyAnchor: string
  /** The tour does not belong to the URL while it has this query parameter. */
  notWithQuery?: string
  /**
   * For a step drawn from data that arrives after the readyAnchor: run in an injection context, it returns a check
   * that is true once that data is in. An auto-start waits for it.
   */
  watchData?: () => () => boolean
  steps: TourStep[]
}
