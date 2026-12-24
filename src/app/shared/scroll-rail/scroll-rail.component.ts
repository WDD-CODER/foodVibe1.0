import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PHONE_QUERY } from '@utils/breakpoints'

export type ScrollRailSnap = 'none' | 'proximity' | 'mandatory'
export type ScrollRailArrows = 'auto' | 'always' | 'never'
export type ScrollRailFrame = 'box' | 'none'

/** Within this many px of an end counts as "at the end" (sub-pixel scroll positions). */
const EDGE_EPSILON_PX = 2
/** A mouse or pen press that moves more than this many px sideways is a drag, not a click (plan 743). */
const DRAG_THRESHOLD_PX = 4
/** Plan 898: an item showing less than this at an edge is a cut sliver, and is not painted at all. */
const MIN_PEEK_PX = 24
/** Plan 970: at rest, an item showing less than the larger of these is a sliver (the style checker's own rule). */
const SLIVER_PX = 16
const SLIVER_RATIO = 0.2

/**
 * Plan 898: the rail's items — its children, or, when its one child is a wrapper (a group or a tablist that is
 * not itself a button or a link), the wrapper's children. The stylesheet snaps the same elements.
 */
export function railItems(scroller: Element): Element[] {
  const kids = Array.from(scroller.children)
  const only = kids.length === 1 ? kids[0] : null
  if (only && !only.matches('button, a')) return Array.from(only.children)
  return kids
}

/**
 * Normalised scroll position: 0 at the inline start, growing toward the inline end, in both
 * LTR and RTL. Modern Chrome / Firefox / Safari report RTL `scrollLeft` as 0 at the start and
 * negative toward the end.
 */
export function normalizedScrollStart(scrollLeft: number, rtl: boolean): number {
  return rtl ? Math.abs(Math.min(0, scrollLeft)) : Math.max(0, scrollLeft)
}

/** Plan 970: one item's place in the row — `start` px from the content's inline start, `size` px wide. */
export interface RailSpan {
  start: number
  size: number
}

/**
 * Plan 970: how many px a row `width` wide, holding `total` px of content, gives up so that no item is left as a
 * sliver at rest: at the inline end while scrolled to the start, nor at the inline start while scrolled to the end.
 * It reads the layout only, never the scroll position, so the result cannot flip back and forth while scrolling.
 * 0 while everything fits, and 0 when only a trim of half the row or more would do (the paint mask covers that).
 */
export function sliverTrim(spans: readonly RailSpan[], width: number, total: number): number {
  if (total - width <= EDGE_EPSILON_PX) return 0
  let trim = 0
  // Each pass pushes an edge past one more item, so the item count bounds the passes.
  for (let pass = 0; pass <= spans.length; pass++) {
    const end = width - trim
    const start = total - end
    let more = 0
    for (const { start: from, size } of spans) {
      const limit = Math.min(size, Math.max(SLIVER_PX, size * SLIVER_RATIO))
      for (const visible of [end - from, from + size - start]) {
        if (visible >= 1 && visible < limit) more = Math.max(more, Math.ceil(visible))
      }
    }
    if (!more) break
    trim += more
  }
  return trim < width / 2 ? trim : 0
}

/**
 * Plan 992: how many px to move a row `width` wide, holding `total` px of content and scrolled `position` px from its
 * inline start, so that no item is a sliver at either edge (the rule of `sliverTrim`). Positive is toward the inline
 * end. The nearest place that hides the sliver wins; when hiding one only makes another, the nearest place that shows
 * enough of it. 0 when nothing is cut, when the row is at its start or its end, or when no place is clean.
 */
export function settleShift(spans: readonly RailSpan[], width: number, total: number, position: number): number {
  const max = total - width
  if (position <= EDGE_EPSILON_PX || position >= max - EDGE_EPSILON_PX) return 0
  const limitOf = (size: number): number => Math.min(size, Math.max(SLIVER_PX, size * SLIVER_RATIO))
  const clean = (at: number): boolean =>
    spans.every(({ start, size }) =>
      [at + width - start, start + size - at].every((visible) => visible < 1 || visible >= limitOf(size))
    )
  if (clean(position)) return 0
  // An edge on an item's boundary hides it; a pixel over the limit shows enough of it (room for rounding).
  const hiding = spans.flatMap(({ start, size }) => [start + size, start - width])
  const showing = spans.flatMap(({ start, size }) => {
    const shown = Math.min(size, limitOf(size) + 1)
    return [start + size - shown, start + shown - width]
  })
  for (const places of [hiding, showing]) {
    const shifts = places.map((at) => Math.min(max, Math.max(0, at)) - position)
    const found = shifts.sort((a, b) => Math.abs(a) - Math.abs(b)).find((shift) => clean(position + shift))
    if (found !== undefined) return found
  }
  return 0
}

