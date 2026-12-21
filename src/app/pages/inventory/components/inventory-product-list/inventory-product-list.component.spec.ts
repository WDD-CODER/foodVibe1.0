import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { InventoryProductListComponent } from './inventory-product-list.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { Router, ActivatedRoute } from '@angular/router'
import { signal, computed } from '@angular/core'
import { of } from 'rxjs'
import { ClipboardCheck, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { Product } from '@models/product.model'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { ProductDataService } from '@services/product-data.service'
import { stubPhoneWidth } from 'src/testing/phone-width'
import { UserService } from '@services/user.service'
import { User } from '@models/user.model'
import { QuickEditProductModalService } from '@services/quick-edit-product-modal.service'

// Dictionary text for the in-use confirms (plan 458 moved them to dictionary keys).
const IN_USE_TEXT: Record<string, string> = {
  confirm_delete_product_in_use_kept:
    'חומר הגלם הזה בשימוש ב-{n} מתכונים/מנות. אחרי המחיקה השורה שלו תישאר בהם בלי מחיר, עם השם והכמות. בשחזור מהאשפה היא תתחבר מחדש. להמשיך?',
  confirm_bulk_delete_products_in_use_kept:
    '{inUse} מתוך {total} המוצרים שנבחרו בשימוש ב-{affected} מתכונים/מנות בסך הכל. אחרי המחיקה השורות שלהם יישארו בלי מחיר, עם השם והכמות. בשחזור מהאשפה הן יתחברו מחדש. להמשיך?'
}

describe('InventoryProductListComponent', () => {
  // The Karma frame is wider than a phone since plan 874 (≤599px); these cases check the phone layout.
  beforeEach(() => stubPhoneWidth())

  let component: InventoryProductListComponent
  let fixture: ComponentFixture<InventoryProductListComponent>
  let mockRouter: jasmine.SpyObj<Router>

  const mockUnitRegistry = {
    allUnitKeys_: signal(['gram', 'kg', 'liter', 'unit']),
    getConversion: (key: string) => ({ gram: 1, kg: 1000, liter: 1000, ml: 1, unit: 1 })[key] ?? 1
  }

  beforeEach(async () => {
    const mockProductsSignal = signal<Product[]>([
      {
        _id: '1',
        nameHebrew: 'Tomato',
        categories: ['Vegetables'],
        sources: [{ supplierId: 'Supplier A', price: 5, addedAt: Date.now() }],
        allergens: ['Gluten'],
        baseUnit: 'gram'
      } as Product,
      {
        _id: '2',
        nameHebrew: 'Milk',
        categories: ['Dairy'],
        sources: [{ supplierId: 'Supplier B', price: 12, addedAt: Date.now() }],
        allergens: ['milk products'],
        baseUnit: 'liter'
      } as Product
    ])

    mockRouter = jasmine.createSpyObj('Router', ['navigate', 'createUrlTree', 'serializeUrl'], {
      events: of(),
      url: of('')
    })
    mockRouter.createUrlTree.and.returnValue({} as any)
    mockRouter.serializeUrl.and.returnValue('')

    const mockSuppliersSignal = signal([
      { _id: 'Supplier A', nameHebrew: 'Supplier A' },
      { _id: 'Supplier B', nameHebrew: 'Supplier B' }
    ])
    const mockKitchenState = {
      products_: mockProductsSignal,
      suppliers_: mockSuppliersSignal,
      recipes_: signal([]),
      suppliersById_: computed(() => new Map(mockSuppliersSignal().map((s) => [s._id, s]))),
      deleteProduct: jasmine.createSpy('deleteProduct'),
      saveProduct: jasmine.createSpy('saveProduct').and.returnValue(Promise.resolve(undefined))
    }

    await TestBed.configureTestingModule({
      imports: [InventoryProductListComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ClipboardCheck })],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: KitchenStateService, useValue: mockKitchenState },
        { provide: Router, useValue: mockRouter },
        {
          provide: RecipeDataService,
          useValue: { ensureLoaded: jasmine.createSpy('recipeEnsureLoaded').and.resolveTo() }
        },
        { provide: DishDataService, useValue: { ensureLoaded: jasmine.createSpy('dishEnsureLoaded').and.resolveTo() } },
        { provide: ProductDataService, useValue: { loadState_: signal('ready'), allProducts_: mockProductsSignal } },
        {
          provide: ActivatedRoute,
          useValue: { queryParams: of({}), params: of({}), snapshot: { queryParams: {}, params: {} } }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => IN_USE_TEXT[k] ?? (k || '') } },
        { provide: UnitRegistryService, useValue: mockUnitRegistry },
        {
          provide: ConfirmModalService,
          useValue: { open: jasmine.createSpy('open').and.returnValue(Promise.resolve(true)) }
        }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(InventoryProductListComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should generate filter categories based on products in state', () => {
    const categories = (component as any).filterCategories_()
    const names = categories.map((c: any) => c.name)

    expect(names).toContain('Category')
    expect(names).toContain('Supplier')
    expect(names).toContain('Allergens')
  })

  it('the unpriced filter keeps only products with no price anywhere', () => {
    const state = TestBed.inject(KitchenStateService) as unknown as { products_: ReturnType<typeof signal<Product[]>> }
    state.products_.set([
      {
        _id: 'u',
        nameHebrew: 'Oil',
        categories: ['Pantry'],
        sources: [],
        purchaseOptions: [],
        allergens: [],
        baseUnit: 'liter'
      } as unknown as Product,
      {
        _id: 'c',
        nameHebrew: 'Salt',
        categories: [],
        sources: [{ supplierId: 'Supplier A', price: 3 }],
        purchaseOptions: [],
        allergens: [],
        baseUnit: 'kg'
      } as unknown as Product
    ])
    ;(component as any).searchQuery_.set('')
    ;(component as any).activeFilters_.set({})
    ;(component as any).shouldShowUnpricedOnly_.set(true)
    const results = (component as any).filteredProducts_() as Product[]
    expect(results.map((p) => p._id)).toEqual(['u'])
    const row = (component as any).displayRows_()[0]
    expect(row.unpriced).toBe(true)
  })

  it('should filter items when a filter is toggled', () => {
    // Ensure no state leaks from URL/list-state persistence.
    ;(component as any).searchQuery_.set('')
    ;(component as any).isLowStockOnly_.set(false)
    ;(component as any).activeFilters_.set({})

    ;(component as any).toggleFilter('Category', 'Dairy')
    fixture.detectChanges()

    const results = (component as any).filteredProducts_()
    expect(results.length).toBe(1)
    expect(results[0].nameHebrew).toBe('Milk')
  })

  it('should handle multiple filter categories (AND logic)', () => {
    ;(component as any).toggleFilter('Category', 'Vegetables')
    ;(component as any).toggleFilter('Allergens', 'Gluten')
    fixture.detectChanges()

    const results = (component as any).filteredProducts_()
    expect(results.length).toBe(1)
    expect(results[0].nameHebrew).toBe('Tomato')
  })

  it('shows the general category for a product with no category (plan 438)', () => {
    expect((component as any).getCategoryDisplay([])).toBe('category_general')
    expect((component as any).getCategoryDisplay(undefined)).toBe('category_general')
  })

  it('should navigate to edit page with correct absolute path', () => {
    // FIX: Aligning with Component's actual navigation logic
    component.onEditProduct('123')
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/inventory/edit', '123'])
  })

  it('should call deleteProduct on state service when confirmed', async () => {
    const confirmModal = TestBed.inject(ConfirmModalService)
    ;(confirmModal.open as jasmine.Spy).and.returnValue(Promise.resolve(true))
    const stateService = TestBed.inject(KitchenStateService)
    ;(stateService.deleteProduct as jasmine.Spy).and.returnValue(Promise.resolve())

    await (component as any).onDeleteProduct('1')
    expect(stateService.deleteProduct).toHaveBeenCalledWith('1')
  })

  describe('recipes not yet loaded (plan 420)', () => {
    let confirmOpen: jasmine.Spy
    let state: any
    let recipeData: { ensureLoaded: jasmine.Spy }
    let dishData: { ensureLoaded: jasmine.Spy }
    const usingRecipe = { _id: 'r1', ingredients: [{ referenceId: '1' }] }

    beforeEach(() => {
      confirmOpen = TestBed.inject(ConfirmModalService).open as jasmine.Spy
      confirmOpen.calls.reset()
      confirmOpen.and.returnValue(Promise.resolve(false))
      state = TestBed.inject(KitchenStateService)
      recipeData = TestBed.inject(RecipeDataService) as any
      dishData = TestBed.inject(DishDataService) as any
      recipeData.ensureLoaded.calls.reset()
      dishData.ensureLoaded.calls.reset()
      // Recipes appear in the list only once ensureLoaded has run (cold /inventory load).
      state.recipes_.set([])
      recipeData.ensureLoaded.and.callFake(async () => state.recipes_.set([usingRecipe]))
    })

    it('onDeleteProduct awaits ensureLoaded on recipes and dishes and the confirm text carries the count', async () => {
      await (component as any).onDeleteProduct('1')
      expect(recipeData.ensureLoaded).toHaveBeenCalledTimes(1)
      expect(dishData.ensureLoaded).toHaveBeenCalledTimes(1)
      expect(confirmOpen.calls.mostRecent().args[0]).toContain('ב-1 מתכונים/מנות')
      expect(confirmOpen.calls.mostRecent().args[0]).toContain('בשחזור מהאשפה')
      expect(confirmOpen.calls.mostRecent().args[1]).toEqual({ variant: 'danger', saveLabel: 'delete' })
    })

    it('plan 913: a confirmed delete of a used product sends removeFromRecipes and no client loop runs', async () => {
      confirmOpen.and.returnValue(Promise.resolve(true))
      ;(state.deleteProduct as jasmine.Spy).and.returnValue(Promise.resolve())
      await (component as any).onDeleteProduct('1')
      expect(state.deleteProduct).toHaveBeenCalledWith('1', { removeFromRecipes: true })
      expect(state.cascadeRemoveIngredientForAll).toBeUndefined()
    })

    it('onBulkDeleteSelected awaits ensureLoaded on recipes and dishes and the confirm text carries the count', async () => {
      await (component as any).onBulkDeleteSelected(['1', '2'])
      expect(recipeData.ensureLoaded).toHaveBeenCalledTimes(1)
      expect(dishData.ensureLoaded).toHaveBeenCalledTimes(1)
      expect(confirmOpen.calls.mostRecent().args[0]).toContain('ב-1 מתכונים/מנות')
    })

    it('stops the delete when the load fails', async () => {
      recipeData.ensureLoaded.and.rejectWith(new Error('load failed'))
      await (component as any).onDeleteProduct('1')
      await (component as any).onBulkDeleteSelected(['1'])
      expect(confirmOpen).not.toHaveBeenCalled()
    })
  })
  describe('no match (plan 711)', () => {
    afterEach(() => {
      // The list keeps its search in sessionStorage: put it back so the next test sees a clean list.
      ;(component as any).searchQuery_.set('')
      fixture.detectChanges()
      sessionStorage.clear()
    })
    it('a search with no match shows one shared empty state', () => {
      ;(component as any).searchQuery_.set('zzzzzz')
      fixture.detectChanges()
      const root = fixture.nativeElement as HTMLElement
      expect(root.querySelectorAll('app-empty-state').length).toBe(1)
      expect(root.querySelector('.no-results')).toBeNull()
    })
  })
  describe('unknown supplier (plan 649)', () => {
    it('shows supplier_unknown for a supplier outside the business list, never its id', () => {
      const names = (component as any).getSupplierNames(['Supplier A', 'ghost-id-123']) as string
      expect(names).toBe('Supplier A, supplier_unknown')
      expect(names).not.toContain('ghost-id-123')
      expect((component as any).getSupplierName('')).toBe('')
    })
  })
  describe('the nutrition leaf in one fixed spot (plan 763)', () => {
    const product = (id: string, nameHebrew: string, withNutrition: boolean): Product =>
      ({
        _id: id,
        nameHebrew,
        categories: ['Pantry'],
        sources: [{ supplierId: 'Supplier A', price: 5 }],
        purchaseOptions: [],
        allergens: [],
        baseUnit: 'kg',
        ...(withNutrition ? { nutritionPer100g: { proteinG: 3, fatG: 1 } } : {})
      }) as unknown as Product

    it('every name cell keeps a slot of one width, and every leaf sits at the same spot in it', () => {
      const state = TestBed.inject(KitchenStateService) as unknown as {
        products_: ReturnType<typeof signal<Product[]>>
      }
      state.products_.set([
        product('a', 'מלח', true),
        product('b', 'שמן זית כתית מעולה בכבישה קרה מהגליל העליון', true),
        product('c', 'קמח', false)
      ])
      ;(component as any).searchQuery_.set('')
      ;(component as any).activeFilters_.set({})
      fixture.detectChanges()
      const root = fixture.nativeElement as HTMLElement
      const cells = Array.from(root.querySelectorAll<HTMLElement>('.col-name.c-list-body-cell'))
      expect(cells.length).toBe(3)
      const slots = cells.map((cell) =>
        cell.querySelector<HTMLElement>(':scope > [data-testid="name-nutrition-slot"]')!
      )
      expect(slots.every((slot) => !!slot)).toBeTrue()
      expect(new Set(slots.map((slot) => Math.round(slot.getBoundingClientRect().width))).size).toBe(1)
      expect(root.querySelector('.name-text app-nutrition-badge')).toBeNull()
      const leaves = cells.flatMap((cell) => {
        const leaf = cell.querySelector<HTMLElement>('.nb-leaf')
        if (!leaf) return []
        const rect = leaf.getBoundingClientRect()
        return [Math.round(rect.left + rect.width / 2 - cell.getBoundingClientRect().left)]
      })
      expect(leaves.length).toBe(2)
      expect(new Set(leaves).size).toBe(1)
    })
  })

  describe('one status mark per row (plan 462)', () => {
    const base = {
      nameHebrew: 'Item',
      categories: ['Pantry'],
      sources: [{ supplierId: 'Supplier A', price: 5 }],
      purchaseOptions: [],
      allergens: [],
      baseUnit: 'kg'
    }
    const setProducts = (...products: Record<string, unknown>[]): void => {
      const state = TestBed.inject(KitchenStateService) as unknown as {
        products_: ReturnType<typeof signal<Product[]>>
      }
      state.products_.set(products as unknown as Product[])
      ;(component as any).searchQuery_.set('')
      ;(component as any).activeFilters_.set({})
      fixture.detectChanges()
    }
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement
    const tip = (): HTMLElement | null => document.body.querySelector<HTMLElement>('.c-tooltip')
    afterEach(() => document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove()))
    /** The reasons in the shared tooltip: tap the mark to pin it open, read the chips, tap again to close. */
    const chips = (): string[] => {
      const btn = root().querySelector<HTMLButtonElement>('.row-status')
      btn?.click()
      fixture.detectChanges()
      const found = Array.from(document.body.querySelectorAll('.c-tooltip .c-chip')).map(
        (c) => c.textContent?.trim() ?? ''
      )
      btn?.click()
      return found
    }

    it('three gaps (price, category, supplier) render one triangle mark with three chips (plan 747)', () => {
      setProducts({ ...base, _id: 'a', categories: [], sources: [] })
      expect(root().querySelectorAll('.row-status').length).toBe(1)
      expect(root().querySelectorAll('.validation-badge--incomplete').length).toBe(0)
      expect(root().querySelectorAll('.validation-badge--unpriced').length).toBe(1)
      expect(root().querySelector('.row-status .unpriced-badge')).toBeNull()
      expect(root().querySelectorAll('.row-status lucide-icon').length).toBe(1)
      expect(chips()).toEqual(['missing_price', 'missing_category', 'missing_supplier'])
    })

    it('a priced product with no supplier renders one triangle mark with one chip', () => {
      setProducts({ ...base, _id: 'b', sources: [], buy_price_global_: 4 })
      expect(root().querySelectorAll('.row-status').length).toBe(1)
      expect(root().querySelectorAll('.validation-badge--incomplete').length).toBe(1)
      expect(root().querySelector('.row-status .unpriced-badge')).toBeNull()
      expect(chips()).toEqual(['missing_supplier'])
    })

    it('a complete product renders no mark', () => {
      setProducts({ ...base, _id: 'c' })
      expect(root().querySelectorAll('.row-status').length).toBe(0)
      expect(tip()).toBeNull()
    })

    it('a product with no unit renders the red circle only, with a price chip when also unpriced', () => {
      setProducts({ ...base, _id: 'd', baseUnit: '', sources: [] })
      expect(root().querySelectorAll('.row-status').length).toBe(1)
      expect(root().querySelectorAll('.validation-badge--invalid').length).toBe(1)
      expect(root().querySelector('.row-status .unpriced-badge')).toBeNull()
      expect(chips()).toEqual(['missing_price', 'missing_unit', 'missing_supplier'])
    })

    it('keeps the filter results: invalid, incomplete and unpriced return the same products as before', () => {
      setProducts(
        { ...base, _id: 'inv', baseUnit: '' },
        { ...base, _id: 'inc', categories: [] },
        { ...base, _id: 'unp', sources: [{ supplierId: 'Supplier A', price: 0 }] },
        { ...base, _id: 'ok' }
      )
      const c = component as any
      c.shouldShowInvalidOnly_.set(true)
      expect(c.filteredProducts_().map((p: Product) => p._id)).toEqual(['inv'])
      c.shouldShowInvalidOnly_.set(false)
      c.shouldShowIncompleteOnly_.set(true)
      expect(c.filteredProducts_().map((p: Product) => p._id)).toEqual(['inc'])
      c.shouldShowIncompleteOnly_.set(false)
      c.shouldShowUnpricedOnly_.set(true)
      expect(c.filteredProducts_().map((p: Product) => p._id)).toEqual(['unp'])
    })

    it('a tap on the mark opens the box without opening the edit page; a second tap closes it', () => {
      setProducts({ ...base, _id: 'a', sources: [] })
      mockRouter.navigate.calls.reset()
      const btn = root().querySelector<HTMLButtonElement>('.row-status') as HTMLButtonElement
      btn.click()
      fixture.detectChanges()
      expect(tip()).not.toBeNull()
      expect(btn.getAttribute('aria-describedby')).toBe(tip()!.id)
      expect(mockRouter.navigate).not.toHaveBeenCalled()
      btn.click()
      fixture.detectChanges()
      expect(tip()).toBeNull()
      expect(mockRouter.navigate).not.toHaveBeenCalled()
    })

    it('a tap outside and Escape close the box; a tap in the box does not open the edit page', () => {
      setProducts({ ...base, _id: 'a', sources: [] })
      mockRouter.navigate.calls.reset()
      const btn = root().querySelector<HTMLButtonElement>('.row-status') as HTMLButtonElement
      btn.click()
      fixture.detectChanges()
      tip()?.click()
      expect(mockRouter.navigate).not.toHaveBeenCalled()
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      expect(tip()).toBeNull()
      btn.click()
      fixture.detectChanges()
      btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      fixture.detectChanges()
      expect(tip()).toBeNull()
    })

    it('a tap on the product name still opens the edit page', () => {
      setProducts({ ...base, _id: 'a', sources: [] })
      mockRouter.navigate.calls.reset()
      root().querySelector<HTMLElement>('.product-grid-row .col-name')?.click()
      expect(mockRouter.navigate).toHaveBeenCalledWith(['/inventory/edit', 'a'])
    })
  })

  describe('row actions from the first paint (plan 903)', () => {
    const signIn = (businessRole: 'owner' | 'staff'): void => {
      TestBed.inject(UserService)._saveUserLocal({
        _id: 'u1',
        name: 'u',
        email: '',
        businessId: 'b1',
        businessRole
      } as User)
      fixture.detectChanges()
    }
    const firstRow = (): HTMLElement => fixture.nativeElement.querySelector('.product-grid-row') as HTMLElement
    const edit = (): HTMLElement => firstRow().querySelector('[data-testid="product-row-edit"]') as HTMLElement
    const trash = (): HTMLElement => firstRow().querySelector('[data-testid="product-row-delete"]') as HTMLElement

    afterEach(() => TestBed.inject(UserService)._saveUserLocal(null))

    it('the owner gets a working pencil and trash on every row', () => {
      signIn('owner')
      const rows = fixture.nativeElement.querySelectorAll('.product-grid-row')
      expect(fixture.nativeElement.querySelectorAll('[data-testid="product-row-edit"]').length).toBe(rows.length)
      expect(fixture.nativeElement.querySelectorAll('[data-testid="product-row-delete"]').length).toBe(rows.length)
      expect(edit().getAttribute('aria-disabled')).toBeNull()
      expect(trash().getAttribute('aria-disabled')).toBeNull()
    })

    it('plan 917: a staff user has no "מחיר" column and no ₪ amount; the owner keeps them', () => {
      const headerTexts = (): string[] =>
        Array.from(fixture.nativeElement.querySelectorAll('.c-grid-header-cell') as NodeListOf<HTMLElement>).map((el) =>
          (el.textContent ?? '').trim()
        )
      signIn('staff')
      expect(headerTexts()).not.toContain('price')
      expect(fixture.nativeElement.querySelector('.col-price')).toBeNull()
      expect(firstRow().textContent).not.toContain('₪')
      expect((component as any).columns_().map((c: { id: string }) => c.id)).not.toContain('price')
      expect((component as any).displayRows_().every((r: { unpriced: boolean }) => !r.unpriced)).toBeTrue()
      signIn('owner')
      expect((component as any).columns_().map((c: { id: string }) => c.id)).toContain('price')
      expect(fixture.nativeElement.querySelector('.col-price')).not.toBeNull()
    })

    it('a staff member sees both on a product someone else made, disabled, so the menu is never empty', () => {
      signIn('staff')
      expect(edit().getAttribute('aria-disabled')).toBe('true')
      expect(trash().getAttribute('aria-disabled')).toBe('true')
    })

    it('below the desktop width the pencil opens the quick edit popup, not the product page', () => {
      signIn('owner')
      const modal = TestBed.inject(QuickEditProductModalService)
      spyOn(modal, 'open').and.resolveTo()
      mockRouter.navigate.calls.reset()
      edit().click()
      expect(modal.open).toHaveBeenCalledWith(jasmine.objectContaining({ tier: 'incomplete' }))
      expect(mockRouter.navigate.calls.allArgs().map((args) => args[0])).not.toContain(['/inventory/edit', '1'])
    })
  })
})
