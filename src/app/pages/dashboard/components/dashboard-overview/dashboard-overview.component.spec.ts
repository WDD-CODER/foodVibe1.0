import { signal as modSignal } from '@angular/core'
import type { ModuleKey } from '@schemas/modules-pure'
import { ModuleService } from '@services/module.service'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal, WritableSignal } from '@angular/core'
import { Router } from '@angular/router'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'

import { DashboardOverviewComponent } from './dashboard-overview.component'
import { Inbox, LucideAngularModule } from 'lucide-angular'
import { DiagnosisCardComponent } from '../diagnosis-card/diagnosis-card.component'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { KitchenStateService } from '@services/kitchen-state.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { ActivityLogService, ActivityEntry, ActivityAction, ActivityEntityType } from '@services/activity-log.service'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { BusinessService } from '@services/business.service'
import { PermissionService } from '@services/permission.service'
import type { Business } from '@schemas/entities'
import { Product } from '@models/product.model'
import { Recipe } from '@models/recipe.model'
import { LoggingService } from '@services/logging.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'

/** Plan 620: every module on by default; a case sets `modulesOn` to turn some off. */
const ALL_MODULES: ModuleKey[] = ['events', 'event_logistics', 'frontdesk', 'ai_create']
const modulesOn = modSignal<ModuleKey[]>(ALL_MODULES)
const moduleStub = {
  provide: ModuleService,
  useValue: { has: (keys: ModuleKey | readonly ModuleKey[]) => [keys].flat().some((key) => modulesOn().includes(key)) }
}