/**
 * One reusable horizontal strip (plans 350, 743): projects its content into a snap-scroller with a
 * hidden scrollbar inside one visible container (`frame="box"`), shows RTL-correct prev/next arrows
 * only on the side(s) with more to see (`arrows="auto"`); where the arrow buttons are not rendered (a phone,
 * or `arrows="never"`) a solid round chevron inside the container is the sign of more (plans 747, 762). The row
 * can be grabbed and dragged with a mouse or pen. Content stays centered while it fits
 * (`justify-content: safe center`, overridable with `--rail-justify`).
 */
@Component({
  selector: 'app-scroll-rail',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe],
  templateUrl: './scroll-rail.component.html',
  styleUrl: './scroll-rail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'scroll-rail',
    '[class.is-overflowing]': 'overflowing()',
    '[class.is-dragging]': 'dragging_()'
  }
})
export class ScrollRailComponent {
  readonly snap = input<ScrollRailSnap>('proximity')
  readonly arrows = input<ScrollRailArrows>('auto')
  /** Pixels per arrow press, or 'page' (80% of the visible width). */
  readonly step = input<number | 'page'>('page')
  /** `box` draws the one shared container; `none` draws no surface. */
  readonly frame = input<ScrollRailFrame>('box')

  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller')
  private readonly frameBox = viewChild.required<ElementRef<HTMLElement>>('frameBox')
  private readonly destroyRef = inject(DestroyRef)

  protected readonly canPrev_ = signal(false)
  protected readonly canNext_ = signal(false)
  private readonly isRtl_ = signal(false)
  /** Phone: the arrows are signs only (nothing to press or focus); the row is swiped. */
  protected readonly phone_ = signal(false)
  protected readonly dragging_ = signal(false)
  /** Plan 898: how many px at each physical edge hold only a sliver of an item (0 = nothing to hide). */
  protected readonly cutLeft_ = signal(0)
  protected readonly cutRight_ = signal(0)
  /** Plan 970: px the frame gives up at its inline end so the row ends on a whole item (0 = no trim). */
  protected readonly trim_ = signal(0)
  /** Plan 970: what the trim was measured on; while these are unchanged the trim is kept (no flicker, no loop). */
  private trimKey_ = ''
  /** Plan 992: drops the settle still waiting for a smooth jump to end. */
  private cancelSettle_: (() => void) | null = null
  private drag_: { id: number; startX: number; startScroll: number; active: boolean } | null = null
  private swallowClick_ = false

  protected readonly showPrev = computed(
    () => this.arrows() === 'always' || (this.arrows() === 'auto' && this.canPrev_())
  )
  protected readonly showNext = computed(
    () => this.arrows() === 'always' || (this.arrows() === 'auto' && this.canNext_())
  )

  /** An arrow can be pressed or focused only while it is shown and the screen is not a phone. */
  protected readonly prevActive = computed(() => this.showPrev() && !this.phone_())
  protected readonly nextActive = computed(() => this.showNext() && !this.phone_())

  /** The arrow buttons exist only on a computer (a phone swipes; the sign inside the container says there is more) and unless `arrows="never"`. */
  protected readonly arrowsRendered = computed(() => this.arrows() !== 'never' && !this.phone_())

  /**
   * Plan 747 round two: the sign of more inside the container (a fade and a round chevron at the edge). Shown only
   * on the side that has more, and only when the outside arrow buttons are not there to say it.
   */
  protected readonly morePrev = computed(() => !this.arrowsRendered() && this.canPrev_())
  protected readonly moreNext = computed(() => !this.arrowsRendered() && this.canNext_())

  protected readonly overflowing = computed(() => this.canPrev_() || this.canNext_())

  constructor() {
    afterNextRender(() => {
      const el = this.scroller().nativeElement
      let destroyed = false
      this.destroyRef.onDestroy(() => (destroyed = true))
      const update = (): void => this.update()
      // Plan 970: a frame later, because the trim resizes the scroller, which must not happen inside the observer's
      // own callback (the browser reports a resize loop).
      const onResize = (): void => {
        requestAnimationFrame(() => {
          if (!destroyed) update()
        })
      }
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null
      ro?.observe(el)
      const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(update) : null
      mo?.observe(el, { childList: true, subtree: true, characterData: true })
      this.destroyRef.onDestroy(() => {
        ro?.disconnect()
        mo?.disconnect()
      })
      update()
      // A late web font widens the items without resizing the scroller.
      void document.fonts?.ready.then(() => {
        if (!destroyed) update()
      })
      if (typeof matchMedia === 'function') {
        const mq = matchMedia(PHONE_QUERY)
        const onChange = (): void => this.phone_.set(mq.matches)
        onChange()
        mq.addEventListener?.('change', onChange)
        this.destroyRef.onDestroy(() => mq.removeEventListener?.('change', onChange))
      }
      // Capture phase: the click that ends a drag is swallowed before the chip or link under the pointer sees it.
      const onClick = (e: MouseEvent): void => {
        if (!this.swallowClick_) return
        this.swallowClick_ = false
        e.preventDefault()
        e.stopPropagation()
      }
      el.addEventListener('click', onClick, true)
      // Plan 992: a swipe brings the snap back.
      const onSwipe = (): void => this.releaseSettle_()
      el.addEventListener('touchmove', onSwipe, { passive: true })
      this.destroyRef.onDestroy(() => el.removeEventListener('touchmove', onSwipe))
      this.destroyRef.onDestroy(() => el.removeEventListener('click', onClick, true))
    })
  }

