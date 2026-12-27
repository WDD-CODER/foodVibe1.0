import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { netPriceOf } from '@schemas/dish-analysis/net-price'
import { BUSINESS_SETTINGS_DEFAULTS, type DishSalesAlias } from '@schemas/entities'

import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { BusinessService } from '@services/business.service'
import { DishSalesMonthDataService } from '@services/dish-sales-month-data.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { PermissionService } from '@services/permission.service'
import { SourceFileService } from '@services/source-file.service'
import { TranslationService } from '@services/translation.service'
import { warnBeforeUnload } from '@utils/leave-warning.util'
import { formatMoney } from 'src/app/core/engine/rounding'
import { ImportFileError, readImportFile, type ImportTable } from 'src/app/core/utils/import-file.util'
import {
  applyLinks,
  buildDays,
  buildSalesLines,
  cleanFactor,
  guessSalesColumns,
  amountIncludesVat,
  nameKeyOf,
  SALES_MAX_LINES,
  splitIntoBatches,
  type SalesDay,
  type SalesLine,
  type SalesLineReason,
  type SalesMapping,
  type StoredAlias
} from 'src/app/core/utils/sales-import.util'
import { DishSalesDayService, type StoredSalesDay } from '../dish-sales-day.service'

type FieldKey = keyof SalesMapping
export type DayChip = 'new' | 'changed' | 'same' | 'closed'

/** What the owner chose for one printed name. */
interface LinkDraft {
  dishId: string
  factor: string
  skip: boolean
  confirmed: boolean
  preselected: boolean
  failed: boolean
}

/** The columns kept for this session, by header text. */
type SavedColumns = Partial<Record<FieldKey, string>> & { includesVat?: boolean }

const FIELDS: { key: FieldKey; labelKey: string; required: boolean }[] = [
  { key: 'date', labelKey: 'sales_import_field_date', required: true },
  { key: 'item', labelKey: 'sales_import_field_item', required: true },
  { key: 'qty', labelKey: 'sales_import_field_qty', required: true },
  { key: 'amount', labelKey: 'sales_import_field_amount', required: false }
]
const SESSION_KEY = 'sales-import-columns'
const PREVIEW_DAYS = 31
const PREVIEW_DISHES = 6

const todayLocal = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })

