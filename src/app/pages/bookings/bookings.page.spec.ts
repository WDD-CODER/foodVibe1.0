import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Component, input, output, signal } from '@angular/core'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { of } from 'rxjs'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleSlash,
  CircleX,
  ClipboardCheck,
  HelpCircle,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  UserCheck,
  LucideAngularModule
} from 'lucide-angular'
import { addDaysIso, BookingsPage, weekStartIso } from './bookings.page'
import { FloorViewComponent } from './components/floor-view/floor-view.component'
import { ModuleService } from '@services/module.service'
import { BookingDataService } from '@services/booking-data.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { todayIso } from 'src/app/core/utils/date-input.util'
import type { Booking } from '@models/booking.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { TourDef } from '../../shared/tour/tour.types'

const booking = (id: string, status: string, startAt: number, date = todayIso()): Booking =>
  ({
    _id: id,
    kind: 'table',
    status,
    date,
    time: '19:00',
    startAt,
    partySize: 2,
    clientId: 'c1',
    guestName: 'אורח ' + id
  }) as unknown as Booking

describe('BookingsPage (plan 552)', () => {
  let fixture: ComponentFixture<BookingsPage>
  let bookingData: { all_: ReturnType<typeof signal<Booking[]>>; [k: string]: unknown }
  let userMsg: jasmine.SpyObj<UserMsgService>
  let confirmOpen: jasmine.Spy
  const el = (): HTMLElement => fixture.nativeElement

  async function setup(list: Booking[], loading = false, view = ''): Promise<void> {
    const params = convertToParamMap(view ? { view } : {})
    bookingData = {
      all_: signal(list),
      loadState_: signal('ready'),
      ensureLoaded: () => (loading ? new Promise<void>(() => undefined) : Promise.resolve()),
      reloadFromStorage: jasmine.createSpy('reloadFromStorage').and.resolveTo(),
      setStatus: jasmine.createSpy('setStatus').and.resolveTo({ ok: true })
    }
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetWarningMsg'])
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    confirmOpen = jasmine.createSpy('open').and.resolveTo(true)
    TestBed.configureTestingModule({
      imports: [
        BookingsPage,
        LucideAngularModule.pick({
          ...TEST_LUCIDE_ICONS,
          Check,
          ChevronLeft,
          ChevronRight,
          CircleCheck,
          CircleSlash,
          CircleX,
          ClipboardCheck,
          HelpCircle,
          MessageCircle,
          Pencil,
          Phone,
          Plus,
          UserCheck
        })
      ],
      providers: [
        provideRouter([]),
        ...(view
          ? [{ provide: ActivatedRoute, useValue: { queryParamMap: of(params), snapshot: { queryParamMap: params } } }]
          : []),
        { provide: ModuleService, useValue: { has: () => false } },
        { provide: BookingDataService, useValue: bookingData },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: userMsg }
      ]
    })
    fixture = TestBed.createComponent(BookingsPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('shows the empty state when the day has no bookings', async () => {
    await setup([])
    expect(el().querySelector('app-empty-state')?.textContent).toContain('bk_empty_day')
  })

  it('renders one loader while the bookings load (plan 705)', async () => {
    await setup([], true)
    expect(el().querySelectorAll('app-loader').length).toBe(1)
    expect(el().querySelector('app-empty-state')).toBeNull()
  })

  it('draws two bookings at the same time as two shared rows under one time heading (plan 705)', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000), booking('b', 'confirmed', Date.now() + 3600_001)])
    expect(el().querySelectorAll('.c-list-row').length).toBe(2)
    expect(el().querySelectorAll('.bk-time').length).toBe(1)
    expect(el().querySelector('article')).toBeNull()
  })

  it('a week day with no booking shows a compact empty state (plan 705)', async () => {
    await setup([], false, 'week')
    expect(el().querySelectorAll('section.bk-day app-empty-state').length).toBe(7)
    expect(el().querySelector('section.bk-day app-empty-state')?.textContent).toContain('bk_empty_day')
    expect(el().querySelector('section.bk-day .c-empty-state--compact')).toBeTruthy()
  })

  it('offers "seated" on a confirmed booking and calls setStatus', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000)])
    ;(el().querySelector('[data-testid="bk-seated"]') as HTMLButtonElement).click()
    expect(bookingData['setStatus']).toHaveBeenCalledWith('a', 'seated')
  })

  it('offers no-show only after startAt', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000)])
    expect(el().querySelector('[data-testid="bk-no-show"]')).toBeNull()
    TestBed.resetTestingModule()
    await setup([booking('a', 'confirmed', Date.now() - 3600_000)])
    expect(el().querySelector('[data-testid="bk-no-show"]')).toBeTruthy()
  })

  it('offers "finished" only on a seated booking', async () => {
    await setup([booking('a', 'seated', Date.now() - 3600_000)])
    expect(el().querySelector('[data-testid="bk-finished"]')).toBeTruthy()
    expect(el().querySelector('[data-testid="bk-seated"]')).toBeNull()
  })

  it('a BAD_STATUS answer shows bk_bad_status and reloads', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000)])
    ;(bookingData['setStatus'] as jasmine.Spy).and.resolveTo({ ok: false, code: 'BAD_STATUS' })
    ;(el().querySelector('[data-testid="bk-seated"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(userMsg.onSetWarningMsg).toHaveBeenCalledWith('bk_bad_status')
    expect(bookingData['reloadFromStorage']).toHaveBeenCalled()
  })

  it('a confirmed row has the edit pencil and a cancelled row has none (plan 954)', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000), booking('b', 'cancelled', Date.now() + 3600_001)])
    const rows = el().querySelectorAll('[data-testid="booking-row"]')
    expect(rows[0].querySelector('[data-testid="bk-edit"]')).toBeTruthy()
    expect(rows[1].querySelector('[data-testid="bk-edit"]')).toBeNull()
  })

  it('asks before cancelling, with a confirm button that says what it does (plan 934)', async () => {
    await setup([booking('a', 'confirmed', Date.now() + 3600_000)])
    ;(el().querySelector('[data-testid="bk-cancel"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(confirmOpen).toHaveBeenCalledWith('bk_cancel_confirm', { saveLabel: 'bk_cancel_yes', variant: 'danger' })
    expect(bookingData['setStatus']).toHaveBeenCalledWith('a', 'cancelled')
  })

  it('works the Sunday-first week out', () => {
    expect(weekStartIso('2026-11-12')).toBe('2026-11-08')
    expect(addDaysIso('2026-11-30', 1)).toBe('2026-12-01')
  })
})

