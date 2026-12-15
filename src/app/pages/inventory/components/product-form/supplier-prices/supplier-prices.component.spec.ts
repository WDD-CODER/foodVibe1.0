import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { SupplierPricesComponent } from './supplier-prices.component'
import type { SupplierPrices } from './supplier-prices.util'

describe('SupplierPricesComponent', () => {
  let fixture: ComponentFixture<SupplierPricesComponent>
  let emitted: SupplierPrices[]
  let canMoney: boolean

  const setup = (ids: string[], prices: SupplierPrices, seed = 0): void => {
    fixture.componentRef.setInput('supplierIds', ids)
    fixture.componentRef.setInput('prices', prices)
    fixture.componentRef.setInput('seed', seed)
    fixture.detectChanges()
  }

  beforeEach(() => {
    canMoney = true
    TestBed.configureTestingModule({
      imports: [SupplierPricesComponent],
      providers: [
        provideRouter([]),
        { provide: PermissionService, useValue: { isStaff_: () => false, can: () => canMoney } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(SupplierPricesComponent)
    emitted = []
    fixture.componentInstance.pricesChange.subscribe((p) => emitted.push(p))
  })

  it('renders one box per supplier with the waiting placeholder when empty', () => {
    setup(['a', 'b'], { a: 4, b: null })
    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>
    expect(inputs.length).toBe(2)
    expect(inputs[0].value).toBe('4')
    expect(inputs[1].placeholder).toBe('waiting_for_price')
  })

  describe('price-history link (plan 856)', () => {
    const link = (): HTMLAnchorElement | null =>
      fixture.nativeElement.querySelector('[data-testid="price-history-link"]')

    it('shows for money rights and a product id, pointing at the screen', () => {
      fixture.componentRef.setInput('productId', 'p9')
      setup(['a'], { a: 4 })
      expect(link()?.getAttribute('href')).toBe('/inventory/price-history/p9')
    })

    it('is hidden without a product id', () => {
      setup(['a'], { a: 4 })
      expect(link()).toBeNull()
    })

    it('is hidden without money rights', () => {
      canMoney = false
      fixture.componentRef.setInput('productId', 'p9')
      setup(['a'], { a: 4 })
      expect(link()).toBeNull()
    })
  })

  it('pre-fills a supplier that has no row from the first row', () => {
    setup(['a', 'b'], { a: 4 })
    expect(emitted.at(-1)).toEqual({ a: 4, b: 4 })
  })

  it('emits the edited price of one row only', () => {
    setup(['a', 'b'], { a: 4, b: 5 })
    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>
    inputs[1].value = '6'
    inputs[1].dispatchEvent(new Event('change'))
    expect(emitted.at(-1)).toEqual({ a: 4, b: 6 })
  })

  it('a read-only form: the price box says why, is read-only and a change emits nothing (plan 747)', () => {
    fixture.componentRef.setInput('viewOnly', true)
    setup(['a'], { a: 4 })
    const box = fixture.nativeElement.querySelector('input') as HTMLInputElement
    expect(box.getAttribute('aria-disabled')).toBe('true')
    expect(box.readOnly).toBeTrue()
    expect(box.disabled).toBeFalse()
    const before = emitted.length
    box.value = '9'
    box.dispatchEvent(new Event('change'))
    expect(emitted.length).toBe(before)
  })
})
