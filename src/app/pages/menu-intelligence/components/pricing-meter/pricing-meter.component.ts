import { ScrollIndicatorsDirective } from 'src/app/core/directives/scroll-indicators.directive'
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked
} from '@angular/core'
import { NgTemplateOutlet } from '@angular/common'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { LabourLine, MenuEvent } from '@models/menu-event.model'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import type { EventPlan } from '../../../../core/engine/event-plan.types'
import {
  computeEventPricing,
  DEFAULT_PRICING_SETTINGS,
  labourLineCost,
  labourTotal,
  toPricingEvent
} from '../../../../core/engine/event-pricing'
import { formatMoney, formatPct1 } from '../../../../core/engine/rounding'
import type { MoneyForm } from '../../menu-money-form.util'
import { MenuPortionsService } from '../../services/menu-portions.service'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { NumberBoxDirective } from '@directives/number-box.directive'

/**
 * Plan 445 — the live pricing meter at the bottom of the menu page. It only displays what
 * `computeEventPricing` returns for the live form, and owns the money inputs (locked without `editMoney`).
 * Plan 487: a staff member sees nothing of it (the form stays locked); on a phone a round button opens the
 * same body in a bottom sheet instead of the fixed bar.
 */
@Component({
  selector: 'app-pricing-meter',
  standalone: true,
  imports: [
    ScrollIndicatorsDirective,
    NumberBoxDirective,
    SelectOnFocusDirective,
    NgTemplateOutlet,
    ReactiveFormsModule,
    FormsModule,
    TooltipDirective,
    CustomSelectComponent,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    ModalShellComponent,
    PartialCostBadgeComponent
  ],
  templateUrl: './pricing-meter.component.html',
  styleUrl: './pricing-meter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PricingMeterComponent {
  // 1. INJECTED
  private readonly business_ = inject(BusinessService)
  private readonly host_ = inject(ElementRef)
  private readonly injector_ = inject(Injector)
  private readonly permission_ = inject(PermissionService)
  private readonly portions_ = inject(MenuPortionsService)
  private readonly translation_ = inject(TranslationService)

  // 2. INPUTS
  /** The live event built from the form (money fields included). */
  readonly event = input.required<Omit<MenuEvent, '_id'>>()
  readonly plan = input.required<EventPlan>()
  readonly moneyForm = input.required<MoneyForm>()
  readonly eventId = input<string | null>(null)
  /** Plan 921: the VAT rate a finished event was made with; none = the business rate. */
  readonly fixedVatRatePct = input<number | undefined>(undefined)

  // 4. SIGNALS
  private readonly isTargetsOpened_ = signal(false)
  /** Plan 906: the staff lines show only once the chef opens the section; it starts closed. */
  readonly isStaffOpen_ = signal(false)
  private readonly pendingFocus_ = signal<string | null>(null)
  private readonly isSheetOpen_ = signal(false)
  readonly isSheetOpen = this.isSheetOpen_.asReadonly()

  // 5. COMPUTED
  readonly canEditMoney_ = computed(() =>
    this.permission_.can('editMoney', { type: 'menuEvents', doc: this.eventId() ? { _id: this.eventId() } : undefined })
  )
  /** Plan 487: a signed-in staff member sees no pricing at all (owners and signed-out visitors keep the bar). */
  readonly isMoneyHidden_ = computed(() => this.permission_.isStaff_())
  /** The event holds its own target or margin (the chip turns teal). */
  readonly targetsHaveData_ = computed(() => !!this.event().targetsOverride)
  /**
   * A refused target value keeps its boxes open so the error is never out of sight. Reads `event()` so it
   * recomputes on every form change (the form itself is not a signal).
   */
  readonly targetsInvalid_ = computed(() => {
    this.event()
    const controls = this.moneyForm().controls
    return controls.profitTargetPct.invalid || controls.safetyMarginPct.invalid
  })
  /** The chip alone shows / hides the target boxes; it starts closed even when the event has a target. */
  readonly targetsOpen_ = computed(() => this.isTargetsOpened_() || this.targetsInvalid_())
  readonly result_ = computed(() => {
    const settings = this.business_.business_()?.settings ?? DEFAULT_PRICING_SETTINGS
    const fixed = this.fixedVatRatePct()
    return computeEventPricing(
      this.plan(),
      toPricingEvent(this.event(), this.portions_.byItem()),
      fixed === undefined ? settings : { ...settings, fixedVatRatePct: fixed }
    )
  })
  /** Plan 830: the staff lines of the live form (the event input follows the form). */
  readonly labourLines_ = computed<LabourLine[]>(() => this.event().labour ?? [])
  readonly labourTotalValue_ = computed(() => labourTotal(this.labourLines_()))
  readonly labourTotal_ = computed(() => formatMoney(this.labourTotalValue_()))
  /** Plan 906: "N lines" on the closed staff chip. */
  readonly labourLinesLabel_ = computed(() =>
    this.translation_.translate('labour_lines_count').replace('{n}', String(this.labourLines_().length))
  )
  /** The business roles (name, rate, unit) the picker offers. */
  readonly roles_ = computed(() => this.business_.business_()?.settings?.labourRates ?? [])
  readonly addLabourWhy_ = computed<string | null>(() => {
    if (!this.canEditMoney_()) return this.translation_.translate('money_locked_hint')
    if (this.roles_().length === 0) return this.translation_.translate('labour_add_why_no_roles')
    if (this.labourLines_().length >= 20) return null
    return null
  })
  readonly hasProfitPct_ = computed(() => this.result_().profitPct !== null)
  readonly partial_ = computed(() => this.result_().partial)
  /** Revenue is 0 for lack of prices (no dish price, no price per guest) while guests are set. */
  readonly revenueNotSet_ = computed(() => this.result_().revenue === 0 && (this.event().guestCount ?? 0) > 0)
  /**
   * Why the plan is partial when no product is missing (the cost badge explains `missing`): engine errors and
   * ingredient lines without a unit conversion. Empty when not partial or when products are missing.
   */
  readonly partialReasons_ = computed<string[]>(() => {
    const plan = this.plan()
    if (!this.partial_() || plan.missing.length > 0) return []
    const errors = plan.errors.map((e) =>
      this.translation_.translate(`engine_error_${e.kind}`).replace('{name}', e.name)
    )
    const lines = plan.rawLines
      .filter((l) => l.status === 'no_conversion')
      .map((l) => `${this.translation_.translate('line_status_no_conversion')}: ${l.name}`)
    return [...errors, ...lines]
  })
  readonly pricePerGuest_ = computed(() => formatMoney(this.result_().pricePerGuest))
  readonly profitPerGuest_ = computed(() => formatMoney(this.result_().profitPerGuest))
  readonly profitPct_ = computed(() => {
    const pct = this.result_().profitPct
    return pct === null ? '—' : formatPct1(pct)
  })
  readonly minPrice_ = computed(() => formatMoney(this.result_().minPricePerGuest))
  readonly foodCost_ = computed(() => formatMoney(this.result_().foodCost))
  /** What the client pays (including VAT) — the income metric keeps its old label. */
  readonly revenue_ = computed(() => formatMoney(this.result_().grossRevenue))
  readonly vatRate_ = computed(() => this.result_().vatRatePct)
  readonly netRevenue_ = computed(() => formatMoney(this.result_().revenue))
  readonly vatAmount_ = computed(() => formatMoney(this.result_().vatAmount))
  readonly vatLabel_ = computed(() =>
    this.translation_.translate('vat_amount_label').replace('{{rate}}', String(this.vatRate_()))
  )
  readonly shortLabel_ = computed(() =>
    this.translation_.translate('short_per_guest').replace('{{amount}}', formatMoney(this.result_().shortfallPerGuest))
  )
  readonly marginLabel_ = computed(() =>
    this.translation_
      .translate('recommended_margin')
      .replace('{{amount}}', formatMoney(this.result_().safetyMarginAmount))
  )

  constructor() {
    // Plan 906: focus the waiting box after the render that shows it; retried whenever the lines or the fold change.
    effect(() => {
      this.labourLines_()
      this.isStaffOpen_()
      const testId = this.pendingFocus_()
      if (!testId) return
      afterNextRender(
        () => {
          const host = this.host_.nativeElement as HTMLElement
          const box = host.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
          if (!box) return
          box.focus()
          this.pendingFocus_.set(null)
        },
        { injector: this.injector_ }
      )
    })
    effect(() => {
      const form = this.moneyForm()
      const editable = this.canEditMoney_()
      untracked(() => (editable ? form.enable({ emitEvent: false }) : form.disable({ emitEvent: false })))
    })
  }

  // 6. UI HANDLERS
  /** Plan 830: picker options for one line: the business roles, plus the line's own role when it left the list. */
  labourRoleOptions(line: LabourLine): { value: string; label: string }[] {
    const options = this.roles_().map((role) => ({ value: role.key, label: role.name }))
    return options.some((o) => o.value === line.roleKey)
      ? options
      : [...options, { value: line.roleKey, label: line.roleName }]
  }

  labourLineCostText(line: LabourLine): string {
    return formatMoney(labourLineCost(line))
  }

  labourHoursMissing(line: LabourLine): boolean {
    return line.unit === 'hour' && !(line.hours && line.hours > 0)
  }

  /** Plan 906: opens or closes the staff lines; opening puts the focus on the first line's amount. */
  toggleStaff(): void {
    const open = !this.isStaffOpen_()
    this.isStaffOpen_.set(open)
    if (open) this.focusAfterRender_('labour-count-0')
  }

  /** Plan 906: "add staff" on an event with none: opens the section with one new line, focused. */
  openStaffWithLine(): void {
    // The new line comes back through the parent's form a moment later: its index is the current length.
    const index = this.labourLines_().length
    if (!this.roles_().length || !this.canEditMoney_()) return
    this.addLabourLine()
    this.focusAfterRender_(`labour-count-${index}`)
  }

  /** The box to focus once it is on screen (a new line arrives through the parent's form a moment later). */
  private focusAfterRender_(testId: string): void {
    this.pendingFocus_.set(testId)
  }

  addLabourLine(): void {
    const role = this.roles_()[0]
    if (!role || !this.canEditMoney_() || this.labourLines_().length >= 20) return
    this.isStaffOpen_.set(true)
    const line: LabourLine = {
      roleKey: role.key,
      roleName: role.name,
      count: 1,
      ...(role.unit === 'hour' && { hours: 1 }),
      rate: role.rate,
      unit: role.unit
    }
    this.writeLabour([...this.labourLines_(), line])
  }

  /** Copies the role's name, rate and unit; an event role drops the hours, an hour role starts with 1. */
  pickRole(index: number, key: string): void {
    const role = this.roles_().find((r) => r.key === key)
    if (!role) return
    this.patchLabour(index, (line) => {
      const { hours, ...rest } = line
      return {
        ...rest,
        roleKey: role.key,
        roleName: role.name,
        rate: role.rate,
        unit: role.unit,
        ...(role.unit === 'hour' && { hours: hours ?? 1 })
      }
    })
  }

  /** A value that is not a whole number from 1 to 500 keeps the old one. */
  setCount(index: number, raw: string): void {
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isInteger(value) || value < 1 || value > 500) return
    this.patchLabour(index, (line) => ({ ...line, count: value }))
  }

  /** A value that is not a number from 0 to 240 keeps the old one. */
  setHours(index: number, raw: string): void {
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(value) || value < 0 || value > 240) return
    this.patchLabour(index, (line) => ({ ...line, hours: value }))
  }

  /** A value that is not a number from 0 keeps the old one. */
  setRate(index: number, raw: string): void {
    const value = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(value) || value < 0 || value > 100000) return
    this.patchLabour(index, (line) => ({ ...line, rate: value }))
  }

  removeLine(index: number): void {
    if (!this.canEditMoney_()) return
    this.writeLabour(this.labourLines_().filter((_, i) => i !== index))
  }

  private patchLabour(index: number, change: (line: LabourLine) => LabourLine): void {
    if (!this.canEditMoney_()) return
    this.writeLabour(this.labourLines_().map((line, i) => (i === index ? change(line) : line)))
  }

  private writeLabour(next: LabourLine[]): void {
    const control = this.moneyForm().controls.labour
    control.setValue(next)
    control.markAsDirty()
  }

  toggleTargets(): void {
    this.isTargetsOpened_.update((open) => !open)
  }

  openSheet(): void {
    this.isSheetOpen_.set(true)
  }

  closeSheet(): void {
    this.isSheetOpen_.set(false)
  }
}
