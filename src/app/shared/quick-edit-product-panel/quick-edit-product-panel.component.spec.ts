import { Component, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { QuickEditProductPanelComponent } from './quick-edit-product-panel.component'
import { ModalShellComponent } from '../modal-shell/modal-shell.component'
import { ConfirmModalService, type ConfirmModalResult } from '@services/confirm-modal.service'
import { ProductDataService } from '@services/product-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import type { Product, ProductSource } from '@models/product.model'

const product = { _id: 'p1', nameHebrew: 'בצל', baseUnit: 'kg', categories: [], sources: [] } as unknown as Product

describe('QuickEditProductPanelComponent (plan 783)', () => {
  let openTernary: jasmine.Spy
  let updateProduct: jasmine.Spy

  beforeEach(async () => {
    openTernary = jasmine.createSpy('openTernary').and.resolveTo('cancel')
    updateProduct = jasmine.createSpy('updateProduct').and.resolveTo(product)
    await TestBed.configureTestingModule({
      imports: [QuickEditProductPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmModalService, useValue: { openTernary } },
        { provide: ProductDataService, useValue: { updateProduct } },
        { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
        { provide: UserMsgService, useValue: { onSetSuccessMsg: () => {} } },
        { provide: AddSupplierFlowService, useValue: {} }
      ]
    }).compileComponents()
  })

  describe('inline (the recipe accordion)', () => {
    let fixture: ComponentFixture<QuickEditProductPanelComponent>
    let closes: number
    let saves: number

    beforeEach(() => {
      fixture = TestBed.createComponent(QuickEditProductPanelComponent)
      fixture.componentRef.setInput('product', product)
      fixture.componentRef.setInput('tier', 'incomplete')
      closes = 0
      saves = 0
      fixture.componentInstance.cancelled.subscribe(() => closes++)
      fixture.componentInstance.saved.subscribe(() => saves++)
      fixture.detectChanges()
    })

    const typeName = (value: string): void => {
      const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#qep-name')!
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const cancel = async (answer: ConfirmModalResult): Promise<void> => {
      openTernary.and.resolveTo(answer)
      ;(fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.c-btn-ghost')!.click()
      await fixture.whenStable()
    }

    it('Cancel with nothing changed closes at once', async () => {
      await cancel('cancel')
      expect(openTernary).not.toHaveBeenCalled()
      expect(closes).toBe(1)
    })

    it('Cancel with changes asks through the confirm popup; "stay" keeps the panel open', async () => {
      typeName('בצל סגול')
      await cancel('cancel')
      expect(openTernary).toHaveBeenCalledOnceWith('unsaved_changes_confirm', {
        variant: 'warning',
        saveLabel: 'leave_without_saving',
        saveButtonLabel: 'save_and_leave'
      })
      expect(closes).toBe(0)
      expect((fixture.nativeElement as HTMLElement).querySelector('.qep__unsaved-overlay')).toBeNull()
    })

    it('"leave without saving" closes and saves nothing', async () => {
      typeName('בצל סגול')
      await cancel('confirm')
      expect(closes).toBe(1)
      expect(updateProduct).not.toHaveBeenCalled()
    })

    it('"save and leave" saves the product', async () => {
      typeName('בצל סגול')
      await cancel('save')
      expect(updateProduct).toHaveBeenCalledOnceWith(jasmine.objectContaining({ nameHebrew: 'בצל סגול' }))
      expect(saves).toBe(1)
    })

    it('a second close while the question is open does not ask again', async () => {
      typeName('בצל סגול')
      openTernary.and.returnValue(new Promise<ConfirmModalResult>(() => {}))
      void fixture.componentInstance.requestClose()
      void fixture.componentInstance.requestClose()
      expect(openTernary).toHaveBeenCalledTimes(1)
    })
  })

  it('inside a popup, Cancel goes through the shell and the panel asks nothing itself', () => {
    @Component({
      standalone: true,
      imports: [ModalShellComponent, QuickEditProductPanelComponent],
      template: `<app-modal-shell>
        <app-quick-edit-product-panel [product]="product" tier="incomplete" />
      </app-modal-shell>`
    })
    class Host {
      readonly product = product
    }
    const host = TestBed.createComponent(Host)
    host.detectChanges()
    const shell = host.debugElement.query(By.directive(ModalShellComponent)).componentInstance as ModalShellComponent
    const requestClose = spyOn(shell, 'requestClose').and.resolveTo()
    ;(host.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.inline-edit-actions .c-btn-ghost')!.click()
    expect(requestClose).toHaveBeenCalledTimes(1)
    expect(openTernary).not.toHaveBeenCalled()
  })
})

describe('QuickEditProductPanelComponent suppliers (plan 787)', () => {
  const suppliers = signal([
    { _id: 'a', nameHebrew: 'אבי' },
    { _id: 'b', nameHebrew: 'בני' },
    { _id: 'c', nameHebrew: 'גדי' }
  ])
  let updateProduct: jasmine.Spy
  let openAddSupplier: jasmine.Spy
  let confirmOpen: jasmine.Spy
  let fixture: ComponentFixture<QuickEditProductPanelComponent>

  beforeEach(async () => {
    updateProduct = jasmine.createSpy('updateProduct').and.resolveTo()
    openAddSupplier = jasmine.createSpy('open').and.resolveTo(null)
    confirmOpen = jasmine.createSpy('confirmOpen').and.resolveTo(true)
    await TestBed.configureTestingModule({
      imports: [QuickEditProductPanelComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: ProductDataService, useValue: { updateProduct } },
        { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
        { provide: UserMsgService, useValue: { onSetSuccessMsg: () => {} } },
        { provide: AddSupplierFlowService, useValue: { open: openAddSupplier } },
        { provide: KitchenStateService, useValue: { suppliers_: suppliers } },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal(['kg']) } },
        { provide: MetadataRegistryService, useValue: { allCategories_: signal([]) } }
      ]
    }).compileComponents()
  })

  const src = (supplierId: string, price: number): ProductSource => ({ supplierId, price, addedAt: 1 })
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement

  function open(sources: ProductSource[]): void {
    fixture = TestBed.createComponent(QuickEditProductPanelComponent)
    fixture.componentRef.setInput('product', { ...product, sources })
    fixture.componentRef.setInput('tier', 'incomplete')
    fixture.detectChanges()
  }

  const chips = (): HTMLElement[] => Array.from(root().querySelectorAll<HTMLElement>('.c-chip--toggle'))
  const chipNames = (): string[] => chips().map((c) => c.textContent!.trim())
  const markedNames = (): string[] =>
    chips()
      .filter((c) => c.querySelector('input')!.checked)
      .map((c) => c.textContent!.trim())

  async function mark(name: string): Promise<void> {
    chips()
      .find((c) => c.textContent!.trim() === name)!
      .querySelector('input')!
      .click()
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const priceBox = (): HTMLInputElement => root().querySelector<HTMLInputElement>('#qep-price')!

  async function typePrice(value: string): Promise<void> {
    priceBox().dispatchEvent(new Event('focus'))
    priceBox().value = value
    priceBox().dispatchEvent(new Event('input'))
    await settle()
  }

  /** Leaves the price box (click outside) and waits for any question. */
  async function leavePrice(): Promise<void> {
    priceBox().dispatchEvent(new Event('blur'))
    await settle()
  }

  /** Opens the search list, optionally types, and returns its supplier rows (the add row left out). */
  async function search(query = ''): Promise<HTMLElement[]> {
    const input = root().querySelector<HTMLInputElement>('.csd-input')!
    input.dispatchEvent(new Event('focus'))
    input.value = query
    input.dispatchEvent(new Event('input'))
    await settle()
    return Array.from(root().querySelectorAll<HTMLElement>('.dropdown-item:not(.dropdown-item--add-new)'))
  }

  async function pick(name: string): Promise<void> {
    const rows = await search(name)
    rows[0].click()
    await settle()
  }

  async function save(): Promise<ProductSource[]> {
    root().querySelector<HTMLButtonElement>('.inline-edit-actions .c-btn-primary:not(.qep__link)')!.click()
    await settle()
    return (updateProduct.calls.mostRecent().args[0] as Product).sources
  }

  const prices = (sources: ProductSource[]): [string, number][] => sources.map((s) => [s.supplierId, s.price])

  it('shows chips only for the suppliers the product has, none marked', async () => {
    open([src('a', 4), src('c', 6)])
    await settle()
    expect(chipNames()).toEqual(['אבי', 'גדי'])
    expect(markedNames()).toEqual([])
    expect(priceBox().value).withContext('the average of 4 and 6, locked (plan 809)').toBe('5')
    expect(fixture.componentInstance.hasChanges()).toBeFalse()
  })

  it('the supplier search is a labelled field in the grid, right after «קטגוריה» (plan 807)', () => {
    open([src('a', 4)])
    const fields = Array.from(root().querySelectorAll<HTMLElement>('.inline-edit-grid > .inline-edit-field'))
    const supplier = fields[fields.length - 1]
    expect(supplier.querySelector('app-chip-search-dropdown')).not.toBeNull()
    expect(fields[fields.length - 2].querySelector('#qep-category')).not.toBeNull()
    expect(supplier.querySelector('label')!.getAttribute('for')).toBe('qep-supplier')
    expect(supplier.querySelector('.csd-input')!.id).toBe('qep-supplier')
  })

  it('a product with no supplier shows only the search field', () => {
    open([])
    expect(chips().length).toBe(0)
    expect(root().querySelector('app-chip-search-dropdown .csd-input')).not.toBeNull()
    expect(root().querySelector('app-chip-search-dropdown .chipe')).toBeNull()
  })

  const averageLabel = (): HTMLElement | null => root().querySelector('.qep__average')

  it('several chips can be marked; differing prices show their average, a second click clears a mark', async () => {
    open([src('a', 4), src('b', 5)])
    await mark('בני')
    expect(markedNames()).toEqual(['בני'])
    expect(priceBox().value).toBe('5')
    expect(averageLabel()).toBeNull()
    expect(fixture.componentInstance.hasChanges()).withContext('marking counts as a change').toBeTrue()
    await mark('אבי')
    expect(markedNames()).toEqual(['אבי', 'בני'])
    expect(priceBox().value).toBe('4.5')
    expect(averageLabel()?.textContent?.trim()).toBe('price_average')
    await mark('אבי')
    expect(markedNames()).toEqual(['בני'])
    expect(priceBox().value).toBe('5')
    await mark('בני')
    expect(markedNames()).toEqual([])
    expect(fixture.componentInstance.hasChanges()).toBeFalse()
  })

  it('with two chips marked, a typed price is saved to both and unmarked suppliers keep theirs', async () => {
    open([src('a', 4), src('b', 5), src('c', 6)])
    await mark('אבי')
    await mark('בני')
    await typePrice('8')
    await leavePrice()
    expect(prices(await save())).toEqual([
      ['a', 8],
      ['b', 8],
      ['c', 6]
    ])
  })

  it('marked chips with equal prices show that price', async () => {
    open([src('a', 4), src('b', 4)])
    await mark('אבי')
    await mark('בני')
    expect(priceBox().value).toBe('4')
    expect(averageLabel()).toBeNull()
  })

  describe('starting on the row supplier (plan 810)', () => {
    function openWith(start: string | null): void {
      fixture = TestBed.createComponent(QuickEditProductPanelComponent)
      fixture.componentRef.setInput('product', { ...product, sources: [src('a', 7), src('b', 5)] })
      fixture.componentRef.setInput('tier', 'incomplete')
      fixture.componentRef.setInput('startSupplierId', start)
      fixture.detectChanges()
    }

    it('marks only the row supplier, shows its price editable, no average, and is not a change', async () => {
      openWith('a')
      await settle()
      expect(markedNames()).toEqual(['אבי'])
      expect(priceBox().value).toBe('7')
      expect(priceBox().disabled).toBeFalse()
      expect(averageLabel()).toBeNull()
      expect(fixture.componentInstance.hasChanges()).toBeFalse()
    })

    it('without a row supplier keeps the locked average', async () => {
      openWith(null)
      await settle()
      expect(markedNames()).toEqual([])
      expect(priceBox().value).toBe('6')
    })

    it('a row supplier the product does not have is ignored', async () => {
      openWith('zzz')
      await settle()
      expect(markedNames()).toEqual([])
    })
  })

  it('the supplier field uses the same wrapper class as «קטגוריה» (plan 810)', () => {
    open([src('a', 4)])
    const wrapperClass = (id: string): string =>
      root().querySelector(`#${id}`)!.closest('.inline-edit-field')!.className.split(' ')[0]
    expect(wrapperClass('qep-supplier')).toBe(wrapperClass('qep-category'))
  })

  describe('the average of marked suppliers (plan 807)', () => {
    async function markBoth(): Promise<void> {
      open([src('a', 7), src('b', 5), src('c', 6)])
      await mark('אבי')
      await mark('בני')
    }

    it('prices 7 and 5 show 6 with the «ממוצע» label', async () => {
      await markBoth()
      expect(priceBox().value).toBe('6')
      expect(averageLabel()?.textContent?.trim()).toBe('price_average')
    })

    it('rounds the average to 2 decimals', async () => {
      open([src('a', 1), src('b', 1), src('c', 2)])
      await mark('אבי')
      await mark('בני')
      await mark('גדי')
      expect(priceBox().value).toBe('1.33')
    })

    it('saving with the average untouched asks nothing and writes no new price', async () => {
      await markBoth()
      expect(prices(await save())).toEqual([
        ['a', 7],
        ['b', 5],
        ['c', 6]
      ])
      expect(confirmOpen).not.toHaveBeenCalled()
    })

    it('typing the average again after another price writes nothing new and asks nothing', async () => {
      await markBoth()
      await typePrice('9')
      await typePrice('6')
      expect(averageLabel()).not.toBeNull()
      expect(prices(await save())).toEqual([
        ['a', 7],
        ['b', 5],
        ['c', 6]
      ])
      expect(confirmOpen).not.toHaveBeenCalled()
    })

    it('two marked: typing 9 and leaving the box asks; yes keeps 9 for Save, which asks nothing more', async () => {
      await markBoth()
      await typePrice('9')
      expect(averageLabel()).toBeNull()
      expect(confirmOpen).not.toHaveBeenCalled()
      await leavePrice()
      expect(confirmOpen).toHaveBeenCalledOnceWith('confirm_price_all_marked', { variant: 'warning' })
      expect(prices(await save())).toEqual([
        ['a', 9],
        ['b', 9],
        ['c', 6]
      ])
      expect(confirmOpen).toHaveBeenCalledTimes(1)
    })

    it('two marked: no restores the average and the old prices; Save writes nothing new', async () => {
      confirmOpen.and.resolveTo(false)
      await markBoth()
      await typePrice('9')
      await leavePrice()
      expect(confirmOpen).toHaveBeenCalledTimes(1)
      expect(priceBox().value).toBe('6')
      expect(averageLabel()).not.toBeNull()
      expect(prices(await save())).toEqual([
        ['a', 7],
        ['b', 5],
        ['c', 6]
      ])
    })

    it('one marked supplier: leaving the box after a change asks; yes keeps it for Save', async () => {
      open([src('a', 7), src('b', 5)])
      await mark('אבי')
      await typePrice('9')
      await leavePrice()
      expect(confirmOpen).toHaveBeenCalledOnceWith('confirm_price_one_marked', { variant: 'warning' })
      expect(prices(await save())).toEqual([
        ['a', 9],
        ['b', 5]
      ])
      expect(confirmOpen).toHaveBeenCalledTimes(1)
    })

    it('one marked supplier: no restores the previous price', async () => {
      confirmOpen.and.resolveTo(false)
      open([src('a', 7), src('b', 5)])
      await mark('אבי')
      await typePrice('9')
      await leavePrice()
      expect(priceBox().value).toBe('7')
      expect(prices(await save())).toEqual([
        ['a', 7],
        ['b', 5]
      ])
    })

    it('leaving the box with no change opens nothing', async () => {
      open([src('a', 7), src('b', 5)])
      await mark('אבי')
      priceBox().dispatchEvent(new Event('focus'))
      await leavePrice()
      expect(confirmOpen).not.toHaveBeenCalled()
    })

    it('no chip marked on a product with suppliers: the box shows the average, locked with a reason', async () => {
      open([src('a', 7), src('b', 5)])
      await settle()
      expect(priceBox().value).toBe('6')
      expect(averageLabel()?.textContent?.trim()).toBe('price_average')
      expect(priceBox().readOnly).toBeTrue()
      expect(priceBox().getAttribute('aria-disabled')).toBe('true')
      expect(prices(await save())).toEqual([
        ['a', 7],
        ['b', 5]
      ])
    })

    it('a product with no suppliers keeps an editable price box', async () => {
      open([src('', 3)])
      await settle()
      expect(priceBox().readOnly).toBeFalse()
      expect(priceBox().getAttribute('aria-disabled')).toBeNull()
      expect(averageLabel()).toBeNull()
    })

    it('the supplier list shows at most five option rows', async () => {
      open([src('a', 4)])
      await search()
      const list = root().querySelector<HTMLElement>('.c-dropdown__list')!
      expect(parseFloat(list.style.maxHeight)).toBeLessThanOrEqual(200)
      expect(parseFloat(list.style.maxHeight)).toBeGreaterThan(0)
    })
  })

  it('marking a chip then saving writes the price to that supplier only', async () => {
    open([src('a', 4), src('b', 5)])
    await mark('בני')
    await typePrice('7')
    await leavePrice()
    expect(prices(await save())).toEqual([
      ['a', 4],
      ['b', 7]
    ])
  })

  it('a product with no supplier saves the typed price as the general price', async () => {
    open([src('', 3)])
    await settle()
    expect(priceBox().value).toBe('3')
    await typePrice('8')
    expect(prices(await save())).toEqual([['', 8]])
  })

  it('saving without touching the price writes no general price', async () => {
    open([src('a', 4), src('b', 5)])
    expect(prices(await save())).toEqual([
      ['a', 4],
      ['b', 5]
    ])
  })

  it('lists every supplier in the search field, ticking the ones the product has', async () => {
    open([src('a', 4)])
    const rows = await search()
    expect(rows.map((r) => r.textContent!.trim())).toEqual(['אבי ✓', 'בני', 'גדי'])
    expect(root().querySelector('.dropdown-item--add-new')).not.toBeNull()
  })

  it('adding a supplier through the search field adds a chip, unpriced until it is marked and priced', async () => {
    open([src('a', 4)])
    await pick('בני')
    expect(chipNames()).toEqual(['אבי', 'בני'])
    expect(markedNames()).withContext('a supplier picked from the search is marked at once').toEqual(['בני'])
    expect(fixture.componentInstance.hasChanges()).toBeTrue()
    expect(prices(await save())).toEqual([
      ['a', 4],
      ['b', 0]
    ])
  })

  it('a supplier added to a product with only a general price keeps that price', async () => {
    open([src('', 10)])
    await pick('בני')
    expect(prices(await save())).toEqual([
      ['b', 0],
      ['', 10]
    ])
  })

  it('picking a selected supplier in the field removes it and clears its mark', async () => {
    open([src('a', 4), src('b', 5)])
    await mark('בני')
    await pick('בני')
    expect(chipNames()).toEqual(['אבי'])
    expect(markedNames()).toEqual([])
    expect(priceBox().value).toBe('4')
    expect(prices(await save())).toEqual([['a', 4]])
  })

  it('a removed supplier picked again keeps its saved price', async () => {
    open([src('a', 4), src('b', 5)])
    await pick('בני')
    await pick('בני')
    expect(markedNames()).withContext('a re-added supplier is marked at once').toEqual(['בני'])
    expect(prices(await save())).toEqual([
      ['a', 4],
      ['b', 5]
    ])
  })

  it('removing the only priced supplier keeps the price as the general price', async () => {
    open([src('a', 4)])
    await pick('אבי')
    expect(chips().length).toBe(0)
    expect(prices(await save())).toEqual([['', 4]])
  })

  it('"add new supplier" runs the product page flow with the typed name and adds the result', async () => {
    openAddSupplier.and.callFake(async () => {
      suppliers.update((list) => [...list, { _id: 'd', nameHebrew: 'דני' }])
      return { _id: 'd', nameHebrew: 'דני' }
    })
    open([src('a', 4)])
    await search('דני')
    root().querySelector<HTMLElement>('.dropdown-item--add-new')!.click()
    await settle()
    expect(openAddSupplier).toHaveBeenCalledOnceWith('דני')
    expect(chipNames()).toEqual(['אבי', 'דני'])
    suppliers.update((list) => list.filter((s) => s._id !== 'd'))
  })
})
