import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing'
import { signal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import type { Product } from '@models/product.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { SupplierPickerComponent } from './supplier-picker.component'
import { By } from '@angular/platform-browser'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/** The text the shared tooltip on this element carries (what the browser `title` used to hold). */
function tipOf(fixture: ComponentFixture<unknown>, el: Element | null | undefined): string | null {
  const found = fixture.debugElement.queryAll(By.directive(TooltipDirective)).find((d) => d.nativeElement === el)
  const value = found?.injector.get(TooltipDirective).appTooltip()
  return typeof value === 'string' ? value : null
}

const onion = (sources?: { supplierId: string; price: number }[]): Product =>
  ({
    _id: 'onion',
    nameHebrew: 'בצל',
    sources: sources ?? [
      { supplierId: 'grocery', price: 5 },
      { supplierId: 'shuk', price: 6 },
      { supplierId: 'david', price: 4 }
    ]
  }) as unknown as Product

describe('SupplierPickerComponent (plan 536)', () => {
  let fixture: ComponentFixture<SupplierPickerComponent>
  let picked: (string | null)[]

  const setup = (product: Product, value: string | null = null, canEdit = true): void => {
    fixture.componentRef.setInput('product', product)
    fixture.componentRef.setInput('value', value)
    fixture.componentRef.setInput('canEdit', canEdit)
    fixture.detectChanges()
  }
  const el = (): HTMLElement => fixture.nativeElement as HTMLElement
  const btn = (): HTMLButtonElement => el().querySelector('.supplier-picker__btn') as HTMLButtonElement
  const openList = (): void => {
    btn().click()
    fixture.detectChanges()
  }
  const rows = (): HTMLButtonElement[] => Array.from(el().querySelectorAll('.supplier-picker__row'))

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SupplierPickerComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        {
          provide: KitchenStateService,
          useValue: {
            suppliersById_: signal(
              new Map([
                ['david', { _id: 'david', nameHebrew: 'דוד' }],
                ['grocery', { _id: 'grocery', nameHebrew: 'מכולת' }],
                ['shuk', { _id: 'shuk', nameHebrew: 'שוק' }]
              ])
            )
          }
        },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(SupplierPickerComponent)
    picked = []
    fixture.componentInstance.picked.subscribe((v) => picked.push(v))
  })

  it('shows no icon for a product with one priced supplier', () => {
    setup(onion([{ supplierId: 'david', price: 4 }]))
    expect(btn()).toBeNull()
  })

  it('lists automatic first, then three suppliers sorted by price with the cheapest tagged', () => {
    setup(onion())
    openList()
    const r = rows()
    expect(r.length).toBe(4)
    expect(r[0].getAttribute('aria-selected')).toBe('true')
    expect(r.slice(1).map((x) => x.querySelector('.supplier-picker__name')?.textContent)).toEqual([
      'דוד',
      'מכולת',
      'שוק'
    ])
    expect(r[1].textContent).toContain('₪4')
    expect(r[1].textContent).toContain('cheapest_supplier')
    expect(r[2].textContent).not.toContain('cheapest_supplier')
  })

  it('plan 889: a supplier selling in a purchase unit shows that unit; one without shows only its price', () => {
    setup({
      ...onion(),
      baseUnit: 'kg',
      purchaseOptions: [{ unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['shuk'] }]
    } as Product)
    openList()
    const units = rows().map((r) => r.querySelector('.supplier-picker__unit')?.textContent?.trim() ?? null)
    // Automatic, דוד (₪4), מכולת (₪5), שוק (₪6) — only שוק sells in a sack.
    expect(units).toEqual([null, null, null, 'supplier_picker_unit'])
    expect(rows()[1].textContent).toContain('₪4')
    expect(rows()[3].textContent).toContain('₪6')
  })

  it('plan 889: the button tooltip names the current supplier with its own unit', () => {
    setup(
      {
        ...onion(),
        baseUnit: 'kg',
        purchaseOptions: [{ unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['shuk'] }]
      } as Product,
      'shuk'
    )
    expect(tipOf(fixture, btn())).toContain('שוק (supplier_picker_unit)')
  })

  it('emits the picked supplier and null for automatic', () => {
    setup(onion(), 'david')
    openList()
    rows()[3].click()
    expect(picked).toEqual(['shuk'])
    fixture.detectChanges()
    openList()
    rows()[0].click()
    expect(picked).toEqual(['shuk', null])
  })

  it('checks the chosen supplier', () => {
    setup(onion(), 'grocery')
    openList()
    expect(rows().map((r) => r.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true', 'false'])
  })

  it('a stale value shows automatic checked', () => {
    setup(onion(), 'gone')
    openList()
    expect(rows().map((r) => r.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
  })

  it('shows the current supplier to staff, disables the rows and emits nothing', fakeAsync(() => {
    setup(onion(), 'shuk', false)
    expect(tipOf(fixture, btn())).toContain('שוק')
    openList()
    expect(rows().every((r) => r.disabled)).toBeTrue()
    rows()[2].click()
    expect(picked).toEqual([])
  }))

  it('with a reason the rows stay reachable, say they are off, and a click emits nothing (plan 747)', () => {
    setup(onion(), 'shuk', false)
    fixture.componentRef.setInput('disabledWhy', 'only the owner')
    openList()
    expect(rows().every((r) => !r.disabled && r.getAttribute('aria-disabled') === 'true')).toBeTrue()
    rows()[2].click()
    expect(picked).toEqual([])
    document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove())
  })

  it('Escape closes the list, emits nothing, stops propagation and focuses the button', () => {
    setup(onion())
    openList()
    const outer = jasmine.createSpy('outer')
    document.addEventListener('keydown', outer)
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    rows()[0].dispatchEvent(ev)
    document.removeEventListener('keydown', outer)
    fixture.detectChanges()
    expect(el().querySelector('.supplier-picker__list')).toBeNull()
    expect(picked).toEqual([])
    expect(outer).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(btn())
  })

  it('Arrow Down moves to the next row', () => {
    setup(onion())
    openList()
    rows()[0].focus()
    rows()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(rows()[1])
  })

  it('placement clamps the list inside a 390x844 viewport', () => {
    setup(onion())
    const viewport = { width: 390, height: 844 }
    const panel = { width: 224, height: 200 }
    const nearEdge = fixture.componentInstance.placement(
      { top: 100, bottom: 124, left: 372, width: 24 },
      panel,
      viewport
    )
    expect(nearEdge.left).toBeGreaterThanOrEqual(8)
    expect(nearEdge.left + panel.width).toBeLessThanOrEqual(viewport.width - 8)
    const nearBottom = fixture.componentInstance.placement(
      { top: 800, bottom: 824, left: 20, width: 24 },
      panel,
      viewport
    )
    expect(nearBottom.top).toBeGreaterThanOrEqual(8)
    expect(nearBottom.top + panel.height).toBeLessThanOrEqual(viewport.height - 8)
    const tall = fixture.componentInstance.placement(
      { top: 100, bottom: 124, left: 20, width: 24 },
      { width: 224, height: 2000 },
      viewport
    )
    expect(tall.maxHeight).not.toBeNull()
  })

  it('the list is a top-layer popover with the tooltip surface class (plan 810)', () => {
    setup(onion())
    openList()
    const box = el().querySelector('.supplier-picker__box') as HTMLElement
    expect(box.getAttribute('popover')).toBe('manual')
    expect(box.classList.contains('c-tooltip')).toBeTrue()
  })

  it('placement prefers above and falls back below when there is no room (plan 815)', () => {
    setup(onion())
    const viewport = { width: 390, height: 844 }
    const panel = { width: 224, height: 200 }
    const mid = fixture.componentInstance.placement({ top: 400, bottom: 424, left: 20, width: 24 }, panel, viewport)
    expect(mid.top + panel.height).toBeLessThanOrEqual(400)
    const top = fixture.componentInstance.placement({ top: 20, bottom: 44, left: 20, width: 24 }, panel, viewport)
    expect(top.top).toBeGreaterThanOrEqual(44)
  })

  it('the button tooltip is off while the list is open (plan 815)', fakeAsync(() => {
    setup(onion())
    openList()
    btn().dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    tick(400)
    expect(document.body.querySelector('.c-tooltip[role="tooltip"]')).toBeNull()
    btn().dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
  }))

  it('showAuto false lists only the real suppliers (plan 815)', () => {
    fixture.componentRef.setInput('showAuto', false)
    setup(onion())
    openList()
    expect(rows().length).toBe(3)
    expect(rows()[0].textContent).toContain('₪4')
  })

  it('plainTitle makes the button tooltip just the pick-supplier text (plan 819)', () => {
    fixture.componentRef.setInput('plainTitle', true)
    setup(onion())
    expect(tipOf(fixture, btn())).not.toContain(':')
  })

  it('a page scroll closes the list (plan 811)', () => {
    setup(onion())
    openList()
    expect(rows().length).toBe(4)
    window.dispatchEvent(new Event('scroll'))
    fixture.detectChanges()
    expect(rows().length).toBe(0)
  })

  it('scrolling inside the list keeps it open (plan 811)', () => {
    setup(onion())
    openList()
    el().querySelector('.supplier-picker__list')!.dispatchEvent(new Event('scroll'))
    fixture.detectChanges()
    expect(rows().length).toBe(4)
  })

  it('the auto row shows the average price (plan 811)', () => {
    setup(onion())
    openList()
    expect(rows()[0].textContent).toContain('₪5')
  })

  it('opens right at its button: the list edge is within 12 px of it (plan 811)', async () => {
    document.body.appendChild(fixture.nativeElement)
    // Pinned on screen: what other tests leave in the page can push the button below the window, and the list
    // always stays inside the window, so it could not open beside it.
    el().style.cssText = 'position: fixed; top: 200px; left: 40px'
    // Attaches the view to ApplicationRef so afterNextRender runs.
    fixture.autoDetectChanges()
    setup(onion())
    openList()
    await fixture.whenStable()
    const b = btn().getBoundingClientRect()
    const box = (el().querySelector('.supplier-picker__box') as HTMLElement).getBoundingClientRect()
    const nearBelow = Math.abs(box.top - b.bottom) <= 12
    const nearAbove = Math.abs(b.top - box.bottom) <= 12
    expect(nearBelow || nearAbove)
      .withContext(
        `button ${JSON.stringify(b)} box ${JSON.stringify(box)} popover ${el().querySelector('.supplier-picker__box')?.matches(':popover-open')}`
      )
      .toBeTrue()
    el().remove()
  })

  it('closes its list on a pointer-down outside, even when a popup stops the event (plan 804)', () => {
    const stop = (e: Event): void => e.stopPropagation()
    document.body.addEventListener('pointerdown', stop)
    setup(onion())
    openList()
    expect(rows().length).toBe(4)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    fixture.detectChanges()
    document.body.removeEventListener('pointerdown', stop)
    expect(rows().length).toBe(0)
  })
})
