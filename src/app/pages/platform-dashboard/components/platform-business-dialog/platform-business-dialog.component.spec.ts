import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { History, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { PlatformAdminService } from '@services/platform-admin.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { describePlatformChange, PlatformBusinessDialogComponent } from './platform-business-dialog.component'
import { PlatformBusinessDialogService } from './platform-business-dialog.service'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** The text the shared tooltip on this element carries (what the browser `title` used to hold). */
function tipOf(fixture: ComponentFixture<unknown>, el: Element | null | undefined): string | null {
  const found = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find((d) => d.nativeElement === el)
  const value = found?.injector.get(TooltipDirective).appTooltip()
  return typeof value === 'string' ? value : null
}

describe('PlatformBusinessDialogComponent (plan 620)', () => {
  let update: jasmine.Spy
  let history: jasmine.Spy
  let erase: jasmine.Spy
  let confirmOpen: jasmine.Spy
  let reload: jasmine.Spy
  let activeBusinessId = 'other'
  let success: string[]
  let errors: string[]
  let service: PlatformBusinessDialogService
  let result: Promise<boolean>
  let el: HTMLElement
  let component: PlatformBusinessDialogComponent
  let fixture: ComponentFixture<PlatformBusinessDialogComponent>

  function setup(
    row: { aiMonthlyScans?: number | null; aiScansThisMonth?: number } = {},
    translate: (k: string | undefined) => string = (k) => k ?? ''
  ): void {
    success = []
    errors = []
    update = jasmine.createSpy('updatePlatform').and.resolveTo()
    history = jasmine.createSpy('getPlatformHistory').and.resolveTo([])
    erase = jasmine.createSpy('eraseLearnedData').and.resolveTo({
      promoted: 1,
      drafts: 2,
      aliasesPulled: 0,
      aliasesDeleted: 0,
      profilesPulled: 0,
      profilesDeleted: 0
    })
    confirmOpen = jasmine.createSpy('open').and.resolveTo(true)
    reload = jasmine.createSpy('reload')
    TestBed.configureTestingModule({
      imports: [PlatformBusinessDialogComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, History })],
      providers: [
        {
          provide: PlatformAdminService,
          useValue: { updatePlatform: update, getPlatformHistory: history, eraseLearnedData: erase, rows_: () => [] }
        },
        { provide: BusinessService, useValue: { business_: () => ({ _id: activeBusinessId }), reload } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: TranslationService, useValue: { translate } },
        {
          provide: UserMsgService,
          useValue: { onSetSuccessMsg: (m: string) => success.push(m), onSetErrorMsg: (m: string) => errors.push(m) }
        },
        { provide: LoggingService, useValue: { error: () => {} } }
      ]
    })
    service = TestBed.inject(PlatformBusinessDialogService)
    result = service.open({
      businessId: 'b1',
      name: 'עסק',
      modules: ['events', 'event_logistics', 'frontdesk', 'ai_create'],
      aiPrivate: false,
      aiMonthlyTokenCap: 500,
      aiTokensThisMonth: 40,
      aiMonthlyCalls: null,
      aiCallsThisMonth: 7,
      aiMonthlyScans: null,
      aiScansThisMonth: 3,
      aiScanTokensThisMonth: 120,
      ...row
    })
    fixture = TestBed.createComponent(PlatformBusinessDialogComponent)
    fixture.detectChanges()
    el = fixture.nativeElement
    component = fixture.componentInstance
  }

  const api = (): {
    toggleModule(key: string, on: boolean): void
    cap_: { set(v: string): void }
    calls_: { set(v: string): void }
    scans_: { set(v: string): void }
    callsInvalid_(): boolean
    scansInvalid_(): boolean
    private_: { set(v: boolean): void }
    reason_: { set(v: string): void }
    reasonError_(): string | null
    capInvalid_(): boolean
    save(): Promise<void>
  } => component as never

  it("plan 799: the apply button ticks the type's missing modules, unticks none, and saves the type", async () => {
    setup()
    const kindApi = component as unknown as {
      kind_: { set(v: string): void }
      toggleModule(key: string, on: boolean): void
      modules_(): string[]
    }
    expect(el.querySelector('[data-testid="biz-kind-apply"]')).toBeNull()
    kindApi.toggleModule('ai_create', false)
    kindApi.kind_.set('restaurant')
    fixture.detectChanges()
    const button = el.querySelector('[data-testid="biz-kind-apply"]') as HTMLButtonElement
    expect(button).not.toBeNull()
    button.click()
    fixture.detectChanges()
    // restaurant: frontdesk, ai_create, dish_analysis, monthly_plan — the ticked events and logistics stay on
    expect(kindApi.modules_()).toEqual(
      jasmine.arrayContaining(['events', 'event_logistics', 'frontdesk', 'ai_create', 'dish_analysis', 'monthly_plan'])
    )
    expect(el.querySelector('[data-testid="biz-kind-apply"]')).toBeNull()
    api().reason_.set('pilot')
    await api().save()
    const body = update.calls.mostRecent().args[1]
    expect(body.businessKind).toBe('restaurant')
    expect(body.modules).toEqual(jasmine.arrayContaining(['dish_analysis', 'monthly_plan', 'events']))
  })

  it('plan 799: the history line names a type change', () => {
    const t = (k: string): string => k
    expect(describePlatformChange({ field: 'businessKind', from: '', to: 'catering' }, t)).toBe(
      'platform_biz_kind — business_kind_unset → business_kind_catering'
    )
  })

  it('reloads the business after a save for the business the admin is in (plan 646)', async () => {
    activeBusinessId = 'b1'
    setup()
    api().private_.set(true)
    api().reason_.set('pilot')
    await api().save()
    expect(update).toHaveBeenCalled()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload after a save for another business (plan 646)', async () => {
    activeBusinessId = 'other'
    setup()
    api().private_.set(true)
    api().reason_.set('pilot')
    await api().save()
    expect(update).toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('sends nothing without a reason of at least 3 characters', async () => {
    setup()
    api().private_.set(true)
    api().reason_.set('ab')
    await api().save()
    expect(update).not.toHaveBeenCalled()
  })

  it('sends only the changed fields with the trimmed reason', async () => {
    setup()
    api().private_.set(true)
    api().reason_.set('  pilot  ')
    await api().save()
    expect(update).toHaveBeenCalledOnceWith('b1', { aiPrivate: true, reason: 'pilot' })
    expect(success).toEqual(['platform_fd_saved'])
    expect(await result).toBeTrue()
  })

  it('unticking events also removes event_logistics, in MODULE_KEYS order', async () => {
    setup()
    api().toggleModule('events', false)
    api().reason_.set('no events')
    await api().save()
    expect(update).toHaveBeenCalledOnceWith('b1', { modules: ['frontdesk', 'ai_create'], reason: 'no events' })
  })

  it('an emptied cap is sent as null', async () => {
    setup()
    api().cap_.set('')
    api().reason_.set('no cap')
    await api().save()
    expect(update).toHaveBeenCalledOnceWith('b1', { aiMonthlyTokenCap: null, reason: 'no cap' })
  })

  it('a cap that is not a whole number sends nothing', async () => {
    setup()
    api().cap_.set('1.5')
    api().reason_.set('bad cap')
    await api().save()
    expect(api().capInvalid_()).toBeTrue()
    expect(update).not.toHaveBeenCalled()
  })

  describe('monthly AI calls and invoice scans (plan 797)', () => {
    it("shows this month's use and starts with scans and calls empty, no unlimited tick", () => {
      setup()
      expect(el.querySelector('[data-testid="biz-scans-unlimited"]')).toBeNull()
      const scans = el.querySelector('[data-testid="biz-scans"]') as HTMLInputElement
      expect(scans.disabled).toBeFalse()
      expect(scans.value).toBe('')
      expect((el.querySelector('[data-testid="biz-calls"]') as HTMLInputElement).value).toBe('')
      expect(el.querySelector('[data-testid="biz-calls-used"]')?.textContent).toContain('platform_ai_calls_used')
      expect(el.querySelector('[data-testid="biz-scans-used"]')?.textContent).toContain('platform_ai_scans_used')
    })

    it('sends a valid number of calls', async () => {
      setup()
      api().calls_.set('2')
      api().reason_.set('pilot')
      await api().save()
      expect(update).toHaveBeenCalledOnceWith('b1', { aiMonthlyCalls: 2, reason: 'pilot' })
    })

    it('rejects a negative, fractional, text or too large number of calls and sends nothing', async () => {
      setup()
      api().reason_.set('pilot')
      for (const bad of ['-1', '1.5', 'abc', '100001']) {
        api().calls_.set(bad)
        await api().save()
        expect(api().callsInvalid_()).toBeTrue()
      }
      expect(update).not.toHaveBeenCalled()
    })

    it('zero is a limit and saves 0', async () => {
      setup()
      api().scans_.set('0')
      api().reason_.set('limit')
      await api().save()
      expect(update).toHaveBeenCalledOnceWith('b1', { aiMonthlyScans: 0, reason: 'limit' })
    })

    it('sends a limited scan number', async () => {
      setup()
      api().scans_.set('1')
      api().reason_.set('limit')
      await api().save()
      expect(update).toHaveBeenCalledOnceWith('b1', { aiMonthlyScans: 1, reason: 'limit' })
    })

    it('typing a number then clearing the box on an unlimited business changes nothing to send', async () => {
      setup()
      api().scans_.set('5')
      api().scans_.set('')
      api().reason_.set('back')
      await api().save()
      expect(update).not.toHaveBeenCalled()
    })

    it('text in the scans box is invalid', async () => {
      setup()
      api().scans_.set('abc')
      api().reason_.set('x')
      await api().save()
      expect(api().scansInvalid_()).toBeTrue()
      expect(update).not.toHaveBeenCalled()
    })

    it('a scan number above 1000000 is invalid', async () => {
      setup()
      api().scans_.set('1000001')
      api().reason_.set('x')
      await api().save()
      expect(update).not.toHaveBeenCalled()
    })

    describe('the used line follows the typed limit (plan 886)', () => {
      const words: Record<string, string> = {
        platform_ai_scans_used_unlimited: 'נסרקו {{used}} החודש · {{tokens}} טוקנים · ללא הגבלה',
        platform_ai_scans_used_limit: 'נסרקו {{used}} מתוך {{limit}} החודש · נשארו {{left}} · {{tokens}} טוקנים'
      }
      const open = (aiMonthlyScans: number | null): void =>
        setup({ aiMonthlyScans, aiScansThisMonth: 1 }, (k) => words[k ?? ''] ?? k ?? '')
      const line = (): string => el.querySelector('[data-testid="biz-scans-used"]')?.textContent?.trim() ?? ''

      it('says unlimited for an empty limit', () => {
        open(null)
        expect(line()).toBe('נסרקו 1 החודש · 120 טוקנים · ללא הגבלה')
      })

      it('shows the limit and what is left', () => {
        open(3)
        expect(line()).toBe('נסרקו 1 מתוך 3 החודש · נשארו 2 · 120 טוקנים')
      })

      it('shows no scans left for a limit of 0', () => {
        open(0)
        expect(line()).toBe('נסרקו 1 מתוך 0 החודש · נשארו 0 · 120 טוקנים')
      })

      it('follows the typed value before saving', () => {
        open(null)
        api().scans_.set('5')
        fixture.detectChanges()
        expect(line()).toBe('נסרקו 1 מתוך 5 החודש · נשארו 4 · 120 טוקנים')
        api().scans_.set('')
        fixture.detectChanges()
        expect(line()).toContain('ללא הגבלה')
        expect(update).not.toHaveBeenCalled()
      })
    })

    it('a failed save keeps the dialog open with a toast', async () => {
      setup()
      update.and.rejectWith(new HttpErrorResponse({ status: 500 }))
      api().calls_.set('3')
      api().reason_.set('xyz')
      await api().save()
      expect(errors).toEqual(['save_failed'])
      expect(service.isOpen_()).toBeTrue()
    })
  })

  it('marks the reason field on a 400 and stays open', async () => {
    setup()
    update.and.rejectWith(new HttpErrorResponse({ status: 400 }))
    api().private_.set(true)
    api().reason_.set('xyz')
    await api().save()
    expect(api().reasonError_()).toBe('field_required')
    expect(errors).toEqual([])
    expect(service.isOpen_()).toBeTrue()
  })

  it('toasts save_failed on a 500 and keeps the dialog open', async () => {
    setup()
    update.and.rejectWith(new HttpErrorResponse({ status: 500 }))
    api().private_.set(true)
    api().reason_.set('xyz')
    await api().save()
    expect(errors).toEqual(['save_failed'])
    expect(service.isOpen_()).toBeTrue()
  })

  it('Cancel closes with false and sends no request', async () => {
    setup()
    ;(el.querySelector('[data-testid="biz-cancel"]') as HTMLButtonElement).click()
    expect(await result).toBeFalse()
    expect(update).not.toHaveBeenCalled()
  })

  it('Cancel after a change asks first and stays open on "stay" (plan 783)', async () => {
    setup()
    confirmOpen.and.resolveTo(false)
    api().cap_.set('900')
    fixture.detectChanges()
    ;(el.querySelector('[data-testid="biz-cancel"]') as HTMLButtonElement).click()
    await fixture.whenStable()
    expect(confirmOpen).toHaveBeenCalledOnceWith('unsaved_changes_confirm', jasmine.anything())
    expect(service.isOpen_()).toBeTrue()
  })

  describe('tooltips (plan 644)', () => {
    it('shows no hint text; the private label and the erase button carry tooltips', () => {
      setup()
      // only the screen-reader description (visually hidden) may hold the hint text
      const shown = Array.from(el.querySelectorAll('*')).filter(
        (n) =>
          !n.closest('.visually-hidden') &&
          Array.from(n.childNodes).some(
            (c) => c.nodeType === Node.TEXT_NODE && c.textContent?.includes('platform_ai_private_hint')
          )
      )
      expect(shown.length).toBe(0)
      const label = el.querySelector('[data-testid="biz-private-label"]') as HTMLElement
      expect(tipOf(fixture, label)).toBe('platform_ai_private_hint')
      const box = el.querySelector('[data-testid="biz-private"]') as HTMLElement
      const tipId = box.getAttribute('aria-describedby')!
      expect(el.querySelector(`#${tipId}`)?.textContent?.trim()).toBe('platform_ai_private_hint')
      const eraseBtn = el.querySelector('[data-testid="biz-erase-learned"]') as HTMLElement
      expect(tipOf(fixture, eraseBtn)).toBe('platform_erase_learned_tip')
      const eraseTip = eraseBtn.getAttribute('aria-describedby')!
      expect(el.querySelector(`#${eraseTip}`)?.textContent?.trim()).toBe('platform_erase_learned_tip')
    })

    it('a history row renders the change in pbd-history__change', async () => {
      setup()
      history.and.resolveTo([{ at: 1, by: 'u', byName: 'D', reason: 'r', changed: ['modules'] }])
      ;(el.querySelector('[data-testid="biz-history-open"]') as HTMLElement).click()
      await new Promise((r) => setTimeout(r))
      fixture.detectChanges()
      expect(el.querySelector('.pbd-history__change')).not.toBeNull()
    })
  })

  describe('history panel (plan 638)', () => {
    const q = (id: string): HTMLElement | null => el.querySelector(`[data-testid="${id}"]`)
    const click = async (id: string): Promise<void> => {
      ;(q(id) as HTMLElement).click()
      await new Promise((r) => setTimeout(r))
      fixtureDetect()
    }
    function fixtureDetect(): void {
      fixture.detectChanges()
    }
    const rows = [
      {
        at: 2000,
        by: 'u',
        byName: 'Dana',
        reason: 'newer reason',
        changed: ['modules'],
        changes: [{ field: 'aiPrivate', from: 'false', to: 'true' }]
      },
      { at: 1000, by: 'u', byName: 'Old', reason: 'old reason', changed: ['modules', 'aiPrivate'] }
    ]

    it('is closed on open: no panel, no request, and the button carries the tooltip', () => {
      setup()
      expect(q('biz-history')).toBeNull()
      expect(history).not.toHaveBeenCalled()
      const btn = q('biz-history-open') as HTMLButtonElement
      expect(tipOf(fixture, btn)).toBe('platform_history_tip')
      expect(btn.getAttribute('aria-label')).toBe('platform_history_tip')
    })

    it('pressing the button shows the panel and requests once; rows render in order', async () => {
      setup()
      history.and.resolveTo(rows)
      await click('biz-history-open')
      expect(q('biz-history')).not.toBeNull()
      expect(history).toHaveBeenCalledOnceWith('b1')
      const items = el.querySelectorAll('[data-testid="biz-history-row"]')
      expect(items.length).toBe(2)
      expect(items[0].textContent).toContain('Dana')
      expect(items[0].textContent).toContain('platform_history_private_on')
      expect(items[0].querySelector('[data-testid="biz-history-reason"]')?.textContent).toContain('newer reason')
      expect(items[1].textContent).toContain('platform_history_field_modules, platform_history_field_aiPrivate')
    })

    it('shows the empty text when there are no rows', async () => {
      setup()
      await click('biz-history-open')
      expect(el.querySelector('app-empty-state')).not.toBeNull()
    })

    it('a failed load shows the error text and the dialog still works', async () => {
      setup()
      history.and.rejectWith(new Error('x'))
      await click('biz-history-open')
      expect(q('biz-history-failed')?.textContent).toContain('platform_history_failed')
      api().private_.set(true)
      api().reason_.set('still works')
      await api().save()
      expect(update).toHaveBeenCalled()
    })

    it('the close button removes the panel, keeps the form, and opening again requests again', async () => {
      setup()
      api().reason_.set('typed')
      await click('biz-history-open')
      await click('biz-history-close')
      expect(q('biz-history')).toBeNull()
      expect((component as never as { reason_(): string }).reason_()).toBe('typed')
      await click('biz-history-open')
      expect(history).toHaveBeenCalledTimes(2)
    })

    it('describePlatformChange words each field and shows an unknown one raw', () => {
      const t = (k: string): string => k
      expect(describePlatformChange({ field: 'modules', from: 'events', to: 'frontdesk' }, t)).toContain(
        'module_frontdesk'
      )
      expect(describePlatformChange({ field: 'aiMonthlyTokenCap', from: '', to: '5000' }, t)).toBe(
        'platform_history_cap_change'
      )
      expect(describePlatformChange({ field: 'aiPrivate', from: 'true', to: 'false' }, t)).toBe(
        'platform_history_private_off'
      )
      expect(describePlatformChange({ field: 'learnedData', from: '', to: 'erased' }, t)).toBe(
        'platform_history_learned_erased'
      )
      expect(describePlatformChange({ field: 'zzz', from: '', to: '' }, t)).toBe('zzz')
    })
  })

  describe('erase learned data (plan 639)', () => {
    const q = (id: string): HTMLElement | null => el.querySelector(`[data-testid="${id}"]`)
    const flush = async (): Promise<void> => {
      await new Promise((r) => setTimeout(r))
      fixture.detectChanges()
    }
    const typeReason = (text: string): void => {
      const box = q('biz-erase-reason') as HTMLTextAreaElement
      box.value = text
      box.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const openBox = (): void => {
      ;(q('biz-erase-learned') as HTMLButtonElement).click()
      fixture.detectChanges()
    }

    it('the erase button opens the reason field; confirm stays disabled while the reason is empty', () => {
      setup()
      expect(q('biz-erase-box')).toBeNull()
      openBox()
      expect(q('biz-erase-box')).not.toBeNull()
      expect(q('biz-erase-confirm')!.getAttribute('aria-disabled')).toBe('true')
      typeReason('   ')
      expect(q('biz-erase-confirm')!.getAttribute('aria-disabled')).toBe('true')
      ;(q('biz-erase-confirm') as HTMLButtonElement).click()
      expect(confirmOpen).not.toHaveBeenCalled()
      typeReason('asked')
      expect(q('biz-erase-confirm')!.getAttribute('aria-disabled')).toBeNull()
    })

    it('confirm opens the popup naming the business; cancel sends nothing', async () => {
      setup()
      confirmOpen.and.resolveTo(false)
      openBox()
      typeReason('asked')
      ;(q('biz-erase-confirm') as HTMLButtonElement).click()
      await flush()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(confirmOpen.calls.argsFor(0)[0]).toBe('platform_erase_confirm'.replace('{name}', 'עסק'))
      expect(erase).not.toHaveBeenCalled()
    })

    it('confirm with a reason calls the service once and shows the counts text', async () => {
      setup()
      openBox()
      typeReason('  asked  ')
      ;(q('biz-erase-confirm') as HTMLButtonElement).click()
      await flush()
      expect(erase).toHaveBeenCalledOnceWith('b1', 'asked')
      expect(q('biz-erase-done')?.textContent).toContain('platform_erase_done')
      expect(q('biz-erase-failed')).toBeNull()
    })

    it('a failed call shows the error text and the dialog stays usable', async () => {
      setup()
      erase.and.rejectWith(new Error('x'))
      openBox()
      typeReason('asked')
      ;(q('biz-erase-confirm') as HTMLButtonElement).click()
      await flush()
      expect(q('biz-erase-failed')?.textContent).toContain('platform_erase_failed')
      api().private_.set(true)
      api().reason_.set('still works')
      await api().save()
      expect(update).toHaveBeenCalled()
    })

    it('requests the history again after a successful erase when the panel is open', async () => {
      setup()
      ;(q('biz-history-open') as HTMLButtonElement).click()
      await flush()
      expect(history).toHaveBeenCalledTimes(1)
      openBox()
      typeReason('asked')
      ;(q('biz-erase-confirm') as HTMLButtonElement).click()
      await flush()
      expect(history).toHaveBeenCalledTimes(2)
    })
  })
})
