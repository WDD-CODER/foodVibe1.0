import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { CalendarPlus, ClipboardCheck, LucideAngularModule, MessageCircle, Phone } from 'lucide-angular'
import { PublicRequestStatusPage } from './public-request-status.page'
import { PublicRequestService, type PublicRequestStatus, type StatusResult } from '../services/public-request.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

const status = (over: Partial<PublicRequestStatus> = {}): PublicRequestStatus => ({
  reference: 'ABCD1234',
  kind: 'table',
  status: 'qualified',
  wanted: { date: '2030-01-01', partySize: 4 },
  guestName: 'דנה',
  createdAt: 1,
  displayName: 'הבית',
  phone: '03-1234567',
  ...over
})

describe('PublicRequestStatusPage (plan 555)', () => {
  let fixture: ComponentFixture<PublicRequestStatusPage>
  let api: { getStatus: jasmine.Spy; cancel: jasmine.Spy; confirm: jasmine.Spy }
  let confirm: { open: jasmine.Spy }
  const el = (): HTMLElement => fixture.nativeElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function setup(first: StatusResult, confirmed = true): Promise<void> {
    api = {
      confirm: jasmine.createSpy('confirm'),
      getStatus: jasmine.createSpy('getStatus').and.resolveTo(first),
      cancel: jasmine.createSpy('cancel').and.resolveTo({ ok: true, status: status({ status: 'cancelled' }) })
    }
    confirm = { open: jasmine.createSpy('open').and.resolveTo(confirmed) }
    TestBed.configureTestingModule({
      imports: [
        PublicRequestStatusPage,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, CalendarPlus, ClipboardCheck, MessageCircle, Phone })
      ],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ slug: 'my-place', token: 'T'.repeat(32) }) } }
        },
        { provide: TranslationService, useValue: { translate: (k: string | undefined) => k ?? '' } },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
        },
        { provide: ConfirmModalService, useValue: confirm }
      ]
    })
    TestBed.overrideComponent(PublicRequestStatusPage, {
      set: { providers: [{ provide: PublicRequestService, useValue: api }] }
    })
    fixture = TestBed.createComponent(PublicRequestStatusPage)
    await settle()
  }

  it('a waiting request shows the waiting status and the cancel button', async () => {
    await setup({ ok: true, status: status() })
    expect(el().querySelector('[data-testid="pb-status-text"]')?.textContent).toContain('pb_status_waiting')
    expect(el().querySelector('[data-testid="pb-cancel"]')).toBeTruthy()
    expect(el().textContent).toContain('pb_powered_by')
  })

  it('shows the replies in time order under the reply title (plan 931)', async () => {
    await setup({
      ok: true,
      status: status({
        replies: [
          { at: 1, text: 'ראשונה' },
          { at: 2, text: 'שנייה' }
        ]
      })
    })
    expect(el().querySelector('[data-testid="pb-replies"] h3')?.textContent).toContain('pb_replies_title')
    const texts = Array.from(el().querySelectorAll('[data-testid="pb-reply"]')).map((p) => p.textContent?.trim())
    expect(texts).toEqual(['ראשונה', 'שנייה'])
  })

  it('an answer with no replies shows no reply block (plan 931)', async () => {
    await setup({ ok: true, status: status({ replies: [] }) })
    expect(el().querySelector('[data-testid="pb-replies"]')).toBeNull()
  })

  it('cancel asks first, then shows the cancelled status without the button', async () => {
    await setup({ ok: true, status: status() })
    ;(el().querySelector('[data-testid="pb-cancel"]') as HTMLButtonElement).click()
    await settle()
    expect(confirm.open).toHaveBeenCalledWith('pb_cancel_confirm', { saveLabel: 'pb_cancel' })
    expect(api.cancel).toHaveBeenCalledTimes(1)
    expect(el().querySelector('[data-testid="pb-status-text"]')?.textContent).toContain('pb_status_cancelled')
    expect(el().querySelector('[data-testid="pb-cancel"]')).toBeNull()
  })

  it('a declined confirm cancels nothing', async () => {
    await setup({ ok: true, status: status() }, false)
    ;(el().querySelector('[data-testid="pb-cancel"]') as HTMLButtonElement).click()
    await settle()
    expect(api.cancel).not.toHaveBeenCalled()
  })

  it('409 reloads the status', async () => {
    await setup({ ok: true, status: status() })
    api.cancel.and.resolveTo({ ok: false, code: 'ALREADY_DECIDED' })
    api.getStatus.and.resolveTo({
      ok: true,
      status: status({
        status: 'approved',
        booking: { date: '2030-01-01', time: '19:00', partySize: 4, status: 'confirmed' }
      })
    })
    ;(el().querySelector('[data-testid="pb-cancel"]') as HTMLButtonElement).click()
    await settle()
    expect(api.getStatus).toHaveBeenCalledTimes(2)
    expect(el().querySelector('[data-testid="pb-status-text"]')?.textContent).toContain('pb_status_approved')
    expect(el().querySelector('[data-testid="pb-booking"]')?.textContent).toContain('19:00')
    expect(el().querySelector('[data-testid="pb-cancel"]')).toBeNull()
  })

  describe('manage a confirmed booking (plan 670)', () => {
    const booked = (over: Record<string, unknown> = {}) =>
      status({
        status: 'approved',
        booking: { date: '2030-01-01', time: '19:00', partySize: 4, status: 'confirmed', ...over }
      })

    it('the arrival button calls confirm and then shows the confirmed line', async () => {
      await setup({ ok: true, status: booked({ guestConfirmed: false, canCancel: true }) })
      api.confirm.and.resolveTo({ ok: true, status: booked({ guestConfirmed: true, canCancel: true }) })
      ;(el().querySelector('[data-testid="pb-confirm"]') as HTMLButtonElement).click()
      await settle()
      expect(api.confirm).toHaveBeenCalledTimes(1)
      expect(el().querySelector('[data-testid="pb-confirm"]')).toBeNull()
      expect(el().querySelector('[data-testid="pb-arrival-confirmed"]')?.textContent).toContain('pb_arrival_confirmed')
    })

    it('guestConfirmed true shows the line from the start; the calendar button shows', async () => {
      await setup({ ok: true, status: booked({ guestConfirmed: true, canCancel: true }) })
      expect(el().querySelector('[data-testid="pb-arrival-confirmed"]')).toBeTruthy()
      expect(el().querySelector('[data-testid="pb-calendar"]')).toBeTruthy()
    })

    it('canCancel true shows the cancel button; it asks, cancels and shows the cancelled status', async () => {
      await setup({ ok: true, status: booked({ guestConfirmed: false, canCancel: true }) })
      ;(el().querySelector('[data-testid="pb-cancel-booking"]') as HTMLButtonElement).click()
      await settle()
      expect(confirm.open).toHaveBeenCalledWith('pb_cancel_booking_confirm', { saveLabel: 'pb_cancel_booking' })
      expect(api.cancel).toHaveBeenCalledTimes(1)
      expect(el().querySelector('[data-testid="pb-status-text"]')?.textContent).toContain('pb_status_cancelled')
    })

    it('a TOO_LATE answer shows the too-late line and hides the button', async () => {
      await setup({ ok: true, status: booked({ guestConfirmed: false, canCancel: true }) })
      api.cancel.and.resolveTo({ ok: false, code: 'TOO_LATE' })
      ;(el().querySelector('[data-testid="pb-cancel-booking"]') as HTMLButtonElement).click()
      await settle()
      expect(el().querySelector('[data-testid="pb-cancel-too-late"]')).toBeTruthy()
      expect(el().querySelector('[data-testid="pb-cancel-booking"]')).toBeNull()
    })

    it('canCancel false shows the too-late line and no button', async () => {
      await setup({ ok: true, status: booked({ guestConfirmed: false, canCancel: false }) })
      expect(el().querySelector('[data-testid="pb-cancel-too-late"]')).toBeTruthy()
      expect(el().querySelector('[data-testid="pb-cancel-booking"]')).toBeNull()
    })

    it('a booking without the two fields shows none of the new controls', async () => {
      await setup({ ok: true, status: booked() })
      expect(el().querySelector('[data-testid="pb-confirm"]')).toBeNull()
      expect(el().querySelector('[data-testid="pb-cancel-booking"]')).toBeNull()
      expect(el().querySelector('[data-testid="pb-cancel-too-late"]')).toBeNull()
      expect(el().querySelector('[data-testid="pb-arrival-confirmed"]')).toBeNull()
    })
  })

  describe('failures say their action (plan 997)', () => {
    const booked = (date = '2030-01-01') =>
      status({
        status: 'approved',
        booking: { date, time: '19:00', partySize: 4, status: 'confirmed', guestConfirmed: false, canCancel: true }
      })
    const userMsg = () => TestBed.inject(UserMsgService) as jasmine.SpyObj<UserMsgService>
    const click = async (id: string) => {
      ;(el().querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
      await settle()
    }

    it('a failed request cancel says the cancel failed', async () => {
      await setup({ ok: true, status: status() })
      api.cancel.and.resolveTo({ ok: false, code: 'FAILED' })
      await click('pb-cancel')
      expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('pb_cancel_failed')
    })

    it('a failed booking cancel says the cancel failed', async () => {
      await setup({ ok: true, status: booked() })
      api.cancel.and.resolveTo({ ok: false, code: 'FAILED' })
      await click('pb-cancel-booking')
      expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('pb_cancel_failed')
    })

    it('a failed arrival confirm still says it was not sent', async () => {
      await setup({ ok: true, status: booked() })
      api.confirm.and.resolveTo({ ok: false, code: 'FAILED' })
      await click('pb-confirm')
      expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('pb_send_failed')
    })

    it('a calendar file that cannot be built says the calendar add failed', async () => {
      await setup({ ok: true, status: booked('not-a-date') })
      await click('pb-calendar')
      expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('calendar_add_failed')
    })
  })

  describe('the replies arrive without a reload (plan 961)', () => {
    let visibility: 'visible' | 'hidden'

    beforeEach(() => {
      visibility = 'visible'
      spyOnProperty(document, 'visibilityState').and.callFake(() => visibility)
      jasmine.clock().install()
    })
    afterEach(() => jasmine.clock().uninstall())

    const waitingLine = () => el().querySelector('[data-testid="pb-replies-waiting"]')
    const pass = async (ms = 30_000) => {
      jasmine.clock().tick(ms)
      await settle()
    }

    it('a request with no reply says where it will appear', async () => {
      await setup({ ok: true, status: status() })
      expect(waitingLine()?.textContent).toContain('pb_replies_waiting')
    })

    it('a finished request says nothing about a reply to come', async () => {
      await setup({ ok: true, status: status({ status: 'cancelled' }) })
      expect(waitingLine()).toBeNull()
    })

    it('asks again after 30 seconds, shows the new reply and drops the waiting line', async () => {
      await setup({ ok: true, status: status() })
      api.getStatus.and.resolveTo({ ok: true, status: status({ replies: [{ at: 1, text: 'תודה' }] }) })
      await pass(29_999)
      expect(api.getStatus).toHaveBeenCalledTimes(1)
      await pass(1)
      expect(api.getStatus).toHaveBeenCalledTimes(2)
      expect(el().querySelector('[data-testid="pb-replies"]')?.textContent).toContain('תודה')
      expect(waitingLine()).toBeNull()
      expect(el().querySelector('app-loader')).toBeNull()
    })

    for (const open of ['new', 'qualified', 'needs_info', 'approved'] as const) {
      it(`keeps asking every 30 seconds while the status is ${open}`, async () => {
        await setup({ ok: true, status: status({ status: open }) })
        await pass()
        await pass()
        expect(api.getStatus).toHaveBeenCalledTimes(3)
      })
    }

    for (const done of ['declined', 'cancelled', 'expired'] as const) {
      it(`does not ask again when the status is ${done}`, async () => {
        await setup({ ok: true, status: status({ status: done }) })
        await pass(90_000)
        expect(api.getStatus).toHaveBeenCalledTimes(1)
      })
    }

    it('stops asking once a refresh says the request is finished', async () => {
      await setup({ ok: true, status: status() })
      api.getStatus.and.resolveTo({ ok: true, status: status({ status: 'declined' }) })
      await pass()
      await pass()
      expect(api.getStatus).toHaveBeenCalledTimes(2)
    })

    it('stops asking when the page is destroyed', async () => {
      await setup({ ok: true, status: status() })
      fixture.destroy()
      jasmine.clock().tick(90_000)
      document.dispatchEvent(new Event('visibilitychange'))
      expect(api.getStatus).toHaveBeenCalledTimes(1)
    })

    it('a failed refresh keeps the screen and shows no error', async () => {
      await setup({ ok: true, status: status() })
      api.getStatus.and.resolveTo({ ok: false, code: 'FAILED' })
      await pass()
      expect(api.getStatus).toHaveBeenCalledTimes(2)
      expect(el().querySelector('[data-testid="pb-status-text"]')?.textContent).toContain('pb_status_waiting')
      expect(el().textContent).not.toContain('pb_load_failed')
      expect(TestBed.inject(UserMsgService).onSetErrorMsg).not.toHaveBeenCalled()
    })

    it('waits while the tab is hidden and asks at once when it is visible again', async () => {
      await setup({ ok: true, status: status() })
      visibility = 'hidden'
      await pass(90_000)
      expect(api.getStatus).toHaveBeenCalledTimes(1)
      visibility = 'visible'
      document.dispatchEvent(new Event('visibilitychange'))
      await settle()
      expect(api.getStatus).toHaveBeenCalledTimes(2)
    })
  })

  it('not found shows the not-found message', async () => {
    await setup({ ok: false, code: 'NOT_FOUND' })
    expect(el().textContent).toContain('pb_request_not_found')
  })
})
