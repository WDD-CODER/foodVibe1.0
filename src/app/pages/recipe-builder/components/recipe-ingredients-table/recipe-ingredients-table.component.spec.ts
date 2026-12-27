import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { RecipeIngredientsTableComponent } from './recipe-ingredients-table.component'
import { UnitRegistryService } from '@services/unit-registry.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { Product } from '@models/product.model'
import { ProductUnitAdded } from '@services/unit-registry.service'
import { GeminiService } from '@services/gemini.service'
import { UserMsgService } from '@services/user-msg.service'
import { PermissionService } from '@services/permission.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { TrashService } from '@services/trash.service'
import { RecipeFormService } from '../../services/recipe-form.service'
import { By } from '@angular/platform-browser'
import { IngredientSearchComponent } from '../ingredient-search/ingredient-search.component'

describe('RecipeIngredientsTableComponent', () => {
  let component: RecipeIngredientsTableComponent
  let fixture: ComponentFixture<RecipeIngredientsTableComponent>
  let fb: FormBuilder

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeIngredientsTableComponent, ReactiveFormsModule, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [FormBuilder, provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents()

    fb = TestBed.inject(FormBuilder)
    const ingredientsFormArray = fb.array([
      fb.group({
        amount_net: [0],
        nameHebrew: [''],
        referenceId: [''],
        item_type_: ['product'],
        unit: ['gram'],
        priceOverride: [null]
      })
    ])

    fixture = TestBed.createComponent(RecipeIngredientsTableComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('ingredientsFormArray', ingredientsFormArray)
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('the drag handle is shown at phone (390px) and tablet (768px) widths (plan 812)', () => {
    const host = fixture.nativeElement as HTMLElement
    document.body.appendChild(host)
    for (const width of [390, 768]) {
      host.style.display = 'block'
      host.style.inlineSize = width + 'px'
      fixture.detectChanges()
      const handle = host.querySelector<HTMLElement>('.col-drag')
      expect(handle).not.toBeNull()
      expect(getComputedStyle(handle!).display).not.toBe('none')
    }
    host.remove()
  })

  describe('unit dropdown on a phone (plan 976)', () => {
    const widths = [280, 320, 360, 390, 400, 401, 520, 700]
    const cssColor = (host: HTMLElement, value: string): string => {
      const probe = document.createElement('div')
      host.appendChild(probe)
      probe.style.borderColor = value
      probe.style.borderStyle = 'solid'
      const color = getComputedStyle(probe).borderTopColor
      probe.remove()
      return color
    }
    const overlaps = (a: DOMRect, b: DOMRect): boolean =>
      a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1

    for (const width of widths) {
      it(
        'at ' + width + ' px the unit box sits inside its row, clear of the amount and the cost, with an outline',
        () => {
          const host = fixture.nativeElement as HTMLElement
          document.body.appendChild(host)
          host.style.display = 'block'
          host.style.inlineSize = width + 'px'
          fixture.detectChanges()
          const row = host.querySelector<HTMLElement>('.ingredient-grid-row')!.getBoundingClientRect()
          const trigger = host.querySelector<HTMLElement>('.col-unit .custom-select-trigger')!
          const box = trigger.getBoundingClientRect()
          const cost = host.querySelector<HTMLElement>('.col-cost')!.getBoundingClientRect()
          const qty = host.querySelector<HTMLElement>('.col-quantity')!.getBoundingClientRect()

          expect(box.left).toBeGreaterThanOrEqual(row.left - 1)
          expect(box.right).toBeLessThanOrEqual(row.right + 1)
          expect(overlaps(box, cost)).withContext('unit box meets the cost').toBeFalse()
          expect(overlaps(box, qty)).withContext('unit box meets the amount').toBeFalse()

          trigger.style.transition = 'none'
          const css = getComputedStyle(trigger)
          expect(parseFloat(css.borderTopWidth)).toBeGreaterThanOrEqual(1)
          expect(css.borderTopStyle).toBe('solid')
          expect(css.borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
          expect(css.borderTopColor).toBe(cssColor(host, 'var(--border-default)'))

          const input = trigger.querySelector<HTMLInputElement>('input')!
          input.focus()
          const focused = getComputedStyle(trigger)
          expect(focused.borderTopColor).toBe(cssColor(host, 'var(--border-focus)'))
          expect(focused.boxShadow).not.toBe('none')
          input.blur()
          host.remove()
        }
      )
    }
  })

  it('a row re-inserted from outside is rendered without another user action (plan 511)', () => {
    const arr = component.ingredientsFormArray()
    const count = (): number => fixture.nativeElement.querySelectorAll('.col-unit app-custom-select').length
    const removed = arr.at(0)
    arr.removeAt(0)
    fixture.detectChanges()
    expect(count()).toBe(0)
    arr.insert(0, removed)
    fixture.detectChanges()
    expect(count()).toBe(1)
  })

  it('the down arrow on the first row grip moves it to the second place (plan 742)', () => {
    const arr = component.ingredientsFormArray()
    arr.at(0).patchValue({ nameHebrew: 'first', referenceId: 'r1' })
    arr.push(
      fb.group({
        amount_net: [0],
        nameHebrew: ['second'],
        referenceId: ['r2'],
        item_type_: ['product'],
        unit: ['gram'],
        priceOverride: [null]
      })
    )
    fixture.detectChanges()
    const grip = fixture.nativeElement.querySelector('.ingredient-grid-row .col-drag') as HTMLElement
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    expect(arr.at(0).get('nameHebrew')?.value).toBe('second')
    expect(arr.at(1).get('nameHebrew')?.value).toBe('first')
  })

  it('Enter inside the unit picker asks for the next row instead of picking a unit (plan 511)', () => {
    let added = 0
    component.addIngredient.subscribe(() => added++)
    const cell = fixture.nativeElement.querySelector('.col-unit') as HTMLElement
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    cell.dispatchEvent(ev)
    expect(added).toBe(1)
    expect(ev.defaultPrevented).toBeTrue()
  })

  it('shows add row first and paste second; the first adds a row (plan 977)', () => {
    let added = 0
    component.addIngredient.subscribe(() => added++)
    const buttons = fixture.nativeElement.querySelectorAll('.ingredients-actions > button') as NodeListOf<HTMLElement>
    expect(buttons.length).toBe(2)
    expect(buttons[0].getAttribute('data-testid')).toBe('ing-add-row')
    expect(buttons[0].textContent).toContain('add_row')
    expect(buttons[1].classList).toContain('paste-ingredients-btn')
    buttons[0].click()
    expect(added).toBe(1)
  })

  // Plan 423 - a unit added from a recipe line weighs what the chef typed for THIS product.
  describe('add unit from a line (plan 423)', () => {
    const product = {
      _id: 'p1',
      nameHebrew: 'חמוצים',
      baseUnit: 'kg',
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 2, uom: 'kg' }]
    } as unknown as Product

    function lineGroup() {
      return fb.group({
        amount_net: [1],
        referenceId: ['p1'],
        item_type: ['product'],
        unit: [''],
        priceOverride: [null]
      })
    }

    it('opens the unit window in product mode and saves the typed amount on the product', fakeAsync(() => {
      const registry = TestBed.inject(UnitRegistryService)
      const open = spyOn(registry, 'openUnitCreator')
      let deliver!: (added: ProductUnitAdded | null) => void
      spyOn(registry, 'awaitProductUnitAdded').and.returnValue(new Promise((resolve) => (deliver = resolve)))
      const save = spyOn(TestBed.inject(KitchenStateService), 'saveProduct').and.returnValue(Promise.resolve(product))
      spyOn(component, 'getItemMetadata').and.returnValue(product)
      spyOn(component, 'updateLineCalculations')
      const group = lineGroup()

      component.onUnitChange(group, 0, '__add_unit__')
      tick()
      expect(open).toHaveBeenCalledWith(
        jasmine.objectContaining({ forProduct: { name: 'חמוצים', baseUnit: 'kg' }, existingUnitSymbols: ['box'] })
      )

      deliver({ key: 'jar', amount: 350, basis: 'gram' })
      tick()
      const saved = save.calls.mostRecent().args[0] as Product
      expect(saved.purchaseOptions.at(-1)).toEqual({
        unitSymbol: 'jar',
        conversionRate: 350,
        uom: 'gram',
        priceOverride: 0
      })
      expect(group.get('unit')?.value).toBe('jar')
    }))

    it('never reads the shared rate: a registry rate of 500 g for the unit does not reach the product', fakeAsync(() => {
      const registry = TestBed.inject(UnitRegistryService)
      spyOn(registry, 'openUnitCreator')
      const getConversion = spyOn(registry, 'getConversion').and.returnValue(500)
      let deliver!: (added: ProductUnitAdded | null) => void
      spyOn(registry, 'awaitProductUnitAdded').and.returnValue(new Promise((resolve) => (deliver = resolve)))
      const save = spyOn(TestBed.inject(KitchenStateService), 'saveProduct').and.returnValue(Promise.resolve(product))
      spyOn(component, 'getItemMetadata').and.returnValue(product)
      spyOn(component, 'updateLineCalculations')

      component.onUnitChange(lineGroup(), 0, '__add_unit__')
      tick()
      deliver({ key: 'jar', amount: 350, basis: 'gram' })
      tick()
      expect((save.calls.mostRecent().args[0] as Product).purchaseOptions.at(-1)?.conversionRate).toBe(350)
      expect(getConversion).not.toHaveBeenCalled()
    }))
  })

  // Plan 439 - pasted ingredient lines become rows; a line that cannot be read stays as a red "not ready" row.
  describe('paste ingredients (plan 439)', () => {
    const products = [
      { _id: 'p1', nameHebrew: 'עגבניות', baseUnit: 'kg' },
      { _id: 'p2', nameHebrew: 'מלח', baseUnit: 'kg' }
    ] as unknown as Product[]
    const rows = () => component.ingredientsFormArray().controls

    beforeEach(() => {
      spyOn(TestBed.inject(GeminiService), 'matchProductNames').and.resolveTo([])
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue(products)
      spyOn(TestBed.inject(TranslationService), 'resolveUnit').and.callFake((t: string) =>
        t === 'גרם' ? 'gram' : null
      )
      spyOn(component, 'updateLineCalculations')
    })

    it('adds one row per line, links known products, keeps the unreadable line as unlinked text', () => {
      component.onPasteIngredients('2 ק"ג עגבניות\n200 גרם מלח\nקצת פטרוזיליה')
      expect(rows().length).toBe(3)
      expect(rows()[0].get('referenceId')?.value).toBe('p1')
      expect(rows()[0].get('amount_net')?.value).toBe(2)
      expect(rows()[0].get('unit')?.value).toBe('kg')
      expect(rows()[1].get('referenceId')?.value).toBe('p2')
      expect(rows()[1].get('unit')?.value).toBe('gram')
      const third = rows()[2] as FormGroup
      expect(third.get('nameHebrew')?.value).toBe('קצת פטרוזיליה')
      expect(third.get('referenceId')?.value).toBeFalsy()
      expect((component as unknown as { isUnlinkedRow: (g: FormGroup) => boolean }).isUnlinkedRow(third)).toBeTrue()
      expect(third.valid).toBeTrue()
    })

    it('replaces the empty trailing row instead of keeping it', () => {
      expect(rows().length).toBe(1)
      component.onPasteIngredients('3 ביצים')
      expect(rows().length).toBe(1)
      expect(rows()[0].get('nameHebrew')?.value).toBe('ביצים')
    })

    it('appends after rows that already have content', () => {
      component.onPasteIngredients('3 ביצים')
      component.onPasteIngredients('1 גרם מלח')
      expect(rows().length).toBe(2)
    })

    it('does nothing for blank text', () => {
      component.onPasteIngredients('  \n ')
      expect(rows().length).toBe(1)
    })
  })

  // Plan 463 - a pasted name that exists in the inventory (any plural / spelling) links; the AI step handles the rest.
  describe('paste matching (plan 463)', () => {
    const products = [
      { _id: 'p1', nameHebrew: 'עגבנייה', baseUnit: 'kg' },
      { _id: 'p2', nameHebrew: 'מלח', baseUnit: 'kg' },
      { _id: 'p3', nameHebrew: 'פטרוזיליה', baseUnit: 'kg' }
    ] as unknown as Product[]
    const rows = () => component.ingredientsFormArray().controls
    let matchProductNames: jasmine.Spy

    const flush = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve()
    }

    beforeEach(() => {
      matchProductNames = spyOn(TestBed.inject(GeminiService), 'matchProductNames')
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue(products)
      spyOn(TestBed.inject(TranslationService), 'resolveUnit').and.callFake((t: string) =>
        t === 'גרם' ? 'gram' : null
      )
      spyOn(component, 'updateLineCalculations')
    })

    it('links a plural and a known product at once and never calls the AI step', async () => {
      matchProductNames.and.resolveTo([])
      component.onPasteIngredients('2 ק"ג עגבניות\n200 גרם מלח')
      await flush()
      expect(rows()[0].get('referenceId')?.value).toBe('p1')
      expect(rows()[0].get('nameHebrew')?.value).toBe('עגבנייה')
      expect(rows()[1].get('referenceId')?.value).toBe('p2')
      expect(matchProductNames).not.toHaveBeenCalled()
    })

    it('marks a pasted row as matching while the AI step runs, and clears it when the answer arrives', async () => {
      let answer!: (m: { i: number; product: null }[]) => void
      matchProductNames.and.returnValue(new Promise((resolve) => (answer = resolve)))
      component.onPasteIngredients('1 צרור פטרוזיליה')
      const matching = () => (component as unknown as { matchingRows_: () => ReadonlySet<unknown> }).matchingRows_()
      expect(matching().has(rows()[0])).toBeTrue()
      answer([{ i: 0, product: null }])
      await flush()
      expect(matching().size).toBe(0)
    })

    it('adds an unmatched line unlinked, then links it when the AI answer arrives, keeping the amount', async () => {
      let answer!: (m: { i: number; product: number }[]) => void
      matchProductNames.and.returnValue(new Promise((resolve) => (answer = resolve)))
      component.onPasteIngredients('1 צרור פטרוזיליה')
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
      answer([{ i: 0, product: 2 }])
      await flush()
      expect(matchProductNames).toHaveBeenCalledTimes(1)
      expect(rows()[0].get('referenceId')?.value).toBe('p3')
      expect(rows()[0].get('item_type')?.value).toBe('product')
      expect(rows()[0].get('nameHebrew')?.value).toBe('פטרוזיליה')
      expect(rows()[0].get('nameSnapshot')?.value).toBe('פטרוזיליה')
      expect(rows()[0].get('amount_net')?.value).toBe(1)
      expect(component.updateLineCalculations).toHaveBeenCalledWith(0)
    })

    it('leaves a row alone when its name was edited before the answer arrived', async () => {
      let answer!: (m: { i: number; product: number }[]) => void
      matchProductNames.and.returnValue(new Promise((resolve) => (answer = resolve)))
      component.onPasteIngredients('1 צרור פטרוזיליה')
      rows()[0].patchValue({ nameHebrew: 'שמיר' })
      answer([{ i: 0, product: 2 }])
      await flush()
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
      expect(rows()[0].get('nameHebrew')?.value).toBe('שמיר')
    })

    it('leaves a row alone when it was removed before the answer arrived', async () => {
      let answer!: (m: { i: number; product: number }[]) => void
      matchProductNames.and.returnValue(new Promise((resolve) => (answer = resolve)))
      component.onPasteIngredients('1 צרור פטרוזיליה\n3 ק"ג שום')
      component.ingredientsFormArray().removeAt(0)
      answer([{ i: 0, product: 2 }])
      await flush()
      expect(rows().length).toBe(1)
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
    })

    // Plan 490: a text-only line goes to the matcher for options only — never linked.
    it('sends a text-only line for options only and never links it', async () => {
      matchProductNames.and.resolveTo([{ i: 0, product: 2 }])
      component.onPasteIngredients('קצת פטרוזיליה')
      await flush()
      expect(matchProductNames).toHaveBeenCalledTimes(1)
      expect(matchProductNames.calls.mostRecent().args[0]).toEqual([{ name: 'קצת פטרוזיליה', unit: '' }])
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
      expect(rows()[0].get('nameHebrew')?.value).toBe('קצת פטרוזיליה')
      const suggestionsFor = (component as unknown as { suggestionsFor: (g: FormGroup) => readonly Product[] })
        .suggestionsFor
      expect(suggestionsFor.call(component, rows()[0] as FormGroup).map((x) => x._id)).toEqual(['p3'])
    })

    it('shows one calm message and leaves the row red when the AI step fails', async () => {
      matchProductNames.and.rejectWith(new Error('502'))
      const warn = spyOn(TestBed.inject(UserMsgService), 'onSetWarningMsg')
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k?: string) => `he:${k}`)
      component.onPasteIngredients('1 צרור שום')
      await flush()
      expect(warn).toHaveBeenCalledOnceWith('he:paste_ingredients_match_failed')
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
    })

    it('shows the monthly cap message when the AI step is refused by the cap (plan 620)', async () => {
      matchProductNames.and.rejectWith(
        new HttpErrorResponse({
          status: 429,
          error: { error: 'ai_monthly_cap_reached', code: 'ai_monthly_cap_reached' }
        })
      )
      const warn = spyOn(TestBed.inject(UserMsgService), 'onSetWarningMsg')
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k?: string) => `he:${k}`)
      component.onPasteIngredients('1 צרור שום')
      await flush()
      expect(warn).toHaveBeenCalledOnceWith('he:ai_monthly_cap_reached')
    })

    it('shows no message when the AI step fails for a paste of only text lines', async () => {
      matchProductNames.and.rejectWith(new Error('502'))
      const warn = spyOn(TestBed.inject(UserMsgService), 'onSetWarningMsg')
      component.onPasteIngredients('קצת פטרוזיליה')
      await flush()
      expect(matchProductNames).toHaveBeenCalledTimes(1)
      expect(warn).not.toHaveBeenCalled()
      expect(rows()[0].get('nameHebrew')?.value).toBe('קצת פטרוזיליה')
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
    })

    it('shows no message when the AI answers that nothing fits', async () => {
      matchProductNames.and.resolveTo([])
      const warn = spyOn(TestBed.inject(UserMsgService), 'onSetWarningMsg')
      component.onPasteIngredients('שום יבש בכמות קטנה')
      component.onPasteIngredients('2 גרם שום יבש')
      await flush()
      expect(warn).not.toHaveBeenCalled()
      expect(rows().every((r) => !r.get('referenceId')?.value)).toBeTrue()
    })
  })

  // Plan 490 - «לא מוכן» saves nothing; it opens the search with the inventory's options first.
  describe('not ready opens options, saves nothing (plan 490)', () => {
    const products = [
      { _id: 'p1', nameHebrew: 'מלח שולחן', baseUnit: 'gram' },
      { _id: 'p2', nameHebrew: 'מלח גס', baseUnit: 'gram' },
      {
        _id: 'p3',
        nameHebrew: 'מלח',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'box', conversionRate: 1, uom: 'kg' }]
      }
    ] as unknown as Product[]
    const rows = () => component.ingredientsFormArray().controls as FormGroup[]
    let matchProductNames: jasmine.Spy
    let addProduct: jasmine.Spy
    let saveProduct: jasmine.Spy
    type Internals = {
      onUnlinkedBadgeClick: (g: FormGroup, i: number) => void
      editingNameAtRow_: () => number | null
      suggestionsFor: (g: FormGroup) => readonly Product[]
    }
    const internals = () => component as unknown as Internals
    const flush = async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve()
    }

    beforeEach(() => {
      matchProductNames = spyOn(TestBed.inject(GeminiService), 'matchProductNames')
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue(products)
      const productData = TestBed.inject(ProductDataService)
      spyOn(productData, 'allProducts_').and.returnValue(products)
      addProduct = spyOn(productData, 'addProduct')
      saveProduct = spyOn(TestBed.inject(KitchenStateService), 'saveProduct')
      spyOn(TestBed.inject(TranslationService), 'resolveUnit').and.callFake((t: string) =>
        t === 'גרם' ? 'gram' : null
      )
      spyOn(component, 'updateLineCalculations')
    })

    it('clicking «לא מוכן» with no same-name product saves nothing and opens the search on that row', async () => {
      matchProductNames.and.resolveTo([])
      component.onPasteIngredients('2 כף שום יבש קלוי')
      await flush()
      internals().onUnlinkedBadgeClick(rows()[0], 0)
      expect(addProduct).not.toHaveBeenCalled()
      expect(saveProduct).not.toHaveBeenCalled()
      expect(internals().editingNameAtRow_()).toBe(0)
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
    })

    it('a row whose name equals an existing product is linked as before (plan 485)', () => {
      rows()[0].patchValue({ nameHebrew: 'מלח', referenceId: '' })
      internals().onUnlinkedBadgeClick(rows()[0], 0)
      expect(rows()[0].get('referenceId')?.value).toBe('p3')
      expect(addProduct).not.toHaveBeenCalled()
    })

    it('stores the AI options for the row and passes them to the search while that row is edited', async () => {
      matchProductNames.and.resolveTo([{ i: 0, product: null, options: [0, 1] }])
      component.onPasteIngredients('200 גרם salt')
      await flush()
      expect(rows()[0].get('referenceId')?.value).toBeFalsy()
      expect(
        internals()
          .suggestionsFor(rows()[0])
          .map((p) => p._id)
      ).toEqual(['p1', 'p2'])
      internals().onUnlinkedBadgeClick(rows()[0], 0)
      fixture.detectChanges()
      const search = fixture.debugElement.query(By.directive(IngredientSearchComponent))
        .componentInstance as IngredientSearchComponent
      expect(search.suggestions().map((p) => p._id)).toEqual(['p1', 'p2'])
    })

    it('picking a product on an unlinked pasted row keeps its amount and unit', async () => {
      matchProductNames.and.resolveTo([])
      component.onPasteIngredients('200 גרם salt')
      await flush()
      internals().onUnlinkedBadgeClick(rows()[0], 0)
      component.onItemSelected({ ...products[2], item_type_: 'product' }, rows()[0])
      expect(rows()[0].get('referenceId')?.value).toBe('p3')
      expect(rows()[0].get('amount_net')?.value).toBe(200)
      expect(rows()[0].get('unit')?.value).toBe('gram')
      expect(internals().suggestionsFor(rows()[0])).toEqual([])
    })
  })

  // Plan 536 - each line keeps its own supplier; only the owner picks.
  describe('line supplier (plan 536)', () => {
    const onion = {
      _id: 'onion',
      nameHebrew: 'בצל',
      baseUnit: 'kg',
      yieldFactor: 1,
      purchaseOptions: [],
      sources: [
        { supplierId: 'david', price: 4 },
        { supplierId: 'shuk', price: 6 }
      ]
    } as unknown as Product
    const row = () => component.ingredientsFormArray().at(0) as FormGroup
    const pick = (id: string | null) =>
      (component as unknown as { onSupplierPicked(g: FormGroup, id: string | null): void }).onSupplierPicked(row(), id)

    beforeEach(() => {
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue([onion])
      const arr = fb.array([
        fb.group({
          amount_net: [2],
          nameHebrew: ['בצל'],
          referenceId: ['onion'],
          item_type: ['product'],
          unit: ['kg'],
          total_cost: [0],
          supplierId: [null as string | null]
        })
      ])
      fixture.componentRef.setInput('ingredientsFormArray', arr)
      fixture.detectChanges()
    })

    it('an owner pick sets the control, makes the form dirty and re-costs the line', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      pick('shuk')
      expect(row().get('supplierId')?.value).toBe('shuk')
      expect(row().get('supplierId')?.dirty).toBeTrue()
      expect(component.ingredientsFormArray().dirty).toBeTrue()
      expect(row().get('total_cost')?.value).toBe(12)
      pick(null)
      expect(row().get('total_cost')?.value).toBe(10)
    })

    it('staff cannot set it', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(false)
      pick('shuk')
      expect(row().get('supplierId')?.value).toBeNull()
      expect(row().get('total_cost')?.value).toBe(10)
    })

    it('picking another product or clearing the row resets the supplier', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      pick('shuk')
      component.onItemSelected({ ...onion, item_type_: 'product' } as never, row())
      expect(row().get('supplierId')?.value).toBeNull()
      pick('shuk')
      component.clearIngredient(row())
      expect(row().get('supplierId')?.value).toBeNull()
    })
  })

  // Plan 889 - picking a supplier moves the line to that supplier's own unit; one cost rule.
  describe('supplier unit (plan 889)', () => {
    const rice = {
      _id: 'rice',
      nameHebrew: 'אורז',
      baseUnit: 'kg',
      yieldFactor: 1,
      purchaseOptions: [
        { unitSymbol: 'שק', conversionRate: 10, uom: 'kg', supplierIds: ['a'] },
        { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['b'] }
      ],
      sources: [
        { supplierId: 'a', price: 8 },
        { supplierId: 'b', price: 6 },
        { supplierId: 'c', price: 7 }
      ]
    } as unknown as Product
    const suppliers = new Map([
      ['a', { _id: 'a', nameHebrew: 'אלף' }],
      ['b', { _id: 'b', nameHebrew: 'בית' }],
      ['c', { _id: 'c', nameHebrew: 'גימל' }]
    ])
    const row = () => component.ingredientsFormArray().at(0) as FormGroup
    const pick = (id: string | null) =>
      (component as unknown as { onSupplierPicked(g: FormGroup, id: string | null): void }).onSupplierPicked(row(), id)
    let notice: jasmine.Spy

    const setRow = (unit: string, amount: number, supplierId: string | null = null): void => {
      const arr = fb.array([
        fb.group({
          amount_net: [amount],
          nameHebrew: ['אורז'],
          referenceId: ['rice'],
          item_type: ['product'],
          unit: [unit],
          total_cost: [0],
          supplierId: [supplierId]
        })
      ])
      fixture.componentRef.setInput('ingredientsFormArray', arr)
      fixture.detectChanges()
      component.updateLineCalculations(0)
    }

    beforeEach(() => {
      const kitchen = TestBed.inject(KitchenStateService)
      spyOn(kitchen, 'products_').and.returnValue([rice])
      spyOn(kitchen, 'productsById_').and.returnValue(new Map([['rice', rice]]))
      spyOn(kitchen, 'suppliersById_').and.returnValue(suppliers as never)
      notice = spyOn(TestBed.inject(UserMsgService), 'onSetSuccessMsgWithUndo')
    })

    it('a supplier whose unit differs switches the unit, converts the amount and offers an undo', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      setRow('kg', 20)
      pick('a')
      expect(row().get('supplierId')?.value).toBe('a')
      expect(row().get('unit')?.value).toBe('שק')
      expect(row().get('amount_net')?.value).toBe(2) // 2 sacks of 10 kg = the same 20 kg of rice
      expect(row().get('total_cost')?.value).toBe(160)
      expect(notice).toHaveBeenCalledTimes(1)
      const undo = notice.calls.mostRecent().args[1] as () => void
      undo()
      expect(row().get('unit')?.value).toBe('kg')
      expect(row().get('amount_net')?.value).toBe(20)
      expect(row().get('supplierId')?.value).toBeNull()
      expect(row().get('total_cost')?.value).toBe(140) // 20 kg × the mean of 8, 6, 7
    })

    it('a supplier selling in a sack of another size converts the sacks', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      setRow('kg', 50)
      pick('b')
      expect(row().get('unit')?.value).toBe('שק')
      expect(row().get('amount_net')?.value).toBe(2)
      expect(row().get('total_cost')?.value).toBe(300)
    })

    it('a supplier whose unit is the same changes only the price', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      setRow('kg', 2)
      pick('c')
      expect(row().get('unit')?.value).toBe('kg')
      expect(row().get('amount_net')?.value).toBe(2)
      expect(row().get('total_cost')?.value).toBe(14)
      expect(notice).not.toHaveBeenCalled()
    })

    it('«automatic» keeps the current unit', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      setRow('שק', 2, 'a')
      pick(null)
      expect(row().get('supplierId')?.value).toBeNull()
      expect(row().get('unit')?.value).toBe('שק')
      expect(row().get('amount_net')?.value).toBe(2)
      expect(notice).not.toHaveBeenCalled()
    })

    it('an amount that cannot be converted keeps the unit and shows no notice', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      setRow('mystery', 3)
      pick('a')
      expect(row().get('supplierId')?.value).toBe('a')
      expect(row().get('unit')?.value).toBe('mystery')
      expect(row().get('amount_net')?.value).toBe(3)
      expect(notice).not.toHaveBeenCalled()
    })

    it('the unit select lists two same-symbol units once, its tooltip naming who sells it', () => {
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k: string | undefined) =>
        k === 'supplier_unit_option_hint' ? 'נמכר אצל {{suppliers}}' : (k ?? '')
      )
      setRow('kg', 2)
      const opts = component.getUnitOptions(row())
      expect(opts.map((o) => o.value)).toEqual(['kg', 'gram', 'שק', '__add_unit__'])
      const sack = opts.find((o) => o.value === 'שק')
      expect(sack?.hint).toContain('אלף')
      expect(sack?.hint).toContain('בית')
      expect(opts.find((o) => o.value === 'kg')?.hint).toBeUndefined()
    })

    it('the line cost equals RecipeCostService.getCostForIngredient for the same ingredient', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      const costs = TestBed.inject(RecipeCostService)
      for (const [unit, amount, supplier] of [
        ['kg', 20, null],
        ['שק', 2, 'a'],
        ['שק', 2, 'b'],
        ['שק', 2, null],
        ['gram', 500, 'c']
      ] as [string, number, string | null][]) {
        setRow(unit, amount, supplier)
        const expected = costs.getCostForIngredient({
          _id: '',
          referenceId: 'rice',
          type: 'product',
          amount,
          unit,
          ...(supplier ? { supplierId: supplier } : {})
        })
        expect(row().get('total_cost')?.value).withContext(`${amount} ${unit} ${supplier}`).toBe(expected)
      }
      setRow('שק', 2, 'a')
      expect(row().get('total_cost')?.value).toBe(160)
    })

    it('a line whose unit differs between suppliers asks for the supplier until one is picked', () => {
      const can = spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(true)
      const note = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="rb-row-pick-supplier"]')
      const shown = (unit: string, supplierId: string | null): boolean => {
        setRow(unit, 2, supplierId)
        fixture.detectChanges()
        return note() !== null
      }
      expect(shown('שק', null)).toBeTrue()
      expect(note()!.classList).toContain('c-chip--amber')
      expect(shown('שק', 'gone')).toBeTrue()
      expect(shown('שק', 'a')).toBeFalse()
      expect(shown('kg', null)).toBeFalse()
      can.and.returnValue(false)
      expect(shown('שק', null)).toBeFalse()
    })

    it('a preparation row costs what the recipe total and the event count for it', () => {
      const sauce = {
        _id: 'sauce',
        nameHebrew: 'רוטב',
        recipeType: 'preparation',
        yieldAmount: 2,
        yieldUnit: 'kg',
        ingredients: [{ _id: 'i', referenceId: 'rice', type: 'product', amount: 2, unit: 'kg', supplierId: 'c' }]
      }
      spyOn(TestBed.inject(KitchenStateService), 'recipes_').and.returnValue([sauce] as never)
      spyOn(TestBed.inject(KitchenStateService), 'recipesById_').and.returnValue(new Map([['sauce', sauce]]) as never)
      for (const [unit, expected] of [
        ['kg', 3.5],
        ['gram', 0.0035],
        ['mystery', 0]
      ] as [string, number][]) {
        setRow(unit, 0.5)
        row().patchValue({ referenceId: 'sauce', item_type: 'recipe' })
        component.updateLineCalculations(0)
        const cost = TestBed.inject(RecipeCostService).getCostForIngredient({
          _id: '',
          referenceId: 'sauce',
          type: 'recipe',
          amount: 0.5,
          unit
        })
        expect(cost).withContext(unit).toBeCloseTo(expected, 8)
        expect(row().get('total_cost')?.value).withContext(unit).toBe(cost)
      }
    })

    it('a staff member (no money rights) cannot pick', () => {
      spyOn(TestBed.inject(PermissionService), 'can').and.returnValue(false)
      setRow('kg', 20)
      pick('a')
      expect(row().get('supplierId')?.value).toBeNull()
      expect(row().get('unit')?.value).toBe('kg')
      expect(row().get('amount_net')?.value).toBe(20)
      expect(notice).not.toHaveBeenCalled()
    })
  })

  // Plan 888 - «ממוצע» only when two or more prices are really averaged.
  describe('average tag (plan 888)', () => {
    const tagFor = (prices: number[], chosen: string | null = null): HTMLElement | null => {
      const product = {
        _id: 'onion',
        nameHebrew: 'בצל',
        baseUnit: 'kg',
        yieldFactor: 1,
        purchaseOptions: [],
        sources: prices.map((price, i) => ({ supplierId: 's' + i, price }))
      } as unknown as Product
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue([product])
      const arr = fb.array([
        fb.group({
          amount_net: [2],
          nameHebrew: ['בצל'],
          referenceId: ['onion'],
          item_type: ['product'],
          unit: ['kg'],
          total_cost: [10],
          supplierId: [chosen]
        })
      ])
      fixture.componentRef.setInput('ingredientsFormArray', arr)
      fixture.detectChanges()
      return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.cost-average')
    }

    it('a product with one priced supplier shows no average tag', () => {
      expect(tagFor([4])).toBeNull()
    })

    it('two priced suppliers and no choice show the tag', () => {
      expect(tagFor([4, 6])).not.toBeNull()
    })

    it('choosing one of the two hides it', () => {
      expect(tagFor([4, 6], 's1')).toBeNull()
    })
  })

  // Plan 783 - clearing a line keeps an undo, like every other line removal.
  it('undo after clearIngredient restores the name, amount, unit and supplier', () => {
    const undo = spyOn(TestBed.inject(UserMsgService), 'onLineRemoved')
    const group = fb.group({
      referenceId: ['p9'],
      nameHebrew: ['בצל'],
      item_type: ['product'],
      amount_net: [250],
      unit: ['kg'],
      supplierId: ['shuk'],
      total_cost: [12]
    })
    const before = group.getRawValue()

    component.clearIngredient(group)
    expect(group.get('nameHebrew')?.value).toBe('')
    expect(group.get('amount_net')?.value).toBeNull()
    expect(undo).toHaveBeenCalledTimes(1)

    void undo.calls.mostRecent().args[1]()
    expect(group.getRawValue()).toEqual(before)
  })

  it('a click in a popup does not close the quick-edit row (plan 783)', () => {
    const close = spyOn(
      component as unknown as { closeQuickEditWithAnimation: () => void },
      'closeQuickEditWithAnimation'
    )
    const page = component as unknown as { onAccordionClickOutside: (target: HTMLElement) => void }
    const shell = document.createElement('app-modal-shell')
    const button = shell.appendChild(document.createElement('button'))

    page.onAccordionClickOutside(button)
    expect(close).not.toHaveBeenCalled()
    page.onAccordionClickOutside(document.createElement('div'))
    expect(close).toHaveBeenCalledTimes(1)
  })

  // Plan 837 - a sub-recipe that leads back to the recipe being edited is refused.
  describe('recipe loop (plan 837)', () => {
    type RecipeLike = { _id: string; nameHebrew: string; ingredients: unknown[]; item_type_: 'recipe' }
    const recipeA: RecipeLike = { _id: 'A', nameHebrew: 'A', ingredients: [], item_type_: 'recipe' }
    const recipeB: RecipeLike = {
      _id: 'B',
      nameHebrew: 'B',
      ingredients: [{ _id: 'x', referenceId: 'A', type: 'recipe', amount: 1, unit: 'unit' }],
      item_type_: 'recipe'
    }
    const recipeC: RecipeLike = { _id: 'C', nameHebrew: 'C', ingredients: [], item_type_: 'recipe' }
    const row = () => component.ingredientsFormArray().at(0) as FormGroup

    beforeEach(() => {
      const map = new Map([recipeA, recipeB, recipeC].map((r) => [r._id, r]))
      ;(TestBed.inject(KitchenStateService) as unknown as { recipesById_: () => unknown }).recipesById_ = () => map
      fixture.componentRef.setInput('recipeId', 'A')
    })

    it('refuses a looping pick: the row is not changed and the message names the loop', () => {
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k) =>
        k === 'recipe_cycle_blocked' ? 'loop {name} ({path})' : (k ?? '')
      )
      component.onItemSelected(recipeB as never, row())
      expect(row().get('referenceId')?.value).toBe('')
      expect(toast).toHaveBeenCalledTimes(1)
      expect(toast.calls.mostRecent().args[0]).toContain('A ← B ← A')
    })

    it('accepts a fine pick', () => {
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      component.onItemSelected(recipeC as never, row())
      expect(row().get('referenceId')?.value).toBe('C')
      expect(toast).not.toHaveBeenCalled()
    })

    it('never checks a product pick', () => {
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      component.onItemSelected({ _id: 'A', nameHebrew: 'p', item_type_: 'product' } as never, row())
      expect(row().get('referenceId')?.value).toBe('A')
      expect(toast).not.toHaveBeenCalled()
    })
  })

  describe('the yellow triangle names what is missing (plan 928)', () => {
    const dict: Record<string, string> = {
      product_warning_missing: 'המוצר חסר: {fields} — לחץ לעריכה',
      missing_category: 'קטגוריה',
      missing_supplier: 'ספק'
    }
    const supplied = { supplierId: 's1', price: 5 }
    const products = [
      { _id: 'nocat', nameHebrew: 'א', baseUnit: 'kg', categories: [], sources: [supplied] },
      { _id: 'nocatsup', nameHebrew: 'ב', baseUnit: 'kg', categories: [], sources: [] }
    ] as unknown as Product[]
    const row = () => component.ingredientsFormArray().at(0) as FormGroup

    beforeEach(() => {
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue(products)
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k) => dict[k ?? ''] ?? k ?? '')
    })

    it('no category reads the category only', () => {
      row().patchValue({ referenceId: 'nocat' })
      expect(component.warningHint(row())).toBe('המוצר חסר: קטגוריה — לחץ לעריכה')
    })

    it('no category and no supplier reads both', () => {
      row().patchValue({ referenceId: 'nocatsup' })
      expect(component.warningHint(row())).toBe('המוצר חסר: קטגוריה, ספק — לחץ לעריכה')
    })
  })

  describe('a row starts in the product unit (plan 927)', () => {
    const products = [
      {
        _id: 'tom',
        nameHebrew: 'עגבניות',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'crate', conversionRate: 10, uom: 'kg' }]
      },
      { _id: 'chk', nameHebrew: 'עוף', baseUnit: 'kg' },
      { _id: 'egg', nameHebrew: 'ביצים L', baseUnit: 'unit', purchaseOptions: [{ unitSymbol: 'tray' }] },
      { _id: 'cnt', nameHebrew: 'לחמניה', baseUnit: 'unit' },
      {
        _id: 'sug',
        nameHebrew: 'סוכר חום',
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'jarjar', conversionRate: 0.75, uom: 'kg' }]
      }
    ] as unknown as Product[]
    const row = () => component.ingredientsFormArray().at(0) as FormGroup
    const pick = (id: string) =>
      component.onItemSelected({ ...products.find((p) => p._id === id)!, item_type_: 'product' } as never, row())

    beforeEach(() => {
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.returnValue(products)
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k) =>
        k === 'ingredient_unit_reset' ? 'bad {unit}' : k === 'crate' || k === 'tray' ? 'x' : (k ?? '')
      )
      spyOn(component, 'updateLineCalculations')
      row().addControl('item_type', fb.control(''))
    })

    it('tomatoes start in kg with an empty amount and offer gram and the crate', () => {
      pick('tom')
      expect(row().get('unit')?.value).toBe('kg')
      expect(row().get('amount_net')?.value).toBe(0)
      expect(component.getUnitOptions(row()).map((o) => o.value)).toEqual(['kg', 'gram', 'crate', '__add_unit__'])
    })

    it('a linked 200 gram row relinked to a kg product stays 200 gram', () => {
      row().patchValue({ referenceId: 'tom', item_type: 'product', unit: 'gram', amount_net: 200 })
      ;(component as unknown as { editingNameAtRow_: { set: (v: number) => void } }).editingNameAtRow_.set(0)
      pick('chk')
      expect(row().get('unit')?.value).toBe('gram')
      expect(row().get('amount_net')?.value).toBe(200)
    })

    it('eggs start in unit', () => {
      pick('egg')
      expect(row().get('unit')?.value).toBe('unit')
    })

    it('a unit the new product cannot read resets the row and says so', () => {
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      row().patchValue({ referenceId: 'tom', item_type: 'product', unit: 'gram', amount_net: 200 })
      ;(component as unknown as { editingNameAtRow_: { set: (v: number) => void } }).editingNameAtRow_.set(0)
      pick('cnt')
      expect(row().get('unit')?.value).toBe('unit')
      expect(row().get('amount_net')?.value).toBe(0)
      expect(toast).toHaveBeenCalledWith('bad gram')
    })

    it('brown sugar hides jarjar, but a saved jarjar row still lists it', () => {
      pick('sug')
      expect(component.getUnitOptions(row()).map((o) => o.value)).toEqual(['kg', 'gram', '__add_unit__'])
      row().patchValue({ unit: 'jarjar' })
      expect(component.getUnitOptions(row()).map((o) => o.value)).toContain('jarjar')
    })
  })

  describe('row of a deleted product (plan 966)', () => {
    const lemon = { _id: 'lemon', nameHebrew: 'לימון', baseUnit: 'kg' } as unknown as Product
    let bin: Set<string>
    let restore: jasmine.Spy
    let binRead: jasmine.Spy

    const restoreButton = (): HTMLButtonElement | null =>
      fixture.nativeElement.querySelector('[data-testid="rb-row-restore"]')
    const row = (): FormGroup => component.ingredientsFormArray().at(0) as FormGroup

    async function settle(): Promise<void> {
      await fixture.whenStable()
      fixture.detectChanges()
    }

    async function loadRow(removedProductId: string | null): Promise<void> {
      const group = TestBed.inject(RecipeFormService).createIngredientGroup()
      group.patchValue({ nameHebrew: 'לימון', nameSnapshot: 'לימון', amount_net: 2, unit: 'kg', removedProductId })
      const array = component.ingredientsFormArray()
      array.clear()
      array.push(group)
      await settle()
    }

    beforeEach(() => {
      bin = new Set(['lemon'])
      const trash = TestBed.inject(TrashService)
      let live: Product[] = []
      spyOn(TestBed.inject(KitchenStateService), 'products_').and.callFake((() => live) as never)
      binRead = spyOn(trash, 'productIdsInTrash').and.callFake(async () => new Set(bin))
      restore = spyOn(trash, 'restore').and.callFake(async () => {
        live = [lemon]
        bin.delete('lemon')
      })
      spyOn(TestBed.inject(RecipeCostService), 'getCostForIngredient').and.returnValue(7)
    })

    it('shows the restore button instead of the «not ready» chip while the product is in the bin', async () => {
      await loadRow('lemon')
      expect(restoreButton()?.textContent).toContain('trash_recover')
      expect(fixture.nativeElement.querySelector('.col-name .c-chip--red')).toBeNull()
    })

    it('shows only the «not ready» chip once the product left the bin', async () => {
      bin.clear()
      await loadRow('lemon')
      expect(restoreButton()).toBeNull()
      expect(fixture.nativeElement.querySelector('.col-name .c-chip--red')).not.toBeNull()
    })

    it('does not read the bin for a plain unlinked line', async () => {
      await loadRow(null)
      expect(binRead).not.toHaveBeenCalled()
      expect(restoreButton()).toBeNull()
    })

    it('pressing it restores the product and links the row again with a cost', async () => {
      await loadRow('lemon')
      restoreButton()!.click()
      await settle()
      expect(restore).toHaveBeenCalledWith('products', 'lemon')
      expect(row().get('referenceId')?.value).toBe('lemon')
      expect(row().get('removedProductId')?.value).toBeNull()
      expect(row().get('amount_net')?.value).toBe(2)
      expect(row().get('total_cost')?.value).toBe(7)
      expect(restoreButton()).toBeNull()
    })

    it('a refused restore leaves the row as it was', async () => {
      restore.and.resolveTo()
      await loadRow('lemon')
      restoreButton()!.click()
      await settle()
      expect(row().get('referenceId')?.value).toBeNull()
      expect(row().get('removedProductId')?.value).toBe('lemon')
      expect(restoreButton()).not.toBeNull()
    })
  })
})
