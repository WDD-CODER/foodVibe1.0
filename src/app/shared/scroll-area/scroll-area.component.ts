import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core'
import { ChevronDown, ChevronUp, LucideAngularModule } from 'lucide-angular'
import { ScrollIndicatorsDirective } from 'src/app/core/directives/scroll-indicators.directive'

/**
 * A block that scrolls vertically with no scrollbar and shows a small arrow at the top / bottom while there is
 * more to see (plan 742). Content is projected; `maxBlockSize` caps the height (empty = fills its parent).
 */
@Component({
  selector: 'app-scroll-area',
  standalone: true,
  imports: [LucideAngularModule, ScrollIndicatorsDirective],
  templateUrl: './scroll-area.component.html',
  styleUrl: './scroll-area.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ScrollAreaComponent {
  readonly maxBlockSize = input<string>('')
  /** Plan 807: the arrows carry their own icon data, so every popup (app-modal-shell) can use this block without
   *  an icon provider of its own. */
  protected readonly chevronUp = ChevronUp
  protected readonly chevronDown = ChevronDown
  /** Fires while the content scrolls (the inbox keeps a thread stuck to its bottom). */
  readonly scrolled = output<void>()
  private readonly scroller_ = viewChild.required<ElementRef<HTMLElement>>('scroller')
  /** The element that scrolls, for a page that sets its position (scrollTop). */
  get scrollElement(): HTMLElement {
    return this.scroller_().nativeElement
  }
}
