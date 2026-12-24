import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { LucideAngularModule } from 'lucide-angular'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslationService } from '@services/translation.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { DaySchedulePage } from './day-schedule.page'

describe('DaySchedulePage', () => {
  it('sits in the page frame with its header, inside the page gutter (plan 988)', async () => {
    await TestBed.configureTestingModule({
      imports: [DaySchedulePage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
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
    const fixture = TestBed.createComponent(DaySchedulePage)
    const host = fixture.nativeElement as HTMLElement
    document.body.appendChild(host)
    fixture.detectChanges()

    const frame = host.firstElementChild as HTMLElement
    expect(frame.classList).toContain('c-page')
    expect(frame.querySelector('app-page-header')).not.toBeNull()
    expect(getComputedStyle(frame).paddingInlineStart).not.toBe('0px')
    host.remove()
  })

  it('names the picked event in the printed title (plan 999)', async () => {
    await TestBed.configureTestingModule({
      imports: [DaySchedulePage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([{ path: '', component: DaySchedulePage }]),
        {
          provide: MenuEventDataService,
          useValue: {
            loadState_: signal('ready'),
            allMenuEvents_: signal([{ _id: 'e1', name: 'Gala', eventDate: '2000-01-01' }]),
            ensureLoaded: () => Promise.resolve()
          }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    const harness = await RouterTestingHarness.create('/?date=2026-01-01&event=e1')
    harness.detectChanges()

    const title = harness.routeNativeElement?.querySelector('.day-print-title')
    expect(title?.textContent).toContain('2026')
    expect(title?.textContent).toContain('Gala')
  })

  it('shows no print button in the toolbar (plan 1005)', async () => {
    await TestBed.configureTestingModule({
      imports: [DaySchedulePage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([]),
        {
          provide: MenuEventDataService,
          useValue: {
            loadState_: signal('ready'),
            allMenuEvents_: signal([]),
            ensureLoaded: () => Promise.resolve()
          }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    const fixture = TestBed.createComponent(DaySchedulePage)
    fixture.detectChanges()

    const toolbar = (fixture.nativeElement as HTMLElement).querySelector('.day-toolbar')
    expect(toolbar).not.toBeNull()
    expect(toolbar?.querySelector('lucide-icon[name="printer"]')).toBeNull()
    expect(toolbar?.textContent).not.toContain('day_schedule_print')
  })
})
