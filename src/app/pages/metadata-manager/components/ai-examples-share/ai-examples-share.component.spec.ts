import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal, type WritableSignal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Business } from '@schemas/entities'
import { BusinessService } from '@services/business.service'
import { TranslationService } from '@services/translation.service'
import { AiExamplesShareComponent } from './ai-examples-share.component'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** The text the shared tooltip on this element carries (what the browser `title` used to hold). */
function tipOf(fixture: ComponentFixture<unknown>, el: Element | null | undefined): string | null {
  const found = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find((d) => d.nativeElement === el)
  const value = found?.injector.get(TooltipDirective).appTooltip()
  return typeof value === 'string' ? value : null
}

describe('AiExamplesShareComponent (plan 618, 620)', () => {
  let fixture: ComponentFixture<AiExamplesShareComponent>
  let business: WritableSignal<Business | null>

  const base: Business = {
    _id: 'b1',
    name: 'b',
    ownerId: 'o1',
    createdAt: 1,
    internal: false,
    lastSyncedMasterVersion: 0
  }

  const chip = (): HTMLElement => fixture.nativeElement.querySelector('span.c-chip.is-locked')

  beforeEach(async () => {
    business = signal<Business | null>(base)
    await TestBed.configureTestingModule({
      imports: [AiExamplesShareComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: BusinessService, useValue: { business_: business } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(AiExamplesShareComponent)
    fixture.detectChanges()
  })

  it('shows the shared text by default', () => {
    expect(chip().textContent).toContain('metadata_ai_state_shared')
  })

  it('shows the private text when aiPrivate is true', () => {
    business.set({ ...base, aiPrivate: true })
    fixture.detectChanges()
    expect(chip().textContent).toContain('metadata_ai_state_private')
  })

  it('carries the tooltip as its title and has no input', () => {
    expect(tipOf(fixture, chip())).toBe('metadata_ai_private_tooltip')
    expect(fixture.nativeElement.querySelector('input')).toBeNull()
  })
})
