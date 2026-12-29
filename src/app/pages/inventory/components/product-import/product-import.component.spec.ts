import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { Observable, of, throwError } from 'rxjs'
import { FileText, Inbox, LucideAngularModule, TrendingUp } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import type { MenuDish } from '@models/menu-dish.model'
import { Recipe } from '@models/recipe.model'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { PermissionService } from '@services/permission.service'
import { ImportRow, InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { NameMatchItem, NameMatchResult, ProductNameMatcherService } from '@services/product-name-matcher.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { matchProductName } from '@utils/product-name-match.util'
import { Product } from '@models/product.model'
import { getGeminiUsage } from '@utils/gemini-usage.util'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { ProductDataService } from '@services/product-data.service'
import { SourceFileService } from '@services/source-file.service'
import { inject } from '@angular/core'
import { roundMoney } from 'src/app/core/engine/rounding'
import { SYSTEM_UNITS } from '@schemas/units/to-base'
import { creditTotal, type CreditLine } from 'src/app/shared/credit-request-dialog/credit-request.util'
import { ProductImportComponent } from './product-import.component'

const row = (name: string, price: number | null, extra: Partial<ImportRow> = {}): ImportRow => ({
  name,
  baseUnit: 'kg',
  price,
  purchaseUnit: null,
  purchaseQty: null,
  category: null,
  needsReview: false,
  duplicate: false,
  ...extra
})

/** A full answer of the invoice read (C-INVREAD) around the given rows. */
const readResult = (rows: ImportRow[], extra: Partial<InvoiceReadResult> = {}): InvoiceReadResult => ({
  header: {},
  supplier: { supplierKey: 'name:ירקן' },
  rows,
  printed: [],
  truncated: false,
  draftId: null,
  fileId: null,
  ...extra
})

const PRODUCTS = [
  { _id: 'p1', nameHebrew: 'עגבנייה', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 5 }] },
  { _id: 'p2', nameHebrew: 'מלפפון', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 4.5 }] },
  { _id: 'p3', nameHebrew: 'פטרוזיליה', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 7 }] },
  { _id: 'p4', nameHebrew: 'לחם', baseUnit: 'kg', sources: [{ supplierId: 'supA', price: 100 }] },
  {
    _id: 'p5',
    nameHebrew: 'חלב',
    baseUnit: 'liter',
    sources: [
      { supplierId: 'supC', price: 120 },
      { supplierId: 'supD', price: 110 }
    ]
  },
  { _id: 'p6', nameHebrew: 'שמן', baseUnit: 'liter', sources: [{ supplierId: 'supB', price: 20 }] },
  { _id: 'p7', nameHebrew: 'קמח', baseUnit: 'kg', sources: [{ supplierId: 'supF', price: 10 }] }
] as unknown as Product[]

