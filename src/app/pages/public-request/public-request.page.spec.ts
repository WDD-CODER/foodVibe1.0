import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router'
import { BehaviorSubject } from 'rxjs'
import { CalendarPlus, ClipboardCheck, LucideAngularModule, MessageCircle, Phone } from 'lucide-angular'
import { PublicRequestPage } from './public-request.page'
import { PublicRequestService, type PublicProfileResult } from './services/public-request.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { jerusalemDateTime } from '@schemas/front-desk/local-time'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

const PROFILE: PublicProfileResult = {
  state: 'ready',
  profile: {
    available: true,
    displayName: 'הבית',
    phone: '03-1234567',
    hours: [],
    kinds: [
      {
        kind: 'table',
        questions: [{ key: 'diet', label: 'תזונה', type: 'text', required: true }],
        rules: { maxPartySize: 10 }
      },
      { kind: 'tasting', questions: [], rules: {} }
    ]
  }
}

const oneKind = (i: number): PublicProfileResult => {
  if (PROFILE.state !== 'ready') throw new Error('fixture')
  return { state: 'ready', profile: { ...PROFILE.profile, kinds: [PROFILE.profile.kinds[i]] } }
}

describe('PublicRequestPage (plan 555)', () => {
  let fixture: ComponentFixture<PublicRequestPage>
  let api: { loadProfile: jasmine.Spy; send: jasmine.Spy; availability: jasmine.Spy }
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>

  type Internals = {
    state_: () => string
    step_: () => number
    kind_: { set(v: string): void }
    date_: { set(v: string): void }
    answers_: { set(v: Record<string, string>): void }
    name_: { set(v: string): void }
    phone_: { set(v: string): void }
    consent_: { set(v: boolean): void }
    goNext(): void
    submit(): Promise<void>
  }
  const cmp = (): Internals => fixture.componentInstance as unknown as Internals
  const el = (): HTMLElement => fixture.nativeElement
  const settle = async () => {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  /** Dictionary words a test needs; every other key reads as itself. */
  let words: Record<string, string> = {}
  beforeEach(() => (words = {}))

  async function setup(result: PublicProfileResult | Promise<never>): Promise<void> {
    api = {
      availability: jasmine.createSpy('availability').and.resolveTo({ ok: true, slots: [] }),
      loadProfile: jasmine
        .createSpy('loadProfile')
        .and.returnValue(result instanceof Promise ? result : Promise.resolve(result)),
      send: jasmine.createSpy('send').and.resolveTo({ ok: true, reference: 'ABCD1234', token: 'T'.repeat(32) })
    }
    query = new BehaviorSubject(convertToParamMap({}))
    TestBed.configureTestingModule({
      imports: [
        PublicRequestPage,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, CalendarPlus, ClipboardCheck, MessageCircle, Phone })
      ],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ slug: 'my-place' }) }, queryParamMap: query }
        },
        { provide: TranslationService, useValue: { translate: (k: string | undefined) => words[k ?? ''] ?? k ?? '' } },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
        }
      ]
    })
    TestBed.overrideComponent(PublicRequestPage, {
      set: { providers: [{ provide: PublicRequestService, useValue: api }] }
    })
    fixture = TestBed.createComponent(PublicRequestPage)
    await settle()
  }

  it('shows one app-loader while loading and an app-empty-state for an unknown slug (plan 708)', async () => {
    await setup(new Promise<never>(() => undefined))
    expect(el().querySelectorAll('app-loader').length).toBe(1)
    TestBed.resetTestingModule()
    await setup({ state: 'not_found' })
    expect(el().querySelectorAll('app-empty-state').length).toBe(1)
    expect(el().querySelector('app-loader')).toBeNull()
  })

  it('shows the business name, the kind picker with one toggle per kind, and the footer', async () => {
    await setup(PROFILE)
    expect(el().textContent).toContain('הבית')
    expect(el().querySelectorAll('[data-testid="pb-step-kind"] input[type="radio"]').length).toBe(2)
    expect(el().textContent).toContain('pb_powered_by')
    expect(el().querySelector('app-header')).toBeNull()
  })

  it('not found shows the not-found state; unavailable shows the business name', async () => {
    await setup({ state: 'not_found' })
    expect(el().textContent).toContain('pb_not_found')
    TestBed.resetTestingModule()
    await setup({ state: 'unavailable', displayName: 'הבית' })
    expect(el().querySelector('[data-testid="pb-unavailable"]')).toBeTruthy()
    expect(el().textContent).toContain('pb_powered_by')
  })

  it('the first step needs a kind; then the details step opens and a required answer blocks the next step', async () => {
    await setup(PROFILE)
    cmp().goNext()
    expect(cmp().step_()).toBe(1)
    cmp().kind_.set('table')
    cmp().goNext()
    query.next(convertToParamMap({ step: '2' }))
    await settle()
    expect(cmp().step_()).toBe(2)
    expect(el().querySelector('[data-testid="pb-step-details"]')).toBeTruthy()
    cmp().goNext()
    query.next(convertToParamMap({ step: '2' }))
    await settle()
    expect(cmp().step_()).toBe(2)
    cmp().answers_.set({ diet: 'צמחוני' })
    cmp().goNext()
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    expect(cmp().step_()).toBe(3)
    expect(el().querySelector('[data-testid="pb-step-contact"]')).toBeTruthy()
  })

  it('switching the kind lowers the party size to the new maximum (plan 952)', async () => {
    await setup(PROFILE)
    const form = fixture.componentInstance as unknown as {
      setKind(kind: string): void
      party_: { (): number; set(v: number): void }
    }
    form.setKind('tasting')
    form.party_.set(30)
    form.setKind('table')
    expect(form.party_()).toBe(10)
  })

  it('a single kind with a maximum of one starts at one guest (plan 952)', async () => {
    if (PROFILE.state !== 'ready') throw new Error('fixture')
    await setup({
      state: 'ready',
      profile: { ...PROFILE.profile, kinds: [{ kind: 'tasting', questions: [], rules: { maxPartySize: 1 } }] }
    })
    expect((fixture.componentInstance as unknown as { party_: () => number }).party_()).toBe(1)
  })

  it('a deep link to step 3 starts at step 1', async () => {
    await setup(PROFILE)
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    expect(cmp().step_()).toBe(1)
  })

  it('sends the request with consent and no label, then shows the reference and the status link', async () => {
    await setup(oneKind(0))
    expect(cmp().step_()).toBe(2)
    cmp().date_.set('2030-01-01')
    cmp().answers_.set({ diet: 'צמחוני' })
    cmp().goNext()
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    cmp().name_.set('דנה כהן')
    cmp().phone_.set('052-123 4567')
    cmp().consent_.set(true)
    await cmp().submit()
    await settle()
    const input = api.send.calls.mostRecent().args[1]
    expect(input).toEqual(
      jasmine.objectContaining({ kind: 'table', guestName: 'דנה כהן', guestPhone: '052-123 4567', consentTerms: true })
    )
    expect(input.answers).toEqual([{ questionKey: 'diet', value: 'צמחוני' }])
    expect(input.wanted.date).toBe('2030-01-01')
    expect(cmp().state_()).toBe('done')
    expect(el().querySelector('[data-testid="pb-reference"]')?.textContent).toContain('pb_reference')
    expect(el().querySelector('[data-testid="pb-status-link"]')).toBeTruthy()
  })

  describe('the guest message box (plan 931)', () => {
    async function toStep3(): Promise<void> {
      await setup(oneKind(1))
      cmp().goNext()
      query.next(convertToParamMap({ step: '3' }))
      await settle()
      cmp().name_.set('דנה כהן')
      cmp().phone_.set('0521234567')
      cmp().consent_.set(true)
      await settle()
    }

    it('step 3 shows the box, capped at 1000 characters', async () => {
      await toStep3()
      const box = el().querySelector<HTMLTextAreaElement>('[data-testid="pb-message"]')
      expect(box).toBeTruthy()
      expect(box?.getAttribute('maxlength')).toBe('1000')
      expect(el().querySelector('label[for="pb-message"]')?.textContent).toContain('pb_message_title')
    })

    it('says under the box where the answer comes back (plan 961)', async () => {
      await toStep3()
      expect(el().querySelector('[data-testid="pb-message-note"]')?.textContent).toContain('pb_message_note')
    })

    it('the confirmation of another kind says where the reply appears (plan 961)', async () => {
      await toStep3()
      await cmp().submit()
      await settle()
      expect(el().querySelector('[data-testid="pb-reply-hint"]')?.textContent).toContain('pb_done_reply_hint')
      expect(el().querySelector('[data-testid="pb-status-link"]')).toBeTruthy()
    })

    it('sends the text as message, and sends none when the box is empty', async () => {
      await toStep3()
      const box = el().querySelector<HTMLTextAreaElement>('[data-testid="pb-message"]')!
      box.value = 'שלום, אשמח להצעה'
      box.dispatchEvent(new Event('input'))
      await settle()
      await cmp().submit()
      expect(api.send.calls.mostRecent().args[1].message).toBe('שלום, אשמח להצעה')
    })

    it('an empty box sends no message key', async () => {
      await toStep3()
      await cmp().submit()
      expect('message' in api.send.calls.mostRecent().args[1]).toBeFalse()
    })
  })

  it('does not send without the consent box', async () => {
    await setup(oneKind(1))
    cmp().goNext()
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    cmp().name_.set('דנה כהן')
    cmp().phone_.set('0521234567')
    await cmp().submit()
    expect(api.send).not.toHaveBeenCalled()
  })

  it('a 429 shows the too-many message and keeps the form', async () => {
    await setup(oneKind(1))
    api.send.and.resolveTo({ ok: false, code: 'TOO_MANY', issues: [] })
    cmp().goNext()
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    cmp().name_.set('דנה כהן')
    cmp().phone_.set('0521234567')
    cmp().consent_.set(true)
    await cmp().submit()
    await settle()
    expect(el().textContent).toContain('pb_too_many')
    expect(cmp().state_()).toBe('ready')
  })

  it('without tableBooking: no availability read, the time field stays and the body has no areaKey', async () => {
    await setup(oneKind(0))
    cmp().date_.set('2030-01-01')
    cmp().answers_.set({ diet: 'x' })
    await settle()
    expect(api.availability).not.toHaveBeenCalled()
    expect(el().querySelector('[data-testid="pb-times"]')).toBeNull()
    cmp().goNext()
    query.next(convertToParamMap({ step: '3' }))
    await settle()
    cmp().name_.set('דנה כהן')
    cmp().phone_.set('0521234567')
    cmp().consent_.set(true)
    await cmp().submit()
    await settle()
    const input = api.send.calls.mostRecent().args[1]
    expect('areaKey' in input).toBeFalse()
    expect(input.wanted).toEqual({ date: '2030-01-01', partySize: 2 })
    expect(el().textContent).toContain('pb_done_title')
  })

  describe('plan 934: Hebrew choices, past dates, hours and phone', () => {
    const chef = (): PublicProfileResult => {
      if (PROFILE.state !== 'ready') throw new Error('fixture')
      return {
        state: 'ready',
        profile: {
          ...PROFILE.profile,
          phone: '04-8123456',
          hours: [
            { days: 'א-ה', time: '12:00–23:00' },
            { days: 'ו', time: '12:00–16:00' }
          ],
          kinds: [
            {
              kind: 'event',
              questions: [
                {
                  key: 'kitchen_on_site',
                  label: 'fd_q_kitchen_on_site',
                  type: 'choice',
                  required: false,
                  options: ['fd_opt_yes', 'fd_opt_no']
                }
              ],
              rules: {}
            }
          ]
        }
      }
    }

    it('the choice list reads in Hebrew and sends the key', async () => {
      words = { fd_q_kitchen_on_site: 'יש מטבח במקום?', fd_opt_yes: 'כן', fd_opt_no: 'לא' }
      await setup(chef())
      const questions = (
        cmp() as unknown as { extraQuestions_: () => { choices: { value: string; label: string }[] }[] }
      ).extraQuestions_()
      expect(questions[0].choices).toEqual([
        { value: 'fd_opt_yes', label: 'כן' },
        { value: 'fd_opt_no', label: 'לא' }
      ])
      cmp().date_.set('2030-01-01')
      cmp().answers_.set({ kitchen_on_site: 'fd_opt_yes' })
      cmp().goNext()
      query.next(convertToParamMap({ step: '3' }))
      await settle()
      cmp().name_.set('דנה כהן')
      cmp().phone_.set('0521234567')
      cmp().consent_.set(true)
      await cmp().submit()
      expect(api.send.calls.mostRecent().args[1].answers).toEqual([
        { questionKey: 'kitchen_on_site', value: 'fd_opt_yes' }
      ])
    })

    it('a date before today shows the reason and the next step stays closed', async () => {
      words = { pb_date_past: 'התאריך הזה כבר עבר — בחרו תאריך עתידי' }
      await setup(chef())
      cmp().date_.set('2020-01-01')
      await settle()
      expect(el().textContent).toContain('התאריך הזה כבר עבר — בחרו תאריך עתידי')
      cmp().goNext()
      query.next(convertToParamMap({ step: '3' }))
      await settle()
      expect(cmp().step_()).toBe(2)
      cmp().date_.set('2030-01-01')
      await settle()
      expect(el().textContent).not.toContain('התאריך הזה כבר עבר')
    })

    it('shows the opening hours and a call link with the phone', async () => {
      await setup(chef())
      const hours = el().querySelector('[data-testid="pb-hours"]')?.textContent
      expect(hours).toContain('א-ה 12:00–23:00')
      expect(hours).toContain('ו 12:00–16:00')
      const link = el().querySelector('[data-testid="pb-phone-link"]')
      expect(link?.getAttribute('href')).toBe('tel:048123456')
      expect(link?.textContent).toContain('04-8123456')
    })
  })

  describe('the lead-time note on the real date box (plan 960)', () => {
    const lead = (minLeadHours: number): PublicProfileResult => {
      if (PROFILE.state !== 'ready') throw new Error('fixture')
      return {
        state: 'ready',
        profile: { ...PROFILE.profile, kinds: [{ kind: 'tasting', questions: [], rules: { minLeadHours } }] }
      }
    }
    const iso = (daysAhead: number): string => jerusalemDateTime(Date.now() + daysAhead * 86_400_000).date
    const notes = () => el().querySelector('[data-testid="pb-notes"]')
    const type = async (value: string) => {
      const box = el().querySelector<HTMLInputElement>('#pb-date')!
      box.value = value
      box.dispatchEvent(new Event('input'))
      await settle()
    }
    const typeDate = (daysAhead: number) => type(iso(daysAhead).split('-').reverse().join(''))
    const pickDate = async (daysAhead: number) => {
      const picker = el().querySelector<HTMLInputElement>('.date-field-picker')!
      picker.value = iso(daysAhead)
      picker.dispatchEvent(new Event('change'))
      await settle()
    }
    const open = async (minLeadHours: number) => {
      words = {
        fd_reason_too_soon: 'מוקדם מדי — צריך לפחות {hours} שעות מראש',
        fd_reason_too_soon_days: 'מוקדם מדי — צריך לפחות {days} ימים מראש',
        fd_reason_too_soon_day: 'מוקדם מדי — צריך לפחות יום אחד מראש'
      }
      // A mouse screen, whatever this PC reports: on a touch screen the text box is read-only and cannot be typed in.
      const real = window.matchMedia.bind(window)
      spyOn(window, 'matchMedia').and.callFake((q: string) =>
        q === '(pointer: coarse)' ? ({ matches: false, media: q } as MediaQueryList) : real(q)
      )
      await setup(lead(minLeadHours))
    }

    it('words 336 hours as 14 days', async () => {
      await open(336)
      await typeDate(3)
      expect(el().querySelectorAll('[data-testid="pb-notes"] li').length).toBe(1)
      expect(notes()?.textContent).toContain('14')
      expect(notes()?.textContent).toContain('ימים')
      expect(notes()?.textContent).not.toContain('336')
    })

    it('the note follows the typed date: goes when far enough, returns, and goes with an empty box', async () => {
      await open(336)
      await typeDate(3)
      expect(notes()).toBeTruthy()
      await typeDate(30)
      expect(notes()).toBeNull()
      await typeDate(3)
      expect(notes()).toBeTruthy()
      await type('')
      expect(notes()).toBeNull()
    })

    it('the note follows a date picked in the calendar', async () => {
      await open(336)
      await pickDate(3)
      expect(notes()).toBeTruthy()
      await pickDate(30)
      expect(notes()).toBeNull()
    })

    it('keeps the hours wording below a day', async () => {
      await open(2)
      await typeDate(-1)
      expect(notes()?.textContent).toContain('2 שעות')
      expect(notes()?.textContent).not.toContain('ימים')
    })

    it('says one day, not "1 days", for 24 hours', async () => {
      await open(24)
      await typeDate(-1)
      expect(notes()?.textContent).toContain('יום אחד')
      expect(notes()?.textContent).not.toContain('1 ימים')
    })
  })

  describe('table mode (plan 670)', () => {
    const tableProfile = (): PublicProfileResult => {
      if (PROFILE.state !== 'ready') throw new Error('fixture')
      return {
        state: 'ready',
        profile: {
          ...PROFILE.profile,
          kinds: [
            { kind: 'table', questions: [{ key: 'seating', label: 'ישיבה', type: 'text', required: false }], rules: {} }
          ],
          tableBooking: {
            areas: [
              { key: 'areaa1', name: 'בפנים' },
              { key: 'areab2', name: 'בחוץ' }
            ]
          }
        }
      }
    }
    const slots = (...t: [string, boolean][]) => ({
      ok: true,
      slots: t.map(([time, available]) => ({ time, available }))
    })
    const chip = (t: string) => el().querySelector(`[data-testid="pb-time-${t}"] input`) as HTMLInputElement

    it('shows the hours as chips; a taken one is disabled; the seating question is hidden; areas show', async () => {
      await setup(tableProfile())
      api.availability.and.resolveTo(slots(['19:00', false], ['20:00', true]))
      cmp().date_.set('2030-01-01')
      await settle()
      expect(api.availability).toHaveBeenCalledWith('my-place', '2030-01-01', 2, undefined)
      expect(chip('19:00').disabled || chip('19:00').getAttribute('aria-disabled') === 'true').toBeTrue()
      expect(chip('20:00').disabled || chip('20:00').getAttribute('aria-disabled') === 'true').toBeFalse()
      expect(el().querySelector('#pb-time')).toBeNull()
      expect(el().querySelector('#pb-q-seating')).toBeNull()
      expect(el().querySelectorAll('[data-testid="pb-areas"] input').length).toBe(3)
    })

    it('a change of date or area reads again and clears an hour that is no longer free', async () => {
      await setup(tableProfile())
      api.availability.and.resolveTo(slots(['20:00', true]))
      cmp().date_.set('2030-01-01')
      await settle()
      chip('20:00').click()
      await settle()
      expect((cmp() as unknown as { time_: () => string }).time_()).toBe('20:00')
      api.availability.and.resolveTo(slots(['20:00', false], ['21:00', true]))
      cmp().date_.set('2030-01-02')
      await settle()
      expect(api.availability).toHaveBeenCalledTimes(2)
      expect((cmp() as unknown as { time_: () => string }).time_()).toBe('')
      api.availability.and.resolveTo(slots(['21:00', true]))
      ;(el().querySelectorAll('[data-testid="pb-areas"] input')[1] as HTMLInputElement).click()
      await settle()
      expect(api.availability).toHaveBeenCalledTimes(3)
      expect(api.availability.calls.mostRecent().args[3]).toBe('areaa1')
    })

    it('a full day shows the line and the next free time, which selects that date and hour', async () => {
      await setup(tableProfile())
      api.availability.and.callFake((_s: string, date: string) =>
        Promise.resolve(
          date === '2030-01-01'
            ? { ok: true, slots: [{ time: '20:00', available: false }], next: { date: '2030-01-03', time: '19:30' } }
            : slots(['19:30', true])
        )
      )
      cmp().date_.set('2030-01-01')
      await settle()
      expect(el().querySelector('[data-testid="pb-times-full"]')).toBeTruthy()
      const next = el().querySelector('[data-testid="pb-next-free"]') as HTMLButtonElement
      expect(next.textContent).toContain('pb_next_free')
      next.click()
      await settle()
      expect((cmp() as unknown as { date_: () => string }).date_()).toBe('2030-01-03')
      expect(chip('19:30').checked).toBeTrue()
    })

    it('a failed read shows a retry; too many shows no retry', async () => {
      await setup(tableProfile())
      api.availability.and.resolveTo({ ok: false, code: 'FAILED' })
      cmp().date_.set('2030-01-01')
      await settle()
      expect(el().querySelector('[data-testid="pb-times-retry"]')).toBeTruthy()
      api.availability.and.resolveTo({ ok: false, code: 'TOO_MANY' })
      ;(el().querySelector('[data-testid="pb-times-retry"]') as HTMLButtonElement).click()
      await settle()
      expect(el().textContent).toContain('pb_too_many')
      expect(el().querySelector('[data-testid="pb-times-retry"]')).toBeNull()
    })

    async function toContact(): Promise<void> {
      api.availability.and.resolveTo(slots(['20:00', true]))
      cmp().date_.set('2030-01-01')
      await settle()
      chip('20:00').click()
      ;(el().querySelectorAll('[data-testid="pb-areas"] input')[2] as HTMLInputElement).click()
      await settle()
      cmp().goNext()
      query.next(convertToParamMap({ step: '3' }))
      await settle()
      cmp().name_.set('דנה כהן')
      cmp().phone_.set('0521234567')
      cmp().consent_.set(true)
    }

    it('sends the area key and no seating answer; confirmed shows the confirmed card and the calendar button', async () => {
      await setup(tableProfile())
      api.send.and.resolveTo({
        ok: true,
        reference: 'ABCD1234',
        token: 'T'.repeat(32),
        confirmed: true,
        booking: { date: '2030-01-01', time: '20:00', partySize: 2 }
      })
      await toContact()
      await cmp().submit()
      await settle()
      const input = api.send.calls.mostRecent().args[1]
      expect(input.areaKey).toBe('areab2')
      expect(input.answers).toEqual([])
      expect(input.wanted.time).toBe('20:00')
      expect(el().querySelector('[data-testid="pb-done-title"]')?.textContent).toContain('pb_done_confirmed_title')
      expect(el().querySelector('[data-testid="pb-calendar"]')).toBeTruthy()
      expect(el().querySelector('[data-testid="pb-reply-hint"]')?.textContent).toContain('pb_done_reply_hint')
    })

    describe('failures say their action (plan 997)', () => {
      const userMsg = () => TestBed.inject(UserMsgService) as jasmine.SpyObj<UserMsgService>
      const click = async (id: string) => {
        ;(el().querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click()
        await settle()
      }
      const stubClipboard = (writeText: () => Promise<void>) =>
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      afterEach(() => delete (navigator as unknown as { clipboard?: unknown }).clipboard)

      async function confirmedBooking(date = '2030-01-01'): Promise<void> {
        await setup(tableProfile())
        api.send.and.resolveTo({
          ok: true,
          reference: 'ABCD1234',
          token: 'T'.repeat(32),
          confirmed: true,
          booking: { date, time: '20:00', partySize: 2 }
        })
        await toContact()
        await cmp().submit()
        await settle()
      }

      it('a refused copy says the copy failed', async () => {
        await confirmedBooking()
        stubClipboard(() => Promise.reject(new Error('denied')))
        await click('pb-copy')
        expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('copy_failed')
      })

      it('an accepted copy says the link was copied', async () => {
        await confirmedBooking()
        stubClipboard(() => Promise.resolve())
        await click('pb-copy')
        expect(userMsg().onSetSuccessMsg).toHaveBeenCalledOnceWith('fd_link_copied')
        expect(userMsg().onSetErrorMsg).not.toHaveBeenCalled()
      })

      it('a calendar file that cannot be built says the calendar add failed', async () => {
        await confirmedBooking('not-a-date')
        await click('pb-calendar')
        expect(userMsg().onSetErrorMsg).toHaveBeenCalledOnceWith('calendar_add_failed')
      })
    })

    it('confirmed: false shows the waiting title and no calendar button', async () => {
      await setup(tableProfile())
      api.send.and.resolveTo({ ok: true, reference: 'ABCD1234', token: 'T'.repeat(32), confirmed: false })
      await toContact()
      await cmp().submit()
      await settle()
      expect(el().querySelector('[data-testid="pb-done-title"]')?.textContent).toContain('pb_done_waiting_title')
      expect(el().querySelector('[data-testid="pb-calendar"]')).toBeNull()
      expect(el().querySelector('[data-testid="pb-reply-hint"]')?.textContent).toContain('pb_done_reply_hint')
    })

    it('409 NO_TABLE returns to step 2 with the alternatives as chips', async () => {
      await setup(tableProfile())
      api.send.and.resolveTo({
        ok: false,
        code: 'NO_TABLE',
        issues: [],
        alternatives: [{ date: '2030-01-01', time: '21:00' }]
      })
      await toContact()
      await cmp().submit()
      query.next(convertToParamMap({ step: '2' }))
      await settle()
      expect(cmp().step_()).toBe(2)
      expect(el().querySelector('[data-testid="pb-time-taken"]')).toBeTruthy()
      const alt = el().querySelector('[data-testid="pb-alt"]') as HTMLButtonElement
      expect(alt.textContent).toContain('01/01 21:00')
      api.availability.and.resolveTo(slots(['21:00', true]))
      alt.click()
      await settle()
      expect(chip('21:00').checked).toBeTrue()
    })
  })
})
