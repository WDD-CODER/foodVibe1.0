import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { formatDate } from '@angular/common'
import { toSignal } from '@angular/core/rxjs-interop'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { cacheServerGeminiUsage, type GeminiUsage } from '@utils/gemini-usage.util'
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms'
import { BUSINESS_KINDS, type BusinessKind } from '@schemas/modules-pure'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { BusinessNameFormComponent } from '../business-name-form/business-name-form.component'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { BUSINESS_SETTINGS_DEFAULTS, type BusinessSettings, type DealerType, type LabourRate } from '@schemas/entities'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LucideAngularModule } from 'lucide-angular'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { MONTH_TARGET_KEYS } from '@schemas/month/month-rules'
import { MONTH_TARGET_FIELDS, bandLine } from '../../../monthly-plan/month-target-fields'

type SettingsField = Exclude<
  keyof BusinessSettings,
  'dealerType' | 'monthTargets' | 'labourRates' | 'deliveryCommission'
>

/** The stored settings with the defaults filled in; the role rates have their own list and save. */
type StoredSettings = Required<Omit<BusinessSettings, 'labourRates'>>

/** All six settings the form saves: the five number fields plus the dealer type (plan 723). */
const ALL_KEYS = [
  'profitTargetPct',
  'safetyMarginPct',
  'overrunThresholdPct',
  'priceRiseAlertPct',
  'vatRatePct',
  'dealerType'
] as const

const monthTargetValidators = [Validators.required, Validators.min(0), Validators.max(100)]
const commissionValidators = [Validators.required, Validators.min(0), Validators.max(99.9)]

/** One number field of the form: its label, help text and range-error dictionary keys. */
interface FieldDef {
  key: SettingsField
  labelKey: string
  helpKey: string
  errorKey: string
}

