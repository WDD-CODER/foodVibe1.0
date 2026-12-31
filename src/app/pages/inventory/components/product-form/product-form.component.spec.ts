import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideHttpClient } from '@angular/common/http'
import { FormGroup, ReactiveFormsModule } from '@angular/forms'
import { ProductFormComponent } from './product-form.component'
import { ConversionService } from '@services/conversion.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UtilService } from '@services/util.service'
import { UserMsgService } from '@services/user-msg.service'
import { ActivatedRoute, convertToParamMap, DefaultUrlSerializer, Router, UrlTree } from '@angular/router'
import { firstValueFrom, of, Subject, take, takeUntil } from 'rxjs'
import { signal, computed } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { Product } from '@models/product.model'
import { TranslationService } from '@services/translation.service'
import { TranslationKeyModalService } from '@services/translation-key-modal.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { MasterPushService } from '@services/master-push.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { PHONE_SMALL_QUERY } from '@utils/breakpoints'

describe('ProductFormComponent', () => {
  let component: ProductFormComponent
  let fixture: ComponentFixture<ProductFormComponent>
  let mockRouter: jasmine.SpyObj<Router>
  let mockConversionService: jasmine.SpyObj<ConversionService>
  let mockUnitRegistry: jasmine.SpyObj<UnitRegistryService>
  // Same semantics as UnitRegistryService.awaitUnitCreated: one saved unit, null once the window closes.
  let unitSaved$: Subject<string>
  let productUnitSaved$: Subject<{ key: string; amount: number; basis: string }>
  let windowClosed$: Subject<void>

  // Signal Mocks for SoT
  const mockCategories = signal(['meat', 'dairy'])
  const mockAllergens = signal(['gluten', 'peanuts'])
  const mockUnitKeys = signal(['ק"ג', 'גרם'])
  const mockIsCreatorOpen = signal(false) // Add this signal mock
  const mockSuppliersSignal = signal<{ _id: string; nameHebrew: string }[]>([])
  beforeEach(async () => {
    mockRouter = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl', 'parseUrl'])
    mockRouter.parseUrl.and.callFake((url: string) => new DefaultUrlSerializer().parse(url))
    mockConversionService = jasmine.createSpyObj('ConversionService', [
      'handleWasteChange',
      'handleYieldChange',
      'getSuggestedPurchasePrice'
    ])
    mockConversionService.handleWasteChange.and.returnValue({ yieldFactor: 1 })
    mockConversionService.handleYieldChange.and.returnValue({ wastePercent: 0 })
    mockConversionService.getSuggestedPurchasePrice.and.returnValue(0)
    unitSaved$ = new Subject<string>()
    windowClosed$ = new Subject<void>()
    productUnitSaved$ = new Subject<{ key: string; amount: number; basis: string }>()
    mockUnitRegistry = jasmine.createSpyObj(
      'UnitRegistryService',
      ['getConversion', 'openUnitCreator', 'refreshFromStorage', 'awaitUnitCreated', 'awaitProductUnitAdded'],
      {
        allUnitKeys_: mockUnitKeys,
        isCreatorOpen_: mockIsCreatorOpen
      }
    )
    mockUnitRegistry.refreshFromStorage.and.returnValue(Promise.resolve())
    mockUnitRegistry.awaitUnitCreated.and.callFake(() =>
      firstValueFrom(unitSaved$.pipe(take(1), takeUntil(windowClosed$)), { defaultValue: null })
    )
    mockUnitRegistry.awaitProductUnitAdded.and.callFake(() =>
      firstValueFrom(productUnitSaved$.pipe(take(1), takeUntil(windowClosed$)), { defaultValue: null })
    )

    const mockMetadata = jasmine.createSpyObj('MetadataRegistryService', ['registerCategory'], {
      allCategories_: mockCategories,
      allAllergens_: mockAllergens
    })

    const mockUtil = jasmine.createSpyObj('UtilService', ['getEmptyProduct'])
    mockUtil.getEmptyProduct.and.returnValue({
      _id: '',
      nameHebrew: '',
      baseUnit: 'gram',
      categories: [],
      sources: [],
      purchaseOptions: [],
      yieldFactor: 1,
      allergens: [],
      minStockLevel: 0,
      expiryDaysDefault: 0
    } as Product)

    await TestBed.configureTestingModule({
      imports: [ProductFormComponent, ReactiveFormsModule, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: mockRouter },
        { provide: ConversionService, useValue: mockConversionService },
        { provide: UnitRegistryService, useValue: mockUnitRegistry },
        { provide: MetadataRegistryService, useValue: mockMetadata },
        { provide: UtilService, useValue: mockUtil },
        { provide: UserMsgService, useValue: {} },
        // Saving as an admin would open the "just me / everyone" dialog and hang the test.
        {
          provide: MasterPushService,
          useValue: { askScope: () => Promise.resolve('me'), pushProductToMaster: () => undefined }
        },
        {
          provide: KitchenStateService,
          useValue: {
            saveProduct: () => Promise.resolve(null),
            products_: signal<Product[]>([]),
            suppliers_: mockSuppliersSignal,
            suppliersById_: computed(() => new Map(mockSuppliersSignal().map((s) => [s._id, s])))
          }
        },
        {
          provide: ActivatedRoute,
          useValue: { data: of({ product: null }), params: of({}) }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k || '' } },
        { provide: TranslationKeyModalService, useValue: { open: () => Promise.resolve(null) } },
        { provide: AddSupplierFlowService, useValue: { open: () => Promise.resolve(null) } }
      ]
    }).compileComponents()

    fixture = TestBed.createComponent(ProductFormComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  describe('plan 604: label icons', () => {
    it('renders the category label icon at 16px', () => {
      const svg = (fixture.nativeElement as HTMLElement).querySelector(
        '.form-section--mandatory .product-field > label lucide-icon svg'
      )
      expect(svg?.getAttribute('width')).toBe('16')
    })
  })

  describe('goods bought with no VAT', () => {
    const box = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-testid="product-vat-zero"]')!
    const old = (over: Partial<Product> = {}) =>
      ({
        _id: 'p1',
        nameHebrew: 'עגבנייה',
        baseUnit: 'kg',
        categories: ['vegetables'],
        sources: [],
        purchaseOptions: [],
        yieldFactor: 1,
        allergens: [],
        minStockLevel: 0,
        expiryDaysDefault: 0,
        ...over
      }) as unknown as Product
    const load = (product: Product) => {
      component['hydrateForm'](product)
      fixture.detectChanges()
    }
    const savedProduct = async (): Promise<Product> => {
      const save = spyOn(TestBed.inject(KitchenStateService), 'saveProduct').and.returnValue(
        Promise.resolve(null as unknown as Product)
      )
      expect(await component.saveAndWait()).toBeTrue()
      return save.calls.mostRecent().args[0] as Product
    }

    it('an old product follows its category, and saving it stores no choice', async () => {
      load(old({ categories: ['meat'] }))
      expect(box().checked).toBeFalse()
      load(old())
      expect(box().checked).toBeTrue()
      expect('vatZeroRated' in (await savedProduct())).toBeFalse()
    })

    it('the choice of the owner wins over the category and is saved', async () => {
      load(old())
      box().click()
      fixture.detectChanges()
      expect(box().checked).toBeFalse()
      expect((await savedProduct()).vatZeroRated).toBeFalse()
      load(old({ vatZeroRated: false }))
      expect(box().checked).toBeFalse()
    })
  })

  describe('plan 712: shared frame and action row', () => {
    it('renders the title in the page header on the shared frame', () => {
      const el = fixture.nativeElement as HTMLElement
      expect(el.querySelector('.c-form-page')).not.toBeNull()
      expect(el.querySelector('app-page-header h1.ph-title')?.textContent).toContain('add_product_inventory_title')
    })

    it('Cancel is a light button and still calls the cancel handler', () => {
      const cancel = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '.c-form-actions button[type="button"]'
      )
      expect(cancel?.classList).toContain('c-btn-ghost')
      expect(cancel?.classList).not.toContain('c-btn-primary')
      const spy = spyOn(component as unknown as { onCancel(): void }, 'onCancel')
      cancel!.click()
      expect(spy).toHaveBeenCalled()
    })
  })

  describe('Form Logic: Waste & Yield Sync', () => {
    it('should update yield_factor when waste_percent changes', () => {
      mockConversionService.handleWasteChange.and.returnValue({ yieldFactor: 0.8 })

      const wasteCtrl = component['productForm_'].get('waste_percent_')
      wasteCtrl?.setValue(20)

      expect(component['productForm_'].get('yieldFactor')?.value).toBe(0.8)
    })
  })

  describe('plan 972: one field look per form', () => {
    it('gives the category box the same fill as the price field', () => {
      const el = fixture.nativeElement as HTMLElement
      document.body.appendChild(el)
      const container = el.querySelector<HTMLElement>('.product-form-container')!
      const box = el.querySelector<HTMLElement>('.form-section--mandatory .csd-box')!
      const price = el.querySelector<HTMLElement>('input[formControlName="buy_price_global_"]')!
      box.style.transition = 'none'
      price.style.transition = 'none'
      const probe = document.createElement('div')
      container.appendChild(probe)
      probe.style.backgroundColor = 'var(--bg-muted)'
      const muted = getComputedStyle(probe).backgroundColor
      probe.style.backgroundColor = 'var(--field-fill)'

      expect(getComputedStyle(probe).backgroundColor).toBe(muted)
      expect(getComputedStyle(box).backgroundColor).toBe(muted)
      expect(getComputedStyle(box).backgroundColor).toBe(getComputedStyle(price).backgroundColor)
      probe.remove()
      el.remove()
    })
  })

  describe('plan 976: waste and yield boxes and option tiles', () => {
    const el = () => fixture.nativeElement as HTMLElement
    const tracks = (node: Element) =>
      getComputedStyle(node)
        .gridTemplateColumns.split(' ')
        .filter((t) => t !== '').length
    const openWaste = () => {
      component['isExpandedWasteYield_'].set(true)
      fixture.detectChanges()
    }

    beforeEach(() => document.body.appendChild(fixture.nativeElement))
    afterEach(() => el().remove())

    it('the waste and yield grid has one column track', () => {
      openWaste()
      const grid = el().querySelector<HTMLElement>('.two-col-grid:not(.unit-extra-grid)')!
      expect(grid.querySelectorAll('.product-field.yield-logic').length).toBe(2)
      expect(getComputedStyle(grid).display).toBe('grid')
      expect(tracks(grid)).toBe(1)
    })

    it('each yield box is a centred grid with no row template', () => {
      openWaste()
      const boxes = el().querySelectorAll<HTMLElement>('.two-col-grid .product-field.yield-logic')
      expect(boxes.length).toBe(2)
      boxes.forEach((box) => {
        const css = getComputedStyle(box)
        expect(css.display).toBe('grid')
        expect(css.placeContent).toContain('center')
      })
      // A grid's computed row template is its resolved tracks, so the declared value is read from the rules.
      const declared: string[] = []
      const collect = (rules: CSSRuleList) => {
        for (const rule of Array.from(rules)) {
          if (
            rule instanceof CSSStyleRule &&
            rule.selectorText.includes('yield-logic') &&
            rule.style.gridTemplateRows
          ) {
            declared.push(rule.style.gridTemplateRows)
          } else if ('cssRules' in rule) {
            collect((rule as CSSGroupingRule).cssRules)
          }
        }
      }
      // In the full suite another spec can leave a cross-origin sheet (a web font): reading its rules throws, so skip it
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList
        try {
          rules = sheet.cssRules
        } catch {
          continue
        }
        collect(rules)
      }
      expect(declared).toEqual([])
    })

    it('a field inside the waste grid has no row gap; one outside keeps the space-2 gap', () => {
      openWaste()
      const probe = document.createElement('div')
      el().appendChild(probe)
      probe.style.rowGap = 'var(--space-2)'
      const space2 = getComputedStyle(probe).rowGap
      probe.remove()
      const inside = el().querySelector<HTMLElement>('.two-col-grid .product-field')!
      const outside = el().querySelector<HTMLElement>('.product-field.collapsible-field')!
      expect(parseFloat(getComputedStyle(inside).rowGap) || 0).toBe(0)
      expect(getComputedStyle(outside).rowGap).toBe(space2)
    })

    it('the suppliers and barcode pair of a purchase unit keeps two columns from 600 px', () => {
      if (window.innerWidth < 600) {
        pending('the window is narrower than 600 px, where the pair stacks by design')
        return
      }
      component['hydrateForm']({
        _id: 'p1',
        nameHebrew: 'קמח',
        baseUnit: 'kg',
        sources: [],
        purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg', supplierIds: [], barcode: '' }],
        categories: ['dry'],
        yieldFactor: 1,
        allergens: [],
        minStockLevel: 0,
        expiryDaysDefault: 0
      } as unknown as Product)
      fixture.detectChanges()
      el().querySelector<HTMLInputElement>('[data-testid="unit-extra-chip"]')!.click()
      fixture.detectChanges()
      const pair = el().querySelector<HTMLElement>('.two-col-grid.unit-extra-grid')!
      expect(tracks(pair)).toBe(2)
    })

    it('the option tiles are one column on the smallest phones and more above', () => {
      const tiles = el().querySelector<HTMLElement>('.form-section--optional')!
      if (window.matchMedia(PHONE_SMALL_QUERY).matches) {
        expect(tracks(tiles)).toBe(1)
      } else {
        expect(tracks(tiles)).toBeGreaterThan(1)
      }
    })
  })

  describe('plan 1043: the net cost sits beside its label', () => {
    it('starts the net cost box instead of spreading it', () => {
      const el = fixture.nativeElement as HTMLElement
      document.body.appendChild(el)
      component['productForm_'].patchValue({ buy_price_global_: 12 })
      component['isExpandedWasteYield_'].set(true)
      fixture.detectChanges()
      // A browser may report flex-start under another name, so compare with what it reports for that value.
      const probe = document.createElement('div')
      probe.style.justifyContent = 'flex-start'
      el.appendChild(probe)
      expect(getComputedStyle(el.querySelector('.cost-impact-alert')!).justifyContent).toBe(
        getComputedStyle(probe).justifyContent
      )
      probe.remove()
      el.remove()
    })
  })

  describe('Computed Calculations', () => {
    it('should calculate netUnitCost_ reactively from form values', fakeAsync(() => {
      // Set initial form state
      component['productForm_'].patchValue({
        buy_price_global_: 100,
        yieldFactor: 0.8
      })

      tick() // Let valueChanges stream through toSignal
      fixture.detectChanges()

      // Formula in code: price / yieldFactor => 100 / 0.8 = 125
      expect(component['netUnitCost_']()).toBe(125)
    }))

    it('keeps the net cost when the price control is disabled (staff price lock)', fakeAsync(() => {
      component['productForm_'].patchValue({ buy_price_global_: 12, yieldFactor: 1 })
      component['productForm_'].get('buy_price_global_')!.disable({ emitEvent: false })

      component['productForm_'].patchValue({ yieldFactor: 0.5 })
      tick()

      expect(component['netUnitCost_']()).toBe(24)
    }))
  })

  describe('Dynamic Purchase Options', () => {
    it('should add a new purchase option and sync suggested price on unit change', () => {
      // 1. Setup the global price
      component['productForm_'].patchValue({ buy_price_global_: 10 })

      // 2. Configure the EXISTING spies instead of re-creating the object
      mockUnitRegistry.getConversion.and.returnValue(1000)
      mockConversionService.getSuggestedPurchasePrice.and.returnValue(10000)

      // 3. Act
      ;(component as any).addPurchaseOption()
      const options = component.purchaseOptions_
      const firstRow = options.at(0)

      // 4. Trigger unit change - this calls getConversion and getSuggestedPurchasePrice
      firstRow.get('unitSymbol')?.setValue('kg')

      // 5. Assert — conversionRate = base units per 1 purchase unit; kg/kg => 1
      expect(firstRow.get('conversionRate')?.value).toBe(1)
      expect(firstRow.get('priceOverride')?.value).toBe(10000)
    })
  })

  // Plan 377 — an auto-filled price must not be saved as a special price.
  describe('Special purchase price on save', () => {
    it('saves priceOverride only for rows with "special price" ticked', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      const form = component['productForm_']
      form.patchValue({ productName: 'בצל', baseUnit: 'kg', buy_price_global_: 10, categories: ['vegetables'] })
      const add = (component as unknown as { addPurchaseOption: (o: object) => void }).addPurchaseOption.bind(component)
      add({ unitSymbol: 'jar', conversionRate: 0.5, uom: 'kg' })
      add({ unitSymbol: 'box', conversionRate: 2, uom: 'kg', priceOverride: 7 })
      // The auto-filled price the row keeps while "special price" is off.
      component.purchaseOptions_.at(0).patchValue({ priceOverride: 10 }, { emitEvent: false })

      expect(await component.saveAndWait()).toBe(true)
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.purchaseOptions.map((o) => o.priceOverride)).toEqual([0, 7])
    })
  })

  // Plan 649 — a source whose supplier is not in the business's list never shows an id and never blocks a save.
  describe('plan 649: unknown supplier', () => {
    it('shows supplier_unknown, never the id', () => {
      expect(component['supplierDisplayFn']('ghost-id-123')).toBe('supplier_unknown')
    })

    it('saves a product with such a source and keeps its price', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      component['productForm_'].patchValue({
        productName: 'בצל',
        baseUnit: 'kg',
        supplierIds_: ['ghost-id-123'],
        supplierPrices_: { 'ghost-id-123': 12.5 }
      })
      expect(await component.saveAndWait()).toBe(true)
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.sources.map((s) => [s.supplierId, s.price])).toEqual([['ghost-id-123', 12.5]])
    })
  })

  describe('plan 540: server refusal', () => {
    it('a 400 too_big on nameHebrew marks the name field', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      spyOn(kitchen, 'saveProduct').and.returnValue(
        Promise.reject(
          new HttpErrorResponse({
            status: 400,
            url: '/api/v1/data/products',
            error: { error: 'Validation failed', issues: [{ path: 'nameHebrew', code: 'too_big', message: 'Too big' }] }
          })
        )
      )
      component['productForm_'].patchValue({ productName: 'בצל', baseUnit: 'kg' })
      expect(await component.saveAndWait()).toBe(false)
      expect(component['validationErrors_']()['productName']).toBe('server_field_too_long')
    })
  })

  // Plan 438 — a product needs a name and a base unit, nothing else.
  describe('Lean entry (plan 438)', () => {
    it('saves with only a name and a base unit', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      component['productForm_'].patchValue({ productName: 'בצל ירוק', baseUnit: 'kg', buy_price_global_: null })
      expect(await component.saveAndWait()).toBe(true)
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.sources).toEqual([])
      expect(saved.categories).toEqual([])
      expect(saved.yieldFactor).toBe(1)
    })

    it('an empty name fails with field_name_required', async () => {
      ;(TestBed.inject(UserMsgService) as unknown as { onSetErrorMsg: () => void }).onSetErrorMsg = () => undefined
      component['productForm_'].patchValue({ productName: '', baseUnit: 'kg' })
      expect(await component.saveAndWait()).toBe(false)
      const errors = component['validationErrors_']()
      expect(errors['productName']).toBe('field_name_required')
      expect(errors['buy_price_global_']).toBeUndefined()
      expect(errors['categories']).toBeUndefined()
    })

    it('no base unit fails with field_unit_required', async () => {
      ;(TestBed.inject(UserMsgService) as unknown as { onSetErrorMsg: () => void }).onSetErrorMsg = () => undefined
      component['productForm_'].patchValue({ productName: 'בצל ירוק', baseUnit: '' })
      expect(await component.saveAndWait()).toBe(false)
      const errors = component['validationErrors_']()
      expect(errors['baseUnit']).toBe('field_unit_required')
      expect(errors['buy_price_global_']).toBeUndefined()
      expect(errors['categories']).toBeUndefined()
    })
  })

  // Plan 651 — «הוספת מוצר חדש» from the stock count: the name is filled in; save and back return to the count.
  describe('plan 651: ?name= and returnUrl', () => {
    const withQuery = (query: Record<string, string>): ProductFormComponent => {
      const route = TestBed.inject(ActivatedRoute) as unknown as { snapshot?: unknown }
      route.snapshot = { queryParamMap: convertToParamMap(query) }
      const next = TestBed.createComponent(ProductFormComponent)
      next.detectChanges()
      return next.componentInstance
    }

    /** The URL the form went to last, as text. */
    const wentTo = (): string => {
      const target = mockRouter.navigateByUrl.calls.mostRecent().args[0] as string | UrlTree
      return typeof target === 'string' ? target : new DefaultUrlSerializer().serialize(target)
    }

    it('?name= fills the name', () => {
      const next = withQuery({ name: 'אבוקדו' })
      expect(next['productForm_'].getRawValue().productName).toBe('אבוקדו')
    })

    it('with returnUrl, save goes back with the new product id as ?addedProduct=', async () => {
      const next = withQuery({ name: 'אבוקדו', returnUrl: '/inventory/count' })
      const kitchen = TestBed.inject(KitchenStateService)
      spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve({ _id: 'new1' } as unknown as Product))
      next['productForm_'].patchValue({ baseUnit: 'kg' })
      next['onSubmit']()
      await fixture.whenStable()
      await Promise.resolve()
      expect(wentTo()).toBe('/inventory/count?addedProduct=new1')
    })

    it('with returnUrl, back goes to it; an outside address is ignored', () => {
      withQuery({ returnUrl: '/inventory/count' })['onCancel']()
      expect(wentTo()).toBe('/inventory/count')
      withQuery({ returnUrl: 'https://evil.example' })['onCancel']()
      expect(wentTo()).toBe('/inventory/list')
    })

    it('plan 782: a returnUrl with a query string goes back intact', () => {
      withQuery({ returnUrl: '/recipe-book?q=a' })['onCancel']()
      expect(wentTo()).toBe('/recipe-book?q=a')
    })
  })

  describe('Add a unit from a dropdown (plan 418)', () => {
    it('opens the unit window with the typed name', () => {
      component['pendingAddName_'].set('צנצנת')
      component['onBaseUnitValueChange']('NEW_UNIT')
      expect(mockUnitRegistry.openUnitCreator).toHaveBeenCalledWith({ prefillName: 'צנצנת' })
      expect(component['pendingAddName_']()).toBe('')
    })

    it('fills the base unit with the unit saved in the window', fakeAsync(() => {
      component['onBaseUnitValueChange']('NEW_UNIT')
      unitSaved$.next('jar')
      tick()
      expect(component['productForm_'].get('baseUnit')?.value).toBe('jar')
    }))

    it('after a cancel, a unit added later elsewhere does not fill the cancelled field', fakeAsync(() => {
      component['addPurchaseOption']()
      component['onBaseUnitValueChange']('NEW_UNIT')
      windowClosed$.next() // cancel
      tick()
      component['onUomValueChange']('NEW_UNIT', 0)
      unitSaved$.next('jar')
      tick()
      expect(component['productForm_'].get('baseUnit')?.value).toBe('kg') // restored, a string
      expect(component.purchaseOptions_.at(0).get('uom')?.value).toBe('jar')
    }))
  })

  // Plan 423 - a purchase unit's weight belongs to the product it is added to.
  describe('Purchase units carry this product own weight (plan 423)', () => {
    const rowAt = (i: number) => component.purchaseOptions_.at(i)

    beforeEach(() => {
      mockUnitRegistry.getConversion.and.callFake((k: string) => ({ kg: 1000, gram: 1, jar: 500 })[k] ?? 1)
      component['productForm_'].patchValue({ productName: 'חמוצים', baseUnit: 'kg' })
    })

    it('choosing an existing custom unit leaves the amount empty and compares to the base unit', () => {
      component['addPurchaseOption']()
      rowAt(0).get('unitSymbol')?.setValue('jar')
      expect(rowAt(0).get('conversionRate')?.value).toBeNull()
      expect(rowAt(0).get('uom')?.value).toBe('kg')
    })

    it('choosing a system unit fills the exact amount', () => {
      component['addPurchaseOption']()
      rowAt(0).get('unitSymbol')?.setValue('gram')
      expect(rowAt(0).get('conversionRate')?.value).toBe(0.001)
      rowAt(0).get('unitSymbol')?.setValue('kg')
      expect(rowAt(0).get('conversionRate')?.value).toBe(1)
    })

    it('add new unit opens the window in product mode with the product name and base unit', () => {
      component['addPurchaseOption']()
      component['onUnitSymbolValueChange']('NEW_UNIT', 0)
      expect(mockUnitRegistry.openUnitCreator).toHaveBeenCalledWith(
        jasmine.objectContaining({ forProduct: { name: 'חמוצים', baseUnit: 'kg' } })
      )
    })

    it('add new unit then add: the row holds the typed amount, its basis and the new key', fakeAsync(() => {
      component['addPurchaseOption']()
      component['onUnitSymbolValueChange']('NEW_UNIT', 0)
      productUnitSaved$.next({ key: 'jar', amount: 350, basis: 'gram' })
      tick()
      expect(rowAt(0).value).toEqual(jasmine.objectContaining({ unitSymbol: 'jar', conversionRate: 350, uom: 'gram' }))
    }))

    it('add new unit then cancel: the row keeps its previous unit, amount and basis (strings, not numbers)', fakeAsync(() => {
      component['addPurchaseOption']({ unitSymbol: 'gram', conversionRate: 1, uom: 'gram' })
      rowAt(0).get('unitSymbol')?.setValue('NEW_UNIT')
      component['onUnitSymbolValueChange']('NEW_UNIT', 0)
      expect(rowAt(0).get('unitSymbol')?.value).toBe('')
      windowClosed$.next() // cancel
      tick()
      expect(rowAt(0).get('unitSymbol')?.value).toBe('gram')
      expect(rowAt(0).get('conversionRate')?.value).toBe(1)
      expect(rowAt(0).get('uom')?.value).toBe('gram')
    }))

    it('base unit: add new unit then cancel keeps what it showed; then add selects the new unit', fakeAsync(() => {
      component['onBaseUnitValueChange']('NEW_UNIT')
      expect(component['productForm_'].get('baseUnit')?.value).toBe('')
      windowClosed$.next()
      tick()
      expect(component['productForm_'].get('baseUnit')?.value).toBe('kg')
      component['onBaseUnitValueChange']('NEW_UNIT')
      unitSaved$.next('crate')
      tick()
      expect(component['productForm_'].get('baseUnit')?.value).toBe('crate')
    }))
  })

  describe('Plan 461 - purchase row and failed save', () => {
    const rowEl = (sel: string) => (fixture.nativeElement as HTMLElement).querySelector(sel)

    it('a new purchase row shows only the unit box until a unit is chosen', () => {
      component['addPurchaseOption']()
      fixture.detectChanges()
      expect(rowEl('.row-unit')).not.toBeNull()
      expect(rowEl('.row-qty')).toBeNull()
      expect(rowEl('.row-uom')).toBeNull()
      expect(rowEl('.price-override-wrapper')).toBeNull()
      expect(rowEl('.row-del')).not.toBeNull()
      component['purchaseOptions_'].at(0).get('unitSymbol')?.setValue('gram')
      fixture.detectChanges()
      expect(rowEl('.row-qty')).not.toBeNull()
      expect(rowEl('.row-uom')).not.toBeNull()
      expect(rowEl('.price-override-wrapper')).not.toBeNull()
    })

    it('a failed save names the invalid fields, stays on the page and marks the rows', async () => {
      const onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
      component['userMsgService'].onSetErrorMsg = onSetErrorMsg
      component['addPurchaseOption']()
      const saved = await component.saveAndWait()
      expect(saved).toBeFalse()
      expect(onSetErrorMsg).toHaveBeenCalledWith('form_has_errors_fields')
      expect(component.isSubmitted).toBeTrue()
    })

    it('the name box shows the duplicate message when the name is taken', () => {
      const name = component['productForm_'].get('productName')
      name?.setValue('עגבניה')
      name?.setErrors({ duplicateName: true })
      name?.markAsDirty()
      fixture.detectChanges()
      expect((fixture.nativeElement as HTMLElement).querySelector('.c-field-error')?.textContent?.trim()).toBe(
        'duplicate_product_name_error'
      )
      expect((fixture.nativeElement as HTMLElement).querySelector('input.c-input--invalid')).not.toBeNull()
    })
  })

  describe('plan 881: purchase units with suppliers, a barcode and a waiting amount', () => {
    const el = () => fixture.nativeElement as HTMLElement
    const query = <T extends Element>(selector: string) => el().querySelector<T>(selector)
    const hydrate = (extra: Partial<Product>) =>
      component['hydrateForm']({
        _id: 'p1',
        nameHebrew: 'קמח',
        baseUnit: 'kg',
        sources: [],
        purchaseOptions: [],
        categories: [],
        yieldFactor: 1,
        allergens: [],
        minStockLevel: 0,
        expiryDaysDefault: 0,
        ...extra
      })

    it('a purchase unit holds suppliers and a barcode, and the chip starts on', async () => {
      mockSuppliersSignal.set([{ _id: 's1', nameHebrew: 'ספק א' }])
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      const option = {
        unitSymbol: 'crate',
        conversionRate: 10,
        uom: 'kg',
        supplierIds: ['s1'],
        barcode: '7290000000001'
      }
      hydrate({ purchaseOptions: [option] })
      fixture.detectChanges()
      expect(query<HTMLInputElement>('[data-testid="unit-extra-chip"]')?.checked).toBeTrue()
      expect(query('[data-testid="unit-extra-fields"]')?.textContent).toContain('ספק א')
      expect(await component.saveAndWait()).toBeTrue()
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.purchaseOptions).toEqual([{ ...option, priceOverride: 0 }])
      mockSuppliersSignal.set([])
    })

    it('a bad barcode shows the small red notice next to the field', () => {
      hydrate({ purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg' }] })
      fixture.detectChanges()
      expect(query('[data-testid="unit-extra-fields"]')).toBeNull()
      query<HTMLInputElement>('[data-testid="unit-extra-chip"]')!.click()
      fixture.detectChanges()
      const box = query<HTMLInputElement>('input#unit-barcode-0')!
      box.value = '12'
      box.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      expect(box.closest('app-form-field')?.querySelector('.c-field-error')?.textContent?.trim()).toBe(
        'purchase_unit_barcode_invalid'
      )
      expect(component['productForm_'].valid).toBeFalse()
    })

    it('a waiting unit opens as a row that needs its amount, and saving makes it a purchase unit', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      hydrate({ pendingUnits: [{ unitSymbol: 'crate', price: 54, at: 1 }] })
      fixture.detectChanges()
      const row = component.purchaseOptions_.at(0)
      expect(row.get('unitSymbol')?.value).toBe('crate')
      expect(row.get('conversionRate')?.value).toBeNull()
      expect(query('.row-qty .c-field-error')?.textContent?.trim()).toBe('purchase_unit_amount_needed')
      expect(component.hasRealChanges()).toBeFalse()
      row.get('conversionRate')?.setValue(10)
      expect(await component.saveAndWait()).toBeTrue()
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.purchaseOptions[0]).toEqual(jasmine.objectContaining({ unitSymbol: 'crate', conversionRate: 10 }))
      expect(saved.pendingUnits).toEqual([])
    })

    it('a price saved without a supplier has its own row and moves to the chosen supplier', async () => {
      const kitchen = TestBed.inject(KitchenStateService)
      const saveSpy = spyOn(kitchen, 'saveProduct').and.returnValue(Promise.resolve(null as unknown as Product))
      hydrate({
        sources: [
          { supplierId: 's1', price: 8 },
          { supplierId: '', price: 100 }
        ]
      })
      fixture.detectChanges()
      expect(query('[data-testid="no-supplier-price"]')?.textContent).toContain('import_no_supplier')
      component['onAssignSupplier']('s2')
      expect(await component.saveAndWait()).toBeTrue()
      const saved = saveSpy.calls.mostRecent().args[0] as Product
      expect(saved.sources.map((s) => [s.supplierId, s.price])).toEqual([
        ['s1', 8],
        ['s2', 100]
      ])
    })
  })

  // Plan 888 - purchase-unit rows: equal boxes, the special-price question on leaving the box, the ₪ prefix.
  describe('plan 888: purchase-unit rows polish', () => {
    const el = () => fixture.nativeElement as HTMLElement
    const query = <T extends Element>(selector: string) => el().querySelector<T>(selector)
    const hydrate = (option: Record<string, unknown>) => {
      component['hydrateForm']({
        _id: 'p1',
        nameHebrew: 'קמח',
        baseUnit: 'kg',
        sources: [],
        purchaseOptions: [option],
        categories: ['dry'],
        yieldFactor: 1,
        allergens: [],
        minStockLevel: 0,
        expiryDaysDefault: 0
      } as unknown as Product)
      fixture.detectChanges()
    }
    const specialRow = () => hydrate({ unitSymbol: 'crate', conversionRate: 10, uom: 'kg', priceOverride: 50 })
    const box = () => query<HTMLElement>('.scaling-box')!
    const priceInput = () => query<HTMLInputElement>('.override-input')!
    const qtyInput = () => query<HTMLInputElement>('.row-qty input')!
    const nameInput = () => query<HTMLInputElement>('[formControlName="productName"]')!
    /** A row with a special price, once the form's own first focus (the name box) has happened. */
    const openSpecialRow = async () => {
      specialRow()
      await fixture.whenStable()
    }
    /** Real focus moves: the browser sends focusout with the element that gets focus as relatedTarget. */
    const typePrice = (value: number) => {
      const input = priceInput()
      input.focus()
      input.value = String(value)
      input.dispatchEvent(new Event('input'))
    }
    let confirmOpen: jasmine.Spy

    beforeEach(() => {
      document.body.appendChild(fixture.nativeElement)
      confirmOpen = spyOn(TestBed.inject(ConfirmModalService), 'open').and.returnValue(Promise.resolve(true))
    })

    afterEach(() => (fixture.nativeElement as HTMLElement).remove())

    it('the suppliers box and the barcode box have the same height, empty and with one chip', () => {
      mockSuppliersSignal.set([{ _id: 's1', nameHebrew: 'ספק א' }])
      hydrate({ unitSymbol: 'crate', conversionRate: 10, uom: 'kg', supplierIds: [], barcode: '' })
      query<HTMLInputElement>('[data-testid="unit-extra-chip"]')!.click()
      fixture.detectChanges()
      const height = (selector: string) =>
        query<HTMLElement>('[data-testid="unit-extra-fields"] ' + selector)!.getBoundingClientRect().height
      const barcode = height('input.unit-barcode')
      expect(barcode).toBeGreaterThan(0)
      expect(height('app-custom-multi-select fieldset > button')).toBeCloseTo(barcode, 0)
      component.purchaseOptions_.at(0).get('supplierIds')?.setValue(['s1'])
      fixture.detectChanges()
      expect(query('[data-testid="unit-extra-fields"] .c-chip')).not.toBeNull()
      expect(height('app-custom-multi-select fieldset > button')).toBeCloseTo(barcode, 0)
      mockSuppliersSignal.set([])
    })

    it('moving from the special price to another field of the same box asks nothing', async () => {
      await openSpecialRow()
      typePrice(60)
      qtyInput().focus()
      await fixture.whenStable()
      expect(document.activeElement).toBe(qtyInput())
      expect(confirmOpen).not.toHaveBeenCalled()
    })

    it('a typed special price survives a quantity edit in the same box, and leaving the box asks about it', async () => {
      await openSpecialRow()
      typePrice(60)
      const qty = qtyInput()
      qty.focus()
      qty.value = '20'
      qty.dispatchEvent(new Event('input'))
      expect(component.purchaseOptions_.at(0).get('conversionRate')?.value).toBe(20)
      expect(component.purchaseOptions_.at(0).get('priceOverride')?.value).toBe(60)
      nameInput().focus()
      await fixture.whenStable()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(component.purchaseOptions_.at(0).get('priceOverride')?.value).toBe(60)
    })

    it('after the price is settled, a quantity edit sets the price from the quantity again', async () => {
      confirmOpen.and.returnValue(Promise.resolve(false))
      await openSpecialRow()
      typePrice(60)
      nameInput().focus()
      await fixture.whenStable()
      const row = component.purchaseOptions_.at(0) as FormGroup
      const before = row.get('priceOverride')?.value
      row.get('conversionRate')?.setValue(20)
      expect(row.get('priceOverride')?.value).not.toBe(60)
      expect(row.get('priceOverride')?.value).toBe(component['getConventionalPriceForGroup_'](row))
      expect(before).not.toBe(60)
    })

    it('leaving the box for another part of the page asks once', async () => {
      await openSpecialRow()
      typePrice(60)
      qtyInput().focus()
      nameInput().focus()
      qtyInput().focus()
      nameInput().focus()
      await fixture.whenStable()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(confirmOpen.calls.mostRecent().args[0]).toBe('save_price_confirm')
      expect(component.purchaseOptions_.at(0).get('priceOverride')?.value).toBe(60)
    })

    it('answering no puts the conventional price back', async () => {
      confirmOpen.and.returnValue(Promise.resolve(false))
      await openSpecialRow()
      mockConversionService.getSuggestedPurchasePrice.and.returnValue(40)
      component['productForm_'].get('buy_price_global_')?.setValue(4, { emitEvent: false })
      typePrice(60)
      nameInput().focus()
      await fixture.whenStable()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(component.purchaseOptions_.at(0).get('priceOverride')?.value).toBe(40)
    })

    it('pressing Save while the special price has focus saves the typed price and asks nothing', async () => {
      const saveSpy = spyOn(TestBed.inject(KitchenStateService), 'saveProduct').and.returnValue(
        Promise.resolve(null as unknown as Product)
      )
      await openSpecialRow()
      typePrice(60)
      query<HTMLButtonElement>('button[type="submit"]')!.focus()
      expect(await component.saveAndWait()).toBeTrue()
      await fixture.whenStable()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect((saveSpy.calls.mostRecent().args[0] as Product).purchaseOptions[0].priceOverride).toBe(60)
    })

    it('a browser that does not focus the pressed Save button (no relatedTarget) asks nothing either', async () => {
      await openSpecialRow()
      typePrice(60)
      const save = query<HTMLButtonElement>('button[type="submit"]')!
      save.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      priceInput().blur()
      await fixture.whenStable()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(component.purchaseOptions_.at(0).get('priceOverride')?.value).toBe(60)
    })

    it('without a press on Save, focus lost to nothing asks', async () => {
      await openSpecialRow()
      typePrice(60)
      priceInput().blur()
      await fixture.whenStable()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
    })

    it('the special-price row has no divider and the ₪ sign is inside the price box, before the input', () => {
      specialRow()
      const wrapper = query<HTMLElement>('.price-override-wrapper')!
      expect(getComputedStyle(wrapper).borderInlineEndStyle).toBe('none')
      const priceBox = priceInput().parentElement!
      expect(priceBox.classList).toContain('c-input-wrapper')
      const sign = priceBox.querySelector('.math-text')!
      expect(sign.textContent?.trim()).toBe('₪')
      expect(sign.getAttribute('aria-hidden')).toBe('true')
      expect(sign.compareDocumentPosition(priceInput()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(box().getAttribute('tabindex')).toBe('-1')
    })
  })

  describe('plan 929: a unit change keeps the real price', () => {
    let toast: jasmine.Spy
    const form = (): FormGroup => component['productForm_']
    beforeEach(() => {
      toast = jasmine.createSpy('onSetSuccessMsg')
      ;(TestBed.inject(UserMsgService) as unknown as { onSetSuccessMsg: jasmine.Spy }).onSetSuccessMsg = toast
      form().patchValue({ baseUnit: 'gram' })
    })

    it('converts the supplier prices, the plain price and the no-supplier price inside the family, with one message', () => {
      form().patchValue({
        supplierIds_: ['s1', 's2'],
        supplierPrices_: { s1: 0.005, s2: 0.0042 },
        buy_price_global_: 0.0042,
        noSupplierPrice_: 0.005
      })
      form().patchValue({ baseUnit: 'kg' })
      expect(form().get('supplierPrices_')?.value).toEqual({ s1: 5, s2: 4.2 })
      expect(form().get('buy_price_global_')?.value).toBe(4.2)
      expect(form().get('noSupplierPrice_')?.value).toBe(5)
      expect(toast).toHaveBeenCalledTimes(1)
      expect(toast.calls.mostRecent().args[0]).toBe('price_converted_to_unit')
    })

    it('keeps every price and says nothing across families', () => {
      form().patchValue({ baseUnit: 'kg', supplierPrices_: { s1: 5 }, buy_price_global_: 5 })
      toast.calls.reset()
      form().patchValue({ baseUnit: 'unit' })
      expect(form().get('supplierPrices_')?.value).toEqual({ s1: 5 })
      expect(form().get('buy_price_global_')?.value).toBe(5)
      expect(toast).not.toHaveBeenCalled()
    })

    it('does not convert when a saved product is opened', () => {
      const hydrate = (component as unknown as { hydrateForm: (p: Product) => void }).hydrateForm.bind(component)
      hydrate({
        _id: 'p1',
        nameHebrew: 'סוכר',
        baseUnit: 'gram',
        categories: [],
        sources: [{ supplierId: 's1', price: 0.005 }],
        purchaseOptions: [],
        yieldFactor: 1,
        allergens: []
      } as unknown as Product)
      expect(form().get('buy_price_global_')?.value).toBe(0.005)
      expect(toast).not.toHaveBeenCalled()
    })

    it('shows the no-supplier hint while a price is above 0 with no supplier, and not after a supplier is picked', () => {
      const hint = (): string | null =>
        (fixture.nativeElement as HTMLElement).querySelector('.form-field__hint')?.textContent?.trim() ?? null
      form().patchValue({ buy_price_global_: 6 })
      fixture.detectChanges()
      expect(hint()).toBe('price_no_supplier_hint')
      form().patchValue({ supplierIds_: ['s1'], supplierPrices_: { s1: 6 } })
      fixture.detectChanges()
      expect(hint()).toBeNull()
    })
  })

  describe('Allergen Management', () => {
    it('should toggle allergens in the form control', () => {
      const ctrl = component['productForm_'].get('allergens')
      ;(component as any).toggleAllergen('gluten')
      expect(ctrl?.value).toContain('gluten')
      ;(component as any).toggleAllergen('gluten')
      expect(ctrl?.value).not.toContain('gluten')
    })
  })

  describe('form rhythm (plan 990)', () => {
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement

    /** The computed value of one declaration, so a token is compared as the browser resolves it. */
    function resolved(property: 'background-color' | 'padding-left', value: string): string {
      const probe = document.createElement('div')
      probe.style.setProperty(property, value)
      root().appendChild(probe)
      const out = getComputedStyle(probe).getPropertyValue(property)
      probe.remove()
      return out
    }

    it('the purchase block is tinted and padded only once it holds a unit row', () => {
      const block = root().querySelector<HTMLElement>('.form-section--purchase')!
      expect(getComputedStyle(block).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      expect(getComputedStyle(block).paddingInlineStart).toBe('0px')
      ;(component as any).addPurchaseOption()
      fixture.detectChanges()
      expect(getComputedStyle(block).backgroundColor).toBe(resolved('background-color', 'var(--color-primary-soft)'))
      expect(getComputedStyle(block).paddingInlineStart).toBe(resolved('padding-left', 'var(--space-5)'))
    })

    it('the five section tiles place icon and text the same way, centred', () => {
      root().style.display = 'block'
      root().style.inlineSize = '50rem'
      fixture.detectChanges()
      const tiles = Array.from(root().querySelectorAll<HTMLElement>('.collapsible-field__header--btn'))
      expect(tiles.length).toBe(5)
      const gaps = tiles.map((tile) => {
        const icon = tile.querySelector('lucide-icon')!.getBoundingClientRect()
        const text = tile.querySelector('span')!.getBoundingClientRect()
        return Math.max(text.left - icon.right, icon.left - text.right)
      })
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1)
      for (const tile of tiles) expect(getComputedStyle(tile).justifyContent).toBe('center')
    })
  })
})