@Component({ selector: 'app-floor-view', standalone: true, template: '<p data-testid="floor-stub"></p>' })
class FloorViewStub {
  readonly date = input.required<string>()
  readonly at = input<string | null>(null)
  readonly atChange = output<string | null>()
}

describe('BookingsPage floor view (plan 671)', () => {
  async function open(query: Record<string, string>, tables: boolean): Promise<HTMLElement> {
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    const params = convertToParamMap(query)
    TestBed.configureTestingModule({
      imports: [
        BookingsPage,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ChevronLeft, ChevronRight, ClipboardCheck })
      ],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(params), snapshot: { queryParamMap: params } } },
        { provide: ModuleService, useValue: { has: () => tables } },
        {
          provide: BookingDataService,
          useValue: { all_: signal([]), loadState_: signal('ready'), ensureLoaded: () => Promise.resolve() }
        },
        { provide: ConfirmModalService, useValue: { open: () => Promise.resolve(true) } },
        { provide: TranslationService, useValue: translation },
        { provide: UserMsgService, useValue: {} }
      ]
    })
    TestBed.overrideComponent(BookingsPage, {
      remove: { imports: [FloorViewComponent] },
      add: { imports: [FloorViewStub] }
    })
    const fixture = TestBed.createComponent(BookingsPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    return fixture.nativeElement
  }

  it('without the module there is no floor tab and ?view=floor shows the day view', async () => {
    const el = await open({ view: 'floor' }, false)
    expect(el.querySelectorAll('[role="tab"]').length).toBe(2)
    expect(el.textContent).not.toContain('bk_view_floor')
    expect(el.querySelector('[data-testid="floor-stub"]')).toBeNull()
    expect(el.querySelector('app-empty-state')?.textContent).toContain('bk_empty_day')
  })

  it('with the module the floor tab is offered and ?view=floor shows the room', async () => {
    const el = await open({ view: 'floor' }, true)
    expect(el.querySelectorAll('[role="tab"]').length).toBe(3)
    expect(el.querySelector('[data-testid="floor-stub"]')).toBeTruthy()
  })

  it('the default view is the room with the module and the day without it', async () => {
    expect((await open({}, true)).querySelector('[data-testid="floor-stub"]')).toBeTruthy()
    TestBed.resetTestingModule()
    expect((await open({}, false)).querySelector('[data-testid="floor-stub"]')).toBeNull()
  })

  it('?view=day still opens the day view for a business with tables', async () => {
    const el = await open({ view: 'day' }, true)
    expect(el.querySelector('[data-testid="floor-stub"]')).toBeNull()
  })
})

describe('BookingsPage tour without table service (plan 1034)', () => {
  it('keeps at least 2 steps, so the tour opens', async () => {
    const tours = (await (await fetch('/assets/data/tours.he.json')).json()) as TourDef[]
    const tour = tours.find((t) => t.id === 'bookings')!
    expect(tour.steps.filter((s) => !s.module).length).toBeGreaterThanOrEqual(2)
  })
})
