import { ComponentFixture, TestBed } from '@angular/core/testing'
import { RecipeBookListComponent } from './recipe-book-list.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { Router, ActivatedRoute } from '@angular/router'
import { signal, computed } from '@angular/core'
import { of } from 'rxjs'
import { LucideAngularModule, Camera } from 'lucide-angular'
import { BusinessService } from '@services/business.service'
import { ModuleService } from '@services/module.service'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { Recipe } from '@models/recipe.model'
import { TranslationService } from '@services/translation.service'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { AuthModalService } from '@services/auth-modal.service'
import { HeroFabService } from '@services/hero-fab.service'
import { AiRecipeModalService } from 'src/app/shared/ai-recipe-modal/ai-recipe-modal.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { ProductDataService } from '@services/product-data.service'

describe('RecipeBookListComponent', () => {
  let component: RecipeBookListComponent
  let fixture: ComponentFixture<RecipeBookListComponent>

  const mockRecipesSignal = signal<Recipe[]>([
    {
      _id: 'r1',
      nameHebrew: 'סלט ירקות',
      recipeType: 'dish',
      ingredients: [{ _id: 'i1', referenceId: 'p1', type: 'product', amount: 100, unit: 'gram' }],
      steps: [],
      yieldAmount: 4,
      yieldUnit: 'dish',
      defaultStation: '',
      isApproved: true
    } as Recipe
  ])

  const mockUserSignal = signal<Record<string, unknown>>({ _id: 'u1', role: 'admin' })
  const mockProductsSignal = signal([{ _id: 'p1', allergens: ['gluten'] }])
  const dataService = () => ({
    loadState_: signal('ready'),
    ensureLoaded: jasmine.createSpy('ensureLoaded').and.resolveTo(),
    loadFailed_: signal(false),
    retryLoad: jasmine.createSpy('retryLoad').and.resolveTo()
  })
  let recipeData: ReturnType<typeof dataService>
  let dishData: ReturnType<typeof dataService>

  beforeEach(async () => {
    sessionStorage.removeItem('list-state:recipe-book')
    recipeData = dataService()
    dishData = dataService()
    mockUserSignal.set({ _id: 'u1', role: 'admin' })
    const mockKitchenState = {
      recipes_: mockRecipesSignal,
      products_: mockProductsSignal,
      recipesById_: computed(() => new Map(mockRecipesSignal().map((r) => [r._id, r]))),
      productsById_: computed(() => new Map(mockProductsSignal().map((p) => [p._id, p]))),
      deleteRecipe: jasmine.createSpy('deleteRecipe').and.returnValue(Promise.resolve())
    }

    await TestBed.configureTestingModule({
      imports: [
        RecipeBookListComponent,
        LucideAngularModule.pick(TEST_LUCIDE_ICONS),
        LucideAngularModule.pick({ Camera })
      ],
      providers: [
        { provide: ModuleService, useValue: { has: () => true } },
        { provide: BusinessService, useValue: { business_: signal(null) } },
        { provide: KitchenStateService, useValue: mockKitchenState },
        { provide: RecipeDataService, useValue: recipeData },
        { provide: DishDataService, useValue: dishData },
        { provide: ProductDataService, useValue: { ...dataService(), searchProducts: () => [] } },
        { provide: RecipeCostService, useValue: { computeRecipeCost: () => 10 } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        {
          provide: ActivatedRoute,
          useValue: { queryParams: of({}), params: of({}), snapshot: { queryParams: {}, params: {} } }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k || '' } },
        {
          provide: UserService,
          useValue: { isLoggedIn: () => true, user_: mockUserSignal, isAdmin_: signal(true) }
        },
        { provide: UserMsgService, useValue: { onSetWarningMsg: () => {} } },
        { provide: AuthModalService, useValue: { open: () => {} } },
        {
          provide: HeroFabService,
          useValue: {
            setPageActions: jasmine.createSpy('setPageActions'),
            clearPageActions: jasmine.createSpy('clearPageActions')
          }
        },
        { provide: AiRecipeModalService, useValue: { open: jasmine.createSpy('open'), isOpen: signal(false) } },
        {
          provide: MetadataRegistryService,
          useValue: { allLabels_: signal([]), courses_: signal([]), getLabelColor: () => '#78716C' }
        },
        {
          provide: ConfirmModalService,
          useValue: { open: jasmine.createSpy('open').and.returnValue(Promise.resolve(true)) }
        }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(RecipeBookListComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('plan 917: a staff user has no cost column and no ₪ amount; the owner keeps them', () => {
    mockUserSignal.set({ _id: 's1', businessRole: 'staff' })
    fixture.detectChanges()
    expect((component as any).columns_().map((c: { id: string }) => c.id)).not.toContain('cost')
    expect(fixture.nativeElement.querySelector('.col-cost')).toBeNull()
    expect(fixture.nativeElement.textContent).not.toContain('₪')
    mockUserSignal.set({ _id: 'o1', businessRole: 'owner' })
    fixture.detectChanges()
    expect((component as any).columns_().map((c: { id: string }) => c.id)).toContain('cost')
  })

  it('loads its own data, and shows its own loader with no empty state while the catalog loads (plan 896)', () => {
    expect(recipeData.ensureLoaded).toHaveBeenCalled()
    expect(dishData.ensureLoaded).toHaveBeenCalled()
    recipeData.loadState_.set('loading')
    fixture.detectChanges()
    const root = fixture.nativeElement as HTMLElement
    expect(root.querySelector('.rb-wait app-loader')).not.toBeNull()
    expect(root.querySelector('app-empty-state')).toBeNull()
  })

  it('a failed dish load shows the error instead of the rows, and retry reloads both (plan 779)', () => {
    const el = fixture.nativeElement as HTMLElement
    dishData.loadState_.set('failed')
    fixture.detectChanges()
    expect(el.querySelector('.recipe-grid-row')).toBeNull()
    expect(el.querySelector('app-empty-state')?.textContent).toContain('load_failed')
    el.querySelector<HTMLButtonElement>('app-empty-state button')!.click()
    expect(recipeData.retryLoad).toHaveBeenCalledTimes(1)
    expect(dishData.retryLoad).toHaveBeenCalledTimes(1)
  })

  it('offers one add-recipe action (AI window) and no separate paste entry (plan 474)', () => {
    const heroFab = TestBed.inject(HeroFabService) as unknown as { setPageActions: jasmine.Spy }
    const actions = heroFab.setPageActions.calls.mostRecent().args[0] as { labelKey: string }[]
    expect(actions.map((a) => a.labelKey)).toEqual(['add_recipe_ai'])
  })

  it('should compute filtered recipes from kitchen state', () => {
    const filtered = (component as any).filteredRecipes_()
    expect(filtered.length).toBe(1)
    expect(filtered[0].nameHebrew).toBe('סלט ירקות')
  })

  it('should aggregate allergens from product ingredients', () => {
    const recipe = mockRecipesSignal()[0]
    const allergens = (component as any).getRecipeAllergens(recipe)
    expect(allergens).toContain('gluten')
  })

  it('ADR 0041: a recipe whose allergens nobody checked is not shown as free of one', () => {
    ;(component as any).activeFilters_.set({ Allergens: ['nuts'] })
    expect((component as any).filteredRecipes_().length).toBe(1)
    mockProductsSignal.set([{ _id: 'p1', allergens: [], allergensUnchecked: true }] as never)
    expect((component as any).filteredRecipes_().length).toBe(0)
    mockProductsSignal.set([{ _id: 'p1', allergens: ['gluten'] }])
  })

  it('should change sort order when sort column is clicked', () => {
    ;(component as any).setSort('name')
    expect((component as any).sortBy_()).toBe('name')
    expect((component as any).sortOrder_()).toBe('asc')

    ;(component as any).setSort('name')
    expect((component as any).sortOrder_()).toBe('desc')

    ;(component as any).setSort('cost')
    expect((component as any).sortBy_()).toBe('cost')
    expect((component as any).sortOrder_()).toBe('asc')

    ;(component as any).setSort('dateAdded')
    expect((component as any).sortBy_()).toBe('dateAdded')
    expect((component as any).sortOrder_()).toBe('asc')
  })

  it('should format addedAt date or return placeholder when missing', () => {
    expect((component as any).formatAddedAt(undefined)).toBe('—')
    expect((component as any).formatAddedAt(1700000000000)).toMatch(/\d/)
  })

  it('should format updatedAt date-time or return placeholder when missing', () => {
    expect((component as any).formatUpdatedAtWithTime(undefined)).toBe('—')
    expect((component as any).formatUpdatedAtWithTime(1700000000000)).toMatch(/\d/)
  })

  it('should filter list when search input is set', () => {
    let filtered = (component as any).filteredRecipes_()
    expect(filtered.length).toBe(1)
    expect(filtered[0].nameHebrew).toBe('סלט ירקות')

    ;(component as any).searchQuery_.set('סלט')
    fixture.detectChanges()
    filtered = (component as any).filteredRecipes_()
    expect(filtered.length).toBe(1)

    ;(component as any).searchQuery_.set('לא קיים')
    fixture.detectChanges()
    filtered = (component as any).filteredRecipes_()
    expect(filtered.length).toBe(0)
  })

  it('shows the shared empty state when a search matches no recipe (plan 715)', () => {
    const el = fixture.nativeElement as HTMLElement
    ;(component as any).searchQuery_.set('zzzz')
    fixture.detectChanges()

    expect(el.querySelector('.rb-search-miss app-empty-state')).not.toBeNull()
    expect(el.querySelector('.no-results')).toBeNull()
  })

  it('should call deleteRecipe when delete is confirmed', async () => {
    const confirmModal = TestBed.inject(ConfirmModalService)
    ;(confirmModal.open as jasmine.Spy).and.returnValue(Promise.resolve(true))
    const stateService = TestBed.inject(KitchenStateService)
    ;(stateService.deleteRecipe as jasmine.Spy).and.returnValue(Promise.resolve())

    const recipe = mockRecipesSignal()[0]
    await (component as any).rowActions.remove(recipe)

    expect(confirmModal.open).toHaveBeenCalled()
    expect(stateService.deleteRecipe).toHaveBeenCalledWith(recipe)
  })

  it('should not call deleteRecipe when delete is cancelled', async () => {
    const confirmModal = TestBed.inject(ConfirmModalService)
    ;(confirmModal.open as jasmine.Spy).and.returnValue(Promise.resolve(false))
    const stateService = TestBed.inject(KitchenStateService)

    const recipe = mockRecipesSignal()[0]
    await (component as any).rowActions.remove(recipe)

    expect(stateService.deleteRecipe).not.toHaveBeenCalled()
  })

  describe('opening a recipe (plan 476)', () => {
    const open = (createdBy: string) => {
      const router = TestBed.inject(Router) as unknown as jasmine.SpyObj<Router>
      router.navigate.calls.reset()
      ;(component as any).onEditRecipe({ _id: 'r9', createdBy } as Recipe)
      return router.navigate
    }

    it("staff on someone else's recipe go to Cook View", () => {
      mockUserSignal.set({ _id: 's1', businessRole: 'staff' })
      expect(open('o1')).toHaveBeenCalledWith(['/cook', 'r9'])
    })

    it('staff on their own recipe go to the builder', () => {
      mockUserSignal.set({ _id: 's1', businessRole: 'staff' })
      expect(open('s1')).toHaveBeenCalledWith(['/recipe-builder', 'r9'])
    })

    it('owners go to the builder for any recipe', () => {
      mockUserSignal.set({ _id: 'o1', businessRole: 'owner' })
      expect(open('s1')).toHaveBeenCalledWith(['/recipe-builder', 'r9'])
    })
  })

  describe('an open allergen chip closes on a second press (2026-12-22)', () => {
    type Cells = {
      allergenExpand: { toggleOne(id: string): void; isExpanded(id: string): boolean }
      closeAllergenView(target: EventTarget | null): void
    }
    const wrapper = (id: string): HTMLElement => {
      const el = document.createElement('div')
      el.className = 'allergen-btn-wrapper'
      el.dataset['rowId'] = id
      const button = document.createElement('button')
      el.appendChild(button)
      return button
    }

    it('another row reporting the press as outside leaves the pressed row to its own toggle', () => {
      const cells = component as unknown as Cells
      cells.allergenExpand.toggleOne('r1')
      const press = wrapper('r1')
      // the pointer-down: every other row's wrapper reports it as an outside press
      cells.closeAllergenView(press)
      expect(cells.allergenExpand.isExpanded('r1')).toBeTrue()
      // the click: the chip's own toggle closes it
      cells.allergenExpand.toggleOne('r1')
      expect(cells.allergenExpand.isExpanded('r1')).toBeFalse()
    })

    it('a press on another row closes the open one, and a press outside every row closes all', () => {
      const cells = component as unknown as Cells
      cells.allergenExpand.toggleOne('r1')
      cells.closeAllergenView(wrapper('r2'))
      expect(cells.allergenExpand.isExpanded('r1')).toBeFalse()
      cells.allergenExpand.toggleOne('r1')
      cells.closeAllergenView(document.body)
      expect(cells.allergenExpand.isExpanded('r1')).toBeFalse()
    })
  })
})
