import { Component, forwardRef, input, model, output, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { NG_VALUE_ACCESSOR } from '@angular/forms'
import { By } from '@angular/platform-browser'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { StockAreaService } from '../stock-area.service'
import { StockAreasDialogComponent } from './stock-areas-dialog.component'

@Component({ selector: 'app-modal-shell', standalone: true, template: '<ng-content />' })
class ShellStub {
  readonly size = input('sm')
  readonly titleKey = input<string | null>(null)
  readonly hasChanges = input(false)
  readonly dismissed = output<void>()
  requestClose(): void {
    this.dismissed.emit()
  }
}

@Component({
  selector: 'app-custom-select',
  standalone: true,
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => SelectStub), multi: true }]
})
class SelectStub {
  readonly options = input<{ value: string; label: string }[]>([])
  readonly compact = input(false)
  writeValue(): void {
    /* no-op */
  }
  registerOnChange(): void {
    /* no-op */
  }
  registerOnTouched(): void {
    /* no-op */
  }
}

@Component({ selector: 'app-search-combobox', standalone: true, template: '' })
class ComboStub {
  readonly options = input<unknown[]>([])
  readonly labelOf = input<(o: unknown) => string>((o) => String(o))
  readonly keyOf = input<((o: unknown) => string | number) | null>(null)
  readonly query = model('')
  readonly open = model(true)
  readonly placeholder = input('')
  readonly listPosition = input('overlay')
  readonly picked = output<{ option: unknown; source: string }>()
  readonly escaped = output<void>()
}

const area = (id: string, name: string, productIds: string[], cadence?: 'weekly' | 'monthly'): StockArea => ({
  _id: id,
  schemaVersion: 2,
  businessId: 'b',
  createdBy: 'u',
  createdAt: Number(id.replace(/\D/g, '')) || 1,
  updatedAt: 1,
  name,
  productIds,
  ...(cadence && { cadence })
})

