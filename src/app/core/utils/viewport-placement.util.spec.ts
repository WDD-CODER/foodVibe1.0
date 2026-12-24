import { followAnchor, placeInViewport, PlacementInput, revealBelow } from './viewport-placement.util'

describe('placeInViewport', () => {
  const viewport = { width: 400, height: 800 }
  const panel = { width: 200, height: 100 }
  const anchorAt = (top: number, left: number, size = 20): PlacementInput['anchor'] => ({
    top,
    bottom: top + size,
    left,
    width: size
  })

  it('prefers above when it fits', () => {
    const r = placeInViewport({ anchor: anchorAt(400, 190), panel, viewport })
    expect(r.below).toBeFalse()
    expect(r.top).toBe(400 - 8 - 100)
    expect(r.maxHeight).toBeNull()
  })

  it('flips below when above cannot fit and below is roomier', () => {
    const r = placeInViewport({ anchor: anchorAt(40, 190), panel, viewport })
    expect(r.below).toBeTrue()
    expect(r.top).toBe(60 + 8)
  })

  it('stays above when neither side fits but above is roomier', () => {
    const r = placeInViewport({ anchor: anchorAt(700, 190), panel: { width: 200, height: 750 }, viewport })
    expect(r.below).toBeFalse()
  })

  it('honours a below preference and flips above only when below cannot fit', () => {
    expect(placeInViewport({ anchor: anchorAt(100, 190), panel, viewport, prefer: 'below' }).below).toBeTrue()
    expect(placeInViewport({ anchor: anchorAt(740, 190), panel, viewport, prefer: 'below' }).below).toBeFalse()
  })

  it('clamps to the left edge', () => {
    const r = placeInViewport({ anchor: anchorAt(400, 0), panel, viewport })
    expect(r.left).toBe(8)
  })

  it('clamps to the right edge', () => {
    const r = placeInViewport({ anchor: anchorAt(400, 380), panel, viewport })
    expect(r.left).toBe(400 - 8 - 200)
  })

  it('a panel wider than half the viewport stays whole at either edge (plan 747)', () => {
    const wide = { width: 260, height: 60 }
    const atLeft = placeInViewport({ anchor: anchorAt(400, 0), panel: wide, viewport })
    expect(atLeft.left).toBe(8)
    const atRight = placeInViewport({ anchor: anchorAt(400, 385), panel: wide, viewport })
    expect(atRight.left + wide.width).toBeLessThanOrEqual(400 - 8)
    expect(atRight.left).toBeGreaterThanOrEqual(8)
  })

  it('clamps to the top and bottom edges', () => {
    const top = placeInViewport({
      anchor: anchorAt(0, 190),
      panel: { width: 200, height: 100 },
      viewport: { width: 400, height: 120 }
    })
    expect(top.top).toBeGreaterThanOrEqual(8)
    expect(top.top + 80).toBeLessThanOrEqual(120 - 8 + 0.0001)
  })

  it('caps the height of a tall panel to the room it has', () => {
    const r = placeInViewport({ anchor: anchorAt(300, 190), panel: { width: 200, height: 2000 }, viewport })
    expect(r.maxHeight).not.toBeNull()
    expect(r.maxHeight as number).toBeLessThan(2000)
    expect(r.top).toBeGreaterThanOrEqual(8)
    expect(r.top + (r.maxHeight as number)).toBeLessThanOrEqual(800 - 8)
  })

  it('never squeezes below the minimum height', () => {
    const r = placeInViewport({
      anchor: anchorAt(30, 190),
      panel: { width: 200, height: 500 },
      viewport: { width: 400, height: 90 }
    })
    expect(r.maxHeight).toBe(80)
  })

  it('returns the anchor centre, and copes with a zero-size anchor', () => {
    expect(placeInViewport({ anchor: anchorAt(400, 100, 40), panel, viewport }).anchorCenterX).toBe(120)
    const zero = placeInViewport({ anchor: { top: 0, bottom: 0, left: 0, width: 0 }, panel, viewport })
    expect(zero.left).toBe(8)
    expect(zero.anchorCenterX).toBe(0)
    expect(Number.isFinite(zero.top)).toBeTrue()
  })
})

