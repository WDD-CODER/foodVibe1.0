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
import { ScrollIndicatorsDirective } from '../../core/directives/scroll-indicators.directive'
import { LucideAngularModule } from 'lucide-angular'
import { revealBelow } from '@utils/viewport-placement.util'

/** Plan 811: no list shows more than this many option rows; the rest scrolls inside with the app's arrows. */
export const DROPDOWN_MAX_ROWS = 5
const DEFAULT_ROW_PX = 40

@Component({
  selector: 'app-scrollable-dropdown',
  standalone: true,
  imports: [LucideAngularModule, ScrollIndicatorsDirective],
  templateUrl: './scrollable-dropdown.component.html',
  styleUrl: './scrollable-dropdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ScrollableDropdownComponent {
  /** A max height in px smaller than five rows; null = five rows (every list is capped at five rows). */
  maxHeight = input<number | null>(null)

  /** Five option rows: five times the measured height of the first option, else 5 x 40 px. */
  private readonly fiveRows_ = signal(DROPDOWN_MAX_ROWS * DEFAULT_ROW_PX)
  protected readonly cap_ = computed(() => {
    const own = this.maxHeight()
    return own === null ? this.fiveRows_() : Math.min(own, this.fiveRows_())
  })

  private readonly panel_ = viewChild.required<ElementRef<HTMLElement>>('panel')
  private readonly list_ = viewChild.required<ElementRef<HTMLElement>>('list')

  constructor() {
    let frame = 0
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame))
    // The list opens straight down; the page or the popup scrolls so all of it shows. Two frames later, so a
    // popup that re-places itself when it grows (a ResizeObserver, after the first frame) has settled.
    const measure = (): void => {
      // The shortest of the first rows is one line: a long name that wraps must not make "five rows" taller.
      const heights = Array.from(this.list_().nativeElement.children)
        .slice(0, 10)
        .map((el) => el.getBoundingClientRect().height)
        .filter((h) => h > 0)
      const rowPx = heights.length ? Math.min(...heights) : 0
      if (rowPx > 0) this.fiveRows_.set(Math.round(rowPx * DROPDOWN_MAX_ROWS))
    }
    afterNextRender(() => {
      measure()
      frame = requestAnimationFrame(() => {
        measure()
        frame = requestAnimationFrame(() => revealBelow(this.panel_().nativeElement, this.list_().nativeElement))
      })
    })
  }
}
