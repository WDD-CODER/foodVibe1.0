import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild
} from '@angular/core'
import { DatePipe, DecimalPipe } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { Recipe } from '@models/recipe.model'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import {
  WASTE_KINDS,
  WASTE_MAX_QUANTITY,
  WASTE_NOTE_MAX,
  WASTE_REASONS,
  type WasteKind,
  type WasteReason
} from '@schemas/waste/waste-input.schema'
import { israelDayOf } from '@schemas/entities/prep-sheet.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { unitOptionsFor, unitPickLabel, unitPicksFor, type UnitPick } from 'src/app/core/utils/stock-count.util'
import { unitLabel } from 'src/app/core/utils/supplier-orders.util'
import type { ExportPayload } from 'src/app/core/utils/export.util'
import { formatQty } from 'src/app/core/engine/rounding'
import { ExportPreviewComponent } from 'src/app/shared/export-preview/export-preview.component'
import { UnitRegistryService } from '@services/unit-registry.service'
import { WasteExportService } from '@services/waste-export.service'
import { StockCountService } from '../../services/stock-count.service'
import { onLiveChange } from '@services/base-entity-data.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import {
  costOfEntries,
  groupEntries,
  periodBounds,
  wasteDateAllowed,
  WasteService,
  wastedAtOf,
  type WasteGroup,
  type WastePeriod
} from './waste.service'

type LoadState = 'loading' | 'ready' | 'failed'

interface ReportRow {
  key: string
  label: string
  count: number
  /** Null for staff, who see no money, and for a row where nothing could be priced. */
  cost: number | null
  note: string | null
}

const PERIODS: readonly { id: WastePeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'waste_period_today' },
  { id: 'week', labelKey: 'waste_period_7' },
  { id: 'month', labelKey: 'waste_period_30' }
]
/** The reasons that are counted apart from real spoilage; their chips say so in a tooltip. */
const HINTED_REASONS: readonly WasteReason[] = ['staff_meal', 'comp']

function isDish(recipe: Recipe): boolean {
  return recipe.recipeType === 'dish' || !!(recipe.prepItems?.length || recipe.prepCategories?.length)
}

