import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LoggingService } from '@services/logging.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { StockAreaService } from '../stock-area.service'
import { StockAreasDialogComponent } from './stock-areas-dialog.component'

const area = (id: string, name: string, productIds: string[]): StockArea =>
  ({ _id: id, name, productIds, createdAt: 1 }) as unknown as StockArea

describe('StockAreasDialogComponent (plans 863, 892)', () => {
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
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value
    input.dispatchEvent(new Event('input'))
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

  it('creates an area with no products and sets the rhythm of one', async () => {
    await setup()
    await type(one<HTMLInputElement>('stk-area-new-name'), 'מקפיא')
    one('stk-area-add').click()
    await settle()
    const select = fixture.debugElement.queryAll(By.directive(CustomSelectComponent))[0]
    ;(select.componentInstance as CustomSelectComponent).valueChange.emit('weekly')
    await settle()
    one('stk-areas-save').click()
    await settle()
    expect(service.saveArea.calls.allArgs()).toEqual([
      [{ _id: 'f', name: 'מקרר', productIds: ['a', 'b'], cadence: 'weekly' }],
      [{ name: 'מקפיא', productIds: [] }]
    ])
    expect(closed).toHaveBeenCalled()
  })

  it('lists no products, no up or down buttons and no product search', async () => {
    await setup()
    for (const id of ['stk-area-product', 'stk-area-up', 'stk-area-down', 'stk-area-add-product']) {
      expect(all(id).length).withContext(id).toBe(0)
    }
    expect(el().textContent).not.toContain('אורז')
  })

  it('saves an existing area with its productIds exactly as stored now', async () => {
    await setup()
    // The stored list changed after the popup was opened: the popup does not write the old one back.
    service.areasSorted_.set([area('f', 'מקרר', ['b', 'ghost', 'a'])])
    await type(one<HTMLInputElement>('stk-area-name'), 'מקרר גדול')
    one('stk-areas-save').click()
    await settle()
    expect(service.saveArea).toHaveBeenCalledOnceWith({ _id: 'f', name: 'מקרר גדול', productIds: ['b', 'ghost', 'a'] })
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