import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
@Component({
  selector: 'app-business-settings-tab',
  standalone: true,
  imports: [
    FormFieldComponent,
    NumberBoxDirective,
    ReactiveFormsModule,
    FormsModule,
    LucideAngularModule,
    TooltipDirective,
    TranslatePipe,
    BusinessNameFormComponent,
    SelectOnFocusDirective,
    CustomSelectComponent,
    DisabledWhyDirective
  ],
  templateUrl: './business-settings-tab.component.html',
  styleUrl: './business-settings-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BusinessSettingsTabComponent {
  // 1. INJECTED
  private readonly fb = inject(NonNullableFormBuilder)
  private readonly businessService = inject(BusinessService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly http = inject(HttpClient)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly permission = inject(PermissionService)
  /** Plan 919: staff see the name and the AI usage only; every number, rate and form is the owner's. */
  protected readonly isStaff_ = this.permission.isStaff_

  // 4. SIGNALS & CONSTANTS
  /** Client ranges are a little stricter than the server schema: one-decimal inputs cannot express open bounds. */
  readonly form = this.fb.group({
    profitTargetPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.profitTargetPct, [
      Validators.required,
      Validators.min(0),
      Validators.max(99.9)
    ]),
    safetyMarginPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.safetyMarginPct, [
      Validators.required,
      Validators.min(0),
      Validators.max(99.9)
    ]),
    overrunThresholdPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.overrunThresholdPct, [
      Validators.required,
      Validators.min(0.1),
      Validators.max(100)
    ]),
    priceRiseAlertPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.priceRiseAlertPct, [
      Validators.required,
      Validators.min(0.1),
      Validators.max(100)
    ]),
    vatRatePct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.vatRatePct, [
      Validators.required,
      Validators.min(0),
      Validators.max(100)
    ]),
    dealerType: this.fb.control<DealerType>(BUSINESS_SETTINGS_DEFAULTS.dealerType),
    /** Plan 727: the targets a new month starts from (a month keeps its own copy). */
    monthTargets: this.fb.group({
      foodPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.monthTargets.foodPct, monthTargetValidators),
      labourPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.monthTargets.labourPct, monthTargetValidators),
      primePct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.monthTargets.primePct, monthTargetValidators),
      fixedPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.monthTargets.fixedPct, monthTargetValidators),
      profitPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.monthTargets.profitPct, monthTargetValidators)
    }),
    /** Plan 866: what Wolt and 10bis take, in percent of the price without VAT. */
    deliveryCommission: this.fb.group({
      woltPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.deliveryCommission.woltPct, commissionValidators),
      tenBisPct: this.fb.control<number>(BUSINESS_SETTINGS_DEFAULTS.deliveryCommission.tenBisPct, commissionValidators)
    })
  })
  protected readonly commissionFields = [
    { key: 'woltPct', labelKey: 'delivery_commission_wolt', testId: 'business-commission-wolt' },
    { key: 'tenBisPct', labelKey: 'delivery_commission_tenbis', testId: 'business-commission-tenbis' }
  ] as const
  readonly monthTargetFields = MONTH_TARGET_FIELDS
  readonly dealerOptions = [
    { value: 'murshe', label: 'dealer_type_murshe' },
    { value: 'patur', label: 'dealer_type_patur' },
    { value: 'company', label: 'dealer_type_company' }
  ]
  readonly fields: FieldDef[] = [
    {
      key: 'profitTargetPct',
      labelKey: 'profit_target_pct',
      helpKey: 'profit_target_help',
      errorKey: 'pct_range_0_99'
    },
    {
      key: 'safetyMarginPct',
      labelKey: 'safety_margin_pct',
      helpKey: 'safety_margin_help',
      errorKey: 'pct_range_0_99'
    },
    {
      key: 'overrunThresholdPct',
      labelKey: 'overrun_threshold_pct',
      helpKey: 'overrun_threshold_help',
      errorKey: 'pct_range_overrun'
    },
    {
      key: 'priceRiseAlertPct',
      labelKey: 'price_rise_alert_pct',
      helpKey: 'price_rise_alert_help',
      errorKey: 'pct_range_overrun'
    },
    {
      key: 'vatRatePct',
      labelKey: 'vat_rate_pct',
      helpKey: 'vat_rate_help',
      errorKey: 'vat_rate_range'
    }
  ]
  protected readonly isSaving_ = signal(false)
  /** Plan 799: the business type saves the moment it changes; its own control, outside the form that needs «שמור». */
  protected readonly kindControl = this.fb.control<string>('')
  protected readonly kindSaving_ = signal(false)
  protected readonly kindMissing_ = signal<string | null>(null)
  private readonly storedKind_ = computed(() => this.businessService.business_()?.businessKind ?? null)
  protected readonly kindOptions_ = computed(() => [
    ...(this.storedKind_() ? [] : [{ value: '', label: 'business_kind_unset' }]),
    ...BUSINESS_KINDS.map((kind) => ({ value: kind, label: 'business_kind_' + kind }))
  ])
  protected readonly kindWhy_ = computed(() =>
    this.kindSaving_() ? this.translation.translate('business_kind_why_saving') : null
  )
  /** Plan 797: the two lines of «שימוש ב-AI החודש»; `null` while loading or when the answer has no `mine`. */
  protected readonly aiUsage_ = signal<{ calls: string; scans: string | null } | null>(null)
  protected readonly aiUsageFailed_ = signal(false)
  /** Plan 830: the role-rate list being edited; seeded from the business until the owner touches it. */
  protected readonly rates_ = signal<LabourRate[]>([])
  private readonly ratesTouched_ = signal(false)
  protected readonly ratesSaving_ = signal(false)
  protected readonly rateUnitOptions = [
    { value: 'hour', label: 'labour_unit_hour' },
    { value: 'event', label: 'labour_unit_event' }
  ]
  private readonly nameForm_ = viewChild(BusinessNameFormComponent)
  private readonly value_ = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() })
  /** `form.valid` is not a signal: the status is tracked so a validity change recomputes save and its reason. */
  private readonly status_ = toSignal(this.form.statusChanges, { initialValue: this.form.status })

  // 5. COMPUTED
  /** The stored numbers (defaults already filled by the server). */
  private readonly stored = computed<StoredSettings>(() => {
    const { labourRates: _rates, ...rest } = this.businessService.business_()?.settings ?? {}
    return { ...BUSINESS_SETTINGS_DEFAULTS, ...rest }
  })
  private readonly storedRates_ = computed<LabourRate[]>(
    () => this.businessService.business_()?.settings?.labourRates ?? []
  )

  /** Every role has a name, names are unique ignoring case, every rate is a number from 0. */
  protected readonly ratesValid_ = computed(() => {
    const rates = this.rates_()
    const names = rates.map((rate) => rate.name.trim().toLowerCase())
    return (
      rates.length <= 20 &&
      rates.every((rate) => rate.name.trim() !== '' && Number.isFinite(rate.rate) && rate.rate >= 0) &&
      new Set(names).size === names.length
    )
  })
  protected readonly ratesChanged_ = computed(
    () => JSON.stringify(this.cleanRates(this.rates_())) !== JSON.stringify(this.storedRates_())
  )
  protected readonly ratesWhy_ = computed<string | null>(() => {
    if (!this.ratesValid_()) return this.translation.translate('labour_rates_invalid')
    return this.ratesChanged_() ? null : this.translation.translate('why_nothing_to_save')
  })

  /** True when any setting the form holds differs from the stored one: save, its reason and the leave guard read it. */
  private readonly changed_ = computed(() => {
    const value = this.value_()
    const stored = this.stored()
    return (
      ALL_KEYS.some((key) => value[key] !== stored[key]) ||
      MONTH_TARGET_KEYS.some((key) => value.monthTargets?.[key] !== stored.monthTargets[key]) ||
      this.commissionFields.some(({ key }) => value.deliveryCommission?.[key] !== stored.deliveryCommission[key])
    )
  })
  /** Save is allowed only for a valid form that differs from what is stored. */
  protected readonly canSave = computed(() => !this.isSaving_() && this.status_() === 'VALID' && this.changed_())
  /** Why «שמור» cannot be used (a translation key), or null when it can. A running save is not a reason. */
  protected readonly saveWhy_ = computed<string | null>(() => {
    if (this.status_() !== 'VALID') return 'why_settings_fix_invalid'
    return this.changed_() ? null : 'why_nothing_to_save'
  })

  constructor() {
    void this.loadAiUsage()
    // Plan 799: the select shows the stored type («לא נבחר» while none).
    effect(() => {
      const kind = this.storedKind_()
      untracked(() => this.kindControl.setValue(kind ?? '', { emitEvent: false }))
    })
    // Plan 830: the stored role rates, unless the owner has already started editing the list.
    effect(() => {
      const stored = this.storedRates_()
      untracked(() => {
        if (!this.ratesTouched_()) this.rates_.set(stored.map((rate) => ({ ...rate })))
      })
    })
    // Show the stored numbers once the business is loaded, unless the owner has already started typing.
    effect(() => {
      const stored = this.stored()
      untracked(() => {
        if (!this.form.dirty) this.form.reset(stored)
      })
    })
  }

  // 6. METHODS (UI handlers)
  /** Plan 799: saves the chosen type; on failure an error toast and the previous value back. Modules never change here. */
  protected async changeKind(value: string): Promise<void> {
    if (this.kindSaving_() || !(BUSINESS_KINDS as readonly string[]).includes(value)) return
    this.kindSaving_.set(true)
    try {
      const missing = await this.businessService.updateKind(value as BusinessKind)
      this.userMsg.onSetSuccessMsg(this.translation.translate('business_kind_saved'))
      this.kindMissing_.set(
        missing.length
          ? this.translation
              .translate('business_kind_missing_modules')
              .replace('{list}', missing.map((key) => this.translation.translate('module_' + key)).join(', '))
          : null
      )
    } catch (err) {
      this.kindControl.setValue(this.storedKind_() ?? '', { emitEvent: false })
      const status = (err as { status?: number }).status
      this.logging.warn('Business type could not be saved', { status })
      // A 403 already got the "no permission" toast from the interceptor.
      if (status !== 403) this.userMsg.onSetErrorMsg(this.translation.translate('business_kind_save_failed'))
    } finally {
      this.kindSaving_.set(false)
    }
  }

  /** Plan 797: reads this month's AI calls and invoice scans once; nothing shows while loading or without `mine`. */
  private async loadAiUsage(): Promise<void> {
    try {
      // The HTTP call itself: GeminiService.fetchUsage() hides a failure behind its cache (no `mine`), so the error line could never show.
      const data = await firstValueFrom(
        this.http.get<Partial<GeminiUsage>>(`${environment.authApiUrl}${API.ai('usage')}`)
      )
      const usage = cacheServerGeminiUsage(data ?? {})
      const mine = usage.mine
      if (!mine) return
      const date = mine.renewsOn ? formatDate(mine.renewsOn, 'dd/MM', 'en-US') : ''
      const calls = this.translation
        .translate('settings_ai_line')
        .replace('{{used}}', String(mine.used))
        .replace('{{total}}', String(mine.allowance))
        .replace('{{date}}', date)
      const scans = usage.scans
      const scansLine = scans
        ? this.translation
            .translate(scans.allowance === null ? 'settings_ai_scans_unlimited' : 'settings_ai_scans_limited')
            .replace('{{used}}', String(scans.used))
            .replace('{{total}}', String(scans.allowance ?? ''))
        : null
      this.aiUsage_.set({ calls, scans: scansLine })
    } catch (err) {
      this.logging.warn('AI usage could not be loaded for the settings tab', { err: String(err) })
      this.aiUsageFailed_.set(true)
    }
  }

  /** True when a setting differs from the stored one, or the role rates or business name hold unsaved edits. */
  hasRealChanges(): boolean {
    return this.changed_() || this.ratesChanged_() || !!this.nameForm_()?.hasRealChanges()
  }

  /** Saves the number fields and the business name (when edited); true when nothing is left unsaved. */
  async saveAll(): Promise<boolean> {
    const nameSaved = this.nameForm_()?.hasRealChanges() ? await this.nameForm_()!.save() : true
    const numbersSaved = this.changed_() ? await this.save() : true
    const ratesSaved = this.ratesChanged_() ? await this.saveRates() : true
    return nameSaved && numbersSaved && ratesSaved
  }

  /** Plan 830: a fresh role row: new key, empty name, rate 0, per hour. */
  protected addRate(): void {
    if (this.rates_().length >= 20) return
    this.ratesTouched_.set(true)
    this.rates_.update((rates) => [...rates, { key: crypto.randomUUID(), name: '', rate: 0, unit: 'hour' }])
  }

  protected setRateName(index: number, name: string): void {
    this.patchRate(index, { name })
  }

  /** A value that is not a number from 0 up keeps the old one. */
  protected setRateValue(index: number, raw: string): void {
    const value = raw.trim() === '' ? NaN : Number(raw)
    if (!Number.isFinite(value) || value < 0) return
    this.patchRate(index, { rate: value })
  }

  protected setRateUnit(index: number, unit: string): void {
    if (unit === 'hour' || unit === 'event') this.patchRate(index, { unit })
  }

  /** Asks first: events keep a copy of the rate, the list entry is gone. */
  protected async removeRate(index: number): Promise<void> {
    const confirmed = await this.confirmModal.open(this.translation.translate('labour_rate_remove_confirm'), {
      variant: 'danger',
      title: 'labour_rate_remove'
    })
    if (!confirmed) return
    this.ratesTouched_.set(true)
    this.rates_.update((rates) => rates.filter((_, i) => i !== index))
  }

  /** Saves the role list with the stored numbers (never unsaved typing of the main form). True when saved. */
  async saveRates(): Promise<boolean> {
    if (this.ratesSaving_() || !this.ratesValid_() || !this.ratesChanged_()) return false
    this.ratesSaving_.set(true)
    try {
      const labourRates = this.cleanRates(this.rates_())
      await this.businessService.updateSettings({ ...this.stored(), labourRates })
      this.ratesTouched_.set(false)
      this.rates_.set(labourRates.map((rate) => ({ ...rate })))
      this.userMsg.onSetSuccessMsg(this.translation.translate('labour_rates_saved'))
      return true
    } catch (err) {
      const status = (err as { status?: number }).status
      if (status === 400) {
        this.logging.warn('Role rates refused as invalid', { status })
        this.userMsg.onSetErrorMsg(this.translation.translate('labour_rates_invalid'))
      } else if (status !== 403) {
        this.logging.error('Role rates could not be saved', { status })
        this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
      }
      return false
    } finally {
      this.ratesSaving_.set(false)
    }
  }

  private patchRate(index: number, patch: Partial<LabourRate>): void {
    this.ratesTouched_.set(true)
    this.rates_.update((rates) => rates.map((rate, i) => (i === index ? { ...rate, ...patch } : rate)))
  }

  private cleanRates(rates: LabourRate[]): LabourRate[] {
    return rates.map((rate) => ({ key: rate.key, name: rate.name.trim(), rate: rate.rate, unit: rate.unit }))
  }

  /** True when the numbers were saved. */
  async save(): Promise<boolean> {
    if (!this.canSave()) return false
    this.isSaving_.set(true)
    try {
      await this.businessService.updateSettings(this.form.getRawValue())
      this.form.reset(this.stored())
      this.userMsg.onSetSuccessMsg(this.translation.translate('settings_saved'))
      return true
    } catch (err) {
      const status = (err as { status?: number }).status
      // A 403 already got the "no permission" toast from the interceptor.
      if (status === 400) {
        this.logging.warn('Business settings refused as invalid', { status })
        this.userMsg.onSetErrorMsg(this.translation.translate('settings_invalid'))
      } else if (status !== 403) {
        this.logging.error('Business settings could not be saved', { status })
        this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
      }
      return false
    } finally {
      this.isSaving_.set(false)
    }
  }

  /** «מקובל בישראל: 30–35%» under a month target. */
  protected band(key: (typeof MONTH_TARGET_KEYS)[number]): string {
    return bandLine((k) => this.translation.translate(k), key)
  }

  protected hasError(key: SettingsField): boolean {
    const control = this.form.controls[key]
    return control.invalid && (control.dirty || control.touched)
  }
}