/** Plan 862: log what was thrown away, see today's entries and where the loss comes from. */
@Component({
  selector: 'app-waste',
  standalone: true,
  imports: [
    PageHeaderComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    ExportPreviewComponent,
    LucideAngularModule,
    TranslatePipe,
    CounterComponent,
    DateFieldComponent,
    CustomSelectComponent,
    EmptyStateComponent,
    FormFieldComponent,
    LoaderComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './waste.component.html',
  styleUrl: './waste.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WasteComponent implements OnInit {
  private readonly waste_ = inject(WasteService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly stationRegistry_ = inject(StationRegistryService)
  private readonly export_ = inject(WasteExportService)
  private readonly stock_ = inject(StockCountService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly logging_ = inject(LoggingService)
  private readonly translation_ = inject(TranslationService)
  private readonly units_ = inject(UnitRegistryService)

  protected readonly kinds = WASTE_KINDS
  protected readonly reasons = WASTE_REASONS
  protected readonly periods = PERIODS
  protected readonly maxQuantity = WASTE_MAX_QUANTITY
  protected readonly noteMax = WASTE_NOTE_MAX

  protected readonly kind_ = signal<WasteKind>('product')
  protected readonly itemId_ = signal('')
  protected readonly amount_ = signal(0)
  /** A value of `unitOptions_`; for a prep or dish, its yield unit. */
  protected readonly unit_ = signal('')
  protected readonly reason_ = signal<WasteReason | null>(null)
  /** '' is the general station. */
  protected readonly station_ = signal('')
  protected readonly note_ = signal('')
  protected readonly saving_ = signal(false)
  protected readonly loadState_ = signal<LoadState>('loading')
  protected readonly period_ = signal<WastePeriod>('today')
  /** The last 30 days, newest first: today's list and every period of the report are cut from it. */
  private readonly entries_ = signal<WasteEntry[]>([])

  protected readonly showMoney_ = this.permission_.isOwner_
  /** What is left of the product whose waste was just saved; null = nothing to say. */
  protected readonly stockLine_ = signal<string | null>(null)
  /** The shown line is about a counted product, so it links to the par page. */
  protected readonly stockCounted_ = signal(false)
  /** Raised by every save and kind change, so a late on-hand answer is dropped. */
  private stockAsk_ = 0
  /** Plan 1050: own saves and cancels running now, how many started or ended, and the quiet reads around them. */
  private writing_ = 0
  private writes_ = 0
  private reads_ = 0
  private readLater_ = false
  protected readonly preview_ = signal<ExportPayload | null>(null)
  private readonly exportButton_ = viewChild<ElementRef<HTMLButtonElement>>('exportButton')
  protected readonly exportBlockedWhy_ = computed(() =>
    this.periodEntries_().length ? null : this.translation_.translate('waste_export_empty')
  )

  protected readonly itemOptions_ = computed(() => {
    const kind = this.kind_()
    const items =
      kind === 'product'
        ? this.kitchen_.products_()
        : this.kitchen_.recipes_().filter((r) => isDish(r) === (kind === 'dish'))
    return items
      .map((i) => ({ value: i._id, label: i.nameHebrew }))
      .sort((a, b) => a.label.localeCompare(b.label, 'he'))
  })

  /** A unit whose size depends on the supplier is offered once per supplier. */
  private readonly unitPicks_ = computed<UnitPick[]>(() => {
    if (this.kind_() !== 'product') return []
    const product = this.kitchen_.productsById_().get(this.itemId_())
    return product ? unitPicksFor(product, unitOptionsFor(product), this.units_) : []
  })
  protected readonly unitOptions_ = computed(() => {
    const product = this.kitchen_.productsById_().get(this.itemId_())
    if (!product) return []
    const suppliers = this.kitchen_.suppliersById_()
    const t = (key: string): string => this.translation_.translate(key)
    return this.unitPicks_().map((pick) => ({
      value: pick.value,
      label: pick.supplierId ? unitPickLabel(product, pick, this.units_, suppliers, t) : pick.unit
    }))
  })

  protected readonly stations_ = computed(() => {
    const known = this.stationRegistry_.stations_()
    const chosen = this.station_()
    return chosen && !known.includes(chosen) ? [...known, chosen] : known
  })

  /** Plan 935 (F-069): the day the waste happened (ISO); today by default. Only the last 30 days can be picked. */
  protected readonly date_ = signal(israelDayOf(Date.now()))
  protected readonly dateInvalid_ = signal(false)
  protected readonly dateOk_ = computed(() => !this.dateInvalid_() && wasteDateAllowed(this.date_(), Date.now()))

  protected readonly blockedWhy_ = computed(() => {
    if (!this.dateOk_()) return this.translation_.translate('waste_date_hint')
    const ready = !!this.itemId_() && this.amount_() > 0 && !!this.reason_() && !this.saving_()
    return ready ? null : this.translation_.translate('waste_save_blocked')
  })

  protected readonly todayEntries_ = computed(() => this.inPeriod_('today'))
  protected readonly periodEntries_ = computed(() => this.inPeriod_(this.period_()))
  private readonly groups_ = computed(() => groupEntries(this.periodEntries_()))
  protected readonly cost_ = computed(() =>
    this.showMoney_() ? costOfEntries(this.periodEntries_(), (e) => this.export_.costOf(e)) : null
  )

  protected readonly sections_ = computed<{ titleKey: string; rows: ReportRow[] }[]>(() => {
    const groups = this.groups_()
    const cost = this.cost_()
    const row = (group: WasteGroup, label: string, costs: Map<string, number> | undefined): ReportRow => ({
      key: group.key,
      label,
      count: group.count,
      cost: costs?.get(group.key) ?? null,
      note: null
    })
    return [
      {
        titleKey: 'waste_by_reason',
        rows: groups.byReason.map((g) => row(g, this.reasonLabel_(g.key), cost?.byReason))
      },
      {
        titleKey: 'waste_by_station',
        rows: groups.byStation.map((g) => row(g, this.stationLabel_(g.key), cost?.byStation))
      },
      {
        titleKey: 'waste_top_items',
        rows: groups.topItems.map((g) => ({
          ...row(g, g.name, cost?.byItem),
          note: this.translation_
            .translate('waste_most_common_reason')
            .replace('{reason}', this.reasonLabel_(g.topReason))
        }))
      }
    ]
  })

  constructor() {
    onLiveChange(['wasteEntries'], () => void this.refresh_())
  }

  ngOnInit(): void {
    void this.load()
  }

  protected async load(): Promise<void> {
    this.reads_++
    this.readLater_ = false
    this.loadState_.set('loading')
    try {
      const { from, to } = periodBounds('month', Date.now())
      const [entries] = await Promise.all([this.waste_.load(from, to), this.loadCatalog_()])
      this.entries_.set(entries)
      this.loadState_.set('ready')
      this.resumeReads_()
    } catch (err) {
      this.logging_.error({ event: 'waste.load_error', message: 'Failed to load waste', context: { err } })
      this.loadState_.set('failed')
    }
  }

  /**
   * Plan 1050: another window changed the waste. Reads the entries again and nothing else, so the form stays as it is
   * a failure keeps the list. An answer that an own save or cancel crossed is dropped and read again after it, and a
   * notice that arrives while the page loads is read once it is ready.
   */
  private async refresh_(): Promise<void> {
    if (this.loadState_() === 'loading') this.readLater_ = true
    if (this.loadState_() !== 'ready') return
    if (this.writing_ > 0) {
      this.readLater_ = true
      return
    }
    const mine = ++this.reads_
    const writes = this.writes_
    const { from, to } = periodBounds('month', Date.now())
    let entries: WasteEntry[]
    try {
      entries = await this.waste_.load(from, to)
    } catch {
      return
    }
    if (mine !== this.reads_) return
    if (writes !== this.writes_) return this.refresh_()
    this.entries_.set(entries)
  }

  private async ownWrite_<T>(write: () => Promise<T>): Promise<T> {
    this.writing_++
    this.writes_++
    try {
      return await write()
    } finally {
      this.writing_--
      this.writes_++
      if (this.writing_ === 0) this.resumeReads_()
    }
  }

  private resumeReads_(): void {
    if (!this.readLater_) return
    this.readLater_ = false
    void this.refresh_()
  }

  /** Plan 896: the page loads the catalog itself (its route no longer blocks); a failed earlier load is tried again. */
  private async loadCatalog_(): Promise<void> {
    const services = [this.productData_, this.recipeData_, this.dishData_]
    await Promise.all(services.map((s) => (s.loadFailed_() ? s.retryLoad() : s.ensureLoaded())))
    if (services.some((s) => s.loadFailed_())) throw new Error('catalog load failed')
  }

  protected pickKind(kind: WasteKind): void {
    if (kind === this.kind_()) return
    this.kind_.set(kind)
    this.clearStockLine_()
    this.itemId_.set('')
    this.unit_.set('')
  }

  /** A product starts in its base unit; a prep or dish takes its yield unit and its station. */
  protected pickItem(id: string): void {
    this.itemId_.set(id)
    if (this.kind_() === 'product') {
      this.unit_.set(this.kitchen_.productsById_().get(id)?.baseUnit ?? '')
      return
    }
    const recipe = this.kitchen_.recipesById_().get(id)
    this.unit_.set(recipe ? recipe.yieldUnit || 'unit' : '')
    if (recipe?.defaultStation) this.station_.set(recipe.defaultStation)
  }

  protected hintKey(reason: WasteReason): string | null {
    return HINTED_REASONS.includes(reason) ? 'waste_reason_hint_staff_meal' : null
  }

  protected async save(): Promise<void> {
    const reason = this.reason_()
    if (this.blockedWhy_() || !reason) return
    const note = this.note_().trim()
    const pick = this.unitPicks_().find((p) => p.value === this.unit_())
    const wastedAt = wastedAtOf(this.date_(), Date.now())
    this.saving_.set(true)
    this.clearStockLine_()
    try {
      const input = {
        kind: this.kind_(),
        itemId: this.itemId_(),
        quantity: this.amount_(),
        unit: pick?.unit ?? this.unit_(),
        ...(pick?.supplierId && { supplierId: pick.supplierId }),
        reason,
        ...(wastedAt !== undefined && { wastedAt }),
        ...(this.station_() && { station: this.station_() }),
        ...(note && { note })
      }
      const entry = await this.ownWrite_(() => this.waste_.create(input))
      this.entries_.update((list) => (list.some((e) => e._id === entry._id) ? list : [entry, ...list]))
      this.itemId_.set('')
      this.unit_.set('')
      this.amount_.set(0)
      this.note_.set('')
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('waste_saved'))
      if (entry.kind === 'product') void this.showStockLeft_(entry)
    } catch (err) {
      this.logging_.error({ event: 'waste.save_error', message: 'Failed to save waste', context: { err } })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('waste_save_failed'))
    } finally {
      this.saving_.set(false)
    }
  }

  protected openExportPreview(): void {
    if (this.exportBlockedWhy_()) return
    this.preview_.set(this.export_.getReportPreviewPayload(this.periodEntries_(), this.period_()))
  }

  protected async exportFromPreview(): Promise<void> {
    const entries = this.periodEntries_()
    const period = this.period_()
    this.closePreview()
    try {
      await this.export_.exportReport(entries, period)
    } catch (err) {
      this.logging_.error({ event: 'waste.export_error', message: 'Failed to export waste', context: { err } })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('export_failed'))
    }
  }

  protected printPreview(): void {
    window.print()
  }

  protected closePreview(): void {
    this.preview_.set(null)
    this.exportButton_()?.nativeElement.focus()
  }

  private clearStockLine_(): void {
    this.stockAsk_++
    this.stockLine_.set(null)
    this.stockCounted_.set(false)
  }

  /** Reads the product's on-hand row after its waste; a failed read leaves the line out. */
  private async showStockLeft_(entry: WasteEntry): Promise<void> {
    const ask = this.stockAsk_
    try {
      const rows = await this.stock_.loadOnHand()
      if (ask !== this.stockAsk_) return
      const row = rows.find((r) => r.productId === entry.itemId)
      if (!row) {
        this.stockLine_.set(this.translation_.translate('waste_stock_never_counted').replace('{name}', entry.itemName))
        return
      }
      const baseUnit = this.kitchen_.productsById_().get(entry.itemId)?.baseUnit ?? ''
      const left = formatQty(row.baseQuantity, baseUnit)
      this.stockCounted_.set(true)
      this.stockLine_.set(
        this.translation_
          .translate('waste_stock_now')
          .replace('{name}', entry.itemName)
          .replace('{qty}', String(left.qty))
          .replace(
            '{unit}',
            unitLabel(left.unit, (key) => this.translation_.translate(key))
          )
      )
    } catch (err) {
      this.logging_.error({ event: 'waste.on_hand_error', message: 'Failed to read stock', context: { err } })
    }
  }

  protected canCancel(entry: WasteEntry): boolean {
    return this.permission_.can('delete', { type: 'wasteEntries', doc: entry })
  }

  protected async cancel(entry: WasteEntry): Promise<void> {
    const sure = await this.confirm_.open('waste_cancel_confirm', { variant: 'danger', saveLabel: 'confirm' })
    if (!sure) return
    try {
      await this.ownWrite_(() => this.waste_.void(entry._id))
      this.entries_.update((list) => list.filter((e) => e._id !== entry._id))
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('waste_cancelled'))
      // F-070: the shown "stock now" line is out of date; read it again for a product, drop it for anything else.
      this.clearStockLine_()
      if (entry.kind === 'product') void this.showStockLeft_(entry)
    } catch (err) {
      this.logging_.error({ event: 'waste.void_error', message: 'Failed to cancel waste', context: { err } })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('waste_cancel_failed'))
    }
  }

  protected countText(key: string, n: number): string {
    return this.translation_.translate(key).replace('{n}', String(n))
  }

  protected eventText(entry: WasteEntry): string {
    return this.translation_.translate('waste_event').replace('{name}', () => entry.eventName ?? '')
  }

  protected loggedByText(entry: WasteEntry): string {
    return this.translation_.translate('waste_logged_by').replace('{name}', entry.createdByName)
  }

  protected stationLabel_(station: string): string {
    return this.translation_.translate(station || 'waste_station_none')
  }

  private reasonLabel_(reason: string): string {
    return this.translation_.translate(`waste_reason_${reason}`)
  }

  private inPeriod_(period: WastePeriod): WasteEntry[] {
    const { from, to } = periodBounds(period, Date.now())
    return this.entries_().filter((e) => e.wastedAt >= from && e.wastedAt <= to)
  }
}
