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

describe('placeInViewport align (plan 781)', () => {
  const viewport = { width: 400, height: 800 }
  const panel = { width: 100, height: 50 }
  const anchor = { top: 400, bottom: 420, left: 150, width: 60 }

  it('start lines up the left edges in LTR and the right edges in RTL', () => {
    expect(placeInViewport({ anchor, panel, viewport, align: 'start' }).left).toBe(150)
    expect(placeInViewport({ anchor, panel, viewport, align: 'start', dir: 'rtl' }).left).toBe(150 + 60 - 100)
  })

  it('end lines up the right edges in LTR and the left edges in RTL', () => {
    expect(placeInViewport({ anchor, panel, viewport, align: 'end' }).left).toBe(150 + 60 - 100)
    expect(placeInViewport({ anchor, panel, viewport, align: 'end', dir: 'rtl' }).left).toBe(150)
  })

  it('the viewport clamp still applies after the edge alignment', () => {
    const atRight = { top: 400, bottom: 420, left: 360, width: 30 }
    expect(placeInViewport({ anchor: atRight, panel, viewport, align: 'start' }).left).toBe(400 - 8 - 100)
    const atLeft = { top: 400, bottom: 420, left: 2, width: 30 }
    expect(placeInViewport({ anchor: atLeft, panel, viewport, align: 'start', dir: 'rtl' }).left).toBe(8)
  })

  it('centre stays the default', () => {
    expect(placeInViewport({ anchor, panel, viewport }).left).toBe(150 + 30 - 50)
  })
})

describe('revealBelow (plan 781)', () => {
  let root: HTMLElement

  /** A div with an inline style and children. */
  const div = (style: string, ...children: HTMLElement[]): HTMLElement => {
    const el = document.createElement('div')
    el.setAttribute('style', style)
    el.append(...children)
    return el
  }

  /** A fixed 300 px scrolling box at the window's top; a 30 px field at 150 px with a list of `listHeight` under it. */
  function build(listHeight: number, after = 500): { box: HTMLElement; panel: HTMLElement; list: HTMLElement } {
    const list = div(`height: ${listHeight}px; overflow-y: auto`)
    const panel = div('position: absolute; top: 100%; inset-inline: 0', list)
    const box = div(
      'position: fixed; top: 0; left: 0; width: 200px; height: 300px; overflow-y: auto',
      div('height: 150px'),
      div('position: relative; height: 30px', panel),
      div(`height: ${after}px`)
    )
    root = div('', box)
    document.body.appendChild(root)
    return { box, panel, list }
  }

  afterEach(() => root?.remove())

  it('a list 100 px below the scrolling box scrolls it by 108 px (the missing part and the margin)', () => {
    const { box, panel, list } = build(220)
    const scroll = spyOn(box, 'scrollTo')
    revealBelow(panel, list)
    expect(scroll).toHaveBeenCalledTimes(1)
    expect((scroll.calls.mostRecent().args[0] as ScrollToOptions).top).toBe(108)
    expect(list.style.maxBlockSize).toBe('')
  })

  it('a second reveal while the first scroll is still under way does not scroll further', () => {
    const { box, panel, list } = build(220)
    const scroll = spyOn(box, 'scrollTo')
    revealBelow(panel)
    revealBelow(list)
    expect(scroll).toHaveBeenCalledTimes(1)
    expect((scroll.calls.mostRecent().args[0] as ScrollToOptions).top).toBe(108)
  })

  it('a box already at its end caps the list to the room left instead', () => {
    const { box, panel, list } = build(220)
    Object.defineProperty(box, 'scrollHeight', { value: 350, configurable: true })
    Object.defineProperty(box, 'scrollTop', { value: 50, configurable: true })
    const scroll = spyOn(box, 'scrollTo')
    revealBelow(panel, list)
    expect(scroll).not.toHaveBeenCalled()
    expect(list.style.maxBlockSize).toBe('120px')
  })

  it('never scrolls the list top out of the box; caps what still does not fit, never under 80 px', () => {
    const { box, panel, list } = build(400)
    const scroll = spyOn(box, 'scrollTo')
    revealBelow(panel, list)
    // The list top sits at 180 px: the box may scroll 172 px before it leaves the top margin.
    expect((scroll.calls.mostRecent().args[0] as ScrollToOptions).top).toBe(172)
    expect(list.style.maxBlockSize).toBe(`${400 - (580 - 172 - 300)}px`)
  })

  it('a list that already shows scrolls nothing', () => {
    const { box, panel, list } = build(100)
    const scroll = spyOn(box, 'scrollTo')
    revealBelow(panel, list)
    expect(scroll).not.toHaveBeenCalled()
    expect(list.style.maxBlockSize).toBe('')
  })

  it('a list inside a fixed popup whose body does not scroll yet is left to the popup (it grows and re-places)', () => {
    const list = div('height: 140px')
    const panel = div('', list)
    root = div(
      `position: fixed; top: ${window.innerHeight - 60}px; left: 0; width: 200px`,
      div('overflow-y: auto', div('height: 30px'), panel)
    )
    document.body.appendChild(root)
    const page = (document.scrollingElement ?? document.documentElement) as HTMLElement
    const scroll = spyOn(page, 'scrollTo')
    revealBelow(panel, list)
    expect(scroll).not.toHaveBeenCalled()
    expect(list.style.maxBlockSize).toBe('')
  })
})

describe('followAnchor (plan 781)', () => {
  let anchor: HTMLElement
  let panel: HTMLElement

  beforeEach(() => {
    anchor = document.createElement('button')
    anchor.setAttribute('style', 'position: fixed; top: 100px; left: 200px; width: 80px; height: 30px')
    panel = document.createElement('div')
    panel.setAttribute('style', 'position: fixed; width: 120px; height: 50px')
    document.body.append(anchor, panel)
  })

  afterEach(() => {
    anchor.remove()
    panel.remove()
  })

  it('places the panel under its anchor, lined up with its end edge, and follows it on scroll until stopped', () => {
    const stop = followAnchor(anchor, panel, { prefer: 'below', align: 'end' })
    expect(panel.style.top).toBe(`${130 + 8}px`)
    expect(panel.style.left).toBe(`${200 + 80 - 120}px`)

    anchor.style.top = '150px'
    window.dispatchEvent(new Event('scroll'))
    expect(panel.style.top).toBe(`${180 + 8}px`)

    stop()
    anchor.style.top = '200px'
    window.dispatchEvent(new Event('scroll'))
    expect(panel.style.top).toBe(`${180 + 8}px`)
  })
})