describe('placeInViewport — align (plan 781)', () => {
  const viewport = { width: 400, height: 800 }
  const anchor = { top: 400, bottom: 420, left: 150, width: 40 }
  const leftOf = (extra: Partial<PlacementInput>): number =>
    placeInViewport({ anchor, panel: { width: 120, height: 100 }, viewport, ...extra }).left

  it('start puts the inline-start edge on the anchor inline-start edge, in both directions', () => {
    expect(leftOf({ align: 'start' })).toBe(150)
    expect(leftOf({ align: 'start', dir: 'ltr' })).toBe(150)
    expect(leftOf({ align: 'start', dir: 'rtl' })).toBe(150 + 40 - 120)
  })

  it('end puts the inline-end edge on the anchor inline-end edge, in both directions', () => {
    expect(leftOf({ align: 'end', dir: 'ltr' })).toBe(150 + 40 - 120)
    expect(leftOf({ align: 'end', dir: 'rtl' })).toBe(150)
  })

  it('centre is the default, whatever the direction', () => {
    expect(leftOf({})).toBe(170 - 60)
    expect(leftOf({ align: 'center', dir: 'rtl' })).toBe(170 - 60)
  })

  it('an aligned panel is still clamped inside the viewport', () => {
    const wide = { width: 200, height: 100 }
    const nearRight = { ...anchor, left: 360 }
    expect(placeInViewport({ anchor: nearRight, panel: wide, viewport, align: 'start' }).left).toBe(400 - 8 - 200)
    const nearLeft = { ...anchor, left: 0 }
    expect(placeInViewport({ anchor: nearLeft, panel: wide, viewport, align: 'start', dir: 'rtl' }).left).toBe(8)
  })
})

describe('revealBelow (plan 781)', () => {
  let box: HTMLElement | null = null

  afterEach(() => {
    box?.remove()
    box = null
    document.documentElement.style.removeProperty('--bottom-bar-h')
    window.scrollTo(0, 0)
  })

  function div(style: string, className = '', ...children: HTMLElement[]): HTMLElement {
    const el = document.createElement('div')
    el.style.cssText = style
    el.className = className
    el.append(...children)
    return el
  }

  function mount(style: string, ...children: HTMLElement[]): HTMLElement {
    box = div(style, '', ...children)
    document.body.appendChild(box)
    return box
  }

  const panelIn = (root: HTMLElement): HTMLElement => root.querySelector('.panel') as HTMLElement
  const windowBottom = (): number => document.documentElement.clientHeight

  /** A 200px scroll area whose panel ends `overflow` px under the area's visible bottom. */
  const scroller = (overflow: number): HTMLElement =>
    mount(
      'position: fixed; inset-block-start: 0; inset-inline-start: 0; block-size: 200px; inline-size: 300px; overflow-y: auto; scroll-behavior: auto',
      div(
        'position: relative; block-size: 100px',
        '',
        div(`position: absolute; top: 100px; block-size: ${100 + overflow}px; inline-size: 100px`, 'panel')
      )
    )

  const reducedMotion = (reduce: boolean): void => {
    spyOn(window, 'matchMedia').and.returnValue({ matches: reduce } as MediaQueryList)
  }

  it('shows a list that ends its container flush with the bottom, without capping it over the margin', () => {
    reducedMotion(true)
    const area = scroller(100)
    revealBelow(panelIn(area))
    expect(area.scrollTop).toBe(100)
    expect(panelIn(area).getBoundingClientRect().bottom).toBeLessThanOrEqual(area.getBoundingClientRect().bottom)
    expect(panelIn(area).style.maxBlockSize).toBe('')
  })

  it('scrolls smoothly unless reduced motion is asked for', () => {
    reducedMotion(false)
    const area = scroller(100)
    const scrollBy = spyOn(area, 'scrollBy')
    revealBelow(panelIn(area))
    // The area can only scroll as far as its content: the 100px the list hangs under the box.
    expect(scrollBy.calls.mostRecent().args as unknown[]).toEqual([{ top: 100, behavior: 'smooth' }])
  })

  it('scrolls a list 100px under the visible bottom by 108px when the container has room', () => {
    reducedMotion(true)
    const area = scroller(100)
    area.appendChild(div('block-size: 300px'))
    revealBelow(panelIn(area))
    expect(area.scrollTop).toBe(108)
    expect(panelIn(area).style.maxBlockSize).toBe('')
  })

  it('scrolls nothing when the whole panel already shows', () => {
    const area = scroller(-20)
    area.appendChild(div('block-size: 300px'))
    const scrollBy = spyOn(area, 'scrollBy')
    revealBelow(panelIn(area))
    expect(scrollBy).not.toHaveBeenCalled()
    expect(panelIn(area).style.maxBlockSize).toBe('')
  })

  it('caps the list when its container is already at its end', () => {
    reducedMotion(true)
    // The container reaches 50px past the window's bottom and has nothing left to scroll.
    const area = mount(
      'position: fixed; inset-inline-start: 0; block-size: 250px; inline-size: 300px; overflow-y: auto; scroll-behavior: auto',
      div('block-size: 100px'),
      div('', 'panel', div('block-size: 200px', 'list'))
    )
    area.style.top = `${windowBottom() - 200}px`
    area.scrollTop = area.scrollHeight
    const list = area.querySelector('.list') as HTMLElement
    revealBelow(panelIn(area), list)
    // The panel ends at the container's bottom, 50px under the window, plus the 8px margin.
    expect(list.style.maxBlockSize).toBe('142px')
  })

  it('caps the list, never below 80px, when nothing scrolls (a fixed box)', () => {
    const fixed = mount('position: fixed; inset-inline-start: 0', div('block-size: 200px', 'panel'))
    fixed.style.top = `${windowBottom() - 40}px`
    const scrollBy = spyOn(document.scrollingElement as Element, 'scrollBy')
    revealBelow(panelIn(fixed))
    expect(scrollBy).not.toHaveBeenCalled()
    expect(panelIn(fixed).style.maxBlockSize).toBe('80px')
  })

  it('scrolls the page when no scroll area is around it, far enough to clear the bottom bar', () => {
    // Plan 807: start from an unscrolled page, whatever an earlier spec (random order) left behind.
    document.scrollingElement!.scrollTop = 0
    const page = mount('position: relative; block-size: 3000px', div('position: absolute; block-size: 100px', 'panel'))
    const panel = panelIn(page)
    panel.style.top = `${windowBottom()}px`
    document.documentElement.style.setProperty('--bottom-bar-h', '56px')
    const scrollBy = spyOn(document.scrollingElement as Element, 'scrollBy')
    const missing = panel.getBoundingClientRect().bottom + 8 - (windowBottom() - 56)
    revealBelow(panel)
    const asked = (scrollBy.calls.mostRecent().args as unknown as ScrollToOptions[])[0]
    expect(asked.top).toBeCloseTo(missing, 0)
  })
})

