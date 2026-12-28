import {
  Component,
  inject,
  ChangeDetectionStrategy,
  signal,
  computed,
  effect,
  OnInit,
  OnDestroy,
  WritableSignal
} from '@angular/core'
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { Router, NavigationEnd } from '@angular/router'
import { filter, debounceTime, map, switchMap } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'

import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import type { EntityLoadState } from '@services/base-entity-data.service'
import { HeroFabService } from '@services/hero-fab.service'
import { AiRecipeModalService } from 'src/app/shared/ai-recipe-modal/ai-recipe-modal.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { TranslationService } from '@services/translation.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { UserService } from '@services/user.service'
import { PermissionService } from '@services/permission.service'
import { ModuleService } from '@services/module.service'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { Recipe } from '@models/recipe.model'
import { Product } from '@models/product.model'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { ListSelectionState } from 'src/app/shared/list-selection/list-selection.state'
import { TouchRowSelection } from 'src/app/shared/list-selection/touch-row-selection'
import { ListRowCheckboxComponent } from 'src/app/shared/list-selection/list-row-checkbox.component'
import { SelectionBarComponent } from 'src/app/shared/selection-bar/selection-bar.component'
import { BulkEditableField } from 'src/app/shared/selection-bar/bulk-editable-field.model'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import {
  useListState,
  StringParam,
  NullableStringParam,
  FilterRecordParam,
  StringArrayParam,
  BooleanParam,
  NumberParam
} from 'src/app/core/utils/list-state.util'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { hasUncheckedAllergens, resolveRecipeAllergens } from 'src/app/core/utils/recipe-allergens.util'
import { CellExpandState } from 'src/app/core/utils/cell-expand-state.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { buildFilterOptionCounts, attachFilterCheckedState } from 'src/app/core/utils/filter-category-counts.util'
import { RatingStarsComponent } from 'src/app/shared/rating-stars/rating-stars.component'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import {
  SortField,
  RECIPE_FILTER_CATEGORIES,
  isRecipeDish,
  getAllRecipeLabels,
  categoryDisplayKey,
  filterOptionLabel,
  recipeFilterValues,
  parseDateToStartOfDay,
  parseDateToEndOfDay,
  formatShortDate,
  formatDateTime,
  recipeContainsAllProducts,
  compareRecipes
} from './utils/recipe-book-list.util'
import { RecipeRowActionsService } from './services/recipe-row-actions.service'
import { useListControls, matchesSearch } from 'src/app/core/utils/list-controls.util'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

/** Ingredient-filter typeahead search (plan 301, Milestone 1) — same tuning as ingredient-search.component.ts. */
const INGREDIENT_SEARCH_LIMIT = 25
const INGREDIENT_SEARCH_MIN_LENGTH = 2
const INGREDIENT_SEARCH_DEBOUNCE_MS = 250

