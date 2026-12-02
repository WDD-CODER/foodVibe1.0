import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  viewChild
} from '@angular/core'
import { ScrollIndicatorsDirective } from '../../core/directives/scroll-indicators.directive'
import { LucideAngularModule } from 'lucide-angular'
import { revealBelow } from '@utils/viewport-placement.util'

@Component({
  selector: 'app-scrollable-dropdown',
  standalone: true,
  imports: [LucideAngularModule, ScrollIndicatorsDirective],
  templateUrl: './scrollable-dropdown.component.html',
  styleUrl: './scrollable-dropdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ScrollableDropdownComponent {
  /** Max height in px for the scrollable list. Default 240. */
  maxHeight = input<number>(240)
  /** Plan 809: keep maxHeight inside a popup too (a popup otherwise lets its lists grow to full length). */
  keepCap = input(false)

  private readonly panel_ = viewChild.required<ElementRef<HTMLElement>>('panel')
  private readonly list_ = viewChild.required<ElementRef<HTMLElement>>('list')

  constructor() {
    let frame = 0
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(frame))
    // The list opens straight down; the page or the popup scrolls so all of it shows. Two frames later, so a
    // popup that re-places itself when it grows (a ResizeObserver, after the first frame) has settled.
    afterNextRender(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => revealBelow(this.panel_().nativeElement, this.list_().nativeElement))
      })
    })
  }
}
