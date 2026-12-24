import { signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { StockCount } from '@schemas/entities/stock-count.schema'
import { StorageService } from '@services/async-storage.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { PermissionService } from '@services/permission.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { DishSalesDayService } from '../../../restaurant-menu/dish-sales/dish-sales-day.service'
import { StockCountService } from '../../services/stock-count.service'
import { WasteService } from '../waste/waste.service'
import { StockVarianceComponent } from './stock-variance.component'

const at = (day: number): number => new Date(2026, 5, day, 12).getTime()

const count = (id: string, day: number, flour: number): StockCount =>
  ({
    _id: id,
    countedAt: at(day),
    status: 'final',
    lines: [{ productId: 'flour', quantity: flour, unit: 'kg', baseQuantity: flour }]
  }) as unknown as StockCount

interface View {
  openId_: () => string
  closeId_: () => string
  rows_: () => { name: string; cells: { id: string; num: string; tone: string }[] }[]
  summary_: () => { actual: string } | null
  load: () => Promise<void>
  pickOpening: (id: string, select: { writeValue: jasmine.Spy }) => void
  pickClosing: (id: string, select: { writeValue: jasmine.Spy }) => void
}

const THREE = [count('c3', 15, 6), count('c2', 8, 8), count('c1', 1, 10)]

describe('StockVarianceComponent', () => {
  let fixture: ComponentFixture<StockVarianceComponent>
  let loadFinalCounts: jasmine.Spy
  let loadMonth: jasmine.Spy
  let loadSalesUsage: jasmine.Spy
  let query: jasmine.Spy
  let warn: jasmine.Spy

  async function setup(options: { counts?: StockCount[]; owner?: boolean; fail?: HttpErrorResponse } = {}) {
    loadFinalCounts = jasmine.createSpy('loadFinalCounts')
    if (options.fail) loadFinalCounts.and.rejectWith(options.fail)
    else loadFinalCounts.and.resolveTo(options.counts ?? THREE)
    loadMonth = jasmine.createSpy('loadMonth').and.resolveTo([])
    loadSalesUsage = jasmine.createSpy('loadSalesUsage').and.resolveTo({
      days: [{ date: '2026-06-09', rows: [{ menuDishId: 'd1', nameSnapshot: 'bread', sold: 2 }] }],
      dishes: [{ _id: 'd1', costSource: 'product', productId: 'flour', productAmount: 0.5, productUnit: 'kg' }]
    })
    query = jasmine.createSpy('query').and.resolveTo([])
    warn = jasmine.createSpy('warn')
    const flour = { _id: 'flour', nameHebrew: 'קמח', baseUnit: 'kg', purchaseOptions: [], yieldFactor: 1 }
    TestBed.configureTestingModule({
      imports: [StockVarianceComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        provideRouter([]),
        { provide: StockCountService, useValue: { loadFinalCounts, loadSalesUsage } },
        { provide: WasteService, useValue: { load: () => Promise.resolve([]) } },
        { provide: DishSalesDayService, useValue: { loadMonth } },
        { provide: StorageService, useValue: { query } },
        { provide: KitchenStateService, useValue: { products_: signal([flour]), recipes_: signal([]) } },
        {
          provide: MenuDishDataService,
          useValue: { allDishes_: signal([]), loadState_: signal('ready'), load: () => Promise.resolve() }
        },
        { provide: MenuDishCostService, useValue: { netPrice: () => null } },
        { provide: RecipeCostService, useValue: { getCostForIngredient: () => 5 } },
        { provide: UnitRegistryService, useValue: { getConversion: () => 1, globalUnits_: signal({}) } },
        { provide: PermissionService, useValue: { isOwner_: signal(options.owner ?? true) } },
        { provide: LoggingService, useValue: { warn, error: () => undefined } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(StockVarianceComponent)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await new Promise((resolve) => setTimeout(resolve))
    fixture.detectChanges()
  }

  const view = () => fixture.componentInstance as unknown as View
  const host = () => fixture.nativeElement as HTMLElement
  const byId = (id: string) => host().querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const all = (id: string) => host().querySelectorAll(`[data-testid="${id}"]`)
  const cell = (id: string) =>
    view()
      .rows_()[0]
      .cells.find((c) => c.id === id)
  const select = () => ({ writeValue: jasmine.createSpy('writeValue') })

  it('preselects the two newest final counts', async () => {
    await setup()
    expect(view().closeId_()).toBe('c3')
    expect(view().openId_()).toBe('c2')
    expect(all('var-row').length).toBe(1)
    expect(cell('diff')?.num).toBe('−2')
    expect(cell('diff')?.tone).toBe('loss')
    expect(cell('money')?.num).toBe('−₪10.00')
    expect(byId('var-no-sales')).not.toBeNull()
    expect(byId('var-unread')).toBeNull()
  })

  it('shows the owner the loss and surplus counts and marks a loss row with a word', async () => {
    await setup()
    expect(byId('var-losses')?.textContent).toContain('stock_variance_losses')
    expect(byId('var-surpluses')?.textContent).toContain('stock_variance_surpluses')
    expect(byId('var-diff')?.textContent).toContain('stock_variance_mark_loss')
    expect(byId('var-money')?.textContent).not.toContain('stock_variance_mark')
    expect(byId('var-period')?.textContent).toContain('stock_variance_period')
  })

  it('shows the empty message with fewer than two final counts', async () => {
    await setup({ counts: [count('c1', 1, 10)] })
    expect(byId('var-empty')?.textContent).toContain('stock_variance_need_two')
    expect(all('var-row').length).toBe(0)
  })

  it('refuses an opening count that is not older than the closing one and keeps the pick', async () => {
    await setup()
    const picker = select()
    view().pickOpening('c3', picker)
    await settle()
    expect(byId('var-order')?.textContent).toContain('stock_variance_order')
    expect(view().openId_()).toBe('c2')
    expect(picker.writeValue).toHaveBeenCalledWith('c2')
  })

  it('recomputes the rows and the summary at once when the closing count changes', async () => {
    await setup()
    view().pickOpening('c1', select())
    expect(cell('diff')?.num).toBe('−4')
    expect(view().summary_()?.actual).toBe('₪20.00')
    view().pickClosing('c2', select())
    expect(cell('diff')?.num).toBe('−2')
    expect(view().summary_()?.actual).toBe('₪10.00')
  })

  it('hides the money columns and costs from a non-owner, who gets usage without the sales money', async () => {
    await setup({ owner: false })
    expect(cell('money')).toBeUndefined()
    expect(byId('var-cost-actual')).toBeNull()
    expect(loadMonth).not.toHaveBeenCalled()
    expect(loadSalesUsage).toHaveBeenCalledWith('2026-06')
    expect(cell('used')?.num).toBe('1')
    expect(cell('expected')?.num).toBe('7')
    expect(cell('diff')?.num).toBe('−1')
    expect(byId('var-losses')?.textContent).toContain('1')
    expect(byId('var-unread')).toBeNull()
  })

  it('shows a non-owner dashes, never zero, when the usage read is refused', async () => {
    await setup({ owner: false })
    loadSalesUsage.and.rejectWith(new HttpErrorResponse({ status: 403 }))
    await view().load()
    await settle()
    expect(cell('used')?.num).toBe('—')
    expect(cell('diff')?.num).toBe('—')
    expect(byId('var-losses')?.textContent).toContain('—')
    expect(byId('var-unread')).not.toBeNull()
  })

  it('shows a column as a dash, never zero, when its read fails', async () => {
    await setup()
    query.and.rejectWith(new HttpErrorResponse({ status: 500 }))
    await view().load()
    await settle()
    expect(cell('received')?.num).toBe('—')
    expect(cell('diff')?.num).toBe('—')
    expect(byId('var-unread')).not.toBeNull()
  })

  it('shows a retry when the counts request fails, and loads again', async () => {
    await setup({ fail: new HttpErrorResponse({ status: 500 }) })
    expect(byId('var-failed')).not.toBeNull()
    expect(warn).toHaveBeenCalled()
    loadFinalCounts.and.resolveTo(THREE)
    byId('var-failed')!.querySelector('button')!.click()
    await settle()
    expect(all('var-row').length).toBe(1)
  })

  it('plan 987: the failed message is a direct child of the list body, which centres it', async () => {
    await setup({ fail: new HttpErrorResponse({ status: 500 }) })
    const failed = byId('var-failed')!
    expect(failed.tagName).toBe('APP-EMPTY-STATE')
    expect(failed.parentElement!.classList).toContain('table-body')
    expect(getComputedStyle(failed.parentElement!).alignContent).toBe('center')
  })

  it('says there is no access on a 403', async () => {
    await setup({ fail: new HttpErrorResponse({ status: 403 }) })
    expect(byId('var-denied')?.textContent).toContain('stock_variance_no_access')
    expect(byId('var-failed')).toBeNull()
  })
})