describe('ProductImportComponent', () => {
  let fixture: ComponentFixture<ProductImportComponent>
  let parsePriceList: jasmine.Spy
  let apply: jasmine.Spy
  let onSetSuccessMsg: jasmine.Spy
  let onSetErrorMsg: jasmine.Spy
  let onSetWarningMsg: jasmine.Spy
  let allowed: boolean
  let matchNames: jasmine.Spy
  let readInvoice: jasmine.Spy
  let resolve: jasmine.Spy
  /** Plan 629: the stored settings of the business and the cost the engine stub answers (apply raises it). */
  let storedSettings: Record<string, number> | undefined
  let recipes: Recipe[]
  /** Plan 926: recipes that only appear once the page has awaited ensureRecipesLoaded (page opened by address). */
  let lateRecipes: Recipe[] | null
  let recipesReady: boolean
  let cost: number
  /** Plan 645: the big-change confirm; confirms by default so the older cases save as before. */
  let confirmOpen: jasmine.Spy
  /** Plan 881 */
  let addSupplier: jasmine.Spy
  let upload: jasmine.Spy
  let updateProduct: jasmine.Spy
  let pendingProducts: Product[] = []
  /** Plan 834: the standing menu the suggestions read. */
  let menuState: 'idle' | 'ready' | 'failed'
  let menuDishes: MenuDish[]
  let menuLoad: jasmine.Spy
  let menuFails: boolean

  async function setup(
    parsed: Observable<unknown>,
    can = true,
    aiAnswer: () => Promise<Map<string, NameMatchResult>> = () => Promise.resolve(new Map())
  ): Promise<void> {
    allowed = can
    menuState = 'idle'
    menuDishes = []
    menuLoad = jasmine.createSpy('menuLoad').and.callFake(async () => {
      menuState = menuFails ? 'failed' : 'ready'
    })
    menuFails = false
    storedSettings = undefined
    recipes = []
    lateRecipes = null
    recipesReady = true
    cost = 10
    matchNames = jasmine.createSpy('matchNames').and.callFake((_items: NameMatchItem[]) => aiAnswer())
    parsePriceList = jasmine.createSpy('parsePriceList').and.returnValue(parsed)
    readInvoice = jasmine.createSpy('readInvoice').and.resolveTo(readResult([]))
    resolve = jasmine.createSpy('resolve').and.resolveTo([])
    apply = jasmine.createSpy('apply').and.callFake(async () => {
      cost = 10.6
      return { created: 1, updated: 1, skipped: 1, skippedRows: [] }
    })
    onSetSuccessMsg = jasmine.createSpy('onSetSuccessMsg')
    onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
    onSetWarningMsg = jasmine.createSpy('onSetWarningMsg')
    confirmOpen = jasmine.createSpy('confirmOpen').and.resolveTo(true)
    addSupplier = jasmine.createSpy('addSupplier').and.resolveTo({ _id: 'supE', nameHebrew: 'ספק ה' })
    upload = jasmine.createSpy('upload').and.resolveTo(null)
    updateProduct = jasmine.createSpy('updateProduct').and.resolveTo()
    TestBed.configureTestingModule({
      imports: [
        ProductImportComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, FileText, Inbox, TrendingUp })
      ],
      providers: [
        provideRouter([]),
        { provide: GeminiService, useValue: { parsePriceList, readInvoice } },
        { provide: ProductImportService, useValue: { apply, resolve } },
        {
          provide: ProductNameMatcherService,
          useValue: { matchExact: (name: string) => matchProductName(name, PRODUCTS), matchNames }
        },
        {
          provide: UnitRegistryService,
          useValue: { allUnitKeys_: signal(['crate']), getConversion: (key: string) => SYSTEM_UNITS[key] || 1 }
        },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal(PRODUCTS),
            recipes_: () => recipes,
            recipesById_: () => new Map(recipes.map((r) => [r._id, r])),
            ensureRecipesLoaded: async () => {
              if (lateRecipes && recipesReady) recipes = lateRecipes
              return recipesReady
            },
            suppliers_: signal([
              { _id: 'sup1', nameHebrew: 'ירקן' },
              { _id: 'supA', nameHebrew: 'ווילד בייקרי' },
              { _id: 'supB', nameHebrew: 'ווילד בייקרי ' },
              { _id: 'supC', nameHebrew: 'מחלבת ג' },
              { _id: 'supD', nameHebrew: 'מחלבת ד' },
              { _id: 'supE', nameHebrew: 'ספק ה' },
              { _id: 'supF', nameHebrew: 'Fresh Mill' },
              { _id: 'supG', nameHebrew: '  fresh MILL ' },
              { _id: 'supW', nameHebrew: 'השוק הסיטונאי - פתח תקווה' },
              { _id: 'supM', nameHebrew: 'בשר הגליל' }
            ])
          }
        },
        {
          provide: MetadataRegistryService,
          useValue: {
            allCategories_: signal<string[]>([]),
            allAllergens_: signal<string[]>([]),
            resolveCategoryKey: () => Promise.resolve(null),
            registerCategory: () => Promise.resolve()
          }
        },
        { provide: PermissionService, useValue: { can: () => allowed } },
        {
          provide: BusinessService,
          useValue: { business_: () => (storedSettings ? { settings: storedSettings } : { settings: undefined }) }
        },
        {
          provide: RecipeCostService,
          useValue: { computeRecipeCost: () => cost }
        },
        {
          provide: MenuDishDataService,
          useValue: {
            loadState_: () => menuState,
            allDishes_: () => (menuState === 'ready' ? menuDishes : []),
            load: menuLoad
          }
        },
        { provide: MenuDishCostService, useValue: { suggestedPrice: () => ({ price: 59, raiseBy: 9 }) } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        {
          provide: TranslationService,
          useValue: {
            translate: (key: string) =>
              (
                ({
                  import_price_was_at: 'WAS {price} AT {name}',
                  import_update_supplier_price: 'UPDATE {name}',
                  import_add_as_new_supplier: 'ADD {name}',
                  import_confirm_big_change_row: '{name}: {from} <- {to} ({pct})',
                  credit_request_strip: '{count} פריטים חויבו מעל המחיר המוסכם'
                }) as Record<string, string>
              )[key] ?? key
          }
        },
        {
          provide: UserMsgService,
          useValue: {
            onSetSuccessMsg,
            onSetErrorMsg,
            onSetWarningMsg,
            onLineRemoved: jasmine.createSpy('onLineRemoved')
          }
        },
        { provide: LoggingService, useValue: jasmine.createSpyObj<LoggingService>('LoggingService', ['error']) },
        { provide: AddSupplierFlowService, useValue: { open: addSupplier } },
        { provide: SourceFileService, useValue: { upload, open: () => undefined, info: () => Promise.resolve({}) } },
        {
          provide: ProductDataService,
          useValue: {
            allProducts_: signal(pendingProducts),
            loadState_: () => 'ready',
            updateProduct,
            retryLoad: () => 0
          }
        }
      ]
    })
    fixture = TestBed.createComponent(ProductImportComponent)
    fixture.detectChanges()
    await fixture.whenStable()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const byId = <T extends HTMLElement>(id: string) => el().querySelector<T>(`[data-testid="${id}"]`)
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))

  async function pasteAndParse(text = 'עגבנייה 6.2'): Promise<void> {
    const box = byId<HTMLTextAreaElement>('import-text')!
    box.value = text
    box.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    byId<HTMLButtonElement>('import-parse')!.click()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('marks a matching row to update, an unchanged price as same, otherwise new', async () => {
    await setup(of({ rows: [row('עגבנייה', 6.2), row('מלפפון', 4.5), row('בצל', 3)], truncated: false }))
    fixture.componentInstance['supplierId_'].set('sup1')
    await pasteAndParse()
    expect(all('import-status').map((chip) => chip.textContent?.trim())).toEqual([
      'import_status_update',
      'import_status_same',
      'import_status_new'
    ])
  })

  describe('price rise mark and impact panel (plan 629)', () => {
    const USER_RECIPE = {
      _id: 'r1',
      nameHebrew: 'מתכון בדיקה',
      recipeType: 'dish',
      ingredients: [{ _id: 'i1', type: 'product', referenceId: 'p1', amount: 1, unit: 'kg' }]
    } as unknown as Recipe

    it('marks a 5 → 5.3 row at the default threshold 5 and not a 5 → 5.2 row', async () => {
      await setup(of({ rows: [row('עגבנייה', 5.3), row('מלפפון', 4.6)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      expect(all('import-flag-rise').length).toBe(1)
      expect(all('import-row')[0].querySelector('[data-testid="import-flag-rise"]')).not.toBeNull()
    })

    it('with a stored threshold of 10 a 6% row has no mark', async () => {
      await setup(of({ rows: [row('עגבנייה', 5.3)], truncated: false }))
      storedSettings = { priceRiseAlertPct: 10 }
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      expect(all('import-flag-rise').length).toBe(0)
    })

    it('after a save lists the recipe that uses the product with the cost before and after', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      recipes = [USER_RECIPE]
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      const text = byId('price-impact')?.textContent ?? ''
      expect(text).toContain('מתכון בדיקה')
      expect(text).toContain('₪10.00')
      expect(text).toContain('₪10.60')
    })

    it('plan 926: recipes not yet in memory are loaded first, so the card lists the real before and after', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      lateRecipes = [USER_RECIPE]
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      const text = byId('price-impact')?.textContent ?? ''
      expect(text).toContain('מתכון בדיקה')
      expect(text).toContain('₪10.00')
      expect(text).toContain('₪10.60')
      expect(byId('price-impact-none')).toBeNull()
    })

    it('plan 926: when the recipes fail to load the prices are saved and no card (no "none" text) is shown', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      lateRecipes = [USER_RECIPE]
      recipesReady = false
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(apply).toHaveBeenCalled()
      expect(byId('price-impact')).toBeNull()
      expect(byId('price-impact-none')).toBeNull()
    })

    it('shows the panel with its empty line when no recipe uses the product', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(byId('price-impact-none')).not.toBeNull()
    })

    /** Plan 937 (F-085): the burger of the finding, costed and priced by the real services from the loaded prices. */
    async function saveBurger(rows: ImportRow[]): Promise<string> {
      const product = (id: string, name: string, baseUnit: string, price: number, other?: number) => ({
        _id: id,
        nameHebrew: name,
        baseUnit,
        sources: [{ supplierId: 'sup1', price }, ...(other === undefined ? [] : [{ supplierId: 'supF', price: other }])]
      })
      const seeded = [
        product('beef', 'בשר בקר', 'kg', 60),
        product('tom', 'עגבניות', 'kg', 10, 8.8),
        product('rest', 'שאר', 'unit', 4.98)
      ] as unknown as Product[]
      await setup(of({ rows, truncated: false }))
      const line = (referenceId: string, amount: number, unit: string) => ({
        type: 'product',
        referenceId,
        amount,
        unit
      })
      recipes = [
        {
          ...USER_RECIPE,
          yieldAmount: 1,
          yieldUnit: 'unit',
          ingredients: [line('beef', 0.18, 'kg'), line('tom', 0.05, 'kg'), line('rest', 1, 'unit')]
        } as unknown as Recipe
      ]
      menuDishes = [
        { _id: 'm1', name: 'המבורגר', costSource: 'recipe', recipeId: 'r1', priceWithVat: 60, active: true } as MenuDish
      ]
      const kitchen = TestBed.inject(KitchenStateService) as unknown as {
        products_: { (): Product[]; set(p: Product[]): void }
        productsById_: () => Map<string, Product>
      }
      kitchen.products_.set(seeded)
      kitchen.productsById_ = () => new Map(kitchen.products_().map((p) => [p._id, p]))
      TestBed.inject(ProductNameMatcherService).matchExact = (name: string) => matchProductName(name, seeded)
      const { real, menu } = TestBed.runInInjectionContext(() => {
        const real = new RecipeCostService()
        Object.assign(inject(RecipeCostService), {
          computeRecipeCost: (r: Recipe) => real.computeRecipeCost(r),
          computeRecipeCostStatus: (r: Recipe) => real.computeRecipeCostStatus(r),
          getRecipeCostPerUnit: (r: Recipe) => real.getRecipeCostPerUnit(r)
        })
        return { real, menu: new MenuDishCostService() }
      })
      TestBed.inject(MenuDishCostService).suggestedPrice = (d) => menu.suggestedPrice(d)
      expect(roundMoney(real.computeRecipeCost(recipes[0]))).toBe(16.25)
      // The save writes this supplier's new prices, as the reload after apply shows them.
      apply.and.callFake(async (_supplier: string, saved: { name: string; price: number }[]) => {
        kitchen.products_.set(
          kitchen.products_().map((p) => {
            const next = saved.find((r) => r.name === p.nameHebrew)
            if (!next) return p
            const sources = p.sources!.map((s) => (s.supplierId === 'sup1' ? { ...s, price: next.price } : s))
            return { ...p, sources }
          })
        )
        return { created: 0, updated: saved.length, skipped: 0, skippedRows: [] }
      })
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      return byId('price-impact')?.textContent ?? ''
    }

    it('plan 937: both new prices saved → before ₪16.25, after ₪16.80, suggestion ₪61.95 (+₪1.95)', async () => {
      const text = await saveBurger([row('בשר בקר', 63), row('עגבניות', 10.4)])
      expect(text).toContain('₪16.25')
      expect(text).toContain('₪16.80')
      expect(text).toContain('₪61.95')
      expect(text).toContain('₪1.95')
    })

    it('plan 937: only the beef price saved → the recipe costs ₪16.79 at that moment, and the card says so', async () => {
      const text = await saveBurger([row('בשר בקר', 63)])
      expect(text).toContain('₪16.79')
      expect(text).toContain('₪61.91')
    })

    describe('suggested menu price (plan 834)', () => {
      const MENU_DISH = {
        _id: 'm1',
        name: 'פסטה בתפריט',
        costSource: 'recipe',
        recipeId: 'r1',
        active: true
      } as MenuDish
      const PREP = { ...USER_RECIPE, _id: 'r2', recipeType: 'preparation' } as unknown as Recipe
      const save = async () => {
        fixture.componentInstance['supplierId_'].set('sup1')
        await pasteAndParse()
        await fixture.componentInstance['saveAll']()
        fixture.detectChanges()
      }

      it('a risen dish on the menu gets a suggestion with both amounts', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        recipes = [USER_RECIPE]
        menuDishes = [MENU_DISH]
        await save()
        expect(menuLoad).toHaveBeenCalledTimes(1)
        const text = byId('price-impact-suggestion')?.textContent ?? ''
        expect(text).toContain('פסטה בתפריט')
        expect(text).toContain('₪59.00')
        expect(text).toContain('₪9.00')
      })

      it('plan 883: a recipe inside a dish of several sources still gets a suggestion', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        recipes = [USER_RECIPE]
        menuDishes = [
          {
            _id: 'm2',
            name: 'פלטה בתפריט',
            costSource: 'components',
            components: [
              { kind: 'product', id: 'x', amount: 1, unit: 'kg' },
              { kind: 'recipe', id: 'r1', amount: 2, unit: 'unit' }
            ],
            active: true
          } as MenuDish
        ]
        await save()
        expect(byId('price-impact-suggestion')?.textContent).toContain('פלטה בתפריט')
      })

      it('a preparation gets none', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        recipes = [PREP]
        menuDishes = [{ ...MENU_DISH, recipeId: 'r2' }]
        await save()
        expect(byId('price-impact-row')).not.toBeNull()
        expect(byId('price-impact-suggestion')).toBeNull()
      })

      it('a dish that is not on the menu gets none', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        recipes = [USER_RECIPE]
        menuDishes = [{ ...MENU_DISH, recipeId: 'other' }]
        await save()
        expect(byId('price-impact-row')).not.toBeNull()
        expect(byId('price-impact-suggestion')).toBeNull()
      })

      it('a failed menu load leaves the rows without suggestions', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        recipes = [USER_RECIPE]
        menuDishes = [MENU_DISH]
        menuFails = true
        await save()
        expect(byId('price-impact-row')).not.toBeNull()
        expect(byId('price-impact-suggestion')).toBeNull()
      })
    })

    it('shows no panel when no price rose', async () => {
      await setup(of({ rows: [row('עגבנייה', 4)], truncated: false }))
      recipes = [USER_RECIPE]
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(byId('price-impact')).toBeNull()
    })
  })

  describe('a price set by another supplier (plan 641)', () => {
    const choose = (testId: string, index = 0) => {
      all(testId)[index].click()
      fixture.detectChanges()
    }

    it('shows +42.0%, the rise mark and offers the two choices; saving after the impact lists the recipes', async () => {
      await setup(of({ rows: [row('לחם', 142)], truncated: false }))
      recipes = [
        {
          _id: 'r9',
          nameHebrew: 'כריך',
          recipeType: 'dish',
          ingredients: [{ _id: 'i9', type: 'product', referenceId: 'p4', amount: 1, unit: 'kg' }]
        } as unknown as Recipe
      ]
      fixture.componentInstance['supplierId_'].set('supE')
      await pasteAndParse()
      expect(byId('import-change')?.textContent?.trim()).toBe('+42.0%')
      expect(all('import-flag-rise').length).toBe(1)
      expect(byId('import-old-price')?.textContent).toContain('import_vs_average')
      expect(all('import-choice-update').length).toBe(1)
      expect(all('import-choice-add').length).toBe(1)
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(byId('price-impact')?.textContent).toContain('כריך')
    })

    it('defaults to adding the invoice supplier when the names differ, and sends no target', async () => {
      await setup(of({ rows: [row('לחם', 142)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supE')
      await pasteAndParse()
      expect((all('import-choice-add')[0] as HTMLInputElement).checked).toBeTrue()
      await fixture.componentInstance['saveAll']()
      expect(apply.calls.mostRecent().args[1][0].targetSupplierId).toBeUndefined()
    })

    it('offers only update when both suppliers have the same trimmed name, and sends the target (plan 645)', async () => {
      await setup(of({ rows: [row('לחם', 142)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supB')
      await pasteAndParse()
      expect(all('import-choice-update').length).toBe(1)
      expect((all('import-choice-update')[0] as HTMLInputElement).checked).toBeTrue()
      expect(all('import-choice-add').length).toBe(0)
      await fixture.componentInstance['saveAll']()
      expect(apply.calls.mostRecent().args[1][0].targetSupplierId).toBe('supA')
    })

    it('the same name in another case is the same supplier too; an old "add" pick cannot win (plan 645)', async () => {
      await setup(of({ rows: [row('קמח', 10.2)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supG')
      await pasteAndParse()
      expect(all('import-choice-update').length).toBe(1)
      expect(all('import-choice-add').length).toBe(0)
      fixture.componentInstance['setChoice'](fixture.componentInstance['rows_']()[0].id, 'add')
      fixture.detectChanges()
      expect(all('import-choice-add').length).toBe(0)
      await fixture.componentInstance['saveAll']()
      expect(apply.calls.mostRecent().args[1][0].targetSupplierId).toBe('supF')
    })

    it('different names still offer both choices (plan 645)', async () => {
      await setup(of({ rows: [row('קמח', 10.2)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supE')
      await pasteAndParse()
      expect(all('import-choice-update').length).toBe(1)
      expect(all('import-choice-add').length).toBe(1)
    })

    it('choosing update sends the target, choosing add sends none, and the pick survives editing the row', async () => {
      await setup(of({ rows: [row('לחם', 142)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supE')
      await pasteAndParse()
      choose('import-choice-update')
      fixture.componentInstance['setPrice'](fixture.componentInstance['rows_']()[0].id, 150)
      fixture.detectChanges()
      expect((all('import-choice-update')[0] as HTMLInputElement).checked).toBeTrue()
      await fixture.componentInstance['saveAll']()
      expect(apply.calls.mostRecent().args[1][0].targetSupplierId).toBe('supA')

      await pasteAndParse()
      choose('import-choice-add')
      await fixture.componentInstance['saveAll']()
      expect(apply.calls.mostRecent().args[1][0].targetSupplierId).toBeUndefined()
    })

    it('a product priced by the invoice supplier itself shows no choice', async () => {
      await setup(of({ rows: [{ ...row('שמן', 25), baseUnit: 'liter' }], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supB')
      await pasteAndParse()
      expect(byId('import-change')?.textContent?.trim()).toBe('+25.0%')
      expect(byId('import-choice')).toBeNull()
    })

    it('compares a new supplier with the average and offers to update the lowest one by name (plan 881)', async () => {
      await setup(of({ rows: [{ ...row('חלב', 121), baseUnit: 'liter' }], truncated: false }))
      fixture.componentInstance['supplierId_'].set('supE')
      await pasteAndParse()
      expect(byId('import-change')?.textContent?.trim()).toBe('+5.2%')
      expect(byId('import-old-price')?.textContent).toContain('import_vs_average')
      byId<HTMLInputElement>('import-choice-update')!.click()
      fixture.detectChanges()
      expect(byId('import-change')?.textContent?.trim()).toBe('+10.0%')
      expect(byId('import-old-price')?.textContent).toContain('WAS ₪110.00 AT מחלבת ד')
      expect(byId('import-choice')?.textContent).toContain('מחלבת ד')
      expect(byId('import-choice')?.textContent).not.toContain('מחלבת ג')
    })
  })

  describe('a change beyond the threshold asks first (plan 645)', () => {
    const bigRows = () => [row('עגבנייה', 5.3), row('מלפפון', 4.23), row('פטרוזיליה', 7.2)]

    it('one confirm lists the rise and the drop with old price, new price and percent; cancel sends nothing', async () => {
      await setup(of({ rows: bigRows(), truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      confirmOpen.and.resolveTo(false)
      await fixture.componentInstance['saveAll']()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      const [message, options] = confirmOpen.calls.mostRecent().args as [string, Record<string, string>]
      expect(message.split('\n')).toEqual(['עגבנייה: ₪5.00 <- ₪5.30 (+6.0%)', 'מלפפון: ₪4.50 <- ₪4.23 (-6.0%)'])
      expect(options['headerKey']).toBe('import_confirm_big_change_title')
      expect(options['saveLabel']).toBe('import_confirm_big_change_ok')
      expect(apply).not.toHaveBeenCalled()
      expect(fixture.componentInstance['rows_']().length).toBe(3)
    })

    it('confirm sends the apply', async () => {
      await setup(of({ rows: bigRows(), truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(apply).toHaveBeenCalledTimes(1)
    })

    it('rows within the threshold save without a confirm', async () => {
      await setup(of({ rows: [row('עגבנייה', 5.2), row('מלפפון', 4.4)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      expect(confirmOpen).not.toHaveBeenCalled()
      expect(apply).toHaveBeenCalledTimes(1)
    })
  })

  it('compares the price with the chosen supplier only', async () => {
    await setup(of({ rows: [row('מלפפון', 4.5)], truncated: false }))
    fixture.componentInstance['supplierId_'].set('other-supplier')
    await pasteAndParse()
    expect(all('import-status').map((chip) => chip.textContent?.trim())).toEqual(['import_status_update'])
  })

  it('draws the preview in the shared table, one tbody row per parsed row (plan 712)', async () => {
    await setup(of({ rows: [row('עגבנייה', 6.2), row('מלפפון', 4.5), row('בצל', 3)], truncated: false }))
    await pasteAndParse()
    const table = (fixture.nativeElement as HTMLElement).querySelector('table.c-table')
    expect(table).not.toBeNull()
    expect(table!.querySelectorAll('tbody tr').length).toBe(3)
  })

  it('deleting a row adds one to skipped, and save sends one request with the kept rows', async () => {
    await setup(of({ rows: [row('עגבנייה', 6.2), row('מלפפון', 4.5), row('בצל', 3)], truncated: false }))
    await pasteAndParse()
    all('import-delete')[1].click()
    fixture.detectChanges()
    expect(all('import-row').length).toBe(2)

    byId<HTMLButtonElement>('import-save')!.click()
    await fixture.whenStable()
    fixture.detectChanges()

    expect(apply).toHaveBeenCalledTimes(1)
    const [supplierId, sent] = apply.calls.mostRecent().args
    expect(supplierId).toBeNull()
    expect(sent.map((r: { name: string }) => r.name)).toEqual(['עגבנייה', 'בצל'])
    // the server's 1 skipped + the 1 row deleted in the preview
    expect(byId('import-summary')?.textContent).toContain('1 import_created, 1 import_updated, 2 import_skipped')
    expect(onSetSuccessMsg).toHaveBeenCalledWith('1 import_created, 1 import_updated, 2 import_skipped')
  })

  it('sends the chosen supplier and the edited unit of a new row', async () => {
    await setup(of({ rows: [row('בצל', 3)], truncated: false }))
    fixture.componentInstance['supplierId_'].set('sup1')
    await pasteAndParse()
    const id = fixture.componentInstance['rows_']()[0].id
    fixture.componentInstance['updateRow'](id, { baseUnit: 'liter' })
    fixture.detectChanges()
    byId<HTMLButtonElement>('import-save')!.click()
    await fixture.whenStable()
    const [supplierId, sent] = apply.calls.mostRecent().args
    expect(supplierId).toBe('sup1')
    expect(sent[0]).toEqual(jasmine.objectContaining({ name: 'בצל', baseUnit: 'liter', price: 3, category: null }))
  })

  it('on an AI 429 the pasted text stays and the daily-limit message is shown', async () => {
    await setup(throwError(() => new HttpErrorResponse({ status: 429, error: { error: 'daily_limit_reached' } })))
    await pasteAndParse('עגבנייה 6.2')
    expect(byId<HTMLTextAreaElement>('import-text')!.value).toBe('עגבנייה 6.2')
    expect(byId('import-error')?.textContent?.trim()).toBe('ai_daily_limit_reached_all')
    expect(byId('import-preview')).toBeNull()
  })

  it('on the monthly cap refusal the monthly cap message is shown (plan 620)', async () => {
    await setup(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 429,
            error: { error: 'ai_monthly_cap_reached', code: 'ai_monthly_cap_reached' }
          })
      )
    )
    await pasteAndParse('עגבנייה 6.2')
    expect(byId('import-error')?.textContent?.trim()).toBe('ai_monthly_cap_reached')
  })

  it('any other AI failure shows import_ai_failed and keeps the text', async () => {
    await setup(throwError(() => new HttpErrorResponse({ status: 502 })))
    await pasteAndParse('x')
    expect(byId('import-error')?.textContent?.trim()).toBe('import_ai_failed')
    expect(byId<HTMLTextAreaElement>('import-text')!.value).toBe('x')
  })

  it('shows import_nothing_found for zero rows and import_truncated for a cut list', async () => {
    await setup(of({ rows: [], truncated: false }))
    await pasteAndParse()
    expect(byId('import-error')?.textContent?.trim()).toBe('import_nothing_found')
    TestBed.resetTestingModule()

    await setup(of({ rows: [row('בצל', 3)], truncated: true }))
    await pasteAndParse()
    expect(byId('import-truncated')).not.toBeNull()
  })

  it('shows the row flags', async () => {
    await setup(of({ rows: [row('בצל', 3, { needsReview: true, duplicate: true })], truncated: false }))
    await pasteAndParse()
    expect(byId('import-flag-review')).not.toBeNull()
    expect(byId('import-flag-duplicate')).not.toBeNull()
  })

  describe('every flag chip says why (plan 890)', () => {
    /** Hovers a chip with the mouse and answers the shared tooltip's text. */
    function tooltipOf(testId: string): string {
      const chip = byId(testId)!
      chip.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      jasmine.clock().tick(1000)
      const text = document.querySelector('[role="tooltip"]')?.textContent?.trim() ?? ''
      chip.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
      return text
    }

    afterEach(() => jasmine.clock().uninstall())

    it('the review chip names the row reason; the other chips explain themselves', async () => {
      const flagged = row('בצל', 3, {
        needsReview: true,
        reviewReason: 'price_mismatch',
        duplicate: true,
        purchaseUnit: 'ארגזון',
        purchaseQty: 2
      })
      await setup(of({ rows: [flagged, row('עגבנייה', 6.2)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      jasmine.clock().install()
      expect(tooltipOf('import-flag-review')).toBe('import_review_price_mismatch')
      expect(tooltipOf('import-flag-duplicate')).toBe('import_flag_duplicate_hint')
      expect(tooltipOf('import-flag-new-pack')).toBe('import_flag_new_pack_hint')
      expect(tooltipOf('import-flag-rise')).toBe('import_flag_rise_hint')
      expect(tooltipOf('import-status')).toBe('import_flag_new_hint')
      const statuses = all('import-status')
      statuses[1].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      jasmine.clock().tick(1000)
      expect(document.querySelector('[role="tooltip"]')?.textContent?.trim()).toBe('import_flag_update_hint')
      statuses[1].dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    })
  })

  it('shows the old price next to the new one and keeps the name an input', async () => {
    await setup(of({ rows: [row('עגבניות', 6.2)], truncated: false }))
    fixture.componentInstance['supplierId_'].set('sup1')
    await pasteAndParse()
    expect(all('import-status').map((chip) => chip.textContent?.trim())).toEqual(['import_status_update'])
    expect(byId('import-old-price')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('WAS ₪5.00 AT ירקן')
    expect(byId('import-name')?.tagName).toBe('INPUT')
    expect(byId('import-matches')?.textContent).toContain('עגבנייה')
  })

  it('re-matches while typing in the same input, and a nonsense name goes back to new', async () => {
    await setup(of({ rows: [row('פטרוזליה', 7)], truncated: false }))
    fixture.componentInstance['supplierId_'].set('sup1')
    await pasteAndParse()
    const input = byId<HTMLInputElement>('import-name')!
    const type = (value: string) => {
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    // the misspelling is a spelling variant of the stored name: matched at once (same price -> same)
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_same')
    type('גבגדכשדגכ')
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_new')
    type('פטרוזיליה')
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_same')
    expect(byId<HTMLInputElement>('import-name')).toBe(input)
    fixture.componentInstance['setPrice'](fixture.componentInstance['rows_']()[0].id, 8)
    fixture.detectChanges()
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_update')
    expect(byId('import-old-price')?.textContent).toContain('₪7.00')
  })

  it('marks a row the AI matched, and editing the name drops the AI link', async () => {
    await setup(of({ rows: [row('xyz', 6)], truncated: false }), true, () =>
      Promise.resolve(new Map([['1', { product: PRODUCTS[1], via: 'ai' as const }]]))
    )
    fixture.componentInstance['supplierId_'].set('sup1')
    await pasteAndParse()
    expect(matchNames).toHaveBeenCalledTimes(1)
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_update')
    expect(byId('import-matches')?.textContent).toContain('מלפפון')
    fixture.componentInstance['updateRow'](fixture.componentInstance['rows_']()[0].id, { name: 'xyzw' })
    fixture.detectChanges()
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_new')
    expect(byId('import-matches')).toBeNull()
  })

  it('saves the matched product own name for a variant row and the typed name for a new row', async () => {
    await setup(of({ rows: [row('עגבניות', 6.2), row('בצל', 3)], truncated: false }))
    await pasteAndParse()
    byId<HTMLButtonElement>('import-save')!.click()
    await fixture.whenStable()
    const sent = apply.calls.mostRecent().args[1] as { name: string }[]
    expect(sent.map((r) => r.name)).toEqual(['עגבנייה', 'בצל'])
  })

  it('disables save and shows import_matching while the AI step runs', async () => {
    let release: (m: Map<string, NameMatchResult>) => void = () => undefined
    await setup(
      of({ rows: [row('בצל', 3)], truncated: false }),
      true,
      () => new Promise((resolve) => (release = resolve))
    )
    await pasteAndParse()
    expect(byId('import-matching')?.textContent?.trim()).toBe('import_matching')
    expect(byId<HTMLButtonElement>('import-save')!.disabled).toBeTrue()
    release(new Map())
    await fixture.whenStable()
    fixture.detectChanges()
    expect(byId('import-matching')).toBeNull()
    expect(byId<HTMLButtonElement>('import-save')!.disabled).toBeFalse()
  })

  it('plan 478: unsettled rows show matching until the AI answers, then their final status, never new first', async () => {
    let release: (m: Map<string, NameMatchResult>) => void = () => undefined
    await setup(
      of({ rows: [row('xyz', 6), row('qqq', 3), row('מלפפון', 4.5)], truncated: false }),
      true,
      () => new Promise((resolve) => (release = resolve))
    )
    fixture.componentInstance['supplierId_'].set('sup1')
    const seen: string[][] = []
    const snap = () => seen.push(all('import-status').map((chip) => chip.textContent?.trim() ?? ''))
    await pasteAndParse()
    snap()
    expect(seen[0]).toEqual(['import_status_matching', 'import_status_matching', 'import_status_same'])
    expect(all('import-unit').length).toBe(0)
    expect(all('import-category').length).toBe(0)
    expect(all('import-purchase-unit').length).toBe(0)
    release(new Map([['1', { product: PRODUCTS[0], via: 'ai' as const }]]))
    await fixture.whenStable()
    fixture.detectChanges()
    snap()
    expect(seen[1]).toEqual(['import_status_update', 'import_status_new', 'import_status_same'])
    expect(seen[0]).not.toContain('import_status_new')
    expect(all('import-unit').length).toBe(1)
  })

  it('plan 478: a failed AI call turns matching rows into new and shows the failure hint', async () => {
    await setup(of({ rows: [row('בצל', 3)], truncated: false }))
    matchNames.and.callFake(async (_items: NameMatchItem[], options?: { onAiFailure?: (e: unknown) => void }) => {
      await Promise.resolve()
      options?.onAiFailure?.(new Error('x'))
      return new Map()
    })
    await pasteAndParse()
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_new')
    expect(byId('import-match-failed')?.textContent?.trim()).toBe('import_match_failed')
  })

  it('shows import_match_failed and keeps the rows new when the AI step fails', async () => {
    await setup(of({ rows: [row('בצל', 3)], truncated: false }))
    matchNames.and.callFake(async (_items: NameMatchItem[], options?: { onAiFailure?: (e: unknown) => void }) => {
      options?.onAiFailure?.(new Error('x'))
      return new Map()
    })
    await pasteAndParse()
    expect(byId('import-match-failed')?.textContent?.trim()).toBe('import_match_failed')
    expect(all('import-status')[0].textContent?.trim()).toBe('import_status_new')
  })

  it('flags an unknown pack word on a new row only', async () => {
    await setup(
      of({
        rows: [
          row('בצל', 3, { purchaseUnit: 'עוהל', purchaseQty: null }),
          row('חסה', 2, { purchaseUnit: 'crate', purchaseQty: 10 })
        ],
        truncated: false
      })
    )
    await pasteAndParse()
    expect(all('import-flag-unknown-unit').length).toBe(1)
    expect(all('import-row')[0].querySelector('[data-testid="import-flag-unknown-unit"]')).not.toBeNull()
  })

  it('plan 930: an unknown pack name with a quantity shows the new-pack chip, not the not-saved one', async () => {
    await setup(of({ rows: [row('שוקולד', 60, { purchaseUnit: 'מארז', purchaseQty: 2 })], truncated: false }))
    await pasteAndParse()
    expect(all('import-flag-new-pack').length).toBe(1)
    expect(all('import-flag-unknown-unit').length).toBe(0)
  })

  it('plan 489: a row trashed while the AI step runs never reaches the save request', async () => {
    let release: (m: Map<string, NameMatchResult>) => void = () => undefined
    await setup(
      of({ rows: [row('גזר', 3), row('כרפס', 2, { baseUnit: 'unit' })], truncated: false }),
      true,
      () => new Promise((resolve) => (release = resolve))
    )
    await pasteAndParse('גזר 3\nכרפס 2')
    expect(byId('import-matching')).not.toBeNull()
    all('import-delete')[0].click()
    fixture.detectChanges()
    release(new Map())
    await fixture.whenStable()
    fixture.detectChanges()
    const comp = fixture.componentInstance as unknown as {
      updateRow: (id: number, patch: { baseUnit: string }) => void
      view_: () => { row: { id: number } }[]
    }
    comp.updateRow(comp.view_()[0].row.id, { baseUnit: 'gram' })
    fixture.detectChanges()
    byId<HTMLButtonElement>('import-save')!.click()
    await fixture.whenStable()
    expect(apply).toHaveBeenCalledTimes(1)
    const sent = apply.calls.mostRecent().args[1] as { name: string; baseUnit: string }[]
    expect(sent.length).toBe(1)
    expect(sent[0].name).toBe('כרפס')
    expect(sent[0].baseUnit).toBe('gram')
    expect(onSetSuccessMsg).toHaveBeenCalled()
    expect(fixture.componentInstance['summary_']()?.skipped).toBe(2)
  })

  it('plan 489: while saving, row controls are disabled and removeRow changes nothing', async () => {
    await setup(of({ rows: [row('גזר', 3), row('כרפס', 2)], truncated: false }))
    let finish: (v: unknown) => void = () => undefined
    apply.and.returnValue(new Promise((resolve) => (finish = resolve)))
    await pasteAndParse('גזר 3\nכרפס 2')
    byId<HTMLButtonElement>('import-save')!.click()
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    expect(all('import-delete').every((b) => (b as HTMLButtonElement).disabled)).toBeTrue()
    expect(all('import-name').every((b) => (b as HTMLInputElement).disabled)).toBeTrue()
    expect(all('import-price').every((b) => (b as HTMLInputElement).disabled)).toBeTrue()
    const comp = fixture.componentInstance as unknown as {
      removeRow: (id: number) => void
      rows_: () => { id: number }[]
      deleted_: () => number
    }
    comp.removeRow(comp.rows_()[0].id)
    expect(comp.rows_().length).toBe(2)
    expect(comp.deleted_()).toBe(0)
    finish({ created: 2, updated: 0, skipped: 0, skippedRows: [] })
    await fixture.whenStable()
  })

  it('plan 489: the header delete label uses visually-hidden, not a page-local class', async () => {
    await setup(of({ rows: [row('גזר', 3)], truncated: false }))
    await pasteAndParse('גזר 3')
    expect(el().querySelector('th .visually-hidden')).not.toBeNull()
    expect(el().querySelector('[class*="sr-only"]')).toBeNull()
  })

  it('hasRealChanges: false when empty, true with text or rows, false after a save', async () => {
    await setup(of({ rows: [row('בצל', 3)], truncated: false }))
    const cmp = fixture.componentInstance
    expect(cmp.hasRealChanges()).toBeFalse()
    const box = byId<HTMLTextAreaElement>('import-text')!
    box.value = 'בצל 3'
    box.dispatchEvent(new Event('input'))
    expect(cmp.hasRealChanges()).toBeTrue()
    fixture.detectChanges()
    byId<HTMLButtonElement>('import-parse')!.click()
    await fixture.whenStable()
    cmp['text_'].set('')
    expect(cmp.hasRealChanges()).toBeTrue()
    fixture.detectChanges()
    byId<HTMLButtonElement>('import-save')!.click()
    await fixture.whenStable()
    expect(cmp.hasRealChanges()).toBeFalse()
  })

  it('for a user without editMoney shows only the no-permission message', async () => {
    await setup(of({ rows: [], truncated: false }), false)
    expect(byId('import-forbidden')?.textContent).toContain('no_permission')
    expect(byId('import-text')).toBeNull()
  })

  describe('invoice file (plan 628)', () => {
    const receiptFile = () => new File(['x'], 'receipt.jpg', { type: 'image/jpeg' })

    async function choosePhoto(
      testId: 'import-photo-camera-input' | 'import-photo-upload-input',
      file = receiptFile()
    ) {
      const input = byId<HTMLInputElement>(testId)!
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      await fixture.whenStable()
      fixture.detectChanges()
    }

    describe('plan 944: the supplier of a scanned receipt (F-044)', () => {
      const scan = async (printed: string, picked = ''): Promise<ProductImportComponent> => {
        await setup(of({ rows: [], truncated: false }))
        const cmp = fixture.componentInstance
        if (picked) cmp['supplierId_'].set(picked)
        readInvoice.and.resolveTo(
          readResult([row('גזר', 4)], { header: { supplierName: printed }, supplier: { supplierKey: 'name:x' } })
        )
        await choosePhoto('import-photo-upload-input')
        return cmp
      }

      it('keeps the supplier the chef picked when the read names a shorter, unrecognised one', async () => {
        const cmp = await scan('השוק הסיטונאי', 'supW')
        expect(cmp['supplierId_']()).toBe('supW')
        expect(byId('invoice-strip')?.textContent ?? '').not.toContain('import_supplier_missing_tag')
        expect(cmp['invoice_']()?.suggestedSupplierId).toBe('supW')
      })

      it('with no pick, suggests the one supplier whose name starts with the printed name', async () => {
        expect((await scan('השוק הסיטונאי'))['supplierId_']()).toBe('supW')
      })

      it('ignores the company suffix and quotes of the printed name', async () => {
        expect((await scan('בשר הגליל בע״מ'))['supplierId_']()).toBe('supM')
      })

      it('two suppliers that both start with the printed name suggest none', async () => {
        expect((await scan('מחלבת'))['supplierId_']()).toBe('')
      })
    })

    it('shows a camera button (capture) and an upload button (no capture), the upload one takes a PDF too', async () => {
      await setup(of({ rows: [], truncated: false }))
      const camera = byId<HTMLInputElement>('import-photo-camera-input')!
      const upload = byId<HTMLInputElement>('import-photo-upload-input')!
      expect(camera.getAttribute('capture')).toBe('environment')
      expect(camera.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp')
      expect(upload.hasAttribute('capture')).toBeFalse()
      expect(upload.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp,application/pdf')
      expect(byId('import-photo-camera')?.textContent).toContain('import_photo_camera')
      expect(byId('import-photo-upload')?.textContent).toContain('import_file_upload')
      expect(byId('import-photo-privacy')?.textContent?.trim()).toBe('invoice_file_privacy')
    })

    it('plan 994: the privacy and drop-here hints sit together as one block', async () => {
      await setup(of({ rows: [], truncated: false }))
      const privacy = byId('import-photo-privacy')!
      const drop = byId('import-drop-hint')!
      for (const hint of [privacy, drop]) {
        expect(getComputedStyle(hint).marginTop).toBe('0px')
        expect(getComputedStyle(hint).marginBottom).toBe('0px')
      }
      expect(drop.getBoundingClientRect().top - privacy.getBoundingClientRect().bottom).toBeLessThanOrEqual(8)
    })

    it('a chosen photo is read once, fills the preview, shows the hint, counts one use and leaves the text box alone', async () => {
      await setup(of({ rows: [], truncated: false }))
      readInvoice.and.resolveTo(readResult([row('בצל', 3.5), row('גזר', 4)]))
      const box = byId<HTMLTextAreaElement>('import-text')!
      box.value = 'my pasted text'
      box.dispatchEvent(new Event('input'))
      const before = getGeminiUsage().count

      const file = receiptFile()
      await choosePhoto('import-photo-camera-input', file)

      expect(readInvoice).toHaveBeenCalledTimes(1)
      expect(readInvoice.calls.mostRecent().args[0]).toBe(file)
      expect(all('import-row').length).toBe(2)
      expect(byId('import-photo-hint')?.textContent?.trim()).toBe('import_file_check_hint')
      expect(getGeminiUsage().count).toBe(before + 1)
      expect(byId<HTMLTextAreaElement>('import-text')!.value).toBe('my pasted text')
      expect(parsePriceList).not.toHaveBeenCalled()
    })

    it('warns once when the invoice file was not kept, and not at all when it was (plan 890)', async () => {
      await setup(of({ rows: [], truncated: false }))
      readInvoice.and.resolveTo(readResult([row('גזר', 4)]))
      await choosePhoto('import-photo-upload-input')
      expect(onSetWarningMsg).toHaveBeenCalledOnceWith('source_file_not_saved')
      expect(all('import-row').length).toBe(1)

      onSetWarningMsg.calls.reset()
      readInvoice.and.resolveTo(readResult([row('גזר', 4)], { fileId: 'f1' }))
      await choosePhoto('import-photo-upload-input')
      expect(onSetWarningMsg).not.toHaveBeenCalled()
    })

    it('the hint goes away after the next pasted-text read', async () => {
      await setup(of({ rows: [row('בצל', 3)], truncated: false }))
      readInvoice.and.resolveTo(readResult([row('גזר', 4)]))
      await choosePhoto('import-photo-upload-input')
      expect(byId('import-photo-hint')).not.toBeNull()
      await pasteAndParse('בצל 3')
      expect(byId('import-photo-hint')).toBeNull()
    })

    describe('several invoices (plan 891)', () => {
      async function chooseFiles(files: File[]) {
        const input = byId<HTMLInputElement>('import-photo-upload-input')!
        const transfer = new DataTransfer()
        for (const file of files) transfer.items.add(file)
        input.files = transfer.files
        input.dispatchEvent(new Event('change'))
        for (let i = 0; i < 4; i++) {
          fixture.detectChanges()
          await fixture.whenStable()
        }
        fixture.detectChanges()
      }

      it('the upload input takes several files; the camera stays one photo at a time', async () => {
        await setup(of({ rows: [], truncated: false }))
        expect(byId<HTMLInputElement>('import-photo-upload-input')!.multiple).toBeTrue()
        expect(byId<HTMLInputElement>('import-photo-camera-input')!.multiple).toBeFalse()
      })

      it('one file still opens the single-invoice review exactly as before', async () => {
        await setup(of({ rows: [], truncated: false }))
        readInvoice.and.resolveTo(readResult([row('בצל', 3.5), row('גזר', 4)]))
        await chooseFiles([new File(['x'], 'one.jpg', { type: 'image/jpeg' })])
        expect(readInvoice).toHaveBeenCalledTimes(1)
        expect(el().querySelector('app-invoice-batch')).toBeNull()
        expect(all('import-row').length).toBe(2)
        expect(byId('import-save')).not.toBeNull()
      })

      it('two or more files open the batch review, one read per file', async () => {
        await setup(of({ rows: [], truncated: false }))
        readInvoice.and.callFake(async (file: File) => readResult([row(file.name === 'a.jpg' ? 'בצל' : 'גזר', 3)]))
        const files = [
          new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
          new File(['b'], 'b.jpg', { type: 'image/jpeg' })
        ]
        await chooseFiles(files)
        expect(readInvoice).toHaveBeenCalledTimes(2)
        expect(readInvoice.calls.allArgs().map((args) => args[0])).toEqual(files)
        expect(el().querySelector('app-invoice-batch')).not.toBeNull()
        expect(all('batch-section').length).toBe(2)
        expect(fixture.componentInstance.hasRealChanges()).toBeTrue()
      })

      it('files dropped on the import area are taken like chosen ones', async () => {
        await setup(of({ rows: [], truncated: false }))
        readInvoice.and.callFake(async () => readResult([row('בצל', 3)]))
        const transfer = new DataTransfer()
        transfer.items.add(new File(['a'], 'a.jpg', { type: 'image/jpeg' }))
        transfer.items.add(new File(['b'], 'b.jpg', { type: 'image/jpeg' }))
        byId('import-drop-area')!.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, cancelable: true }))
        for (let i = 0; i < 4; i++) {
          fixture.detectChanges()
          await fixture.whenStable()
        }
        fixture.detectChanges()
        expect(all('batch-section').length).toBe(2)
      })

      it('a pasted price list is unchanged', async () => {
        await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
        await pasteAndParse()
        expect(parsePriceList).toHaveBeenCalledTimes(1)
        expect(readInvoice).not.toHaveBeenCalled()
        expect(el().querySelector('app-invoice-batch')).toBeNull()
        expect(all('import-row').length).toBe(1)
      })
    })

    it('photo rows get the same name matching as pasted rows', async () => {
      await setup(of({ rows: [], truncated: false }))
      readInvoice.and.resolveTo(readResult([row('עגבניות', 6.2)]))
      await choosePhoto('import-photo-upload-input')
      expect(all('import-status').map((chip) => chip.textContent?.trim())).toEqual(['import_status_update'])
    })

    const failures: [string, () => Promise<never>, string][] = [
      ['HTTP 429', () => Promise.reject(new HttpErrorResponse({ status: 429 })), 'ai_daily_limit_reached_all'],
      [
        'daily_limit_reached',
        () => Promise.reject(new HttpErrorResponse({ status: 400, error: { error: 'daily_limit_reached' } })),
        'ai_daily_limit_reached_all'
      ],
      ['FILE_TOO_LARGE', () => Promise.reject(new Error('FILE_TOO_LARGE')), 'import_file_too_big'],
      ['HTTP 413', () => Promise.reject(new HttpErrorResponse({ status: 413 })), 'import_file_too_big'],
      ['FILE_TYPE_UNSUPPORTED', () => Promise.reject(new Error('FILE_TYPE_UNSUPPORTED')), 'import_file_unsupported'],
      [
        'UNSUPPORTED_FILE_TYPE',
        () => Promise.reject(new HttpErrorResponse({ status: 400, error: { error: 'UNSUPPORTED_FILE_TYPE' } })),
        'import_file_unsupported'
      ],
      [
        'ai_monthly_cap_reached',
        () => Promise.reject(new HttpErrorResponse({ status: 429, error: { error: 'ai_monthly_cap_reached' } })),
        'ai_monthly_cap_reached'
      ],
      ['any other failure', () => Promise.reject(new HttpErrorResponse({ status: 502 })), 'import_file_failed']
    ]
    for (const [label, fail, messageKey] of failures) {
      it(`${label} shows ${messageKey} and keeps the existing preview rows`, async () => {
        await setup(of({ rows: [row('בצל', 3), row('גזר', 4)], truncated: false }))
        await pasteAndParse('בצל 3')
        expect(all('import-row').length).toBe(2)

        readInvoice.and.callFake(fail)
        await choosePhoto('import-photo-camera-input')

        expect(byId('import-error')?.textContent?.trim()).toBe(messageKey)
        expect(all('import-row').length).toBe(2)
        expect(byId('import-photo-hint')).toBeNull()
      })
    }

    it('an empty photo result shows import_nothing_found and the paste box still works', async () => {
      await setup(of({ rows: [row('בצל', 3)], truncated: false }))
      readInvoice.and.resolveTo(readResult([]))
      await choosePhoto('import-photo-camera-input')
      expect(byId('import-error')?.textContent?.trim()).toBe('import_nothing_found')
      await pasteAndParse('בצל 3')
      expect(all('import-row').length).toBe(1)
      expect(byId('import-error')).toBeNull()
    })

    describe('header, memory and the invoice save', () => {
      const withRead = (rows: ImportRow[], extra: Partial<InvoiceReadResult> = {}) =>
        readInvoice.and.resolveTo(readResult(rows, extra))

      async function readFile(file = receiptFile()) {
        await choosePhoto('import-photo-upload-input', file)
      }

      const clickSave = async () => {
        byId<HTMLButtonElement>('import-save')!.click()
        await fixture.whenStable()
        fixture.detectChanges()
      }

      it('a PDF chosen in the upload input calls readInvoice once and fills the preview', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('בצל', 3)])
        const pdf = new File(['%PDF'], 'i.pdf', { type: 'application/pdf' })
        await readFile(pdf)
        expect(readInvoice).toHaveBeenCalledTimes(1)
        expect(readInvoice.calls.mostRecent().args[0]).toBe(pdf)
        expect(all('import-row').length).toBe(1)
        expect(byId('invoice-strip')).not.toBeNull()
        expect(byId('import-supplier')).toBeNull()
      })

      it('asks memory once with the supplier key and every name, and the model only for the rest', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('שם מודפס א', 3), row('שם מודפס ב', 4), row('שם מודפס ג', 5)], {
          supplier: { supplierKey: 'tax:123456789' }
        })
        resolve.and.resolveTo([{ i: 1, productId: 'p2', source: 'own' }])
        await readFile()
        expect(resolve).toHaveBeenCalledTimes(1)
        expect(resolve).toHaveBeenCalledWith('tax:123456789', ['שם מודפס א', 'שם מודפס ב', 'שם מודפס ג'])
        expect(matchNames).toHaveBeenCalledTimes(1)
        expect((matchNames.calls.mostRecent().args[0] as NameMatchItem[]).map((i) => i.name)).toEqual([
          'שם מודפס א',
          'שם מודפס ג'
        ])
        expect(all('import-matches').map((m) => m.textContent?.trim())).toEqual(['import_matches_existing מלפפון'])
      })

      it('makes no model call when memory settled every name', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('שם א', 3), row('שם ב', 4)])
        resolve.and.resolveTo([
          { i: 0, productId: 'p1', source: 'own' },
          { i: 1, productId: 'p2', source: 'shared' }
        ])
        await readFile()
        expect(matchNames).not.toHaveBeenCalled()
      })

      it('a failed resolve still asks the model for every unmatched name and shows no error', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('שם א', 3), row('שם ב', 4)])
        resolve.and.rejectWith(new HttpErrorResponse({ status: 500 }))
        await readFile()
        expect(matchNames).toHaveBeenCalledTimes(1)
        expect((matchNames.calls.mostRecent().args[0] as NameMatchItem[]).length).toBe(2)
        expect(byId('import-error')).toBeNull()
      })

      it('shows +6.0% for 5 → 5.3, -4.0% for 5 → 4.8 and nothing for a new row', async () => {
        await setup(of({ rows: [row('עגבנייה', 5.3), row('מלפפון', 4.32), row('בצל', 3)], truncated: false }))
        fixture.componentInstance['supplierId_'].set('sup1')
        await pasteAndParse()
        expect(all('import-change').map((c) => c.textContent?.trim())).toEqual(['+6.0%', '-4.0%'])
        // Plan 645: the change sits in a chip — red when the price rises, green when it drops.
        expect(all('import-change')[0].classList).toContain('c-chip')
        expect(all('import-change')[0].classList).toContain('c-chip--red')
        expect(all('import-change')[1].classList).toContain('c-chip')
        expect(all('import-change')[1].classList).toContain('c-chip--green')
      })

      it('a row with old price 5 and new price 4.8 shows -4.0%', async () => {
        await setup(of({ rows: [row('עגבנייה', 4.8)], truncated: false }))
        fixture.componentInstance['supplierId_'].set('sup1')
        await pasteAndParse()
        expect(byId('import-change')?.textContent?.trim()).toBe('-4.0%')
      })

      it('the save after a file read sends the invoice with the edited header and one line per kept row', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('שם א', 3), row('שם ב', 4), row('שם ג', 5)], {
          header: {
            supplierName: 'ירקות בע״מ',
            supplierTaxId: '123456789',
            invoiceDate: '2026-11-01',
            vatIncluded: true
          },
          supplier: { supplierId: 'sup1', matchedBy: 'taxId', supplierKey: 'tax:123456789' },
          printed: [{ name: 'שם ג', quantity: 2, unit: 'kg', unitPrice: 5, lineTotal: 10 }],
          draftId: 'd1',
          fileId: 'f1'
        })
        await readFile(new File(['%PDF'], 'i.pdf', { type: 'application/pdf' }))
        fixture.componentInstance['invoiceNumber_'].set('  INV-1 ')
        fixture.componentInstance['invoiceDate_'].set('2026-11-02')
        byId<HTMLButtonElement>('import-delete')!.click() // the first row
        fixture.detectChanges()
        await clickSave()
        const [supplierId, rows, invoice] = apply.calls.mostRecent().args
        expect(supplierId).toBe('sup1')
        expect(rows.length).toBe(2)
        expect(invoice).toEqual({
          supplierName: 'ירקן',
          supplierTaxId: '123456789',
          invoiceNumber: 'INV-1',
          invoiceDate: '2026-11-02',
          vatIncluded: true,
          source: 'pdf',
          fileId: 'f1',
          draftId: 'd1',
          supplierKey: 'tax:123456789',
          lines: [
            { printedName: 'שם ב', needsReview: false, row: 0 },
            { printedName: 'שם ג', needsReview: false, row: 1, quantity: 2, unit: 'kg', unitPrice: 5, lineTotal: 10 }
          ]
        })
      })

      it('a row deleted before saving after a file read has no invoice line', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('שם א', 3), row('שם ב', 4), row('שם ג', 5)], {
          supplier: { supplierId: 'sup1', supplierKey: 'name:ירקן' }
        })
        await readFile()
        byId<HTMLButtonElement>('import-delete')!.click() // the first row
        fixture.detectChanges()
        await clickSave()
        const [, rows, invoice] = apply.calls.mostRecent().args
        expect(rows.length).toBe(2)
        const names = invoice.lines.map((l: { printedName: string }) => l.printedName)
        expect(names).toEqual(['שם ב', 'שם ג'])
        expect(names).not.toContain('שם א')
        expect(invoice.lines.map((l: { row: number }) => l.row)).toEqual([0, 1])
      })

      it('the save after a pasted list sends no invoice', async () => {
        await setup(of({ rows: [row('בצל', 3)], truncated: false }))
        await pasteAndParse('בצל 3')
        await clickSave()
        expect(apply.calls.mostRecent().args[2]).toBeUndefined()
        expect(resolve).not.toHaveBeenCalled()
      })

      it('a paste after a file read clears the strip', async () => {
        await setup(of({ rows: [row('בצל', 3)], truncated: false }))
        withRead([row('גזר', 4)])
        await readFile()
        expect(byId('invoice-strip')).not.toBeNull()
        await pasteAndParse('בצל 3')
        expect(byId('invoice-strip')).toBeNull()
        expect(byId('import-supplier')).not.toBeNull()
      })

      it('with no supplier chosen and none printed the save is disabled and the message shows', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('בצל', 3)])
        await readFile()
        expect(byId<HTMLButtonElement>('import-save')!.getAttribute('aria-disabled')).toBe('true')
        byId<HTMLButtonElement>('import-save')!.click()
        await fixture.whenStable()
        expect(apply).not.toHaveBeenCalled()
        expect(byId('invoice-supplier-required')).not.toBeNull()
        expect(byId('invoice-supplier-required')!.textContent).toContain('invoice_supplier_required')
      })

      it('a printed supplier name is enough to save', async () => {
        await setup(of({ rows: [], truncated: false }))
        withRead([row('בצל', 3)], { header: { supplierName: 'ספק מודפס' } })
        await readFile()
        expect(byId<HTMLButtonElement>('import-save')!.disabled).toBeFalse()
        await clickSave()
        expect(apply.calls.mostRecent().args[2].supplierName).toBe('ספק מודפס')
      })

      it('a save answered with invoiceId null shows the summary and the invoice_trail_failed message', async () => {
        await setup(of({ rows: [], truncated: false }))
        apply.and.resolveTo({ created: 1, updated: 0, skipped: 0, skippedRows: [], invoiceId: null })
        withRead([row('בצל', 3)], { supplier: { supplierId: 'sup1', supplierKey: 'name:ירקן' } })
        await readFile()
        await clickSave()
        expect(onSetSuccessMsg).toHaveBeenCalledTimes(1)
        expect(onSetErrorMsg).toHaveBeenCalledWith('invoice_trail_failed')
        expect(byId('invoice-strip')).toBeNull()
      })
    })

    describe('VAT and the invoice unit (plan 844)', () => {
      const read = async (rows: ImportRow[], header: InvoiceReadResult['header']) => {
        readInvoice.and.resolveTo(
          readResult(rows, { header, supplier: { supplierId: 'sup1', supplierKey: 'name:ירקן' } })
        )
        await choosePhoto('import-photo-upload-input', receiptFile())
      }
      const save = async () => {
        byId<HTMLButtonElement>('import-save')!.click()
        await fixture.whenStable()
        fixture.detectChanges()
      }
      const sentPrice = () => (apply.calls.mostRecent().args[1] as { price: number }[])[0].price
      const sentVatIncluded = () => (apply.calls.mostRecent().args[2] as { vatIncluded?: boolean }).vatIncluded

      it('a VAT-inclusive invoice shows the price without VAT and the note, and sends the printed price', async () => {
        await setup(of({ rows: [], truncated: false }))
        await read([row('עגבנייה', 118)], { vatIncluded: true })
        expect(byId('import-vat-net')?.textContent).toContain('100')
        expect(byId('import-vat-net')?.textContent).toContain('import_vat_net_note')
        // the change percent uses the net price: 5 -> 100 is +1900%
        expect(byId('import-change')?.textContent?.trim()).toBe('+1900.0%')
        await save()
        expect(confirmOpen.calls.mostRecent().args[0]).toContain('100')
        expect(sentPrice()).toBe(118)
        expect(sentVatIncluded()).toBeTrue()
      })

      describe('goods with no VAT', () => {
        const box = () => byId<HTMLInputElement>('import-vat-zero')!
        const sentFlag = () => (apply.calls.mostRecent().args[1] as { vatZeroRated?: boolean }[])[0].vatZeroRated
        const fresh = () => ({ ...row('כרישה', 10), category: 'vegetables' })

        it('fresh produce keeps its printed price and is sent as bought with no VAT', async () => {
          await setup(of({ rows: [], truncated: false }))
          await read([fresh()], { vatIncluded: true })
          expect(box().checked).toBeTrue()
          expect(byId('import-vat-net')).toBeNull()
          await save()
          expect(sentPrice()).toBe(10)
          expect(sentFlag()).toBeTrue()
        })

        it('the owner can say that the line carries VAT', async () => {
          await setup(of({ rows: [], truncated: false }))
          await read([fresh()], { vatIncluded: true })
          box().click()
          fixture.detectChanges()
          expect(byId('import-vat-net')?.textContent).toContain('8.47')
          await save()
          expect(sentFlag()).toBeFalse()
        })

        it('other goods send no mark', async () => {
          await setup(of({ rows: [], truncated: false }))
          await read([row('עגבנייה', 118)], { vatIncluded: true })
          expect(box().checked).toBeFalse()
          await save()
          expect(sentFlag()).toBeUndefined()
        })

        describe('a printed VAT of 0 over goods that are not fresh', () => {
          const header = { vatIncluded: true, vatAmount: 0, total: 1118 }
          const sentFlags = () =>
            (apply.calls.mostRecent().args[1] as { vatZeroRated?: boolean }[]).map((r) => r.vatZeroRated)
          const tap = (id: string) => {
            byId<HTMLButtonElement>(id)!.click()
            fixture.detectChanges()
          }

          it('marks nothing by itself: it asks, and saving with no answer sends the rows unmarked', async () => {
            await setup(of({ rows: [], truncated: false }))
            await read([fresh(), row('סבון', 118)], header)
            expect(all('import-vat-zero').map((b) => (b as HTMLInputElement).checked)).toEqual([true, false])
            expect(byId('import-zero-vat')).not.toBeNull()
            await save()
            expect(sentFlags()).toEqual([true, undefined])
          })

          it('one tap says that nothing on the invoice carries VAT', async () => {
            await setup(of({ rows: [], truncated: false }))
            await read([fresh(), row('סבון', 118), row('מגבות', 5)], header)
            tap('import-zero-vat-yes')
            expect(byId('import-zero-vat')).toBeNull()
            expect(byId('import-vat-net')).toBeNull()
            await save()
            expect(sentFlags()).toEqual([true, true, true])
          })

          it('one tap says that these goods carry VAT; the fresh ones stay free of it', async () => {
            await setup(of({ rows: [], truncated: false }))
            await read([fresh(), row('סבון', 118)], header)
            tap('import-zero-vat-no')
            expect(byId('import-zero-vat')).toBeNull()
            expect(byId('import-vat-net')?.textContent).toContain('100')
            await save()
            expect(sentFlags()).toEqual([true, false])
          })

          it('fresh goods only, or a printed total that holds the VAT: no question', async () => {
            await setup(of({ rows: [], truncated: false }))
            await read([fresh()], header)
            expect(byId('import-zero-vat')).toBeNull()
            readInvoice.and.resolveTo(
              readResult([row('סבון', 5)], {
                header: { vatIncluded: false, vatAmount: 0, total: 1180 },
                printed: [{ name: 'סבון', lineTotal: 1000 }]
              } as never)
            )
            await choosePhoto('import-photo-upload-input', receiptFile())
            expect(byId('import-zero-vat')).toBeNull()
          })
        })

        it('the printed totals show that the prices include VAT when the invoice does not say', async () => {
          await setup(of({ rows: [], truncated: false }))
          readInvoice.and.resolveTo(
            readResult([row('סבון', 1180)], {
              header: { vatAmount: 180, total: 1180 },
              printed: [{ name: 'סבון', lineTotal: 1180 }]
            } as never)
          )
          await choosePhoto('import-photo-upload-input', receiptFile())
          expect(byId('import-vat-net')?.textContent).toContain('1,000')
        })

        it('says when the printed VAT does not fit the marks', async () => {
          const printed = [
            { name: 'כרישה', lineTotal: 1000 },
            { name: 'סבון', lineTotal: 500 }
          ]
          const rows = [fresh(), { ...row('סבון', 5), category: 'vegetables' }]
          await setup(of({ rows: [], truncated: false }))
          readInvoice.and.resolveTo(
            readResult(rows, { header: { vatIncluded: false, vatAmount: 90, total: 1590 }, printed } as never)
          )
          await choosePhoto('import-photo-upload-input', receiptFile())
          expect(byId('import-vat-gap')).not.toBeNull()
          ;(all('import-vat-zero')[1] as HTMLInputElement).click()
          fixture.detectChanges()
          expect(byId('import-vat-gap')).toBeNull()
        })
      })

      it('a business with dealer type patur is not netted', async () => {
        await setup(of({ rows: [], truncated: false }))
        storedSettings = { dealerType: 'patur' } as unknown as Record<string, number>
        await read([row('עגבנייה', 118)], { vatIncluded: true })
        expect(byId('import-vat-net')).toBeNull()
        await save()
        expect(sentPrice()).toBe(118)
      })

      it('a company business nets a VAT-included price like a murshe one (plan 879)', async () => {
        await setup(of({ rows: [], truncated: false }))
        storedSettings = { dealerType: 'company' } as unknown as Record<string, number>
        await read([row('עגבנייה', 118)], { vatIncluded: true })
        expect(byId('import-vat-net')?.textContent).toContain('100')
        await save()
        expect(sentPrice()).toBe(118)
        expect(sentVatIncluded()).toBeTrue()
      })

      it('VAT not stated is not netted', async () => {
        await setup(of({ rows: [], truncated: false }))
        await read([row('עגבנייה', 118)], {})
        expect(byId('import-vat-net')).toBeNull()
        await save()
        expect(sentPrice()).toBe(118)
      })

      it('a matched row priced in another unit shows the invoice unit note', async () => {
        await setup(of({ rows: [], truncated: false }))
        await read([row('עגבנייה', 0.006, { baseUnit: 'gram' }), row('מלפפון', 4.5)], {})
        const notes = all('import-invoice-unit')
        expect(notes.length).toBe(1)
        expect(notes[0].textContent).toContain('import_invoice_unit_note')
        expect(byId('import-unit-held')).toBeNull()
      })

      it('a held row shows the picker, and a compatible unit releases it', async () => {
        await setup(of({ rows: [], truncated: false }))
        await read([row('עגבנייה', 6, { baseUnit: 'unit' })], {})
        expect(byId('import-unit-held')).not.toBeNull()
        expect(byId('import-held-unit')).not.toBeNull()
        const comp = fixture.componentInstance as unknown as {
          updateRow: (id: number, patch: { baseUnit: string }) => void
          view_: () => { row: { id: number } }[]
        }
        comp.updateRow(comp.view_()[0].row.id, { baseUnit: 'kg' })
        fixture.detectChanges()
        expect(byId('import-unit-held')).toBeNull()
        expect(byId('import-held-unit')).toBeNull()
        expect(byId('import-status')?.textContent?.trim()).toBe('import_status_update')
      })
    })
  })

  describe('embedded mode (plan 634)', () => {
    const invoiceFile = (name = 'a.jpg') => new File(['x'], name, { type: 'image/jpeg' })
    const setInput = async (name: 'embedded' | 'file', value: unknown) => {
      fixture.componentRef.setInput(name, value)
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    it('embedded hides the page header and the paste box; the routed page keeps them', async () => {
      await setup(of({ rows: [], truncated: false }))
      expect(el().querySelector('app-page-header')).not.toBeNull()
      expect(byId('import-text')).not.toBeNull()
      await setInput('embedded', true)
      expect(el().querySelector('app-page-header')).toBeNull()
      expect(byId('import-text')).toBeNull()
    })

    it('a file input is read once per file object, and null drops the preview', async () => {
      await setup(of({ rows: [], truncated: false }))
      readInvoice.and.resolveTo(readResult([row('בצל', 3)]))
      const file = invoiceFile()
      await setInput('embedded', true)
      await setInput('file', file)
      expect(readInvoice).toHaveBeenCalledTimes(1)
      expect(readInvoice.calls.mostRecent().args[0]).toBe(file)
      expect(all('import-row').length).toBe(1)
      await setInput('file', file)
      expect(readInvoice).toHaveBeenCalledTimes(1)
      await setInput('file', null)
      expect(all('import-row').length).toBe(0)
    })

    it('applied is emitted after a save, with the invoice id (null when no invoice was recorded)', async () => {
      await setup(of({ rows: [], truncated: false }))
      apply.and.resolveTo({ created: 1, updated: 0, skipped: 0, skippedRows: [], invoiceId: 'inv1' })
      readInvoice.and.resolveTo(
        readResult([row('בצל', 3)], { supplier: { supplierId: 'sup1', supplierKey: 'name:ירקן' } })
      )
      const emitted: Array<{ invoiceId: string | null }> = []
      fixture.componentInstance.applied.subscribe((value) => emitted.push(value))
      await setInput('embedded', true)
      await setInput('file', invoiceFile())
      byId<HTMLButtonElement>('import-save')!.click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(emitted).toEqual([{ invoiceId: 'inv1' }])
    })
  })

  describe('plan 881: purchase units, supplier choice and the reader', () => {
    const text = (id: string) => byId(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    const comp = () => fixture.componentInstance
    const sentRows = () => apply.calls.mostRecent().args[1] as Record<string, unknown>[]

    async function readFile(rows: ImportRow[], extra: Partial<InvoiceReadResult> = {}): Promise<void> {
      await setup(of({ rows: [], truncated: false }))
      readInvoice.and.resolveTo(readResult(rows, extra))
      const input = byId<HTMLInputElement>('import-photo-upload-input')!
      const transfer = new DataTransfer()
      transfer.items.add(new File(['x'], 'receipt.jpg', { type: 'image/jpeg' }))
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
      await fixture.whenStable()
      fixture.detectChanges()
    }

    async function save(): Promise<void> {
      await comp()['saveAll']()
      fixture.detectChanges()
    }

    it('a row in another unit offers a new purchase unit, and saves it waiting or with its amount', async () => {
      await setup(of({ rows: [{ ...row('קמח', 54), baseUnit: 'unit' }], truncated: false }))
      comp()['supplierId_'].set('supF')
      await pasteAndParse()
      expect(byId('import-new-unit')).not.toBeNull()
      expect(byId('import-change')).toBeNull()
      await save()
      expect(sentRows()[0]['asPurchaseUnit']).toEqual({ unitSymbol: 'unit' })

      await pasteAndParse()
      comp()['setUnitAmount'](comp()['rows_']()[0].id, 5)
      fixture.detectChanges()
      expect(text('import-change')).toBe('+8.0%')
      await save()
      expect(sentRows()[0]['asPurchaseUnit']).toEqual({ unitSymbol: 'unit', amount: 5 })
    })

    it('compares with the chosen supplier, and with the average when there is none', async () => {
      await setup(of({ rows: [row('חלב', 126, { baseUnit: 'liter' })], truncated: false }))
      await pasteAndParse()
      expect(text('import-old-price')).toBe('import_vs_average ₪115.00')
      comp()['supplierId_'].set('supC')
      fixture.detectChanges()
      expect(text('import-old-price')).toBe('WAS ₪120.00 AT מחלבת ג')
      expect(text('import-change')).toBe('+5.0%')
    })

    it('names the rows saved without a supplier in the summary', async () => {
      await setup(of({ rows: [row('עגבנייה', 5.1)], truncated: false }))
      apply.and.resolveTo({ created: 0, updated: 1, skipped: 0, skippedRows: [] })
      await pasteAndParse()
      await save()
      expect(byId('import-saved-no-supplier')).not.toBeNull()
      expect(comp()['summary_']()?.noSupplier).toEqual(['עגבנייה'])
    })

    it('keeps a pasted list as the source file of the products it creates', async () => {
      await setup(of({ rows: [row('בצל', 3)], truncated: false }))
      upload.and.resolveTo('file1')
      await pasteAndParse()
      await save()
      expect(upload.calls.mostRecent().args[1]).toBe('invoice-text')
      expect(apply.calls.mostRecent().args[3]).toBe('file1')
    })

    it('the supplier the reader found is chosen and marked as filled by AI, with «no supplier» in the same list', async () => {
      await readFile([row('עגבניות', 6.2)], { supplier: { supplierId: 'sup1', supplierKey: 'name:ירקן' } })
      expect(comp()['supplierId_']()).toBe('sup1')
      expect(text('invoice-supplier-suggested')).toBe('import_filled_by_ai')
      expect(comp()['supplierOptions_']()[0]).toEqual({ value: '', label: 'import_no_supplier' })
      expect(byId('invoice-add-supplier')).toBeNull()
    })

    it('puts an unknown printed supplier in the field; its tag adds it, then the field holds it', async () => {
      await readFile([row('בצל', 3)], { header: { supplierName: 'ספק חדש', supplierTaxId: '514892015' } })
      const field = () => byId('invoice-supplier')!.querySelector('input') as HTMLInputElement
      expect(field().value).toBe('ספק חדש')
      expect(byId('select-free-text-tag')?.textContent?.trim()).toBe('import_supplier_missing_tag')
      expect(byId('invoice-add-supplier')).toBeNull()
      byId<HTMLButtonElement>('select-free-text-tag')!.click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(addSupplier).toHaveBeenCalledOnceWith('ספק חדש')
      expect(comp()['supplierId_']()).toBe('supE')
      await fixture.whenStable()
      fixture.detectChanges()
      expect(field().value).toBe('ספק ה')
      expect(byId('select-free-text-tag')).toBeNull()
    })

    it('marks a credit note, offers no price change and sends its negative lines and totals', async () => {
      await readFile([row('עגבנייה', 6.2)], {
        header: { supplierName: 'ירקן', total: -193.75, vatAmount: -29.55, isCreditNote: true },
        printed: [{ name: 'עגבנייה', quantity: -5, unit: 'kg', unitPrice: 6.2, lineTotal: -31 }]
      })
      expect(byId('invoice-credit-note')).not.toBeNull()
      expect(text('invoice-total')).toContain('-₪193.75')
      expect(text('invoice-vat-amount')).toContain('-₪29.55')
      expect(text('import-quantity')).toContain('-5')
      expect(byId('import-change')).toBeNull()
      expect(text('import-status')).toBe('import_status_same')
      await save()
      const invoice = apply.calls.mostRecent().args[2] as { lines: object[] }
      expect(invoice).toEqual(jasmine.objectContaining({ isCreditNote: true, total: -193.75, vatAmount: -29.55 }))
      expect(invoice.lines[0]).toEqual(jasmine.objectContaining({ quantity: -5, lineTotal: -31 }))
    })

    it('lists the waiting purchase units and saves one with its amount', async () => {
      pendingProducts = [
        {
          _id: 'p9',
          nameHebrew: 'חלב עיזים',
          baseUnit: 'liter',
          purchaseOptions: [],
          pendingUnits: [{ unitSymbol: 'unit', price: 8, supplierId: 'supC', at: 1 }]
        } as unknown as Product
      ]
      await setup(of({ rows: [], truncated: false }))
      pendingProducts = []
      expect(text('pending-unit-row')).toContain('חלב עיזים')
      const box = byId<HTMLInputElement>('pending-unit-amount')!
      box.value = '2'
      box.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      byId<HTMLButtonElement>('pending-unit-save')!.click()
      await fixture.whenStable()
      expect(updateProduct.calls.mostRecent().args[0]).toEqual(
        jasmine.objectContaining({
          pendingUnits: [],
          purchaseOptions: [
            { unitSymbol: 'unit', conversionRate: 2, uom: 'liter', priceOverride: 8, supplierIds: ['supC'] }
          ]
        })
      )
    })
  })

  describe('credit request strip (plan 857)', () => {
    /** Plan 937: the screen holds a read invoice (photo) — only then is a price above the agreed one an overcharge. */
    function holdInvoice(printed: InvoiceReadResult['printed'] = []): void {
      fixture.componentInstance['invoice_'].set({
        source: 'photo',
        header: {},
        supplierKey: 'name:ירקן',
        draftId: null,
        fileId: null,
        printed,
        suggestedSupplierId: ''
      })
    }

    async function saveWith(rows: ImportRow[], supplier: string, can = true, asInvoice = true): Promise<void> {
      await setup(of({ rows, truncated: false }), can)
      fixture.componentInstance['supplierId_'].set(supplier)
      await pasteAndParse()
      if (asInvoice) holdInvoice()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
    }

    it('plan 937: a pasted price list above the agreed price is saved with no strip and no credit request', async () => {
      await saveWith([row('עגבנייה', 10.4)], 'sup1', true, false)
      expect(apply).toHaveBeenCalledTimes(1)
      expect(byId('credit-strip')).toBeNull()
      expect(byId('credit-open')).toBeNull()
    })

    it('plan 937: the same row read from an invoice shows the strip', async () => {
      await saveWith([row('עגבנייה', 10.4)], 'sup1')
      expect(byId('credit-strip')?.textContent).toContain('1 פריטים חויבו מעל המחיר המוסכם')
    })

    it('plan 937: invoice B opens the credit with the printed quantities, the lines and the total', async () => {
      const seeded = [
        { _id: 'b1', nameHebrew: 'עגבניות', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 8 }] },
        { _id: 'b2', nameHebrew: 'תפוחי אדמה', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 5 }] },
        { _id: 'b3', nameHebrew: 'בזיליקום', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 80 }] }
      ] as unknown as Product[]
      const rows = [row('עגבניות', 8.8), row('תפוחי אדמה', 5.5), row('בזיליקום', 84)]
      await setup(of({ rows, truncated: false }))
      ;(TestBed.inject(KitchenStateService).products_ as unknown as { set(p: Product[]): void }).set(seeded)
      TestBed.inject(ProductNameMatcherService).matchExact = (name: string) => matchProductName(name, seeded)
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse('עגבניות 8.8')
      holdInvoice([
        { name: 'עגבניות', quantity: 20, unit: 'ק"ג', unitPrice: 8.8, lineTotal: 176 },
        { name: 'תפוחי אדמה', quantity: 25, unit: 'ק"ג', unitPrice: 5.5, lineTotal: 137.5 },
        { name: 'בזיליקום', quantity: 1, unit: 'ק"ג', unitPrice: 84, lineTotal: 84 }
      ])
      const lines = (fixture.componentInstance as unknown as { gapLines_(): CreditLine[] }).gapLines_()
      expect(lines.map((l) => l.qty)).toEqual([20, 25, 1])
      expect(creditTotal(lines).total).toBe(32.5)
    })

    it('plan 937: a quantity with no printed unit is read in the row unit (20 kg of a gram product)', async () => {
      const seeded = [
        { _id: 'g1', nameHebrew: 'קמח לבן', baseUnit: 'gram', sources: [{ supplierId: 'sup1', price: 0.05 }] }
      ] as unknown as Product[]
      await setup(of({ rows: [row('קמח לבן', 70)], truncated: false }))
      ;(TestBed.inject(KitchenStateService).products_ as unknown as { set(p: Product[]): void }).set(seeded)
      TestBed.inject(ProductNameMatcherService).matchExact = (name: string) => matchProductName(name, seeded)
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse('קמח לבן 70')
      holdInvoice([{ name: 'קמח לבן', quantity: 20, unit: null, unitPrice: 70, lineTotal: 1400 }])
      const lines = (fixture.componentInstance as unknown as { gapLines_(): CreditLine[] }).gapLines_()
      expect(lines.map((l) => l.qty)).toEqual([20000])
    })

    it('plan 937: a row with no printed quantity keeps the empty box', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      holdInvoice([{ name: 'עגבנייה', quantity: null, unit: null, unitPrice: 6.2, lineTotal: null }])
      const lines = (fixture.componentInstance as unknown as { gapLines_(): CreditLine[] }).gapLines_()
      expect(lines.map((l) => l.qty)).toEqual([null])
    })

    it('shows after a save above its own supplier old price, and the button opens the popup', async () => {
      await saveWith([row('עגבנייה', 6.2)], 'sup1')
      expect(byId('credit-strip')?.textContent).toContain('1 פריטים חויבו מעל המחיר המוסכם')
      byId<HTMLButtonElement>('credit-open')!.click()
      fixture.detectChanges()
      expect(el().querySelector('app-credit-request-dialog')).not.toBeNull()
    })

    it('plan 878: the strip explains the agreed price in a tooltip', async () => {
      await saveWith([row('עגבנייה', 6.2)], 'sup1')
      const text = byId('credit-strip')!.querySelector<HTMLElement>('.import-credit__text')!
      text.focus()
      expect(document.body.querySelector('.c-tooltip')?.textContent).toContain('credit_request_agreed_hint')
      text.blur()
    })

    it('plan 887: the demo file price-list-above-agreed.csv shows the strip for its two rises, with the supplier chosen', async () => {
      // The data rows of docs/demo-files/price-list-above-agreed.csv as they are (server/test/demo-files.test.js keeps them equal).
      const DEMO_ROWS = [
        'מלפפון,kg,ירקות,ירקות השדה,6.05,,',
        'פלפל אדום,kg,ירקות,ירקות השדה,15,,',
        'קישוא,kg,ירקות,ירקות השדה,6.5,,'
      ]
      // The seeded prices of «ירקות השדה» (server/scripts/lib/demo-data.js), here under the spec's supplier sup1.
      const seeded = [
        { _id: 'd1', nameHebrew: 'מלפפון', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 5.5 }] },
        { _id: 'd2', nameHebrew: 'פלפל אדום', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 12 }] },
        { _id: 'd3', nameHebrew: 'קישוא', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 6.5 }] }
      ] as unknown as Product[]
      const rows = DEMO_ROWS.map((line) => {
        const [name, unit, , , price] = line.split(',')
        return row(name, Number(price), { baseUnit: unit })
      })
      await setup(of({ rows, truncated: false }))
      ;(TestBed.inject(KitchenStateService).products_ as unknown as { set(p: Product[]): void }).set(seeded)
      TestBed.inject(ProductNameMatcherService).matchExact = (name: string) => matchProductName(name, seeded)
      fixture.componentInstance['supplierId_'].set('sup1')
      await pasteAndParse()
      holdInvoice()
      const comp = fixture.componentInstance as unknown as { gapLines_(): { name: string }[] }
      expect(comp.gapLines_().map((l) => l.name)).toEqual(['מלפפון', 'פלפל אדום'])
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(byId('credit-strip')?.textContent).toContain('2 פריטים חויבו מעל המחיר המוסכם')
    })

    it('plan 887: with no supplier chosen a file gives no strip (a file does not choose one)', async () => {
      await setup(of({ rows: [row('עגבנייה', 6.2)], truncated: false }))
      await pasteAndParse()
      await fixture.componentInstance['saveAll']()
      fixture.detectChanges()
      expect(byId('credit-strip')).toBeNull()
    })

    it('gives no strip for another supplier price added as a new source', async () => {
      await saveWith([row('לחם', 142)], 'supE')
      expect(byId('credit-strip')).toBeNull()
    })

    it('gives no strip for a lower price, an unchanged price, a new product or a held row', async () => {
      await saveWith(
        [row('עגבנייה', 4), row('מלפפון', 4.5), row('בצל', 3), { ...row('פטרוזיליה', 9), baseUnit: 'unit' }],
        'sup1'
      )
      expect(byId('credit-strip')).toBeNull()
    })

    it('is not drawn for a user without money permission', async () => {
      await setup(of({ rows: [], truncated: false }), false)
      const comp = fixture.componentInstance as unknown as {
        rows_: { set(rows: unknown[]): void }
        supplierId_: { set(id: string): void }
        toPreviewRow_(r: ImportRow): unknown
        gapLines_(): unknown[]
      }
      comp.supplierId_.set('sup1')
      comp.rows_.set([comp.toPreviewRow_(row('עגבנייה', 6.2))])
      expect(comp.gapLines_()).toEqual([])
      fixture.detectChanges()
      expect(byId('credit-strip')).toBeNull()
    })
  })

  describe('a new row changes its unit (plan 929)', () => {
    const turn = async (price: number | null, from: string, to: string): Promise<number | null> => {
      await setup(of({ rows: [row('טחינה גולמית', price, { baseUnit: from })], truncated: false }))
      await pasteAndParse('טחינה גולמית')
      const id = fixture.componentInstance['rows_']()[0].id
      fixture.componentInstance['setRowUnit'](id, to)
      return fixture.componentInstance['rows_']()[0].price
    }

    it('converts the price inside the family', async () => {
      expect(await turn(0.025, 'gram', 'kg')).toBe(25)
    })

    it('converts 0.022 a gram to 22 a kg', async () => {
      expect(await turn(0.022, 'gram', 'kg')).toBe(22)
    })

    it('keeps the price across families', async () => {
      expect(await turn(6, 'kg', 'unit')).toBe(6)
    })

    it('leaves a row with no price without a price', async () => {
      expect(await turn(null, 'gram', 'kg')).toBeNull()
    })
  })
})
