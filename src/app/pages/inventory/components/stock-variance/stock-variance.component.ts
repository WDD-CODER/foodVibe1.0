import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { MenuDish } from '@models/menu-dish.model'
import type { Product } from '@models/product.model'
import type { StockCount } from '@schemas/entities/stock-count.schema'
import type { StockMovement } from '@schemas/entities/stock-movement.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { formatMoney, formatPct1, formatQty } from 'src/app/core/engine/rounding'
import type { UnitConversion } from 'src/app/core/engine/event-plan.types'
import { isoFromCountedAt } from 'src/app/core/utils/stock-count.util'
import {
  computeStockVariance,
  periodDays,
  type StockAmount,
  type VarianceRow,
  type VarianceSalesDay,
  type VarianceTone
} from 'src/app/core/utils/stock-variance.util'
import { StorageService } from '@services/async-storage.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { PermissionService } from '@services/permission.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DishSalesDayService } from '../../../restaurant-menu/dish-sales/dish-sales-day.service'
import { StockCountService, type UsageDish } from '../../services/stock-count.service'
import { WasteService } from '../waste/waste.service'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

/** The ceilings of the two reads: a full answer may be a cut one, so it counts as not read. */
const MOVEMENTS_CAP = 20_000
const WASTE_CAP = 2000

const DASH = '—'

type LoadState = 'loading' | 'ready' | 'failed' | 'denied'

/** A month of sales; `dishes` holds the links a non-owner gets with it (the owner reads the menu itself). */
interface MonthSales {
  days: VarianceSalesDay[]
  dishes: UsageDish[]
}

/** One calendar month of waste and sales; null = not read. */
interface MonthData {
  waste: StockAmount[] | null
  sales: MonthSales | null
}

interface ColumnDef {
  id: 'open' | 'received' | 'waste' | 'used' | 'expected' | 'counted' | 'diff' | 'money'
  labelKey: string
  hasFormula: boolean
  /** The order the column falls into the switching column; 1 falls first. */
  fall: number
}

interface Cell {
  id: ColumnDef['id']
  labelKey: string
  num: string
  unit: string
  /** The word that marks a loss or a surplus beside the number. */
  mark: string
  tone: VarianceTone
}

const column = (id: ColumnDef['id'], labelKey: string, fall: number): ColumnDef => ({
  id,
  labelKey,
  fall,
  hasFormula: id === 'expected' || id === 'diff'
})

const COLUMNS: readonly ColumnDef[] = [
  column('open', 'stock_variance_col_open', 1),
  column('received', 'stock_variance_col_received', 2),
  column('waste', 'stock_variance_col_waste', 3),
  column('used', 'stock_variance_col_used', 4),
  column('expected', 'stock_variance_col_expected', 5),
  column('counted', 'stock_variance_col_counted', 6),
  column('diff', 'stock_variance_col_diff', 8),
  column('money', 'stock_variance_col_money', 7)
]

const signed = (n: number, text: string): string => (n < 0 ? `−${text}` : text)
const money = (n: number | null): string => (n === null ? DASH : signed(n, formatMoney(Math.abs(n))))
const shortDay = (iso: string): string => iso.split('-').reverse().join('/')

