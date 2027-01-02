import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { LIVE_DEBOUNCE_MS, routeLiveChange } from '@services/base-entity-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import type { PurchaseOrder } from '@schemas/entities/purchase-order.schema'
import type { GoodsReceipt } from '@schemas/entities/goods-receipt.schema'
import { ReceivingPage } from './receiving.page'
import { ReceivingService, type OrderReceipts } from './receiving.service'

@Component({
  selector: 'app-page-header',
  standalone: true,
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class PageHeaderStub {
  readonly titleKey = input<string | null>(null)
  readonly backLink = input<string | null>(null)
}

const TEXTS: Record<string, string> = {
  receiving_summary: '{ok} תקין · {short} חסר · {damaged} פגום',
  receiving_bad_number: 'יש להקליד מספר תקין בכל שורה'
}

function makeOrder(status: PurchaseOrder['status'] = 'sent'): PurchaseOrder {
  return {
    _id: 'o1',
    schemaVersion: 2,
    businessId: 'b',
    createdBy: 'me',
    createdAt: 1,
    updatedAt: 2,
    supplierId: 's1',
    supplierName: 'ספק',
    eventIds: ['e1'],
    source: 'event',
    status,
    sendCount: 1,
    lines: [
      { productId: 'p1', name: 'עגבניות', unit: 'kg', buyQty: 10, expectedPrice: 100 },
      { productId: null, name: 'שונות', unit: 'יח', buyQty: 4 },
      { productId: 'p2', name: 'ביצים', unit: 'יח', buyQty: 30 }
    ]
  }
}

describe('ReceivingPage (plan 846)', () => {
  let fixture: ComponentFixture<ReceivingPage>
  let owner: boolean
  let data: OrderReceipts
  let saveReceipt: jasmine.Spy
  let loadReceipts: jasmine.Spy
  let warn: jasmine.Spy
  let confirmOpen: jasmine.Spy
  let navigateByUrl: jasmine.Spy
  const save = () => (fixture.componentInstance as unknown as { save(): Promise<void> }).save()

  const el = (): HTMLElement => fixture.nativeElement as HTMLElement
  const input = (id: string): HTMLInputElement => el().querySelector(`[data-testid="${id}"]`) as HTMLInputElement

  async function create(): Promise<void> {
    saveReceipt = jasmine
      .createSpy('saveReceipt')
      .and.resolveTo({ receipt: {} as GoodsReceipt, status: 'partially_received' })
    loadReceipts = jasmine.createSpy('loadReceipts').and.callFake(() => Promise.resolve(data))
    warn = jasmine.createSpy('onSetWarningMsg')
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => TEXTS[k ?? ''] ?? k ?? '')
    TestBed.configureTestingModule({
      imports: [ReceivingPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ orderId: 'o1' }) } } },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: ConfirmModalService, useValue: { open: confirmOpen } },
        {
          provide: ReceivingService,
          useValue: {
            loadReceipts,
            saveReceipt,
            markCreditReceived: () => Promise.resolve({})
          }
        },
        { provide: PermissionService, useValue: { isOwner_: signal(owner) } },
        { provide: KitchenStateService, useValue: { suppliers_: signal([{ _id: 's1', phone: '0521234567' }]) } },
        { provide: BusinessService, useValue: { business_: signal({ name: 'המסעדה' }) } },
        { provide: TranslationService, useValue: translation },
        {
          provide: UserMsgService,
          useValue: {
            ...jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg']),
            onSetWarningMsg: warn
          }
        }
      ]
    })
    TestBed.overrideComponent(ReceivingPage, {
      remove: { imports: [PageHeaderComponent] },
      add: { imports: [PageHeaderStub] }
    })
    fixture = TestBed.createComponent(ReceivingPage)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  beforeEach(() => {
    confirmOpen = jasmine.createSpy('open').and.resolveTo(true)
    navigateByUrl = jasmine.createSpy('navigateByUrl').and.resolveTo(true)
    owner = true
    data = { order: makeOrder(), receipts: [] }
  })

  it('starts with the remaining amount on every line', async () => {
    await create()
    expect(input('rc-received-0').value).toBe('10')
    expect(input('rc-received-1').value).toBe('4')
    expect(input('rc-received-2').value).toBe('30')
    expect(el().querySelector('[data-testid="rc-summary"]')?.textContent?.trim()).toBe('3 תקין · 0 חסר · 0 פגום')
  })

  it('plan 1042: the status chip sits beside the name and a line has a maximum width', async () => {
    await create()
    const el = fixture.nativeElement as HTMLElement
    // Chrome may report flex-start under another name, so compare with what it says for a flex-start element.
    const probe = document.body.appendChild(document.createElement('div'))
    probe.style.justifyContent = 'flex-start'
    const start = getComputedStyle(probe).justifyContent
    probe.remove()
    expect(getComputedStyle(el.querySelector('.rc-line-head')!).justifyContent).toBe(start)
    expect(getComputedStyle(el.querySelector('.rc-line')!).maxInlineSize).not.toBe('none')
  })

  it('earlier receipts lower what is still expected and a finished line shows no field', async () => {
    data = {
      order: makeOrder('partially_received'),
      receipts: [
        {
          lines: [
            { lineIndex: 0, receivedQty: 4 },
            { lineIndex: 1, receivedQty: 4 }
          ]
        } as unknown as GoodsReceipt
      ]
    }
    await create()
    expect(input('rc-received-0').value).toBe('6')
    expect(input('rc-received-1')).toBeNull()
    expect(el().querySelector('[data-testid="rc-line-1"]')?.textContent).toContain('receiving_received_full')
  })

  it('the summary counts change at once when a typed amount changes', async () => {
    await create()
    const typed = input('rc-received-0')
    typed.value = '5'
    typed.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="rc-summary"]')?.textContent?.trim()).toBe('2 תקין · 1 חסר · 0 פגום')
    typed.value = '0'
    typed.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="rc-summary"]')?.textContent?.trim()).toBe('2 תקין · 1 חסר · 0 פגום')
  })

  it('blocks saving while an amount is not a number and sends nothing', async () => {
    await create()
    const typed = input('rc-received-1')
    typed.value = 'abc'
    typed.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    await (fixture.componentInstance as unknown as { save(): Promise<void> }).save()
    expect(saveReceipt).not.toHaveBeenCalled()
    expect((fixture.componentInstance as unknown as { saveWhy_(): string | null }).saveWhy_()).toBe(
      'יש להקליד מספר תקין בכל שורה'
    )
  })

  it('saves only the changed amounts as typed', async () => {
    await create()
    const typed = input('rc-received-0')
    typed.value = '0'
    typed.dispatchEvent(new Event('input'))
    fixture.detectChanges()
    await (fixture.componentInstance as unknown as { save(): Promise<void> }).save()
    const body = saveReceipt.calls.mostRecent().args[0]
    expect(body.orderId).toBe('o1')
    expect(body.lines[0]).toEqual({ lineIndex: 0, receivedQty: 0 })
    expect(body.lines.length).toBe(3)
  })

  it('draws the price fields for the owner and not for staff', async () => {
    await create()
    expect(input('rc-paid-0')).not.toBeNull()
    TestBed.resetTestingModule()
    owner = false
    await create()
    expect(input('rc-paid-0')).toBeNull()
    expect(el().textContent).not.toContain('receiving_expected_price')
  })

  describe('credit request button (plan 857)', () => {
    const receipt = (over: Partial<GoodsReceipt>, line: Partial<GoodsReceipt['lines'][number]>): GoodsReceipt =>
      ({
        _id: 'r1',
        receivedAt: Date.UTC(2026, 11, 2),
        receivedBy: 'me',
        closedOrder: false,
        lines: [
          {
            lineIndex: 0,
            name: 'עגבניות',
            unit: 'kg',
            orderedQty: 10,
            receivedQty: 10,
            rejectedQty: 0,
            outcome: 'ok',
            ...line
          }
        ],
        ...over
      }) as unknown as GoodsReceipt
    const button = (): HTMLElement | null => el().querySelector('[data-testid="rc-credit-request"]')

    it('shows for a damaged line, a closed shortage and a higher paid price', async () => {
      for (const r of [
        receipt({}, { rejectedQty: 1, receivedQty: 9, expectedPrice: 5 }),
        receipt({ closedOrder: true }, { receivedQty: 6, expectedPrice: 5 }),
        receipt({}, { expectedPrice: 5, paidPrice: 6 })
      ]) {
        TestBed.resetTestingModule()
        data = { order: makeOrder(), receipts: [r] }
        await create()
        expect(button()).not.toBeNull()
      }
    })

    it('plan 923: names the Israel delivery day in the credit reference', async () => {
      await create()
      const page = fixture.componentInstance as unknown as { creditReference(r: GoodsReceipt): unknown }
      const late = receipt({ receivedAt: Date.parse('2026-12-16T22:30:00Z') }, {})
      expect(page.creditReference(late)).toEqual({ kind: 'delivery', date: '2026-12-17' })
    })

    it('opens the popup', async () => {
      data = { order: makeOrder(), receipts: [receipt({}, { rejectedQty: 1, receivedQty: 9, expectedPrice: 5 })] }
      await create()
      button()!.click()
      fixture.detectChanges()
      expect(el().querySelector('app-credit-request-dialog')).not.toBeNull()
    })

    it('is not shown for a plain receipt, after the credit was received, or for staff', async () => {
      data = { order: makeOrder(), receipts: [receipt({}, { expectedPrice: 5, paidPrice: 5 })] }
      await create()
      expect(button()).toBeNull()
      TestBed.resetTestingModule()
      data = {
        order: makeOrder(),
        receipts: [receipt({ creditStatus: 'received' }, { rejectedQty: 1, receivedQty: 9, expectedPrice: 5 })]
      }
      await create()
      expect(button()).toBeNull()
      TestBed.resetTestingModule()
      owner = false
      data = { order: makeOrder(), receipts: [receipt({}, { rejectedQty: 1, receivedQty: 9 })] }
      await create()
      expect(button()).toBeNull()
    })
  })

  describe('credit and units per line (plan 935, F-042)', () => {
    type Typing = {
      setRejected(i: number, v: string): void
      setReceived(i: number, v: string): void
      closeOrder_: { set(v: boolean): void }
    }
    const order = (): PurchaseOrder => ({
      ...makeOrder('sent'),
      lines: [
        { productId: 'p1', name: 'מלפפונים', unit: 'kg', buyQty: 3, expectedPrice: 18 },
        { productId: 'p2', name: 'בזיליקום', unit: 'kg', buyQty: 0.5, expectedPrice: 40 }
      ]
    })
    const text = (id: string): string => el().querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? ''

    beforeEach(() => {
      TEXTS['receiving_line_credit'] = 'זיכוי'
      TEXTS['kg'] = 'ק"ג'
      TEXTS['receiving_received_with_rejects'] = 'התקבל, חלק נפסל'
    })
    afterEach(() => {
      delete TEXTS['receiving_line_credit']
      delete TEXTS['kg']
      delete TEXTS['receiving_received_with_rejects']
    })

    it('shows each line its own credit, keeps the form total and writes the unit in Hebrew', async () => {
      data = { order: order(), receipts: [] }
      await create()
      const typing = fixture.componentInstance as unknown as Typing
      typing.setRejected(0, '1')
      typing.setReceived(1, '0.3')
      typing.closeOrder_.set(true)
      fixture.detectChanges()
      expect(text('rc-line-credit-0')).toBe('זיכוי: ₪6.00')
      expect(text('rc-line-credit-1')).toBe('זיכוי: ₪16.00')
      expect(text('rc-credit-preview')).toContain('₪22.00')
      expect(el().textContent).toContain('3 ק"ג')
      expect(el().textContent).not.toContain('kg')
    })

    it('shows a cook no credit', async () => {
      owner = false
      data = { order: order(), receipts: [] }
      await create()
      const typing = fixture.componentInstance as unknown as Typing
      typing.setRejected(0, '1')
      typing.closeOrder_.set(true)
      fixture.detectChanges()
      expect(el().querySelector('[data-testid="rc-line-credit-0"]')).toBeNull()
      expect(el().querySelector('[data-testid="rc-credit-preview"]')).toBeNull()
    })

    it('does not say received in full on a line whose goods were damaged, and lists the earlier credit per line', async () => {
      data = {
        order: { ...order(), status: 'received' },
        receipts: [
          {
            _id: 'r1',
            receivedAt: Date.UTC(2026, 11, 2),
            receivedBy: 'me',
            closedOrder: true,
            lines: [
              {
                lineIndex: 0,
                name: 'מלפפונים',
                unit: 'kg',
                orderedQty: 3,
                receivedQty: 3,
                rejectedQty: 1,
                expectedPrice: 6,
                outcome: 'damaged'
              },
              {
                lineIndex: 1,
                name: 'בזיליקום',
                unit: 'kg',
                orderedQty: 0.5,
                receivedQty: 0.5,
                rejectedQty: 0,
                expectedPrice: 80,
                outcome: 'ok'
              }
            ]
          } as unknown as GoodsReceipt
        ]
      }
      await create()
      expect(text('rc-line-0')).toContain('התקבל, חלק נפסל')
      expect(text('rc-line-0')).not.toContain('receiving_received_full')
      expect(text('rc-line-1')).toContain('receiving_received_full')
      expect(el().querySelectorAll('[data-testid="rc-receipt-line-credit"]').length).toBe(1)
      expect(text('rc-receipt-line-credit')).toContain('₪6.00')
    })
  })

  describe('plan 1037: a receipt is asked about, and leads back to where the order came from', () => {
    const backLink = () =>
      (fixture.debugElement.query(By.directive(PageHeaderStub)).componentInstance as PageHeaderStub).backLink()
    const stockOrder = (): PurchaseOrder => ({ ...makeOrder(), source: 'stock', eventIds: [] })

    it('a stock order goes back to the reorder screen, after saving and on cancel', async () => {
      data = { order: stockOrder(), receipts: [] }
      await create()
      expect(backLink()).toBe('/inventory/reorder')
      await save()
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/inventory/reorder')
      ;(fixture.componentInstance as unknown as { cancel(): void }).cancel()
      expect(navigateByUrl.calls.mostRecent().args).toEqual(['/inventory/reorder'])
    })

    it('an event order still goes back to its event', async () => {
      await create()
      expect(backLink()).toBe('/menu-intelligence/e1')
      await save()
      expect(navigateByUrl).toHaveBeenCalledOnceWith('/menu-intelligence/e1')
    })

    it('asks before saving; a no sends nothing and keeps what was typed', async () => {
      confirmOpen.and.resolveTo(false)
      await create()
      const box = input('rc-received-0')
      box.value = '7'
      box.dispatchEvent(new Event('input'))
      fixture.detectChanges()
      await save()
      fixture.detectChanges()
      expect(confirmOpen).toHaveBeenCalledOnceWith('receiving_save_confirm', { saveLabel: 'receiving_save' })
      expect(saveReceipt).not.toHaveBeenCalled()
      expect(navigateByUrl).not.toHaveBeenCalled()
      expect(input('rc-received-0').value).toBe('7')
    })

    it('a yes sends the receipt once', async () => {
      await create()
      await save()
      expect(saveReceipt).toHaveBeenCalledTimes(1)
    })
  })

  it('a finished order shows no form', async () => {
    data = { order: makeOrder('received'), receipts: [] }
    await create()
    expect(input('rc-received-0')).toBeNull()
    expect(el().querySelector('[data-testid="rc-save"]')).toBeNull()
  })

  describe('the same order changes in another window (plan 1050)', () => {
    const page = () =>
      fixture.componentInstance as unknown as {
        hasRealChanges(): boolean
        note_: { (): string; set(v: string): void }
        toggleProblem(i: number): void
        markCredit(r: GoodsReceipt): Promise<void>
        loadState_(): string
        load(): Promise<void>
      }
    const got = (id: string, lineIndex: number, receivedQty: number, over: object = {}): GoodsReceipt =>
      ({
        _id: id,
        receivedAt: 1,
        receivedBy: 'x',
        lines: [{ lineIndex, receivedQty, rejectedQty: 0 }],
        ...over
      }) as never
    const moved = (over: Partial<PurchaseOrder> = {}, receipts = [got('r1', 2, 10)]): OrderReceipts => ({
      order: { ...makeOrder('partially_received'), updatedAt: 3, ...over },
      receipts
    })
    const settle = async () => {
      await fixture.whenStable()
      fixture.detectChanges()
    }
    async function notice(ids = ['o1'], entity = 'purchaseOrders'): Promise<void> {
      routeLiveChange(entity, ids, 'update')
      await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
      await settle()
    }
    function type(id: string, value: string): void {
      input(id).value = value
      input(id).dispatchEvent(new Event('input'))
      fixture.detectChanges()
    }

    it('nothing typed: the new amounts come in with no message', async () => {
      await create()
      data = moved()
      await notice()
      expect(input('rc-received-2').value).toBe('20')
      expect(warn).not.toHaveBeenCalled()
      expect(page().hasRealChanges()).toBeFalse()
    })

    it('something typed: it stays, the other lines follow, and a message says so', async () => {
      await create()
      type('rc-received-0', '3')
      page().note_.set('הערה')
      data = moved({}, [got('r1', 0, 2), got('r2', 2, 10)])
      await notice()
      expect(input('rc-received-0').value).toBe('3')
      expect(input('rc-received-2').value).toBe('20')
      expect(page().note_()).toBe('הערה')
      expect(warn).toHaveBeenCalledOnceWith('receiving_changed_elsewhere')
      expect(page().hasRealChanges()).toBeTrue()
      type('rc-received-0', '8')
      page().note_.set('')
      expect(page().hasRealChanges()).toBeFalse()
    })

    it('an open problem panel alone stays open and is not typing', async () => {
      await create()
      page().toggleProblem(2)
      fixture.detectChanges()
      data = moved()
      await notice()
      expect(input('rc-received-2').value).toBe('20')
      expect(input('rc-rejected-2')).not.toBeNull()
      expect(warn).not.toHaveBeenCalled()
    })

    it('a line that became another product starts fresh', async () => {
      await create()
      type('rc-received-0', '3')
      const lines = makeOrder().lines.map((l, i) => (i === 0 ? { ...l, productId: 'p9', name: 'בצל', buyQty: 5 } : l))
      data = moved({ lines }, [])
      await notice()
      expect(input('rc-received-0').value).toBe('5')
      expect(warn).toHaveBeenCalledOnceWith('receiving_changed_elsewhere')
    })

    it('an order closed elsewhere clears the form and says so', async () => {
      await create()
      type('rc-received-0', '3')
      data = moved({ status: 'received' })
      await notice()
      expect(input('rc-received-0')).toBeNull()
      expect(page().hasRealChanges()).toBeFalse()
      expect(warn).toHaveBeenCalledOnceWith('receiving_closed_elsewhere')
    })

    it('other orders are not read; a credit mark of an own receipt is silent', async () => {
      data = { order: makeOrder(), receipts: [got('r1', 2, 10)] }
      await create()
      type('rc-received-0', '3')
      loadReceipts.calls.reset()
      await notice(['o2'])
      await notice(['r9'], 'goodsReceipts')
      expect(loadReceipts).not.toHaveBeenCalled()
      data = { order: makeOrder(), receipts: [got('r1', 2, 10, { creditStatus: 'received' })] }
      await notice(['r1'], 'goodsReceipts')
      expect(loadReceipts).toHaveBeenCalledTimes(1)
      expect(warn).not.toHaveBeenCalled()
      expect(input('rc-received-0').value).toBe('3')
    })

    it('a failed read keeps the page as it is', async () => {
      await create()
      type('rc-received-0', '3')
      loadReceipts.and.rejectWith(new Error('down'))
      await notice()
      expect(input('rc-received-0').value).toBe('3')
      expect(page().loadState_()).toBe('ready')
    })

    it('a notice that arrives while the page still loads is read once the page is ready', async () => {
      await create()
      let answer: (d: OrderReceipts) => void = () => undefined
      loadReceipts.and.callFake(() => new Promise<OrderReceipts>((resolve) => (answer = resolve)))
      loadReceipts.calls.reset()
      const loading = page().load()
      await notice(['r1'], 'goodsReceipts')
      expect(loadReceipts).toHaveBeenCalledTimes(1)
      loadReceipts.and.resolveTo(moved())
      answer(data)
      await loading
      await settle()
      expect(loadReceipts).toHaveBeenCalledTimes(2)
      expect(input('rc-received-2').value).toBe('20')
    })

    it('a notice during a save that fails is handled after it', async () => {
      await create()
      type('rc-received-0', '3')
      let refuse: (e: Error) => void = () => undefined
      saveReceipt.and.callFake(() => new Promise((_, reject) => (refuse = reject)))
      const saving = save()
      await new Promise((r) => setTimeout(r))
      data = moved()
      loadReceipts.calls.reset()
      routeLiveChange('purchaseOrders', ['o1'], 'update')
      await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
      expect(loadReceipts).not.toHaveBeenCalled()
      refuse(new Error('409'))
      await saving
      await settle()
      expect(loadReceipts).toHaveBeenCalledTimes(1)
      expect(input('rc-received-2').value).toBe('20')
      expect(input('rc-received-0').value).toBe('3')
    })

    it('an order that changed just before the save, with no notice yet, is not sent', async () => {
      await create()
      type('rc-received-0', '3')
      data = moved()
      await save()
      await settle()
      expect(saveReceipt).not.toHaveBeenCalled()
      expect(navigateByUrl).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledOnceWith('receiving_changed_elsewhere')
      expect(input('rc-received-0').value).toBe('3')
      expect(input('rc-received-2').value).toBe('20')
      await save()
      expect(saveReceipt).toHaveBeenCalledTimes(1)
    })

    it('an order that changed while the save question was open is not sent', async () => {
      await create()
      let answer: (yes: boolean) => void = () => undefined
      confirmOpen.and.callFake(() => new Promise<boolean>((resolve) => (answer = resolve)))
      const saving = save()
      data = moved()
      await notice()
      answer(true)
      await saving
      expect(saveReceipt).not.toHaveBeenCalled()
      expect(navigateByUrl).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledOnceWith('receiving_changed_elsewhere')
      confirmOpen.and.resolveTo(true)
      await save()
      expect(saveReceipt.calls.mostRecent().args[0].lines[2]).toEqual({ lineIndex: 2, receivedQty: 20 })
    })
  })
})
