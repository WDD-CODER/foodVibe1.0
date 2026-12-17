import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { HttpClient } from '@angular/common/http'
import { from } from 'rxjs'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { Business } from '@schemas/entities'
import type { BusinessKind } from '@schemas/modules-pure'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { PermissionService } from '@services/permission.service'
import { BusinessSettingsTabComponent } from './business-settings-tab.component'
import { stubPhoneWidth } from 'src/testing/phone-width'

const MONTH_TARGETS = { foodPct: 32, labourPct: 33, primePct: 65, fixedPct: 25, profitPct: 10 }

const BUSINESS: Business = {
  _id: 'b1',
  name: 'x',
  ownerId: 'o1',
  createdAt: 1,
  internal: false,
  lastSyncedMasterVersion: 0,
  settings: {
    profitTargetPct: 25,
    safetyMarginPct: 10,
    overrunThresholdPct: 10,
    priceRiseAlertPct: 7,
    vatRatePct: 18,
    dealerType: 'murshe'
  }
}

describe('BusinessSettingsTabComponent', () => {
  // The Karma frame is wider than a phone since plan 874 (≤599px); these cases check the phone layout.
  beforeEach(() => stubPhoneWidth())

  let fixture: ComponentFixture<BusinessSettingsTabComponent>
  let business_: ReturnType<typeof signal<Business | null>>
  let updateSettings: jasmine.Spy
  let updateKind: jasmine.Spy
  let userMsg: jasmine.SpyObj<UserMsgService>
  let fetchUsage: jasmine.Spy
  const staff_ = signal(false)
  const AI_TEXTS: Record<string, string> = {
    settings_ai_line: 'נוצלו {{used}} מתוך {{total}} קריאות AI · מתחדש ב-{{date}}',
    settings_ai_scans_unlimited: 'סריקות חשבוניות החודש: {{used}} (ללא הגבלה)',
    settings_ai_scans_limited: 'סריקות חשבוניות החודש: {{used}} מתוך {{total}}'
  }
  const MINE = { allowance: 300, used: 0, remaining: 300, unlimited: false, scope: 'business', renewsOn: '2026-12-01' }
  const usage = (extra: object) => ({
    date: '2026-11-20',
    count: 0,
    budget: 0,
    used: 0,
    remaining: 0,
    models: [],
    ...extra
  })

  beforeEach(() => {
    staff_.set(false)
    fetchUsage = jasmine
      .createSpy('fetchUsage')
      .and.resolveTo(usage({ mine: MINE, scans: { used: 0, allowance: null, remaining: null } }))
    business_ = signal<Business | null>(BUSINESS)
    updateSettings = jasmine.createSpy('updateSettings').and.callFake(async (settings: Business['settings']) => {
      business_.update((business) => (business ? { ...business, settings } : business))
    })
    updateKind = jasmine.createSpy('updateKind').and.callFake(async (kind: BusinessKind) => {
      business_.update((business) => (business ? { ...business, businessKind: kind } : business))
      return ['monthly_plan']
    })
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
    TestBed.configureTestingModule({
      imports: [BusinessSettingsTabComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: BusinessService, useValue: { business_: business_.asReadonly(), updateSettings, updateKind } },
        { provide: PermissionService, useValue: { isStaff_: staff_ } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['warn']) },
        { provide: HttpClient, useValue: { get: () => from(fetchUsage()) } },
        { provide: TranslationService, useValue: { translate: (key: string) => AI_TEXTS[key] ?? key } }
      ]
    })
  })

  /** Creates the tab and waits for the AI usage read. Most tests call this through `create()`. */
  async function create(): Promise<void> {
    fixture = TestBed.createComponent(BusinessSettingsTabComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }
  beforeEach(async () => create())

  const text = (id: string) => el().querySelector(`[data-testid="${id}"]`)?.textContent?.trim()

  describe("this month's AI use (plan 797)", () => {
    async function recreate(): Promise<void> {
      fixture.destroy()
      await create()
    }

    it('shows used, total and the renewal date, and unlimited scans', () => {
      expect(text('settings-ai-calls')).toBe('נוצלו 0 מתוך 300 קריאות AI · מתחדש ב-01/12')
      expect(text('settings-ai-scans')).toBe('סריקות חשבוניות החודש: 0 (ללא הגבלה)')
    })

    it('shows a used count', async () => {
      fetchUsage.and.resolveTo(
        usage({ mine: { ...MINE, used: 1, remaining: 299 }, scans: { used: 1, allowance: null, remaining: null } })
      )
      await recreate()
      expect(text('settings-ai-calls')).toContain('נוצלו 1 מתוך 300')
      expect(text('settings-ai-scans')).toBe('סריקות חשבוניות החודש: 1 (ללא הגבלה)')
    })

    it('shows limited scans as used of total', async () => {
      fetchUsage.and.resolveTo(usage({ mine: MINE, scans: { used: 0, allowance: 1, remaining: 1 } }))
      await recreate()
      expect(text('settings-ai-scans')).toBe('סריקות חשבוניות החודש: 0 מתוך 1')
    })

    it('shows nothing without mine and nothing before the read ends', async () => {
      fetchUsage.and.resolveTo(usage({}))
      await recreate()
      expect(el().querySelector('[data-testid="settings-ai-usage"]')).toBeNull()
      expect(el().querySelector('[data-testid="settings-ai-failed"]')).toBeNull()
      fixture.destroy()
      fixture = TestBed.createComponent(BusinessSettingsTabComponent)
      fixture.detectChanges()
      expect(el().querySelector('[data-testid="settings-ai-usage"]')).toBeNull()
    })

    it('shows a short error line when the read fails and the form stays usable', async () => {
      fetchUsage.and.rejectWith(new Error('offline'))
      await recreate()
      expect(text('settings-ai-failed')).toBe('settings_ai_load_failed')
      expect(input('profitTargetPct').value).toBe('25')
    })
  })

  const el = () => fixture.nativeElement as HTMLElement
  const input = (key: string) => el().querySelector(`[data-testid="business-${key}"]`) as HTMLInputElement
  const saveBtn = () => el().querySelector('[data-testid="business-settings-save"]') as HTMLButtonElement
  function type(key: string, value: string): void {
    const field = input(key)
    field.value = value
    field.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  it('shows the stored numbers and keeps save disabled while nothing changed', () => {
    expect(input('profitTargetPct').value).toBe('25')
    expect(input('safetyMarginPct').value).toBe('10')
    expect(input('overrunThresholdPct').value).toBe('10')
    expect(input('priceRiseAlertPct').value).toBe('7')
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('shows the defaults when the business has no settings object yet', () => {
    business_.set({ ...BUSINESS, settings: undefined })
    fixture.detectChanges()
    expect(input('profitTargetPct').value).toBe('25')
    expect(input('priceRiseAlertPct').value).toBe('5')
  })

  it('100 in the target shows the field error and disables save', () => {
    type('profitTargetPct', '100')
    expect(el().querySelector('[data-testid="business-error-profitTargetPct"]')?.textContent).toContain(
      'pct_range_0_99'
    )
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('0 in the overrun threshold is refused with the overrun range message', () => {
    type('overrunThresholdPct', '0')
    expect(el().querySelector('[data-testid="business-error-overrunThresholdPct"]')?.textContent).toContain(
      'pct_range_overrun'
    )
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('0 in the price-rise alert is refused with the overrun range message', () => {
    type('priceRiseAlertPct', '0')
    expect(el().querySelector('[data-testid="business-error-priceRiseAlertPct"]')?.textContent).toContain(
      'pct_range_overrun'
    )
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('a valid change enables save, sends all six settings and toasts', async () => {
    type('profitTargetPct', '30')
    expect(saveBtn().getAttribute('aria-disabled')).toBeNull()
    await fixture.componentInstance.save()
    expect(updateSettings).toHaveBeenCalledWith({
      profitTargetPct: 30,
      safetyMarginPct: 10,
      overrunThresholdPct: 10,
      priceRiseAlertPct: 7,
      vatRatePct: 18,
      dealerType: 'murshe',
      monthTargets: MONTH_TARGETS,
      deliveryCommission: { woltPct: 0, tenBisPct: 0 }
    })
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('settings_saved')
    fixture.detectChanges()
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('shows the VAT rate 18 and the dealer type murshe by default (plan 723)', () => {
    business_.set({ ...BUSINESS, settings: undefined })
    fixture.detectChanges()
    expect(input('vatRatePct').value).toBe('18')
    expect(fixture.componentInstance.form.controls.dealerType.value).toBe('murshe')
    expect(el().querySelector('[data-testid="business-dealerType-row"]')?.textContent).toContain('dealer_type_murshe')
  })

  it('101 in the VAT rate shows the range error and disables save (plan 723)', () => {
    type('vatRatePct', '101')
    expect(el().querySelector('[data-testid="business-error-vatRatePct"]')?.textContent).toContain('vat_rate_range')
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  /** Picks a dealer type the way the user does: open the select, press the option. */
  function pickDealer(type: string): void {
    const row = el().querySelector('[data-testid="business-dealerType-row"]')!
    ;(row.querySelector('.custom-select-trigger') as HTMLButtonElement).click()
    fixture.detectChanges()
    const options = Array.from(row.querySelectorAll<HTMLButtonElement>('[role="option"]'))
    options.find((option) => option.textContent?.trim() === `dealer_type_${type}`)!.click()
    fixture.detectChanges()
  }
  const saveWhy = () => (fixture.componentInstance as unknown as { saveWhy_(): string | null }).saveWhy_()

  it('picking only another dealer type frees save, and picking the stored one blocks it again (plan 879)', async () => {
    const cmp = fixture.componentInstance
    expect(saveWhy()).toBe('why_nothing_to_save')
    pickDealer('patur')
    expect(saveBtn().getAttribute('aria-disabled')).toBeNull()
    expect(saveWhy()).toBeNull()
    expect(cmp.hasRealChanges()).toBeTrue()
    pickDealer('murshe')
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
    expect(saveWhy()).toBe('why_nothing_to_save')
    expect(cmp.hasRealChanges()).toBeFalse()
    pickDealer('patur')
    saveBtn().click()
    await fixture.whenStable()
    expect(updateSettings).toHaveBeenCalledOnceWith({
      profitTargetPct: 25,
      safetyMarginPct: 10,
      overrunThresholdPct: 10,
      priceRiseAlertPct: 7,
      vatRatePct: 18,
      dealerType: 'patur',
      monthTargets: MONTH_TARGETS,
      deliveryCommission: { woltPct: 0, tenBisPct: 0 }
    })
  })

  it('«חברה בע״מ» can be picked and saves dealerType company (plan 879)', async () => {
    pickDealer('company')
    expect(saveBtn().getAttribute('aria-disabled')).toBeNull()
    saveBtn().click()
    await fixture.whenStable()
    expect(updateSettings).toHaveBeenCalledOnceWith(jasmine.objectContaining({ dealerType: 'company' }))
  })

  it('shows the five month targets with the Israeli band beside each (plan 727)', () => {
    const month = (key: string) => el().querySelector(`[data-testid="business-month-${key}"]`) as HTMLInputElement
    expect(['foodPct', 'labourPct', 'primePct', 'fixedPct', 'profitPct'].map((k) => month(k).value)).toEqual([
      '32',
      '33',
      '65',
      '25',
      '10'
    ])
    const group = el().querySelector('[data-testid="business-month-targets"]')!.textContent!
    expect(group).toContain('mp_settings_targets_title')
    expect(group).toContain('mp_band')
    expect(group).toContain('mp_band_max')
  })

  it('changing one month target frees save, and typing the stored one blocks it again (plan 727, 879)', async () => {
    const cmp = fixture.componentInstance
    expect(saveWhy()).toBe('why_nothing_to_save')
    type('month-profitPct', '8')
    expect(saveBtn().getAttribute('aria-disabled')).toBeNull()
    expect(saveWhy()).toBeNull()
    expect(cmp.hasRealChanges()).toBeTrue()
    type('month-profitPct', '10')
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
    expect(saveWhy()).toBe('why_nothing_to_save')
    expect(cmp.hasRealChanges()).toBeFalse()
    type('month-profitPct', '8')
    await cmp.save()
    expect(updateSettings).toHaveBeenCalledWith(
      jasmine.objectContaining({ monthTargets: { ...MONTH_TARGETS, profitPct: 8 }, profitTargetPct: 25 })
    )
  })

  it('shows the stored delivery commissions (plan 866)', () => {
    business_.set({
      ...BUSINESS,
      settings: { ...BUSINESS.settings!, deliveryCommission: { woltPct: 25, tenBisPct: 28 } }
    })
    fixture.detectChanges()
    expect(input('commission-wolt').value).toBe('25')
    expect(input('commission-tenbis').value).toBe('28')
  })

  it('changing a commission enables save and sends it (plan 866)', async () => {
    const cmp = fixture.componentInstance
    expect(cmp.hasRealChanges()).toBeFalse()
    type('commission-wolt', '25')
    expect(cmp.hasRealChanges()).toBeTrue()
    expect(saveBtn().getAttribute('aria-disabled')).toBeNull()
    await cmp.save()
    expect(updateSettings).toHaveBeenCalledWith(
      jasmine.objectContaining({ deliveryCommission: { woltPct: 25, tenBisPct: 0 } })
    )
  })

  it('100 in a commission shows the range error and disables save (plan 866)', () => {
    type('commission-wolt', '100')
    expect(el().querySelector('[data-testid="business-error-business-commission-wolt"]')?.textContent).toContain(
      'delivery_commission_range'
    )
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
  })

  it('101 in a month target disables save (plan 727)', () => {
    const box = el().querySelector('[data-testid="business-month-foodPct"]') as HTMLInputElement
    box.value = '101'
    box.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(fixture.componentInstance.form.controls.monthTargets.controls.foodPct.hasError('max')).toBeTrue()
    // aria-disabled alone stays set without the range check (nothing to save), so read the reason it gives.
    saveBtn().click()
    expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
    const tipId = saveBtn().getAttribute('aria-describedby')!
    expect(document.getElementById(tipId)?.textContent).toContain('why_settings_fix_invalid')
    expect(updateSettings).not.toHaveBeenCalled()
  })

  it('a server refusal shows the invalid-settings toast', async () => {
    updateSettings.and.rejectWith({ status: 400 })
    type('profitTargetPct', '30')
    await fixture.componentInstance.save()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('settings_invalid')
    expect(userMsg.onSetSuccessMsg).not.toHaveBeenCalled()
  })

  it('a 403 adds no second toast (the interceptor already showed one)', async () => {
    updateSettings.and.rejectWith({ status: 403 })
    type('profitTargetPct', '30')
    await fixture.componentInstance.save()
    expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
  })

  describe('business type (plan 799)', () => {
    const change = (value: string) =>
      (fixture.componentInstance as unknown as { changeKind(v: string): Promise<void> }).changeKind(value)

    it('an existing business with no type offers «לא נבחר» and four types', () => {
      const select = el().querySelector('[data-testid="business-kind-row"] app-custom-select')
      expect(select).not.toBeNull()
      const options = (fixture.componentInstance as unknown as { kindOptions_(): { value: string }[] }).kindOptions_()
      expect(options.map((o) => o.value)).toEqual(['', 'private_chef', 'catering', 'restaurant', 'combined'])
      expect(updateKind).not.toHaveBeenCalled()
    })

    it('saves on change, toasts and lists the modules the type would add, changing no module', async () => {
      await change('restaurant')
      fixture.detectChanges()
      expect(updateKind).toHaveBeenCalledOnceWith('restaurant')
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('business_kind_saved')
      expect(text('business-kind-missing')).toBe('business_kind_missing_modules')
    })

    it('a failed save shows an error toast and puts the previous value back', async () => {
      updateKind.and.rejectWith({ status: 500 })
      await change('catering')
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('business_kind_save_failed')
      const control = (fixture.componentInstance as unknown as { kindControl: { value: string } }).kindControl
      expect(control.value).toBe('')
    })
  })

  it('the form is centred in a wide page: equal, positive inline margins (plan 469 H1)', () => {
    const host = fixture.nativeElement as HTMLElement
    host.style.display = 'block'
    host.style.inlineSize = '1280px'
    document.body.appendChild(host)
    try {
      const root = host.querySelector('.business-form') as HTMLElement
      const style = getComputedStyle(root)
      expect(parseFloat(style.marginInlineStart)).toBeGreaterThan(0)
      expect(style.marginInlineStart).toBe(style.marginInlineEnd)
    } finally {
      host.remove()
    }
  })

  describe('role rates (plan 830)', () => {
    const rateBtn = (id: string) => el().querySelector(`[data-testid="${id}"]`) as HTMLButtonElement
    const typeRate = (id: string, value: string) => {
      const field = el().querySelector(`[data-testid="${id}"]`) as HTMLInputElement
      field.value = value
      field.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const cookRow = () => {
      rateBtn('labour-rate-add').click()
      fixture.detectChanges()
      typeRate('labour-rate-name-0', 'טבח')
      typeRate('labour-rate-value-0', '80')
    }

    it('starts with the empty line and a disabled save', () => {
      expect(text('labour-rates-empty')).toBe('labour_rates_empty')
      expect(rateBtn('labour-rate-save').getAttribute('aria-disabled')).toBe('true')
    })

    it('adds a row, validates the name, and saves with the stored numbers unchanged', async () => {
      type('profitTargetPct', '40') // unsaved typing in the main form must not be sent
      cookRow()
      expect(rateBtn('labour-rate-save').getAttribute('aria-disabled')).toBeNull()
      await fixture.componentInstance.saveRates()
      expect(updateSettings).toHaveBeenCalledTimes(1)
      const sent = updateSettings.calls.mostRecent().args[0]
      expect(sent.profitTargetPct).toBe(25)
      expect(sent.labourRates.length).toBe(1)
      expect(sent.labourRates[0]).toEqual(jasmine.objectContaining({ name: 'טבח', rate: 80, unit: 'hour' }))
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('labour_rates_saved')
    })

    it('an empty or duplicate name disables save', () => {
      cookRow()
      rateBtn('labour-rate-add').click()
      fixture.detectChanges()
      typeRate('labour-rate-name-1', ' טבח ')
      expect(rateBtn('labour-rate-save').getAttribute('aria-disabled')).toBe('true')
      typeRate('labour-rate-name-1', 'מלצר')
      expect(rateBtn('labour-rate-save').getAttribute('aria-disabled')).toBeNull()
    })

    it('a negative rate keeps the old value', () => {
      cookRow()
      typeRate('labour-rate-value-0', '-5')
      const rows = (fixture.componentInstance as unknown as { rates_: () => { rate: number }[] }).rates_()
      expect(rows[0].rate).toBe(80)
    })

    it('unsaved rates count as real changes, and a confirmed removal drops the row', async () => {
      expect(fixture.componentInstance.hasRealChanges()).toBeFalse()
      cookRow()
      expect(fixture.componentInstance.hasRealChanges()).toBeTrue()
      const confirm = spyOn(TestBed.inject(ConfirmModalService), 'open').and.resolveTo(true)
      rateBtn('labour-rate-remove-0').click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(confirm).toHaveBeenCalled()
      expect(text('labour-rates-empty')).toBe('labour_rates_empty')
    })
  })

  describe('staff see it read-only (plan 919)', () => {
    beforeEach(async () => {
      fixture.destroy()
      staff_.set(true)
      await create()
    })

    it('shows the locked business name with the owner-only reason and the AI usage card', () => {
      const name = el().querySelector('[data-testid="business-name-input"]') as HTMLInputElement
      expect(name.value).toBe('x')
      expect(name.readOnly).toBeTrue()
      expect(name.getAttribute('aria-disabled')).toBe('true')
      expect(text('settings-ai-calls')).toContain('נוצלו 0 מתוך 300')
    })

    it('shows none of the number, commission, month target or labour rate blocks', () => {
      for (const id of [
        'business-settings-form',
        'business-profitTargetPct',
        'business-month-targets',
        'business-delivery-commission',
        'labour-rates',
        'business-settings-save'
      ]) {
        expect(el().querySelector(`[data-testid="${id}"]`))
          .withContext(id)
          .toBeNull()
      }
    })
  })
})
