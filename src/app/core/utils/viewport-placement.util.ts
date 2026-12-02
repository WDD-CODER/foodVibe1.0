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
  /** Centred on the anchor (default), or lined up with the anchor's inline-start / inline-end edge. */
  align?: 'center' | 'start' | 'end'
  /** Writing direction that says which edge is inline-start; default `ltr`. */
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
  // Inline-start is the left edge in LTR and the right edge in RTL; inline-end is the other one.
  const onLeftEdge = (align === 'start') === (dir === 'ltr')
  const edgeLeft = onLeftEdge ? anchor.left : anchor.left + anchor.width - panel.width
  const wantedLeft = align === 'center' ? anchorCenterX - panel.width / 2 : edgeLeft
  const left = Math.max(PLACEMENT_MARGIN_PX, Math.min(viewport.width - PLACEMENT_MARGIN_PX - panel.width, wantedLeft))

  return { top, left, below, maxHeight: height < panel.height ? height : null, anchorCenterX }
}

/**
 * Brings a list that opens straight down under its field into view: scrolls the nearest scroll area (a scrolling
 * popup body, else the page) down by just the missing amount. When that area cannot scroll far enough, the height
 * of `list` is capped to the room left, so it scrolls inside itself. The panel is never moved.
 */
export function revealBelow(panel: HTMLElement, list: HTMLElement = panel): void {
  const area = scrollAreaOf(panel)
  const missing = panel.getBoundingClientRect().bottom + PLACEMENT_MARGIN_PX - visibleBottomOf(area)
  if (missing <= 0) return

  const canScroll = area ? Math.max(0, area.scrollHeight - area.clientHeight - area.scrollTop) : 0
  const by = Math.min(missing, canScroll)
  if (area && by > 0) area.scrollBy({ top: by, behavior: prefersReducedMotion() ? 'instant' : 'smooth' })

  // A list that is the last thing in its area ends flush with it: losing only the margin is no reason to cap.
  const short = missing - by
  if (short <= PLACEMENT_MARGIN_PX) return
  const height = list.getBoundingClientRect().height
  const room = Math.max(PLACEMENT_MIN_HEIGHT_PX, Math.floor(height - short))
  if (room < height) list.style.maxBlockSize = `${room}px`
}

/**
 * Keeps a fixed (top-layer) panel beside its anchor: measures it, places it with `placeInViewport`, and places
 * it again on scroll and resize. The panel must be rendered already. Returns the function that stops following.
 */
export function followAnchor(
  anchor: HTMLElement,
  panel: HTMLElement,
  opts: Pick<PlacementInput, 'prefer' | 'align'> = {}
): () => void {
  const place = (event?: Event): void => {
    // Scrolling the panel's own content does not move the anchor.
    if (event?.target instanceof Node && panel.contains(event.target)) return
    // Measured uncapped and from the corner, so neither an old cap nor a screen edge changes its natural size.
    const scrolled = panel.scrollTop
    panel.style.maxBlockSize = ''
    panel.style.top = '0px'
    panel.style.left = '0px'
    const { width, height } = panel.getBoundingClientRect()
    const placed = placeInViewport({
      ...opts,
      anchor: anchor.getBoundingClientRect(),
      panel: { width, height },
      viewport: { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight },
      dir: getComputedStyle(anchor).direction === 'rtl' ? 'rtl' : 'ltr'
    })
    panel.style.top = `${placed.top}px`
    panel.style.left = `${placed.left}px`
    panel.style.maxBlockSize = placed.maxHeight === null ? '' : `${placed.maxHeight}px`
    panel.scrollTop = scrolled
  }

  place()
  window.addEventListener('scroll', place, true)
  window.addEventListener('resize', place)
  return () => {
    window.removeEventListener('scroll', place, true)
    window.removeEventListener('resize', place)
  }
}

/** The element that scrolls to show `panel`; null inside a fixed box with nothing scrolling between them. */
function scrollAreaOf(panel: HTMLElement): Element | null {
  for (let el = panel.parentElement; el; el = el.parentElement) {
    if (el === document.body || el === document.documentElement) break
    const { overflowY, position } = getComputedStyle(el)
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return el
    // Scrolling the page cannot move a fixed box.
    if (position === 'fixed') return null
  }
  return document.scrollingElement
}

/** The lowest viewport y still seen in `area`: its own box, never past the window (nor under its bottom bar). */
function visibleBottomOf(area: Element | null): number {
  const windowBottom = document.documentElement.clientHeight
  if (!area) return windowBottom
  if (area === document.scrollingElement) return windowBottom - bottomBarHeight()
  return Math.min(windowBottom, area.getBoundingClientRect().top + area.clientTop + area.clientHeight)
}

/** What the app's fixed bottom tab bar covers of the page (`--bottom-bar-h`, set on phones only); else 0. */
function bottomBarHeight(): number {
  const probe = document.createElement('div')
  probe.style.cssText = 'position: fixed; visibility: hidden; block-size: var(--bottom-bar-h, 0px)'
  document.body.appendChild(probe)
  const height = probe.getBoundingClientRect().height
  probe.remove()
  return height
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}
