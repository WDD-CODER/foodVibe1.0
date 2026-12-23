import { signal } from '@angular/core'
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { StockCountService } from '../../services/stock-count.service'
import { ParLevelsComponent } from './par-levels.component'

const product = (id: string, name: string, extra: Partial<Product> = {}): Product =>
  ({ _id: id, nameHebrew: name, baseUnit: 'kg', purchaseOptions: [], ...extra }) as unknown as Product
const prep = (id: string, name: string, extra: Partial<Recipe> = {}): Recipe =>
  ({
    _id: id,
    nameHebrew: name,
    yieldAmount: 2,
    yieldUnit: 'kg',
    recipeType: 'preparation',
    ...extra
  }) as unknown as Recipe
const dish = (id: string): Recipe =>
  ({ _id: id, nameHebrew: 'מנה', yieldAmount: 1, yieldUnit: 'unit', recipeType: 'dish' }) as unknown as Recipe

const TEXTS: Record<string, string> = {
  par_one_day_note: 'par_one_day_note {day} par_day_all',
  par_one_day_note_many: 'par_one_day_note_many {days}',
  par_list_title_days: 'par_list_title_days {days}'
}

describe('ParLevelsComponent', () => {
  let fixture: ComponentFixture<ParLevelsComponent>
  let loadOnHand: jasmine.Spy
  let saveProduct: jasmine.Spy
  let saveRecipe: jasmine.Spy
  const isOwner = signal(true)
  const products = signal<Product[]>([])
  const recipes = signal<Recipe[]>([])
  let query: Record<string, string> = {}

  async function setup(opts: { onHand?: unknown[]; countFails?: boolean } = {}): Promise<void> {
    loadOnHand = jasmine.createSpy('loadOnHand')
    if (opts.countFails) loadOnHand.and.rejectWith(new Error('x'))
    else loadOnHand.and.resolveTo(opts.onHand ?? [])
    saveProduct = jasmine.createSpy('saveProduct').and.resolveTo(null)
    saveRecipe = jasmine.createSpy('saveRecipe').and.resolveTo(null)
    TestBed.configureTestingModule({
      imports: [ParLevelsComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        { provide: KitchenStateService, useValue: { products_: products, recipes_: recipes, saveProduct, saveRecipe } },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: PermissionService, useValue: { isOwner_: isOwner } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate').and.resolveTo(true) } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        {
          provide: TranslationService,
          useValue: { translate: (k: string) => TEXTS[k] ?? k }
        }
      ]
    })
    fixture = TestBed.createComponent(ParLevelsComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
  const settle = async () => {
    await fixture.whenStable()
    fixture.detectChanges()
  }
  async function type(box: HTMLInputElement, value: string, key = 'Enter'): Promise<void> {
    box.value = value
    box.dispatchEvent(new KeyboardEvent('keydown', { key }))
    await settle()
  }

  const tap = async (...ids: (number | 'all')[]) => {
    for (const id of ids) {
      q(`par-day-${id}`)!.click()
      await settle()
    }
  }
  const marked = () => [0, 1, 2, 3, 4, 5, 6].filter((d) => q(`par-day-${d}`)!.classList.contains('active'))
  const title = () => q('par-list-title')?.textContent?.trim()
  const targetBox = () => q('par-target') as HTMLInputElement
  const savedPar = () => saveProduct.calls.mostRecent().args[0].par

  beforeEach(() => {
    isOwner.set(true)
    products.set([])
    recipes.set([])
    query = { day: 'all' }
  })

  it('shows the title and the weekday chips', async () => {
    await setup()
    expect(q('par-title')?.textContent).toContain('par_title')
    expect(all('par-day-all').length).toBe(1)
    expect(el().querySelectorAll('[data-testid^="par-day-"]').length).toBe(8)
  })

  it('switches between the product and the prep tab', async () => {
    products.set([product('a', 'אורז')])
    recipes.set([prep('r', 'חומוס'), dish('d')])
    await setup()
    expect(all('par-row').length).toBe(1)
    q('par-tab-preps')!.click()
    await settle()
    expect(all('par-row').length).toBe(1)
    expect(q('par-row')?.textContent).toContain('חומוס')
  })

  it('saves a product target on Enter through one saveProduct call and shows «נשמר»', async () => {
    products.set([product('a', 'אורז')])
    await setup()
    const box = q('par-target') as HTMLInputElement
    box.value = '5'
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    // the 2 s «נשמר» timer would make whenStable wait it out; flush microtasks only
    for (let i = 0; i < 5; i++) {
      await Promise.resolve()
      fixture.detectChanges()
    }
    expect(saveProduct).toHaveBeenCalledTimes(1)
    expect(saveProduct.calls.mostRecent().args[0].par).toEqual({ base: 5 })
    expect(q('par-saved')).not.toBeNull()
  })

  it('saves a weekday target only for that weekday, and clears the override', async () => {
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    query = { day: '5' }
    await setup()
    await type(q('par-target') as HTMLInputElement, '7')
    expect(saveProduct.calls.mostRecent().args[0].par).toEqual({
      base: 3,
      byWeekday: [null, null, null, null, null, 7, null]
    })
    products.set([product('a', 'אורז', { par: { base: 3, byWeekday: [null, null, null, null, null, 7, null] } })])
    await settle()
    q('par-clear-day')!.click()
    await settle()
    expect(saveProduct.calls.mostRecent().args[0].par.byWeekday[5]).toBeNull()
  })

  it('refuses an empty, negative or non-number entry with the field error and no save', async () => {
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    await setup()
    for (const bad of ['', '-2', 'abc']) {
      await type(q('par-target') as HTMLInputElement, bad)
      expect(saveProduct).not.toHaveBeenCalled()
      expect(q('par-error')?.textContent).toContain('par_bad_number')
      expect((q('par-target') as HTMLInputElement).value).toBe('3')
    }
  })

  it('plan 908: opens on «every day» with no day in the link, so a save sets the target for the whole week', async () => {
    products.set([product('a', 'אורז')])
    query = {}
    await setup()
    expect(q('par-day-all')?.classList).toContain('active')
    await type(q('par-target') as HTMLInputElement, '60')
    expect(saveProduct.calls.mostRecent().args[0].par).toEqual({ base: 60 })
  })

  it('plan 941 (F-076): no weekday line on «every day»; with a weekday it names the day and «every day»; the chip removes it', async () => {
    products.set([product('a', 'אורז')])
    await setup()
    expect(q('par-one-day-note')).toBeNull()
    q('par-day-3')!.click()
    await settle()
    expect(q('par-one-day-note')?.textContent).toContain('par_one_day_note')
    expect(q('par-one-day-note')?.textContent).toContain('day_wed')
    expect(q('par-one-day-note')?.textContent).toContain('par_day_all')
    q('par-day-all')!.click()
    await settle()
    expect(q('par-one-day-note')).toBeNull()
  })

  it('plan 941: opening with ?day=3 shows the weekday line at once', async () => {
    products.set([product('a', 'אורז')])
    query = { day: '3' }
    await setup()
    expect(q('par-one-day-note')?.textContent).toContain('day_wed')
  })

  it('plan 941 (F-037): a tomatoes target of 20 with 8 on hand reads 12 missing', async () => {
    products.set([product('t', 'עגבניות', { par: { base: 20 } })])
    await setup({ onHand: [{ productId: 't', baseQuantity: 8, countedAt: Date.now() }] })
    expect((q('par-target') as HTMLInputElement).value).toBe('20')
    expect(q('par-missing')?.textContent).toContain('12 kg')
  })

  it('plan 908: a product with no target shows an empty box, not "0", and leaving it empty saves nothing', async () => {
    products.set([product('a', 'אורז')])
    await setup()
    const box = q('par-target') as HTMLInputElement
    expect(box.value).toBe('')
    await type(box, '')
    expect(saveProduct).not.toHaveBeenCalled()
    expect(q('par-error')).toBeNull()
  })

  it('puts the old number back when the save fails', async () => {
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    await setup()
    saveProduct.and.rejectWith(new Error('no'))
    await type(q('par-target') as HTMLInputElement, '9')
    expect((q('par-target') as HTMLInputElement).value).toBe('3')
  })

  it('staff see the numbers with blocked boxes', async () => {
    isOwner.set(false)
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    await setup()
    expect((q('par-target') as HTMLInputElement).getAttribute('aria-disabled')).toBe('true')
    expect((q('par-target') as HTMLInputElement).value).toBe('3')
  })

  it('shows the empty state per tab', async () => {
    await setup()
    expect(q('par-empty')?.textContent).toContain('par_empty_products')
    q('par-tab-preps')!.click()
    await settle()
    expect(el().querySelector('app-empty-state')?.textContent).toContain('par_empty_preps')
  })

  const retryButton = () => q('par-count-error')!.querySelector('button')!

  it('plan 987: a failed count read with no rows shows only the error block, and its button reads again', async () => {
    await setup({ countFails: true })
    const error = q('par-count-error')!
    expect(error.tagName).toBe('APP-EMPTY-STATE')
    expect(error.textContent).toContain('par_count_error')
    expect(retryButton().textContent?.trim()).toBe('par_retry')
    expect(error.querySelector('.c-empty-state--compact')).toBeNull()
    expect(q('par-empty')).toBeNull()
    loadOnHand.calls.reset()
    loadOnHand.and.resolveTo([])
    retryButton().click()
    await settle()
    expect(loadOnHand).toHaveBeenCalledTimes(1)
    expect(q('par-count-error')).toBeNull()
    expect(q('par-empty')).not.toBeNull()
  })

  it('shows the count error with a retry, targets still show and on hand is a dash', async () => {
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    await setup({ countFails: true })
    expect(q('par-count-error')?.textContent).toContain('par_count_error')
    expect(q('par-on-hand')?.textContent?.trim()).toBe('—')
    expect(q('par-count-error')!.querySelector('.c-empty-state--compact')).not.toBeNull()
    expect(all('par-row').length).toBe(1)
    loadOnHand.and.resolveTo([])
    retryButton().click()
    await settle()
    expect(q('par-count-error')).toBeNull()
  })

  it('shows «לא נספר» for an uncounted product and the counted amount for a counted one', async () => {
    products.set([product('a', 'אורז', { par: { base: 5 } }), product('b', 'קמח', { par: { base: 5 } })])
    await setup({ onHand: [{ productId: 'b', baseQuantity: 2, countedAt: new Date(2026, 10, 5, 12).getTime() }] })
    const texts = all('par-row').map((r) => r.textContent ?? '')
    const rice = texts.find((t) => t.includes('אורז'))!
    const flour = texts.find((t) => t.includes('קמח'))!
    expect(rice).toContain('par_not_counted')
    expect(flour).toContain('2 kg')
    expect(flour).toContain('par_counted_on')
  })

  it('a prep: typed on hand gives missing, whole batches and the use-by date', async () => {
    recipes.set([prep('r', 'חומוס', { par: { base: 5 }, shelfLifeDays: 3 })])
    await setup()
    q('par-tab-preps')!.click()
    await settle()
    const box = q('par-typed-on-hand') as HTMLInputElement
    box.value = '1'
    box.dispatchEvent(new Event('input'))
    await settle()
    expect(q('par-missing')?.textContent).toContain('4 kg')
    expect(q('par-make')?.textContent).toContain('4 kg')
    expect(q('par-make')?.textContent).toContain('par_batches')
    expect(q('par-use-by')).not.toBeNull()
  })

  it('plan 935 (F-038): the prep on-hand box says in a tooltip that it is only a calculator', async () => {
    recipes.set([prep('r', 'חומוס', { par: { base: 5 } })])
    await setup()
    q('par-tab-preps')!.click()
    await settle()
    const box = fixture.debugElement.query(By.css('[data-testid="par-typed-on-hand"]'))
    expect(box.injector.get(TooltipDirective).appTooltip()).toBe('par_prep_on_hand_note')
  })

  it('plan 908: typing on hand for a prep does not move its row', async () => {
    recipes.set([prep('a', 'אורז', { par: { base: 5 } }), prep('b', 'בצל', { par: { base: 4 } })])
    await setup()
    q('par-tab-preps')!.click()
    await settle()
    const names = () => all('par-row').map((r) => r.textContent ?? '')
    expect(names()[0]).toContain('אורז')
    const box = all('par-typed-on-hand')[0] as HTMLInputElement
    box.value = '5'
    box.dispatchEvent(new Event('input'))
    await settle()
    expect(names()[0]).toContain('אורז')
    expect(names()[1]).toContain('בצל')
  })

  it('saves a shelf life through saveRecipe', async () => {
    recipes.set([prep('r', 'חומוס')])
    await setup()
    q('par-tab-preps')!.click()
    await settle()
    await type(q('par-shelf') as HTMLInputElement, '4')
    expect(saveRecipe.calls.mostRecent().args[0].shelfLifeDays).toBe(4)
  })

  it('sorts rows with a target first, largest missing on top, and caps at 100 rows', async () => {
    const many = Array.from({ length: 120 }, (_, i) => product(`p${i}`, `מוצר ${String(i).padStart(3, '0')}`))
    many[50] = product('p50', 'מוצר 050', { par: { base: 9 } })
    products.set(many)
    await setup()
    expect(all('par-row').length).toBe(100)
    expect(all('par-row')[0].textContent).toContain('מוצר 050')
    expect(q('par-more')).not.toBeNull()
  })

  it('plan 967: several day chips are selected together and one save writes all of them', async () => {
    products.set([product('a', 'אורז', { par: { base: 3 } })])
    await setup()
    await tap(1, 2, 3)
    expect(marked()).toEqual([1, 2, 3])
    expect(q('par-day-all')!.classList).not.toContain('active')
    expect(title()).toBe('par_list_title_days day_mon, day_tue, day_wed')
    expect(q('par-one-day-note')?.textContent).toContain('par_one_day_note_many day_mon, day_tue, day_wed')
    await type(targetBox(), '40')
    expect(saveProduct).toHaveBeenCalledTimes(1)
    expect(savedPar()).toEqual({ base: 3, byWeekday: [null, 40, 40, 40, null, null, null] })
  })

  it('plan 967: «every day» marks all seven chips and a typed number replaces the weekday numbers', async () => {
    products.set([product('a', 'אורז', { par: { base: 3, byWeekday: [null, 5, null, null, null, null, null] } })])
    await setup()
    await tap('all')
    expect(marked()).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(title()).toBe('par_list_title_all')
    await type(targetBox(), '40')
    expect(savedPar()).toEqual({ base: 40, byWeekday: [null, null, null, null, null, null, null] })
    await tap(2)
    expect(marked()).toEqual([0, 1, 3, 4, 5, 6])
  })

  it('plan 967: a second tap removes a day, and removing the last one returns to «every day»', async () => {
    products.set([product('a', 'אורז')])
    await setup()
    await tap(1, 2, 1)
    expect(marked()).toEqual([2])
    await tap(2)
    expect(marked()).toEqual([])
    expect(q('par-day-all')!.classList).toContain('active')
    expect(title()).toBe('par_list_title_all')
  })

  it('plan 967: days that differ show an empty «משתנה» box, and a typed number goes to all of them', async () => {
    products.set([product('a', 'אורז', { par: { base: 3, byWeekday: [null, 5, 7, null, null, null, null] } })])
    await setup()
    await tap(1, 2)
    expect(targetBox().value).toBe('')
    expect(targetBox().placeholder).toBe('par_mixed')
    await type(targetBox(), '')
    expect(saveProduct).not.toHaveBeenCalled()
    await type(targetBox(), '6')
    expect(savedPar().byWeekday).toEqual([null, 6, 6, null, null, null, null])
  })

  it('plan 967: «back to all days» clears every selected weekday number in one save', async () => {
    products.set([product('a', 'אורז', { par: { base: 3, byWeekday: [null, 5, 7, null, null, 9, null] } })])
    await setup()
    await tap(1, 2)
    q('par-clear-day')!.click()
    await settle()
    expect(saveProduct).toHaveBeenCalledTimes(1)
    expect(savedPar().byWeekday).toEqual([null, null, null, null, null, 9, null])
  })

  it('plan 967: ?day=1,2,3 selects the three days', async () => {
    products.set([product('a', 'אורז')])
    query = { day: '1,2,3' }
    await setup()
    expect(marked()).toEqual([1, 2, 3])
  })

  it('plan 967: ?day=5 still selects Friday', async () => {
    products.set([product('a', 'אורז')])
    query = { day: '5' }
    await setup()
    expect(marked()).toEqual([5])
  })

  it('filters by name', async () => {
    products.set([product('a', 'אורז'), product('b', 'קמח')])
    await setup()
    const search = q('par-search') as HTMLInputElement
    search.value = 'קמ'
    search.dispatchEvent(new Event('input'))
    await settle()
    expect(all('par-row').length).toBe(1)
  })
})