/** Plan 864: pick a POS sales file, choose its columns, link the item names to dishes, check, save per day. Owner and consultant. */
@Component({
  selector: 'app-sales-import',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    FormFieldComponent,
    LoaderComponent,
    PageHeaderComponent,
    DisabledWhyDirective,
    TooltipDirective,
    SourceFileButtonComponent
  ],
  templateUrl: './sales-import.component.html',
  styleUrl: './sales-import.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SalesImportComponent {
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly dishData_ = inject(MenuDishDataService)
  private readonly months_ = inject(DishSalesMonthDataService)
  private readonly service_ = inject(DishSalesDayService)
  private readonly sourceFiles_ = inject(SourceFileService)
  private readonly business_ = inject(BusinessService)

  protected readonly fields = FIELDS
  protected readonly table_ = signal<ImportTable | null>(null)
  protected readonly mapping_ = signal<SalesMapping>({ date: -1, item: -1, qty: -1, amount: -1 })
  /** The owner's own tick of "the amount includes VAT"; null = as the file says (`amountIncludesVat`). */
  private readonly includesVatChoice_ = signal<boolean | null>(null)
  protected readonly isReading_ = signal(false)
  protected readonly readErrorKey_ = signal<string | null>(null)
  protected readonly loadFailed_ = signal(false)
  protected readonly aliases_ = signal<DishSalesAlias[]>([])
  protected readonly drafts_ = signal<Record<string, LinkDraft>>({})
  protected readonly stored_ = signal<Record<string, StoredSalesDay>>({})
  protected readonly isSaving_ = signal(false)
  /** Days already saved by a save that stopped part way, or null. */
  protected readonly saveFailedAfter_ = signal<number | null>(null)
  protected readonly savedDays_ = signal<number | null>(null)
  private lastFile_: File | null = null
  /** Plan 885: the kept copy of the chosen file; uploaded once, at save time. */
  protected readonly sourceFile_ = signal<{ id: string; name: string } | null>(null)
  private savedSoFar_ = 0

  constructor() {
    warnBeforeUnload(() => this.hasRealChanges())
  }

  protected readonly allowed_ = computed(() => this.permission_.can('editMoney', { type: 'dishSalesMonths' }))

  protected readonly columnOptions_ = computed(() => [
    { value: '-1', label: this.translation_.translate('sales_import_field_none') },
    ...(this.table_()?.header ?? []).map((h, i) => ({ value: String(i), label: h || `#${i + 1}` }))
  ])

  /** Why the file cannot be read as sales yet (a dictionary key), or null. */
  protected readonly missingKey_ = computed<string | null>(() => {
    const m = this.mapping_()
    return m.date < 0 || m.item < 0 || m.qty < 0 ? 'sales_import_column_required' : null
  })

  private readonly dishes_ = computed(() =>
    this.dishData_.allDishes_().filter((d) => !d.deletedAt && d.active !== false)
  )
  protected readonly dishOptions_ = computed(() => this.dishes_().map((d) => ({ value: d._id, label: d.name })))
  private readonly dishIds_ = computed(() => new Set(this.dishes_().map((d) => d._id)))
  private readonly dishByKey_ = computed(() => new Map(this.dishes_().map((d) => [nameKeyOf(d.name), d._id] as const)))
  private readonly dishNames_ = computed(() => new Map(this.dishes_().map((d) => [d._id, d.name] as const)))

  protected readonly lines_ = computed<SalesLine[]>(() => {
    const table = this.table_()
    if (!table || this.missingKey_()) return []
    return buildSalesLines(table.rows, this.mapping_(), todayLocal())
  })

  private readonly vat_ = computed(() => {
    const settings = this.business_.business_()?.settings
    return {
      ratePct: settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct,
      dealerType: settings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType
    }
  })
  /** An exempt dealer's sales carry no VAT, so the question is not asked. */
  protected readonly canTakeVatOff_ = computed(() => this.mapping_().amount >= 0 && this.vat_().dealerType !== 'patur')
  /** The amount column includes VAT: the owner's tick, else what the file says; a plain total does. */
  protected readonly includesVat_ = computed(() => {
    const table = this.table_()
    if (!table || !this.canTakeVatOff_()) return false
    return this.includesVatChoice_() ?? amountIncludesVat(table, this.mapping_().amount, this.vat_().ratePct)
  })
  private readonly withoutVat_ = (sum: number): number => netPriceOf(sum, this.vat_().ratePct, this.vat_().dealerType)

  /** What is done with the amounts, with the sum of the file before and after. */
  protected readonly vatText_ = computed(() => {
    const sum = this.lines_().reduce((all, l) => all + (l.reasons.length ? 0 : (l.amount ?? 0)), 0)
    return this.translation_
      .translate('sales_import_vat_taken_off')
      .replace('{rate}', String(this.vat_().ratePct))
      .replace('{gross}', formatMoney(sum))
      .replace('{net}', formatMoney(this.withoutVat_(sum)))
  })

  protected readonly tooMany_ = computed(() => this.lines_().length > SALES_MAX_LINES)

  /** Every printed name of the good lines, with its lines and units. */
  private readonly names_ = computed(() => {
    const names = new Map<string, { key: string; name: string; lines: number; units: number }>()
    for (const l of this.lines_()) {
      if (l.reasons.length || l.qty === null) continue
      const n = names.get(l.key) ?? { key: l.key, name: l.name, lines: 0, units: 0 }
      n.lines += 1
      n.units = Math.round((n.units + l.qty) * 100) / 100
      names.set(l.key, n)
    }
    return names
  })

  private readonly storedKeys_ = computed(() => {
    const ids = this.dishIds_()
    return new Set(
      this.aliases_()
        .filter((a) => a.action === 'skip' || (a.menuDishId && ids.has(a.menuDishId)))
        .map((a) => a.nameKey)
    )
  })

  /** The names to link in step 3: the ones memory does not know, in file order of most lines first. */
  protected readonly linkRows_ = computed(() => {
    const known = this.storedKeys_()
    const drafts = this.drafts_()
    return [...this.names_().values()]
      .filter((n) => !known.has(n.key) || !!drafts[n.key])
      .sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name, 'he'))
  })

  /** Stored aliases, overridden by what the owner confirmed in this session and by the names that equal a dish. */
  private readonly links_ = computed<StoredAlias[]>(() => {
    const byKey = new Map<string, StoredAlias>()
    for (const a of this.aliases_()) {
      byKey.set(a.nameKey, {
        nameKey: a.nameKey,
        action: a.action,
        menuDishId: a.menuDishId,
        factor: a.portionFactor ?? 1
      })
    }
    for (const [key, d] of Object.entries(this.drafts_())) {
      if (!d.confirmed && !(d.preselected && d.dishId)) continue
      const factor = cleanFactor(d.factor) ?? 1
      byKey.set(
        key,
        d.skip
          ? { nameKey: key, action: 'skip', factor: 1 }
          : { nameKey: key, action: 'dish', menuDishId: d.dishId, factor }
      )
    }
    return [...byKey.values()]
  })

  private readonly applied_ = computed(() => applyLinks(this.lines_(), this.links_(), this.dishIds_()))
  protected readonly days_ = computed<SalesDay[]>(() =>
    buildDays(this.applied_().linked, this.includesVat_() ? this.withoutVat_ : undefined)
  )
  protected readonly problems_ = computed(() => this.lines_().filter((l) => l.reasons.length > 0))
  protected readonly unlinkedCount_ = computed(() => this.applied_().unlinked.length)

  /** The live totals line: follows a column choice, a link or a portion factor at once. */
  protected readonly counts_ = computed(() => {
    const days = this.days_()
    const units = days.reduce((sum, d) => sum + d.rows.reduce((s, r) => s + r.sold, 0), 0)
    return {
      lines: this.lines_().length,
      days: days.length,
      units: Math.round(units * 100) / 100,
      unlinked: this.unlinkedCount_(),
      problems: this.problems_().length
    }
  })

  protected readonly countsText_ = computed(() => {
    const c = this.counts_()
    return this.translation_
      .translate('sales_import_counts')
      .replace('{n}', String(c.lines))
      .replace('{days}', String(c.days))
      .replace('{units}', String(c.units))
      .replace('{unlinked}', String(c.unlinked))
      .replace('{problems}', String(c.problems))
  })

  protected readonly foundText_ = computed(() =>
    this.translation_.translate('sales_import_found').replace('{n}', String(this.lines_().length))
  )

  private isClosed_(month: string): boolean {
    return !!this.months_.monthOf(month)?.closedAt
  }

  private chipOf_(day: SalesDay): DayChip {
    if (this.isClosed_(day.date.slice(0, 7))) return 'closed'
    const stored = this.stored_()[day.date]
    if (!stored) return 'new'
    const same = day.rows.every((r) => {
      const old = stored.rows.find((x) => x.menuDishId === r.menuDishId)
      return !!old && old.sold === r.sold && (r.netSales === undefined || old.netSales === r.netSales)
    })
    return same ? 'same' : 'changed'
  }

  /** The dishes of the preview columns: the ones with most units. */
  protected readonly previewDishes_ = computed(() => {
    const totals = new Map<string, number>()
    for (const d of this.days_())
      for (const r of d.rows) totals.set(r.menuDishId, (totals.get(r.menuDishId) ?? 0) + r.sold)
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  })
  protected readonly shownDishes_ = computed(() =>
    this.previewDishes_()
      .slice(0, PREVIEW_DISHES)
      .map((id) => ({ id, name: this.dishNames_().get(id) ?? '' }))
  )
  protected readonly restDishes_ = computed(() => Math.max(0, this.previewDishes_().length - PREVIEW_DISHES))

  protected readonly previewDays_ = computed(() => {
    const shown = new Set(this.shownDishes_().map((d) => d.id))
    return this.days_()
      .slice(0, PREVIEW_DAYS)
      .map((day) => ({
        date: day.date,
        chip: this.chipOf_(day),
        cells: this.shownDishes_().map((d) => day.rows.find((r) => r.menuDishId === d.id)?.sold ?? 0),
        rest: Math.round(day.rows.filter((r) => !shown.has(r.menuDishId)).reduce((s, r) => s + r.sold, 0) * 100) / 100,
        floored: day.floored.length > 0
      }))
  })
  protected readonly moreDays_ = computed(() => Math.max(0, this.days_().length - PREVIEW_DAYS))

  /** The days the save sends: every day outside a closed month. */
  private readonly sendable_ = computed(() => this.days_().filter((d) => !this.isClosed_(d.date.slice(0, 7))))

  protected readonly saveWhy_ = computed<string | null>(() => {
    if (!this.table_()) return 'sales_import_why_no_file'
    if (this.missingKey_()) return 'sales_import_column_required'
    if (this.tooMany_()) return 'sales_import_too_many'
    if (this.sendable_().length === 0) return 'sales_import_why_nothing'
    return null
  })

  // ── page contract for the leave warning ─────────────────────────────────

  hasRealChanges(): boolean {
    return this.table_() !== null && this.savedDays_() === null
  }

  protected labelOf_(key: string): string {
    return this.translation_.translate(key)
  }

  protected reasonKey_(reason: SalesLineReason): string {
    return `sales_import_reason_${reason}`
  }

  protected chipKey_(chip: DayChip): string {
    return `sales_import_chip_${chip}`
  }

  protected sampleOf_(index: number): string {
    return this.table_()?.rows[0]?.[index] ?? ''
  }

  /** The tooltip of a column dropdown: the first value of the chosen column. */
  protected sampleHint_(field: FieldKey): string {
    const index = this.mapping_()[field]
    const sample = index >= 0 ? this.sampleOf_(index) : ''
    return `${this.translation_.translate('sales_import_sample')}: ${sample}`
  }

  protected moreDaysText_(): string {
    return this.translation_.translate('sales_import_more_days').replace('{n}', String(this.moreDays_()))
  }

  protected draftOf_(key: string): LinkDraft | undefined {
    return this.drafts_()[key]
  }

  protected failedText_(): string {
    return this.translation_
      .translate('sales_import_partial_failed')
      .replace('{n}', String(this.saveFailedAfter_() ?? 0))
  }

  protected savedText_(): string {
    return this.translation_.translate('sales_import_saved').replace('{days}', String(this.savedDays_() ?? 0))
  }

  protected reasonsText_(line: SalesLine): string {
    return line.reasons.map((r) => this.translation_.translate(this.reasonKey_(r))).join(', ')
  }

  /** The first lines with a problem, for the "needs a check" list. */
  protected readonly shownProblems_ = computed(() => this.problems_().slice(0, 5))

  // ── reading ─────────────────────────────────────────────────────────────

  protected async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    if (file) await this.read_(file)
  }

  protected retryRead(): void {
    if (this.lastFile_) void this.read_(this.lastFile_)
  }

  /** Reload of the dishes, the aliases and the closed months (the empty/error state of step 3). */
  protected async loadReference(): Promise<void> {
    this.loadFailed_.set(false)
    try {
      await Promise.all([this.dishData_.load(), this.months_.load()])
      this.aliases_.set(await this.service_.loadAliases())
      if (this.dishData_.loadFailed_() || this.months_.loadFailed_()) this.loadFailed_.set(true)
    } catch {
      this.loadFailed_.set(true)
    }
  }

  protected async retryLoad(): Promise<void> {
    await this.loadReference()
    this.seedMissingDrafts_()
    await this.loadStored_()
  }

  private async read_(file: File): Promise<void> {
    this.lastFile_ = file
    this.sourceFile_.set(null)
    this.isReading_.set(true)
    this.readErrorKey_.set(null)
    this.savedDays_.set(null)
    this.saveFailedAfter_.set(null)
    this.drafts_.set({})
    try {
      const table = await readImportFile(file)
      await this.loadReference()
      this.mapping_.set(this.rememberedMapping_(table.header))
      this.table_.set(table)
      this.seedDrafts_()
      await this.loadStored_()
    } catch (err) {
      this.table_.set(null)
      const code = err instanceof ImportFileError ? err.code : 'unreadable'
      this.readErrorKey_.set(
        code === 'too_big'
          ? 'sales_import_too_big'
          : code === 'bad_type'
            ? 'sales_import_bad_type'
            : 'sales_import_unreadable'
      )
    } finally {
      this.isReading_.set(false)
    }
  }

  /** The guess, then the column names (and the VAT tick) the owner chose last time in this session (P1). */
  private rememberedMapping_(header: string[]): SalesMapping {
    const guess = guessSalesColumns(header)
    this.includesVatChoice_.set(null)
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as SavedColumns | null
      if (!saved) return guess
      for (const f of FIELDS) {
        const name = saved[f.key]
        const at = name ? header.indexOf(name) : -1
        if (at >= 0) guess[f.key] = at
      }
      if (typeof saved.includesVat === 'boolean' && saved.amount && header[guess.amount] === saved.amount)
        this.includesVatChoice_.set(saved.includesVat)
    } catch {
      /* no session value */
    }
    return guess
  }

  private rememberMapping_(): void {
    const header = this.table_()?.header ?? []
    const m = this.mapping_()
    const saved: SavedColumns = {}
    for (const f of FIELDS) if (m[f.key] >= 0 && header[m[f.key]]) saved[f.key] = header[m[f.key]]
    const choice = this.includesVatChoice_()
    if (choice !== null) saved.includesVat = choice
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(saved))
    } catch {
      /* storage may be off */
    }
  }

  /**
   * A name equal to a dish name is pre-selected and counts as linked at once; the owner can change the dish. Confirm
   * stores it as an alias.
   */
  private seedDrafts_(): void {
    const drafts: Record<string, LinkDraft> = {}
    for (const row of this.linkRows_()) {
      const dishId = this.dishByKey_().get(row.key) ?? ''
      drafts[row.key] = {
        dishId,
        factor: '1',
        skip: false,
        confirmed: false,
        preselected: dishId !== '',
        failed: false
      }
    }
    this.drafts_.set(drafts)
  }

  private async loadStored_(): Promise<void> {
    const months = [...new Set(this.days_().map((d) => d.date.slice(0, 7)))]
    const stored: Record<string, StoredSalesDay> = {}
    try {
      for (const month of months) for (const day of await this.service_.loadMonth(month)) stored[day.date] = day
    } catch {
      /* the chips then say "new"; the save is still safe (replace) */
    }
    this.stored_.set(stored)
  }

  protected setMapping(field: FieldKey, value: string): void {
    const index = Number(value)
    this.mapping_.update((m) => {
      const next = { ...m }
      for (const f of FIELDS) if (f.key !== field && next[f.key] === index && index >= 0) next[f.key] = -1
      next[field] = index
      return next
    })
    if (field === 'amount') this.includesVatChoice_.set(null)
    this.rememberMapping_()
    this.seedMissingDrafts_()
    void this.loadStored_()
  }

  protected toggleIncludesVat(): void {
    this.includesVatChoice_.set(!this.includesVat_())
    this.rememberMapping_()
  }

  private seedMissingDrafts_(): void {
    this.drafts_.update((all) => {
      const next = { ...all }
      for (const row of this.linkRows_()) {
        if (next[row.key]) continue
        const dishId = this.dishByKey_().get(row.key) ?? ''
        next[row.key] = {
          dishId,
          factor: '1',
          skip: false,
          confirmed: false,
          preselected: dishId !== '',
          failed: false
        }
      }
      return next
    })
  }

  // ── step 3: the links ───────────────────────────────────────────────────

  private patchDraft_(key: string, patch: Partial<LinkDraft>): void {
    this.drafts_.update((all) => (all[key] ? { ...all, [key]: { ...all[key], ...patch } } : all))
  }

  protected setDish(key: string, dishId: string): void {
    this.patchDraft_(key, { dishId, skip: false })
    if (this.draftOf_(key)?.confirmed) void this.persist_(key)
  }

  protected undoSkip(key: string): void {
    const dishId = this.dishByKey_().get(key) ?? ''
    this.patchDraft_(key, { skip: false, confirmed: false, dishId, preselected: dishId !== '' })
  }

  protected setFactor(key: string, factor: string): void {
    this.patchDraft_(key, { factor })
  }

  /** A factor box left after an edit of an already confirmed link stores it again. */
  protected factorDone(key: string): void {
    if (this.draftOf_(key)?.confirmed) void this.persist_(key)
  }

  protected factorValid_(key: string): boolean {
    return cleanFactor(this.draftOf_(key)?.factor ?? '') !== null
  }

  protected canConfirm_(key: string): boolean {
    const d = this.draftOf_(key)
    if (!d) return false
    return d.skip || (d.dishId !== '' && this.factorValid_(key))
  }

  protected skip(key: string): void {
    this.patchDraft_(key, { skip: true, dishId: '', confirmed: true, preselected: false })
    void this.persist_(key)
  }

  protected confirm(key: string): void {
    if (!this.canConfirm_(key)) return
    this.patchDraft_(key, { confirmed: true, preselected: false })
    void this.persist_(key)
  }

  /** Stores the link as an alias; a failure is shown on the row and the link still applies to this save. */
  private async persist_(key: string): Promise<void> {
    const d = this.draftOf_(key)
    const row = this.names_().get(key)
    if (!d || !row) return
    const factor = cleanFactor(d.factor) ?? 1
    const existing = this.aliases_().find((a) => a.nameKey === key)
    try {
      const saved = await this.service_.saveAlias(
        row.name,
        d.skip ? 'skip' : 'dish',
        d.skip ? undefined : d.dishId,
        factor,
        existing
      )
      this.aliases_.update((list) => [...list.filter((a) => a.nameKey !== key), saved])
      this.patchDraft_(key, { failed: false })
    } catch {
      this.patchDraft_(key, { failed: true })
    }
  }

  /** Keeps the chosen file right before the days are saved; a retry after a stopped save reuses the kept copy. */
  private async keepFile_(): Promise<string | undefined> {
    const kept = this.sourceFile_()
    if (kept) return kept.id
    const file = this.lastFile_
    if (!file) return undefined
    const id = await this.sourceFiles_.upload(file, 'sales')
    if (id) this.sourceFile_.set({ id, name: file.name })
    return id ?? undefined
  }

  // ── step 4: save ────────────────────────────────────────────────────────

  /** One batch of at most 31 days after the previous one answered; a failed batch stops and keeps the preview. */
  protected async save(): Promise<void> {
    if (this.saveWhy_() || this.isSaving_()) return
    this.isSaving_.set(true)
    this.saveFailedAfter_.set(null)
    this.savedSoFar_ = 0
    try {
      const sourceFileId = await this.keepFile_()
      for (const batch of splitIntoBatches(this.sendable_())) {
        await this.service_.importDays(batch, sourceFileId)
        this.savedSoFar_ += batch.length
      }
      this.savedDays_.set(this.savedSoFar_)
      await this.loadStored_()
    } catch {
      this.saveFailedAfter_.set(this.savedSoFar_)
    } finally {
      this.isSaving_.set(false)
    }
  }
}
