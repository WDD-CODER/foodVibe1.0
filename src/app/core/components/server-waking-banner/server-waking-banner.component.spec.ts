import { TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { ServerWakingBannerComponent } from './server-waking-banner.component'
import { ServerWakingService } from '@services/server-waking.service'
import { TranslationService } from '@services/translation.service'

describe('ServerWakingBannerComponent (plan 795)', () => {
  const isWaking_ = signal(false)

  beforeEach(() => {
    isWaking_.set(false)
    TestBed.configureTestingModule({
      imports: [ServerWakingBannerComponent],
      providers: [
        { provide: ServerWakingService, useValue: { isWaking_ } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
  })

  it('shows the text only while isWaking_ is true', () => {
    const fixture = TestBed.createComponent(ServerWakingBannerComponent)
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull()
    isWaking_.set(true)
    fixture.detectChanges()
    const el = fixture.nativeElement.querySelector('[role="status"]')
    expect(el).not.toBeNull()
    expect(el.textContent).toContain('server_waking_msg')
    expect(el.querySelector('button')).toBeNull()
  })
})
