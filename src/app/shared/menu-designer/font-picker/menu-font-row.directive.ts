import { DOCUMENT } from '@angular/common'
import { DestroyRef, Directive, ElementRef, OnInit, inject, input } from '@angular/core'
import { queueMenuFont } from '@utils/menu-fonts-link.util'

/** Plan 774: loads the font of a row the first time the row is on screen. */
@Directive({
  selector: '[appMenuFontRow]',
  standalone: true
})
export class MenuFontRowDirective implements OnInit {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly document_ = inject(DOCUMENT)
  private readonly destroyRef = inject(DestroyRef)

  readonly family = input.required<string>({ alias: 'appMenuFontRow' })

  ngOnInit(): void {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      queueMenuFont(this.document_, this.family())
    })
    observer.observe(this.el.nativeElement)
    this.destroyRef.onDestroy(() => observer.disconnect())
  }
}