/** Plan 867: what the kitchen should have used between two stock counts against what it really used. Reads only. */
@Component({
  selector: 'app-stock-variance',
  standalone: true,
  imports: [
    NameFitDirective,
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    ListShellComponent,
    LoaderComponent,
    TooltipDirective,
    ...COLUMN_CAROUSEL
  ],
  templateUrl: './stock-variance.component.html',
  styleUrl: './stock-variance.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockVarianceComponent implements OnInit {
  private readonly stock_ = inject(StockCountService)
  private readonly waste_ = inject(WasteService)
  private readonly salesDays_ = inject(DishSalesDayService)
  private readonly storage_ = inject(StorageService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly menuDishes_ = inject(MenuDishDataService)
  private readonly menuDishCost_ = inject(MenuDishCostService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly permission_ = inject(PermissionService)
  private readonly logging_ = inject(LoggingService)
  private readonly translation_ = inject(TranslationService)

  private readonly units_: UnitConversion = {
    getConversion: (key) => this.unitRegistry_.getConversion(key),
    has: (key) => key in this.unitRegistry_.globalUnits_()
  }

  protected readonly isOwner_ = this.permission_.isOwner_
  protected readonly loadState_ = signal<LoadState>('loading')
  protected readonly counts_ = signal<StockCount[]>([])
  protected readonly openId_ = signal('')
  protected readonly closeId_ = signal('')
  protected readonly isOrderRefused_ = signal(false)
  private readonly received_ = signal<StockAmount[] | null>(null)
  private readonly months_ = signal<ReadonlyMap<string, MonthData>>(new Map())

  protected readonly countOptions_ = computed(() => {
    const counts = this.counts_()
    const days = counts.map((c) => isoFromCountedAt(c.countedAt))
    return counts.map((c, i) => {
      const date = shortDay(days[i])
      // Two counts of one day are told apart by their time.
      const isRepeated = days.indexOf(days[i]) !== days.lastIndexOf(days[i])
      const time = new Date(c.countedAt).toTimeString().slice(0, 5)
      return { value: c._id, label: isRepeated ? `${date} ${time}` : date }
    })
  })

  private readonly pick_ = computed(() => {
    const opening = this.counts_().find((c) => c._id === this.openId_())
    const closing = this.counts_().find((c) => c._id === this.closeId_())
    return opening && closing ? { opening, closing } : null
  })

  private readonly neededMonths_ = computed(() => {
    const pick = this.pick_()
    if (!pick) return []
    return [...new Set(periodDays(pick.opening.countedAt, pick.closing.countedAt).map((d) => d.slice(0, 7)))]
  })

  /** Null while the picked period is still loading. */
  protected readonly result_ = computed(() => {
    const pick = this.pick_()
    const months = this.neededMonths_().map((m) => this.months_().get(m))
    if (!pick || months.some((m) => !m)) return null
    const data = months as MonthData[]
    const isOwner = this.isOwner_()
    const canReadSales = !isOwner || this.menuDishes_.loadState_() !== 'failed'
    const waste = data.some((m) => !m.waste) ? null : data.flatMap((m) => m.waste ?? [])
    const sales = !canReadSales || data.some((m) => !m.sales) ? null : data.flatMap((m) => m.sales?.days ?? [])
    // A non-owner's links carry no name or price: names come from the sales rows, and no money is shown to him.
    const menuDishes = isOwner
      ? this.menuDishes_.allDishes_()
      : (data.flatMap((m) => m.sales?.dishes ?? []) as MenuDish[])
    const received = this.received_()
    const variance = computeStockVariance({
      ...pick,
      received,
      waste,
      sales,
      menuDishes,
      recipes: this.kitchen_.recipes_(),
      products: this.kitchen_.products_(),
      units: this.units_,
      unitPrice: (p) => this.unitPrice_(p),
      netPrice: (d) => this.menuDishCost_.netPrice(d),
      sortBy: isOwner ? 'money' : 'percent'
    })
    return { ...variance, hasUnread: !received || !waste || !sales }
  })

  protected readonly columnDefs_ = computed(() => COLUMNS.filter((c) => c.id !== 'money' || this.isOwner_()))

  protected readonly columns_ = computed<readonly ListColumn[]>(() => [
    { id: 'product', track: '1.6fr', min: '9rem', phoneMin: '7rem', stay: true },
    ...this.columnDefs_().map((c) => ({ id: c.id, track: '1fr', min: '5.5rem', fall: c.fall }))
  ])

  protected readonly rows_ = computed(() => {
    const defs = this.columnDefs_()
    return (this.result_()?.rows ?? []).map((row) => ({
      productId: row.productId,
      name: row.name,
      cells: defs.map((def) => this.cellOf_(row, def))
    }))
  })

  protected readonly summary_ = computed(() => {
    const summary = this.result_()?.summary
    if (!summary) return null
    const pct = (n: number | null): string => (n === null ? DASH : formatPct1(n))
    return {
      actual: money(summary.actualCost),
      actualPct: pct(summary.actualPct),
      theory: money(summary.theoryCost),
      theoryPct: pct(summary.theoryPct),
      difference: money(summary.difference),
      partial: summary.partial,
      losses: summary.losses ?? DASH,
      surpluses: summary.surpluses ?? DASH
    }
  })

  protected readonly periodText_ = computed(() => {
    const pick = this.pick_()
    const days = this.result_()?.days
    if (!pick || !days) return ''
    return this.translation_
      .translate(days.length === 1 ? 'stock_variance_period_one' : 'stock_variance_period')
      .replace('{from}', shortDay(isoFromCountedAt(pick.opening.countedAt)))
      .replace('{to}', shortDay(isoFromCountedAt(pick.closing.countedAt)))
      .replace('{n}', String(days.length))
  })

  protected readonly noSales_ = computed(() => {
    const days = this.result_()?.noSalesDays ?? []
    if (!days.length) return null
    return {
      text: this.translation_
        .translate(days.length === 1 ? 'stock_variance_no_sales_one' : 'stock_variance_no_sales_days')
        .replace('{n}', String(days.length)),
      dates: days.map(shortDay).join(', ')
    }
  })

  protected readonly skipped_ = computed(() => {
    const result = this.result_()
    if (!result) return []
    const line = (key: string, name: string): string => this.translation_.translate(key).replace('{name}', name)
    return [
      ...result.skippedDishes.map((d) => line('stock_variance_skipped_dish', d.name).replace('{sold}', String(d.sold))),
      ...result.skippedProducts.map((name) => line('stock_variance_skipped_product', name))
    ]
  })

  ngOnInit(): void {
    void this.load()
  }

  protected async load(): Promise<void> {
    this.loadState_.set('loading')
    this.months_.set(new Map())
    let counts: StockCount[]
    try {
      counts = await this.stock_.loadFinalCounts()
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      this.logging_.warn({
        event: 'stock_variance.counts_failed',
        message: 'Failed to load counts',
        context: { status }
      })
      this.loadState_.set(status === 403 ? 'denied' : 'failed')
      return
    }
    const newest = [...counts].sort((a, b) => b.countedAt - a.countedAt)
    this.counts_.set(newest)
    this.isOrderRefused_.set(false)
    if (newest.length >= 2) {
      this.closeId_.set(newest[0]._id)
      this.openId_.set(newest[1]._id)
      await Promise.all([this.loadReceived_(), this.isOwner_() ? this.menuDishes_.load() : null, this.loadMonths_()])
    }
    this.loadState_.set('ready')
  }

  protected pickOpening(id: string, select: CustomSelectComponent): void {
    this.pickPair_(id, this.closeId_(), select, this.openId_())
  }

  protected pickClosing(id: string, select: CustomSelectComponent): void {
    this.pickPair_(this.openId_(), id, select, this.closeId_())
  }

  /** The opening count must be older than the closing one; a refused pick keeps the last valid pair. */
  private pickPair_(openId: string, closeId: string, select: CustomSelectComponent, previous: string): void {
    const at = (id: string): number => this.counts_().find((c) => c._id === id)?.countedAt ?? 0
    const isRefused = at(openId) >= at(closeId)
    this.isOrderRefused_.set(isRefused)
    if (isRefused) {
      select.writeValue(previous)
      return
    }
    this.openId_.set(openId)
    this.closeId_.set(closeId)
    void this.loadMonths_()
  }

  private async loadReceived_(): Promise<void> {
    try {
      const moves = await this.storage_.query<StockMovement>('stockMovements')
      this.received_.set(
        moves.length >= MOVEMENTS_CAP
          ? null
          : moves
              .filter((m) => m.kind === 'receipt')
              .map((m) => ({ productId: m.productId, quantity: m.quantity, at: m.at }))
      )
    } catch (err) {
      this.warnUnread_('received', err)
      this.received_.set(null)
    }
  }

  private async loadMonths_(): Promise<void> {
    const missing = this.neededMonths_().filter((m) => !this.months_().has(m))
    await Promise.all(
      missing.map(async (month) => {
        const [waste, sales] = await Promise.all([this.loadWaste_(month), this.loadSales_(month)])
        this.months_.update((map) => new Map(map).set(month, { waste, sales }))
      })
    )
  }

  private async loadWaste_(month: string): Promise<StockAmount[] | null> {
    const [year, m] = month.split('-').map(Number)
    try {
      const entries = await this.waste_.load(new Date(year, m - 1, 1).getTime(), new Date(year, m, 1).getTime() - 1)
      if (entries.length >= WASTE_CAP) return null
      // Only a wasted product has an amount in a base unit; wasted preps and dishes are not turned into products.
      return entries.flatMap((e) =>
        e.kind === 'product' && e.baseQuantity !== undefined
          ? [{ productId: e.itemId, quantity: e.baseQuantity, at: e.wastedAt }]
          : []
      )
    } catch (err) {
      this.warnUnread_('waste', err)
      return null
    }
  }

  /** Daily sales are money data: only the owner reads them whole, anyone else gets quantities and dish links. */
  private async loadSales_(month: string): Promise<MonthSales | null> {
    try {
      if (!this.isOwner_()) return await this.stock_.loadSalesUsage(month)
      return { days: await this.salesDays_.loadMonth(month), dishes: [] }
    } catch (err) {
      this.warnUnread_('sales', err)
      return null
    }
  }

  private warnUnread_(what: string, err: unknown): void {
    const status = err instanceof HttpErrorResponse ? err.status : 0
    this.logging_.warn({
      event: 'stock_variance.read_failed',
      message: 'A variance read failed',
      context: { what, status }
    })
  }

  /**
   * Money for one base unit as bought, by the recipe cost rule. That rule prices an amount after trim, so the
   * yield factor is asked for to get one whole unit (a price typed on the base unit itself has no trim).
   */
  private unitPrice_(product: Product): number | null {
    const unit = product.baseUnit || 'gram'
    const hasUnitPrice = !!product.purchaseOptions?.find((o) => o.unitSymbol === unit)?.priceOverride
    const price = this.recipeCost_.getCostForIngredient({
      _id: product._id,
      type: 'product',
      referenceId: product._id,
      amount: hasUnitPrice ? 1 : product.yieldFactor || 1,
      unit
    })
    return price > 0 ? price : null
  }

  private markOf_(tone: VarianceTone): string {
    if (tone === 'loss') return this.translation_.translate('stock_variance_mark_loss')
    return tone === 'surplus' ? this.translation_.translate('stock_variance_mark_surplus') : ''
  }

  private cellOf_(row: VarianceRow, def: ColumnDef): Cell {
    const base = { id: def.id, labelKey: def.labelKey, unit: '', mark: '', tone: 'none' as VarianceTone }
    if (def.id === 'money') return { ...base, num: money(row.money), tone: row.tone }
    const value = {
      open: row.opening,
      received: row.received,
      waste: row.waste,
      used: row.used,
      expected: row.expected,
      counted: row.counted,
      diff: row.difference
    }[def.id]
    if (value === null) return { ...base, num: DASH }
    const shown = formatQty(Math.abs(value), row.unit)
    return {
      ...base,
      num: signed(value, String(shown.qty)),
      unit: this.translation_.translate(shown.unit),
      tone: def.id === 'diff' ? row.tone : 'none',
      mark: def.id === 'diff' ? this.markOf_(row.tone) : ''
    }
  }
}
