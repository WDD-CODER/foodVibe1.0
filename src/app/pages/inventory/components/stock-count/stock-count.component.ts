import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  OnInit,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { DatePipe, NgTemplateOutlet } from '@angular/common'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { LucideAngularModule } from 'lucide-angular'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { Product } from '@models/product.model'
import type { StockCountInput, OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { StockCount } from '@schemas/entities/stock-count.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { ListRowCheckboxComponent } from 'src/app/shared/list-selection/list-row-checkbox.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'
import { formatMoney, formatQty } from 'src/app/core/engine/rounding'
import { unitLabel } from 'src/app/core/utils/supplier-orders.util'
import { PermissionService } from '@services/permission.service'
import { StockAreaService } from './stock-area.service'
import { canSwitchArea, dueAreas, shelfOrder, type CoveringCount, type DueArea } from './stock-area.util'
import { StockAreasDialogComponent } from './stock-areas-dialog/stock-areas-dialog.component'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { StockAreaEditorComponent } from './stock-area-editor/stock-area-editor.component'
import { toBase, unitNeedsSupplier } from '@schemas/units/to-base'
import { normalizeHebrew } from 'src/app/core/utils/recipe-match.util'
import { warnBeforeUnload } from 'src/app/core/utils/leave-warning.util'
import {
  belowMinimum,
  countedAtFromIso,
  isoFromCountedAt,
  unitOptionsFor,
  unitPickLabel,
  unitPicksFor,
  unitPickValue
} from 'src/app/core/utils/stock-count.util'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { OfflineSyncService, OFFLINE_RETRY_MS } from '@services/offline-sync.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { ReturnToService } from '@services/return-to.service'
import { PastCountsService } from './past-counts.service'
import { unitChoicesFor, unitForSpoken } from './spoken-unit'
import { StockCountService } from '../../services/stock-count.service'
import { StockBelowMinimumComponent } from './stock-below-minimum/stock-below-minimum.component'
import {
  StockAiDraftComponent,
  type StockAiPick,
  type StockAiAmount,
  type StockAiProductOption,
  type StockAiConflict,
  type StockAiExtracted,
  type StockAiUnmatched
} from './stock-ai-draft/stock-ai-draft.component'
import type { StockExtractLine } from '@schemas/ai-stock-extract.schema'
import { PHONE_QUERY, PHONE_SMALL_QUERY, TABLET_DOWN_QUERY } from '@utils/breakpoints'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

interface RowState {
  counted: boolean
  amount: number
  unit: string
  /** Whose unit it is, when suppliers use one unit name for different sizes. */
  supplierId?: string
  /** Plan 651: the unit word the person said when the product has no such unit; the row is not counted until a unit is picked. */
  fix?: string
  /** Plan 654: no unit was said or read — the row waits, uncounted, and asks which unit; never the base unit. */
  choose?: boolean
  /** With `choose`: the unit is known, only whose it is is asked. It is saved with the draft, so the line is never lost. */
  chooseOf?: string
}

/** The value of the add-unit option in the unit dropdown. */
const ADD_UNIT = '__add_unit__'
/** A change saves the draft this long after the last edit (ms). */
const AUTOSAVE_MS = 2000
/** Plan 869: the one unsent entry of the open stock count draft. */
const DRAFT_KIND = 'stock-draft'
const DRAFT_KEY = 'draft'

type SheetView = 'sheet' | 'below' | 'past'
type ShowFilter = 'all' | 'counted' | 'uncounted'
type LoadState = 'loading' | 'ready' | 'failed'
type CountSource = 'manual' | 'voice' | 'text'

/** A suggestion waiting beside a row the person already counted differently. */
interface PendingConflict extends StockAiConflict {
  line: StockExtractLine
}

/** The most drafts one count may carry (C-STOCK). */
const MAX_DRAFT_IDS = 20

const LINE_ERRORS = ['UNIT_NOT_CONVERTIBLE', 'UNKNOWN_PRODUCT', 'DUPLICATE_PRODUCT']

/** Plan 645: rows drawn at first and added per "show more" — a business has thousands of products. */
const PAGE_SIZE = 50

/** Plans 655/656: below desktop (≤ `$break-tablet-max`, 1023px) the row is compact: a small counted mark, the base amount on demand. */
const NARROW_QUERY = TABLET_DOWN_QUERY

/**
 * Plan 657: the counted mark per screen size (box and tap area), by the plan 656 breakpoint names —
 * phone ≤ `$break-phone-max`, tablet up to `$break-tablet-max`, desktop above. Desktop is the largest.
 */
type MarkSize = 'phone' | 'tablet' | 'desktop'
const MARK_SIZES: Record<MarkSize, { box: string; tap: string }> = {
  phone: { box: '0.875rem', tap: '2rem' },
  tablet: { box: '1.125rem', tap: '2.5rem' },
  desktop: { box: '1.5rem', tap: '3rem' }
}

interface UnitOption {
  value: string
  label: string
}

/** Plan 863: one area chip. */
interface AreaChip {
  area: StockArea
  /** Counted lines sit outside this area, so it cannot be chosen. */
  locked: boolean
  /** The bell's text when the area is due; null when it is not. */
  dueText: string | null
}

interface SheetRow {
  product: Product
  state: RowState
  options: UnitOption[]
  base: string
  /** Plan 654: the product's own units (and the add-unit option) offered when the row has no unit. */
  choices: UnitOption[]
}

function todayIso(): string {
  return isoFromCountedAt(Date.now())
}

/** Plan 636: the stock count sheet (walk the shelves, save a draft, close the count) and the below-minimum view. */
@Component({
  selector: 'app-stock-count',
  standalone: true,
  imports: [
    NameFitDirective,
    FormsModule,
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CounterComponent,
    CustomSelectComponent,
    ...COLUMN_CAROUSEL,
    DateFieldComponent,
    SourceFileButtonComponent,
    EmptyStateComponent,
    InputClearComponent,
    ListShellComponent,
    ListRowCheckboxComponent,
    LoaderComponent,
    TooltipDirective,
    DisabledWhyDirective,
    StockBelowMinimumComponent,
    StockAiDraftComponent,
    ScrollRailComponent,
    StockAreasDialogComponent,
    StockAreaEditorComponent
  ],
  templateUrl: './stock-count.component.html',
  styleUrl: './stock-count.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockCountComponent implements OnInit {
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly service_ = inject(StockCountService)
  private readonly units_ = inject(UnitRegistryService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly logging_ = inject(LoggingService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly returnTo_ = inject(ReturnToService)
  private readonly past_ = inject(PastCountsService)
  private readonly destroyRef_ = inject(DestroyRef)
  private readonly offline_ = inject(OfflineSyncService)
  private readonly areaData_ = inject(StockAreaService)
  private readonly permission_ = inject(PermissionService)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)
  private autosaveTimer_: ReturnType<typeof setTimeout> | null = null
  /** Plan 869: tries the unsent draft again every 30 s while it waits. */
  private retryTimer_: ReturnType<typeof setInterval> | null = null
  /** Plan 869: the count (or part of it) is only on the phone: the last save found no signal. */
  protected readonly unsent_ = computed(() => this.offline_.has(DRAFT_KIND, DRAFT_KEY))

  /** Plan 651: products moved to the top of the list (AI-filled rows, or the counted rows by the button). */
  protected readonly topIds_ = signal<string[]>([])
  protected readonly pastCounts_ = signal<StockCount[]>([])
  protected readonly pastState_ = signal<LoadState>('loading')
  /** The finished count whose lines are open in the past list. */
  protected readonly openFinalId_ = signal<string | null>(null)
  protected readonly rows_ = signal<Record<string, RowState>>({})
  protected readonly draftId_ = signal<string | null>(null)
  protected readonly draftSavedAt_ = signal<number | null>(null)
  protected readonly countedDate_ = signal<string>(todayIso())
  protected readonly view_ = signal<SheetView>('sheet')
  protected readonly show_ = signal<ShowFilter>('all')
  protected readonly search_ = signal('')
  protected readonly isPanelOpen_ = signal(false)
  protected readonly saving_ = signal(false)
  protected readonly errorProductId_ = signal<string | null>(null)
  protected readonly loadState_ = signal<LoadState>('loading')
  protected readonly onHand_ = signal<OnHandRow[]>([])
  private readonly savedSnapshot_ = signal('')
  /** Plan 637: rows that carry the "AI suggestion" mark until the person changes them. */
  protected readonly aiRows_ = signal<ReadonlySet<string>>(new Set())
  protected readonly conflicts_ = signal<PendingConflict[]>([])
  protected readonly unmatched_ = signal<StockAiUnmatched[]>([])
  protected readonly aiBusy_ = signal(false)
  private readonly source_ = signal<CountSource>('manual')
  private readonly draftIds_ = signal<string[]>([])
  private unmatchedSeq_ = 0
  private readonly router_ = inject(Router)
  /** The amount each spoken line carried, kept for when the person picks its product. */
  private readonly amounts_ = new Map<
    number,
    { quantity?: number; unit?: string; spokenUnit?: string; spoken: string; productId?: string }
  >()
  protected readonly productOptions_ = computed<StockAiProductOption[]>(() =>
    this.products_().map((p) => ({ productId: p._id, name: p.nameHebrew }))
  )

  protected readonly products_ = computed(() =>
    [...this.kitchen_.products_()].sort((a, b) => a.nameHebrew.localeCompare(b.nameHebrew, 'he'))
  )
  private readonly productNames_ = computed(() => new Map(this.products_().map((p) => [p._id, p.nameHebrew])))
  protected readonly countedCount_ = computed(() => Object.values(this.rows_()).filter((r) => r.counted).length)
  protected readonly below_ = computed(() => belowMinimum(this.kitchen_.products_(), this.onHand_()))
  protected readonly dateOk_ = computed(
    () => /^\d{4}-\d{2}-\d{2}$/.test(this.countedDate_()) && this.countedDate_() <= todayIso()
  )
  /** Plan 747: why the count cannot be closed (a dictionary key); null when it can or while it only saves. */
  protected readonly finalizeWhy_ = computed<string | null>(() => {
    if (!this.dateOk_()) return 'why_count_date_invalid'
    if (this.unsent_()) return 'offline_finalize_blocked'
    if (this.waitingIds_().length > 0) return 'why_count_rows_waiting'
    return this.countedCount_() === 0 ? 'why_nothing_counted' : null
  })
  /** The rows that wait for a unit: they are not counted, so closing the count now would lose them. */
  private readonly waitingIds_ = computed(() =>
    this.products_()
      .map((p) => p._id)
      .filter((id) => this.needsAction_(this.rows_()[id]))
  )
  /** Plan 655: true below the desktop breakpoint; set from the media query and kept in step with it. */
  protected readonly narrow_ = signal(typeof window !== 'undefined' && window.matchMedia(NARROW_QUERY).matches)
  /** Plan 657: true on a phone (≤ `$break-phone-max`); sizes the counted mark. */
  protected readonly phone_ = signal(typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches)
  /** Plan 763: true on a small phone (≤ `$break-phone-small-max`), where a row is two lines. */
  protected readonly narrowPhone_ = signal(
    typeof window !== 'undefined' && window.matchMedia(PHONE_SMALL_QUERY).matches
  )
  /** Plan 657: the counted mark's size tokens for the current width. */
  protected readonly mark_ = computed(() => {
    const size: MarkSize = this.phone_() ? 'phone' : this.narrow_() ? 'tablet' : 'desktop'
    return MARK_SIZES[size]
  })
  /** Plan 654: the base-amount column is drawn only when one of the drawn rows has something in it. */
  protected readonly showBase_ = computed(() => this.shownRows_().some((r) => r.base !== ''))
  /** Plan 655: below desktop the base amount is no column — a small control opens it instead. */
  protected readonly baseColumn_ = computed(() => this.showBase_() && !this.narrow_())
  protected readonly addUnitValue = ADD_UNIT
  protected readonly gridTemplate_ = computed(() => {
    if (this.view_() !== 'sheet') return '1fr'
    return this.baseColumn_() ? '2fr 1.2fr 1.2fr 0.9fr 1fr' : '2fr 1.2fr 1.2fr 0.9fr'
  })
  /**
   * The phone's columns — the base column does not exist below desktop. One line: name, amount, unit, counted. On a
   * small phone (plans 762/763) the controls only: the name has a line of its own above them. The unit
   * column keeps room for the unit and the fixed slot beside it (plan 747): never under 6rem.
   */
  protected readonly mobileGridTemplate_ = computed(() => {
    if (this.view_() !== 'sheet') return '1fr'
    const controls = 'auto minmax(6rem, 1fr) auto'
    return this.narrowPhone_() ? controls : `minmax(0, 1.5fr) ${controls}`
  })

  /** Plan 863: the chosen storage area's id; null = «הכל», the whole kitchen. */
  protected readonly areaId_ = signal<string | null>(null)
  protected readonly isAreasOpen_ = signal(false)
  /** Plan 892: the area whose products are being edited under the chips; null = the editor is closed. */
  private readonly editingId_ = signal<string | null>(null)
  private readonly editor_ = viewChild(StockAreaEditorComponent)
  /** The closed counts the due state reads; null until loaded (or when loading failed: no reminder). */
  private readonly finalCounts_ = signal<CoveringCount[] | null>(null)
  protected readonly areas_ = computed(() => this.areaData_.areasSorted_())
  protected readonly areasFailed_ = computed(() => this.areaData_.loadFailed_())
  /** Owner and consultant: they define areas and see money. */
  protected readonly isOwner_ = computed(() => this.permission_.isOwner_())
  private readonly area_ = computed(() => this.areas_().find((a) => a._id === this.areaId_()) ?? null)
  /** The sheet's products: the chosen area's in shelf order, else all of them by name. */
  protected readonly sheetProducts_ = computed(() => {
    const area = this.area_()
    return area ? shelfOrder(area, this.products_()) : this.products_()
  })
  protected readonly editingArea_ = computed(() => this.areas_().find((a) => a._id === this.editingId_()) ?? null)
  /** The edit button: the owner's, and only while one area is chosen. */
  protected readonly canEditArea_ = computed(() => this.isOwner_() && !this.areasFailed_() && this.area_() !== null)
  protected readonly areaEmpty_ = computed(() => this.area_() !== null && this.sheetProducts_().length === 0)
  protected readonly countedIds_ = computed(() => this.sheetLines_().map((l) => l.productId))
  private readonly due_ = computed<DueArea[]>(() => {
    const counts = this.finalCounts_()
    return counts ? dueAreas(this.areas_(), counts, Date.now()) : []
  })
  protected readonly areaChips_ = computed<AreaChip[]>(() => {
    const due = new Map(this.due_().map((d) => [d.area._id, d]))
    const counted = this.countedIds_()
    const areas = this.areas_()
    return areas.map((area) => {
      const entry = due.get(area._id)
      return {
        area,
        locked: area._id !== this.areaId_() && !canSwitchArea(area._id, counted, areas),
        dueText: entry ? this.dueText_(entry) : null
      }
    })
  })
  protected readonly dueChips_ = computed(() => this.areaChips_().filter((c) => c.dueText !== null))
  /** The reminder line's words before and after the area names. */
  protected bannerParts_(): [string, string] {
    const [before, after] = this.translation_.translate('stk_area_banner').split('{names}')
    return [before, after ?? '']
  }

  private dueText_(due: DueArea): string {
    return due.days === null
      ? this.translation_.translate('stk_area_never')
      : this.translation_.translate('stk_area_last').replace('{days}', String(due.days))
  }

  protected chooseArea(id: string | null): void {
    if (!canSwitchArea(id, this.countedIds_(), this.areas_())) return
    if (this.editingId_() === null || id === this.editingId_()) {
      this.areaId_.set(id)
      return
    }
    void this.leaveEditor_().then((left) => left && this.areaId_.set(id))
  }

  /** Plan 892: a view tab; leaving the sheet takes the editor with it, so unsaved changes ask first. */
  protected async showView(view: SheetView): Promise<void> {
    if (view !== 'sheet' && !(await this.leaveEditor_())) return
    if (view === 'past') await this.openPast()
    else this.view_.set(view)
  }

  protected async toggleEditor(): Promise<void> {
    const area = this.area_()
    if (!area) return
    if (this.editingId_() === area._id) await this.editor_()?.requestClose()
    else this.editingId_.set(area._id)
  }

  /** The editor saved or was cancelled; the focus goes back to the button that opened it. */
  protected closeEditor(): void {
    this.editingId_.set(null)
    // A saved area may no longer hold a counted product: back to «הכל», where its row shows.
    const id = this.areaId_()
    if (id && !canSwitchArea(id, this.countedIds_(), this.areas_())) this.areaId_.set(null)
    afterNextRender(() => this.focusEditButton_(), { injector: this.injector_ })
  }

  private focusEditButton_(): void {
    this.host_.nativeElement.querySelector<HTMLElement>('[data-testid="stk-area-edit"]')?.focus()
  }

  /** Closes the editor, asking first when it holds unsaved changes. False = the person stays. */
  private async leaveEditor_(): Promise<boolean> {
    const editor = this.editor_()
    if (editor && !(await editor.confirmDiscard())) return false
    this.editingId_.set(null)
    return true
  }

  protected async openAreas(): Promise<void> {
    if (!(await this.leaveEditor_())) return
    this.isAreasOpen_.set(true)
  }

  /** The dialog may have deleted the chosen area or taken a counted product out of it: back to «הכל». */
  protected closeAreas(): void {
    this.isAreasOpen_.set(false)
    const id = this.areaId_()
    const areas = this.areas_()
    if (id && (!areas.some((a) => a._id === id) || !canSwitchArea(id, this.countedIds_(), areas))) {
      this.areaId_.set(null)
    }
  }

  protected retryAreas(): Promise<void> {
    return this.areaData_.retryLoad()
  }

  /** A row filled from outside the sheet (voice, text, a new product) that the area does not hold: back to «הכל». */
  private leaveAreaFor_(productId: string): void {
    const area = this.area_()
    if (area && !area.productIds.includes(productId)) this.areaId_.set(null)
  }

  /** A stored area id: kept while the areas are unknown, dropped when the area was deleted. */
  private knownArea_(id: string | undefined): string | null {
    if (!id) return null
    if (this.areaData_.loadState_() !== 'ready') return id
    return this.areas_().some((a) => a._id === id) ? id : null
  }

  private async loadFinalCounts_(): Promise<void> {
    try {
      const counts = await this.past_.list()
      this.finalCounts_.set(counts.filter((c) => c.status === 'final'))
    } catch (err) {
      this.logging_.error({
        event: 'stock.count.history_failed',
        message: 'Stock count history load failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
    }
  }

  protected money_(amount: number): string {
    return formatMoney(amount)
  }

  protected valueHint_(c: StockCount): string {
    const hint = this.translation_.translate('stk_value_hint')
    if (!c.unpricedLines) return hint
    return `${hint} · ${this.translation_.translate('stk_value_unpriced').replace('{n}', String(c.unpricedLines))}`
  }

  protected hasValue_(c: StockCount): boolean {
    return this.isOwner_() && c.totalValue !== undefined
  }

  /** Plan 645: built once per product list, not per row per check. */
  private readonly searchNames_ = computed(
    () => new Map(this.products_().map((p) => [p._id, normalizeHebrew(p.nameHebrew)]))
  )
  protected readonly unitOptionsById_ = computed<Record<string, UnitOption[]>>(() =>
    Object.fromEntries(
      this.products_().map((p) => [
        p._id,
        // Plan 651 (unit-dropdown-add): every dropdown ends with the add-unit option.
        [...this.unitPicks_(p, unitOptionsFor(p)), { value: ADD_UNIT, label: 'add_new_unit' }]
      ])
    )
  )
  /** The unit choices of a list; a unit whose size depends on the supplier names the supplier. */
  private unitPicks_(product: Product, symbols: string[]): UnitOption[] {
    return unitPicksFor(product, symbols, this.units_).map((pick) => ({
      value: pick.value,
      label: pick.supplierId ? this.pickLabel_(product, pick) : pick.unit
    }))
  }

  private pickLabel_(product: Product, pick: { unit: string; supplierId?: string }): string {
    return unitPickLabel(product, pick, this.units_, this.kitchen_.suppliersById_(), (key) => this.unitName_(key))
  }

  /** The amount in the base unit, only for rows typed in another unit (every other row shows nothing). */
  protected readonly baseTextById_ = computed<Record<string, string>>(() => {
    const byId = new Map(this.products_().map((p) => [p._id, p]))
    const out: Record<string, string> = {}
    for (const [id, state] of Object.entries(this.rows_())) {
      const product = byId.get(id)
      if (!product) continue
      const text = this.baseText_(product, state)
      if (text !== null) out[id] = text
    }
    return out
  })

  /** Every product that matches the search and the filter; counted values live in `rows_`, not in the DOM. */
  private readonly choicesById_ = computed<Record<string, UnitOption[]>>(() =>
    Object.fromEntries(
      this.products_().map((p) => [
        p._id,
        [...this.unitPicks_(p, unitChoicesFor(p)), { value: ADD_UNIT, label: 'add_new_unit' }]
      ])
    )
  )

  protected readonly visibleRows_ = computed<SheetRow[]>(() => {
    const query = normalizeHebrew(this.search_().trim())
    const show = this.show_()
    const rows = this.rows_()
    const names = this.searchNames_()
    const options = this.unitOptionsById_()
    const choices = this.choicesById_()
    const base = this.baseTextById_()
    const top = new Map(this.topIds_().map((id, n) => [id, n]))
    const list = this.sheetProducts_()
      .filter((p) => !query || (names.get(p._id) ?? '').includes(query))
      .map((product) => ({
        product,
        state: rows[product._id] ?? this.blank_(product),
        options: options[product._id] ?? [],
        choices: choices[product._id] ?? [],
        base: base[product._id] ?? ''
      }))
      .filter(({ state }) => show === 'all' || (show === 'counted' ? state.counted : !state.counted))
    if (top.size === 0) return list
    // Plan 651: the moved rows first, in the order they were moved; the rest keep the sheet's order.
    const pinned = list
      .filter((r) => top.has(r.product._id))
      .sort((a, b) => top.get(a.product._id)! - top.get(b.product._id)!)
    return [...pinned, ...list.filter((r) => !top.has(r.product._id))]
  })

  /** Plan 645: how many matching rows are drawn; a new search or filter starts again at one page. */
  protected readonly limit_ = linkedSignal({
    source: () => `${this.search_()}\u0000${this.show_()}\u0000${this.areaId_()}`,
    computation: () => PAGE_SIZE
  })
  protected readonly shownRows_ = computed(() => this.visibleRows_().slice(0, this.limit_()))
  protected readonly hiddenCount_ = computed(() => Math.max(0, this.visibleRows_().length - this.limit_()))

  protected showMore(): void {
    this.limit_.update((n) => n + PAGE_SIZE)
  }

  /** What would be saved right now; a change to it starts the autosave clock. */
  private readonly snapshotSig_ = computed(() => {
    const lines = this.sheetLines_()
    // With nothing counted, looking into another area is not a change.
    return JSON.stringify([this.countedDate_(), lines, lines.length > 0 ? this.areaId_() : null])
  })

  constructor() {
    warnBeforeUnload(() => this.countChanged_())
    effect(() => {
      const snap = this.snapshotSig_()
      untracked(() => this.scheduleAutosave_(snap))
    })
    // Plan 869: when the signal returns, the unsent draft is saved again.
    effect(() => {
      if (this.offline_.online_()) untracked(() => this.retryUnsent_())
    })
    this.destroyRef_.onDestroy(() => {
      this.clearAutosave_()
      this.stopRetry_()
    })
  }

  private retryUnsent_(): void {
    if (this.unsent_() && this.loadState_() === 'ready') void this.autosave_()
  }

  private startRetry_(): void {
    if (this.retryTimer_ !== null) return
    this.retryTimer_ = setInterval(() => {
      if (!this.unsent_()) return this.stopRetry_()
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') this.retryUnsent_()
    }, OFFLINE_RETRY_MS)
  }

  private stopRetry_(): void {
    if (this.retryTimer_ !== null) clearInterval(this.retryTimer_)
    this.retryTimer_ = null
  }

  private readonly narrowWatch_ = afterNextRender(() => {
    if (typeof window === 'undefined') return
    const query = window.matchMedia(NARROW_QUERY)
    const onChange = (e: MediaQueryListEvent): void => {
      this.narrow_.set(e.matches)
    }
    query.addEventListener('change', onChange)
    const phoneQuery = window.matchMedia(PHONE_QUERY)
    const onPhoneChange = (e: MediaQueryListEvent): void => this.phone_.set(e.matches)
    phoneQuery.addEventListener('change', onPhoneChange)
    const narrowPhoneQuery = window.matchMedia(PHONE_SMALL_QUERY)
    const onNarrowPhoneChange = (e: MediaQueryListEvent): void => this.narrowPhone_.set(e.matches)
    narrowPhoneQuery.addEventListener('change', onNarrowPhoneChange)
    this.destroyRef_.onDestroy(() => {
      query.removeEventListener('change', onChange)
      phoneQuery.removeEventListener('change', onPhoneChange)
      narrowPhoneQuery.removeEventListener('change', onNarrowPhoneChange)
    })
  })

  /** Plan 655: the base amount of a row, as the hover text and the tooltip show it. */
  protected baseLabel_(base: string): string {
    return `${this.translation_.translate('stk_base_amount')}: ${base}`
  }

  async ngOnInit(): Promise<void> {
    void this.loadFinalCounts_()
    await this.load()
    // Plan 863: `?area=<id>` opens the page on that area.
    const area = this.route_.snapshot?.queryParamMap?.get('area')
    if (area && this.areas_().some((a) => a._id === area)) this.chooseArea(area)
    // Plan 1038: `?view=below` opens the page on the products under their minimum.
    if (this.route_.snapshot?.queryParamMap?.get('view') === 'below') this.view_.set('below')
    this.finishAddedProduct_()
  }

  /** Plan 651: back from «הוספת מוצר חדש» — the new product fills the line the person came from. */
  private finishAddedProduct_(): void {
    const id = this.route_.snapshot?.queryParamMap?.get('addedProduct')
    const pending = this.returnTo_.takePending()
    if (!id) return
    const product = this.kitchen_.products_().find((p) => p._id === id)
    if (!product || !pending || pending.quantity === undefined) return
    const line = this.lineFor_(product, pending.quantity, pending.unit)
    if (this.place_(product, line)) this.moveToTop_([product._id])
  }

  private clearAutosave_(): void {
    if (this.autosaveTimer_ !== null) clearTimeout(this.autosaveTimer_)
    this.autosaveTimer_ = null
  }

  /** Plan 651: the draft saves itself 2 s after the last change (no button). */
  private scheduleAutosave_(snap: string): void {
    this.clearAutosave_()
    if (this.loadState_() !== 'ready' || snap === this.savedSnapshot_()) return
    this.autosaveTimer_ = setTimeout(() => {
      this.autosaveTimer_ = null
      void this.autosave_()
    }, AUTOSAVE_MS)
  }

  private async autosave_(): Promise<void> {
    if (this.saving_() || this.aiBusy_()) return
    if (!this.dateOk_()) return
    if (this.sheetLines_().length === 0 && !this.draftId_()) {
      // Nothing left to send: an unsent copy of lines the person has since removed is dropped.
      this.offline_.remove(DRAFT_KIND, DRAFT_KEY)
      return
    }
    await this.run(false, true)
  }

  /** Unsaved typed rows since the last save. */
  private countChanged_(): boolean {
    return this.snapshot_() !== this.savedSnapshot_()
  }

  /** `pendingChangesGuard`: unsaved typed rows, or an area editor with unsaved changes. */
  hasRealChanges(): boolean {
    return this.countChanged_() || (this.editor_()?.hasRealChanges() ?? false)
  }

  /** `pendingChangesGuard`: "save and leave". */
  async saveAndWait(): Promise<boolean> {
    const editor = this.editor_()
    if (editor?.hasRealChanges()) {
      if (!(await editor.save())) return false
      // Only the editor had changes: no count draft is made for them.
      if (!this.countChanged_()) return true
    }
    if (this.sheetLines_().length === 0 && !this.draftId_()) return Promise.resolve(true)
    return this.run(false)
  }

  protected async load(): Promise<void> {
    this.loadState_.set('loading')
    try {
      // The areas never fail the load: without them the page is the whole-kitchen sheet and a retry line.
      const areas = this.areaData_.loadFailed_() ? this.areaData_.retryLoad() : this.areaData_.ensureLoaded()
      const [onHand, draft] = await Promise.all([this.service_.loadOnHand(), this.service_.loadOpenDraft(), areas])
      this.onHand_.set(onHand)
      this.applyDraft_(draft)
      const restored = this.restoreUnsent_(draft)
      this.offline_.reportReachable()
      this.loadState_.set('ready')
      if (restored) this.scheduleAutosave_(this.snapshot_())
    } catch (err) {
      this.logging_.error({
        event: 'stock.count.load_failed',
        message: 'Stock count load failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
      this.loadState_.set('failed')
    }
  }

  protected blank_(product: Product): RowState {
    return { counted: false, amount: 0, unit: product.baseUnit }
  }

  /** The amount in the base unit, for display only; the server stores the real value. */
  private baseText_(product: Product, state: RowState): string | null {
    if (state.unit === product.baseUnit) return null
    const base = toBase(state.amount, state.unit, product, this.units_, state.supplierId)
    if (base === null) return null
    const f = formatQty(base, product.baseUnit)
    return `${f.qty} ${this.unitName_(f.unit)}`
  }

  /** Plan 658: a unit key as the cook named it (the saved Hebrew name), the key itself when it has none. */
  protected unitName_(key: string | undefined): string {
    return key ? this.translation_.translate(key) : ''
  }

  protected setAmount(product: Product, amount: number): void {
    const row = this.rows_()[product._id]
    this.patch_(product, { amount, counted: !row?.fix && !row?.choose })
  }

  protected readonly unitValue_ = unitPickValue

  /** `value` is a choice of the row's unit list. */
  protected setUnit(product: Product, value: string): void {
    if (value === ADD_UNIT) {
      void this.addUnitFor_(product)
      return
    }
    const pick = unitPicksFor(product, unitOptionsFor(product), this.units_).find((p) => p.value === value)
    this.patch_(product, {
      unit: pick?.unit ?? value,
      supplierId: pick?.supplierId,
      counted: true,
      fix: undefined,
      choose: undefined,
      chooseOf: undefined
    })
  }

  /** Plan 651 (unit-dropdown-add): the add-unit window, as the product form opens it; the new unit is selected. */
  private async addUnitFor_(product: Product): Promise<void> {
    const forProduct = { name: product.nameHebrew, baseUnit: product.baseUnit }
    const existingUnitSymbols = (product.purchaseOptions ?? []).map((o) => o.unitSymbol)
    setTimeout(() => this.units_.openUnitCreator({ existingUnitSymbols, forProduct }), 0)
    const added = await this.units_.awaitProductUnitAdded()
    if (!added) return
    const { key, amount, basis } = added
    if (!product.purchaseOptions?.some((o) => o.unitSymbol === key)) {
      const updated: Product = {
        ...product,
        purchaseOptions: [
          ...(product.purchaseOptions ?? []),
          { unitSymbol: key, conversionRate: amount, uom: basis, priceOverride: 0 }
        ]
      }
      await this.kitchen_.saveProduct(updated).catch(() => undefined)
    }
    this.setUnit(product, key)
  }

  /** Plan 962: a row still waiting for the person (from the AI or an old draft): no unit was picked yet, so it is not counted. */
  protected needsAction_(state: RowState | undefined): boolean {
    return !!state && !state.counted && (state.fix !== undefined || !!state.choose)
  }

  /**
   * Plan 651: the counted rows go to the top of the list. Plan 962: the AI's rows stay there with them — the waiting
   * ones first, then the other AI rows, then the counted ones, each group in sheet order.
   */
  protected moveCountedToTop(): void {
    const rows = this.rows_()
    const ai = this.aiRows_()
    const rank = (id: string): number => {
      if (this.needsAction_(rows[id])) return 0
      if (ai.has(id)) return 1
      return rows[id]?.counted ? 2 : 3
    }
    // The sheet's order first; a chosen area does not hold every product.
    const ids = new Set([...this.sheetProducts_(), ...this.products_()].map((p) => p._id))
    this.topIds_.set([...ids].filter((id) => rank(id) < 3).sort((a, b) => rank(a) - rank(b)))
  }

  /** Moves `ids` up; a row that waits for the person stays above the rest (plan 962). */
  private moveToTop_(ids: string[]): void {
    const rows = this.rows_()
    const waits = (id: string): number => Number(this.needsAction_(rows[id]))
    this.topIds_.update((old) => [...ids, ...old.filter((id) => !ids.includes(id))].sort((a, b) => waits(b) - waits(a)))
  }

  /** Plan 651: the autosave line — «נשמר אוטומטית · HH:mm». */
  protected autosavedText_(): string {
    const at = this.draftSavedAt_()
    if (at === null) return ''
    const d = new Date(at)
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    return this.translation_.translate('stk_autosaved').replace('{time}', time)
  }

  protected unitNoteText_(fix: string): string {
    return this.translation_.translate('stk_unit_needs_fix').replace('{unit}', fix)
  }

  protected countStatusKey_(c: StockCount): string {
    return c.status === 'final' ? 'stk_count_status_final' : 'stk_count_status_draft'
  }

  protected async openPast(): Promise<void> {
    this.view_.set('past')
    this.pastState_.set('loading')
    try {
      this.pastCounts_.set(await this.past_.list())
      this.pastState_.set('ready')
    } catch {
      this.pastState_.set('failed')
    }
  }

  /** Plan 935 (F-039): a draft opens on the sheet, a finished count opens or closes its read-only list of lines. */
  protected onPastRow(count: StockCount): void {
    if (count.status === 'draft') {
      void this.openPastDraft(count)
      return
    }
    this.openFinalId_.update((id) => (id === count._id ? null : count._id))
  }

  /** The lines of a finished count: name, quantity, and the line's value for an owner (null for staff / unpriced). */
  protected finalLines_(
    count: StockCount
  ): { productId: string; name: string; qtyText: string; value: number | null }[] {
    const names = this.productNames_()
    const t = (key: string): string => this.translation_.translate(key)
    return count.lines.map((l) => {
      const shown = formatQty(l.quantity, l.unit)
      return {
        productId: l.productId,
        name: names.get(l.productId) ?? '',
        qtyText: `${shown.qty} ${unitLabel(shown.unit, t)}`,
        value: this.isOwner_() && typeof l.value === 'number' ? l.value : null
      }
    })
  }

  /** Plan 651: a past draft opens on the sheet (the count in hand is saved first). */
  protected async openPastDraft(count: StockCount): Promise<void> {
    if (count.status !== 'draft') return
    if (this.countChanged_() && !(await this.run(false, true))) return
    this.applyDraft_(count)
    this.view_.set('sheet')
  }

  protected toggleCounted(product: Product): void {
    const current = this.rows_()[product._id]
    if (current?.fix || current?.choose) return
    this.unmark_(product._id)
    if (current?.counted) {
      this.rows_.update((rows) => Object.fromEntries(Object.entries(rows).filter(([id]) => id !== product._id)))
    } else {
      this.patch_(product, { counted: true })
    }
  }

  protected setDate(iso: string): void {
    const clamped = iso && iso > todayIso() ? todayIso() : iso
    this.countedDate_.set(clamped)
  }

  /** Closing the count leaves the sheet and the editor with it (plan 892): unsaved changes ask first. */
  protected async finalize(): Promise<boolean> {
    if (!(await this.leaveEditor_())) return false
    // Plan 1039: a closed count cannot be edited, deleted or reopened, so it asks once.
    if (!(await this.confirmModal_.open('stk_finalize_confirm', { saveLabel: 'stk_finalize' }))) return false
    return this.run(true)
  }

  /** Plan 637: applies a suggestion; it never overwrites a row the person already counted differently. */
  protected onExtracted(e: StockAiExtracted): void {
    const known = new Map(this.kitchen_.products_().map((p) => [p._id, p]))
    const { lines, unmatched, draftId } = e.answer
    let applied = 0
    const filled: string[] = []
    for (const line of lines) {
      const product = known.get(line.productId)
      if (product && this.place_(product, line)) {
        applied++
        filled.push(product._id)
      }
    }
    // Plan 651: what the AI filled comes to the top, so it is seen at once.
    if (filled.length) this.moveToTop_(filled)
    if (unmatched.length) {
      const added = unmatched.map((u): StockAiUnmatched => {
        const id = ++this.unmatchedSeq_
        this.amounts_.set(id, {
          quantity: u.quantity,
          unit: u.unit,
          spokenUnit: u.spokenUnit,
          spoken: u.spoken,
          productId: u.productId
        })
        return {
          id,
          text: [u.spoken, u.quantity, this.unitName_(u.unit ?? u.spokenUnit)]
            .filter((v) => v !== undefined && v !== '')
            .join(' '),
          status: u.status === 'choose' ? 'choose' : 'unmatched',
          candidates: (u.candidates ?? []).map((c) => ({ productId: c.productId, name: c.nameHebrew })),
          hasAmount: u.quantity !== undefined,
          // Plan 655: the server's check is the authority; an older answer without it falls back to what is absent.
          missing: u.missing ?? [
            ...(u.productId === undefined ? (['product'] as const) : []),
            ...(u.quantity === undefined ? (['amount'] as const) : []),
            ...(u.unit === undefined ? (['unit'] as const) : [])
          ]
        }
      })
      this.unmatched_.update((list) => [...list, ...added])
    }
    if (draftId && !this.draftIds_().includes(draftId) && this.draftIds_().length < MAX_DRAFT_IDS) {
      this.draftIds_.update((ids) => [...ids, draftId])
    }
    if (e.source === 'voice') this.source_.set('voice')
    else if (this.source_() === 'manual') this.source_.set('text')
    if (lines.length === 0 && unmatched.length === 0) {
      this.userMsg_.onSetWarningMsg(this.translation_.translate('stk_ai_nothing_found'))
    } else if (applied > 0) {
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('stk_ai_applied').replace('{n}', String(applied)))
    }
  }

  protected replaceWithSuggestion(productId: string): void {
    const entry = this.conflicts_().find((c) => c.productId === productId)
    const product = this.products_().find((p) => p._id === productId)
    if (!entry || !product) return
    this.fill_(product, entry.line)
    this.keepOnSheet(productId)
  }

  protected keepOnSheet(productId: string): void {
    this.conflicts_.update((list) => list.filter((c) => c.productId !== productId))
  }

  protected dismissUnmatched(id: number): void {
    this.amounts_.delete(id)
    this.unmatched_.update((list) => list.filter((u) => u.id !== id))
  }

  /** Plan 650: the person picked the product for a spoken line; its amount fills that product's row. */
  protected pickForSpoken(pick: StockAiPick): void {
    const amount = this.amounts_.get(pick.id)
    const product = this.kitchen_.products_().find((p) => p._id === pick.productId)
    if (!amount || !product) return
    if (amount.quantity === undefined) {
      // Plan 655: the product is answered; the amount is still asked — the line stays, without the product question.
      this.amounts_.set(pick.id, { ...amount, productId: product._id })
      this.updateUnmatched_(pick.id, (u) => ({
        ...u,
        candidates: [],
        missing: u.missing.filter((m) => m !== 'product')
      }))
      return
    }
    // Plan 651: only a unit the product has is used; any other said unit is flagged for a fix, never guessed.
    const line = this.lineFor_(product, amount.quantity, amount.unit ?? amount.spokenUnit)
    if (this.place_(product, line)) {
      this.moveToTop_([product._id])
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('stk_ai_applied').replace('{n}', '1'))
    }
    this.dismissUnmatched(pick.id)
  }

  private updateUnmatched_(id: number, change: (u: StockAiUnmatched) => StockAiUnmatched): void {
    this.unmatched_.update((list) => list.map((u) => (u.id === id ? change(u) : u)))
  }

  /** Plan 655: the person answered «כמה?» for a spoken line; with its product known the row is filled now. */
  protected answerAmount(answer: StockAiAmount): void {
    const amount = this.amounts_.get(answer.id)
    if (!amount || !Number.isFinite(answer.quantity) || answer.quantity < 0) return
    this.amounts_.set(answer.id, { ...amount, quantity: answer.quantity })
    const product = amount.productId ? this.kitchen_.products_().find((p) => p._id === amount.productId) : undefined
    if (product) {
      this.pickForSpoken({ id: answer.id, productId: product._id })
      return
    }
    this.updateUnmatched_(answer.id, (u) => ({
      ...u,
      hasAmount: true,
      text: [u.text, answer.quantity].join(' '),
      missing: u.missing.filter((m) => m !== 'amount')
    }))
  }

  /** Plan 654: the line for a picked product — the said unit the product has, the unit note, or the unit choice. */
  private lineFor_(product: Product, quantity: number, said: string | undefined): StockExtractLine {
    if (!said) return { productId: product._id, quantity, unit: null, unitMissing: true }
    const unit = unitForSpoken(said, product)
    return unit === null
      ? { productId: product._id, quantity, unit: null, unitNeedsFix: true, spokenUnit: said }
      : { productId: product._id, quantity, unit }
  }

  /** Plan 650: «הוספת מוצר חדש» — the only way a spoken line leads to a new item; it opens the add-product page. */
  protected addNewForSpoken(id: number): Promise<void> {
    const amount = this.amounts_.get(id)
    const said = amount?.unit ?? amount?.spokenUnit
    return this.addNewProduct_(amount?.spoken ?? '', {
      ...(amount?.quantity !== undefined && { quantity: amount.quantity }),
      ...(said && { unit: said })
    })
  }

  /** Plan 785: the same button on the no-match line — the add page opens with the searched name. */
  protected addNewForSearch(): Promise<void> {
    return this.addNewProduct_(this.search_().trim())
  }

  /** Opens the add-product page for `name`; `heard` is the amount and unit that came with a spoken line. */
  private async addNewProduct_(name: string, heard: { quantity?: number; unit?: string } = {}): Promise<void> {
    // Plan 651 (leave-and-return): the count is saved first, with no confirm, so the numbers are there on return.
    if (this.countChanged_() && !(await this.run(false, true))) return
    this.returnTo_.setPending({ spoken: name, ...heard })
    void this.router_.navigate(['/inventory/add'], { queryParams: { name, returnUrl: '/inventory/count' } })
  }

  /**
   * Fills the product's row with the suggestion, or lists a conflict when the person already counted it differently.
   * Returns true when the row was filled.
   */
  private place_(product: Product, line: StockExtractLine): boolean {
    const state = this.rows_()[product._id]
    // A row that waits only to know whose unit it is holds a real amount: it is never replaced without asking.
    if (!state?.counted && !state?.chooseOf) {
      this.fill_(product, line)
      return true
    }
    const onSheet = { unit: state.chooseOf ?? state.unit, supplierId: state.supplierId }
    const said = line.unit ?? line.spokenUnit
    if (state.amount !== line.quantity || (said && onSheet.unit !== said)) {
      const entry: PendingConflict = {
        productId: product._id,
        name: product.nameHebrew,
        onSheet: `${state.amount} ${this.pickLabel_(product, onSheet)}`,
        suggested: `${line.quantity} ${this.unitName_(said)}`.trim(),
        line
      }
      this.conflicts_.update((list) => [...list.filter((c) => c.productId !== product._id), entry])
    }
    return false
  }

  /** Puts the suggestion on the row: counted, or waiting for the person when its unit is not clear. */
  private fill_(product: Product, line: StockExtractLine): void {
    this.leaveAreaFor_(product._id)
    if (line.unit !== null && !unitNeedsSupplier(product, line.unit, this.units_)) {
      this.suggest_(product._id, { ...line, unit: line.unit })
      return
    }
    // Plan 651: the product has no such unit — the amount waits, uncounted, with a note to pick a unit. The same when
    // "a box" was said and the suppliers' boxes differ: whose box is asked, like a unit that was not said.
    let row: RowState = { counted: false, amount: line.quantity, unit: '', fix: line.spokenUnit ?? '' }
    if (line.unit !== null) row = this.waitingFor_(line.quantity, line.unit)
    else if (line.unitMissing) row = { counted: false, amount: line.quantity, unit: '', choose: true }
    this.errorProductId_.update((id) => (id === product._id ? null : id))
    this.rows_.update((rows) => ({ ...rows, [product._id]: row }))
    this.aiRows_.update((set) => new Set(set).add(product._id))
  }

  /** A row whose unit is known but not whose: it waits, uncounted, until a supplier's unit is picked. */
  private waitingFor_(amount: number, unit: string): RowState {
    return { counted: false, amount, unit: '', choose: true, chooseOf: unit }
  }

  private suggest_(productId: string, line: StockExtractLine & { unit: string }): void {
    this.errorProductId_.update((id) => (id === productId ? null : id))
    this.rows_.update((rows) => ({ ...rows, [productId]: { counted: true, amount: line.quantity, unit: line.unit } }))
    this.aiRows_.update((set) => new Set(set).add(productId))
  }

  private unmark_(productId: string): void {
    if (!this.aiRows_().has(productId)) return
    this.aiRows_.update((set) => new Set([...set].filter((id) => id !== productId)))
  }

  private patch_(product: Product, change: Partial<RowState>): void {
    this.unmark_(product._id)
    this.errorProductId_.update((id) => (id === product._id ? null : id))
    this.rows_.update((rows) => ({
      ...rows,
      [product._id]: { ...(rows[product._id] ?? this.blank_(product)), ...change }
    }))
  }

  /** The lines a save sends: the counted rows, and those that only wait to know whose unit it is (the finish is blocked). */
  private readonly sheetLines_ = computed<StockCountInput['lines']>(() => {
    const rows = this.rows_()
    return this.products_()
      .filter((p) => rows[p._id]?.counted || rows[p._id]?.chooseOf)
      .map((p) => {
        const { amount, unit, supplierId, chooseOf } = rows[p._id]
        return { productId: p._id, quantity: amount, unit: chooseOf ?? unit, ...(supplierId && { supplierId }) }
      })
  })

  private snapshot_(): string {
    return this.snapshotSig_()
  }

  /** A saved line on the sheet; one saved before its supplier was asked waits for the answer. */
  private rowOf_(product: Product, line: StockCountInput['lines'][number]): RowState {
    const { quantity: amount, unit, supplierId } = line
    if (!supplierId && unitNeedsSupplier(product, unit, this.units_)) return this.waitingFor_(amount, unit)
    return { counted: true, amount, unit, ...(supplierId && { supplierId }) }
  }

  private applyDraft_(draft: StockCount | null): void {
    const known = new Map(this.kitchen_.products_().map((p) => [p._id, p]))
    const rows: Record<string, RowState> = {}
    for (const line of draft?.lines ?? []) {
      const product = known.get(line.productId)
      if (product) rows[line.productId] = this.rowOf_(product, line)
    }
    this.rows_.set(rows)
    this.draftId_.set(draft?._id ?? null)
    this.draftSavedAt_.set(draft ? (draft.updatedAt ?? null) : null)
    this.countedDate_.set(draft ? isoFromCountedAt(draft.countedAt) : todayIso())
    this.errorProductId_.set(null)
    this.topIds_.set(this.waitingIds_())
    this.aiRows_.set(new Set())
    this.conflicts_.set([])
    this.unmatched_.set([])
    this.amounts_.clear()
    this.source_.set(draft?.source ?? 'manual')
    this.draftIds_.set(draft?.draftIds ?? [])
    this.areaId_.set(this.knownArea_(draft?.areaId))
    this.savedSnapshot_.set(this.snapshot_())
  }

  /**
   * Plan 869: a count kept on the phone (no signal at the last save) that is newer than the server's draft goes back on
   * the sheet; the server draft stays the "saved" baseline, so the page still has changes to send. An older copy, or
   * one for a draft that is gone, is dropped. Returns true when the copy was applied.
   */
  private restoreUnsent_(draft: StockCount | null): boolean {
    const entry = this.offline_.queued(DRAFT_KIND).find((e) => e.key === DRAFT_KEY)
    if (!entry) return false
    const kept = entry.payload as { input?: StockCountInput; draftId?: string | null } | null
    const keptDraft = kept?.draftId ?? null
    const newer = entry.queuedAt > (draft?.updatedAt ?? 0)
    if (!kept?.input || !newer || keptDraft !== (draft?._id ?? null)) {
      this.offline_.remove(DRAFT_KIND, DRAFT_KEY)
      return false
    }
    const known = new Map(this.kitchen_.products_().map((p) => [p._id, p]))
    const rows: Record<string, RowState> = {}
    for (const line of kept.input.lines) {
      const product = known.get(line.productId)
      if (product) rows[line.productId] = this.rowOf_(product, line)
    }
    this.rows_.set(rows)
    this.topIds_.set(this.waitingIds_())
    this.countedDate_.set(isoFromCountedAt(kept.input.countedAt))
    this.source_.set(kept.input.source ?? 'manual')
    this.draftIds_.set(kept.input.draftIds ?? [])
    this.areaId_.set(this.knownArea_(kept.input.areaId))
    this.startRetry_()
    return true
  }

  private emptySheet_(): void {
    this.applyDraft_(null)
  }

  /** Save the counted rows as a draft; with `closeIt`, then close the count. Returns true on success. */
  private async run(closeIt: boolean, silent = false): Promise<boolean> {
    if (this.saving_()) return false
    this.saving_.set(true)
    this.errorProductId_.set(null)
    const lines = this.sheetLines_()
    const areaId = this.areaId_()
    const input: StockCountInput = {
      countedAt: countedAtFromIso(this.countedDate_(), Date.now()),
      source: this.source_(),
      ...(this.draftIds_().length > 0 && { draftIds: this.draftIds_() }),
      ...(areaId && { areaId }),
      lines
    }
    try {
      const saved = await this.service_.saveDraft(input, this.draftId_() ?? undefined)
      this.draftId_.set(saved._id)
      this.draftSavedAt_.set(saved.updatedAt ?? Date.now())
      this.savedSnapshot_.set(this.snapshot_())
      this.offline_.reportReachable()
      this.offline_.remove(DRAFT_KIND, DRAFT_KEY)
      if (closeIt) {
        const closed = await this.service_.finalize(saved._id)
        this.userMsg_.onSetSuccessMsg(
          this.hasValue_(closed)
            ? this.translation_.translate('stk_finalized_value').replace('{amount}', formatMoney(closed.totalValue!))
            : this.translation_.translate('stk_finalized')
        )
        // The reminder follows at once, without another request.
        this.finalCounts_.update(
          (counts) => counts && [{ status: 'final', countedAt: input.countedAt, areaId: input.areaId }, ...counts]
        )
        this.emptySheet_()
        try {
          this.onHand_.set(await this.service_.loadOnHand())
        } catch (err) {
          // The count is closed; the below-minimum view simply keeps the previous on-hand list.
          this.onReloadError_(err)
        }
        this.view_.set('below')
      } else if (!silent) {
        this.userMsg_.onSetSuccessMsg(this.translation_.translate('stk_draft_saved'))
      }
      return true
    } catch (err) {
      if (OfflineSyncService.isNetworkError(err)) {
        // No signal: the count stays on the sheet and on the phone, «עוד לא נשלח», and goes out when the signal returns.
        this.offline_.reportNetworkError()
        this.offline_.queue(DRAFT_KIND, DRAFT_KEY, { input, draftId: this.draftId_() })
        this.startRetry_()
        return false
      }
      await this.onSaveError_(
        err,
        lines.map((l) => l.productId)
      )
      return false
    } finally {
      this.saving_.set(false)
    }
  }

  private async onSaveError_(err: unknown, sentIds: string[]): Promise<void> {
    const status = err instanceof HttpErrorResponse ? err.status : 0
    const body = err instanceof HttpErrorResponse ? (err.error as { error?: string; line?: number } | null) : null
    this.logging_.error({
      event: 'stock.count.save_failed',
      message: 'Stock count save failed',
      context: { status, code: body?.error }
    })
    if (status === 400 && body?.error && LINE_ERRORS.includes(body.error) && typeof body.line === 'number') {
      this.markRefused_(sentIds[body.line] ?? null)
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_line_refused'))
    } else if (status === 400 && body?.error === 'LINE_OUTSIDE_AREA' && typeof body.line === 'number') {
      // Plan 863: the area changed elsewhere. The page goes back to «הכל», where the row shows.
      this.areaId_.set(null)
      this.markRefused_(sentIds[body.line] ?? null)
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_line_outside_area'))
    } else if (status === 400 && body?.error === 'UNKNOWN_AREA') {
      this.areaId_.set(null)
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_save_failed'))
    } else if (status === 409 && body?.error === 'COUNT_FINAL') {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_count_final'))
      this.emptySheet_()
      try {
        this.applyDraft_(await this.service_.loadOpenDraft())
      } catch (reloadErr) {
        // Stay on the empty sheet; a reload of the page looks the draft up again.
        this.onReloadError_(reloadErr)
      }
    } else {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_save_failed'))
    }
  }

  /** Plan 645: a refused row beyond the drawn page is drawn too, so its mark is visible. */
  private markRefused_(errorId: string | null): void {
    this.errorProductId_.set(errorId)
    const at = errorId === null ? -1 : this.visibleRows_().findIndex((r) => r.product._id === errorId)
    if (at >= this.limit_()) this.limit_.set(at + 1)
  }

  private onReloadError_(err: unknown): void {
    this.logging_.error({
      event: 'stock_count.reload_error',
      message: 'Stock count reload failed',
      context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
    })
    this.userMsg_.onSetErrorMsg(this.translation_.translate('load_failed'))
  }
}
