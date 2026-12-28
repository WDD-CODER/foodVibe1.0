import type { HeroFabAction } from '@services/hero-fab.service'
import {
  Component,
  inject,
  ChangeDetectionStrategy,
  signal,
  computed,
  effect,
  OnInit,
  OnDestroy,
  WritableSignal,
  viewChild
} from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'

import { KitchenStateService } from '@services/kitchen-state.service'
import { EquipmentDataService } from '@services/equipment-data.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { BulkEditableField } from 'src/app/shared/selection-bar/bulk-editable-field.model'
import { UserMsgService } from '@services/user-msg.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { Product } from '@models/product.model'
import { UnitRegistryService } from '@services/unit-registry.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { MasterPushService } from '@services/master-push.service'
import { UserService } from '@services/user.service'
import { PermissionService } from '@services/permission.service'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { HeroFabService } from '@services/hero-fab.service'
import { ListSelectionState } from 'src/app/shared/list-selection/list-selection.state'
import { TouchRowSelection } from 'src/app/shared/list-selection/touch-row-selection'
import { ListRowCheckboxComponent } from 'src/app/shared/list-selection/list-row-checkbox.component'
import { SelectionBarComponent } from 'src/app/shared/selection-bar/selection-bar.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import {
  useListState,
  StringParam,
  NullableStringParam,
  FilterRecordParam,
  BooleanParam,
  NumberParam
} from 'src/app/core/utils/list-state.util'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { getPricePerUnit } from 'src/app/core/utils/product-price.util'
import { optionRateInBase } from '@utils/purchase-option-rate.util'
import {
  getProductValidationStatus,
  getProductStatusFields,
  isProductUnpriced,
  VALIDATION_FIELD_ICONS,
  ProductValidationStatus
} from 'src/app/core/utils/product-validation.util'
import { getEffectivePrice, getSupplierIds } from '@utils/product-source.util'
import { purchaseOptionFor } from '@schemas/units/to-base'
import { buildFilterOptionCounts, attachFilterCheckedState } from '@utils/filter-category-counts.util'
import { NutritionBadgeComponent } from 'src/app/shared/nutrition-badge/nutrition-badge.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { AiProductModalService } from 'src/app/shared/ai-product-modal/ai-product-modal.service'
import { SourceFileService } from '@services/source-file.service'
import { resolveDraftMetadata, registerDraftMetadata } from '../../services/ai-draft-metadata.util'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'
import { QuickEditProductPanelComponent } from 'src/app/shared/quick-edit-product-panel/quick-edit-product-panel.component'
import { QuickEditProductModalService } from '@services/quick-edit-product-modal.service'
import { useIsDesktop } from 'src/app/core/utils/desktop-detection.util'
import { useListControls, matchesSearch } from 'src/app/core/utils/list-controls.util'
import { findProductByName, isProductNameTaken } from 'src/app/core/utils/product-name-error.util'

export type SortField = 'name' | 'category' | 'allergens' | 'supplier' | 'date'
type ProductBulkField = 'categories' | 'supplierIds_' | 'allergens' | 'baseUnit'

