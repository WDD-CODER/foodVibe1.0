import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
  type WritableSignal
} from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import type { Product, ParLevel } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { formatQty } from 'src/app/core/engine/rounding'
import { hasOwnPar, makeAmount, missing, parFor, useBy, withPar, type ParDay } from 'src/app/core/utils/par-level.util'
import { isoFromCountedAt } from 'src/app/core/utils/stock-count.util'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { StockCountService } from '../../services/stock-count.service'

type Tab = 'products' | 'preps'
type LoadState = 'loading' | 'ready' | 'count-failed'

/** At most this many rows render; a search narrows the rest. */
const MAX_ROWS = 100
const MAX_PAR = 1000000
const SAVED_FLASH_MS = 2000
const DAY_KEYS = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']
const DAYS: (0 | 1 | 2 | 3 | 4 | 5 | 6)[] = [0, 1, 2, 3, 4, 5, 6]

interface ParRow {
  id: string
  name: string
  unit: string
  target: number
  /** The weekday has its own number (the "back to all days" button shows). */
  own: boolean
  /** The base shown as the box placeholder on a weekday. */
  base: number
  onHand: number | null
  countedAt: number | null
  missing: number
  make: { amount: number; batches: number | null } | null
  shelfLifeDays: number
  useBy: string | null
}

function isPrep(r: Recipe): boolean {
  return r.recipeType !== 'dish' && !r.prepItems?.length && !r.prepCategories?.length
}

