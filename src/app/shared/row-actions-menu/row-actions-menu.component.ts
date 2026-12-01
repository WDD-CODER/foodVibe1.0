import {
  Component,
  ChangeDetectionStrategy,
  signal,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { followAnchor } from '@utils/viewport-placement.util'

@Component({
  selector: 'app-row-actions-menu',
  standalone: true,
  imports: [LucideAngularModule],
  templateUrl: './row-actions-menu.component.html',
  styleUrl: './row-actions-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-anchored]': 'anchored()', '(document:keydown.escape)': 'onEscape()' }
})
export class RowActionsMenuComponent {
  private readonly el = inject(ElementRef)
  private readonly injector = inject(Injector)
  private readonly destroyRef = inject(DestroyRef)

  /** Popover at every width with no ⋮ trigger of its own — the host opens it with `open(anchor)`. */
  readonly anchored = input(false)

  /** Fires whenever the popover closes — an action, a tap outside, or Escape. */
  readonly closed = output<void>()

  protected readonly isOpen = signal(false)
  /** Row mode: the bar is as tall as its row. */
  protected readonly minHeight_ = signal<number | null>(null)
  /** Hidden until the anchored popover has been measured and clamped, so it never flashes off-screen. */
  protected readonly isPlaced = signal(true)

  private readonly popoverEl = viewChild.required<ElementRef<HTMLElement>>('popover')
  /** Element the popover is open next to (the ⋮ trigger, or the host's anchor). Clicks on it
   *  don't count as "outside", so the host's own (dblclick) on an anchor still fires. */
  private anchor_: HTMLElement | null = null
  private stopClickAway_: (() => void) | null = null
  /** Stops re-placing the open popover on scroll and resize. */
  private stopFollow_: (() => void) | null = null
  private readonly releaseListeners_ = this.destroyRef.onDestroy(() => {
    this.stopClickAway_?.()
    this.stopFollow_?.()
  })

  protected toggle(event: MouseEvent): void {
    event.stopPropagation()
    if (this.isOpen()) {
      this.close()
      return
    }
    const btn = event.currentTarget as HTMLElement
    // Row mode: the bar is as tall as its row (rows are often display: contents — then the
    // trigger's height), so it reads as that row's own actions.
    const row = btn.closest('.c-list-row') as HTMLElement | null
    const rowHeight = row?.getBoundingClientRect().height || btn.getBoundingClientRect().height
    this.openNextTo_(btn, rowHeight + 4)
  }

  /** Opens the popover next to any element: above it when there is room, else below; aligned
   *  to the anchor's inline-start (right edge in RTL) and clamped inside the viewport. */
  open(anchor: HTMLElement): void {
    this.openNextTo_(anchor)
  }

  close(): void {
    if (!this.isOpen()) return
    this.stopClickAway_?.()
    this.stopClickAway_ = null
    this.stopFollow_?.()
    this.stopFollow_ = null
    this.anchor_ = null
    const el = this.popoverEl().nativeElement
    if (el.matches(':popover-open')) el.hidePopover()
    el.style.top = el.style.left = el.style.maxBlockSize = ''
    this.isOpen.set(false)
    this.isPlaced.set(true)
    this.minHeight_.set(null)
    this.closed.emit()
  }

  /** Shared by the ⋮ trigger and open(anchor) (plan 362): measured after render, then placed
   *  and clamped, so a row near a screen edge never opens its menu off-screen. */
  private openNextTo_(anchor: HTMLElement, minHeight?: number): void {
    this.stopFollow_?.()
    this.stopFollow_ = null
    this.isPlaced.set(false)
    this.minHeight_.set(minHeight ?? null)
    this.show(anchor)
    afterNextRender(() => this.placeNextTo_(anchor), { injector: this.injector })
  }

  /** The popover goes in the browser's top layer (`popover="manual"`), so a backdrop-filter or
   *  transform on any ancestor (list cards, metadata cards) can't trap its position:fixed. */
  private show(anchor: HTMLElement): void {
    this.anchor_ = anchor
    if (!this.stopClickAway_) {
      // Capture phase: row actions call stopPropagation(), which would hide a bubbling click.
      const listener = (e: MouseEvent): void => this.onDocumentClick(e)
      document.addEventListener('click', listener, true)
      this.stopClickAway_ = () => document.removeEventListener('click', listener, true)
    }
    const el = this.popoverEl().nativeElement
    if (!el.matches(':popover-open')) el.showPopover()
    this.isOpen.set(true)
  }

  /** Above the anchor when there is room, else below; lined up with its inline-start edge, and kept
   *  there while the page scrolls or resizes. */
  private placeNextTo_(anchor: HTMLElement): void {
    // Closed, or reopened elsewhere, before this render.
    if (!this.isOpen() || this.anchor_ !== anchor) return
    this.stopFollow_?.()
    this.stopFollow_ = followAnchor(anchor, this.popoverEl().nativeElement, { prefer: 'above', align: 'start' })
    this.isPlaced.set(true)
  }

  /** Escape gives the focus back to what opened the menu; an action or a click outside leaves it alone. */
  protected onEscape(): void {
    if (!this.isOpen()) return
    const anchor = this.anchor_
    this.close()
    anchor?.focus()
  }

  /** Click-away: only listening while open, so the many per-row instances in list pages add
   *  no document listeners. A click outside closes at once; a click on an action button inside
   *  the popover closes after the click finishes, so the action's own handler runs first. The
   *  anchor is left to its owner (the ⋮ toggles itself; a chip's dblclick must still fire). */
  private onDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null
    if (!target) return
    if (this.popoverEl().nativeElement.contains(target)) {
      if (target.closest('button')) setTimeout(() => this.close())
      return
    }
    if (this.anchor_?.contains(target)) return
    this.close()
  }
}
