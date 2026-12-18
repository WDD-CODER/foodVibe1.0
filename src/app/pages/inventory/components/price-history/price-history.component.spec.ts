import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { Inbox, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { PriceHistoryComponent } from './price-history.component'
import { PriceHistoryService, type PriceHistoryRow } from './price-history.service'

const row = (at: number, supplierId: string, price: number, extra: Partial<PriceHistoryRow> = {}): PriceHistoryRow => ({
  supplierId,
  price,
  prevPrice: price - 1,
  changePct: 5,
  at,
  source: 'manual',
  ...extra
})

describe('PriceHistoryComponent (plan 856)', () => {
  let getRows: jasmine.Spy
  let canMoney: boolean
  let productBase: string | undefined
  beforeEach(() => {
    productBase = undefined
  })

  async function setup(opts: { rows?: PriceHistoryRow[]; money?: boolean; fail?: boolean } = {}): Promise<HTMLElement> {
    canMoney = opts.money ?? true
    getRows = jasmine.createSpy('getRows')
    if (opts.fail) getRows.and.rejectWith(new Error('x'))
    else getRows.and.resolveTo(opts.rows ?? [])
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => k ?? '')
    TestBed.configureTestingModule({
      imports: [LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Inbox })],
      providers: [
        provideRouter([{ path: 'inventory/price-history/:id', component: PriceHistoryComponent }]),
        { provide: PriceHistoryService, useValue: { getRows } },
        {
          provide: KitchenStateService,
          useValue: {
            productsById_: signal(new Map([['p1', { _id: 'p1', nameHebrew: 'עגבנייה', baseUnit: productBase }]])),
            suppliersById_: signal(
              new Map([
                ['s1', { _id: 's1', nameHebrew: 'ירקן' }],
                ['s2', { _id: 's2', nameHebrew: 'זר' }]
              ])
            )
          }
        },
        { provide: PermissionService, useValue: { can: () => canMoney } },
        { provide: TranslationService, useValue: translation }
      ]
    })
    const harness = await RouterTestingHarness.create()
    await harness.navigateByUrl('/inventory/price-history/p1', PriceHistoryComponent)
    await harness.fixture.whenStable()
    harness.detectChanges()
    return harness.routeNativeElement as HTMLElement
  }

  it('groups rows by supplier, newest first inside each group', async () => {
    const el = await setup({ rows: [row(1000, 's1', 10), row(3000, 's1', 12), row(2000, 's2', 7)] })
    const groups = el.querySelectorAll('.price-history__group')
    expect(groups.length).toBe(2)
    expect(groups[0].querySelector('h2')?.textContent).toContain('ירקן')
    expect(groups[1].querySelector('h2')?.textContent).toContain('זר')
    const prices = Array.from(groups[0].querySelectorAll('[data-testid="price-history-row"]')).map((r) =>
      r.querySelectorAll('span')[2].textContent?.trim()
    )
    expect(prices).toEqual(['12.00', '10.00'])
    expect(el.textContent).toContain('+5.0%')
  })

  it('plan 929: a gram product reads per kg with the unit named', async () => {
    productBase = 'gram'
    const el = await setup({ rows: [row(1000, 's1', 0.015, { prevPrice: 0.012, changePct: 25 })] })
    const cells = el.querySelectorAll('[data-testid="price-history-row"] span')
    expect(cells[1].textContent).toContain('12.00')
    expect(cells[2].textContent).toContain('15.00')
    expect(cells[1].textContent).toContain('לkg')
    expect(el.textContent).toContain('+25.0%')
  })

  it('names a deleted supplier', async () => {
    const el = await setup({ rows: [row(1000, 'gone', 10)] })
    expect(el.querySelector('h2')?.textContent).toContain('price_history_deleted_supplier')
  })

  it('plan 881: a group without a supplier reads «no supplier», never «deleted supplier»', async () => {
    const el = await setup({ rows: [row(1000, '', 100)] })
    expect(el.querySelector('h2')?.textContent).toContain('price_history_no_supplier')
    expect(el.textContent).not.toContain('price_history_deleted_supplier')
  })

  it('plan 923: an invoice row shows the invoice date and the day it was saved', async () => {
    const saved = new Date(2026, 11, 16, 12).getTime()
    const el = await setup({ rows: [row(saved, 's1', 10, { source: 'invoice', invoiceDate: '2027-01-11' })] })
    expect(el.querySelector('[data-testid="price-history-date"]')?.textContent?.trim()).toBe('11.1.27')
    const line = el.querySelector('[data-testid="price-history-saved"]')?.textContent?.replace(/\s+/g, ' ').trim()
    expect(line).toBe('price_history_saved_on 16.12.26')
  })

  it('plan 923: a row without an invoice date shows only its saved day', async () => {
    const el = await setup({ rows: [row(new Date(2026, 11, 16, 12).getTime(), 's1', 10)] })
    expect(el.querySelector('[data-testid="price-history-date"]')?.textContent?.trim()).toBe('16.12.26')
    expect(el.querySelector('[data-testid="price-history-saved"]')).toBeNull()
  })

  it('shows the empty state when nothing changed', async () => {
    const el = await setup({ rows: [] })
    expect(el.textContent).toContain('price_history_empty')
  })

  it('a failed load shows the retry, which asks again', async () => {
    const el = await setup({ fail: true })
    expect(el.textContent).toContain('load_failed')
    getRows.and.resolveTo([row(1000, 's1', 10)])
    ;(el.querySelector('.c-empty-state button') as HTMLButtonElement).click()
    expect(getRows).toHaveBeenCalledTimes(2)
  })

  it('plan 904: the productId input wins over the route, and embedded drops the page header', async () => {
    const el = await setup({ rows: [row(1000, 's1', 10)] })
    expect(el.querySelector('app-page-header')).not.toBeNull()
    const fixture = TestBed.createComponent(PriceHistoryComponent)
    fixture.componentRef.setInput('productId', 'p1')
    fixture.componentRef.setInput('embedded', true)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
    const host = fixture.nativeElement as HTMLElement
    expect(getRows).toHaveBeenCalledWith('p1')
    expect(host.querySelector('app-page-header')).toBeNull()
    expect(host.querySelector('[data-testid="price-history-product"]')?.textContent).toContain('עגבנייה')
    expect(host.querySelectorAll('[data-testid="price-history-row"]').length).toBe(1)
  })

  it('a user without money permission sends no request', async () => {
    const el = await setup({ money: false })
    expect(getRows).not.toHaveBeenCalled()
    expect(el.textContent).toContain('price_history_no_access')
  })
})
