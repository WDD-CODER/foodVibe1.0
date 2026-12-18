import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, WritableSignal } from '@angular/core'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductImportService, type PriceRise } from '@services/product-import.service'
import { recipesUsingProducts } from 'src/app/core/utils/price-change.util'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router } from '@angular/router'
import { ReturnToService } from '@services/return-to.service'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { ClientDataService } from '@services/client-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { MenuEvent } from '@models/menu-event.model'
import type { EventTemplate } from '@models/event-template.model'
import {
  EventCopyDialogComponent,
  type EventCopyMode
} from 'src/app/shared/event-copy-dialog/event-copy-dialog.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { ModuleService } from '@services/module.service'
import { formatMoney, formatPct1 } from 'src/app/core/engine/rounding'
import { priceForReading } from '@schemas/units/price-unit'
import { openBalanceEvents, type EventBalance } from 'src/app/core/engine/event-payments'
import { todayIso } from 'src/app/core/utils/date-input.util'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { useListState, StringParam, ParamSerializer } from 'src/app/core/utils/list-state.util'
import {
  EVENT_STAGE_ORDER,
  isActiveStage,
  isListedByDefault,
  stageLabelKey
} from 'src/app/core/utils/event-stage-ui.util'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { NewInquiryDialogComponent } from 'src/app/shared/new-inquiry-dialog/new-inquiry-dialog.component'
import { useListControls, matchesSearch } from 'src/app/core/utils/list-controls.util'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

export type SortField = 'name' | 'date' | 'food_cost' | 'guest_count'

/** Plan 443: `active` (the default; since plan 880 every event but a lost one), `all`, or one stage key. */
const STAGE_FILTER_VALUES: readonly string[] = ['active', 'all', ...EVENT_STAGE_ORDER]
const StageFilterParam: ParamSerializer<string> = {
  toUrl: (v) => (v === 'active' ? null : v),
  fromUrl: (r) => (STAGE_FILTER_VALUES.includes(r) ? r : 'active'),
  toSession: (v) => v,
  fromSession: (r) => (typeof r === 'string' && STAGE_FILTER_VALUES.includes(r) ? r : 'active')
}