describe('StockAreasDialogComponent (plan 863)', () => {
  let fixture: ComponentFixture<StockAreasDialogComponent>
  let areas: ReturnType<typeof signal<StockArea[]>>
  let service: { areasSorted_: unknown; saveArea: jasmine.Spy; removeArea: jasmine.Spy }
  let confirm: { open: jasmine.Spy }
  let userMsg: { onSetErrorMsg: jasmine.Spy }
  let closed: number

  const el = (): HTMLElement => fixture.nativeElement
  const all = (id: string): HTMLElement[] => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
  const productNames = (panel = 0): string[] =>
    Array.from(
      el().querySelectorAll('[data-testid="stk-area-panel"]')[panel].querySelectorAll('.sa-product__name')
    ).map((n) => n.textContent!.trim())
  const settle = async (): Promise<void> => {
    await fixture.whenStable()
    fixture.detectChanges()
  }
  const type = async (input: HTMLInputElement, value: string): Promise<void> => {
    input.value = value
    input.dispatchEvent(new Event('input'))
    await settle()
  }

  async function setup(list: StockArea[] = []): Promise<void> {
    areas = signal(list)
    service = {
      areasSorted_: areas,
      saveArea: jasmine.createSpy('saveArea').and.callFake(async (a: object) => a),
      removeArea: jasmine.createSpy('removeArea').and.resolveTo()
    }
    confirm = { open: jasmine.createSpy('open').and.resolveTo(true) }
    userMsg = { onSetErrorMsg: jasmine.createSpy('onSetErrorMsg') }
    TestBed.configureTestingModule({
      imports: [StockAreasDialogComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        { provide: StockAreaService, useValue: service },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal([
              { _id: 'p1', nameHebrew: 'חלב' },
              { _id: 'p2', nameHebrew: 'גבינה' },
              { _id: 'p3', nameHebrew: 'ביצים' }
            ])
          }
        },
        { provide: ConfirmModalService, useValue: confirm },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    TestBed.overrideComponent(StockAreasDialogComponent, {
      remove: { imports: [ModalShellComponent, CustomSelectComponent, SearchComboboxComponent] },
      add: { imports: [ShellStub, SelectStub, ComboStub] }
    })
    fixture = TestBed.createComponent(StockAreasDialogComponent)
    closed = 0
    fixture.componentInstance.closed.subscribe(() => closed++)
    fixture.detectChanges()
    await settle()
  }

  it('shows the empty message before any area exists', async () => {
    await setup()
    expect(all('stk-areas-empty').length).toBe(1)
  })

  it('refuses a name that already exists, with the reason shown, and accepts a new one', async () => {
    await setup([area('a1', 'מקרר', [])])
    const name = all('stk-area-new-name')[0] as HTMLInputElement
    const add = all('stk-area-add')[0]
    await type(name, ' מקרר ')
    expect(add.getAttribute('aria-disabled')).toBe('true')
    await type(name, 'מחסן יבש')
    expect(add.getAttribute('aria-disabled')).not.toBe('true')
    add.click()
    await settle()
    expect(all('stk-area-panel').length).toBe(2)
  })

  it('shows the reason on a repeated name typed into an existing area', async () => {
    await setup([area('a1', 'מקרר', []), area('a2', 'מחסן', [])])
    await type(all('stk-area-name')[1] as HTMLInputElement, 'מקרר')
    expect(all('stk-area-name-taken').length).toBe(2)
    expect(all('stk-areas-save')[0].getAttribute('aria-disabled')).toBe('true')
  })

  it('moving a product up and down changes the order', async () => {
    await setup([area('a1', 'מקרר', ['p1', 'p2', 'p3'])])
    expect(productNames()).toEqual(['חלב', 'גבינה', 'ביצים'])
    all('stk-area-up')[2].click()
    await settle()
    expect(productNames()).toEqual(['חלב', 'ביצים', 'גבינה'])
    all('stk-area-down')[0].click()
    await settle()
    expect(productNames()).toEqual(['ביצים', 'חלב', 'גבינה'])
  })

  it('a product can be in two areas, and the row says so', async () => {
    await setup([area('a1', 'מקרר', ['p1']), area('a2', 'מחסן', [])])
    const combo = (): ComboStub => fixture.debugElement.query(By.directive(ComboStub)).componentInstance as ComboStub
    // p1 is offered to the second area although the first area holds it.
    all('stk-area-add-product')[1].click()
    await settle()
    expect((combo().options() as { id: string }[]).map((o) => o.id)).toContain('p1')
    combo().picked.emit({ option: { id: 'p1', name: 'חלב' }, source: 'pointer' })
    await settle()
    expect(productNames(0)).toEqual(['חלב'])
    expect(productNames(1)).toEqual(['חלב'])
    expect(all('stk-area-in-many').length).toBe(2)
  })

  it('delete asks first: a no removes nothing, a yes removes the area and deletes it on save', async () => {
    await setup([area('a1', 'מקרר', ['p1'])])
    confirm.open.and.resolveTo(false)
    all('stk-area-delete')[0].click()
    await settle()
    expect(confirm.open).toHaveBeenCalledWith('stk_area_delete_confirm')
    expect(all('stk-area-panel').length).toBe(1)
    confirm.open.and.resolveTo(true)
    all('stk-area-delete')[0].click()
    await settle()
    expect(all('stk-area-panel').length).toBe(0)
    expect(service.removeArea).not.toHaveBeenCalled()
    all('stk-areas-save')[0].click()
    await settle()
    expect(service.removeArea).toHaveBeenCalledWith('a1')
    expect(closed).toBe(1)
  })

  it('a rhythm set back to when needed is sent as null; an area without one sends none', async () => {
    await setup([area('a1', 'מקרר', ['p1'], 'weekly'), area('a2', 'מחסן', ['p2'])])
    const dialog = fixture.componentInstance as unknown as { setCadence(key: string, value: string): void }
    dialog.setCadence('a1', 'none')
    await type(all('stk-area-name')[1] as HTMLInputElement, 'מקפיא')
    all('stk-areas-save')[0].click()
    await settle()
    const sent = service.saveArea.calls.allArgs().map((args) => args[0] as { cadence?: string | null })
    expect(sent[0]).toEqual(jasmine.objectContaining({ _id: 'a1', cadence: null }))
    expect('cadence' in sent[1]).toBeFalse()
  })

  it('saves only the changed areas, keeps the dialog open on an error', async () => {
    await setup([area('a1', 'מקרר', ['p1']), area('a2', 'מחסן', ['p2'])])
    await type(all('stk-area-name')[0] as HTMLInputElement, 'מקפיא')
    service.saveArea.and.rejectWith(new Error('boom'))
    all('stk-areas-save')[0].click()
    await settle()
    expect(service.saveArea).toHaveBeenCalledTimes(1)
    expect(service.saveArea.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ _id: 'a1', name: 'מקפיא' }))
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('stk_area_save_failed')
    expect(closed).toBe(0)
  })

  it('save pressed again after a partly failed save does only what is left: no duplicate, no second delete', async () => {
    await setup([area('a1', 'מקרר', ['p1'])])
    // Like the real service: a write updates the stored list and a new area gets its id from the server.
    // The second new area fails once.
    let made = 0
    let failOnce = true
    service.saveArea.and.callFake(async (a: Partial<StockArea>) => {
      if (a.name === 'מקפיא' && failOnce) {
        failOnce = false
        throw new Error('boom')
      }
      const saved = { ...area(a._id ?? `n${++made}`, a.name!, a.productIds!), createdAt: 99 + made }
      areas.update((list) => [...list.filter((x) => x._id !== saved._id), saved])
      return saved
    })
    service.removeArea.and.callFake(async (id: string) => areas.update((list) => list.filter((x) => x._id !== id)))
    all('stk-area-delete')[0].click()
    await settle()
    const name = all('stk-area-new-name')[0] as HTMLInputElement
    await type(name, 'מחסן')
    all('stk-area-add')[0].click()
    await settle()
    await type(name, 'מקפיא')
    all('stk-area-add')[0].click()
    await settle()
    all('stk-areas-save')[0].click()
    await settle()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('stk_area_save_failed')
    expect(closed).toBe(0)
    expect(service.removeArea).toHaveBeenCalledTimes(1)
    expect(service.saveArea).toHaveBeenCalledTimes(2)

    all('stk-areas-save')[0].click()
    await settle()
    expect(closed).toBe(1)
    expect(service.removeArea).toHaveBeenCalledTimes(1)
    expect(service.saveArea).toHaveBeenCalledTimes(3)
    expect(service.saveArea.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ name: 'מקפיא' }))
    expect(
      areas()
        .map((a) => a.name)
        .sort()
    ).toEqual(['מחסן', 'מקפיא'].sort())
  })
})
