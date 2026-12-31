import { AfterViewInit, DestroyRef, Directive, ElementRef, inject } from '@angular/core'

/** The height of one small row: fine enough for even gaps between the cards. */
const ROW_PX = 4

/**
 * On a CSS grid whose cards have different heights: with two columns or more, each card spans as many small rows as
 * its own height plus one gap, so the next card fills the free place under a short one. The page's CSS sets only
 * `display: grid`, the columns and the `gap`. With one column, or where the page is no grid, it changes nothing.
 * Plan 1051.
 */
@Directive({
  selector: '[appDenseGrid]',
  standalone: true
})
export class DenseGridDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private readonly destroyRef = inject(DestroyRef)

  ngAfterViewInit(): void {
    this.fit()
    if (typeof ResizeObserver === 'undefined') return

    // In the next frame: a new span resizes the grid, and doing that inside the observer is a "loop" error.
    let frame = 0
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => this.fit())
    })
    const watch = (): void => {
      resize.disconnect()
      resize.observe(this.host)
      for (const card of Array.from(this.host.children)) resize.observe(card)
    }
    const mutations = new MutationObserver(watch)
    mutations.observe(this.host, { childList: true })
    watch()
    this.destroyRef.onDestroy(() => {
      cancelAnimationFrame(frame)
      mutations.disconnect()
      resize.disconnect()
    })
  }

  private fit(): void {
    const style = getComputedStyle(this.host)
    const isDense = style.display === 'grid' && style.gridTemplateColumns.split(' ').length > 1
    const gap = parseFloat(style.columnGap) || 0
    const cards = Array.from(this.host.children) as HTMLElement[]

    this.host.style.gridAutoFlow = isDense ? 'dense' : ''
    this.host.style.gridAutoRows = isDense ? `${ROW_PX}px` : ''
    this.host.style.rowGap = isDense ? '0px' : ''
    // Before measuring: a stretched card would measure its own span, not its content.
    for (const card of cards) card.style.alignSelf = isDense ? 'start' : ''
    const spans = cards.map((card) =>
      isDense ? `span ${Math.max(1, Math.ceil((card.getBoundingClientRect().height + gap) / ROW_PX))}` : ''
    )
    cards.forEach((card, i) => {
      if (card.style.gridRowEnd !== spans[i]) card.style.gridRowEnd = spans[i]
    })
  }
}
