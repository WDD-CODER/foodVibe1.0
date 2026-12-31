import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { LucideAngularModule, TrendingUp } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { BusinessService } from '@services/business.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { PriceRise, ProductImportService } from '@services/product-import.service'
import { TranslationService } from '@services/translation.service'
import { PriceRisesCardComponent } from './price-rises-card.component'

const rise = (productId: string, extra: Partial<PriceRise> = {}): PriceRise => ({
  productId,
  supplierId: 'sup1',
  from: 5,
  to: 5.3,
  changePct: 6,
  at: Date.UTC(2026, 10, 10, 12),
  ...extra
})

describe('PriceRisesCardComponent', () => {
  let fixture: ComponentFixture<PriceRisesCardComponent>
  let getPriceRises: jasmine.Spy
  let warn: jasmine.Spy
  let canEdit: boolean

  async function setup(answer: Promise<PriceRise[]>, can = true): Promise<void> {
    canEdit = can
    getPriceRises = jasmine.createSpy('getPriceRises').and.returnValue(answer)
    warn = jasmine.createSpy('warn')
    TestBed.configureTestingModule({
      imports: [PriceRisesCardComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, TrendingUp })],
      providers: [
        provideRouter([]),
        { provide: ProductImportService, useValue: { getPriceRises } },
        { provide: BusinessService, useValue: { business_: signal({ _id: 'b1' }) } },
        { provide: PermissionService, useValue: { can: () => canEdit } },
        { provide: LoggingService, useValue: { warn } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } },
        {
          provide: KitchenStateService,
          useValue: {
            productsById_: signal(
              new Map([
                ['p1', { _id: 'p1', nameHebrew: 'עגבנייה' }],
                ['p2', { _id: 'p2', nameHebrew: 'מלפפון', baseUnit: 'kg' }],
                ['p3', { _id: 'p3', nameHebrew: 'פלפל אדום', baseUnit: 'gram' }]
              ])
            ),
            suppliers_: signal([{ _id: 'sup1', nameHebrew: 'ירקן' }])
          }
        }
      ]
    })
    fixture = TestBed.createComponent(PriceRisesCardComponent)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const card = () => el().querySelector('[data-testid="price-rises-card"]')

  it('renders name, supplier, old and new price and percent', async () => {
    await setup(Promise.resolve([rise('p1')]))
    const text = el().querySelector('[data-testid="price-rise-row"]')?.textContent ?? ''
    expect(text).toContain('עגבנייה')
    expect(text).toContain('ירקן')
    expect(text).toContain('₪5.00')
    expect(text).toContain('₪5.30')
    expect(text).toContain('+6.0%')
    expect(text).toContain('10/11/26')
    expect(getPriceRises).toHaveBeenCalledOnceWith(60)
  })

  it('draws the row on the shared rows, with the unit, the date and no arrow (plan 1041)', async () => {
    await setup(Promise.resolve([rise('p2')]))
    const row = el().querySelector('[data-testid="price-rise-row"]') as HTMLElement
    expect(row.matches('ul.c-rows > li.c-rows__row')).toBeTrue()
    expect(row.querySelector('.c-rows__name')?.textContent?.trim()).toBe('מלפפון')
    expect(row.querySelectorAll('.c-rows__value').length).toBe(5)
    expect(row.textContent).toContain('לkg')
    expect(row.textContent).toContain('10/11/26')
    expect(row.textContent).not.toContain('←')
  })

  it('fills its place and boxes no single value (plan 1045)', async () => {
    await setup(Promise.resolve([rise('p1')]))
    expect(card()?.classList).toContain('c-rows-card--fill')
    expect(el().querySelector('.c-rows__value--boxed')).toBeNull()
  })

  it('heads the list with one line of six column titles (plan 1041)', async () => {
    await setup(Promise.resolve([rise('p1'), rise('p2')]))
    const heads = el().querySelectorAll('ul.c-rows .c-rows__head')
    expect(heads.length).toBe(1)
    expect(Array.from(heads[0].children, (title) => title.textContent?.trim())).toEqual([
      'product',
      'supplier',
      'price_rises_col_before',
      'price_rises_col_after',
      'price_rises_col_change',
      'date'
    ])
  })

  it('reads a gram product per kg with the unit named (plan 929)', async () => {
    await setup(Promise.resolve([rise('p3', { from: 0.012, to: 0.015, changePct: 25 })]))
    const text = el().querySelector('[data-testid="price-rise-row"]')?.textContent ?? ''
    expect(text).toContain('₪12.00')
    expect(text).toContain('₪15.00')
    expect(text).toContain('לkg')
    expect(text).toContain('+25.0%')
  })

  it('leaves a kg product as it is (plan 929)', async () => {
    await setup(Promise.resolve([rise('p2', { from: 5.5, to: 6.05, changePct: 10 })]))
    const text = el().querySelector('[data-testid="price-rise-row"]')?.textContent ?? ''
    expect(text).toContain('₪5.50')
    expect(text).toContain('₪6.05')
    expect(text).toContain('+10.0%')
  })

  async function drawnIn(width: number): Promise<HTMLElement> {
    await setup(Promise.resolve([rise('p2')]))
    el().style.width = `${width}px`
    document.body.appendChild(el())
    return el()
  }

  it('keeps a gap between the new price and its unit (plan 1041)', async () => {
    const host = await drawnIn(900)
    const price = host.querySelectorAll('.c-rows__value')[2]
    const [amount, unit] = Array.from(price.querySelectorAll(':scope > span:not(.c-rows__label)'), (part) =>
      part.getBoundingClientRect()
    )
    expect(Math.max(amount.left - unit.right, unit.left - amount.right)).toBeGreaterThan(2)
    host.remove()
  })

  it('stays inside its container and keeps the name readable with a long supplier name (plan 1041)', async () => {
    const host = await drawnIn(640)
    // the stub translation returns long one-word keys; real titles are short Hebrew words
    host.querySelectorAll('.c-rows__head > span, .c-rows__label').forEach((title) => (title.textContent = 'מחיר'))
    const supplier = host.querySelector('.c-rows__value') as HTMLElement
    supplier.append(' החברה הישראלית לשיווק והפצה של מוצרי בשר ועוף טריים מהגליל העליון')
    const section = card() as HTMLElement
    expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth)
    const nameColumn = host.querySelector('.c-rows__head > span') as HTMLElement
    expect(nameColumn.getBoundingClientRect().width).toBeGreaterThan(80)
    host.remove()
  })

  it('is hidden with no rows', async () => {
    await setup(Promise.resolve([]))
    expect(card()).toBeNull()
  })

  it('is hidden and makes no request for a member without editMoney', async () => {
    await setup(Promise.resolve([rise('p1')]), false)
    expect(card()).toBeNull()
    expect(getPriceRises).not.toHaveBeenCalled()
  })

  it('skips a row of an unknown product', async () => {
    await setup(Promise.resolve([rise('gone'), rise('p2')]))
    const rows = el().querySelectorAll('[data-testid="price-rise-row"]')
    expect(rows.length).toBe(1)
    expect(rows[0].textContent).toContain('מלפפון')
  })

  it('shows 5 rows and a closing line with the rest', async () => {
    await setup(Promise.resolve(Array.from({ length: 7 }, (_, n) => rise('p1', { supplierId: `s${n}`, at: 1000 + n }))))
    expect(el().querySelectorAll('[data-testid="price-rise-row"]').length).toBe(5)
    expect(el().querySelector('[data-testid="price-rises-more"]')).not.toBeNull()
  })

  it('shows no card and logs a warning when the load fails', async () => {
    await setup(Promise.reject({ status: 500 }))
    expect(card()).toBeNull()
    expect(warn).toHaveBeenCalledWith('Price rises could not be loaded', { status: 500 })
  })
})