describe('DashboardOverviewComponent', () => {
  let fixture: ComponentFixture<DashboardOverviewComponent>
  let component: DashboardOverviewComponent
  let mockRouter: jasmine.SpyObj<Router>
  let mockLoadSetupStatus: jasmine.Spy
  let mockActivityLog: jasmine.SpyObj<ActivityLogService>
  let mockProducts: WritableSignal<Product[]>
  let mockRecipes: WritableSignal<Recipe[]>
  let loadOnHand: jasmine.Spy<() => Promise<OnHandRow[]>>
  let logWarn: jasmine.Spy
  let mockIsLoggedIn: WritableSignal<boolean>
  let mockIsOwner: WritableSignal<boolean>
  let mockBusiness: WritableSignal<Business | null>
  let mockRecipeData: jasmine.SpyObj<Pick<RecipeDataService, 'getCount'>>
  let mockDishData: jasmine.SpyObj<Pick<DishDataService, 'getCount'>>

  const makeEntry = (overrides: Partial<ActivityEntry> = {}): ActivityEntry => ({
    id: 'e1',
    action: 'updated' as ActivityAction,
    entityType: 'product' as ActivityEntityType,
    entityId: 'p1',
    entityName: 'Test Product',
    timestamp: Date.now(),
    ...overrides
  })

  beforeEach(async () => {
    // The module list is shared by the whole file: reset it for every case, so a case that turns a module off
    // cannot change what a later, unrelated case renders (the specs run in random order).
    modulesOn.set(ALL_MODULES)
    mockProducts = signal<Product[]>([])
    mockRecipes = signal<Recipe[]>([])
    loadOnHand = jasmine.createSpy('loadOnHand').and.resolveTo([])
    logWarn = jasmine.createSpy('warn')
    mockIsLoggedIn = signal<boolean>(true)
    mockIsOwner = signal(false)
    mockBusiness = signal<Business | null>(null)

    mockRouter = jasmine.createSpyObj('Router', ['navigate'], { url: '/dashboard' })
    mockLoadSetupStatus = jasmine
      .createSpy('loadSetupStatus')
      .and.returnValue(Promise.resolve({ pricedProducts: 0, suppliers: 0, recipes: 0, events: 0, staff: 0 }))
    mockRouter.navigate.and.returnValue(Promise.resolve(true))

    mockActivityLog = jasmine.createSpyObj('ActivityLogService', ['syncFromStorage', 'getRecentEntriesFromStorage'])
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([])

    const mockKitchenState = {
      products_: mockProducts.asReadonly(),
      recipes_: mockRecipes.asReadonly(),
      suppliersById_: signal(new Map([['s1', { _id: 's1', nameHebrew: 'ירקות כהן' }]])),
      productsById_: signal(new Map()),
      suppliers_: signal([])
    }

    // totalRecipes_/unapprovedCount_ come from the lightweight /count endpoint now
    // (plan 304 M2), not kitchenState.recipes_() — default to 0 like a fresh signal.
    mockRecipeData = jasmine.createSpyObj('RecipeDataService', ['getCount'])
    mockRecipeData.getCount.and.resolveTo(0)
    mockDishData = jasmine.createSpyObj('DishDataService', ['getCount'])
    mockDishData.getCount.and.resolveTo(0)

    const mockTranslation = jasmine.createSpyObj('TranslationService', [
      'translate',
      'resolveUnit',
      'resolveCategory',
      'resolveAllergen',
      'resolveSectionCategory',
      'resolvePreparationCategory'
    ])
    mockTranslation.translate.and.callFake((k: string) => k)

    await TestBed.configureTestingModule({
      imports: [DashboardOverviewComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Inbox })],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        moduleStub,
        { provide: KitchenStateService, useValue: mockKitchenState },
        { provide: RecipeDataService, useValue: mockRecipeData },
        { provide: DishDataService, useValue: mockDishData },
        { provide: ActivityLogService, useValue: mockActivityLog },
        { provide: StockCountService, useValue: { loadOnHand } },
        {
          provide: LoggingService,
          useValue: { warn: logWarn, error: jasmine.createSpy('error'), info: jasmine.createSpy('info') }
        },
        {
          provide: UserService,
          // user_/isOwner_: the setup card (plan 431) reads them through PermissionService and BusinessService.
          useValue: {
            isLoggedIn: mockIsLoggedIn,
            user_: signal(null),
            isOwner_: signal(false),
            acting_: signal(null),
            homeModules_: signal([])
          }
        },
        { provide: PermissionService, useValue: { isOwner_: mockIsOwner.asReadonly(), can: () => mockIsOwner() } },
        {
          provide: BusinessService,
          useValue: {
            business_: mockBusiness.asReadonly(),
            loadSetupStatus: mockLoadSetupStatus
          }
        },
        { provide: Router, useValue: mockRouter },
        { provide: TranslationService, useValue: mockTranslation }
      ]
    })
      // The card's own links need a real router; this file mocks Router, so only its gate is kept (the card has its own spec).
      .overrideComponent(DiagnosisCardComponent, {
        set: { imports: [], template: '@if (visible()) { <section data-testid="diagnosis-card"></section> }' }
      })
      .compileComponents()

    fixture = TestBed.createComponent(DashboardOverviewComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('activeTab', 'overview')
    // Note: detectChanges() is called per-test so mock state is set before first render
  })

  it('draws no page header, only one hidden heading (plan 998)', () => {
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('app-page-header')).toBeNull()
    const headings = host.querySelectorAll('h1')
    expect(headings.length).toBe(1)
    expect(headings[0].classList).toContain('visually-hidden')
    expect(headings[0].textContent?.trim()).toBe('dashboard')
  })

  it('sets the width class on every card, so the cards share lines (plan 1045)', () => {
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    for (const selector of [
      '.dash-side > app-frontdesk-week-card',
      '.dash-side > app-diagnosis-card',
      'app-price-rises-card.dash-wide',
      'app-setup-checklist-card.dash-half',
      'app-front-desk-checklist-card.dash-half'
    ]) {
      expect(host.querySelector(`.dashboard-main > ${selector}`))
        .withContext(selector)
        .not.toBeNull()
    }
  })

  // --- Lifecycle ---

  it('holds the week card and then the diagnoses in one side column, before the prices (plan 1047)', () => {
    fixture.detectChanges()
    const host: HTMLElement = fixture.nativeElement

    const side = host.querySelector('.dashboard-main > .dash-side')!

    expect(Array.from(side.children, (el) => el.tagName.toLowerCase())).toEqual([
      'app-frontdesk-week-card',
      'app-diagnosis-card'
    ])
    expect(side.nextElementSibling?.tagName.toLowerCase()).toBe('app-price-rises-card')
  })

  it('should create', () => {
    fixture.detectChanges()
    expect(component).toBeTruthy()
  })

  it('should call syncFromStorage on init', () => {
    fixture.detectChanges()
    expect(mockActivityLog.syncFromStorage).toHaveBeenCalledTimes(1)
  })

  // --- KPI Signals ---

  it('should reflect totalProducts_ from signal', () => {
    fixture.detectChanges()
    mockProducts.set([{} as Product, {} as Product, {} as Product])
    fixture.detectChanges()
    const kpiVal = fixture.debugElement.query(By.css('[data-testid="kpi-total-products"] .c-stat-tile__value'))
    expect(kpiVal.nativeElement.textContent.trim()).toBe('3')
  })

  it('should reflect totalRecipes_ from the /count endpoint', async () => {
    // totalRecipes_ is fetched once in the constructor (plan 304 M2) — configure the
    // spy's resolved value before creating a fresh instance, not after.
    mockRecipeData.getCount.and.resolveTo(1)
    mockDishData.getCount.and.resolveTo(1)
    const freshFixture = TestBed.createComponent(DashboardOverviewComponent)
    freshFixture.componentRef.setInput('activeTab', 'overview')
    freshFixture.detectChanges()
    await freshFixture.whenStable()
    freshFixture.detectChanges()
    const kpiVal = freshFixture.debugElement.query(By.css('[data-testid="kpi-total-recipes"] .c-stat-tile__value'))
    expect(kpiVal.nativeElement.textContent.trim()).toBe('2')
  })

  // --- Low stock tile (plan 1038) ---

  describe('low stock tile', () => {
    const withMin = (id: string): Product => ({ _id: id, minStockLevel: 10 }) as Product
    const onHand = (productId: string, baseQuantity: number): OnHandRow => ({ productId, baseQuantity, countedAt: 1 })
    const text = (part: string) =>
      fixture.debugElement.query(By.css(`[data-testid="kpi-low-stock"] ${part}`)).nativeElement.textContent.trim()

    async function render(): Promise<void> {
      fixture = TestBed.createComponent(DashboardOverviewComponent)
      fixture.componentRef.setInput('activeTab', 'overview')
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    beforeEach(() => {
      mockProducts.set([
        withMin('low'),
        withMin('full'),
        withMin('never'),
        { _id: 'no-min', minStockLevel: 0 } as Product
      ])
      const translate = TestBed.inject(TranslationService).translate as jasmine.Spy
      translate.and.callFake((k: string) => (k === 'kpi_low_stock_below_uncounted' ? `${k} {n}` : k))
    })

    it('counts only the products under their minimum and names the ones never counted', async () => {
      loadOnHand.and.resolveTo([onHand('low', 4), onHand('full', 12), onHand('no-min', 0)])
      await render()
      expect(text('.c-stat-tile__value')).toBe('1')
      expect(text('.c-stat-tile__note')).toBe('kpi_low_stock_below_uncounted 1')
    })

    it('has the plain note when every such product was counted', async () => {
      loadOnHand.and.resolveTo([onHand('low', 4), onHand('full', 12), onHand('never', 10)])
      await render()
      expect(text('.c-stat-tile__value')).toBe('1')
      expect(text('.c-stat-tile__note')).toBe('kpi_low_stock_below')
    })

    it('shows no number before the stock on hand is known', async () => {
      loadOnHand.and.returnValue(new Promise<OnHandRow[]>(() => undefined))
      await render()
      expect(text('.c-stat-tile__value')).toBe('—')
      expect(text('.c-stat-tile__note')).toBe('kpi_low_stock_below')
    })

    it('shows no number and says so when the stock on hand cannot be read', async () => {
      loadOnHand.and.rejectWith(new Error('down'))
      await render()
      expect(text('.c-stat-tile__value')).toBe('—')
      expect(text('.c-stat-tile__note')).toBe('kpi_low_stock_unknown')
      expect(logWarn).toHaveBeenCalledTimes(1)
    })
  })

  it('should count unapproved recipes via the /count endpoint', async () => {
    mockRecipeData.getCount.and.callFake((filter?: string) => Promise.resolve(filter === 'unapproved' ? 1 : 2))
    mockDishData.getCount.and.callFake((filter?: string) => Promise.resolve(filter === 'unapproved' ? 1 : 1))
    const freshFixture = TestBed.createComponent(DashboardOverviewComponent)
    freshFixture.componentRef.setInput('activeTab', 'overview')
    freshFixture.detectChanges()
    await freshFixture.whenStable()
    freshFixture.detectChanges()
    const kpiVal = freshFixture.debugElement.query(By.css('[data-testid="kpi-unapproved"] .c-stat-tile__value'))
    expect(kpiVal.nativeElement.textContent.trim()).toBe('2')
  })

  it('ends the four tiles on one footer line, with the low stock note (plan 972)', () => {
    const host = fixture.nativeElement as HTMLElement
    host.style.display = 'block'
    host.style.inlineSize = '1200px'
    document.body.appendChild(host)
    fixture.detectChanges()
    // Media queries read the Karma window, not the host: pin the desktop row of four.
    host.querySelector<HTMLElement>('.kpi-grid')!.style.gridTemplateColumns = 'repeat(4, 1fr)'

    const tiles = Array.from(host.querySelectorAll('article.kpi-tile'), (el) => el.getBoundingClientRect())
    const feet = Array.from(host.querySelectorAll('.kpi-foot'), (el) => el.getBoundingClientRect())
    expect(tiles.length).toBe(4)
    expect(feet.length).toBe(4)
    for (const foot of feet) expect(Math.abs(foot.top - feet[0].top)).toBeLessThanOrEqual(1)
    for (const tile of tiles) expect(Math.abs(tile.height - tiles[0].height)).toBeLessThanOrEqual(1)
    host.remove()
  })

  it('keeps the tile title and number together, without browser margins (plan 989)', () => {
    const host = fixture.nativeElement as HTMLElement
    host.style.display = 'block'
    host.style.inlineSize = '360px'
    document.body.appendChild(host)
    fixture.detectChanges()
    host.querySelector<HTMLElement>('.kpi-grid')!.style.gridTemplateColumns = '1fr'

    const tiles = Array.from(host.querySelectorAll('article.kpi-tile'))
    expect(tiles.length).toBe(4)
    for (const tile of tiles) {
      const top = tile.querySelector('.c-stat-tile__top')!
      const value = tile.querySelector('.c-stat-tile__value')!
      for (const part of [tile.querySelector('.c-stat-tile__label')!, value]) {
        expect(getComputedStyle(part).marginBlockStart).toBe('0px')
        expect(getComputedStyle(part).marginBlockEnd).toBe('0px')
      }
      expect(value.getBoundingClientRect().top - top.getBoundingClientRect().bottom).toBeLessThanOrEqual(8)
    }
    host.remove()
  })

  // --- Activity ---

  it('should show empty state when no activity', () => {
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('[data-testid="activity-empty"]'))).not.toBeNull()
  })

  it('draws the empty feed as one compact empty state', () => {
    fixture.detectChanges()
    const empties = fixture.debugElement.queryAll(By.css('.activity-section app-empty-state'))
    expect(empties.length).toBe(1)
    expect((empties[0].nativeElement as HTMLElement).querySelector('.c-empty-state--compact')).not.toBeNull()
  })

  it('should render activity items when entries exist', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([makeEntry({ id: 'e1' }), makeEntry({ id: 'e2' })])
    fixture.detectChanges()
    const items = fixture.debugElement.queryAll(By.css('[data-testid="activity-item"]'))
    expect(items.length).toBe(2)
  })

  it('should not show empty state when activity exists', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([makeEntry()])
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('[data-testid="activity-empty"]'))).toBeNull()
  })

  // --- Navigation ---

  it('should navigate to /inventory on goToInventory', () => {
    fixture.detectChanges()
    fixture.debugElement.query(By.css('[data-testid="btn-view-inventory"]')).nativeElement.click()
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/inventory'])
  })

  it('should navigate to /inventory/add on goToAddProduct', () => {
    fixture.detectChanges()
    fixture.debugElement.query(By.css('[data-testid="btn-add-product"]')).nativeElement.click()
    // Plan 782: the product form gets the way back to the dashboard.
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/inventory', 'add'], {
      queryParams: { returnUrl: '/dashboard' }
    })
  })

  it('should navigate to /recipe-book on goToRecipeBook', () => {
    fixture.detectChanges()
    fixture.debugElement.query(By.css('[data-testid="btn-view-recipes"]')).nativeElement.click()
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/recipe-book'])
  })

  it('should navigate with filters param on goToRecipeBookUnapproved', () => {
    fixture.detectChanges()
    fixture.debugElement.query(By.css('[data-testid="btn-view-unapproved"]')).nativeElement.click()
    expect(mockRouter.navigate).toHaveBeenCalledWith(
      ['/recipe-book'],
      jasmine.objectContaining({ queryParams: { filters: 'Approved:false' } })
    )
  })

  it('opens the stock count screen on its below-minimum view from the low stock tile (plan 1038)', () => {
    fixture.detectChanges()
    const button = fixture.debugElement.query(By.css('[data-testid="btn-view-low-stock"]')).nativeElement as HTMLElement
    expect(button.textContent?.trim()).toBe('kpi_low_stock_open')
    button.click()
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/inventory/count'], { queryParams: { view: 'below' } })
  })

  // --- Change chips ---

  const fourChanges = [
    { field: 'price', label: 'activity_field_price', from: '10 ₪', to: '12 ₪' },
    { field: 'supplier', label: 'activity_field_supplier', from: 's1', to: 'gone' },
    { field: 'category', label: 'activity_field_category', to: 'vegetables' },
    { field: 'unit', label: 'activity_field_unit', from: 'kg', to: 'gram' }
  ]

  it('renders one line per change after a click with old/new values resolved', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([makeEntry({ changes: fourChanges })])
    fixture.detectChanges()
    expect(fixture.debugElement.queryAll(By.css('[data-testid="act-chip"]')).length).toBe(0)
    ;(fixture.debugElement.query(By.css('[data-testid="activity-item"]')).nativeElement as HTMLElement).click()
    fixture.detectChanges()
    const chips = fixture.debugElement.queryAll(By.css('[data-testid="act-chip"]'))
    expect(chips.length).toBe(4)
    const supplierChip = chips[1].nativeElement as HTMLElement
    expect(supplierChip.querySelector('.act-old')?.textContent?.trim()).toBe('ירקות כהן')
    expect(supplierChip.querySelector('.act-new')?.textContent?.trim()).toBe('activity_deleted_supplier')
    // created-only value: no struck-through old value, no arrow
    expect((chips[2].nativeElement as HTMLElement).querySelector('.act-old')).toBeNull()
    expect((chips[2].nativeElement as HTMLElement).querySelector('.act-arrow')).toBeNull()
  })

  it('drops changes whose before and after are identical', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([
      makeEntry({
        changes: [
          { field: 'price', label: 'activity_field_price', from: '10 ₪', to: '12 ₪' },
          { field: 'purchase_options', label: 'activity_field_purchase_options', from: 'kg, unit', to: 'kg, unit' }
        ]
      })
    ])
    fixture.detectChanges()
    ;(fixture.debugElement.query(By.css('[data-testid="activity-item"]')).nativeElement as HTMLElement).click()
    fixture.detectChanges()
    expect(fixture.debugElement.queryAll(By.css('[data-testid="act-chip"]')).length).toBe(1)
  })

  it('shows no chips for an update without changes', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([makeEntry({ changes: [] })])
    fixture.detectChanges()
    expect(fixture.debugElement.query(By.css('.act-changes'))).toBeNull()
  })

  it('expands an entry on click and collapses it on a second click or an outside click', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([makeEntry({ changes: fourChanges })])
    fixture.detectChanges()
    const item = fixture.debugElement.query(By.css('[data-testid="activity-item"]')).nativeElement as HTMLElement
    item.click()
    fixture.detectChanges()
    expect(item.classList.contains('is-expanded')).toBeTrue()
    item.click()
    fixture.detectChanges()
    expect(item.classList.contains('is-expanded')).toBeFalse()
    item.click()
    document.body.click()
    fixture.detectChanges()
    expect(item.classList.contains('is-expanded')).toBeFalse()
  })

  it('shows the time, kind icon, name and action tag of a row', () => {
    mockActivityLog.getRecentEntriesFromStorage.and.returnValue([
      makeEntry({ timestamp: new Date(2026, 11, 3, 14, 5).getTime() })
    ])
    fixture.detectChanges()
    const row = fixture.debugElement.query(By.css('[data-testid="activity-item"]')).nativeElement as HTMLElement
    expect(row.querySelector('[data-testid="act-time"]')?.textContent?.trim()).toBe('03/12 14:05')
    expect(row.querySelector('.act-text lucide-icon')).not.toBeNull()
    expect(row.querySelector('.activity-name')?.textContent?.trim()).toBeTruthy()
    expect(row.querySelector('.c-chip--tag')).not.toBeNull()
  })

  // --- Auth ---

  it('marks the add-product button aria-disabled (it says why) when not logged in', () => {
    mockIsLoggedIn.set(false)
    fixture.detectChanges()
    const btn = fixture.debugElement.query(By.css('[data-testid="btn-add-product"]'))
    expect(btn.nativeElement.getAttribute('aria-disabled')).toBe('true')
    expect(btn.nativeElement.classList).toContain('is-disabled')
    expect(btn.nativeElement.disabled).toBeFalse()
  })

  it('does not mark the add-product button disabled when logged in', () => {
    mockIsLoggedIn.set(true)
    fixture.detectChanges()
    const btn = fixture.debugElement.query(By.css('[data-testid="btn-add-product"]'))
    expect(btn.nativeElement.getAttribute('aria-disabled')).toBeNull()
  })

  // --- Modules (plan 620) ---

  describe('modules', () => {
    const has = (selector: string) => fixture.debugElement.query(By.css(selector)) !== null

    beforeEach(() => modulesOn.set(ALL_MODULES))

    it('shows the performance, week and front desk checklist cards with every module on', () => {
      fixture.detectChanges()
      expect(has('app-business-performance')).toBeTrue()
      expect(has('app-frontdesk-week-card')).toBeTrue()
      expect(has('app-front-desk-checklist-card')).toBeTrue()
    })

    it('hides the performance card without events', () => {
      modulesOn.set(['frontdesk', 'ai_create'])
      fixture.detectChanges()
      expect(has('app-business-performance')).toBeFalse()
      expect(has('app-frontdesk-week-card')).toBeTrue()
    })

    it('hides the week card and the front desk checklist without frontdesk', () => {
      modulesOn.set(['events', 'ai_create'])
      fixture.detectChanges()
      expect(has('app-frontdesk-week-card')).toBeFalse()
      expect(has('app-front-desk-checklist-card')).toBeFalse()
      expect(has('app-business-performance')).toBeTrue()
    })

    it('keeps the price rises card without frontdesk (plan 1038)', () => {
      modulesOn.set(['ai_create'])
      fixture.detectChanges()
      expect(has('app-price-rises-card.dash-wide')).toBeTrue()
      expect(has('app-frontdesk-week-card')).toBeFalse()
    })

    it('hides the diagnosis card without consultant_diag', () => {
      fixture.detectChanges()
      expect(has('[data-testid="diagnosis-card"]')).toBeFalse()
    })

    it('renders the diagnosis card with consultant_diag', () => {
      modulesOn.set([...ALL_MODULES, 'consultant_diag'])
      fixture.detectChanges()
      expect(has('[data-testid="diagnosis-card"]')).toBeTrue()
    })
  })

  // --- Opening details banner (plan 469) ---

  describe('opening details banner', () => {
    const BUSINESS = {
      _id: 'b1',
      name: 'x',
      ownerId: 'o1',
      createdAt: 1,
      internal: false,
      lastSyncedMasterVersion: 0
    } as Business
    const banner = () => fixture.debugElement.query(By.css('app-opening-details-banner'))
    const performance = () => fixture.debugElement.query(By.css('app-business-performance'))

    it('owner without opening details sees the banner and the performance area together, and is not redirected', () => {
      mockIsOwner.set(true)
      mockBusiness.set({ ...BUSINESS, baseline: undefined })
      fixture.detectChanges()
      expect(banner()).not.toBeNull()
      expect(performance()).not.toBeNull()
      expect(mockRouter.navigate).not.toHaveBeenCalled()
    })

    it('owner with a skipped ({}) or filled baseline sees the performance area and no banner', () => {
      mockIsOwner.set(true)
      mockBusiness.set({ ...BUSINESS, baseline: {} as Business['baseline'] })
      fixture.detectChanges()
      expect(banner()).toBeNull()
      expect(performance()).not.toBeNull()
      mockBusiness.set({ ...BUSINESS, baseline: { filledAt: 2, inquiriesPerMonth: 4 } })
      fixture.detectChanges()
      expect(banner()).toBeNull()
      expect(performance()).not.toBeNull()
    })

    it('staff without opening details: no banner, no navigation, no setup-status request, performance area shows', () => {
      mockIsOwner.set(false)
      mockBusiness.set({ ...BUSINESS, baseline: undefined })
      fixture.detectChanges()
      expect(banner()).toBeNull()
      expect(performance()).not.toBeNull()
      expect(mockRouter.navigate).not.toHaveBeenCalled()
      expect(mockLoadSetupStatus).not.toHaveBeenCalled()
    })

    it('shows the performance area while the business is still loading', () => {
      mockIsOwner.set(true)
      fixture.detectChanges()
      expect(banner()).toBeNull()
      expect(performance()).not.toBeNull()
    })
  })
})
