import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { StockAreaService } from '../stock-area.service'
import { StockAreasDialogComponent } from './stock-areas-dialog.component'

const product = (id: string, name: string): Product => ({ _id: id, nameHebrew: name }) as unknown as Product
const area = (id: string, name: string, productIds: string[]): StockArea =>
  ({ _id: id, name, productIds, createdAt: 1 }) as unknown as StockArea

describe('StockAreasDialogComponent (plan 863)', () => {
  let fixture: ComponentFixture<StockAreasDialogComponent>
  let service: { areasSorted_: ReturnType<typeof signal<StockArea[]>>; saveArea: jasmine.Spy; removeArea: jasmine.Spy }
  let confirmOpen: jasmine.Spy
  let onSetErrorMsg: jasmine.Spy
  let closed: jasmine.Spy

  async function setup(areas: StockArea[] = [area('f', 'מקרר', ['a', 'b'])]): Promise<void> {
    service = {
      areasSorted_: signal(areas),
      saveArea: jasmine
        .createSpy('saveArea')
        .and.callFake((d: { _id?: string }) => Promise.resolve({ _id: d._id ?? 'n1' })),
      removeArea: jasmine.createSpy('removeArea').and.resolveTo()
    }
    confirmOpen = jasmine.createSpy('open').and.resolveTo(false)
    onSetErrorMsg = jasmine.createSpy('onSetErrorMsg')
    TestBed.configureTestingModule({
      imports: [StockAreasDialogComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        { provide: StockAreaService, useValue: service },
        {
          provide: KitchenStateService,
          useValue: { products_: signal([product('a', 'אורז'), product('b', 'חלב'), product('c', 'קמח')]) }
        },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: UserMsgService, useValue: { onSetErrorMsg } },
        { provide: LoggingService, useValue: { error: jasmine.createSpy('error') } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(StockAreasDialogComponent)
    closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    await settle()
  }

  async function settle(): Promise<void> {
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const all = <T extends HTMLElement>(id: string) => Array.from(el().querySelectorAll<T>(`[data-testid="${id}"]`))
  const one = <T extends HTMLElement>(id: string) => all<T>(id)[0]
  const names = () => all('stk-area-product').map((li) => li.querySelector('.sa-product__name')!.textContent!.trim())
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value
    input.dispatchEvent(new Event('input'))
    await settle()
  }
  const pick = async (index: number, p: Product) => {
    const box = fixture.debugElement.queryAll(By.directive(SearchComboboxComponent))[index]
    ;(box.componentInstance as SearchComboboxComponent<Product>).picked.emit({ option: p, source: 'pointer' })
    await settle()
  }

  it('says the list is empty before any area exists', async () => {
    await setup([])
    expect(el().textContent).toContain('stk_area_empty')
  })

  it('refuses a name that already exists and shows the reason', async () => {
    await setup()
    expect(one('stk-area-add').getAttribute('aria-disabled')).toBe('true')
    await type(one<HTMLInputElement>('stk-area-new-name'), '  מקרר ')
    expect(one('stk-area-new-taken').textContent).toContain('stk_area_name_taken')
    expect(one('stk-area-add').getAttribute('aria-disabled')).toBe('true')
    one('stk-area-add').click()
    await settle()
    expect(all('stk-area-panel').length).toBe(1)
    await type(one<HTMLInputElement>('stk-area-new-name'), 'מקפיא')
    one('stk-area-add').click()
    await settle()
    expect(all('stk-area-panel').length).toBe(2)
  })

  it('moves a product up and down, and writes the order only on save', async () => {
    await setup()
    expect(names()).toEqual(['אורז', 'חלב'])
    all('stk-area-up')[1].click()
    await settle()
    expect(names()).toEqual(['חלב', 'אורז'])
    all('stk-area-down')[0].click()
    await settle()
    expect(names()).toEqual(['אורז', 'חלב'])
    all('stk-area-down')[0].click()
    await settle()
    expect(service.saveArea).not.toHaveBeenCalled()
    one('stk-areas-save').click()
    await settle()
    expect(service.saveArea).toHaveBeenCalledOnceWith({ _id: 'f', name: 'מקרר', productIds: ['b', 'a'] })
    expect(closed).toHaveBeenCalled()
  })

  it('lets one product be in two areas and marks it', async () => {
    await setup([area('f', 'מקרר', ['a']), area('s', 'מחסן', [])])
    expect(all('stk-area-in-many').length).toBe(0)
    await pick(1, product('a', 'אורז'))
    expect(names()).toEqual(['אורז', 'אורז'])
    expect(all('stk-area-in-many').length).toBe(2)
    one('stk-areas-save').click()
    await settle()
    expect(service.saveArea).toHaveBeenCalledOnceWith({ _id: 's', name: 'מחסן', productIds: ['a'] })
  })

  it('asks before a delete; cancel removes nothing, yes removes on save', async () => {
    await setup()
    one('stk-area-delete').click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledWith('stk_area_delete_confirm', jasmine.anything())
    expect(all('stk-area-panel').length).toBe(1)
    confirmOpen.and.resolveTo(true)
    one('stk-area-delete').click()
    await settle()
    expect(all('stk-area-panel').length).toBe(0)
    expect(service.removeArea).not.toHaveBeenCalled()
    one('stk-areas-save').click()
    await settle()
    expect(service.removeArea).toHaveBeenCalledOnceWith('f')
  })

  it('asks before closing with unsaved edits', async () => {
    await setup()
    await type(one<HTMLInputElement>('stk-area-name'), 'מקרר גדול')
    one('stk-areas-cancel').click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledWith('unsaved_changes_confirm', jasmine.anything())
    expect(closed).not.toHaveBeenCalled()
  })

  it('stays open with a message when the save fails', async () => {
    await setup()
    service.saveArea.and.rejectWith(new Error('no'))
    await type(one<HTMLInputElement>('stk-area-name'), 'מקרר גדול')
    one('stk-areas-save').click()
    await settle()
    expect(onSetErrorMsg).toHaveBeenCalledWith('stk_area_save_failed')
    expect(closed).not.toHaveBeenCalled()
  })
})
