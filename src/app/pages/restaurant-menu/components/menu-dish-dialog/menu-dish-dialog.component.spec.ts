import { ComponentFixture, TestBed } from '@angular/core/testing'
import { computed, signal, WritableSignal } from '@angular/core'
import { By } from '@angular/platform-browser'
import { HttpErrorResponse } from '@angular/common/http'
import { LucideAngularModule } from 'lucide-angular'
import { MenuDishDialogComponent } from './menu-dish-dialog.component'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { BusinessService } from '@services/business.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import { API } from '@services/http-storage.adapter'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { menuDishSchema } from '@schemas/entities'
import type { MenuDish } from '@models/menu-dish.model'
import type { Recipe } from '@models/recipe.model'
import type { Product } from '@models/product.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'

type Row = { key: number; id: string; amount: number | null; unit: string }
type Internals = {
  name_: WritableSignal<string>
  course_: WritableSignal<string>
  price_: WritableSignal<number | null>
  typedCost_: WritableSignal<number | null>
  note_: WritableSignal<string>
  recipeRows_: () => Row[]
  productRows_: () => Row[]
  nameError_: () => string | null
  isValid_: () => boolean
  saveWhy_: () => string | null
  chooseSource: (source: string) => void
  onPicked: (kind: string, pick: { option: unknown; source: 'pointer' }) => void
  setQuery: (kind: string, query: string) => void
  setRowAmount: (row: Row, value: number) => void
  save: () => Promise<void>
  serverError_: () => string | null
}

/** A product shaped like the demo products: priced per kg, no extra purchase units. */
const product = (_id: string, price: number): Product =>
  ({
    _id,
    nameHebrew: 'מוצר ' + _id,
    baseUnit: 'kg',
    sources: [{ supplierId: '', price, addedAt: 0 }],
    purchaseOptions: [],
    categories: [],
    yieldFactor: 1,
    allergens: [],
    minStockLevel: 0,
    expiryDaysDefault: 0
  }) as Product

/** One batch uses 1 kg of the 20 ₪ product and yields 2 units, so one unit costs 10 ₪. */
const recipe = (_id: string, name: string): Recipe =>
  ({
    _id,
    nameHebrew: name,
    course: 'main',
    ingredients: [{ _id: 'i', referenceId: 'p1', type: 'product', amount: 1, unit: 'kg' }],
    steps: [],
    yieldAmount: 2,
    yieldUnit: 'unit',
    yieldConversions: [{ amount: 1, unit: 'kg' }],
    defaultStation: '',
    isApproved: true
  }) as Recipe

