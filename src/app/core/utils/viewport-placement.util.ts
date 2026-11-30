/** Gap between the anchor and the panel, and the breathing room kept against every viewport edge. */
export const PLACEMENT_GAP_PX = 8
export const PLACEMENT_MARGIN_PX = 8
/** Smallest height a panel is squeezed to before it stops shrinking. */
export const PLACEMENT_MIN_HEIGHT_PX = 80

export interface PlacementAnchor {
  top: number
  bottom: number
  left: number
  width: number
}

export interface PlacementInput {
  /** The element the panel points at, in viewport coordinates (`getBoundingClientRect`). */
  anchor: PlacementAnchor
  /** The panel's natural size (its full height, even when its content is scrolled). */
  panel: { width: number; height: number }
  viewport: { width: number; height: number }
  /** Side tried first; the panel flips only when that side cannot fit and the other is roomier. */
  prefer?: 'above' | 'below'
  /**
   * Which anchor edge the panel lines up with: `'center'` (default) centres it on the anchor; `'start'` puts the
   * panel's inline-start edge on the anchor's inline-start edge (its right edge in RTL); `'end'` the other edge.
   * The viewport clamp applies after.
   */
  align?: 'center' | 'start' | 'end'
  /** Writing direction of the anchor, for `align`; default `'ltr'`. */
  dir?: 'ltr' | 'rtl'
}

export interface PlacementResult {
  top: number
  left: number
  /** True when the panel sits under the anchor. */
  below: boolean
  /** Set when the panel is taller than the room it has; null when it fits as is. */
  maxHeight: number | null
  /** Horizontal centre of the anchor, in viewport coordinates (for an arrow that keeps pointing at it). */
  anchorCenterX: number
}

/**
 * Where a floating panel goes so it stays fully inside the viewport. Pure: flips above/below from the
 * measured height, caps the height when neither side fits, then clamps top and left to the viewport.
 */
export function placeInViewport(input: PlacementInput): PlacementResult {
  const { anchor, panel, viewport, prefer = 'above', align = 'center', dir = 'ltr' } = input
  const roomAbove = anchor.top - PLACEMENT_MARGIN_PX
  const roomBelow = viewport.height - anchor.bottom - PLACEMENT_MARGIN_PX
  const needed = panel.height + PLACEMENT_GAP_PX

  const below =
    prefer === 'above' ? roomAbove < needed && roomBelow > roomAbove : !(roomBelow < needed && roomAbove > roomBelow)

  const room = Math.max(PLACEMENT_MIN_HEIGHT_PX, Math.floor((below ? roomBelow : roomAbove) - PLACEMENT_GAP_PX))
  const height = Math.min(panel.height, room)

  const wantedTop = below ? anchor.bottom + PLACEMENT_GAP_PX : anchor.top - PLACEMENT_GAP_PX - height
  const top = Math.max(PLACEMENT_MARGIN_PX, Math.min(viewport.height - PLACEMENT_MARGIN_PX - height, wantedTop))

  const anchorCenterX = anchor.left + anchor.width / 2
  // 'start' in LTR and 'end' in RTL both mean the anchor's left edge.
  const onLeftEdge = (align === 'start') === (dir === 'ltr')
  const edgeLeft = onLeftEdge ? anchor.left : anchor.left + anchor.width - panel.width
  const wantedLeft = align === 'center' ? anchorCenterX - panel.width / 2 : edgeLeft
  const left = Math.max(PLACEMENT_MARGIN_PX, Math.min(viewport.width - PLACEMENT_MARGIN_PX - panel.width, wantedLeft))

  return { top, left, below, maxHeight: height < panel.height ? height : null, anchorCenterX }
}

/** How long a smooth reveal counts as still under way. */
const PENDING_REVEAL_MS = 600
/** The scroll position each area is smoothly heading to after a reveal, and when it started. */
const pendingReveals = new WeakMap<Element, { top: number; at: number }>()