@Component({
  selector: 'app-inventory-product-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    ClickOutSideDirective,
    LoaderComponent,
    ListShellComponent,
    ListRowCheckboxComponent,
    SelectionBarComponent,
    EmptyStateComponent,
    NutritionBadgeComponent,
    TooltipDirective,
    RowActionsMenuComponent,
    ...COLUMN_CAROUSEL,
    InputClearComponent,
    NameFitDirective,
    QuickEditProductPanelComponent
  ],
  templateUrl: './inventory-product-list.component.html',
  styleUrl: './inventory-product-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InventoryProductListComponent implements OnInit, OnDestroy {
  /**
   * Declared columns (plan 745): the list container measures its width and drops columns into the switching
   * column in `fall` order — unit → supplier → allergens → category, then the price (plan 747). Only the name and
   * the actions always stay. A one-line column's `min` is its content plus the cell padding.
   */
  private readonly allColumns_: readonly ListColumn[] = [
    { id: 'name', track: '2fr', min: '12rem', phoneMin: '8rem', stay: true },
    { id: 'category', track: '1fr', min: '7rem', fall: 4 },
    { id: 'allergens', track: '1fr', min: '7rem', fall: 3 },
    { id: 'supplier', track: '1fr', min: '8rem', fall: 2 },
    { id: 'unit', track: '0.8fr', min: '4.5rem', fall: 1 },
    { id: 'price', track: '0.8fr', min: '6rem' },
    { id: 'actions', track: '80px', min: '80px', phoneTrack: '40px', phoneMin: '40px', stay: true },
    { id: 'select', track: 'auto', min: '1.75rem', phoneTrack: '28px', phoneMin: '28px', hideOnTouchPhone: true }
  ]

  protected readonly kitchenStateService = inject(KitchenStateService)
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly heroFab = inject(HeroFabService)
  private readonly translationService = inject(TranslationService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly masterPush_ = inject(MasterPushService)
  private readonly equipmentData = inject(EquipmentDataService)
  private readonly userMsg = inject(UserMsgService)
  protected readonly unitRegistry = inject(UnitRegistryService)
  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  private readonly permission = inject(PermissionService)
  /** Plan 917 (ADR 0038): a staff user is never sent prices, so he gets no price column and no "unpriced" flags. */
  protected readonly hidePrices_ = computed(() => this.permission.isStaff_())
  protected readonly columns_ = computed<readonly ListColumn[]>(() =>
    this.hidePrices_() ? this.allColumns_.filter((c) => c.id !== 'price') : this.allColumns_
  )
  /** Staff may delete only the products they created (plan 428). */
  protected readonly canDelete_ = (product: Product): boolean =>
    this.permission.can('delete', { type: 'products', doc: product })
  private readonly translate_ = (key: string): string => this.translationService.translate(key)
  /** Plan 903: why the row's pencil cannot be used, or null while it can. */
  protected readonly editWhy_ = (product: Product): string | null => {
    if (!this.isLoggedIn()) return this.translate_('sign_in_to_use')
    return this.permission.can('edit', { type: 'products', doc: product })
      ? null
      : this.translate_('why_product_edit_own_only')
  }
  /** Plan 903: why the row's trash cannot be used, or null while it can. */
  protected readonly deleteWhy_ = (product: Product): string | null => {
    if (!this.isLoggedIn()) return this.translate_('sign_in_to_use')
    return this.canDelete_(product) ? null : this.translate_('why_product_delete_own_only')
  }
  /** Plan 903: from the shared desktop width the pencil opens the quick edit in place. */
  protected readonly isDesktop_ = useIsDesktop()
  /** The product whose quick edit is open under its row (desktop only). */
  protected readonly quickEditId_ = signal<string | null>(null)
  private readonly quickEditPanel_ = viewChild<QuickEditProductPanelComponent>('quickEditPanel')
  private readonly quickEditModal_ = inject(QuickEditProductModalService)
  /** The pencil that opened the quick edit: the focus goes back to it when the edit closes. */
  private quickEditTrigger_: HTMLElement | null = null
  private readonly metadataRegistry = inject(MetadataRegistryService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly aiProductModal_ = inject(AiProductModalService)
  private readonly sourceFiles_ = inject(SourceFileService)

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
  /** Filter-category open state: all collapsed on mobile (≤1023px), all expanded on desktop (plan 345). */
  protected readonly filterCategories = useCollapsibleCategories()
  protected allergenPopoverProductId_ = signal<string | null>(null)
  protected isAllergenAllExpanded_ = signal<boolean>(false)
  protected isLowStockOnly_ = signal<boolean>(false)
  protected shouldShowInvalidOnly_ = signal<boolean>(false)
  protected shouldShowIncompleteOnly_ = signal<boolean>(false)
  protected shouldShowUnpricedOnly_ = signal<boolean>(false)
  protected nutritionFilter_ = signal<'all' | 'has' | 'missing'>('all')
  protected deletingId_ = signal<string | null>(null)
  protected selection = new ListSelectionState()
  protected touchSelect = new TouchRowSelection({ selection: this.selection, historyKey: 'productSelection' })

  protected editableFields_ = computed<BulkEditableField[]>(() => [
    {
      key: 'categories',
      label: 'category',
      options: this.metadataRegistry.allCategories_().map((c) => ({ value: c, label: c })),
      multi: true
    },
    {
      key: 'supplierIds_',
      label: 'supplier',
      options: this.kitchenStateService.suppliers_().map((s) => ({ value: s._id, label: s.nameHebrew })),
      multi: true
    },
    {
      key: 'allergens',
      label: 'allergens',
      options: this.metadataRegistry.allAllergens_().map((a) => ({ value: a, label: a })),
      multi: true
    },
    {
      key: 'baseUnit',
      label: 'unit',
      options: this.unitRegistry.allUnitKeys_().map((u) => ({ value: u, label: u })),
      multi: false
    }
  ])

  constructor() {
    const panel = useResponsivePanelState('inventory')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel

    useListState('inventory', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'sort', signal: this.sortBy_, serializer: NullableStringParam },
      { urlParam: 'order', signal: this.sortOrder_, serializer: StringParam },
      { urlParam: 'filters', signal: this.activeFilters_, serializer: FilterRecordParam },
      { urlParam: 'lowStock', signal: this.isLowStockOnly_, serializer: BooleanParam },
      { urlParam: 'unpriced', signal: this.shouldShowUnpricedOnly_, serializer: BooleanParam },
      { urlParam: 'nutrition', signal: this.nutritionFilter_, serializer: StringParam },
      { urlParam: 'page', signal: this.currentPage_, serializer: NumberParam }
    ])

    // Open any category that gains a selected value (e.g. restored from the URL), so the
    // active filter is visible even on mobile where categories start collapsed.
    let prevActive = new Set<string>()
    effect(() => {
      const filters = this.activeFilters_()
      const active = new Set(Object.keys(filters).filter((name) => (filters[name]?.length ?? 0) > 0))
      active.forEach((name) => {
        if (!prevActive.has(name)) this.filterCategories.expandIfActive(name, true)
      })
      prevActive = active
    })

    // Pagination (plan 304 M3): jump back to page 1 whenever the filtered/sorted result
    // set changes, so a search/filter doesn't strand the user on a now-irrelevant page.
    // Skips its first run so a page restored from the URL/session (e.g. navigating back
    // from a product) isn't immediately stomped back to 1.
    let skipFirstPageReset = true
    effect(() => {
      this.filteredProductIds_()
      if (skipFirstPageReset) {
        skipFirstPageReset = false
        return
      }
      this.currentPage_.set(1)
    })
  }

  ngOnInit(): void {
    const actions: HeroFabAction[] = [
      { labelKey: 'add_product', icon: 'plus', run: () => this.router.navigate(['/inventory/add']) },
      { labelKey: 'ai_product_create_new', icon: 'sparkles', run: () => this.openAiCreateModal(), module: 'ai_create' }
    ]
    // Plan 432: prices are money, so the price-list import is the owner's only.
    if (this.permission.can('editMoney', { type: 'products' })) {
      actions.push({
        labelKey: 'import_products',
        icon: 'clipboard-list',
        run: () => this.router.navigate(['/inventory/import'])
      })
      // Plan 849: the same people can bring their own CSV or Excel file.
      actions.push({
        labelKey: 'file_import_open',
        icon: 'clipboard-list',
        run: () => this.router.navigate(['/inventory/import-file'])
      })
    }
    this.heroFab.setPageActions(actions, 'replace')
  }

  private openAiCreateModal(): void {
    this.aiProductModal_.open('create', undefined, async (draft, photo) => {
      const { categories, allergens } = await resolveDraftMetadata(draft, this.metadataRegistry)
      const payload = {
        nameHebrew: draft.nameHebrew,
        baseUnit: draft.baseUnit,
        categories,
        allergens,
        yieldFactor: draft.yieldFactor,
        minStockLevel: draft.minStockLevel,
        expiryDaysDefault: draft.expiryDaysDefault,
        // purchaseOptions deliberately omitted: AI unit symbols don't map to UnitRegistry keys
        purchaseOptions: [],
        sources: []
      }
      // Plan 485: one product per name - a taken name is refused with a clear message.
      if (findProductByName(this.productData_.allProducts_(), draft.nameHebrew)) {
        this.userMsg.onSetErrorMsg(this.translationService.translate('product_duplicate_name_error'))
        return
      }
      // Plan 885: the photo is kept right before the save; a failure saves the product without it.
      const sourceFileId = photo ? await this.sourceFiles_.upload(photo, 'product-photo') : null
      let created: Product
      try {
        created = await this.productData_.addProduct({ ...payload, ...(sourceFileId && { sourceFileId }) })
      } catch (err) {
        if (!isProductNameTaken(err)) throw err
        this.userMsg.onSetErrorMsg(this.translationService.translate('product_duplicate_name_error'))
        return
      }
      // Confirming the AI create IS the save — only now do the values enter Metadata.
      await registerDraftMetadata({ categories, allergens }, this.metadataRegistry)
      void this.router.navigate(['/inventory/edit', created._id])
    })
  }

  ngOnDestroy(): void {
    this.heroFab.clearPageActions()
  }

  // LISTING
  // Catalog-only pass — recomputes when the product list changes, NOT on every
  // filter-checkbox toggle (see filter-category-counts.util.ts).
  private filterOptionCounts_ = computed(() => {
    const products = this.kitchenStateService.products_()
    return buildFilterOptionCounts(products, (product, bump) => {
      product.allergens?.forEach((a) => bump('Allergens', a))
      ;(product.categories ?? []).forEach((cat) => bump('Category', cat))
      getSupplierIds(product).forEach((id) => bump('Supplier', id))
    })
  })

  // Filters-only pass — cheap, bounded by option count, not catalog size.
  protected filterCategories_ = computed(() =>
    attachFilterCheckedState(
      this.filterOptionCounts_(),
      this.activeFilters_(),
      (name) => this.categoryDisplayKey(name),
      (name, value) => (name === 'Supplier' ? this.getSupplierName(value) : value)
    )
  )

  protected categoryDisplayKey(internalName: string): string {
    const map: Record<string, string> = {
      Category: 'category',
      Allergens: 'allergens',
      Supplier: 'supplier'
    }
    return map[internalName] ?? internalName.toLowerCase()
  }

  protected toggleFilterCategory(name: string): void {
    this.filterCategories.toggle(name)
  }

  protected isCategoryExpanded(name: string): boolean {
    return this.filterCategories.isExpanded(name)
  }

  protected onPanelToggled(): void {
    this.togglePanelState_()
  }

  protected isEmptyList_ = computed(() => this.kitchenStateService.products_().length === 0)

  /** Only a load that worked may show rows or the empty message (plan 779). */
  protected readonly loadState = computed(() => this.productData_.loadState_())

  protected onRetry(): void {
    void this.productData_.retryLoad()
  }

  protected filteredProducts_ = computed(() => {
    let products = this.kitchenStateService.products_()
    const filters = this.activeFilters_()
    const search = this.searchQuery_().trim()
    const sortBy = this.sortBy_()
    const sortOrder = this.sortOrder_()
    const lowStockOnly = this.isLowStockOnly_()
    const showInvalidOnly = this.shouldShowInvalidOnly_()
    const showIncompleteOnly = this.shouldShowIncompleteOnly_()
    const showUnpricedOnly = this.shouldShowUnpricedOnly_()
    const nutritionFilter = this.nutritionFilter_()

    if (lowStockOnly) {
      products = products.filter((p) => (p.minStockLevel ?? 0) > 0)
    }

    if (showInvalidOnly || showIncompleteOnly || showUnpricedOnly) {
      products = products.filter((p) => {
        const status = getProductValidationStatus(p)
        if (showInvalidOnly && status === 'invalid') return true
        if (showIncompleteOnly && status === 'incomplete') return true
        if (showUnpricedOnly && isProductUnpriced(p)) return true
        return false
      })
    }

    if (nutritionFilter === 'has') {
      products = products.filter((p) => !!p.nutritionPer100g)
    } else if (nutritionFilter === 'missing') {
      products = products.filter((p) => !p.nutritionPer100g)
    }

    // 1. Apply filters
    if (Object.keys(filters).length > 0) {
      products = products.filter((product) => {
        return Object.entries(filters).every(([category, selectedValues]) => {
          let productValues: string[] = []
          if (category === 'Allergens') productValues = product.allergens || []
          else if (category === 'Category') productValues = product.categories ?? []
          else if (category === 'Supplier') productValues = getSupplierIds(product)
          return selectedValues.some((v) => productValues.includes(v))
        })
      })
    }

    // 2. Apply search (within filtered results)
    if (search) {
      products = products.filter((p) => matchesSearch(search, p.nameHebrew))
    }

    // 3. Apply sort
    if (sortBy) {
      products = [...products].sort((a, b) => {
        const cmp = this.compareProducts(a, b, sortBy)
        return sortOrder === 'asc' ? cmp : -cmp
      })
    }

    return products
  })

  /** Visible product IDs for header select-all. */
  protected filteredProductIds_ = computed(() =>
    this.filteredProducts_()
      .map((p) => p._id ?? '')
      .filter(Boolean)
  )

  /**
   * Precomputed per-row values (plan 303 M2). The template previously called
   * getValidationStatus/getCategoryDisplay/getProductSupplierNames/getPricePerUnit
   * directly per row on every change-detection pass. Derive them once per data change instead.
   */
  protected readonly displayRows_ = computed(() =>
    this.filteredProducts_().map((product) => {
      const validationStatus = this.getValidationStatus(product)
      const unpriced = !this.hidePrices_() && isProductUnpriced(product)
      return {
        product,
        validationStatus,
        unpriced,
        statusKind: this.getStatusKind(validationStatus, unpriced),
        statusFields: getProductStatusFields(product),
        category: this.getCategoryDisplay(product.categories),
        supplierNames: this.getProductSupplierNames(product),
        pricePerUnit: this.getPricePerUnit(product, product.baseUnit),
        priceTip: this.getPriceTip_(product)
      }
    })
  )

  // Pagination (plan 304 M3) — see recipe-book-list.component.ts for the full rationale
  // (cdk-virtual-scroll is incompatible with the shared .c-list-row display:contents grid).
  protected readonly PAGE_SIZE = 50
  protected readonly currentPage_ = signal(1)
  protected readonly totalPages_ = computed(() => Math.max(1, Math.ceil(this.displayRows_().length / this.PAGE_SIZE)))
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

  protected goToPrevPage(): void {
    this.currentPage_.update((p) => Math.max(1, p - 1))
  }

  protected goToNextPage(): void {
    this.currentPage_.update((p) => Math.min(this.totalPages_(), p + 1))
  }

  private compareProducts(a: Product, b: Product, field: SortField): number {
    const hebrewCompare = (aStr: string, bStr: string) => (aStr || '').localeCompare(bStr || '', 'he')
    switch (field) {
      case 'name':
        return hebrewCompare(a.nameHebrew || '', b.nameHebrew || '')
      case 'category': {
        const aStr = this.getCategoryDisplay(a.categories ?? [])
        const bStr = this.getCategoryDisplay(b.categories ?? [])
        return hebrewCompare(aStr, bStr)
      }
      case 'allergens': {
        const aVal = this.translationService.translate((a.allergens?.[0] ?? '') as string)
        const bVal = this.translationService.translate((b.allergens?.[0] ?? '') as string)
        return hebrewCompare(aVal, bVal)
      }
      case 'supplier':
        return hebrewCompare(this.getSupplierNames(getSupplierIds(a)), this.getSupplierNames(getSupplierIds(b)))
      case 'date':
        return new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime()
      default:
        return 0
    }
  }

  protected setSort(field: SortField): void {
    this.listControls.setSort(field)
  }

  protected toggleAllergenExpandAll(): void {
    this.isAllergenAllExpanded_.update((v) => !v)
    this.allergenPopoverProductId_.set(null)
  }

  protected toggleAllergenPopover(productId: string): void {
    this.isAllergenAllExpanded_.set(false)
    this.allergenPopoverProductId_.update((id) => (id === productId ? null : productId))
  }

  protected closeAllergenView(clickTarget?: EventTarget | null): void {
    const el = clickTarget instanceof HTMLElement ? clickTarget : null
    if (el?.closest('thead .col-allergens')) return
    this.allergenPopoverProductId_.set(null)
    this.isAllergenAllExpanded_.set(false)
  }

  // FILTERING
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
      () => this.isLowStockOnly_.set(false),
      () => this.shouldShowInvalidOnly_.set(false),
      () => this.shouldShowIncompleteOnly_.set(false),
      () => this.shouldShowUnpricedOnly_.set(false),
      () => this.nutritionFilter_.set('all'),
      () => this.activeFilters_.set({})
    )
  }

  protected toggleNutritionFilter(value: 'has' | 'missing'): void {
    this.nutritionFilter_.update((current) => (current === value ? 'all' : value))
  }

  protected isLowStock(product: Product): boolean {
    return (product.minStockLevel ?? 0) > 0
  }

  // VALIDATION STATUS
  protected getValidationStatus(product: Product): ProductValidationStatus {
    return getProductValidationStatus(product)
  }

  /** One mark per row: red circle, else the amber unpriced chip, else the amber triangle, else none. */
  protected getStatusKind(
    status: ProductValidationStatus,
    unpriced: boolean
  ): 'invalid' | 'unpriced' | 'incomplete' | null {
    if (status === 'invalid') return 'invalid'
    if (unpriced) return 'unpriced'
    return status === 'incomplete' ? 'incomplete' : null
  }

  protected statusLabel(fields: string[]): string {
    return fields.map((f) => this.translationService.translate(f)).join(', ')
  }

  protected getFieldIcon(fieldKey: string): string {
    return VALIDATION_FIELD_ICONS[fieldKey] ?? 'alert-circle'
  }

  protected toggleShowInvalidOnly(): void {
    this.shouldShowInvalidOnly_.update((v) => !v)
  }

  protected toggleShowIncompleteOnly(): void {
    this.shouldShowIncompleteOnly_.update((v) => !v)
  }

  protected toggleShowUnpricedOnly(): void {
    this.shouldShowUnpricedOnly_.update((v) => !v)
  }

  protected hasActiveFilters_ = computed(
    () =>
      this.isLowStockOnly_() ||
      this.shouldShowInvalidOnly_() ||
      this.shouldShowIncompleteOnly_() ||
      this.shouldShowUnpricedOnly_() ||
      this.nutritionFilter_() !== 'all' ||
      Object.values(this.activeFilters_()).some((arr) => arr.length > 0)
  )

  protected toggleLowStockOnly(): void {
    this.isLowStockOnly_.update((v) => !v)
  }

  protected selectedCountInCategory(category: { options: { checked_: boolean }[] }): number {
    return category.options.filter((o) => o.checked_).length
  }

  protected onOpenDataQuality(): void {
    void this.router.navigate(['/inventory/quality'])
  }

  protected onAddProduct(): void {
    this.router.navigate(['/inventory/add'])
  }

  onEditProduct(_id: string): void {
    this.router.navigate(['/inventory/edit', _id])
  }

  /**
   * Plan 903: the row's pencil. From the desktop width it opens (or closes) the quick edit under the row; below it the
   * same quick edit opens as a popup. A row click still opens the full product form.
   */
  protected onPencil(product: Product, event: MouseEvent): void {
    event.stopPropagation()
    this.quickEditTrigger_ = event.currentTarget as HTMLElement
    const tier = getProductValidationStatus(product) === 'invalid' ? 'invalid' : 'incomplete'
    if (!this.isDesktop_()) {
      void this.quickEditModal_.open({ product, tier, openFullEdit: () => this.onEditProduct(product._id) })
      return
    }
    if (this.quickEditId_() === product._id) {
      void this.quickEditPanel_()?.requestClose()
      return
    }
    this.quickEditId_.set(product._id)
  }

  /** Saved, cancelled or Escape: the quick edit closes and the focus goes back to its pencil. */
  protected closeQuickEdit(): void {
    this.quickEditId_.set(null)
    const trigger = this.quickEditTrigger_
    this.quickEditTrigger_ = null
    if (trigger?.isConnected) setTimeout(() => trigger.focus())
  }

  /** A click outside the open quick edit closes it, asking first when a field was changed. */
  protected onQuickEditClickOutside(): void {
    void this.quickEditPanel_()?.requestClose()
  }

  protected onRowClick(product: Product, event: MouseEvent): void {
    if (this.touchSelect.consumeClick()) return
    const el = event.target as HTMLElement
    if (
      el.closest('button') ||
      el.closest('a') ||
      el.closest('.allergen-btn-wrapper') ||
      el.closest('.validation-badge') ||
      el.closest('app-list-row-checkbox')
    )
      return
    if (this.selection.selectionMode()) {
      this.selection.toggle(product._id ?? '')
      return
    }
    this.router.navigate(['/inventory/edit', product._id])
  }

  // DELETE
  /** Recipes and dishes load lazily; count and cascade must never read an empty list (plan 420). */
  private async ensureRecipesLoaded_(): Promise<boolean> {
    try {
      await Promise.all([this.recipeData_.ensureLoaded(), this.dishData_.ensureLoaded()])
      return true
    } catch {
      // The data services already log and toast a failed load; deleting blind is the bug, so stop.
      return false
    }
  }

  protected async onDeleteProduct(_id: string): Promise<void> {
    if (!(await this.ensureRecipesLoaded_())) return
    const product = this.kitchenStateService.products_().find((p) => p._id === _id)
    const affected = this.kitchenStateService
      .recipes_()
      .filter((r) => (r.ingredients ?? []).some((i) => i.referenceId === _id))

    const confirmMessage =
      affected.length > 0
        ? this.translationService
            .translate('confirm_delete_product_in_use_kept')
            .replace('{n}', String(affected.length))
        : 'confirm_delete_product'
    if (!(await this.confirmModal.open(confirmMessage, { variant: 'danger', saveLabel: 'delete' }))) return

    const scope = await this.masterPush_.askDeleteScope(product ?? null, { entity: 'product' })
    if (scope === 'cancel') return

    this.deletingId_.set(_id)
    try {
      // Plan 966: the server unlinks the lines in recipes and dishes in this one request and remembers them.
      await (affected.length > 0
        ? this.kitchenStateService.deleteProduct(_id, { removeFromRecipes: true })
        : this.kitchenStateService.deleteProduct(_id))
      if (scope === 'everyone' && product?._masterId) {
        this.masterPush_.deleteProductFromMaster(product)
        this.masterPush_.purgeProductIngredientEverywhere(product)
      }
    } catch {
      // Swallow — kitchenStateService.deleteProduct already surfaces its own error toast.
    } finally {
      this.deletingId_.set(null)
    }
  }

  protected async onBulkDeleteSelected(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    if (!(await this.ensureRecipesLoaded_())) return

    const productsById = new Map(this.kitchenStateService.products_().map((p) => [p._id, p]))
    const recipes = this.kitchenStateService.recipes_()
    const affectedByProduct = new Map<string, number>()
    let totalAffected = 0
    for (const id of ids) {
      const count = recipes.filter((r) => (r.ingredients ?? []).some((i) => i.referenceId === id)).length
      if (count > 0) {
        affectedByProduct.set(id, count)
        totalAffected += count
      }
    }
    const inUseCount = affectedByProduct.size

    const confirmMessage =
      inUseCount > 0
        ? this.translationService
            .translate('confirm_bulk_delete_products_in_use_kept')
            .replace('{inUse}', String(inUseCount))
            .replace('{total}', String(ids.length))
            .replace('{affected}', String(totalAffected))
        : this.translationService.translate('confirm_bulk_delete_products').replace('{n}', String(ids.length))
    if (!(await this.confirmModal.open(confirmMessage, { variant: 'danger', saveLabel: 'delete' }))) return

    const masterLinkedProduct = ids.map((id) => productsById.get(id)).find((p) => p?._masterId)
    const scope = await this.masterPush_.askDeleteScope(masterLinkedProduct ?? null, {
      entity: 'product',
      count: ids.length
    })
    if (scope === 'cancel') return

    for (const id of ids) {
      const product = productsById.get(id)
      try {
        await (affectedByProduct.has(id)
          ? this.kitchenStateService.deleteProduct(id, { removeFromRecipes: true })
          : this.kitchenStateService.deleteProduct(id))
        if (scope === 'everyone' && product?._masterId) {
          this.masterPush_.deleteProductFromMaster(product)
          this.masterPush_.purgeProductIngredientEverywhere(product)
        }
      } catch {
        // Swallow — kitchenStateService.deleteProduct already surfaces its own error toast.
      }
    }
    this.selection.clear()
  }

  protected getSupplierName(supplierId: string): string {
    if (!supplierId) return ''
    const supplier = this.kitchenStateService.suppliersById_().get(supplierId)
    // Plan 649: a supplier that is not in this business's list never shows its id.
    return supplier?.nameHebrew ?? this.translationService.translate('supplier_unknown')
  }

  protected getSupplierNames(ids: string[] | undefined): string {
    return (ids ?? [])
      .map((id) => this.getSupplierName(id))
      .filter(Boolean)
      .join(', ')
  }

  protected getProductSupplierNames(product: Product): string {
    return this.getSupplierNames(getSupplierIds(product))
  }

  protected getCategoryDisplay(ids: string[] | undefined): string {
    return (
      (ids ?? [])
        .map((id) => this.translationService.translate(id))
        .filter(Boolean)
        .join(', ') || this.translationService.translate('category_general')
    )
  }

  /** Price per 1 of the given unit (converted from buy_price_global_ which is per base_unit) */
  protected getPricePerUnit(product: Product, unit: string): number {
    return getPricePerUnit(product, unit, this.unitRegistry)
  }

  /** One line per supplier price, so the chef sees who is cheaper; empty with fewer than two supplier prices. */
  private getPriceTip_(product: Product): string | null {
    const rows = (product.sources ?? []).filter((s) => s.supplierId && s.price > 0)
    if (rows.length < 2) return null
    return rows.map((s) => `${this.getSupplierName(s.supplierId)}: ${s.price.toFixed(2)} ₪`).join('\n')
  }

  /** With 2+ suppliers one price would overwrite each supplier's own: the product form is where they are edited. */
  private opensForm_(product: Product): boolean {
    if ((product.sources ?? []).filter((s) => s.supplierId).length < 2) return false
    void this.router.navigate(['/inventory/edit', product._id])
    return true
  }

  // INLINE UPDATE
  protected onUnitChange(product: Product, newUnit: string): void {
    if (this.opensForm_(product)) return
    const oldBase = product.baseUnit || 'unit'
    const oldPrice = getEffectivePrice(product)
    let newPrice = oldPrice
    if (newUnit !== oldBase) {
      const opt = purchaseOptionFor(product, newUnit, getSupplierIds(product)[0])
      if (opt?.conversionRate) {
        newPrice = oldPrice * optionRateInBase(product, opt, this.unitRegistry)
      } else {
        const baseConv = this.unitRegistry.getConversion(oldBase)
        const unitConv = this.unitRegistry.getConversion(newUnit)
        if (baseConv && unitConv) newPrice = oldPrice * (unitConv / baseConv)
      }
    }
    const newSources = (product.sources ?? []).map((s) => ({ ...s, price: newPrice }))
    const updated: Product = {
      ...product,
      baseUnit: newUnit,
      // Plan 423: keep every purchase row relative to the unit it was typed in
      purchaseOptions: (product.purchaseOptions ?? []).map((o) => ({ ...o, uom: o.uom || oldBase })),
      sources: newSources.length ? newSources : [{ supplierId: '', price: newPrice, addedAt: Date.now() }]
    }
    void this.kitchenStateService.saveProduct(updated).catch(() => {})
  }

  protected onBulkEdit(event: { field: string; value: string; ids: string[] }): void {
    const field = event.field as ProductBulkField
    const products = this.kitchenStateService.products_()
    for (const id of event.ids) {
      const product = products.find((p) => p._id === id)
      if (!product) continue
      let updated: Product
      if (field === 'supplierIds_') {
        const currentIds = getSupplierIds(product)
        if (currentIds.length === 1 && currentIds[0] === event.value) continue
        // Bulk "change supplier" replaces — every selected product ends up with exactly this supplier:
        // one it already has keeps its own price, a new one starts at the cheapest price.
        const kept = (product.sources ?? []).find((s) => s.supplierId === event.value)
        const newSource = kept ?? { supplierId: event.value, price: getEffectivePrice(product), addedAt: Date.now() }
        updated = { ...product, sources: [newSource] }
      } else if (field === 'categories' || field === 'allergens') {
        const current = (product[field] ?? []) as string[]
        if (current.includes(event.value)) continue
        updated = { ...product, [field]: [...current, event.value] }
      } else {
        updated = { ...product, baseUnit: event.value }
      }
      void this.kitchenStateService.saveProduct(updated).catch(() => {})
    }
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }
}
