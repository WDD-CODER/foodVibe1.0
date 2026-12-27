import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { FormControl, FormsModule } from '@angular/forms'
import { ActivatedRoute, Router } from '@angular/router'
import type { MonthPlan, MonthPlanUpdateInput } from '@schemas/entities'
import {
  MONTH_TARGET_KEYS,
  defaultFixed,
  defaultLabour,
  monthKeyOf,
  monthLabel,
  shiftMonth,
  type FixedGroup,
  type LabourGroup,
  type MonthTargetKey
} from '@schemas/month/month-rules'
import { monthFigures, monthInputOf, type MissingKey } from '../../core/engine/month-plan'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MonthCloseBarComponent } from './components/month-close-bar/month-close-bar.component'
import { buildFrozenDishes } from './month-close.util'
import { formatMoney, roundMoney } from '../../core/engine/rounding'
import { currentMonthKey } from 'src/app/core/utils/month-key.util'
import { MonthFiguresComponent } from 'src/app/shared/month-figures/month-figures.component'
import { DishPriceCalcComponent } from './components/dish-price-calc/dish-price-calc.component'
import { FixedCostsCardComponent } from './components/fixed-costs-card/fixed-costs-card.component'
import { LabourCardComponent } from './components/labour-card/labour-card.component'
import { MonthPairComponent } from './components/month-pair/month-pair.component'
import { draftOf, liveMonthOf, type Draft, type RevenueKey } from './month-draft'
import { missingHint, unenteredLinesHint } from './month-hints'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { MONTH_TARGET_FIELDS, bandLine, isOutOfBand } from './month-target-fields'
import { MonthPlanService, type UnfinishedLine } from './services/month-plan.service'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** One typed box → a number, or `null` when empty / not a number (N-M2: 0 is a real value). */
const toNumber = (value: number | string | null): number | null => {
  if (value === null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Plan 727: the monthly plan. Opens a month (its targets and VAT copied from the business settings), shows its inputs
 * and the five targets (the Israeli band as a hover hint) beside the month's figures, which follow what is typed
 * (plan 749). All money is net of VAT, after discounts, without tips.
 */
@Component({
  selector: 'app-monthly-plan-page',
  standalone: true,
  imports: [
    TooltipDirective,
    DisabledWhyDirective,
    FormsModule,
    NumberBoxDirective,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    FormFieldComponent,
    LoaderComponent,
    PageHeaderComponent,
    MonthFiguresComponent,
    DishPriceCalcComponent,
    FixedCostsCardComponent,
    LabourCardComponent,
    MonthPairComponent,
    MonthCloseBarComponent
  ],
  templateUrl: './monthly-plan.page.html',
  styleUrl: './monthly-plan.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MonthlyPlanPage {
  // 1. INJECTED
  private readonly service_ = inject(MonthPlanService)
  private readonly router_ = inject(Router)
  private readonly route_ = inject(ActivatedRoute)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly translation_ = inject(TranslationService)
  private readonly logging_ = inject(LoggingService)
  private readonly confirm_ = inject(ConfirmModalService)
  /** The dish services are read only at a close, so opening the page builds nothing of the menu. */
  private readonly injector_ = inject(Injector)

  // 4. SIGNALS & CONSTANTS
  protected readonly targetFields = MONTH_TARGET_FIELDS
  /** One «הסכום כולל מע״מ» box per revenue side, named like its chip. */
  protected readonly vatBoxes: readonly { key: RevenueKey; labelKey: string }[] = [
    { key: 'plan', labelKey: 'mp_chip_plan' },
    { key: 'actual', labelKey: 'mp_actual' }
  ]
  protected readonly isLoading_ = signal(true)
  protected readonly loadFailed_ = signal(false)
  protected readonly isSaving_ = signal(false)
  protected readonly months_ = signal<MonthPlan[]>([])
  protected readonly open_ = signal<MonthPlan | null>(null)
  protected readonly draft_ = signal<Draft>({
    revenue: { plan: null, actual: null },
    targets: this.emptyTargets_(),
    fixed: defaultFixed(),
    labour: defaultLabour(),
    purchases: null
  })
  /** Plan 868: where the purchases figure came from; a typed edit resets it, the invoice button sets `invoices`. */
  protected readonly purchasesSource_ = signal<'typed' | 'invoices'>('typed')
  protected readonly isClosing_ = signal(false)
  protected readonly isReading_ = signal(false)
  protected readonly invoiceLine_ = signal('')
  protected readonly invoiceFailed_ = signal(false)
  /** Plan 924: the invoice lines the last reading left out, and the one being closed now. */
  protected readonly unfinished_ = signal<UnfinishedLine[]>([])
  protected readonly closingLine_ = signal<UnfinishedLine | null>(null)
  /** Plan 924: what the invoices add up to today for a closed month that was filled from them; `null` = not known. */
  private readonly closedLiveSum_ = signal<number | null>(null)
  protected readonly isCreating_ = signal(false)
  protected readonly newMonth_ = signal(monthKeyOf(Date.now()))
  /** «הסכום כולל מע״מ» per revenue box (plan 727 P1). */
  protected readonly includesVat_ = signal<Record<RevenueKey, boolean>>({ plan: false, actual: false })
  private readonly query_ = toSignal(this.route_.queryParamMap, { initialValue: this.route_.snapshot.queryParamMap })
  private readonly anchor_ = new FormControl(null)
  private readonly unsaved_ = useUnsavedChanges({
    form: () => this.anchor_,
    snapshot: () => JSON.stringify([this.draft_(), this.purchasesSource_()])
  })

  // 5. COMPUTED
  protected readonly monthOptions_ = computed(() =>
    this.months_().map((m) => ({
      value: m.month,
      label:
        m.status === 'closed'
          ? `${monthLabel(m.month)} · ${this.translation_.translate('mp_status_closed')}`
          : monthLabel(m.month)
    }))
  )
  /** Months from 12 before to 2 after the current Jerusalem month that are not stored yet. */
  protected readonly newMonthOptions_ = computed(() => {
    const stored = new Set(this.months_().map((m) => m.month))
    const current = monthKeyOf(Date.now())
    const options: { value: string; label: string }[] = []
    for (let n = -12; n <= 2; n++) {
      const key = shiftMonth(current, n)
      if (!stored.has(key)) options.push({ value: key, label: monthLabel(key) })
    }
    return options
  })
  protected readonly isClosed_ = computed(() => this.open_()?.status === 'closed')
  /** The actuals still empty, named for the close confirm (the figures card's own missing list). */
  protected readonly missingNames_ = computed(() => {
    const names: Record<MissingKey, string> = {
      revenue: 'mp_missing_revenue',
      foodCost: 'mp_missing_food',
      labour: 'mp_missing_labour',
      fixed: 'mp_missing_fixed'
    }
    return (this.figures_()?.missing ?? []).map((key) => this.translation_.translate(names[key]))
  })
  protected readonly canSave_ = computed(
    () => this.open_() !== null && !this.isClosed_() && !this.isSaving_() && this.hasRealChanges()
  )
  protected readonly targetsSum_ = computed(() => {
    const t = this.draft_().targets
    return [t.foodPct, t.labourPct, t.fixedPct, t.profitPct].reduce<number>((sum, v) => sum + (v ?? 0), 0)
  })
  protected readonly sumOff_ = computed(() => this.open_() !== null && Math.abs(this.targetsSum_() - 100) > 0.001)
  protected readonly sumLine_ = computed(() =>
    this.translation_.translate('mp_targets_sum').replace('{{sum}}', String(Math.round(this.targetsSum_() * 100) / 100))
  )
  /** The month as typed right now (plan 749); `open_` stays the saved month. */
  protected readonly liveMonth_ = computed(() => {
    const month = this.open_()
    return month ? liveMonthOf(month, this.draft_()) : null
  })
  protected readonly figures_ = computed(() => {
    const month = this.liveMonth_()
    return month ? monthFigures(monthInputOf(month)) : null
  })
  /** Flags beside the figures: the labour figure is an estimate (gross × factor); the fixed figure is partial. */
  protected readonly flags_ = computed(() => {
    const month = this.liveMonth_()
    if (!month) return { estimate: false, fixedPartial: false }
    const { labour, fixed } = monthInputOf(month)
    // Plan 759: «חלקי» gives way to the faded mark once the forecast covers every line that has no actual.
    const covered =
      !!this.figures_()?.actual.fromForecast.includes('fixed') &&
      !(fixed.parts ?? [fixed]).some((p) => p.actual === null && p.plan === null)
    return {
      estimate: labour.estimate && (labour.plan !== null || labour.actual !== null),
      fixedPartial: fixed.entered < fixed.lines && !covered
    }
  })
  /** The fixed lines still without an actual, for the «חלקי» hints. */
  protected readonly fixedHint_ = computed(() =>
    unenteredLinesHint(this.draft_().fixed, (key) => this.translation_.translate(key))
  )
  /** The estimated mode has no lines to name, so its flag says that the actual fixed costs are missing. */
  protected readonly fixedFlagHint_ = computed(() => {
    const lines = this.fixedHint_()
    if (!lines) return missingHint(['fixed'], 'actual', (key) => this.translation_.translate(key))
    // Plan 924: a line that is not used can be removed, unless the month is closed.
    return this.isClosed_() ? lines : `${lines}\n${this.translation_.translate('mp_fixed_unused_hint')}`
  })
  /** Plan 924: invoices landed in (or left) the month after it was closed; '' when both sums agree. */
  protected readonly closedInvoicesLine_ = computed(() => {
    const live = this.closedLiveSum_()
    const closed = this.open_()?.purchases?.actual ?? null
    if (!this.isClosed_() || live === null || closed === null || roundMoney(live) === roundMoney(closed)) return ''
    return this.translation_
      .translate('mp_closed_invoices_changed')
      .replace('{{live}}', formatMoney(live))
      .replace('{{closed}}', formatMoney(closed))
  })
  protected readonly vatLine_ = computed(() => {
    const month = this.open_()
    if (!month) return ''
    return this.translation_
      .translate('mp_vat_line')
      .replace('{{rate}}', String(month.vatRatePct))
      .replace('{{dealer}}', this.translation_.translate('dealer_type_' + month.dealerType))
  })

  constructor() {
    void this.load_()
  }

  // 6. METHODS
  hasRealChanges(): boolean {
    return this.unsaved_.hasChanges()
  }

  async saveAndWait(): Promise<boolean> {
    return this.save()
  }

  /** «ספק · 88140 · אורז · ₪275.00»: which line it is and what closing it adds. */
  protected unfinishedText(line: UnfinishedLine): string {
    const amount = line.amount === null ? null : formatMoney(line.amount)
    return [line.supplierName, line.invoiceNumber, line.printedName, amount].filter(Boolean).join(' · ')
  }

  protected label(month: string): string {
    return monthLabel(month)
  }

  protected band(key: MonthTargetKey): string {
    return bandLine((k) => this.translation_.translate(k), key)
  }

  protected outOfBand(key: MonthTargetKey): boolean {
    return isOutOfBand(key, this.draft_().targets[key])
  }

  protected setRevenue(key: RevenueKey, value: number | null): void {
    if (this.isClosed_()) return
    const n = toNumber(value)
    this.draft_.update((d) => ({ ...d, revenue: { ...d.revenue, [key]: n === null ? null : Math.max(0, n) } }))
  }

  protected setFixed(fixed: FixedGroup): void {
    if (this.isClosed_()) return
    this.draft_.update((d) => ({ ...d, fixed }))
  }

  protected setLabour(labour: LabourGroup): void {
    if (this.isClosed_()) return
    this.draft_.update((d) => ({ ...d, labour }))
  }

  protected setPurchases(value: number | null): void {
    if (this.isClosed_()) return
    const n = toNumber(value)
    this.purchasesSource_.set('typed')
    this.draft_.update((d) => ({ ...d, purchases: n === null ? null : Math.max(0, n) }))
  }

  /** Plan 868: fills the purchases box from the month's approved invoices; it never saves by itself. */
  protected async fillFromInvoices(): Promise<void> {
    const month = this.open_()
    if (!month || this.isClosed_() || this.isReading_() || this.closingLine_()) return
    await this.readInvoices_(month.month)
  }

  /**
   * Plan 924: confirms the price of a line the month left out, then reads the sum again into the purchases box (not
   * saved, like the invoices button). A refusal keeps the line listed.
   */
  protected async closeLine(line: UnfinishedLine): Promise<void> {
    const month = this.open_()
    if (!month || this.isClosed_() || this.isReading_() || this.closingLine_()) return
    this.closingLine_.set(line)
    try {
      await this.service_.closeInvoiceLine(month.month, line.invoiceId, line.line)
      if (!this.isOpenNow_(month.month)) return
      this.unfinished_.update((list) => list.filter((l) => l !== line))
      await this.readInvoices_(month.month)
    } catch (err) {
      this.logging_.error('Invoice line could not be closed', { status: (err as { status?: number }).status })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_unfinished_failed'))
    } finally {
      this.closingLine_.set(null)
    }
  }

  /** Is this month still the one on the screen, and open? A reply that arrives later changes nothing. */
  private isOpenNow_(month: string): boolean {
    return this.open_()?.month === month && !this.isClosed_()
  }

  private async readInvoices_(month: string): Promise<void> {
    this.isReading_.set(true)
    this.invoiceFailed_.set(false)
    try {
      const sum = await this.service_.invoicePurchases(month)
      if (!this.isOpenNow_(month)) return
      this.unfinished_.set(sum.unfinishedLines)
      if (sum.invoices === 0) {
        this.invoiceLine_.set(this.translation_.translate('mp_invoices_none'))
        return
      }
      // A month whose credits are above its purchases has no purchases (the box and the server take no minus).
      this.draft_.update((d) => ({ ...d, purchases: Math.max(0, sum.total) }))
      this.purchasesSource_.set('invoices')
      this.invoiceLine_.set(
        this.translation_
          .translate('mp_invoices_summary_count')
          .replace('{{count}}', String(sum.invoices))
          .replace('{{undated}}', String(sum.undated))
          .replace('{{unfinished}}', String(sum.unfinished))
      )
    } catch (err) {
      this.logging_.error('Invoice purchases could not be read', { status: (err as { status?: number }).status })
      this.invoiceFailed_.set(true)
    } finally {
      this.isReading_.set(false)
    }
  }

  /** Plan 868: closes the month. A draft with unsaved changes is saved or dropped first, as the owner chooses. */
  protected async closeMonth(): Promise<void> {
    const month = this.open_()
    if (!month || this.isClosed_() || this.isClosing_()) return
    if (this.hasRealChanges()) {
      const choice = await this.confirm_.openTernary(this.translation_.translate('mp_close_save_first'), {
        variant: 'warning',
        saveLabel: 'leave_without_saving',
        saveButtonLabel: 'save'
      })
      if (choice === 'cancel') return
      if (choice === 'save' && !(await this.save())) return
    }
    this.isClosing_.set(true)
    try {
      const dishData = this.injector_.get(MenuDishDataService)
      await dishData.load()
      if (dishData.loadFailed_()) throw new Error('menu not loaded')
      if (!(await this.injector_.get(KitchenStateService).ensureRecipesLoaded())) throw new Error('recipes not loaded')
      const cost = this.injector_.get(MenuDishCostService)
      const dishes = buildFrozenDishes(dishData.allDishes_(), (dish) => cost.costOf(dish))
      this.replaceMonth_(await this.service_.close(month.month, dishes))
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('mp_closed_done'))
    } catch (err) {
      await this.failedWrite_(err, month.month, 'mp_close_failed')
    } finally {
      this.isClosing_.set(false)
    }
  }

  protected async reopenMonth(reason: string): Promise<void> {
    const month = this.open_()
    if (!month || !this.isClosed_() || this.isClosing_()) return
    this.isClosing_.set(true)
    try {
      this.replaceMonth_(await this.service_.reopen(month.month, reason))
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('mp_reopen_done'))
    } catch (err) {
      await this.failedWrite_(err, month.month, 'mp_reopen_failed')
    } finally {
      this.isClosing_.set(false)
    }
  }

  protected setTarget(key: MonthTargetKey, value: number | string | null): void {
    if (this.isClosed_()) return
    const n = toNumber(value)
    this.draft_.update((d) => ({
      ...d,
      targets: { ...d.targets, [key]: n === null ? null : Math.min(100, Math.max(0, n)) }
    }))
  }

  protected toggleIncludesVat(key: RevenueKey, on: boolean): void {
    this.includesVat_.update((v) => ({ ...v, [key]: on }))
  }

  /** Divides a typed gross amount by `1 + rate / 100` once the owner leaves the box, then clears the toggle. */
  protected applyVat(key: RevenueKey): void {
    const month = this.open_()
    const value = this.draft_().revenue[key]
    if (!month || !this.includesVat_()[key]) return
    this.includesVat_.update((v) => ({ ...v, [key]: false }))
    if (value === null) return
    this.draft_.update((d) => ({
      ...d,
      revenue: { ...d.revenue, [key]: roundMoney(value / (1 + month.vatRatePct / 100)) }
    }))
  }

  protected async pick(month: string): Promise<void> {
    if (month === this.open_()?.month) return
    // The route's leave guard asks first when there are typed changes; a refusal resolves false and we stay.
    if (await this.router_.navigate([], { relativeTo: this.route_, queryParams: { month } })) this.show_(month)
  }

  protected startNew(): void {
    this.isCreating_.set(true)
    const options = this.newMonthOptions_()
    const current = monthKeyOf(Date.now())
    this.newMonth_.set(options.some((o) => o.value === current) ? current : (options[0]?.value ?? current))
  }

  protected async create(): Promise<void> {
    if (this.isSaving_()) return
    this.isSaving_.set(true)
    const month = this.newMonth_()
    try {
      const created = await this.service_.create(month)
      this.months_.update((list) => [created, ...list].sort((a, b) => b.month.localeCompare(a.month)))
      this.isCreating_.set(false)
      const moved = await this.router_.navigate([], { relativeTo: this.route_, queryParams: { month } })
      if (moved) this.show_(month)
    } catch (err) {
      if ((err as { status?: number }).status === 409) {
        await this.openStored_(month)
      } else {
        this.logging_.error('Month could not be opened', { status: (err as { status?: number }).status })
        this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_save_failed'))
      }
    } finally {
      this.isSaving_.set(false)
    }
  }

  protected async save(): Promise<boolean> {
    const month = this.open_()
    if (!month || this.isClosed_()) return false
    const body = this.changes_(month)
    if (!body) return true
    this.isSaving_.set(true)
    try {
      const stored = await this.service_.update(month.month, body)
      this.months_.update((list) => list.map((m) => (m.month === stored.month ? stored : m)))
      this.open_.set(stored)
      this.draft_.set(draftOf(stored))
      this.purchasesSource_.set(stored.purchases?.source ?? 'typed')
      this.unsaved_.markSaved()
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('mp_saved'))
      return true
    } catch (err) {
      this.logging_.error('Month could not be saved', { status: (err as { status?: number }).status })
      if (!(await this.reloadIfClosed_(err, month.month))) {
        this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_save_failed'))
      }
      return false
    } finally {
      this.isSaving_.set(false)
    }
  }

  protected async retry(): Promise<void> {
    this.isLoading_.set(true)
    this.loadFailed_.set(false)
    await this.load_()
  }

  private async load_(): Promise<void> {
    try {
      this.months_.set(await this.service_.list())
      // Plan 924: the month of the link, else the current month, else the newest one.
      const stored = this.months_().map((m) => m.month)
      const wanted = [this.query_().get('month'), currentMonthKey()].find((key) => key !== null && stored.includes(key))
      const first = wanted ?? stored[0]
      if (first) this.show_(first)
    } catch (err) {
      this.logging_.error('Months could not be loaded', { status: (err as { status?: number }).status })
      this.loadFailed_.set(true)
    } finally {
      this.isLoading_.set(false)
    }
  }

  private show_(month: string): void {
    const found = this.months_().find((m) => m.month === month) ?? null
    this.open_.set(found)
    this.includesVat_.set({ plan: false, actual: false })
    this.forgetInvoices_()
    this.purchasesSource_.set(found?.purchases?.source ?? 'typed')
    if (found) this.draft_.set(draftOf(found))
    this.unsaved_.markSaved()
    if (found) void this.checkClosedInvoices_(found)
  }

  /** What was read from the invoices belongs to the month as it was then. */
  private forgetInvoices_(): void {
    this.invoiceLine_.set('')
    this.invoiceFailed_.set(false)
    this.unfinished_.set([])
    this.closedLiveSum_.set(null)
  }

  /** Plan 924: a closed month filled from invoices reads today's sum, to say when an invoice landed in it since. */
  private async checkClosedInvoices_(month: MonthPlan): Promise<void> {
    if (month.status !== 'closed' || month.purchases?.source !== 'invoices') return
    try {
      const sum = await this.service_.invoicePurchases(month.month)
      if (this.open_() === month) this.closedLiveSum_.set(Math.max(0, sum.total))
    } catch (err) {
      // Information only: the closed month stays as it is, with no line.
      this.logging_.warn('Closed month invoices could not be read', { status: (err as { status?: number }).status })
    }
  }

  /** The stored month replaces the open one and its list entry (after a close or a reopen). */
  private replaceMonth_(stored: MonthPlan): void {
    this.months_.update((list) => list.map((m) => (m.month === stored.month ? stored : m)))
    this.open_.set(stored)
    this.forgetInvoices_()
    this.draft_.set(draftOf(stored))
    this.purchasesSource_.set(stored.purchases?.source ?? 'typed')
    this.unsaved_.markSaved()
  }

  /** A refused write: a closed month (another tab closed it) is reloaded with its own message; else the given one. */
  private async failedWrite_(err: unknown, month: string, messageKey: string): Promise<void> {
    this.logging_.error('Month close or reopen failed', { status: (err as { status?: number }).status })
    if (await this.reloadIfClosed_(err, month)) return
    this.userMsg_.onSetErrorMsg(this.translation_.translate(messageKey))
  }

  /** `409 MONTH_CLOSED`: says so and loads the stored month, so the page shows what is really stored. */
  private async reloadIfClosed_(err: unknown, month: string): Promise<boolean> {
    const failure = err as { status?: number; error?: { error?: string } }
    if (failure.status !== 409 || failure.error?.error !== 'MONTH_CLOSED') return false
    this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_month_closed_error'))
    try {
      this.replaceMonth_(await this.service_.get(month))
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_load_failed'))
    }
    return true
  }

  /** A second tab opened the same month first: load the stored one and open it. */
  private async openStored_(month: string): Promise<void> {
    try {
      const stored = await this.service_.get(month)
      this.months_.update((list) =>
        [stored, ...list.filter((m) => m.month !== month)].sort((a, b) => b.month.localeCompare(a.month))
      )
      this.isCreating_.set(false)
      const moved = await this.router_.navigate([], { relativeTo: this.route_, queryParams: { month } })
      if (moved) this.show_(month)
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('mp_month_exists'))
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('mp_load_failed'))
    }
  }

  /** Only the changed fields. An emptied target box is not sent (a target is always a number). */
  private changes_(month: MonthPlan): MonthPlanUpdateInput | null {
    const draft = this.draft_()
    const revenue: NonNullable<MonthPlanUpdateInput['revenue']> = {}
    for (const key of ['plan', 'actual'] as const)
      if (draft.revenue[key] !== month.revenue[key]) revenue[key] = draft.revenue[key]
    const targets: NonNullable<MonthPlanUpdateInput['targets']> = {}
    for (const key of MONTH_TARGET_KEYS) {
      const value = draft.targets[key]
      if (value !== null && value !== month.targets[key]) targets[key] = value
    }
    const body: MonthPlanUpdateInput = {}
    if (Object.keys(revenue).length) body.revenue = revenue
    if (Object.keys(targets).length) body.targets = targets
    // Whole groups; a month without a group stores the shown default on its first save.
    const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
    if (!month.fixed || !same(draft.fixed, month.fixed)) body.fixed = draft.fixed
    if (!month.labour || !same(draft.labour, month.labour)) body.labour = draft.labour
    const source = this.purchasesSource_()
    if (
      !month.purchases ||
      draft.purchases !== month.purchases.actual ||
      source !== (month.purchases.source ?? 'typed')
    )
      body.purchases = { actual: draft.purchases, source }
    return Object.keys(body).length ? body : null
  }

  private emptyTargets_(): Record<MonthTargetKey, number | null> {
    return { foodPct: null, labourPct: null, primePct: null, fixedPct: null, profitPct: null }
  }
}
