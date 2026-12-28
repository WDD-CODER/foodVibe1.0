import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuDishCostService, type MenuDishCostChange } from '@services/menu-dish-cost.service'
import { NotificationsService, type MenuCostAlert } from '@services/notifications.service'
import { TaxonomyStore } from '@services/taxonomy-store.service'
import { PermissionService } from '@services/permission.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { BusinessService } from '@services/business.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { ReturnToService } from '@services/return-to.service'
import { dishComponentsOf, type MenuDish } from '@models/menu-dish.model'
import { normalizeHebrew } from 'src/app/core/utils/recipe-match.util'
import { formatMoney, formatPct1, roundMoney } from 'src/app/core/engine/rounding'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { MenuDishDialogComponent } from './components/menu-dish-dialog/menu-dish-dialog.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

type Platform = 'wolt' | 'tenbis'

/** The type chip that shows dishes with no course. */
export const NO_COURSE = '__none__'

/** Plan 725: the restaurant's standing menu — dishes with price, net price and cost per portion; staff (plan 919) see name and type only. */
@Component({
  selector: 'app-restaurant-menu-page',
  standalone: true,
  imports: [
    NameFitDirective,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    ListShellComponent,
    ...COLUMN_CAROUSEL,
    EmptyStateComponent,
    InputClearComponent,
    LoaderComponent,
    RowActionsMenuComponent,
    PartialCostBadgeComponent,
    MenuDishDialogComponent,
    TooltipDirective,
    CustomSelectComponent
  ],
  templateUrl: './restaurant-menu.page.html',
  styleUrl: './restaurant-menu.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RestaurantMenuPage {
  /** Declared columns: the profit % falls first, then the profit, the net price and the type. */
  protected readonly columns: readonly ListColumn[] = [
    { id: 'name', track: 'minmax(8rem, 2fr)', min: '8rem', phoneMin: '6rem', stay: true },
    { id: 'type', track: '1fr', min: '6rem', fall: 4 },
    { id: 'price', track: '1fr', min: '5.5rem', fall: 6 },
    { id: 'net', track: '1fr', min: '5.5rem', fall: 3 },
    { id: 'cost', track: '1.2fr', min: '6rem', fall: 5 },
    { id: 'profit', track: '1fr', min: '5.5rem', fall: 2 },
    { id: 'profit-pct', track: '1fr', min: '5rem', fall: 1 },
    { id: 'actions', track: '8.5rem', min: '8.5rem', phoneTrack: '3rem', phoneMin: '3rem', stay: true }
  ]

  private readonly data = inject(MenuDishDataService)
  private readonly cost = inject(MenuDishCostService)
  private readonly permission = inject(PermissionService)
  private readonly metadata = inject(MetadataRegistryService)
  private readonly translation = inject(TranslationService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly userMsg = inject(UserMsgService)
  private readonly businessService = inject(BusinessService)
  private readonly business = this.businessService.business_
  private readonly notifications = inject(NotificationsService)
  private readonly taxonomy = inject(TaxonomyStore)
  private readonly kitchen = inject(KitchenStateService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly returnTo = inject(ReturnToService)

  /** Plan 884: custom units and the business's VAT are read, so a cost is safe to compare and to store. */
  private readonly costsReady_ = computed(() => this.taxonomy.isLoaded_() && this.businessService.loaded_())
  /** Dishes already baselined, and dish + new cost already alerted, in this visit. */
  private readonly stamped_ = new Set<string>()
  private readonly alerted_ = new Set<string>()

  protected readonly isStaff_ = this.permission.isStaff_
  protected readonly noCourse = NO_COURSE
  protected readonly searchQuery_ = signal('')
  /** The picked types (course keys, `NO_COURSE`); empty = every dish. A type no longer offered is dropped. */
  protected readonly courseFilter_ = linkedSignal<string[], ReadonlySet<string>>({
    source: () => this.courseChips_(),
    computation: (offered, previous) =>
      new Set([...(previous?.value ?? [])].filter((key) => key === NO_COURSE || offered.includes(key)))
  })
  protected readonly showRemoved_ = signal(false)
  protected readonly isLoading_ = signal(true)
  protected readonly loadFailed_ = computed(
    () =>
      this.data.loadFailed_() ||
      (!this.isStaff_() &&
        (this.productData_.loadFailed_() || this.recipeData_.loadFailed_() || this.dishData_.loadFailed_()))
  )
  protected readonly isFormOpen_ = signal(false)
  protected readonly editing_ = signal<MenuDish | null>(null)

  private readonly panel_ = useResponsivePanelState('restaurant-menu')
  protected readonly isPanelOpen_ = this.panel_.isPanelOpen_
  protected readonly togglePanel = this.panel_.togglePanel
  protected readonly filterCategories = useCollapsibleCategories()
  protected readonly hasActiveFilters_ = computed(() => this.courseFilter_().size > 0 || this.showRemoved_())

  /** Plan 866: the platforms with a commission above 0, then «במסעדה» first; empty beyond «במסעדה» = no choice shown. */
  protected readonly soldThroughOptions_ = computed(() => {
    const platforms = [
      { value: 'wolt', label: 'delivery_platform_wolt' },
      { value: 'tenbis', label: 'delivery_platform_tenbis' }
    ].filter((p) => this.cost.commissionPct(p.value as Platform) > 0)
    return [{ value: 'room', label: 'menu_sold_in_restaurant' }, ...platforms]
  })
  /** The view chosen; falls back to «במסעדה» when the platform is no longer offered. Not saved between visits. */
  protected readonly soldThrough_ = linkedSignal<{ value: string }[], string>({
    source: () => this.soldThroughOptions_(),
    computation: (options, previous) =>
      previous && options.some((o) => o.value === previous.value) ? previous.value : 'room'
  })

  private readonly isPatur_ = computed(() => this.business()?.settings?.dealerType === 'patur')

  /** The VAT note, the hint of the net price column title: the rate, or «עוסק פטור». */
  protected readonly vatNote_ = computed(() => {
    if (this.isPatur_()) return this.translation.translate('restaurant_menu_vat_none')
    return this.translation
      .translate('restaurant_menu_vat_rate')
      .replace('{{rate}}', String(this.business()?.settings?.vatRatePct ?? 18))
  })

  private readonly courseOrder_ = computed(() => this.metadata.courses_().map((c) => c.key))

  protected readonly dishes_ = computed(() => this.data.allDishes_().filter((d) => !d.deletedAt))
  protected readonly isEmptyList_ = computed(() => this.dishes_().filter((d) => d.active !== false).length === 0)

  /** The courses some dish uses, in the registry's order. */
  protected readonly courseChips_ = computed(() => {
    const used = new Set(
      this.dishes_()
        .map((d) => d.course)
        .filter((c): c is string => !!c)
    )
    return this.courseOrder_().filter((key) => used.has(key))
  })

  protected readonly rows_ = computed(() => {
    const q = normalizeHebrew(this.searchQuery_().trim())
    const types = this.courseFilter_()
    const order = this.courseOrder_()
    const rank = (c?: string) => {
      const i = c ? order.indexOf(c) : -1
      return i < 0 ? order.length : i
    }
    const chosen = this.soldThrough_()
    const platform: Platform | null = chosen === 'wolt' || chosen === 'tenbis' ? chosen : null
    return this.dishes_()
      .filter((d) => (this.showRemoved_() ? d.active === false : d.active !== false))
      .filter((d) => types.size === 0 || types.has(d.course || NO_COURSE))
      .filter((d) => !q || normalizeHebrew(d.name).includes(q))
      .sort((a, b) => rank(a.course) - rank(b.course) || a.name.localeCompare(b.name, 'he'))
      .map((dish) => {
        const cost = this.cost.costOf(dish)
        const net = this.cost.netPrice(dish)
        const left = platform ? this.cost.leftOnPlatform(dish, platform) : this.cost.leftPerDish(dish)
        const overTarget = this.cost.isOverTarget(dish)
        const change = this.costsReady_() && dish.active !== false ? this.cost.costChange(dish) : null
        return {
          changedTip: change ? this.changedTip_(change) : '',
          dish,
          estimateTip: this.estimateTip_(dish),
          cost,
          net,
          vatTip: this.vatTip_(dish.priceWithVat, net),
          profitTip: platform && left != null ? this.platformTip_(dish, platform) : '',
          left,
          profitPct: left != null && net ? formatPct1((left / net) * 100) : null,
          overTarget,
          overTargetTip: overTarget ? this.overTargetTip_(dish) : ''
        }
      })
  })

  /** Plan 919: staff see the dishes by course, name and type only; no price, cost or profit, no write control. */
  protected readonly staffColumns: readonly ListColumn[] = [
    { id: 'name', track: 'minmax(8rem, 2fr)', min: '8rem', phoneMin: '6rem', stay: true },
    { id: 'type', track: '1fr', min: '6rem', fall: 1 }
  ]

  protected readonly staffRows_ = computed(() => {
    const order = this.courseOrder_()
    const rank = (c?: string) => {
      const i = c ? order.indexOf(c) : -1
      return i < 0 ? order.length : i
    }
    return this.dishes_()
      .filter((d) => d.active !== false)
      .sort((a, b) => rank(a.course) - rank(b.course) || a.name.localeCompare(b.name, 'he'))
  })

  constructor() {
    void this.load()
    effect(() => this.watchCosts_())
  }

  /** Plan 884: stores the first cost of a dish that has none, and alerts once for each changed cost. */
  private watchCosts_(): void {
    if (this.isStaff_() || this.isLoading_() || this.loadFailed_() || !this.costsReady_()) return
    const baseline: MenuDish[] = []
    const alerts: MenuCostAlert[] = []
    for (const dish of this.dishes_()) {
      if (dish.active === false) continue
      if (!dish.costSnapshot) {
        const costSnapshot = this.cost.snapshotOf(dish)
        if (costSnapshot && !this.stamped_.has(dish._id)) {
          this.stamped_.add(dish._id)
          baseline.push({ ...dish, costSnapshot })
        }
        continue
      }
      const change = this.cost.costChange(dish)
      const key = `${dish._id}:${change?.costTo}`
      if (change && !this.alerted_.has(key)) {
        this.alerted_.add(key)
        alerts.push({ dishId: dish._id, dishName: dish.name, ...change })
      }
    }
    untracked(() => {
      if (baseline.length) void this.saveBaseline_(baseline)
      for (const alert of alerts) void this.notifications.sendMenuCostAlert(alert)
    })
  }

  /** One save per dish, silently: a failure is logged by the data service and tried again on the next visit. */
  private async saveBaseline_(dishes: MenuDish[]): Promise<void> {
    for (const dish of dishes) {
      try {
        await this.data.updateDish(dish)
      } catch {
        /* nothing to tell the owner: the dish simply has no baseline yet */
      }
    }
  }

  /** Plan 884: the owner accepts the current cost; the row returns to normal. */
  protected async confirmPrice(dish: MenuDish): Promise<void> {
    const costSnapshot = this.cost.snapshotOf(dish)
    if (!costSnapshot) return
    try {
      await this.data.updateDish({ ...dish, costSnapshot })
    } catch {
      this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
    }
  }

  /** ADR 0041: a dish loaded from a file says so in its note; the row is marked until the note is cleared. */
  private estimateTip_({ note }: MenuDish): string {
    return note?.startsWith(this.translation.translate('kitchen_pack_dish_note')) ? note : ''
  }

  /** Plan 884: what moved since the snapshot; the profit part only when both profits are known. */
  private changedTip_(change: MenuDishCostChange): string {
    const priced = change.profitFrom != null && change.profitTo != null
    return this.translation
      .translate(priced ? 'menu_dish_cost_changed_hint' : 'menu_dish_cost_changed_hint_no_price')
      .replace('{{costFrom}}', this.money(change.costFrom))
      .replace('{{costTo}}', this.money(change.costTo))
      .replace('{{profitFrom}}', this.money(change.profitFrom))
      .replace('{{profitTo}}', this.money(change.profitTo))
  }

  protected async load(): Promise<void> {
    this.isLoading_.set(true)
    // Plan 896: the page loads the catalog itself (its route no longer blocks); the cost watch waits for it, so no
    // dish is costed (or its cost stored) from a catalog that has not arrived.
    // Plan 919: staff read the dish names only; the costing catalog is not theirs to load.
    const catalog = this.isStaff_() ? [] : [this.productData_, this.recipeData_, this.dishData_]
    await Promise.all([this.data.load(), ...catalog.map((s) => (s.loadFailed_() ? s.retryLoad() : s.ensureLoaded()))])
    this.isLoading_.set(false)
  }

  protected money(n: number | null): string {
    return n == null ? '—' : formatMoney(n)
  }

  protected courseLabel(key: string | undefined): string {
    return key ? this.translation.translate(key) : ''
  }

  protected toggleType(key: string): void {
    this.courseFilter_.update((set) => {
      const next = new Set(set)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  protected clearFilters(): void {
    this.courseFilter_.set(new Set())
    this.showRemoved_.set(false)
  }

  protected openAdd(): void {
    this.editing_.set(null)
    this.isFormOpen_.set(true)
  }

  protected openEdit(dish: MenuDish): void {
    this.editing_.set(dish)
    this.isFormOpen_.set(true)
  }

  /** Enter or Space on the focused row itself opens the dish (not on a button or link inside it). */
  protected onRowKey(event: Event, dish: MenuDish): void {
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    this.openEdit(dish)
  }

  /** Plan 895: the first recipe among the dish's components, when that recipe still exists; else ''. */
  protected recipeIdOf(dish: MenuDish): string {
    const first = dishComponentsOf(dish).find((c) => c.kind === 'recipe')
    return first && this.kitchen.recipesById_().has(first.id) ? first.id : ''
  }

  protected recipeHref(recipeId: string): string {
    return `/recipe-builder/${recipeId}?returnUrl=${encodeURIComponent('/restaurant-menu')}`
  }

  /** Opens the recipe with Back returning here; a modifier-key click keeps the plain link (new tab). */
  protected openRecipe(event: MouseEvent, recipeId: string): void {
    event.stopPropagation()
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    void this.returnTo.leaveFor(['/recipe-builder', recipeId], { queryParams: { returnUrl: '/restaurant-menu' } })
  }

  protected closeForm(): void {
    this.isFormOpen_.set(false)
  }

  /** Leaving the menu is `active: false`, after a confirmation; cancel changes nothing. */
  protected async remove(dish: MenuDish): Promise<void> {
    const message = this.translation.translate('menu_dish_remove_confirm').replace('{{name}}', dish.name)
    if (!(await this.confirmModal.open(message, { variant: 'danger' }))) return
    await this.setActive(dish, false)
  }

  protected async restore(dish: MenuDish): Promise<void> {
    await this.setActive(dish, true)
  }

  /** The words of a dish whose recipes and products are all gone: by their kind, or «נמחק» for a mix. */
  protected goneKey(dish: MenuDish): string {
    const kinds = new Set(dishComponentsOf(dish).map((c) => c.kind))
    if (kinds.size !== 1) return 'menu_dish_component_gone'
    return kinds.has('recipe') ? 'menu_dish_recipe_gone' : 'menu_dish_product_gone'
  }

  /** Plan 759: the hint of a dish's net price: its VAT amount; '' (no hint) for a dish without a price. */
  /** The over-target chip's tooltip: the dish's food-cost % and the business target. */
  private overTargetTip_(dish: MenuDish): string {
    return this.translation
      .translate('menu_dish_over_target_hint')
      .replace('{{pct}}', formatPct1(this.cost.foodCostPct(dish) ?? 0))
      .replace('{{target}}', formatPct1(this.cost.foodTargetPct()))
  }

  /** Plan 866: the profit cell's tooltip: the platform's commission and the price that keeps the in-room profit. */
  private platformTip_(dish: MenuDish, platform: Platform): string {
    return this.translation
      .translate('menu_platform_profit_tip')
      .replace('{{platform}}', this.translation.translate('delivery_platform_' + platform))
      .replace('{{commission}}', this.money(this.cost.commissionOf(dish, platform)))
      .replace('{{price}}', this.money(this.cost.platformPrice(dish, platform)))
  }

  private vatTip_(gross: number | undefined, net: number | null): string {
    if (this.isPatur_()) return this.translation.translate('restaurant_menu_vat_none')
    if (gross == null || net == null) return ''
    return this.translation
      .translate('restaurant_menu_vat_amount')
      .replace('{{amount}}', formatMoney(roundMoney(gross - net)))
  }

  private async setActive(dish: MenuDish, active: boolean): Promise<void> {
    try {
      await this.data.updateDish({ ...dish, active })
    } catch {
      this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
    }
  }
}
