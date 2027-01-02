import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core'
import { RouterLink } from '@angular/router'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { pageNameKey } from './page-name.util'

/**
 * The one page header (plans 352 and 1053): a white bar with, from the start, the back button, the name of the page it
 * returns to above the title, the count, then the search, the filter toggle and the actions at the end. Below the
 * desktop width the search (and the stats) take their own line; what does not fit moves to a next line.
 *
 * The title is the page's <h1> and wraps when it is long.
 * Slots: `[header-title]` (instead of / after `titleKey`), `[header-meta]` (chips or a line under the title),
 * `[header-back]`, `[header-search]`, `[header-stats]`, `[header-leading]` (e.g. the filter toggle), `[header-actions]`.
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [RouterLink, LucideAngularModule, TranslatePipe, TooltipDirective],
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageHeaderComponent {
  /** Dictionary key for the title; or project `[header-title]`. */
  readonly titleKey = input<string | null>(null)
  /** Dictionary key for a muted line under the title; hidden on a phone. */
  readonly subtitleKey = input<string | null>(null)
  /** Result count shown as a pill next to the title; null hides it. */
  readonly count = input<number | null>(null)
  /** Screen-reader text for the count (e.g. "12 מתוך 40 פריטים"). */
  readonly countLabel = input<string | null>(null)
  /** Router link for a back button; or set `showBack` and handle `(back)`. */
  readonly backLink = input<string | null>(null)
  readonly showBack = input(false)
  /** Dictionary key of the page the back button returns to; left out, it is read from `backLink`. */
  readonly backLabelKey = input('back')
  /** List pages: on a phone the actions are icons only. */
  readonly listLayout = input(false)
  /** Inside a card that is white itself (the forms): no bar of its own. */
  readonly flat = input(false)
  /** On a phone: keep the labels, show icons only, or give the actions a line of their own. */
  readonly phoneActions = input<'labels' | 'icons' | 'row'>('labels')

  readonly back = output<void>()

  /** The name above the title; null without a back button, or when the page it returns to has no known name. */
  protected readonly backKey_ = computed(() => {
    const link = this.backLink()
    if (!link && !this.showBack()) return null
    return this.backLabelKey() === 'back' ? pageNameKey(link) : this.backLabelKey()
  })
}
