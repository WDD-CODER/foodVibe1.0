import type { CdkDragDrop } from '@angular/cdk/drag-drop'
import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CustomMultiSelectComponent } from 'src/app/shared/custom-multi-select/custom-multi-select.component'
import { StockAreaService } from '../stock-area.service'
import { StockAreaEditorComponent } from './stock-area-editor.component'

const product = (id: string, name: string): Product => ({ _id: id, nameHebrew: name }) as unknown as Product
const area = (id: string, productIds: string[]): StockArea =>
  ({ _id: id, name: 'מקרר', productIds, cadence: 'weekly', createdAt: 1 }) as unknown as StockArea

describe('StockAreaEditorComponent (plan 892)', () => {
  let fixture: ComponentFixture<StockAreaEditorComponent>
  let saveArea: jasmine.Spy
  let confirmOpen: jasmine.Spy
  let closed: jasmine.Spy

  async function setup(ids: string[] = ['a', 'b', 'c'], owner = true, counted: string[] = []): Promise<void> {
    saveArea = jasmine.createSpy('saveArea').and.resolveTo({ _id: 'f' })
    confirmOpen = jasmine.createSpy('open').and.resolveTo(false)
    TestBed.configureTestingModule({
      imports: [StockAreaEditorComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        {
          provide: StockAreaService,
          useValue: { saveArea, areasSorted_: signal([area('f', ids), area('s', ['e'])]) }
        },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal([
              product('a', 'אורז'),
              product('b', 'חלב'),
              product('c', 'קמח'),
              product('d', 'שמן'),
              product('e', 'תפוח')
            ])
          }
        },
        { provide: PermissionService, useValue: { isOwner_: signal(owner) } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        { provide: UserMsgService, useValue: { onSetErrorMsg: () => undefined, onSetSuccessMsg: () => undefined } },
        { provide: LoggingService, useValue: { error: () => undefined } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    fixture = TestBed.createComponent(StockAreaEditorComponent)
    fixture.componentRef.setInput('area', area('f', ids))
    fixture.componentRef.setInput('countedIds', counted)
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
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
  const one = (id: string) => all(id)[0]
  const names = () => all('stk-area-editor-row').map((r) => r.querySelector('.sae-row__name')!.textContent!.trim())
  const multi = () =>
    fixture.debugElement.query(By.directive(CustomMultiSelectComponent)).componentInstance as CustomMultiSelectComponent
  const comp = () =>
    fixture.componentInstance as unknown as {
      drop(e: CdkDragDrop<unknown>): void
      addPicked(ids: string[]): void
      picked_: { set(v: string[]): void }
    }
  const save = async (): Promise<void> => {
    one('stk-area-editor-save').click()
    await settle()
  }
  const sent = (productIds: string[]) => ({ _id: 'f', name: 'מקרר', productIds, cadence: 'weekly' })

  it('plan 1042: the editor has a maximum width, so a remove button stays near its name', async () => {
    await setup()
    const panel = (fixture.nativeElement as HTMLElement).querySelector('.sae')!
    expect(getComputedStyle(panel).maxInlineSize).not.toBe('none')
  })

  it('offers only the products that are not in the area, and marks one that is in another area', async () => {
    await setup(['a', 'b'])
    expect(
      multi()
        .options()
        .map((o) => o.value)
    ).toEqual(['c', 'd', 'e'])
    expect(multi().options()[2].label).toContain('stk_area_in_many')
    expect(multi().searchable()).toBeTrue()
  })

  it('adds several picks at once to the end, in the order picked, when the multi-select closes', async () => {
    await setup(['a'])
    // The panel opens on the product search, so the list is already open.
    expect(document.activeElement?.classList).toContain('custom-multi-select-search-input')
    const option = (name: string) =>
      Array.from(el().querySelectorAll<HTMLButtonElement>('.custom-select-option')).find((o) =>
        o.textContent!.includes(name)
      )!
    option('שמן').click()
    await settle()
    option('חלב').click()
    await settle()
    expect(names()).toEqual(['אורז'])
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle()
    expect(names()).toEqual(['אורז', 'שמן', 'חלב'])
    await save()
    expect(saveArea).toHaveBeenCalledOnceWith(sent(['a', 'd', 'b']))
  })

  it('takes a product out at once with its remove button', async () => {
    await setup()
    all('stk-area-editor-remove')[1].click()
    await settle()
    expect(names()).toEqual(['אורז', 'קמח'])
    expect(saveArea).not.toHaveBeenCalled()
  })

  it('refuses to remove a product already counted in the open draft', async () => {
    await setup(['a', 'b'], true, ['a'])
    expect(all('stk-area-editor-remove')[0].getAttribute('aria-disabled')).toBe('true')
    all('stk-area-editor-remove')[0].click()
    await settle()
    expect(names()).toEqual(['אורז', 'חלב'])
  })

  it('moves a dragged row from the first place to the third, and saves the order on screen', async () => {
    await setup()
    comp().drop({ previousIndex: 0, currentIndex: 2 } as CdkDragDrop<unknown>)
    await settle()
    expect(names()).toEqual(['חלב', 'קמח', 'אורז'])
    await save()
    expect(saveArea).toHaveBeenCalledOnceWith(sent(['b', 'c', 'a']))
    expect(closed).toHaveBeenCalled()
  })

  it('moves a row up and down with the arrow keys on its grip', async () => {
    await setup()
    const key = async (index: number, name: string): Promise<void> => {
      all('stk-area-editor-grip')[index].dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
      await settle()
    }
    await key(0, 'ArrowDown')
    expect(names()).toEqual(['חלב', 'אורז', 'קמח'])
    await key(2, 'ArrowUp')
    expect(names()).toEqual(['חלב', 'קמח', 'אורז'])
  })

  it('has no up or down buttons', async () => {
    await setup()
    expect(el().querySelector('[data-testid="stk-area-up"], [data-testid="stk-area-down"]')).toBeNull()
  })

  it('sends nothing while nothing changed', async () => {
    await setup()
    expect(one('stk-area-editor-save').getAttribute('aria-disabled')).toBe('true')
    await save()
    expect(saveArea).not.toHaveBeenCalled()
  })

  it('cancel sends nothing; with changes it asks first and stays when refused', async () => {
    await setup()
    one('stk-area-editor-cancel').click()
    await settle()
    expect(confirmOpen).not.toHaveBeenCalled()
    expect(closed).toHaveBeenCalledTimes(1)
    all('stk-area-editor-remove')[0].click()
    await settle()
    one('stk-area-editor-cancel').click()
    await settle()
    expect(confirmOpen).toHaveBeenCalledWith('unsaved_changes_confirm', jasmine.anything())
    expect(closed).toHaveBeenCalledTimes(1)
    confirmOpen.and.resolveTo(true)
    one('stk-area-editor-cancel').click()
    await settle()
    expect(closed).toHaveBeenCalledTimes(2)
    expect(saveArea).not.toHaveBeenCalled()
  })

  it('is not offered to staff', async () => {
    await setup(['a'], false)
    expect(one('stk-area-editor')).toBeUndefined()
  })
})
