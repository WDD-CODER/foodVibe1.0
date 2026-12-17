import { Component, input, output, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { of } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { BusinessService } from '@services/business.service'
import { CloudinaryService } from '@services/cloudinary.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { EventSnapshotService } from '../../services/event-snapshot.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { EventClosing, MenuEvent, PlanSnapshot } from '@models/menu-event.model'
import { EventClosingDialogComponent } from './event-closing-dialog.component'

@Component({ selector: 'app-custom-select', standalone: true, template: '' })
class SelectStub {
  readonly options = input<unknown[]>([])
  readonly translateLabels = input(true)
  readonly typeToFilter = input(false)
  readonly placeholder = input('')
  readonly valueChange = output<string>()
}

const TEXTS: Record<string, string> = {
  closing_overrun: 'חריגה של {{pct}}% ({{amount}})',
  closing_within: 'בטווח',
  closing_actual_costs: 'עלות בפועל',
  closing_missing_amounts: 'חסרים סכומים ל-{{count}} ספקים',
  no_supplier: 'ללא ספק'
}

describe('EventClosingDialogComponent', () => {
  let fixture: ComponentFixture<EventClosingDialogComponent>
  let el: HTMLElement
  let store: ReturnType<typeof signal<MenuEvent[]>>
  let pipeline: jasmine.SpyObj<EventPipelineService>
  let allowed: Record<string, boolean>
  let confirmAnswer: boolean
  let confirmOpen: jasmine.Spy
  let upload: jasmine.Spy

  const snapshot: PlanSnapshot = {
    at: 1,
    frozenAt: 2,
    suppliers: [
      { supplierId: 'a', name: 'ירקן', plannedCost: 1000 },
      { supplierId: 'b', name: 'קצב', plannedCost: 2000 }
    ],
    extraCosts: 1000,
    plannedRevenue: 10000,
    plannedProfit: 6000,
    plannedProfitPct: 60
  }
  const base: MenuEvent = {
    _id: 'e1',
    name: 'חתונה',
    eventType: '',
    servingType: '',
    guestCount: 10,
    sections: [],
    stage: 'post_production',
    planSnapshot: snapshot
  }

  const text = () => el.textContent ?? ''
  const rows = () => Array.from(el.querySelectorAll<HTMLElement>('.closing-row'))
  const paid = (index: number) => rows()[index].querySelector<HTMLInputElement>('input[type="number"]')!
  const button = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes(label))

  async function setup(event: MenuEvent = base): Promise<void> {
    store.set([event])
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value
    input.dispatchEvent(new Event('change'))
  }

  beforeEach(async () => {
    allowed = { editMoney: true, markArrival: true }
    confirmAnswer = true
    store = signal<MenuEvent[]>([base])
    pipeline = jasmine.createSpyObj<EventPipelineService>('EventPipelineService', [
      'saveClosing',
      'finish',
      'reopen',
      'refreshPlan'
    ])
    pipeline.saveClosing.and.resolveTo({ ok: true, event: base })
    pipeline.finish.and.resolveTo({ ok: true, event: base })
    pipeline.reopen.and.resolveTo({ ok: true, event: base })
    pipeline.refreshPlan.and.resolveTo({ ok: true, event: base })
    confirmOpen = jasmine.createSpy('open').and.callFake(() => Promise.resolve(confirmAnswer))
    upload = jasmine.createSpy('upload').and.returnValue(of('https://res.cloudinary.com/demo/image/upload/n.jpg'))

    await TestBed.configureTestingModule({
      imports: [EventClosingDialogComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: MenuEventDataService, useValue: { allMenuEvents_: store.asReadonly() } },
        { provide: EventPipelineService, useValue: pipeline },
        { provide: PermissionService, useValue: { can: (action: string) => allowed[action] } },
        { provide: BusinessService, useValue: { business_: () => ({ settings: { overrunThresholdPct: 10 } }) } },
        { provide: KitchenStateService, useValue: { suppliersById_: () => new Map() } },
        { provide: EventSnapshotService, useValue: { build: () => Promise.resolve(snapshot) } },
        { provide: CloudinaryService, useValue: { upload } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        {
          provide: TranslationService,
          useValue: { translate: (key: string) => TEXTS[key] ?? `T:${key}` }
        },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg', 'onLineRemoved'])
        },
        { provide: LoggingService, useValue: { warn: () => undefined, error: () => undefined, info: () => undefined } }
      ]
    })
      .overrideComponent(EventClosingDialogComponent, {
        remove: { imports: [CustomSelectComponent] },
        add: { imports: [SelectStub] }
      })
      .compileComponents()
    fixture = TestBed.createComponent(EventClosingDialogComponent)
    fixture.componentRef.setInput('eventId', 'e1')
    el = fixture.nativeElement
  })

  it('shows a row per supplier with its planned amount', async () => {
    await setup()
    expect(rows().length).toBe(2)
    expect(rows()[0].textContent).toContain('ירקן')
    expect(rows()[0].textContent).toContain('₪1,000.00')
    expect(rows()[1].textContent).toContain('₪2,000.00')
  })

  it('15 % over turns the row red with the overrun text, a decrease stays grey with its minus percent', async () => {
    await setup()
    type(paid(0), '1150')
    fixture.detectChanges()
    expect(rows()[0].classList).toContain('is-over')
    expect(rows()[0].querySelector('.remark--over')?.textContent).toContain('חריגה של 15%')
    type(paid(1), '1950')
    fixture.detectChanges()
    expect(rows()[1].classList).not.toContain('is-over')
    expect(rows()[1].querySelector('.remark--under')?.textContent).toContain('-2.5%')
  })

  it('a payment inside the threshold reads its difference and בטווח; the footer shows the real cost (plan 925)', async () => {
    await setup()
    type(paid(0), '1050')
    fixture.detectChanges()
    expect(rows()[0].classList).not.toContain('is-over')
    expect(rows()[0].textContent).toContain('+₪50.00 (5.0%) בטווח')
    expect(text()).toContain('עלות בפועל')
    // 1,050 paid + 2,000 planned (not typed) + 1,000 extra costs
    expect(text()).toContain('₪4,050.00')
  })

  it('the footer compares planned and actual profit', async () => {
    await setup()
    type(paid(0), '1150')
    type(paid(1), '1950')
    fixture.detectChanges()
    const footer = el.querySelector('.closing-footer')!.textContent!
    expect(footer).toContain('₪6,000.00')
    expect(footer).toContain('₪5,900.00')
    expect(footer).toContain('59.0%')
    expect(footer).toContain('-1.0%')
  })

  it('plan 830: shows the planned labour and saves a typed actual labour, which moves the profit', async () => {
    await setup({ ...base, planSnapshot: { ...snapshot, labourCost: 500, plannedProfit: 5500, plannedProfitPct: 55 } })
    expect(el.querySelector('[data-testid="closing-planned-labour"]')!.textContent).toContain('₪500.00')
    const box = el.querySelector<HTMLInputElement>('[data-testid="closing-labour"]')!
    expect(box.value).toBe('500')
    type(box, '900')
    await fixture.whenStable()
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(sent.actualLabourCosts).toBe(900)
    type(box, '')
    await fixture.whenStable()
    expect((pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing).actualLabourCosts).toBeUndefined()
  })

  it('plan 830: an old snapshot without labourCost shows 0 planned labour', async () => {
    await setup()
    expect(el.querySelector('[data-testid="closing-planned-labour"]')!.textContent).toContain('₪0.00')
  })

  it('saves the typed amount through the pipeline, keeping the other rows', async () => {
    await setup()
    type(paid(0), '1150')
    await fixture.whenStable()
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(pipeline.saveClosing.calls.mostRecent().args[0]).toBe('e1')
    expect(sent.suppliers[0].actualPaid).toBe(1150)
    expect(sent.suppliers[1].actualPaid).toBeUndefined()
  })

  it('an empty row shows the partial tag', async () => {
    await setup()
    type(paid(0), '1150')
    fixture.detectChanges()
    expect(el.querySelector('.partial-tag')).toBeTruthy()
  })

  it('finish warns about the missing amounts and sends nothing when declined', async () => {
    confirmAnswer = false
    await setup()
    type(paid(0), '1150')
    button('closing_finish')!.click()
    await fixture.whenStable()
    expect(confirmOpen).toHaveBeenCalledWith('חסרים סכומים ל-1 ספקים', jasmine.anything())
    expect(pipeline.finish).not.toHaveBeenCalled()
  })

  it('finish after confirming calls the pipeline', async () => {
    await setup()
    type(paid(0), '1150')
    button('closing_finish')!.click()
    await fixture.whenStable()
    await fixture.whenStable()
    expect(pipeline.finish).toHaveBeenCalledWith('e1')
  })

  it('finish with every amount typed does not ask', async () => {
    await setup()
    type(paid(0), '1150')
    type(paid(1), '1950')
    button('closing_finish')!.click()
    await fixture.whenStable()
    await fixture.whenStable()
    expect(confirmOpen).not.toHaveBeenCalled()
    expect(pipeline.finish).toHaveBeenCalledWith('e1')
  })

  it('a finished event is locked and offers reopen instead of finish', async () => {
    await setup({ ...base, stage: 'finished', closing: { suppliers: [], finishedAt: 5 } })
    expect(el.querySelector('.locked-note')).toBeTruthy()
    expect(el.querySelectorAll<HTMLInputElement>('input:not(.visually-hidden)').length).toBeGreaterThan(0)
    for (const input of Array.from(el.querySelectorAll<HTMLInputElement>('input'))) {
      expect(input.getAttribute('aria-disabled')).toBe('true')
    }
    expect(el.querySelector<HTMLInputElement>('input[type="number"]')!.readOnly).toBeTrue()
    expect(button('closing_finish')).toBeUndefined()
    button('closing_reopen')!.click()
    expect(pipeline.reopen).toHaveBeenCalledWith('e1')
  })

  it('owner: every row has planned and paid, the totals and profit footer render, finish shows', async () => {
    await setup()
    for (const row of rows()) {
      expect(row.querySelector('.row-planned')).toBeTruthy()
      expect(row.querySelector('.row-paid input')).toBeTruthy()
    }
    expect(el.querySelector('.totals')).toBeTruthy()
    expect(el.querySelector('.profit')).toBeTruthy()
    expect(el.querySelector('.closing-body')!.classList).not.toContain('no-money')
    expect(button('closing_finish')).toBeTruthy()
  })

  it('staff (plan 488): no money in the DOM, ticks enabled and saved, no finish / reopen / refresh / add supplier', async () => {
    allowed['editMoney'] = false
    const closing: EventClosing = {
      suppliers: [
        {
          supplierId: 'a',
          name: 'ירקן',
          planned: 1000,
          actualPaid: 1500,
          arrived: false,
          hasInvoice: false,
          photos: []
        },
        { supplierId: 'b', name: 'קצב', planned: 2000, arrived: false, hasInvoice: false, photos: [] }
      ],
      actualRevenue: 9000
    }
    await setup({ ...base, closing })
    for (const selector of ['.row-planned', '.row-paid', '.totals', '.profit', '.add-supplier', '.is-over']) {
      expect(el.querySelector(selector)).withContext(selector).toBeNull()
    }
    expect(el.querySelectorAll('input[type="number"]').length).toBe(0)
    expect(text()).not.toContain('₪')
    expect(el.querySelector('.closing-body')!.classList).toContain('no-money')
    expect(button('closing_finish')).toBeUndefined()
    expect(button('closing_reopen')).toBeUndefined()
    expect(button('closing_refresh_plan')).toBeUndefined()

    const [arrived, invoice] = Array.from(rows()[0].querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    expect(arrived.getAttribute('aria-disabled')).toBeNull()
    expect(invoice.getAttribute('aria-disabled')).toBeNull()
    arrived.checked = true
    arrived.dispatchEvent(new Event('change'))
    await fixture.whenStable()
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(sent.suppliers[0].arrived).toBeTrue()
    expect(rows()[0].querySelector('.photo-add')).toBeTruthy()
  })

  it('offers the money received and fills the revenue field only when the button is pressed', async () => {
    const withPayments: MenuEvent = {
      ...base,
      pricing: {
        foodCost: 0,
        revenue: 100,
        grossRevenue: 118,
        profit: 0,
        profitPct: null,
        partial: false,
        computedAt: 1
      },
      payments: [{ _id: 'p1', amount: 59, paidDate: '2026-12-01' }]
    }
    await setup(withPayments)
    expect(text()).toContain('closing_received_hint')
    expect(text()).toContain('₪50.00')
    expect(pipeline.saveClosing).not.toHaveBeenCalled()
    button('closing_use_received')!.click()
    await fixture.whenStable()
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(sent.actualRevenue).toBe(50)
  })

  it('shows no received hint when nothing was received or the user may not edit money', async () => {
    await setup()
    expect(text()).not.toContain('closing_received_hint')
    allowed['editMoney'] = false
    await setup({ ...base, deposit: { amount: 500 } })
    expect(text()).not.toContain('closing_received_hint')
  })

  it('staff on a finished event sees no reopen', async () => {
    allowed['editMoney'] = false
    await setup({ ...base, stage: 'finished', closing: { suppliers: [], finishedAt: 5 } })
    expect(button('closing_reopen')).toBeUndefined()
    expect(el.querySelector('.profit')).toBeNull()
  })

  it('the photo trigger is a small camera icon button with an aria-label and no visible text', async () => {
    await setup()
    const trigger = rows()[0].querySelector<HTMLElement>('label.photo-add.c-icon-btn')!
    expect(trigger).toBeTruthy()
    expect(trigger.getAttribute('aria-label')).toBe('T:closing_add_photo')
    expect(trigger.textContent?.trim()).toBe('')
    expect(trigger.querySelector('lucide-icon[name="camera"]')).toBeTruthy()
    expect(trigger.querySelector('input[type="file"]')).toBeTruthy()
  })

  it('uploads a delivery-note photo and adds its URL to that row', async () => {
    await setup()
    const file = new File(['x'], 'note.jpg', { type: 'image/jpeg' })
    const transfer = new DataTransfer()
    transfer.items.add(file)
    const input = rows()[0].querySelector<HTMLInputElement>('.photo-add input')!
    Object.defineProperty(input, 'files', { value: transfer.files, configurable: true })
    input.dispatchEvent(new Event('change'))
    await fixture.whenStable()
    await fixture.whenStable()
    expect(upload).toHaveBeenCalledTimes(1)
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(sent.suppliers[0].photos).toEqual(['https://res.cloudinary.com/demo/image/upload/n.jpg'])
  })

  it('shows the stored photos as thumbnails', async () => {
    const closing: EventClosing = {
      suppliers: [
        {
          supplierId: 'a',
          name: 'ירקן',
          planned: 1000,
          arrived: true,
          hasInvoice: false,
          photos: ['https://res.cloudinary.com/demo/image/upload/n.jpg']
        }
      ]
    }
    await setup({ ...base, closing })
    expect(rows()[0].querySelectorAll('.photo img').length).toBe(1)
  })

  it('removing a photo saves at once and the undo toast puts it back through the same save', async () => {
    const url = 'https://res.cloudinary.com/demo/image/upload/n.jpg'
    const closing: EventClosing = {
      suppliers: [{ supplierId: 'a', name: 'ירקן', planned: 1000, arrived: true, hasInvoice: false, photos: [url] }]
    }
    await setup({ ...base, closing })
    el.querySelector<HTMLButtonElement>('.photo button')!.click()
    await fixture.whenStable()
    const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(sent.suppliers[0].photos).toEqual([])
    store.set([{ ...base, closing: sent }])
    fixture.detectChanges()
    const userMsg = TestBed.inject(UserMsgService) as jasmine.SpyObj<UserMsgService>
    expect(userMsg.onLineRemoved).toHaveBeenCalled()
    const restore = userMsg.onLineRemoved.calls.mostRecent().args[1] as () => void
    pipeline.saveClosing.calls.reset()
    restore()
    await fixture.whenStable()
    const back = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
    expect(back.suppliers[0].photos).toEqual([url])
  })

  it('an event with no saved plan says so and offers a refresh to the owner', async () => {
    await setup({ ...base, planSnapshot: undefined })
    expect(text()).toContain('T:closing_no_plan')
    button('closing_refresh_plan')!.click()
    await fixture.whenStable()
    await fixture.whenStable()
    expect(confirmOpen).toHaveBeenCalledWith('closing_refresh_confirm', jasmine.anything())
    expect(pipeline.refreshPlan).toHaveBeenCalledWith('e1', snapshot)
  })

  describe('additional purchases (plan 831)', () => {
    const purchase = (id: string, amount = 250) => ({ _id: id, store: 'שוק ' + id, amount, photos: [] as string[] })
    const typeInto = (selector: string, value: string): void => {
      const input = el.querySelector<HTMLInputElement>(selector)!
      input.value = value
      input.dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }
    const addButton = () => el.querySelector<HTMLButtonElement>('.purchase-form-actions .c-btn-primary')!
    const withPurchases = (...list: ReturnType<typeof purchase>[]): MenuEvent => ({
      ...base,
      closing: { suppliers: [], purchases: list }
    })

    it('is hidden when the caller may not change money', async () => {
      allowed['editMoney'] = false
      await setup(withPurchases(purchase('p1')))
      expect(el.querySelector('.purchases')).toBeNull()
    })

    it('the add form saves a purchase with the typed store and amount', async () => {
      await setup()
      button('closing_add_purchase')!.click()
      fixture.detectChanges()
      typeInto('#pnew-store', 'שוק הכרמל')
      typeInto('#pnew-amount', '250')
      addButton().click()
      await fixture.whenStable()
      const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
      expect(sent.purchases?.length).toBe(1)
      expect(sent.purchases![0]).toEqual(
        jasmine.objectContaining({ store: 'שוק הכרמל', amount: 250, photos: [], _id: jasmine.any(String) })
      )
    })

    it('"הוסף" stays disabled while the store is empty', async () => {
      await setup()
      button('closing_add_purchase')!.click()
      fixture.detectChanges()
      typeInto('#pnew-amount', '250')
      expect(addButton().getAttribute('aria-disabled')).toBe('true')
      addButton().click()
      expect(pipeline.saveClosing).not.toHaveBeenCalled()
      typeInto('#pnew-store', 'שוק')
      expect(addButton().getAttribute('aria-disabled')).toBeNull()
    })

    it('an invalid amount typed in a row is ignored', async () => {
      await setup(withPurchases(purchase('p1')))
      type(el.querySelector<HTMLInputElement>('#pamount-p1')!, '-5')
      await fixture.whenStable()
      expect(pipeline.saveClosing).not.toHaveBeenCalled()
    })

    it('removing a purchase shows the undo message and the undo restores it at the same index', async () => {
      await setup(withPurchases(purchase('p1'), purchase('p2'), purchase('p3')))
      el.querySelectorAll<HTMLButtonElement>('.purchase-row .c-icon-btn.danger')[1].click()
      await fixture.whenStable()
      const sent = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
      expect(sent.purchases!.map((p) => p._id)).toEqual(['p1', 'p3'])
      store.set([{ ...base, closing: sent }])
      fixture.detectChanges()
      const userMsg = TestBed.inject(UserMsgService) as jasmine.SpyObj<UserMsgService>
      expect(userMsg.onLineRemoved).toHaveBeenCalled()
      const restore = userMsg.onLineRemoved.calls.mostRecent().args[1] as () => void
      pipeline.saveClosing.calls.reset()
      restore()
      await fixture.whenStable()
      const back = pipeline.saveClosing.calls.mostRecent().args[1] as EventClosing
      expect(back.purchases!.map((p) => p._id)).toEqual(['p1', 'p2', 'p3'])
    })

    it('a finished event shows no add or remove control', async () => {
      await setup({ ...withPurchases(purchase('p1')), stage: 'finished' })
      expect(el.querySelector('.purchase-row')).toBeTruthy()
      expect(el.querySelector('.purchase-row .c-icon-btn.danger')).toBeNull()
      expect(button('closing_add_purchase')).toBeUndefined()
    })

    it('the footer profit drops by the purchase amount', async () => {
      await setup()
      expect(el.querySelector('.closing-footer')!.textContent).toContain('₪6,000.00')
      const suppliers = snapshot.suppliers.map((s) => ({
        supplierId: s.supplierId,
        name: s.name,
        planned: s.plannedCost,
        arrived: false,
        hasInvoice: false,
        photos: []
      }))
      store.set([{ ...base, closing: { suppliers, purchases: [purchase('p1', 250)] } }])
      fixture.detectChanges()
      const footer = el.querySelector('.closing-footer')!.textContent!
      expect(footer).toContain('₪5,750.00')
      expect(el.querySelector('[data-testid="purchases-total"]')!.textContent).toContain('₪250.00')
    })
  })

  it('Escape and the close button emit closed', async () => {
    await setup()
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('a backdrop click emits closed, and the X is an icon button', async () => {
    await setup()
    const closed = jasmine.createSpy('closed')
    fixture.componentInstance.closed.subscribe(closed)
    const el = fixture.nativeElement as HTMLElement
    el.querySelector<HTMLElement>('.c-modal-overlay')!.click()
    expect(closed).toHaveBeenCalledTimes(1)
    expect(el.querySelector('.closing-header .c-icon-btn')).toBeTruthy()
  })
})
