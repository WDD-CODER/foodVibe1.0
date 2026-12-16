import { DestroyRef, Directive, ElementRef, afterNextRender, inject } from '@angular/core'

/** The class the directive sets while the name does not fit on one line (styled in list-shell.component.scss). */
export const NAME_FIT_TWO_LINES = 'is-two-lines'

/**
 * Plan 902: a list row's name stays on one line at the normal size while it fits; when it does not, it shows on two
 * lines at the smaller size (clamped, the ellipsis only after the second line), inside the same row height. CSS alone
 * cannot tell a name that fits from one that does not, so this measures: the one-line form is tried, and when its text
 * is wider than its box the two-line class goes on. It measures again when the cell's width or the name changes.
 */
@Directive({
  selector: '[appNameFit]',
  standalone: true,
  host: { class: 'list-name-fit' }
})
export class NameFitDirective {
  private readonly el_ = inject<ElementRef<HTMLElement>>(ElementRef)

  constructor() {
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      const el = this.el_.nativeElement
      let frame = 0
      const schedule = (): void => {
        if (frame) return
        frame = requestAnimationFrame(() => {
          frame = 0
          this.measure_()
        })
      }
      // The cell's width comes from the grid, not from the name, so watching it never loops on the class change.
      const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
      resize?.observe(el.parentElement ?? el)
      const mutation = new MutationObserver(schedule)
      mutation.observe(el, { childList: true, characterData: true, subtree: true })
      this.measure_()
      destroyRef.onDestroy(() => {
        resize?.disconnect()
        mutation.disconnect()
        if (frame) cancelAnimationFrame(frame)
      })
    })
  }

  /** Tries the one-line form; a name wider than its box gets the two-line form. */
  private measure_(): void {
    const el = this.el_.nativeElement
    el.classList.remove(NAME_FIT_TWO_LINES)
    if (el.scrollWidth > el.clientWidth + 1) el.classList.add(NAME_FIT_TWO_LINES)
  }
}