/** True when the element scrolls vertically and has more content than it shows. */
function scrollsNow(el: Element): boolean {
  const { overflowY } = getComputedStyle(el)
  return (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight - el.clientHeight > 1
}

/**
 * The area that can scroll `panel` into view: the nearest ancestor that scrolls now, else the page.
 * Null when the panel sits inside a fixed box (a popup, a popover in the top layer) before any scrolling area:
 * that box places and sizes itself as its content grows, so nothing here may scroll or cap it.
 */
function scrollAreaOf(panel: HTMLElement): Element | null {
  const page = document.scrollingElement ?? document.documentElement
  for (let el = panel.parentElement; el && el !== page && el !== document.body; el = el.parentElement) {
    if (scrollsNow(el)) return el
    if (getComputedStyle(el).position === 'fixed') return null
  }
  return page
}

/** Where the page stops showing: the top of the phone's fixed tab bar while it is on screen, else `screenBottom`. */
function pageVisibleBottom(screenBottom: number): number {
  const bar = document.querySelector('.bottom-nav')
  if (!bar) return screenBottom
  const style = getComputedStyle(bar)
  // Not shown on wider screens, and hidden while the on-screen keyboard is open.
  if (style.display === 'none' || style.visibility === 'hidden') return screenBottom
  const top = bar.getBoundingClientRect().top
  return top > 0 ? Math.min(screenBottom, top) : screenBottom
}

/**
 * A list that opens straight down stays there; the area around it makes room. The nearest scrolling area (a
 * popup's scrolling body, else the page) scrolls down by just what is missing to show `panel` whole plus the
 * margin, never more than it can still scroll and never so far that the panel's top leaves the area. When that
 * is not enough, `list` (the part that scrolls inside the panel; default the panel) is capped to the room left,
 * never below `PLACEMENT_MIN_HEIGHT_PX`. A panel that already shows, or one inside a self-placing fixed box
 * (which grows and re-places itself), is left alone.
 */
export function revealBelow(panel: HTMLElement, list: HTMLElement = panel): void {
  if (!panel.isConnected) return
  const area = scrollAreaOf(panel)
  if (!area) return

  const page = document.scrollingElement ?? document.documentElement
  const viewportBottom = window.innerHeight || document.documentElement.clientHeight
  const onPage = area === page
  const box = onPage ? null : area.getBoundingClientRect()
  const visibleTop = Math.max(0, box?.top ?? 0)
  const visibleBottom = box ? Math.min(viewportBottom, box.bottom) : pageVisibleBottom(viewportBottom)

  // A smooth reveal still under way (a list inside a panel that revealed itself a moment ago) counts as done.
  const pending = pendingReveals.get(area)
  const ahead =
    pending && performance.now() - pending.at < PENDING_REVEAL_MS ? Math.max(0, pending.top - area.scrollTop) : 0

  const rect = panel.getBoundingClientRect()
  const top = rect.top - ahead
  const bottom = rect.bottom - ahead
  const missing = Math.ceil(bottom + PLACEMENT_MARGIN_PX - visibleBottom)
  if (missing <= 0) return

  const canScroll = Math.max(0, Math.floor(area.scrollHeight - area.clientHeight - area.scrollTop - ahead))
  const headroom = Math.max(0, Math.floor(top - visibleTop - PLACEMENT_MARGIN_PX))
  const by = Math.min(missing, canScroll, headroom)

  // Still cut after the scroll (only the margin under the panel may go): cap the list to the room left.
  const stillCut = bottom - by - visibleBottom
  if (stillCut > 1) {
    const height = list.getBoundingClientRect().height
    const room = Math.max(PLACEMENT_MIN_HEIGHT_PX, Math.floor(height - stillCut))
    if (room < height) list.style.maxBlockSize = `${room}px`
  }

  if (by <= 0) return
  const target = area.scrollTop + ahead + by
  pendingReveals.set(area, { top: target, at: performance.now() })
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  area.scrollTo({ top: target, behavior: still ? 'instant' : 'smooth' })
}

/**
 * Keeps a `position: fixed` panel next to its anchor: measures it, places it with `placeInViewport`, writes
 * `top`, `left` and `max-block-size`, and places it again on every scroll (outside the panel) and resize.
 * Returns the function that stops following.
 */
export function followAnchor(
  anchor: HTMLElement,
  panel: HTMLElement,
  opts: Pick<PlacementInput, 'prefer' | 'align'> = {}
): () => void {
  const place = (): void => {
    const scrolled = panel.scrollTop
    // Measured from the corner and uncapped, so the screen edge never squeezes its natural size.
    panel.style.top = '0px'
    panel.style.left = '0px'
    panel.style.maxBlockSize = ''
    const { width, height } = panel.getBoundingClientRect()
    const placed = placeInViewport({
      ...opts,
      anchor: anchor.getBoundingClientRect(),
      panel: { width, height },
      viewport: { width: document.documentElement.clientWidth, height: window.innerHeight },
      dir: getComputedStyle(anchor).direction === 'rtl' ? 'rtl' : 'ltr'
    })
    panel.style.top = `${placed.top}px`
    panel.style.left = `${placed.left}px`
    panel.style.maxBlockSize = placed.maxHeight === null ? '' : `${placed.maxHeight}px`
    panel.scrollTop = scrolled
  }
  const onScroll = (event: Event): void => {
    // Scrolling inside the panel moves nothing around it.
    if (event.target instanceof Node && panel.contains(event.target)) return
    place()
  }

  place()
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('resize', place)
  return () => {
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('resize', place)
  }
}