@Component({
  selector: 'app-menu-library-list',
  standalone: true,
  imports: [
    NameFitDirective,
    DateFieldComponent,
    CommonModule,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    LoaderComponent,
    CustomSelectComponent,
    EmptyStateComponent,
    InputClearComponent,
    ListShellComponent,
    RowActionsMenuComponent,
    ...COLUMN_CAROUSEL,
    RouterLink,
    NewInquiryDialogComponent,
    EventCopyDialogComponent,
    TooltipDirective
  ],
  templateUrl: './menu-library-list.component.html',
  styleUrl: './menu-library-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuLibraryListComponent {
  /** Declared columns: guests fall first, then the total revenue, the food cost and the stage. */
  protected readonly columns: readonly ListColumn[] = [
    { id: 'name', track: '2fr', min: '10rem', phoneMin: '8rem', stay: true },
    { id: 'stage', track: '1fr', min: '6rem', fall: 4 },
    { id: 'cost', track: '1fr', min: '6rem', fall: 2 },
    { id: 'sale', track: '1fr', min: '6rem', fall: 3 },
    { id: 'guests', track: '0.7fr', min: '4.5rem', fall: 1 },
    { id: 'actions', track: '80px', min: '80px', phoneTrack: '40px', phoneMin: '40px', stay: true }
  ]

  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly returnTo = inject(ReturnToService)
  private readonly menuEventData = inject(MenuEventDataService)
  private readonly clientData = inject(ClientDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly confirmModal = inject(ConfirmModalService)
  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  private readonly userMsg = inject(UserMsgService)
  private readonly requireAuthService = inject(RequireAuthService)
  private readonly translation = inject(TranslationService)
  private readonly modules = inject(ModuleService)
  private readonly productImport_ = inject(ProductImportService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly logging_ = inject(LoggingService)

  /** Plan 828: only a user who may edit money sees the out-of-date marker (the rise lookup is owner/consultant only). */
  private readonly canEditMoney_ = computed(() => this.permission_.can('editMoney', { type: 'menuEvents' }))
  private readonly priceRises_ = signal<PriceRise[]>([])
  private isRisesRequested_ = false

  /** Plan 765 (C-MODULE): the designs screen needs both modules; the header button shows only then. */
  protected readonly showDesigns_ = computed(() => this.modules.has('menu_design') && this.modules.has('events'))

  protected readonly searchQuery_ = signal('')
  protected readonly eventTypeFilter_ = signal('all')
  protected readonly servingStyleFilter_ = signal('all')
  protected readonly dateFrom_ = signal('')
  protected readonly sortBy_ = signal<SortField>('date')
  protected readonly sortOrder_ = signal<'asc' | 'desc'>('desc')
  protected readonly listControls = useListControls<SortField>({
    search: this.searchQuery_,
    sortBy: this.sortBy_,
    sortOrder: this.sortOrder_
  })
  /** Plan 832: the copy popup (duplicate, save as template, from template); closed while null. */
  protected readonly copyMode_ = signal<EventCopyMode | null>(null)
  protected readonly copySource_ = signal<MenuEvent | null>(null)
  protected readonly isOwner_ = this.permission_.isOwner_
  protected readonly deletingId_ = signal<string | null>(null)
  protected readonly stageFilter_ = signal('active')
  /** The "פנייה חדשה" form is open while the URL carries `?new=inquiry` (the FAB action and the header button both set it). */
  protected readonly isInquiryOpen_ = signal(false)
  /** Plan 835: the "open balances" button. */
  protected readonly onlyOpenBalance_ = signal(false)
  protected readonly stageLabelKey = stageLabelKey
  protected readonly isActiveStage = isActiveStage
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void

  protected readonly hasActiveFilters_ = computed(
    () =>
      this.stageFilter_() !== 'active' ||
      this.eventTypeFilter_() !== 'all' ||
      this.servingStyleFilter_() !== 'all' ||
      this.dateFrom_() !== '' ||
      this.sortBy_() !== 'date' ||
      this.sortOrder_() !== 'desc'
  )

  constructor() {
    void this.menuEventData.ensureLoaded() // plan 896: the page loads its own data (the route no longer blocks)
    void this.clientData.ensureLoaded()
    void this.recipeData_.ensureLoaded() // the stale-price marker and the AI menu modal read recipes and dishes (plan 304 M2)
    void this.dishData_.ensureLoaded()
    const panel = useResponsivePanelState('menu-library')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel
    useListState('menu-library', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'sort', signal: this.sortBy_, serializer: StringParam },
      { urlParam: 'order', signal: this.sortOrder_, serializer: StringParam },
      { urlParam: 'eventType', signal: this.eventTypeFilter_, serializer: StringParam },
      { urlParam: 'style', signal: this.servingStyleFilter_, serializer: StringParam },
      { urlParam: 'dateFrom', signal: this.dateFrom_, serializer: StringParam },
      { urlParam: 'stage', signal: this.stageFilter_, serializer: StageFilterParam }
    ])
    let wasBalancesLinked = false
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.isInquiryOpen_.set(params.get('new') === 'inquiry')
      // Plan 880: the header's open-payments entry lands here with the filter on. Only when the
      // parameter first appears: it stays in the URL, so a later URL change must not undo "off".
      const isBalancesLinked = params.get('balances') === '1'
      if (isBalancesLinked && !wasBalancesLinked) this.onlyOpenBalance_.set(true)
      wasBalancesLinked = isBalancesLinked
    })
    effect(() => {
      if (!this.canEditMoney_() || this.isRisesRequested_) return
      this.isRisesRequested_ = true
      this.productImport_
        .getPriceRises(60)
        .then((rises) => this.priceRises_.set(rises))
        .catch((error: unknown) =>
          this.logging_.warn('menu library: price-rise lookup failed, no rise marker', { error: String(error) })
        )
    })
  }

  /** Plan 828: the tooltip key of an active event whose stored figures are out of date; missing = no marker. */
  private readonly stale_ = computed(() => {
    const keys = new Map<string, string>()
    const rise_ = new Map<string, { top: PriceRise; more: number }>()
    if (!this.canEditMoney_()) return { keys, rises: rise_ }
    const rises = this.priceRises_()
    const recipes = this.kitchenState_.recipes_()
    for (const event of this.events_()) {
      const pricing = event.pricing
      if (!pricing || !isActiveStage(event.stage)) continue
      if (pricing.grossRevenue === undefined) {
        keys.set(event._id, 'event_price_stale_vat')
        continue
      }
      const newer = rises.filter((rise) => rise.at > pricing.computedAt)
      const since = new Set(newer.map((rise) => rise.productId))
      if (since.size === 0) continue
      const usedRecipes = recipesUsingProducts(recipes, since)
      const used = new Set(usedRecipes.map((recipe) => recipe._id))
      const hit = (event.sections ?? []).some((section) =>
        (section.items ?? []).some((item) => used.has(item.recipeId))
      )
      if (!hit) continue
      keys.set(event._id, 'event_price_stale_rise')
      // Plan 937: the products of the event's own recipes that rose; the biggest rise is named.
      const eventRecipeIds = new Set(
        (event.sections ?? []).flatMap((section) => (section.items ?? []).map((item) => item.recipeId))
      )
      // All recipes are passed so a product inside a preparation of the event's dish counts too.
      const eventProducts = new Set<string>()
      for (const productId of since) {
        const users = recipesUsingProducts(recipes, new Set([productId]))
        if (users.some((recipe) => eventRecipeIds.has(recipe._id))) eventProducts.add(productId)
      }
      const best = new Map<string, PriceRise>()
      for (const rise of newer) {
        if (!eventProducts.has(rise.productId)) continue
        const known = best.get(rise.productId)
        if (!known || rise.changePct > known.changePct) best.set(rise.productId, rise)
      }
      const ranked = [...best.values()].sort((a, b) => b.changePct - a.changePct)
      if (ranked.length) rise_.set(event._id, { top: ranked[0], more: ranked.length - 1 })
    }
    // Plan 937: `rises` = event id → the biggest price rise inside the event's recipes and how many others rose.
    return { keys, rises: rise_ }
  })

  private readonly staleKeys_ = computed(() => this.stale_().keys)

  /** Plan 937: «tomatoes rose 25.0% to ₪10.00 per kg» for the amber marker; the generic line when no rise is known. */
  protected staleTip(event: MenuEvent): string {
    const key = this.staleKeys_().get(event._id)
    if (!key) return ''
    const entry = key === 'event_price_stale_rise' ? this.stale_().rises.get(event._id) : undefined
    const product = entry ? this.kitchenState_.productsById_().get(entry.top.productId) : undefined
    if (!entry || !product) return this.translation.translate(key)
    const read = priceForReading(entry.top.to, product.baseUnit)
    const unitWord = 'ל' + this.translation.translate(read.unit)
    const more =
      entry.more > 0 ? this.translation.translate('event_price_stale_more').replace('{n}', String(entry.more)) : ''
    return this.translation
      .translate('event_price_stale_rise_detail')
      .replace('{product}', product.nameHebrew + more)
      .replace('{pct}', formatPct1(entry.top.changePct).replace('%', ''))
      .replace('{price}', `${formatMoney(read.price)} ${unitWord}`)
  }

  protected isPriceStale(event: MenuEvent): boolean {
    return this.staleKeys_().has(event._id)
  }

  protected readonly events_ = this.menuEventData.allMenuEvents_

  /** Plan 835: event id → balance, for booked events with money still owed; empty for a user who may not edit money. */
  protected readonly balanceOf_ = computed(() => {
    const map = new Map<string, EventBalance>()
    if (!this.canEditMoney_()) return map
    for (const { event, balance } of openBalanceEvents(this.events_(), todayIso())) map.set(event._id, balance)
    return map
  })
  protected readonly canMoney_ = this.canEditMoney_
  protected readonly formatMoney = formatMoney
  protected readonly openBalanceTotal_ = computed(() => {
    let sum = 0
    for (const balance of this.balanceOf_().values()) sum += balance.balance
    return sum
  })

  protected toggleOpenBalance(): void {
    this.onlyOpenBalance_.update((on) => !on)
  }

  protected balanceTip(event: MenuEvent): string {
    const balance = this.balanceOf_().get(event._id)
    if (!balance) return ''
    return `${this.translation.translate('payment_received')}: ${formatMoney(balance.received)} · ${this.translation.translate('payment_balance')}: ${formatMoney(balance.balance)}`
  }

  protected isBalanceRed(event: MenuEvent): boolean {
    const balance = this.balanceOf_().get(event._id)
    return !!balance && (balance.overdue > 0 || event.stage === 'finished')
  }

  /** Only a load that worked may show events or the empty message (plan 779). */
  protected readonly loadState = computed(() => this.menuEventData.loadState_())

  protected onRetry(): void {
    void this.menuEventData.retryLoad()
  }

  protected readonly servingStyleOptions_: { value: string; label: string }[] = [
    { value: 'all', label: 'all' },
    { value: 'buffet_family', label: 'buffet_family' },
    { value: 'plated_course', label: 'plated_course' },
    { value: 'cocktail_passed', label: 'cocktail_passed' }
  ]

  protected readonly eventTypeOptions_ = computed(() => {
    const set = new Set<string>()
    this.events_().forEach((ev) => {
      if (ev.eventType) set.add(ev.eventType)
    })
    return ['all', ...Array.from(set)]
  })

  protected readonly eventTypeSelectOptions_ = computed(() =>
    this.eventTypeOptions_().map((t) => ({ value: t, label: t }))
  )

  protected readonly stageOptions_: { value: string; label: string }[] = [
    { value: 'active', label: 'stage_filter_default' },
    { value: 'all', label: 'stage_filter_all' },
    ...EVENT_STAGE_ORDER.map((stage) => ({ value: stage, label: stageLabelKey(stage) }))
  ]

  protected readonly sortBySelectOptions_: { value: SortField; label: string }[] = [
    { value: 'date', label: 'sort_by_date' },
    { value: 'name', label: 'sort_by_name' },
    { value: 'food_cost', label: 'menu_food_cost' },
    { value: 'guest_count', label: 'menu_guest_count' }
  ]

  protected readonly filteredEvents_ = computed(() => {
    const query = this.searchQuery_().trim()
    const type = this.eventTypeFilter_()
    const style = this.servingStyleFilter_()
    const from = this.dateFrom_()
    const stage = this.stageFilter_()
    const sortBy = this.sortBy_()
    const sortOrder = this.sortOrder_()

    const onlyOpen = this.onlyOpenBalance_() && this.canEditMoney_()
    const open = this.balanceOf_()
    let events = this.events_().filter((event) => {
      if (onlyOpen && !open.has(event._id)) return false
      if (type !== 'all' && event.eventType !== type) return false
      if (style !== 'all' && event.servingType !== style) return false
      // Plan 880: "open balances" lists every event that owes money, whatever its stage.
      if (!onlyOpen && !this.matchesStage(event, stage)) return false
      if (from && (!event.eventDate || event.eventDate < from)) return false
      if (query) {
        if (!matchesSearch(query, event.name, event.eventType, event.eventDate, ...(event.cuisineTags || [])))
          return false
      }
      return true
    })

    events = [...events].sort((a, b) => {
      if (sortBy === 'food_cost') {
        // Events without a pricing summary (or without revenue) sort last, whichever the direction.
        const x = this.foodCostRatio(a)
        const y = this.foodCostRatio(b)
        if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
      }
      const cmp = this.compareEvents(a, b, sortBy)
      return sortOrder === 'asc' ? cmp : -cmp
    })

    return events
  })

  private matchesStage(event: MenuEvent, filter: string): boolean {
    if (filter === 'active') return isListedByDefault(event.stage)
    return filter === 'all' || (event.stage ?? 'inquiry') === filter
  }

  /** Plan 445: food cost ÷ revenue from the pricing summary stored on save; null when there is none. */
  private foodCostRatio(event: MenuEvent): number | null {
    const pricing = event.pricing
    return pricing && pricing.revenue > 0 ? pricing.foodCost / pricing.revenue : null
  }

  private compareEvents(a: MenuEvent, b: MenuEvent, field: SortField): number {
    switch (field) {
      case 'name':
        return (a.name || '').localeCompare(b.name || '', 'he')
      case 'date':
        return (a.eventDate || '').localeCompare(b.eventDate || '')
      case 'food_cost':
        return (this.foodCostRatio(a) ?? 0) - (this.foodCostRatio(b) ?? 0)
      case 'guest_count':
        return (a.guestCount ?? 0) - (b.guestCount ?? 0)
      default:
        return 0
    }
  }

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  protected resetFilters(): void {
    this.listControls.clearAll(
      () => this.stageFilter_.set('active'),
      () => this.eventTypeFilter_.set('all'),
      () => this.servingStyleFilter_.set('all'),
      () => this.dateFrom_.set(''),
      () => this.sortBy_.set('date'),
      () => this.sortOrder_.set('desc')
    )
  }

  protected setSort(field: SortField): void {
    this.listControls.setSort(field)
  }

  protected onCreateNew(): void {
    this.router.navigate(['/menu-intelligence'])
  }

  protected openDesigns(): void {
    void this.router.navigate(['/menu-design'])
  }

  protected openInquiry(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { new: 'inquiry' },
      queryParamsHandling: 'merge'
    })
  }

  protected closeInquiry(): void {
    // Plan 782: an inquiry opened from another page returns there.
    if (this.returnTo.backUrl(this.route, '')) {
      void this.returnTo.goBack(this.route, '/menu-library')
      return
    }
    void this.router.navigate([], { relativeTo: this.route, queryParams: { new: null }, queryParamsHandling: 'merge' })
  }

  protected onOpen(event: MenuEvent): void {
    this.router.navigate(['/menu-intelligence', event._id])
  }

  /** Plan 832: the duplicate icon asks which client the copy is for. */
  protected onClone(event: MenuEvent): void {
    this.openCopy('duplicate', event)
  }

  protected onSaveTemplate(event: MenuEvent): void {
    this.openCopy('save_template', event)
  }

  protected onFromTemplate(): void {
    this.openCopy('from_template', null)
  }

  private openCopy(mode: EventCopyMode, source: MenuEvent | null): void {
    if (!this.requireAuthService.requireAuth()) return
    this.copySource_.set(source)
    this.copyMode_.set(mode)
  }

  protected closeCopy(): void {
    this.copyMode_.set(null)
    this.copySource_.set(null)
  }

  protected onCopyDone(result: MenuEvent | EventTemplate): void {
    const mode = this.copyMode_()
    this.closeCopy()
    if (mode !== 'save_template') void this.router.navigate(['/menu-intelligence', result._id])
  }

  protected async onDelete(event: MenuEvent): Promise<void> {
    if (!this.requireAuthService.requireAuth()) return
    const ok = await this.confirmModal.open('menu_confirm_delete', {
      saveLabel: 'delete',
      variant: 'danger'
    })
    if (!ok) return
    this.deletingId_.set(event._id)
    try {
      await this.menuEventData.deleteMenuEvent(event._id)
    } finally {
      this.deletingId_.set(null)
    }
  }

  /** Food cost % of the revenue, both read from the pricing summary stored on save ("—" when there is none). */
  protected getFoodCostPctDisplay(event: MenuEvent): string {
    const ratio = this.foodCostRatio(event)
    return ratio === null ? '—' : formatPct1(ratio * 100)
  }

  /** Revenue as the pricing meter showed it on the last save ("—" when there is none). */
  protected getTotalSalePriceDisplay(event: MenuEvent): string {
    const revenue = event.pricing?.grossRevenue ?? event.pricing?.revenue ?? 0
    return revenue > 0 ? formatMoney(revenue) : '—'
  }

  protected getGuestCountDisplay(event: MenuEvent): string {
    return String(event.guestCount || 0)
  }

  /** Translation key for current sort order (א–ת, ת–א, ישן לחדש, etc.). */
  protected getSortOrderLabel(): string {
    const order = this.sortOrder_()
    switch (this.sortBy_()) {
      case 'name':
        return order === 'asc' ? 'sort_name_az' : 'sort_name_za'
      case 'date':
        return order === 'asc' ? 'sort_date_old_new' : 'sort_date_new_old'
      case 'food_cost':
      case 'guest_count':
        return order === 'asc' ? 'sort_number_low_high' : 'sort_number_high_low'
      default:
        return order === 'asc' ? 'sort_number_low_high' : 'sort_number_high_low'
    }
  }

  protected toggleSortOrder(): void {
    this.sortOrder_.update((o) => (o === 'asc' ? 'desc' : 'asc'))
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }
}