  /** Recomputes direction and which sides can still scroll. */
  update(): void {
    const el = this.scroller().nativeElement
    const rtl = getComputedStyle(el).direction === 'rtl'
    this.updateTrim(el, rtl)
    const max = Math.max(0, el.scrollWidth - el.clientWidth)
    const pos = normalizedScrollStart(el.scrollLeft, rtl)
    this.isRtl_.set(rtl)
    this.canPrev_.set(pos > EDGE_EPSILON_PX)
    this.canNext_.set(pos < max - EDGE_EPSILON_PX)
    this.updateCuts(el)
  }

  /**
   * Plan 970: narrows the frame to whole items. The trim is a margin at the frame's inline end, written straight to
   * the element so the next measure in the same task already sees it: the frame gives up exactly that room, whatever
   * the arrows beside it take. It is measured on the untrimmed width and kept while the width, the content and the
   * items are unchanged, so it never oscillates.
   */
  private updateTrim(el: HTMLElement, rtl: boolean): void {
    const items = railItems(el)
    const applied = this.trim_()
    const key = `${el.clientWidth}|${el.scrollWidth}|${items.length}|${rtl}`
    if (key === this.trimKey_) return
    const pos = normalizedScrollStart(el.scrollLeft, rtl)
    const spans = this.measureSpans(el, items, rtl, pos)
    const trim = sliverTrim(spans, el.clientWidth + applied, el.scrollWidth)
    if (trim !== applied) {
      const atEnd = pos > EDGE_EPSILON_PX && pos >= el.scrollWidth - el.clientWidth - EDGE_EPSILON_PX
      this.frameBox().nativeElement.style.marginInlineEnd = trim ? `${trim}px` : ''
      this.trim_.set(trim)
      // A row scrolled to its end stays at its end.
      if (atEnd) el.scrollLeft = (rtl ? -1 : 1) * (el.scrollWidth - el.clientWidth)
    }
    this.trimKey_ = `${el.clientWidth}|${el.scrollWidth}|${items.length}|${rtl}`
  }

  /** Each item's place in the row, in layout px. */
  private measureSpans(el: HTMLElement, items: Element[], rtl: boolean, pos: number): RailSpan[] {
    const view = el.getBoundingClientRect()
    // Screen px per layout px: the cook view zooms the top bar and its tabs.
    const scale = el.offsetWidth && view.width ? view.width / el.offsetWidth : 1
    return items.map((item): RailSpan => {
      const box = item.getBoundingClientRect()
      const offset = rtl ? view.right - box.right : box.left - view.left
      return { start: offset / scale + pos, size: box.width / scale }
    })
  }

  /** Plan 992: the person, or a new jump, moves the row now: nothing waits to settle it, and it snaps again. */
  private releaseSettle_(): void {
    this.cancelSettle_?.()
    if (!this.dragging_()) this.scroller().nativeElement.style.removeProperty('scroll-snap-type')
  }

  /** Plan 992: after a jump, nudges the row so that it rests on whole items. */
  private settle_(): void {
    const el = this.scroller().nativeElement
    const rtl = getComputedStyle(el).direction === 'rtl'
    const pos = normalizedScrollStart(el.scrollLeft, rtl)
    const spans = this.measureSpans(el, railItems(el), rtl, pos)
    const shift = settleShift(spans, el.clientWidth, el.scrollWidth, pos)
    if (!shift) return
    // The snap would pull the row straight back onto the centred item.
    el.style.scrollSnapType = 'none'
    el.scrollLeft += rtl ? -shift : shift
  }

  /** Plan 898: measures the slivers, so the mask hides exactly them and never a part of a wider item. */
  private updateCuts(el: HTMLElement): void {
    const view = el.getBoundingClientRect()
    let left = 0
    let right = 0
    for (const item of railItems(el)) {
      const box = item.getBoundingClientRect()
      const visible = Math.min(box.right, view.right) - Math.max(box.left, view.left)
      if (visible <= 0 || visible >= MIN_PEEK_PX || visible >= box.width - EDGE_EPSILON_PX) continue
      if (box.left < view.left) left = Math.max(left, Math.ceil(visible))
      else if (box.right > view.right) right = Math.max(right, Math.ceil(visible))
    }
    this.cutLeft_.set(left)
    this.cutRight_.set(right)
  }