describe('revealBelow bottom bar (plan 1000)', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--bottom-bar-h')
    document.documentElement.style.removeProperty('--page-end-bar')
    window.scrollTo(0, 0)
  })

  it('still reads --bottom-bar-h, whatever --page-end-bar is', () => {
    document.scrollingElement!.scrollTop = 0
    const windowBottom = document.documentElement.clientHeight
    const page = document.body.appendChild(document.createElement('div'))
    page.style.cssText = 'position: relative; block-size: 3000px'
    const panel = page.appendChild(document.createElement('div'))
    panel.style.cssText = `position: absolute; block-size: 100px; top: ${windowBottom}px`
    document.documentElement.style.setProperty('--bottom-bar-h', '56px')
    document.documentElement.style.setProperty('--page-end-bar', '24px')
    const scrollBy = spyOn(document.scrollingElement as Element, 'scrollBy')
    const missing = panel.getBoundingClientRect().bottom + 8 - (windowBottom - 56)
    revealBelow(panel)
    page.remove()
    const asked = (scrollBy.calls.mostRecent().args as unknown as ScrollToOptions[])[0]
    expect(asked.top).toBeCloseTo(missing, 0)
  })
})

describe('followAnchor (plan 781)', () => {
  let anchor: HTMLElement
  let panel: HTMLElement

  beforeEach(() => {
    anchor = document.createElement('div')
    anchor.style.cssText = 'position: fixed; top: 20px; left: 100px; width: 40px; height: 20px'
    panel = document.createElement('div')
    panel.style.cssText = 'position: fixed; width: 120px; height: 60px; overflow: auto'
    document.body.append(anchor, panel)
  })

  afterEach(() => {
    anchor.remove()
    panel.remove()
  })

  it('places the panel beside the anchor and again on scroll and resize, until stopped', () => {
    const stop = followAnchor(anchor, panel, { prefer: 'below', align: 'start' })
    expect(panel.style.top).toBe('48px')
    expect(panel.style.left).toBe('100px')

    anchor.style.top = '30px'
    document.dispatchEvent(new Event('scroll'))
    expect(panel.style.top).toBe('58px')

    anchor.style.left = '110px'
    window.dispatchEvent(new Event('resize'))
    expect(panel.style.left).toBe('110px')

    stop()
    anchor.style.top = '90px'
    document.dispatchEvent(new Event('scroll'))
    expect(panel.style.top).toBe('58px')
  })

  it('reads the anchor direction: start is its right edge in RTL', () => {
    anchor.dir = 'rtl'
    anchor.style.left = '200px'
    const stop = followAnchor(anchor, panel, { prefer: 'below', align: 'start' })
    expect(panel.style.left).toBe('120px')
    stop()
  })

  it('caps a panel taller than the room it has, and keeps the cap on a re-place', () => {
    panel.style.height = '3000px'
    const stop = followAnchor(anchor, panel, { prefer: 'below' })
    const capped = panel.style.maxBlockSize
    // Room below the anchor (bottom 40px), less the 8px margin and the 8px gap.
    expect(capped).toBe(`${document.documentElement.clientHeight - 40 - 16}px`)
    window.dispatchEvent(new Event('resize'))
    expect(panel.style.maxBlockSize).toBe(capped)
    stop()
  })
})