/** Plan 858: the daily targets page — a target per weekday for products and preps, what is missing and how much to make. */
@Component({
  selector: 'app-par-levels',
  standalone: true,
  imports: [
    ScrollRailComponent,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './par-levels.component.html',
  styleUrl: './par-levels.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ParLevelsComponent implements OnInit {
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly stock_ = inject(StockCountService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)

  protected readonly days = DAYS
  protected readonly dayKeys = DAY_KEYS
  protected readonly canEdit_ = this.permission_.isOwner_
  /** Plan 908: the page opens on «every day», so a typed target counts for the whole week unless a day is picked. */
  protected readonly day_ = signal<ParDay>('all')
  protected readonly tab_ = signal<Tab>('products')
  protected readonly search_ = signal('')
  protected readonly loadState_ = signal<LoadState>('loading')
  private readonly onHand_ = signal<Map<string, OnHandRow>>(new Map())
  /** What the cook typed as on hand for a prep; kept only while the page is open. */
  protected readonly typedOnHand_ = signal<Record<string, string>>({})
  protected readonly busy_ = signal<ReadonlySet<string>>(new Set())
  protected readonly flash_ = signal<ReadonlySet<string>>(new Set())
  protected readonly errors_ = signal<ReadonlySet<string>>(new Set())

  protected readonly staffWhy_ = computed(() =>
    this.canEdit_() ? null : this.translation_.translate('par_staff_readonly')
  )

  private readonly todayIso_ = isoFromCountedAt(Date.now())

  /** The date a batch is counted from: today, or the next date that falls on the chosen weekday. */
  private readonly baseDate_ = computed(() => {
    const day = this.day_()
    if (day === 'all') return this.todayIso_
    const [y, m, d] = this.todayIso_.split('-').map(Number)
    const today = new Date(y, m - 1, d)
    const ahead = (day - today.getDay() + 7) % 7
    return isoFromCountedAt(new Date(y, m - 1, d + ahead).getTime())
  })

  private readonly needle_ = computed(() => this.search_().trim().toLowerCase())

  private build<T extends { _id: string; nameHebrew: string }>(
    items: T[],
    pick: (
      item: T
    ) => Omit<ParRow, 'id' | 'name' | 'target' | 'own' | 'base' | 'missing'> & { par: ParLevel | undefined }
  ): ParRow[] {
    const day = this.day_()
    return items.map((item) => {
      const { par, ...rest } = pick(item)
      const target = parFor(par, day)
      const onHand = rest.onHand ?? 0
      const miss = missing(target, onHand)
      return {
        ...rest,
        id: item._id,
        name: item.nameHebrew,
        target,
        own: hasOwnPar(par, day),
        base: par?.base ?? 0,
        missing: miss
      }
    })
  }

  private sorted(rows: ParRow[]): ParRow[] {
    return [...rows].sort((a, b) => {
      const ah = a.target > 0 ? 0 : 1
      const bh = b.target > 0 ? 0 : 1
      if (ah !== bh) return ah - bh
      if (ah === 0 && a.missing !== b.missing) return b.missing - a.missing
      return a.name.localeCompare(b.name, 'he')
    })
  }

  protected readonly productRows_ = computed<ParRow[]>(() => {
    const onHand = this.onHand_()
    const failed = this.loadState_() === 'count-failed'
    const rows = this.build(this.kitchen_.products_(), (p: Product) => {
      const line = onHand.get(p._id)
      return {
        par: p.par,
        unit: p.baseUnit,
        onHand: failed ? null : (line?.baseQuantity ?? 0),
        countedAt: line?.countedAt ?? null,
        make: null,
        shelfLifeDays: 0,
        useBy: null
      }
    })
    return this.sorted(rows)
  })

  protected readonly prepRows_ = computed<ParRow[]>(() => {
    const typed = this.typedOnHand_()
    const base = this.baseDate_()
    const preps = this.kitchen_.recipes_().filter(isPrep)
    const rows = this.build(preps, (r: Recipe) => {
      const n = Number(typed[r._id])
      return {
        par: r.par,
        unit: r.yieldUnit,
        onHand: Number.isFinite(n) && n > 0 ? n : 0,
        countedAt: null,
        make: null,
        shelfLifeDays: r.shelfLifeDays ?? 0,
        useBy: useBy(base, r.shelfLifeDays)
      }
    })
    const yields = new Map(preps.map((r) => [r._id, r.yieldAmount]))
    // Plan 908: the order does not follow the typed on hand, so a row stays in its place while the cook types.
    const order = new Map(
      this.sorted(rows.map((row) => ({ ...row, missing: row.target }))).map((row, i) => [row.id, i] as const)
    )
    return [...rows]
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      .map((row) => ({ ...row, make: makeAmount(row.missing, yields.get(row.id)) }))
  })

  private readonly filteredRows_ = computed(() => {
    const rows = this.tab_() === 'products' ? this.productRows_() : this.prepRows_()
    const needle = this.needle_()
    return needle ? rows.filter((r) => r.name.toLowerCase().includes(needle)) : rows
  })

  protected readonly shownRows_ = computed(() => this.filteredRows_().slice(0, MAX_ROWS))
  protected readonly totalRows_ = computed(() => this.filteredRows_().length)
  protected readonly moreText_ = computed(() =>
    this.translation_
      .translate('par_more_rows')
      .replace('{shown}', String(this.shownRows_().length))
      .replace('{total}', String(this.totalRows_()))
  )
  /** Plan 941: while a weekday chip is picked, says the typed target counts for that weekday only. */
  protected readonly oneDayNote_ = computed(() => {
    const day = this.day_()
    if (day === 'all') return null
    return this.translation_.translate('par_one_day_note').replace('{day}', this.translation_.translate(DAY_KEYS[day]))
  })
  protected readonly productsLabel_ = computed(() => this.tabLabel('par_tab_products', this.productRows_()))
  protected readonly prepsLabel_ = computed(() => this.tabLabel('par_tab_preps', this.prepRows_()))

  ngOnInit(): void {
    const q = this.route_.snapshot?.queryParamMap
    const day = q?.get('day')
    if (day === 'all') this.day_.set('all')
    else if (day !== null && day !== undefined && /^[0-6]$/.test(day)) this.day_.set(Number(day) as ParDay)
    if (q?.get('tab') === 'preps') this.tab_.set('preps')
    void this.loadCount()
  }

  protected async loadCount(): Promise<void> {
    this.loadState_.set('loading')
    try {
      const rows = await this.stock_.loadOnHand()
      this.onHand_.set(new Map(rows.map((r) => [r.productId, r])))
      this.loadState_.set('ready')
    } catch {
      this.onHand_.set(new Map())
      this.loadState_.set('count-failed')
    }
  }

  private tabLabel(key: string, rows: ParRow[]): string {
    const label = this.translation_.translate(key)
    const short = rows.filter((r) => r.target > 0 && r.missing > 0).length
    return short > 0
      ? `${label} · ${this.translation_.translate('par_short_count').replace('{n}', String(short))}`
      : label
  }

  protected pickDay(day: ParDay): void {
    this.day_.set(day)
    this.syncUrl()
  }

  protected pickTab(tab: Tab): void {
    this.tab_.set(tab)
    this.syncUrl()
  }

  private syncUrl(): void {
    void this.router_.navigate([], {
      relativeTo: this.route_,
      queryParams: { day: this.day_(), tab: this.tab_() },
      replaceUrl: true
    })
  }

  protected dayLabelKey(day: ParDay): string {
    return day === 'all' ? 'par_day_all' : DAY_KEYS[day]
  }

  protected typeOnHand(id: string, value: string): void {
    this.typedOnHand_.update((m) => ({ ...m, [id]: value }))
  }

  protected qty(value: number, unit: string): string {
    const f = formatQty(value, unit)
    return `${f.qty} ${this.translation_.translate(f.unit)}`
  }

  protected unitLabel(unit: string): string {
    return this.translation_.translate(unit)
  }

  protected countedText(row: ParRow): string {
    if (row.countedAt === null) return this.translation_.translate('par_not_counted')
    const d = new Date(row.countedAt)
    const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
    return this.translation_.translate('par_counted_on').replace('{date}', date)
  }

  protected useByText(iso: string): string {
    const [y, m, d] = iso.split('-')
    return this.translation_.translate('par_use_by').replace('{date}', `${d}/${m}/${y}`)
  }

  protected batchesText(n: number): string {
    return this.translation_.translate('par_batches').replace('{n}', String(n))
  }

  protected isBusy(id: string, field: string): boolean {
    return this.busy_().has(`${id}:${field}`)
  }

  protected isFlashing(id: string, field: string): boolean {
    return this.flash_().has(`${id}:${field}`)
  }

  protected hasError(id: string, field: string): boolean {
    return this.errors_().has(`${id}:${field}`)
  }

  private mark(set: WritableSignal<ReadonlySet<string>>, key: string, on: boolean): void {
    set.update((s) => {
      const next = new Set(s)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })
  }

  /** Saves one target (field "par") or one shelf life (field "shelf") typed in a box: one write of one document. */
  protected async commit(row: ParRow, field: 'par' | 'shelf', input: HTMLInputElement): Promise<void> {
    if (!this.canEdit_()) return
    const key = `${row.id}:${field}`
    if (this.busy_().has(key)) return
    const current = field === 'par' ? row.target : row.shelfLifeDays
    const raw = input.value.trim()
    // Plan 908: an empty box with no target is no change (the box shows empty, not "0").
    if (raw === '' && current === 0) {
      this.mark(this.errors_, key, false)
      return
    }
    const n = Number(raw)
    const valid =
      raw !== '' && Number.isFinite(n) && n >= 0 && (field === 'par' ? n <= MAX_PAR : Number.isInteger(n) && n <= 365)
    if (!valid) {
      input.value = this.boxValue(current)
      this.mark(this.errors_, key, true)
      return
    }
    this.mark(this.errors_, key, false)
    if (n === current) return
    this.mark(this.busy_, key, true)
    try {
      await this.save(row.id, field, n)
      this.mark(this.flash_, key, true)
      setTimeout(() => this.mark(this.flash_, key, false), SAVED_FLASH_MS)
    } catch {
      input.value = this.boxValue(current)
    } finally {
      this.mark(this.busy_, key, false)
    }
  }

  /** Plan 908: what a number box shows — empty for no target, so typing 60 gives 60 and not "060". */
  protected boxValue(n: number): string {
    return n > 0 ? String(n) : ''
  }

  /** Sets a weekday's own number back to "same as all days" (null). */
  protected async clearDay(row: ParRow): Promise<void> {
    if (!this.canEdit_()) return
    const day = this.day_()
    if (day === 'all') return
    const key = `${row.id}:par`
    if (this.busy_().has(key)) return
    this.mark(this.busy_, key, true)
    try {
      await this.save(row.id, 'par', null)
    } catch {
      // the save error is already shown by the state service; the row keeps its value
    } finally {
      this.mark(this.busy_, key, false)
    }
  }

  private async save(id: string, field: 'par' | 'shelf', value: number | null): Promise<void> {
    const day = this.day_()
    if (this.tab_() === 'products') {
      const product = this.kitchen_.products_().find((p) => p._id === id)
      if (!product) return
      await this.kitchen_.saveProduct({ ...product, par: withPar(product.par, day, value) })
      return
    }
    const recipe = this.kitchen_.recipes_().find((r) => r._id === id)
    if (!recipe) return
    await this.kitchen_.saveRecipe(
      field === 'shelf' ? { ...recipe, shelfLifeDays: value ?? 0 } : { ...recipe, par: withPar(recipe.par, day, value) }
    )
  }
}