  private reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  scrollByStep(direction: 'prev' | 'next'): void {
    this.releaseSettle_()
    const el = this.scroller().nativeElement
    const step = this.step()
    const amount = step === 'page' ? Math.max(40, el.clientWidth * 0.8) : step
    // Toward the inline end is +x in LTR and -x in RTL.
    const sign = (direction === 'next' ? 1 : -1) * (this.isRtl_() ? -1 : 1)
    el.scrollBy({ left: sign * amount, behavior: this.reducedMotion() ? 'auto' : 'smooth' })
  }

  /**
   * Plan 468: slides the rail so `el` (one of its children) sits in the middle, animated. The browser
   * does the maths, so it is right in LTR and RTL. Only the rail scrolls, never the page (`block: 'nearest'`
   * on a child that already fits vertically). Reduced motion, or `{ instant: true }`, jumps instead of gliding.
   * Plan 992: once there, the row is nudged so that neither edge cuts an item to a sliver.
   */
  centerChild(el: HTMLElement, opts?: { instant?: boolean }): void {
    const jump = opts?.instant === true || this.reducedMotion()
    // Plan 898: on a phone or tablet items snap at their start; this one snaps centred, or the snap would undo this.
    el.style.scrollSnapAlign = 'center'
    this.releaseSettle_()
    el.scrollIntoView({ behavior: jump ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
    if (jump) {
      this.settle_()
      return
    }
    // A browser with no `scrollend` relies on the snap.
    if (!('onscrollend' in window)) return
    const scroller = this.scroller().nativeElement
    const onEnd = (): void => {
      this.cancelSettle_ = null
      this.settle_()
    }
    scroller.addEventListener('scrollend', onEnd, { once: true })
    this.cancelSettle_ = () => {
      scroller.removeEventListener('scrollend', onEnd)
      this.cancelSettle_ = null
    }
  }

  /** Plan 898: an item reached with the keyboard is scrolled fully into view. A click or a tap never moves the row. */
  protected onFocusIn(event: FocusEvent): void {
    const target = event.target as HTMLElement
    if (!target.matches(':focus-visible')) return
    const view = this.scroller().nativeElement.getBoundingClientRect()
    const box = target.getBoundingClientRect()
    if (box.left >= view.left && box.right <= view.right) return
    target.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }

  /** P1: on desktop a vertical wheel over an overflowing rail scrolls it sideways (unless Shift). */
  protected onWheel(event: WheelEvent): void {
    this.releaseSettle_()
    if (event.shiftKey || !(this.canPrev_() || this.canNext_())) return
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    const el = this.scroller().nativeElement
    el.scrollLeft += this.isRtl_() ? -event.deltaY : event.deltaY
    event.preventDefault()
  }

  /** Plan 743: a mouse or pen press on the row starts tracking; touch is left to the browser. */
  protected onPointerDown(event: PointerEvent): void {
    this.cancelSettle_?.()
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
    if (event.button !== 0) return
    const el = this.scroller().nativeElement
    this.swallowClick_ = false
    this.drag_ = { id: event.pointerId, startX: event.clientX, startScroll: el.scrollLeft, active: false }
  }

  protected onPointerMove(event: PointerEvent): void {
    const d = this.drag_
    if (!d || d.id !== event.pointerId) return
    const el = this.scroller().nativeElement
    const dx = event.clientX - d.startX
    if (!d.active) {
      if (Math.abs(dx) <= DRAG_THRESHOLD_PX) return
      d.active = true
      this.dragging_.set(true)
      // Now, not at the next render: a snapping scroller would pull the first moves back to a snap point.
      el.style.scrollSnapType = 'none'
      try {
        el.setPointerCapture(event.pointerId)
      } catch {
        // the pointer is already gone; the drag still follows the move events
      }
    }
    // The content follows the pointer, so scrollLeft moves the other way (the same sign in RTL).
    el.scrollLeft = d.startScroll - dx
  }

  protected onPointerEnd(event: PointerEvent): void {
    const d = this.drag_
    if (!d || d.id !== event.pointerId) return
    this.drag_ = null
    if (!d.active) return
    this.dragging_.set(false)
    this.scroller().nativeElement.style.removeProperty('scroll-snap-type')
    this.swallowClick_ = true
    // A drag that ends with no click (released elsewhere) must not swallow a later, real click.
    setTimeout(() => (this.swallowClick_ = false), 0)
    const el = this.scroller().nativeElement
    if (el.hasPointerCapture?.(event.pointerId)) el.releasePointerCapture(event.pointerId)
  }
}
