/**
 * The one breakpoint set (default `one-breakpoint-set`, plans 656 and 874), five steps: small phone up to 389px,
 * phone 390–599px, tablet 600–1023px, desktop 1024–1439px, large screen from 1440px. The same values are the Sass
 * names at the top of src/styles.scss and in src/app/core/styles/_breakpoints.scss; breakpoints.spec.ts and
 * scripts/test/breakpoints-no-literals.test.mjs keep them equal. No other `.ts` file under src/app types a media width.
 */
export const PHONE_SMALL_MAX = 389
export const PHONE_MAX = 599
export const TABLET_MAX = 1023
export const DESKTOP_MAX = 1439

/** Small phone: up to 389px, the narrow step inside the phone range. */
export const PHONE_SMALL_QUERY = `(max-width: ${PHONE_SMALL_MAX}px)`
/** Phone (small phones included): up to 599px. */
export const PHONE_QUERY = `(max-width: ${PHONE_MAX}px)`
/** Tablet only: 600–1023px. */
export const TABLET_QUERY = `(min-width: ${PHONE_MAX + 1}px) and (max-width: ${TABLET_MAX}px)`
/** Phone and tablet (below desktop): up to 1023px. */
export const TABLET_DOWN_QUERY = `(max-width: ${TABLET_MAX}px)`
/** Desktop (large screens included): from 1024px. */
export const DESKTOP_QUERY = `(min-width: ${TABLET_MAX + 1}px)`
/** Large screen: from 1440px. */
export const LARGE_QUERY = `(min-width: ${DESKTOP_MAX + 1}px)`
