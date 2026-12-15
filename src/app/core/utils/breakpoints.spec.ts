import {
  DESKTOP_MAX,
  DESKTOP_QUERY,
  LARGE_QUERY,
  PHONE_MAX,
  PHONE_QUERY,
  PHONE_SMALL_MAX,
  PHONE_SMALL_QUERY,
  TABLET_DOWN_QUERY,
  TABLET_MAX,
  TABLET_QUERY
} from './breakpoints'

/** A breakpoint from src/styles.scss, which the test build loads: it exposes its Sass names as `--bp-*` on :root. */
function stylesPx(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(`--bp-${name}`).trim()
  const match = /^(\d+)px$/.exec(raw)
  if (!match) throw new Error(`--bp-${name} is not set by src/styles.scss (got "${raw}")`)
  return Number(match[1])
}

describe('breakpoints (plans 656, 874)', () => {
  it('holds the five steps: 389, 599, 1023, 1439 and from 1440', () => {
    expect([PHONE_SMALL_MAX, PHONE_MAX, TABLET_MAX, DESKTOP_MAX]).toEqual([389, 599, 1023, 1439])
    expect(window.matchMedia(DESKTOP_QUERY).media).toContain('1024px')
    expect(window.matchMedia(LARGE_QUERY).media).toContain('1440px')
  })

  it('equals the values read from src/styles.scss', () => {
    expect(stylesPx('phone-small-max')).toBe(PHONE_SMALL_MAX)
    expect(stylesPx('phone-max')).toBe(PHONE_MAX)
    expect(stylesPx('tablet-min')).toBe(PHONE_MAX + 1)
    expect(stylesPx('tablet-max')).toBe(TABLET_MAX)
    expect(stylesPx('desktop-min')).toBe(TABLET_MAX + 1)
    expect(stylesPx('desktop-max')).toBe(DESKTOP_MAX)
    expect(stylesPx('large-min')).toBe(DESKTOP_MAX + 1)
  })

  it('builds every query from the styles values', () => {
    const phoneMax = stylesPx('phone-max')
    const tabletMax = stylesPx('tablet-max')
    expect(PHONE_SMALL_QUERY).toBe(`(max-width: ${stylesPx('phone-small-max')}px)`)
    expect(PHONE_QUERY).toBe(`(max-width: ${phoneMax}px)`)
    expect(TABLET_QUERY).toBe(`(min-width: ${stylesPx('tablet-min')}px) and (max-width: ${tabletMax}px)`)
    expect(TABLET_DOWN_QUERY).toBe(`(max-width: ${tabletMax}px)`)
    expect(DESKTOP_QUERY).toBe(`(min-width: ${stylesPx('desktop-min')}px)`)
    expect(LARGE_QUERY).toBe(`(min-width: ${stylesPx('large-min')}px)`)
  })
})
