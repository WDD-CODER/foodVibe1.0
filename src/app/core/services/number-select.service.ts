import { DOCUMENT } from '@angular/common'
import { Injectable, NgZone, inject } from '@angular/core'

/** Every box a person types a number into, also the text boxes that ask a phone for its number keys. */
const NUMBER_BOX = 'input[type="number"], input[inputmode="decimal"], input[inputmode="numeric"]'

/**
 * Plan 1052: the first click, tap or Tab into any number box selects the whole number, so typing replaces it (a 0
 * became 10 instead of 1). One listener for the whole app: a new box gets it without importing anything.
 *
 * A browser puts the caret at the pointer after the focus, so the `mouseup` that ends that first click selects again.
 * A press on a box that already has focus places the caret as usual.
 *
 * Root singleton started once from AppComponent; its listeners live as long as the app.
 */
@Injectable({ providedIn: 'root' })
export class NumberSelectService {
  private readonly document = inject(DOCUMENT)
  private readonly zone = inject(NgZone)

  private isStarted = false
  /** The box that got focus by the click still under way. */
  private fresh: HTMLInputElement | null = null

  start(): void {
    if (this.isStarted) return
    this.isStarted = true
    this.zone.runOutsideAngular(() => {
      this.document.addEventListener('focusin', (e) => this.onFocus(e))
      this.document.addEventListener('mousedown', (e) => this.onMouseDown(e), { capture: true })
      this.document.addEventListener('mouseup', (e) => this.onMouseUp(e))
    })
  }

  private onFocus(event: Event): void {
    this.fresh = numberBox(event.target)
    this.fresh?.select()
  }

  /** Runs before the focus moves: a press on the box that already has it is an ordinary caret placement. */
  private onMouseDown(event: Event): void {
    if (event.target === this.document.activeElement) this.fresh = null
  }

  private onMouseUp(event: Event): void {
    const box = this.fresh
    this.fresh = null
    if (!box || event.target !== box) return
    event.preventDefault()
    box.select()
  }
}

function numberBox(target: EventTarget | null): HTMLInputElement | null {
  if (!(target instanceof HTMLInputElement) || !target.matches(NUMBER_BOX)) return null
  return target.readOnly || target.disabled ? null : target
}
