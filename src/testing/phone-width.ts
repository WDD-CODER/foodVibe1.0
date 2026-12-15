import { PHONE_QUERY } from '@utils/breakpoints'

/**
 * Makes the phone media query (`PHONE_QUERY`, also inside the tooltip's tap query) match for the current spec, whatever
 * the width of the Karma frame. Plan 874 narrowed the phone to ≤599px; the Karma frame is wider than that and narrower
 * than the old 767px, so specs written against the phone layout (tap tooltips, fallen columns) need to say so.
 * Other queries go to what `matchMedia` did before (the real one, or an existing spy's fake).
 */
export function stubPhoneWidth(): void {
  const toPhone = (query: string) => query.split(PHONE_QUERY).join('(min-width: 0px)')
  const current = window.matchMedia
  if (jasmine.isSpy(current)) {
    const strategy = (current as jasmine.Spy).and as unknown as { plan?: (q: string) => MediaQueryList }
    const previous =
      strategy.plan?.bind(strategy) ??
      (current as unknown as { and: { getOriginal: () => typeof window.matchMedia } }).and.getOriginal().bind(window)
    ;(current as jasmine.Spy).and.callFake((query: string) => previous(toPhone(query)))
    return
  }
  const real = current.bind(window)
  spyOn(window, 'matchMedia').and.callFake((query: string) => real(toPhone(query)))
}
