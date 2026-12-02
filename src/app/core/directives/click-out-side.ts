import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core'

/**
 * Emits when a pointer-down lands outside the host element.
 * Listens on `document` in the capture phase, so a popup that stops event propagation
 * (`app-modal-shell` stops clicks on its panel) cannot hide an outside press from it.
 */
@Directive({
  selector: '[appClickOutside]',
  standalone: true
})
export class ClickOutSideDirective {
  private elementRef = inject(ElementRef)

  clickOutside = output<HTMLElement>({ alias: 'appClickOutside' })

  constructor() {
    const listener = (event: Event): void => this.onClick(event.target)
    document.addEventListener('pointerdown', listener, true)
    inject(DestroyRef).onDestroy(() => document.removeEventListener('pointerdown', listener, true))
  }

  public onClick(target: EventTarget | null): void {
    if (!(target instanceof HTMLElement) || !target.isConnected) return

    const isInside = this.elementRef.nativeElement.contains(target)

    if (!isInside) {
      this.clickOutside.emit(target)
    }
  }
}