describe('MenuDishDialogComponent (plans 725, 883)', () => {
  let fixture: ComponentFixture<MenuDishDialogComponent>
  let data: jasmine.SpyObj<MenuDishDataService>

  const r1 = recipe('r1', 'שניצל')
  const r2 = recipe('r2', 'סלט')
  const p1 = product('p1', 20)

  const cmp = (): Internals => fixture.componentInstance as unknown as Internals
  const el = (): HTMLElement => fixture.nativeElement
  const byId = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const itemRows = () => Array.from(el().querySelectorAll<HTMLElement>('[data-testid="menu-dish-item"]'))
  const costLine = () => byId('menu-dish-live-cost')?.textContent ?? ''
  const checked = (source: string) => (byId('menu-dish-source-' + source) as HTMLInputElement).checked
  const pick = (kind: 'recipe' | 'product', option: unknown) => {
    cmp().onPicked(kind, { option, source: 'pointer' })
    fixture.detectChanges()
  }
  const choose = (source: string) => {
    byId('menu-dish-source-' + source)!.click()
    fixture.detectChanges()
  }

  async function setup(edit: MenuDish | null = null, existing: MenuDish[] = []): Promise<void> {
    data = Object.assign(jasmine.createSpyObj('MenuDishDataService', ['addDish', 'updateDish']), {
      allDishes_: signal(existing)
    }) as unknown as jasmine.SpyObj<MenuDishDataService>
    data.addDish.and.callFake((b: Omit<MenuDish, '_id'>) => Promise.resolve({ ...b, _id: 'new' }) as Promise<MenuDish>)
    data.updateDish.and.callFake((d: MenuDish) => Promise.resolve(d))
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    const recipes_ = signal([r1, r2])
    const products_ = signal([p1])
    const unitRegistry = jasmine.createSpyObj('UnitRegistryService', ['getConversion'], {
      allUnitKeys_: () => ['gram', 'kg', 'unit']
    })
    unitRegistry.getConversion.and.callFake((key: string) => (key === 'kg' ? 1000 : 1))
    TestBed.configureTestingModule({
      imports: [MenuDishDialogComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: MenuDishDataService, useValue: data },
        {
          provide: KitchenStateService,
          useValue: {
            recipes_,
            products_,
            recipesById_: computed(() => new Map(recipes_().map((r) => [r._id, r]))),
            productsById_: computed(() => new Map(products_().map((p) => [p._id, p])))
          }
        },
        { provide: UnitRegistryService, useValue: unitRegistry },
        { provide: BusinessService, useValue: { business_: signal(null) } },
        { provide: MetadataRegistryService, useValue: { courses_: signal([{ key: 'main' }]) } },
        { provide: TranslationService, useValue: translation }
      ]
    })
    fixture = TestBed.createComponent(MenuDishDialogComponent)
    fixture.componentRef.setInput('dish', edit)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  it('picking a recipe fills an empty name and an empty course from it', async () => {
    await setup()
    pick('recipe', r1)
    expect(cmp().name_()).toBe('שניצל')
    expect(cmp().course_()).toBe('main')
    expect(
      cmp()
        .recipeRows_()
        .map((r) => r.id)
    ).toEqual(['r1'])
  })

  it('picking a recipe keeps a name and a course already typed', async () => {
    await setup()
    cmp().name_.set('המנה שלי')
    cmp().course_.set('starter')
    pick('recipe', r1)
    expect(cmp().name_()).toBe('המנה שלי')
    expect(cmp().course_()).toBe('starter')
  })

  it('a second active dish with the same name is refused; the dish being edited is not', async () => {
    const other = { _id: 'o', name: 'שניצל', costSource: 'units', active: true } as MenuDish
    await setup(null, [other])
    cmp().name_.set(' שניצל ')
    expect(cmp().nameError_()).toBe('menu_dish_name_taken')
    expect(cmp().isValid_()).toBeFalse()
    TestBed.resetTestingModule()
    await setup(other, [other])
    expect(cmp().nameError_()).toBeNull()
  })

  it('both chips can be on; two recipes and a product show three rows and their sum', async () => {
    await setup()
    choose('product')
    expect(checked('recipe')).toBeTrue()
    expect(checked('product')).toBeTrue()
    pick('recipe', r1)
    pick('recipe', r2)
    pick('product', p1)
    expect(itemRows().length).toBe(3)
    expect(costLine()).toContain('₪40.00')
  })

  it('removing a row lowers the cost at once, with no further pick', async () => {
    await setup()
    pick('recipe', r1)
    pick('recipe', r2)
    expect(costLine()).toContain('₪20.00')
    itemRows()[0].querySelector<HTMLButtonElement>('[data-testid="menu-dish-item-remove"]')!.click()
    fixture.detectChanges()
    expect(itemRows().length).toBe(1)
    expect(costLine()).toContain('₪10.00')
  })

  it('clearing the search box adds and removes nothing', async () => {
    await setup()
    pick('recipe', r1)
    cmp().setQuery('recipe', 'סל')
    cmp().setQuery('recipe', '')
    fixture.detectChanges()
    expect(
      cmp()
        .recipeRows_()
        .map((r) => r.id)
    ).toEqual(['r1'])
    expect(costLine()).toContain('₪10.00')
  })

  it('«עלות מוקלדת» and «כמות בלבד» clear the chips and the rows; a chip clears them back', async () => {
    await setup()
    for (const single of ['typed', 'units']) {
      pick('recipe', r1)
      choose(single)
      expect(checked(single)).toBeTrue()
      expect(checked('recipe')).toBeFalse()
      expect(checked('product')).toBeFalse()
      expect(cmp().recipeRows_()).toEqual([])
      expect(itemRows().length).toBe(0)
      choose('recipe')
      expect(checked(single)).toBeFalse()
    }
  })

  it('turning a chip off removes its rows only', async () => {
    await setup()
    choose('product')
    pick('recipe', r1)
    pick('product', p1)
    choose('recipe')
    expect(cmp().recipeRows_()).toEqual([])
    expect(cmp().productRows_().length).toBe(1)
  })

  it('a recipe row offers that recipe its own units, and the amount follows the chosen unit', async () => {
    await setup()
    pick('recipe', r1)
    const select = fixture.debugElement.queryAll(By.directive(CustomSelectComponent))[1]
      .componentInstance as CustomSelectComponent
    expect(select.options().map((o) => o.value)).toEqual(['unit', 'kg'])
    expect(cmp().recipeRows_()[0].unit).toBe('unit')
  })

  it('shows the food cost % next to the other metrics, and «—» without a price', async () => {
    await setup()
    pick('recipe', r1)
    expect(byId('menu-dish-live-food-pct')?.textContent).toContain('—')
    cmp().price_.set(118)
    fixture.detectChanges()
    expect(byId('menu-dish-live-food-pct')?.textContent).toContain('menu_dish_food_cost_pct 10.0%')
    expect(byId('menu-dish-live-over-target')).toBeNull()
    cmp().price_.set(23.6)
    fixture.detectChanges()
    expect(byId('menu-dish-live-over-target')).not.toBeNull()
  })

  it('saves the rows as components, and the save button says why until there is one', async () => {
    await setup()
    cmp().name_.set('פלטה')
    fixture.detectChanges()
    expect(cmp().saveWhy_()).toBe('menu_dish_components_empty')
    expect(byId('menu-dish-save')?.getAttribute('aria-disabled')).toBe('true')
    choose('product')
    pick('recipe', r1)
    pick('product', p1)
    cmp().setRowAmount(cmp().productRows_()[0], 0.1)
    await cmp().save()
    const body = data.addDish.calls.mostRecent().args[0]
    expect(body.costSource).toBe('components')
    expect(body.components).toEqual([
      { kind: 'recipe', id: 'r1', amount: 1, unit: 'unit' },
      { kind: 'product', id: 'p1', amount: 0.1, unit: 'kg' }
    ])
    const stored = { ...body, _id: 'd', schemaVersion: 2, businessId: 'b', createdBy: 'u', createdAt: 1, updatedAt: 1 }
    expect(menuDishSchema.safeParse(stored).success).toBeTrue()
  })

  it('an old recipe dish opens as one row in its own unit and saves as components', async () => {
    const old = { _id: 'd1', name: 'שניצל', costSource: 'recipe', recipeId: 'r1', active: true } as MenuDish
    await setup(old, [old])
    expect(itemRows().length).toBe(1)
    expect(cmp().recipeRows_()[0]).toEqual(jasmine.objectContaining({ id: 'r1', amount: 1, unit: 'unit' }))
    await cmp().save()
    const sent = data.updateDish.calls.mostRecent().args[0]
    expect(sent.costSource).toBe('components')
    expect(sent.components).toEqual([{ kind: 'recipe', id: 'r1', amount: 1, unit: 'unit' }])
    expect('recipeId' in sent).toBeFalse()
  })

  it('a deleted recipe stays listed as «נמחק» so it can be removed', async () => {
    const old = { _id: 'd1', name: 'שניצל', costSource: 'recipe', recipeId: 'gone', active: true } as MenuDish
    await setup(old, [old])
    expect(itemRows()[0].textContent).toContain('gone')
    expect(itemRows()[0].textContent).toContain('menu_dish_component_gone')
  })

  it('sends an emptied note as empty, so the stored one does not stay (ADR 0041)', async () => {
    const old = { _id: 'd1', name: 'סלמון', costSource: 'units', active: true, note: 'הערכה' } as MenuDish
    await setup(old, [old])
    cmp().chooseSource('typed')
    cmp().typedCost_.set(3)
    cmp().note_.set('  ')
    await cmp().save()
    expect(data.updateDish.calls.mostRecent().args[0].note).toBe('')
  })

  it('saves a new typed-cost dish with only the typed field and active true', async () => {
    await setup()
    cmp().name_.set('קולה')
    cmp().price_.set(12)
    cmp().chooseSource('typed')
    cmp().typedCost_.set(3)
    await cmp().save()
    const body = data.addDish.calls.mostRecent().args[0]
    expect(body).toEqual(
      jasmine.objectContaining({ name: 'קולה', priceWithVat: 12, costSource: 'typed', typedCost: 3, active: true })
    )
    expect('components' in body).toBeFalse()
    expect('recipeId' in body).toBeFalse()
  })

  it('plan 884: saving stores the cost shown; without a full cost the earlier snapshot stays', async () => {
    spyOn(Date, 'now').and.returnValue(2)
    const earlier = { cost: 3, left: null, at: 1 }
    const existing = {
      _id: 'd1',
      name: 'קולה',
      costSource: 'typed',
      typedCost: 3,
      active: true,
      costSnapshot: earlier
    } as MenuDish
    await setup(existing, [existing])
    cmp().typedCost_.set(4)
    await cmp().save()
    expect(data.updateDish.calls.mostRecent().args[0].costSnapshot).toEqual({ cost: 4, left: null, at: 2 })
    cmp().chooseSource('units')
    await cmp().save()
    expect(data.updateDish.calls.mostRecent().args[0].costSnapshot).toEqual(earlier)
  })

  it('switching the cost source on an edit sends only the new source fields', async () => {
    const existing = { _id: 'd1', name: 'שניצל', costSource: 'recipe', recipeId: 'r1', active: true } as MenuDish
    await setup(existing, [existing])
    cmp().chooseSource('units')
    await cmp().save()
    const sent = data.updateDish.calls.mostRecent().args[0]
    expect(sent.costSource).toBe('units')
    expect('recipeId' in sent).toBeFalse()
    expect('components' in sent).toBeFalse()
    expect(sent._id).toBe('d1')
  })

  it('a server refusal keeps the popup open and names the field; MODULE_OFF has its own text', async () => {
    await setup()
    cmp().name_.set('קולה')
    cmp().chooseSource('units')
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    const refusal = { error: 'Validation failed', issues: [{ path: 'components', code: 'too_big', message: 'x' }] }
    data.addDish.and.rejectWith(new HttpErrorResponse({ status: 400, error: refusal, url: API.data('menuDishes') }))
    await cmp().save()
    expect(cmp().serverError_()).toBe('save_refused_fields')
    expect(closed).not.toHaveBeenCalled()
    data.addDish.and.rejectWith(new HttpErrorResponse({ status: 403, error: { error: 'MODULE_OFF' } }))
    await cmp().save()
    expect(cmp().serverError_()).toBe('restaurant_menu_module_off')
  })
})
