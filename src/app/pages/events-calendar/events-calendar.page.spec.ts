import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { EventsCalendarPage } from './events-calendar.page'

describe('EventsCalendarPage', () => {
  it('sits in the page frame with its header, inside the page gutter (plan 988)', async () => {
    await TestBed.configureTestingModule({
      imports: [EventsCalendarPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        {
          provide: MenuEventDataService,
          useValue: {
            loadState_: signal('loading'),
            allMenuEvents_: signal([]),
            ensureLoaded: () => Promise.resolve()
          }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(EventsCalendarPage)
    const host = fixture.nativeElement as HTMLElement
    document.body.appendChild(host)
    fixture.detectChanges()

    const frame = host.firstElementChild as HTMLElement
    expect(frame.classList).toContain('c-page')
    expect(frame.querySelector('app-page-header')).not.toBeNull()
    expect(getComputedStyle(frame).paddingInlineStart).not.toBe('0px')
    host.remove()
  })
})
