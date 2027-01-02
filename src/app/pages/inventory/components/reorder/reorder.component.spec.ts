import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { provideRouter, Router } from '@angular/router'
import { ListChecks, LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import type { Product } from '@models/product.model'
import type { Supplier } from '@models/supplier.model'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'
import { LIVE_DEBOUNCE_MS, routeLiveChange } from '@services/base-entity-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { SupplierPickerComponent } from 'src/app/shared/supplier-picker/supplier-picker.component'
import { ReceivingService } from 'src/app/pages/receiving/receiving.service'
import { StockCountService } from '../../services/stock-count.service'
import { ReorderComponent } from './reorder.component'

const NOW = new Date(2026, 11, 7, 10, 0, 0)

const product = (id: string, name: string, supplierId: string, extra: Partial<Product> = {}): Product =>
  ({
    _id: id,
    nameHebrew: name,
    baseUnit: 'kg',
    sources: [{ supplierId, price: 5 }],
    purchaseOptions: [],
    par: { base: 10 },
    ...extra
  }) as unknown as Product

const supplier = (id: string, name: string, extra: Partial<Supplier> = {}): Supplier =>
  ({
    _id: id,
    nameHebrew: name,
    phone: '0501234567',
    deliveryDays: [],
    minOrderMov: 0,
    leadTimeDays: 0,
    ...extra
  }) as Supplier

import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'

/** Plan 896: the pages load the catalog themselves; here it has arrived. */
const catalog = {
  ensureLoaded: () => Promise.resolve(),
  retryLoad: () => Promise.resolve(),
  loadFailed_: signal(false),
  loadState_: signal('ready')
}

describe('ReorderComponent', () => {
  let fixture: ComponentFixture<ReorderComponent>
  let loadOnHand: jasmine.Spy
  let createOrder: jasmine.Spy
  let updateOrder: jasmine.Spy
  let load: jasmine.Spy
  let loadReceipts: jasmine.Spy
  let openSpy: jasmine.Spy
  let userMsg: jasmine.SpyObj<UserMsgService>
  const products = signal<Product[]>([])
  const suppliers = signal<Supplier[]>([])
  const orders = signal<PurchaseOrder[]>([])
  const failed = signal(false)
  const money = signal(true)
  const counted = (productId: string, baseQuantity: number) => ({ productId, baseQuantity, countedAt: NOW.getTime() })

  async function setup(onHand: unknown[] | 'fail' = [], receipts?: unknown): Promise<void> {
    loadOnHand = jasmine.createSpy('loadOnHand')
    if (onHand === 'fail') loadOnHand.and.rejectWith({ status: 403 })
    else loadOnHand.and.resolveTo(onHand)
    load = jasmine.createSpy('load').and.resolveTo()
    loadReceipts = jasmine.createSpy('loadReceipts')
    if (receipts === 'fail') loadReceipts.and.rejectWith(new Error('down'))
    else loadReceipts.and.resolveTo(receipts ?? { order: {}, receipts: [] })
    createOrder = jasmine.createSpy('create').and.callFake((o: NewPurchaseOrder) => {
      const saved = { ...o, _id: 'po1', updatedAt: 1 } as PurchaseOrder
      orders.update((l) => [...l, saved])
      return Promise.resolve(saved)
    })
    updateOrder = jasmine.createSpy('update').and.callFake((o: PurchaseOrder) => Promise.resolve(o))
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', [
      'onSetSuccessMsg',
      'onSetWarningMsg',
      'onSetErrorMsg'
    ])
    TestBed.configureTestingModule({
      imports: [ReorderComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, ListChecks })],
      providers: [
        provideRouter([]),
        { provide: ProductDataService, useValue: catalog },
        { provide: RecipeDataService, useValue: catalog },
        { provide: DishDataService, useValue: catalog },
        {
          provide: KitchenStateService,
          useValue: {
            products_: products,
            suppliers_: suppliers,
            productsById_: signal(new Map(products().map((p) => [p._id, p]))),
            suppliersById_: signal(new Map(suppliers().map((s) => [s._id, s])))
          }
        },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: ReceivingService, useValue: { loadReceipts } },
        {
          provide: PurchaseOrderDataService,
          useValue: {
            allOrders_: orders,
            loadFailed_: failed,
            load,
            openStockDraft: (id: string) =>
              orders().find((o) => o.source === 'stock' && o.status === 'draft' && o.supplierId === id) ?? null,
            create: createOrder,
            update: updateOrder
          }
        },
        { provide: PermissionService, useValue: { can: () => money() } },
        { provide: LoggingService, useValue: { warn: jasmine.createSpy('warn'), error: jasmine.createSpy('error') } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    })
    spyOn(Router.prototype, 'navigate').and.resolveTo(true)
    fixture = TestBed.createComponent(ReorderComponent)
    fixture.componentInstance['now_'].set(NOW)
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const el = () => fixture.nativeElement as HTMLElement
  const q = (id: string) => el().querySelector<HTMLElement>(`[data-testid="${id}"]`)
  const all = (id: string) => Array.from(el().querySelectorAll<HTMLElement>(`[data-testid="${id}"]`))
  const settle = async () => {
    await fixture.whenStable()
    fixture.detectChanges()
  }
  async function click(id: string, index = 0): Promise<void> {
    all(id)[index].click()
    await settle()
  }

  beforeEach(() => {
    products.set([])
    suppliers.set([])
    orders.set([])
    failed.set(false)
    money.set(true)
    openSpy = spyOn(window, 'open')
  })

  function twoSuppliers(): void {
    products.set([product('p1', 'קמח', 's1'), product('p2', 'שמן', 's2')])
    suppliers.set([supplier('s1', 'ירקות כהן'), supplier('s2', 'שמנים לוי')])
  }

  it('shows one card per supplier with par, on hand, on order and the amount to order', async () => {
    twoSuppliers()
    await setup([counted('p1', 4), counted('p2', 9)])
    expect(all('reorder-card').map((c) => c.querySelector('[data-testid="reorder-card-name"]')?.textContent)).toEqual([
      'ירקות כהן',
      'שמנים לוי'
    ])
    const line = all('reorder-line')[0]
    expect(line.textContent).toContain('reorder_par')
    expect(line.textContent).toContain('reorder_on_hand')
    expect(line.textContent).toContain('reorder_on_order')
    expect(line.querySelector<HTMLInputElement>('[data-testid="reorder-qty"]')?.value).toBe('6')
    expect(all('reorder-line')[1].querySelector<HTMLInputElement>('[data-testid="reorder-qty"]')?.value).toBe('1')
  })

  it('plan 1049: the field fills its wrapper, so the unit stands right beside it', async () => {
    twoSuppliers()
    await setup([counted('p1', 4), counted('p2', 9)])
    const field = q('reorder-qty')!
    const wrapper = field.parentElement!
    expect(wrapper.nextElementSibling?.classList).toContain('c-note')
    expect(Math.abs(wrapper.getBoundingClientRect().width - field.getBoundingClientRect().width)).toBeLessThanOrEqual(1)
  })

  it('plan 1042: a card is a rows group: one titles line, and each line holds its values, box and price', async () => {
    const two = [
      { supplierId: 's1', price: 5 },
      { supplierId: 's2', price: 6 }
    ]
    products.set([product('p1', 'קמח', 's1', { sources: two })])
    suppliers.set([supplier('s1', 'ירקות כהן'), supplier('s2', 'שמנים לוי')])
    await setup([counted('p1', 4)])
    const list = q('reorder-card')!.querySelector('ul.c-rows.c-rows--wide')!
    expect(list.querySelectorAll('.c-rows__head').length).toBe(1)
    expect(list.querySelectorAll('.c-rows__head > span').length).toBe(6)
    const line = q('reorder-line')!
    expect(line.matches('li.c-rows__row')).toBeTrue()
    expect(line.querySelector('.c-rows__name')?.textContent).toBe('קמח')
    for (const id of ['reorder-par', 'reorder-on-hand', 'reorder-on-order', 'reorder-line-price']) {
      expect(line.querySelector(`[data-testid="${id}"]`))
        .withContext(id)
        .not.toBeNull()
    }
    expect(line.querySelector('label[for="reorder-qty-p1"]')?.textContent?.trim()).toBe('reorder_to_order')
    expect(line.querySelector('input#reorder-qty-p1')).not.toBeNull()
    expect(line.querySelector('app-supplier-picker')).not.toBeNull()
    money.set(false)
    await settle()
    const titles = Array.from(q('reorder-card')!.querySelectorAll('.c-rows__head > span'), (e) => e.textContent?.trim())
    expect(titles).toEqual(['product', 'reorder_par', 'reorder_on_hand', 'reorder_on_order', 'reorder_to_order'])
  })

  it('plan 1046: a line with no price has an empty price value: no label beside nothing', async () => {
    products.set([product('p1', 'קמח', 's1', { sources: [{ supplierId: 's1', price: 0 }] })])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([counted('p1', 4)])
    const line = q('reorder-line')!
    expect(line.querySelector('[data-testid="reorder-line-price"]')).toBeNull()
    const value = line.querySelector('.c-rows__values > .c-rows__value:last-child')!
    expect(value.querySelector('.c-rows__label')).toBeNull()
    expect(value.matches(':empty')).toBeTrue()
  })

  it('warns when the card is under the supplier minimum, and sending still works', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן', { minOrderMov: 500 })])
    await setup([counted('p1', 4)])
    expect(q('reorder-minimum')).not.toBeNull()
    await click('reorder-send')
    expect(createOrder).toHaveBeenCalled()
  })

  it('a changed quantity changes the card at once and is what gets saved', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן', { minOrderMov: 500 })])
    await setup([counted('p1', 4)])
    const box = q('reorder-qty') as HTMLInputElement
    box.value = '120'
    box.dispatchEvent(new Event('input'))
    await settle()
    expect(q('reorder-minimum')).toBeNull()
    await click('reorder-save')
    expect(createOrder.calls.mostRecent().args[0].lines[0].buyQty).toBe(120)
  })

  describe('suggested and typed quantity (plan 968)', () => {
    const box = () => q('reorder-qty') as HTMLInputElement
    async function type(value: string): Promise<void> {
      box().value = value
      box().dispatchEvent(new Event('input'))
      await settle()
    }
    function expectSuggested(value: string): void {
      expect(box().value).toBe(value)
      expect(box().classList).toContain('reorder__box--suggested')
      expect(q('reorder-qty-mark')).toBeNull()
    }
    function expectTyped(value: string): void {
      expect(box().value).toBe(value)
      expect(box().classList).not.toContain('reorder__box--suggested')
      expect(all('reorder-qty-mark')).toHaveSize(1)
      expect(q('reorder-qty-mark')?.textContent?.trim()).toBe('reorder_qty_set_by_you')
    }
    async function oneLine(): Promise<void> {
      products.set([product('p1', 'קמח', 's1')])
      suppliers.set([supplier('s1', 'ירקות כהן')])
      await setup([counted('p1', 4)])
    }

    it('shows the suggestion without a mark, then marks a typed number and uses it', async () => {
      await oneLine()
      expectSuggested('6')
      await type('7')
      expectTyped('7')
      expect(q('reorder-line-price')?.textContent).toContain('35.00')
      await click('reorder-save')
      expect(createOrder.calls.mostRecent().args[0].lines[0].buyQty).toBe(7)
    })

    it('counts the suggested number typed by hand as typed', async () => {
      await oneLine()
      await type('6')
      expectTyped('6')
    })

    it('returns to the suggestion when the mark is clicked', async () => {
      await oneLine()
      await type('9')
      await click('reorder-qty-mark')
      expectSuggested('6')
    })

    it('restores the suggested 0 in an emptied box of an uncounted product', async () => {
      products.set([product('p1', 'קמח', 's1')])
      suppliers.set([supplier('s1', 'ירקות כהן')])
      await setup([])
      await type('')
      await click('reorder-qty-mark')
      expectSuggested('0')
    })

    it('drops the mark when another supplier is picked', async () => {
      const sources = [
        { supplierId: 's1', price: 5 },
        { supplierId: 's2', price: 6 }
      ]
      products.set([product('p1', 'קמח', 's1', { sources })])
      suppliers.set([supplier('s1', 'ירקות כהן'), supplier('s2', 'שמנים לוי')])
      await setup([counted('p1', 4)])
      await type('9')
      fixture.debugElement.query(By.directive(SupplierPickerComponent)).componentInstance.picked.emit('s2')
      await settle()
      expectSuggested('6')
    })
  })

  it('saves a card as a stock draft', async () => {
    twoSuppliers()
    await setup([counted('p1', 4)])
    await click('reorder-save')
    const saved: NewPurchaseOrder = createOrder.calls.mostRecent().args[0]
    expect(saved).toEqual(
      jasmine.objectContaining({ source: 'stock', status: 'draft', eventIds: [], supplierId: 's1', sendCount: 0 })
    )
    expect(saved.lines[0]).toEqual(jasmine.objectContaining({ productId: 'p1', buyQty: 6 }))
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('purchase_order_saved')
  })

  it('updates the open stock draft instead of adding a second one', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    orders.set([
      {
        _id: 'old',
        supplierId: 's1',
        source: 'stock',
        status: 'draft',
        eventIds: [],
        lines: [],
        sendCount: 0,
        updatedAt: 1
      } as unknown as PurchaseOrder
    ])
    await setup([counted('p1', 4)])
    await click('reorder-save')
    expect(createOrder).not.toHaveBeenCalled()
    expect(updateOrder.calls.mostRecent().args[0]._id).toBe('old')
  })

  it('send saves first, marks the order sent and opens WhatsApp', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([counted('p1', 4)])
    await click('reorder-send')
    const saved: NewPurchaseOrder = createOrder.calls.mostRecent().args[0]
    expect(saved).toEqual(jasmine.objectContaining({ status: 'sent', sentVia: 'whatsapp', sendCount: 1 }))
    expect(saved.sentLines?.[0].buyQty).toBe(6)
    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(openSpy.calls.mostRecent().args[0]).toContain('https://wa.me/972501234567')
  })

  it('a failed save shows the error and does not open WhatsApp', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([counted('p1', 4)])
    createOrder.and.rejectWith(new Error('down'))
    await click('reorder-send')
    expect(openSpy).not.toHaveBeenCalled()
    expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
    expect((q('reorder-qty') as HTMLInputElement).value).toBe('6')
  })

  it('a refused on-hand read shows the message and a retry, without suggestions', async () => {
    twoSuppliers()
    await setup('fail')
    const error = q('reorder-stock-error')!
    expect(error.tagName).toBe('APP-EMPTY-STATE')
    expect(error.textContent).toContain('reorder_stock_failed')
    expect(q('reorder-empty')).toBeNull()
    expect(q('reorder-covered-empty')).toBeNull()
    loadOnHand.and.resolveTo([counted('p1', 4)])
    error.querySelector('button')!.click()
    await settle()
    expect(q('reorder-stock-error')).toBeNull()
    expect((all('reorder-qty')[0] as HTMLInputElement).value).toBe('6')
  })

  it('plan 987: a failed stock read with no par levels shows the error and no empty state', async () => {
    products.set([product('p1', 'קמח', 's1', { par: undefined })])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup('fail')
    expect(q('reorder-stock-error')).not.toBeNull()
    expect(q('reorder-empty')).toBeNull()
    expect(q('reorder-covered-empty')).toBeNull()
  })

  it('shows the empty state with a link to the par screen when no product has a par', async () => {
    products.set([product('p1', 'קמח', 's1', { par: undefined })])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([])
    expect(q('reorder-empty')?.textContent).toContain('reorder_empty_no_par')
    expect(all('reorder-card')).toHaveSize(0)
  })

  it('shows the next delivery and no order-by line, also for a supplier with a lead time and a cutoff', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן', { leadTimeDays: 2, orderCutoffTime: '14:00' })])
    await setup([counted('p1', 4)])
    expect(q('reorder-next')?.textContent).toContain('reorder_next_delivery_for')
    expect(q('reorder-order-by')).toBeNull()
    expect(q('reorder-card')?.textContent).not.toContain('supplier_terms_order_by')
  })

  it('offers the supplier picker, which lists prices, only to a money role', async () => {
    const two = [
      { supplierId: 's1', price: 5 },
      { supplierId: 's2', price: 6 }
    ]
    products.set([product('p1', 'קמח', 's1', { sources: two })])
    suppliers.set([supplier('s1', 'ירקות כהן'), supplier('s2', 'שמנים לוי')])
    await setup([counted('p1', 4)])
    expect(el().querySelector('app-supplier-picker')).not.toBeNull()
    money.set(false)
    await settle()
    expect(el().querySelector('app-supplier-picker')).toBeNull()
  })

  describe('part-delivered orders and line prices (plan 935)', () => {
    const chicken = () =>
      product('p1', 'חזה עוף', 's1', {
        par: { base: 25 },
        sources: [{ supplierId: 's1', price: 36 }]
      } as Partial<Product>)
    const partly = {
      _id: 'po-partial',
      supplierId: 's1',
      source: 'stock',
      status: 'partially_received',
      eventIds: [],
      lines: [{ productId: 'p1', name: 'חזה עוף', unit: 'kg', buyQty: 8 }],
      updatedAt: 1
    } as unknown as PurchaseOrder

    it('counts only the part still to come and suggests the missing rest (F-072)', async () => {
      products.set([chicken()])
      suppliers.set([supplier('s1', 'ירקות כהן')])
      orders.set([partly])
      await setup([counted('p1', 11.5)], { order: partly, receipts: [{ lines: [{ lineIndex: 0, receivedQty: 5 }] }] })
      expect(loadReceipts).toHaveBeenCalledOnceWith('po-partial')
      expect(q('reorder-on-order')?.querySelector('.c-rows__label')?.textContent).toBe('reorder_on_order')
      expect(q('reorder-on-order')?.textContent).toContain('3')
      expect((q('reorder-qty') as HTMLInputElement).value).toBe('10.5')
      expect(q('reorder-line-price')?.textContent).toContain('378.00')
    })

    it('shows the failed state with a retry when the receipts do not load', async () => {
      products.set([chicken()])
      suppliers.set([supplier('s1', 'ירקות כהן')])
      orders.set([partly])
      await setup([counted('p1', 11.5)], 'fail')
      expect(q('reorder-orders-error')?.tagName).toBe('APP-EMPTY-STATE')
      expect(q('reorder-orders-error')?.textContent).toContain('load_failed')
      expect(q('reorder-orders-error')?.querySelector('button')).not.toBeNull()
      expect(all('reorder-line')).toHaveSize(0)
    })

    it('shows each line price to an owner and none to staff', async () => {
      twoSuppliers()
      await setup([counted('p1', 4), counted('p2', 9)])
      expect(all('reorder-line-price').map((e) => e.textContent?.trim())).toEqual(['₪30.00', '₪5.00'])
      money.set(false)
      await settle()
      expect(all('reorder-line-price')).toHaveSize(0)
    })
  })

  it('plan 1028: staff, who get no prices, can save and send a supplier card, with no ₪ on the page', async () => {
    money.set(false)
    const sources = [{ supplierId: 's1' }, { supplierId: 's2' }] as Product['sources']
    products.set([product('p1', 'קמח', 's1', { sources })])
    suppliers.set([supplier('s1', 'ירקות כהן', { minOrderMov: 500 }), supplier('s2', 'שמנים לוי')])
    await setup([counted('p1', 4)])
    expect(all('reorder-card-name').map((c) => c.textContent)).toEqual(['ירקות כהן'])
    expect(q('reorder-save')).not.toBeNull()
    expect(q('reorder-send')).not.toBeNull()
    expect(el().textContent).not.toContain('₪')
    await click('reorder-send')
    const saved: NewPurchaseOrder = createOrder.calls.mostRecent().args[0]
    expect(saved.supplierId).toBe('s1')
    expect(saved.expectedTotal).toBeUndefined()
    expect(saved.lines[0].expectedPrice).toBeUndefined()
  })

  it('plan 1028: the quantity box has the look of the app fields', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([counted('p1', 4)])
    expect(q('reorder-qty')?.classList).toContain('c-input')
  })

  it('a sent order counts as on order, so the line is no longer asked for', async () => {
    products.set([product('p1', 'קמח', 's1')])
    suppliers.set([supplier('s1', 'ירקות כהן')])
    await setup([counted('p1', 4)])
    await click('reorder-send')
    expect(all('reorder-card')).toHaveSize(0)
    expect(q('reorder-covered')).not.toBeNull()
    expect(q('reorder-covered-title')?.textContent).toBe('reorder_covered_one')
    expect(q('reorder-covered')?.textContent).toContain('reorder_covered_note')
    expect(q('reorder-covered-on-order')?.querySelector('.c-rows__label')?.textContent).toBe('reorder_on_order')
    expect(q('reorder-covered-on-order')?.textContent).toContain('6')
  })

  describe('plan 1037: the stock orders that are on the way', () => {
    const order = (id: string, extra: Partial<PurchaseOrder> = {}): PurchaseOrder =>
      ({
        _id: id,
        supplierId: 's1',
        supplierName: 'ירקות כהן',
        eventIds: [],
        source: 'stock',
        status: 'sent',
        sentAt: NOW.getTime(),
        sendCount: 1,
        lines: [{ productId: 'p1', name: 'קמח', unit: 'kg', buyQty: 6 }],
        ...extra
      }) as unknown as PurchaseOrder

    beforeEach(() => {
      products.set([product('p1', 'קמח', 's1')])
      suppliers.set([supplier('s1', 'ירקות כהן'), supplier('s2', 'שמנים לוי')])
    })

    it('shows a sent order with its supplier and a link to its receiving screen', async () => {
      orders.set([order('po9')])
      await setup([counted('p1', 4)])
      expect(q('reorder-way')).not.toBeNull()
      expect(all('reorder-way-row')).toHaveSize(1)
      expect(q('reorder-way-row')?.textContent).toContain('ירקות כהן')
      expect(q('reorder-way-row')?.textContent).toContain('purchase_order_sent_at')
      expect(q('reorder-way-row')?.textContent).not.toContain('receiving_status_partial')
      expect(q('reorder-way-receive')?.getAttribute('href')).toMatch(/\/receiving\/po9$/)
    })

    it('marks a partly received order and lists the oldest sent first, one without a date last', async () => {
      orders.set([
        order('new', { sentAt: 300 }),
        order('undated', { sentAt: undefined }),
        order('old', { sentAt: 100, supplierId: 's2', status: 'partially_received' })
      ])
      await setup([counted('p1', 4)])
      expect(all('reorder-way-receive').map((a) => a.getAttribute('href')?.split('/').pop())).toEqual([
        'old',
        'new',
        'undated'
      ])
      expect(all('reorder-way-row')[0].textContent).toContain('receiving_status_partial')
      expect(all('reorder-way-row')[0].textContent).toContain('שמנים לוי')
    })

    it('leaves out event orders, drafts and closed orders, and the card with them', async () => {
      orders.set([
        order('event', { source: 'event', eventIds: ['e1'] }),
        order('draft', { status: 'draft' }),
        order('received', { status: 'received' }),
        order('cancelled', { status: 'cancelled' })
      ])
      await setup([counted('p1', 4)])
      expect(q('reorder-way')).toBeNull()
    })

    it('shows when nothing needs ordering and when no product has a target', async () => {
      orders.set([order('po9')])
      await setup([counted('p1', 10)])
      expect(q('reorder-covered-empty')).not.toBeNull()
      expect(q('reorder-way')).not.toBeNull()
      products.set([product('p1', 'קמח', 's1', { par: undefined })])
      await settle()
      expect(q('reorder-empty')).not.toBeNull()
      expect(q('reorder-way')).not.toBeNull()
    })
  })

  describe('a change in another window (plan 1050)', () => {
    const partly = (updatedAt: number): PurchaseOrder =>
      ({
        _id: 'o1',
        supplierId: 's1',
        source: 'stock',
        status: 'partially_received',
        updatedAt,
        lines: [{ productId: 'p1', name: 'קמח', unit: 'kg', buyQty: 6 }]
      }) as unknown as PurchaseOrder
    const receipt = (receivedQty: number) => ({ order: {}, receipts: [{ lines: [{ lineIndex: 0, receivedQty }] }] })
    const page = () =>
      fixture.componentInstance as unknown as {
        remaining_(): ReadonlyMap<string, readonly number[]>
        onHand_(): { baseQuantity: number }[]
        stockState_(): string
        loadStock(): Promise<void>
        ordersState_(): string
        edits_(): Record<string, number>
        editQty(line: { productId: string }, raw: string): void
      }
    /** The first settle runs the effect, the second waits for its read. */
    async function moveTo(updatedAt: number): Promise<void> {
      orders.set([partly(updatedAt)])
      await settle()
      await settle()
    }
    async function notice(entity: string): Promise<void> {
      routeLiveChange(entity, ['x'], 'update')
      await new Promise((r) => setTimeout(r, LIVE_DEBOUNCE_MS + 50))
      await settle()
    }

    it('reads the receipts again when a partly received order moves, once, and keeps the last ones on a failure', async () => {
      twoSuppliers()
      orders.set([partly(1)])
      await setup([counted('p1', 1)], receipt(2))
      expect(loadReceipts).toHaveBeenCalledTimes(1)
      expect(page().remaining_().get('o1')).toEqual([4])
      page().editQty({ productId: 'p1' }, '7')
      loadReceipts.and.resolveTo(receipt(5))
      await moveTo(2)
      expect(loadReceipts).toHaveBeenCalledTimes(2)
      expect(page().remaining_().get('o1')).toEqual([1])
      expect(page().edits_()).toEqual({ p1: 7 })
      loadReceipts.and.rejectWith(new Error('down'))
      await moveTo(3)
      expect(page().remaining_().get('o1')).toEqual([1])
      expect(page().ordersState_()).toBe('ready')
      loadReceipts.and.resolveTo(receipt(6))
      await notice('goodsReceipts')
      expect(page().remaining_().get('o1')).toEqual([0])
    })

    it('a notice that arrives while the stock still loads is read once it is ready', async () => {
      twoSuppliers()
      await setup([counted('p1', 1)])
      let answer: (rows: unknown[]) => void = () => undefined
      loadOnHand.and.callFake(() => new Promise((resolve) => (answer = resolve)))
      loadOnHand.calls.reset()
      const loading = page().loadStock()
      await notice('stockCounts')
      expect(loadOnHand).toHaveBeenCalledTimes(1)
      loadOnHand.and.resolveTo([counted('p1', 5)])
      answer([counted('p1', 1)])
      await loading
      await settle()
      expect(loadOnHand).toHaveBeenCalledTimes(2)
      expect(page().onHand_()[0].baseQuantity).toBe(5)
    })

    it('reads the stock again quietly and keeps the last amounts on a failure', async () => {
      twoSuppliers()
      await setup([counted('p1', 1)])
      loadOnHand.and.resolveTo([counted('p1', 5)])
      await notice('stockCounts')
      expect(page().onHand_()[0].baseQuantity).toBe(5)
      loadOnHand.and.rejectWith(new Error('down'))
      await notice('wasteEntries')
      expect(page().onHand_()[0].baseQuantity).toBe(5)
      expect(page().stockState_()).toBe('ready')
      expect(q('reorder-card')).not.toBeNull()
    })
  })
})