@Component({
  selector: 'app-recipe-book-list',
  standalone: true,
  imports: [
    NameFitDirective,
    DateFieldComponent,
    CommonModule,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    ClickOutSideDirective,
    LoaderComponent,
    SearchComboboxComponent,
    ListShellComponent,
    ListRowCheckboxComponent,
    SelectionBarComponent,
    EmptyStateComponent,
    RatingStarsComponent,
    RowActionsMenuComponent,
    ...COLUMN_CAROUSEL,
    InputClearComponent,
    TooltipDirective
  ],
  providers: [RecipeRowActionsService],
  templateUrl: './recipe-book-list.component.html',
  styleUrl: './recipe-book-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RecipeBookListComponent implements OnInit, OnDestroy {
  /**
   * Declared columns (plans 746, 747): they fall into the switching column rating → labels → allergens → cost →
   * type. Only the name and the actions stay. A one-line column's `min` is its content plus the cell padding.
   */
  private readonly allColumns_: readonly ListColumn[] = [
    { id: 'name', track: '2fr', min: '12rem', phoneMin: '8rem', stay: true },
    { id: 'type', track: '1fr', min: '5rem' },
    { id: 'labels', track: '1fr', min: '7rem', fall: 2 },
    { id: 'allergens', track: '0.8fr', min: '6rem', fall: 3 },
    { id: 'rating', track: '0.7fr', min: '8.5rem', fall: 1 },
    { id: 'cost', track: '0.85fr', min: '6rem', fall: 4 },
    { id: 'actions', track: '80px', min: '80px', phoneTrack: '40px', phoneMin: '40px', stay: true },
    { id: 'select', track: 'auto', min: '1.75rem', phoneTrack: '28px', phoneMin: '28px', hideOnTouchPhone: true }
  ]

  // 1. INJECTED
  protected readonly kitchenState = inject(KitchenStateService)
  private readonly productData = inject(ProductDataService)
  private readonly recipeData = inject(RecipeDataService)
  private readonly dishData = inject(DishDataService)
  private readonly router = inject(Router)
  private readonly recipeCostService = inject(RecipeCostService)
  private readonly translationService = inject(TranslationService)
  private readonly metadataRegistry = inject(MetadataRegistryService)
  private readonly userService = inject(UserService)
  private readonly permission = inject(PermissionService)
  /** Plan 917 (ADR 0038): a staff user is never sent prices, so the recipe book has no cost column for him. */
  protected readonly hideCost_ = computed(() => this.permission.isStaff_())
  protected readonly columns_ = computed<readonly ListColumn[]>(() =>
    this.hideCost_() ? this.allColumns_.filter((c) => c.id !== 'cost') : this.allColumns_
  )
  private readonly moduleService = inject(ModuleService)
  private readonly heroFab = inject(HeroFabService)
  private readonly aiRecipeModal = inject(AiRecipeModalService)
  protected readonly rowActions = inject(RecipeRowActionsService)

  // 4. SIGNALS & CONSTANTS
  protected readonly isLoggedIn = this.userService.isLoggedIn
  /** Plan 841: the menu-import entry shows only for a business with the AI creation module. */
  protected readonly canImportMenu = computed(() => this.moduleService.has('ai_create'))
  /** Staff may delete only the recipes and dishes they created (plan 428). */
  protected readonly canDelete_ = (recipe: Recipe): boolean =>
    this.permission.can('delete', { type: recipe.recipeType === 'dish' ? 'dishes' : 'recipes', doc: recipe })
  protected readonly isAdmin_ = this.userService.isAdmin_
  protected activeFilters_ = signal<Record<string, string[]>>({})
  protected searchQuery_ = signal<string>('')
  protected sortBy_ = signal<SortField | null>(null)
  protected sortOrder_ = signal<'asc' | 'desc'>('asc')
  protected readonly listControls = useListControls<SortField>({
    search: this.searchQuery_,
    sortBy: this.sortBy_,
    sortOrder: this.sortOrder_
  })
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void
  protected dateFrom_ = signal<string | null>(null)
  protected dateTo_ = signal<string | null>(null)
  protected shouldShowFavoritesOnly_ = signal<boolean>(false)
  /** When true: show items in range by creation OR by update. When false: by creation only. */
  protected isDateIncludeByUpdated_ = signal<boolean>(false)
  protected ingredientSearchQuery_ = signal<string>('')
  protected readonly productLabel_ = (product: Product): string => product.nameHebrew
  protected readonly productKey_ = (product: Product): string => product._id
  protected selectedProductIds_ = signal<string[]>([])
  /** Set to false to show the "date added" column again. */
  protected shouldHideDateColumn_ = signal(true)

  /** Filter-category open state (plan 345): all collapsed on mobile (≤1023px). On desktop every
   *  group starts expanded except 'Date', which the mockup doesn't show — it stays collapsed so it
   *  doesn't dominate the panel above the categories the design leads with. */
  protected readonly filterCategories = useCollapsibleCategories({ desktopCollapsed: ['Date'] })
  protected readonly allergenExpand = new CellExpandState()
  protected readonly labelsExpand = new CellExpandState()
  protected selection = new ListSelectionState()
  protected touchSelect = new TouchRowSelection({ selection: this.selection, historyKey: 'recipeSelection' })

  // Pagination (plan 304 M3) — this list has no virtualisation-compatible row/cell markup
  // (shared .c-list-row engine class uses `display: contents` so its cells flow directly
  // into the table-body grid; cdk-virtual-scroll's item wrapper would break that column
  // alignment across every list page using the same shared class). Slicing displayRows_()
  // to a page gets the same DOM-size win — fewer rendered grid cells — without touching
  // the shared engine CSS at all.
  protected readonly PAGE_SIZE = 50
  protected readonly currentPage_ = signal(1)

  /** Pure helpers the template calls directly (plan 399 utils). */
  protected readonly isRecipeDish = isRecipeDish
  protected readonly formatAddedAt = formatShortDate
  protected readonly formatUpdatedAtWithTime = formatDateTime

  // 5. COMPUTED
  protected readonly currentUserId_ = computed(() => this.userService.user_()?._id ?? null)

  protected editableFields_ = computed<BulkEditableField[]>(() => [
    {
      key: 'labels',
      label: 'labels',
      options: this.metadataRegistry.allLabels_().map((l) => ({ value: l.key, label: l.key })),
      multi: true
    },
    {
      key: 'recipeType',
      label: 'recipe_type',
      options: [
        { value: 'dish', label: 'dish' },
        { value: 'preparation', label: 'preparation' }
      ],
      multi: false
    }
  ])

  private courseKeys_ = computed(() => new Set(this.metadataRegistry.courses_().map((c) => c.key)))

  // Catalog-only pass — recomputes when the recipe list changes, NOT on every
  // filter-checkbox toggle (see filter-category-counts.util.ts).
  private filterOptionCounts_ = computed(() => {
    const recipes = this.kitchenState.recipes_()
    const courseKeys = this.courseKeys_()
    const counts = buildFilterOptionCounts(recipes, (recipe, bump) => {
      const allergens = this.getRecipeAllergens(recipe)
      RECIPE_FILTER_CATEGORIES.forEach((category) =>
        recipeFilterValues(recipe, category, allergens, courseKeys).forEach((value) => bump(category, value))
      )
    })

    // Always show both Approved options (כן/לא), even at 0, so the sidebar can show
    // selected state when filtering by URL.
    if (!counts['Approved']) counts['Approved'] = new Map()
    if (!counts['Approved'].has('true')) counts['Approved'].set('true', 0)
    if (!counts['Approved'].has('false')) counts['Approved'].set('false', 0)

    return counts
  })

  // Filters-only pass — cheap, bounded by option count, not catalog size.
  protected filterCategories_ = computed(() =>
    attachFilterCheckedState(
      this.filterOptionCounts_(),
      this.activeFilters_(),
      categoryDisplayKey,
      filterOptionLabel,
      (name, value) => (name === 'Labels' && value !== 'no_label' ? this.getLabelColor(value) : null)
    )
  )

  /**
   * Server-side prefix search (plan 301, Milestone 1) — debounced + cancels stale
   * in-flight requests via switchMap. Replaces filtering the full in-memory
   * kitchenState.products_() on every keystroke, which got slow once a catalog
   * reached 1,000+ docs (same fix as ingredient-search.component.ts).
   */
  private ingredientSearchResults_ = toSignal(
    toObservable(this.ingredientSearchQuery_).pipe(
      map((q) => (q ?? '').trim()),
      debounceTime(INGREDIENT_SEARCH_DEBOUNCE_MS),
      switchMap((raw): Promise<Product[]> =>
        raw.length < INGREDIENT_SEARCH_MIN_LENGTH
          ? Promise.resolve([])
          : this.productData.searchProducts(raw, INGREDIENT_SEARCH_LIMIT)
      )
    ),
    { initialValue: [] as Product[] }
  )

  // Exclude already-selected products — layered as its own computed() so it re-runs on
  // selectedProductIds_() changes without triggering a new network search.
  protected filteredProductsForIngredientSearch_ = computed(() => {
    if (this.ingredientSearchQuery_().trim().length < INGREDIENT_SEARCH_MIN_LENGTH) return []
    const selected = new Set(this.selectedProductIds_())
    return this.ingredientSearchResults_().filter((p) => !selected.has(p._id))
  })

  protected filteredRecipes_ = computed(() => {
    let recipes = this.kitchenState.recipes_()
    const filters = this.activeFilters_()
    const search = this.searchQuery_().trim()
    const sortBy = this.sortBy_()
    const sortOrder = this.sortOrder_()
    const selectedIds = this.selectedProductIds_()

    if (Object.keys(filters).length > 0) {
      recipes = recipes.filter((recipe) => {
        return Object.entries(filters).every(([category, selectedValues]) => {
          if (category === 'Allergens') {
            // "Do not include allergens": show only recipes that have NONE of the selected allergens
            // (ADR 0041: a recipe whose allergens nobody checked is never shown as free of them).
            const allergens = this.getRecipeAllergens(recipe)
            return selectedValues.every((v) => !allergens.includes(v)) && !this.isAllergensUnchecked_(recipe)
          }
          const recipeValues = recipeFilterValues(recipe, category, [], this.courseKeys_())
          return selectedValues.some((v) => recipeValues.includes(v))
        })
      })
    }

    if (selectedIds.length > 0) {
      const recipesById = this.kitchenState.recipesById_()
      recipes = recipes.filter((r) => recipeContainsAllProducts(r, selectedIds, recipesById))
    }

    if (search) {
      recipes = recipes.filter((r) => matchesSearch(search, r.nameHebrew))
    }

    const dateFrom = this.dateFrom_()
    const dateTo = this.dateTo_()
    const includeByUpdated = this.isDateIncludeByUpdated_()
    if (dateFrom != null || dateTo != null) {
      const fromMs = dateFrom != null ? parseDateToStartOfDay(dateFrom) : null
      const toMs = dateTo != null ? parseDateToEndOfDay(dateTo) : null
      recipes = recipes.filter((recipe) => {
        const inRange = (ts: number) => {
          if (fromMs != null && ts < fromMs) return false
          if (toMs != null && ts > toMs) return false
          return true
        }
        const createdInRange = inRange(recipe.createdAt ?? 0)
        const updatedInRange = includeByUpdated && inRange(recipe.updatedAt ?? 0)
        return createdInRange || updatedInRange
      })
    }

    if (this.shouldShowFavoritesOnly_()) {
      const uid = this.currentUserId_()
      recipes = uid ? recipes.filter((r) => r.favorite === true) : []
    }

    if (sortBy) {
      const isAsc = sortOrder === 'asc'
      const deps = {
        translate: (key: string) => this.translationService.translate(key),
        cost: (r: Recipe) => this.getRecipeCost(r),
        allergens: (r: Recipe) => this.getRecipeAllergens(r)
      }
      recipes = [...recipes].sort((a, b) => {
        const cmp = compareRecipes(a, b, sortBy, deps)
        return isAsc ? cmp : -cmp
      })
    }

    return recipes
  })

  /** Visible recipe IDs for header select-all. */
  protected filteredRecipeIds_ = computed(() =>
    this.filteredRecipes_()
      .map((r) => r._id ?? '')
      .filter(Boolean)
  )

  /**
   * Precomputed per-row values (plan 303 M2). getAllRecipeLabels/getRecipeAllergens/getRecipeCost
   * are cheap after the M1 Map lookups, but the template still called them 2-3x per row on every
   * change-detection pass (every click/keystroke/scroll). This derives each row's display values
   * once per data change instead, so the template just reads plain properties.
   */
  protected readonly displayRows_ = computed(() =>
    this.filteredRecipes_().map((recipe) => ({
      recipe,
      labels: getAllRecipeLabels(recipe),
      allergens: this.getRecipeAllergens(recipe),
      isAllergensUnchecked: this.isAllergensUnchecked_(recipe),
      cost: this.getRecipeCost(recipe)
    }))
  )

  protected readonly totalPages_ = computed(() => Math.max(1, Math.ceil(this.displayRows_().length / this.PAGE_SIZE)))
  /** Clamped so an out-of-range page (e.g. after a filter shrinks the result set) self-corrects. */
  protected readonly displayPage_ = computed(() => Math.min(this.currentPage_(), this.totalPages_()))
  protected readonly pagedRows_ = computed(() => {
    const start = (this.displayPage_() - 1) * this.PAGE_SIZE
    return this.displayRows_().slice(start, start + this.PAGE_SIZE)
  })
  protected readonly pageIndicatorText_ = computed(() =>
    this.translationService
      .translate('page_indicator')
      .replace('{n}', String(this.displayPage_()))
      .replace('{m}', String(this.totalPages_()))
  )

  protected isEmptyList_ = computed(() => this.kitchenState.recipes_().length === 0)

  /** The list holds recipes and dishes costed from products, so it is ready only when all three loads worked (plan 779). */
  protected readonly loadState = computed<EntityLoadState>(() => {
    const states = [this.productData.loadState_(), this.recipeData.loadState_(), this.dishData.loadState_()]
    return (['failed', 'loading', 'idle'] as const).find((state) => states.includes(state)) ?? 'ready'
  })

  protected onRetry(): void {
    void this.recipeData.retryLoad()
    void this.dishData.retryLoad()
  }

  protected hasActiveFilters_ = computed(
    () =>
      Object.values(this.activeFilters_()).some((arr) => arr.length > 0) ||
      this.dateFrom_() != null ||
      this.dateTo_() != null ||
      this.shouldShowFavoritesOnly_() ||
      this.selectedProductIds_().length > 0
  )

  constructor() {
    // plan 896: the page loads its own data (the route no longer blocks); rows wait for all three loads
    void Promise.all([this.productData.ensureLoaded(), this.recipeData.ensureLoaded(), this.dishData.ensureLoaded()])
    const panel = useResponsivePanelState('recipe-book')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel

    useListState('recipe-book', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'sort', signal: this.sortBy_, serializer: NullableStringParam },
      { urlParam: 'order', signal: this.sortOrder_, serializer: StringParam },
      { urlParam: 'filters', signal: this.activeFilters_, serializer: FilterRecordParam },
      { urlParam: 'ingredients', signal: this.selectedProductIds_, serializer: StringArrayParam },
      { urlParam: 'dateFrom', signal: this.dateFrom_, serializer: NullableStringParam },
      { urlParam: 'dateTo', signal: this.dateTo_, serializer: NullableStringParam },
      { urlParam: 'dateByUpdated', signal: this.isDateIncludeByUpdated_, serializer: BooleanParam },
      { urlParam: 'favorites', signal: this.shouldShowFavoritesOnly_, serializer: BooleanParam },
      { urlParam: 'page', signal: this.currentPage_, serializer: NumberParam }
    ])

    // Open any filter category that gains a selected value (e.g. when opened via URL like
    // ?filters=Approved:false) — categories start collapsed on mobile and Date starts collapsed
    // on desktop (plan 345). Only newly-active names are opened, so a category the user
    // collapses again stays closed while they keep filtering elsewhere.
    let prevActive = new Set<string>()
    effect(() => {
      const filters = this.activeFilters_()
      const active = new Set(Object.keys(filters).filter((name) => (filters[name]?.length ?? 0) > 0))
      if (this.dateFrom_() != null || this.dateTo_() != null) active.add('Date')
      active.forEach((name) => {
        if (!prevActive.has(name)) this.filterCategories.expandIfActive(name, true)
      })
      prevActive = active
    })

    // Pagination (plan 304 M3): jump back to page 1 whenever the filtered/sorted result
    // set changes, so a search/filter doesn't strand the user on a now-irrelevant page.
    // Skips its first run so a page restored from the URL/session (e.g. navigating back
    // from a recipe) isn't immediately stomped back to 1.
    let skipFirstPageReset = true
    effect(() => {
      this.filteredRecipeIds_()
      if (skipFirstPageReset) {
        skipFirstPageReset = false
        return
      }
      this.currentPage_.set(1)
    })

    // Reset expanded allergen/labels cells when user lands on recipe-book list (e.g. navigates back).
    const events = this.router.events
    if (events) {
      events
        .pipe(
          filter((e): e is NavigationEnd => e instanceof NavigationEnd),
          takeUntilDestroyed()
        )
        .subscribe(() => {
          if (this.router.url.includes('recipe-book')) this.resetExpandedCells()
        })
    }
  }

  ngOnInit(): void {
    this.heroFab.setPageActions(
      [
        {
          labelKey: 'add_recipe_ai',
          icon: 'sparkles',
          module: 'ai_create',
          run: () => {
            void this.aiRecipeModal.open()
          }
        }
      ],
      'replace'
    )
  }

  ngOnDestroy(): void {
    this.heroFab.clearPageActions()
  }

  // 6. METHODS — Read
  /** Resolves label color by registry key, or by display text (e.g. Hebrew) when recipe stores translated value. */
  protected getLabelColor(keyOrDisplay: string): string {
    const byKey = this.metadataRegistry.getLabelColor(keyOrDisplay)
    if (byKey !== '#78716C') return byKey
    const byDisplay = this.metadataRegistry
      .allLabels_()
      .find((def) => this.translationService.translate(def.key) === keyOrDisplay)
    return byDisplay?.color ?? byKey
  }

  private isAllergensUnchecked_(recipe: Recipe): boolean {
    return hasUncheckedAllergens(
      recipe.ingredients,
      this.kitchenState.recipesById_(),
      this.kitchenState.productsById_()
    )
  }

  protected getRecipeAllergens(recipe: Recipe): string[] {
    return resolveRecipeAllergens(recipe, this.kitchenState.recipesById_(), this.kitchenState.productsById_())
  }

  protected getRecipeCost(recipe: Recipe): number {
    return this.recipeCostService.computeRecipeCost(recipe)
  }

  protected getRecipeYieldDescription(recipe: Recipe): string {
    const amount = recipe.yieldAmount ?? 1
    const unit = recipe.yieldUnit ? this.translationService.translate(recipe.yieldUnit) : ''
    return `${amount} ${unit}`.trim() || String(amount)
  }

  protected isFavoritedByCurrentUser_(recipe: Recipe): boolean {
    // Each user has their own copy, so the mark on it is theirs alone (plan 407).
    return !!this.currentUserId_() && recipe.favorite === true
  }

  protected getSelectedProducts(): Product[] {
    const ids = this.selectedProductIds_()
    return this.kitchenState.products_().filter((p) => ids.includes(p._id))
  }

  protected selectedCountInCategory(category: { options: { checked_: boolean }[] }): number {
    return category.options.filter((o) => o.checked_).length
  }

  // Delete
  protected async onBulkDeleteSelected(ids: string[]): Promise<void> {
    if (await this.rowActions.bulkDelete(ids)) this.selection.clear()
  }

  // UI handlers — navigation
  protected onAddRecipe(): void {
    this.router.navigate(['/recipe-builder'])
  }

  protected onImportMenu(): void {
    void this.router.navigate(['/recipe-book/import'])
  }

  protected onEditRecipe(recipe: Recipe): void {
    // Staff open someone else's recipe or dish in Cook View only (plan 476).
    if (this.permission.isReadOnlyRecipe(recipe)) {
      this.onCookRecipe(recipe)
      return
    }
    this.router.navigate(['/recipe-builder', recipe._id])
  }

  protected onCookRecipe(recipe: Recipe): void {
    this.router.navigate(['/cook', recipe._id])
  }

  protected onRowClick(recipe: Recipe, event: MouseEvent): void {
    if (this.touchSelect.consumeClick()) return
    const el = event.target as HTMLElement
    if (
      el.closest('button') ||
      el.closest('a') ||
      el.closest('.cost-cell-wrap') ||
      el.closest('.allergen-btn-wrapper') ||
      el.closest('.labels-btn-wrapper') ||
      el.closest('app-list-row-checkbox')
    )
      return
    if (this.selection.selectionMode()) {
      this.selection.toggle(recipe._id ?? '')
      return
    }
    if (this.isLoggedIn()) {
      this.onEditRecipe(recipe)
    } else {
      this.onCookRecipe(recipe)
    }
  }

  // UI handlers — sort, filters, search, panel, paging
  protected setSort(field: SortField): void {
    this.listControls.setSort(field)
  }

  /** Set sort to date (newest first). */
  protected setSortDateNewestFirst(): void {
    this.sortBy_.set('dateAdded')
    this.sortOrder_.set('desc')
  }

  /** Set sort to date (oldest first). */
  protected setSortDateOldestFirst(): void {
    this.sortBy_.set('dateAdded')
    this.sortOrder_.set('asc')
  }

  protected toggleFilter(categoryName: string, optionValue: string): void {
    this.activeFilters_.update((prev) => {
      const current = { ...prev }
      const values = current[categoryName] || []
      if (values.includes(optionValue)) {
        current[categoryName] = values.filter((v) => v !== optionValue)
        if (current[categoryName].length === 0) delete current[categoryName]
      } else {
        current[categoryName] = [...values, optionValue]
      }
      return current
    })
  }

  protected clearAllFilters(): void {
    this.listControls.clearAll(
      () => this.activeFilters_.set({}),
      () => this.dateFrom_.set(null),
      () => this.dateTo_.set(null),
      () => this.isDateIncludeByUpdated_.set(false),
      () => this.shouldShowFavoritesOnly_.set(false),
      () => this.selectedProductIds_.set([])
    )
  }

  protected toggleFilterCategory(name: string): void {
    this.filterCategories.toggle(name)
  }

  protected isCategoryExpanded(name: string): boolean {
    return this.filterCategories.isExpanded(name)
  }

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  protected addIngredientProduct(product: Product): void {
    if (this.selectedProductIds_().includes(product._id)) return
    this.selectedProductIds_.update((ids) => [...ids, product._id])
    this.ingredientSearchQuery_.set('')
  }

  protected removeIngredientProduct(productId: string): void {
    this.selectedProductIds_.update((ids) => ids.filter((id) => id !== productId))
  }

  protected clearIngredientProducts(): void {
    this.selectedProductIds_.set([])
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }

  protected goToPrevPage(): void {
    this.currentPage_.update((p) => Math.max(1, p - 1))
  }

  protected goToNextPage(): void {
    this.currentPage_.update((p) => Math.min(this.totalPages_(), p + 1))
  }

  // UI handlers — expanded chip cells
  /**
   * Close allergen chips view on outside click — guard header column clicks. A press on another row's chip (every
   * other row reports it as "outside") leaves that row to its own toggle, so a second press on an open chip closes it.
   */
  protected closeAllergenView(clickTarget?: EventTarget | null): void {
    const el = clickTarget instanceof HTMLElement ? clickTarget : null
    if (el?.closest('.table-header .col-allergens')) return
    this.allergenExpand.closeAllExcept(el?.closest<HTMLElement>('.allergen-btn-wrapper')?.dataset['rowId'])
  }

  /** Close labels chips view on outside click — guard header column clicks; same row rule as the allergens. */
  protected closeLabelsView(clickTarget?: EventTarget | null): void {
    const el = clickTarget instanceof HTMLElement ? clickTarget : null
    if (el?.closest('.table-header .col-labels')) return
    this.labelsExpand.closeAllExcept(el?.closest<HTMLElement>('.labels-btn-wrapper')?.dataset['rowId'])
  }

  private resetExpandedCells(): void {
    this.allergenExpand.reset()
    this.labelsExpand.reset()
  }
}
