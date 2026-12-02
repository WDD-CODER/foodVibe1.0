import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { isTopModalShell, popModalShell, pushModalShell } from '@services/modal-controller'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ScrollAreaComponent } from '../scroll-area/scroll-area.component'

export type ModalShellSize = 'sm' | 'md' | 'fluid'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(',')

let nextTitleId = 0

/**
 * The one popup shell (plan 451): wraps the `.c-modal-overlay` / `.c-modal-card` engines and adds
 * `role="dialog"`, Escape for the top-most popup only, focus in / restore / trap.
 * Render it inside the owner's `@if (isOpen)`; content is projected into the card.
 * Plan 807: the content sits in `app-scroll-area` (arrows and a tinted edge, no browser scroll bar). The card grows
 * up to the screen height, and an open dropdown list lies in the body's flow, so it grows the popup instead of
 * hanging outside it; past the screen height the body scrolls and the list's `revealBelow` scrolls it into view.
 */
@Component({
  selector: 'app-modal-shell',
  standalone: true,
  imports: [TranslatePipe, ScrollAreaComponent],
  templateUrl: './modal-shell.component.html',
  styleUrl: './modal-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    style: 'display: contents',
    '(document:keydown.escape)': 'onEscape($event)'
  }
})
export class ModalShellComponent {
  private readonly document_ = inject(DOCUMENT)
  private readonly destroyRef_ = inject(DestroyRef)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private isAsking_ = false
  private readonly shellId_ = pushModalShell()
  private readonly opener_ = this.document_.activeElement as HTMLElement | null
  private readonly card_ = viewChild.required<ElementRef<HTMLElement>>('card')
  private readonly overlay_ = viewChild.required<ElementRef<HTMLElement>>('overlay')

  /** `sm` = engine default width, `md` = `.c-modal-card--md`, `fluid` = `.c-modal-card--fluid`. */
  readonly size = input<ModalShellSize>('sm')
  /** Translation key of the heading; rendered as the card's `<h3>` and used as the dialog label. */
  readonly titleKey = input<string | null>(null)
  /** Id of a heading already inside the projected content, used when `titleKey` is not set. */
  readonly labelledBy = input<string | null>(null)
  /** Translation key of an accessible name, for popups with no visible heading. */
  readonly labelKey = input<string | null>(null)
  /** Extra classes for the card (variants such as `c-modal-card--danger` or a page-specific width). */
  readonly cardClass = input<string>('')
  /** False while the popup is busy (AI generation, saving): Escape and backdrop click do nothing. */
  readonly dismissible = input(true)
  /** Stacking order override: a `var(--z-*)` token from `src/styles.scss`, or a number for old callers. */
  readonly zIndex = input<number | string | null>(null)
  /** Plan 538: puts the popup in the browser top layer (popover), so nothing can cover it. */
  readonly topLayer = input(false)
  /** Plan 487: on a phone the popup opens as a bottom sheet (the `.m-sheet` / `.m-sheet-card` helpers). */
  readonly sheet = input(false)
  /**
   * Plan 498: true while the popup holds typed edits. Escape, a backdrop click, or `requestClose()` (the popup's
   * Cancel / X) then asks before `dismissed` is emitted (plan 780).
   */
  readonly hasChanges = input(false)
  /**
   * Optional: saves the popup's edits and resolves true when it worked. With it the discard question gets a third
   * button (save and close); the popup's owner closes itself on a successful save, so `dismissed` is not emitted then.
   */
  readonly saveAndClose = input<(() => Promise<boolean>) | null>(null)
  /** Escape, a backdrop click or `requestClose()`, while dismissible (after the discard question, when `hasChanges`). */
  readonly dismissed = output<void>()

  protected readonly titleId = `modal-shell-title-${++nextTitleId}`
  /** True when the card's own class lays it out with a gap (a column of sections): the body keeps that layout. */
  protected readonly isColumnBody_ = signal(false)

  constructor() {
    afterNextRender(() => {
      this.showTopLayer_()
      this.moveFocusIn_()
      const gap = getComputedStyle(this.card_().nativeElement).rowGap
      this.isColumnBody_.set(!!gap && gap !== 'normal' && gap !== '0px')
    })
    this.destroyRef_.onDestroy(() => {
      popModalShell(this.shellId_)
      this.restoreFocus_()
    })
  }

  /** The popup's own Cancel / X (plan 780): the same discard question as Escape, then `dismissed`. */
  async requestClose(): Promise<void> {
    if (!this.dismissible()) return
    await this.requestDismiss_()
  }

  protected onEscape(event: Event): void {
    if (event.defaultPrevented || !this.dismissible() || !isTopModalShell(this.shellId_)) return
    event.preventDefault()
    void this.requestDismiss_()
  }

  protected onBackdropClick(): void {
    if (!this.dismissible() || !isTopModalShell(this.shellId_)) return
    void this.requestDismiss_()
  }

  private async requestDismiss_(): Promise<void> {
    if (this.hasChanges()) {
      if (this.isAsking_) return
      this.isAsking_ = true
      const save = this.saveAndClose()
      const answer = save
        ? await this.confirmModal_.openTernary('unsaved_changes_confirm', {
            variant: 'warning',
            saveLabel: 'leave_without_saving',
            saveButtonLabel: 'save_and_leave'
          })
        : (await this.confirmModal_.open('unsaved_changes_confirm', {
              variant: 'warning',
              saveLabel: 'leave_without_saving'
            }))
          ? 'confirm'
          : 'cancel'
      this.isAsking_ = false
      if (answer === 'cancel') return
      if (answer === 'save') {
        await save?.()
        return
      }
    }
    this.dismissed.emit()
  }

  /** Keeps Tab / Shift+Tab inside the card. */
  protected onCardKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    const card = this.card_().nativeElement
    const focusable = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (el) => el.offsetParent !== null || el === this.document_.activeElement
    )
    if (focusable.length === 0) {
      event.preventDefault()
      card.focus()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = this.document_.activeElement
    if (event.shiftKey && (active === first || active === card)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  private showTopLayer_(): void {
    if (!this.topLayer()) return
    const el = this.overlay_().nativeElement
    if (typeof el.showPopover === 'function' && !el.matches(':popover-open')) el.showPopover()
  }

  /** Focus goes into the card unless the content already focused one of its own fields. */
  private moveFocusIn_(): void {
    const card = this.card_().nativeElement
    if (!card.contains(this.document_.activeElement)) card.focus({ preventScroll: true })
  }

  /**
   * Focus goes back to the opener only when nothing else took it: if the caller already moved focus
   * to a live field outside this card (for example the next field of a keyboard flow), it stays there.
   */
  private restoreFocus_(): void {
    const active = this.document_.activeElement as HTMLElement | null
    const card = this.card_().nativeElement
    const focusMovedElsewhere =
      active !== null && active !== this.document_.body && active.isConnected && !card.contains(active)
    if (focusMovedElsewhere) return
    const opener = this.opener_
    if (opener && opener.isConnected && typeof opener.focus === 'function') {
      // Marks the focus as programmatic so a custom-select opener does not pop its list open again.
      opener.setAttribute('data-restore-focus', '')
      opener.focus({ preventScroll: true })
      opener.removeAttribute('data-restore-focus')
    }
  }
}
