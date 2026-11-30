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
import { revealBelow } from '../../core/utils/viewport-placement.util'
import { LucideAngularModule } from 'lucide-angular'

/**
 * The list box of every shared picker. It is created when the picker's list opens and always sits straight down
 * under its field, as wide as the field (the `.c-dropdown` engine). On open it reveals itself: the nearest scroll
 * area scrolls down just enough that the whole list shows (`revealBelow`); it never flips above or moves sideways.
 */
@Component({
  selector: 'app-scrollable-dropdown',
  standalone: true,
  imports: [LucideAngularModule, ScrollIndicatorsDirective],
  templateUrl: './scrollable-dropdown.component.html',
  styleUrl: './scrollable-dropdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ScrollableDropdownComponent {
  /** Max height in px for the scrollable list. Default 240. A smaller cap from `revealBelow` wins over it. */
  maxHeight = input<number>(240)

  private readonly panel_ = viewChild.required<ElementRef<HTMLElement>>('panel')
  private readonly list_ = viewChild.required<ElementRef<HTMLElement>>('list')

  constructor() {
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      // One frame later, so a popup that re-places itself as its content grows has done so before we measure.
      const frame = requestAnimationFrame(() => revealBelow(this.panel_().nativeElement, this.list_().nativeElement))
      destroyRef.onDestroy(() => cancelAnimationFrame(frame))
    })
  }
}
