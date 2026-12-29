import { signal, type WritableSignal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { MessageCircle, Send, Undo2 } from 'lucide-angular'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import { computeEventPlan } from 'src/app/core/engine/event-plan.engine'
import { FIXTURE_SUPPLIERS, buildFixtureInput, makeEvent } from 'src/app/core/engine/testing/event-plan.fixture'
import type { EventPlan } from 'src/app/core/engine/event-plan.types'
import type { Supplier } from '@models/supplier.model'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { BusinessService } from '@services/business.service'
import { UserService } from '@services/user.service'
import { ProductDataService } from '@services/product-data.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import type { MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import { makeProduct, makeRecipe, makeInput, productIng } from 'src/app/core/engine/testing/event-plan.fixture'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import type { EntityLoadState } from '@services/base-entity-data.service'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'
import { orderLinesFromCard, sentLinesOf } from 'src/app/core/utils/purchase-orders.util'
import type { SupplierOrderCard } from 'src/app/core/utils/supplier-orders.util'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import { LoggingService } from '@services/logging.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { SupplierOrdersComponent } from './supplier-orders.component'

const RLM = '\u200F'
const TEXTS: Record<string, string> = {
  no_supplier: 'ללא ספק',
  order_msg_title: 'הזמנה – {business}',
  order_msg_event: 'לאירוע: {event}',
  order_msg_thanks: 'תודה!',
  unit_short_unit: "יח'",
  kg: 'ק"ג',
  supplier_orders_copied: 'הועתק – הדבק ב-WhatsApp',
  supplier_orders_invalid_phone: 'מספר לא תקין – הועתק להדבקה',
  purchase_order_sent_at: 'נשלחה ב-{date}',
  supplier_terms_day: 'יום {d}',
  supplier_terms_next_delivery: 'אספקה הבאה: {when}',
  supplier_terms_order_by: 'להזמין עד: {when}',
  supplier_terms_order_by_time: 'להזמין עד: {when} בשעה {time}',
  supplier_terms_below_min: 'מתחת למינימום הזמנה ({min}) — חסרים {gap} להשלמה',
  supplier_terms_min_unknown: 'מינימום הזמנה {min} — אי אפשר לבדוק',
  supplier_terms_summary_next: 'ההזמנה הקרובה לשליחה: {supplier} עד {when}',
  supplier_terms_summary_late: '{n} ספקים — כבר מאוחר',
  stock_offset_line: 'need {need} · have {have} · order {order}',
  stock_offset_taken: 'taken {qty}: {events}'
}

describe('SupplierOrdersComponent', () => {
  let fixture: ComponentFixture<SupplierOrdersComponent>
  let component: SupplierOrdersComponent
  let plan: EventPlan
  let suppliers: Supplier[]
  let userMsg: jasmine.SpyObj<UserMsgService>
  let writeText: jasmine.Spy
  let openSpy: jasmine.Spy
  let storedEvents: MenuEvent[]
  let updateMenuEvent: jasmine.Spy
  let isOwner: boolean
  let isStaff: boolean
  let extraProducts: Product[]
  let orderList: WritableSignal<PurchaseOrder[]>
  let orderState: WritableSignal<EntityLoadState>
  let createOrder: jasmine.Spy
  let updateOrder: jasmine.Spy
  let emailOrder: jasmine.Spy
  let clock = 10
  let loadOnHand: jasmine.Spy
  let logWarn: jasmine.Spy
  const sharePrev = Object.getOwnPropertyDescriptor(Navigator.prototype, 'share')

  const veg = (): Supplier => suppliers[1]
  const message = (business = 'מטבח בדיקה'): string =>
    `${RLM}הזמנה – ${business}\n${RLM}לאירוע: אירוע בדיקה · 20.11.2026\n\n` +
    `${RLM}עגבנייה – 18.75 ק"ג (2 ארגז)\n${RLM}שמן זית – 1.6 ק"ג\n\n${RLM}תודה!`

  function setShare(fn: unknown): void {
    Object.defineProperty(navigator, 'share', { value: fn, configurable: true, writable: true })
  }

  function create(): void {
    const input = buildFixtureInput()
    const planService = jasmine.createSpyObj<EventPlanService>('EventPlanService', ['planFor'])
    planService.planFor.and.callFake(() => plan)
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => TEXTS[k ?? ''] ?? k ?? '')
    TestBed.configureTestingModule({
      imports: [
        SupplierOrdersComponent,
        LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, MessageCircle, Send, Undo2 })
      ],
      providers: [
        { provide: EventPlanService, useValue: planService },
        {
          provide: KitchenStateService,
          useValue: {
            productsById_: signal(new Map([...input.products, ...extraProducts].map((p) => [p._id, p]))),
            suppliersById_: signal(new Map(suppliers.map((s) => [s._id, s])))
          }
        },
        { provide: TranslationService, useValue: translation },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        { provide: MenuEventDataService, useValue: { allMenuEvents_: signal(storedEvents), updateMenuEvent } },
        { provide: PermissionService, useValue: { can: () => isOwner, isStaff_: () => isStaff } },
        {
          provide: PurchaseOrderDataService,
          useValue: {
            loadState_: orderState,
            load: () => Promise.resolve(),
            ordersForEvent: (id: string) =>
              orderList()
                .filter((o) => o.eventIds.includes(id))
                .sort((a, b) => b.updatedAt - a.updatedAt),
            create: createOrder,
            update: updateOrder,
            emailOrder
          }
        },
        { provide: StockCountService, useValue: { loadOnHand } },
        { provide: LoggingService, useValue: { warn: logWarn } },
        { provide: UserMsgService, useValue: userMsg },
        { provide: BusinessService, useValue: { business_: signal({ name: 'מטבח בדיקה' }) } },
        { provide: UserService, useValue: { user_: signal({ name: 'שם האדם' }) } }
      ]
    })
    fixture = TestBed.createComponent(SupplierOrdersComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('event', makeEvent([]))
    fixture.detectChanges()
  }

  function click(selector: string, index = 0): void {
    const el = fixture.debugElement.queryAll(By.css(selector))[index].nativeElement as HTMLElement
    el.click()
  }

  beforeEach(() => {
    loadOnHand = jasmine.createSpy('loadOnHand').and.resolveTo([])
    logWarn = jasmine.createSpy('warn')
    storedEvents = []
    isOwner = true
    isStaff = false
    extraProducts = []
    updateMenuEvent = jasmine.createSpy('updateMenuEvent').and.callFake((e: MenuEvent) => Promise.resolve(e))
    orderList = signal<PurchaseOrder[]>([])
    orderState = signal<EntityLoadState>('ready')
    createOrder = jasmine.createSpy('createOrder').and.callFake((o: NewPurchaseOrder) => {
      const saved = {
        ...o,
        _id: 'po-' + clock,
        schemaVersion: 2,
        businessId: 'b',
        createdBy: 'me',
        createdAt: clock,
        updatedAt: ++clock
      } as PurchaseOrder
      orderList.update((list) => [...list, saved])
      return Promise.resolve(saved)
    })
    updateOrder = jasmine.createSpy('updateOrder').and.callFake((o: PurchaseOrder) => {
      const saved = { ...o, updatedAt: ++clock }
      orderList.update((list) => list.map((x) => (x._id === saved._id ? saved : x)))
      return Promise.resolve(saved)
    })
    // Plan 855: the server marks the order sent; the stub does the same on the list.
    emailOrder = jasmine.createSpy('emailOrder').and.callFake((id: string) => {
      const found = orderList().find((x) => x._id === id) as PurchaseOrder
      const sent = {
        ...found,
        status: 'sent',
        sentVia: 'email',
        sentAt: 5,
        sendCount: found.sendCount + 1
      } as PurchaseOrder
      orderList.update((list) => list.map((x) => (x._id === id ? sent : x)))
      return Promise.resolve({ kind: 'sent', order: sent, sentTo: 'orders@example.com' })
    })
    plan = computeEventPlan(buildFixtureInput())
    suppliers = FIXTURE_SUPPLIERS.map((s) => ({ ...s }))
    userMsg = jasmine.createSpyObj<UserMsgService>('UserMsgService', [
      'onSetSuccessMsg',
      'onSetWarningMsg',
      'onSetErrorMsg'
    ])
    writeText = jasmine.createSpy('writeText').and.resolveTo()
    spyOnProperty(navigator, 'clipboard', 'get').and.returnValue({ writeText } as unknown as Clipboard)
    openSpy = spyOn(window, 'open').and.returnValue(null)
    setShare(undefined)
  })

  afterEach(() => {
    if (sharePrev) Object.defineProperty(Navigator.prototype, 'share', sharePrev)
    delete (navigator as unknown as Record<string, unknown>)['share']
  })

  it('shows one card per supplier plus "no supplier", and WhatsApp only on the supplier', () => {
    create()
    const names = fixture.debugElement.queryAll(By.css('.so-card-name')).map((e) => e.nativeElement.textContent.trim())
    expect(names).toEqual(['ירקן', 'ללא ספק'])
    expect(fixture.debugElement.queryAll(By.css('.c-btn-primary')).length).toBe(1)
  })

  it('puts the partial badge only on the card that holds the unpriced lemon (plan 444)', () => {
    create()
    const badges = fixture.debugElement.queryAll(By.css('.so-card app-partial-cost-badge'))
    expect(badges.length).toBe(2)
    const chips = fixture.debugElement.queryAll(By.css('.so-card .partial-chip'))
    expect(chips.length).toBe(1)
    const cardMissing = component['cardMissing_']()
    expect(cardMissing[0]).toEqual([])
    expect(cardMissing[1].map((m) => m.name)).toEqual(['לימון'])
  })

  it('opens WhatsApp on a valid mobile number with the encoded message', async () => {
    create()
    await component['send'](component['orders_']().cards[0])
    expect(openSpy).toHaveBeenCalledWith(
      'https://wa.me/972527654321?text=' + encodeURIComponent(message()),
      '_blank',
      'noopener'
    )
  })

  it('uses the share sheet when the supplier has no phone', async () => {
    suppliers[1] = { ...veg(), phone: '' }
    const share = jasmine.createSpy('share').and.resolveTo()
    setShare(share)
    create()
    await component['send'](component['orders_']().cards[0])
    expect(share).toHaveBeenCalledOnceWith({ text: message() })
    expect(openSpy).not.toHaveBeenCalled()
  })

  it('copies and says so when there is no phone and no share sheet', async () => {
    suppliers[1] = { ...veg(), phone: '' }
    create()
    await component['send'](component['orders_']().cards[0])
    expect(writeText).toHaveBeenCalledWith(message())
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('הועתק – הדבק ב-WhatsApp')
  })

  it('copies and warns when the phone is not a mobile number', async () => {
    suppliers[1] = { ...veg(), phone: '03-1234567' }
    create()
    await component['send'](component['orders_']().cards[0])
    expect(openSpy).not.toHaveBeenCalled()
    expect(writeText).toHaveBeenCalledWith(message())
    expect(userMsg.onSetWarningMsg).toHaveBeenCalledWith('מספר לא תקין – הועתק להדבקה')
  })

  it('shows the message in a textarea when the clipboard refuses', async () => {
    writeText.and.rejectWith(new Error('blocked'))
    create()
    click('.so-actions .c-btn-ghost', 0)
    await fixture.whenStable()
    fixture.detectChanges()
    const area = fixture.debugElement.query(By.css('textarea.so-manual-text')).nativeElement as HTMLTextAreaElement
    expect(area.value).toBe(message())
    expect(userMsg.onSetSuccessMsg).not.toHaveBeenCalled()
  })

  it('copies every supplier with "copy all"', async () => {
    create()
    // Plan 836: the first ghost button of the header is "קניות בעצמי"; "copy all" is the second.
    click('.so-header .c-btn-ghost', 1)
    await fixture.whenStable()
    const text = writeText.calls.mostRecent().args[0] as string
    expect(text.indexOf('ירקן')).toBeGreaterThan(-1)
    expect(text.indexOf('ירקן')).toBeLessThan(text.indexOf('ללא ספק'))
    expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('הועתק – הדבק ב-WhatsApp')
  })

  it('shows "supplier_orders_nothing" and no cards for an empty plan', () => {
    plan = { ...plan, rawLines: [] }
    create()
    expect(fixture.debugElement.queryAll(By.css('.so-card')).length).toBe(0)
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('supplier_orders_nothing')
  })

  describe('supplier terms (plan 847)', () => {
    const text = (selector: string): string[] =>
      fixture.debugElement.queryAll(By.css(selector)).map((e) => (e.nativeElement.textContent as string).trim())

    it('warns with the missing amount when the card is below the supplier minimum', () => {
      suppliers[1] = { ...veg(), minOrderMov: 100000, deliveryDays: [], leadTimeDays: 0 }
      create()
      const total = component['orders_']().cards[0].total
      const gap = component['money'](100000 - total)
      const warn = text('.so-card:nth-of-type(1) .so-terms-min')
      expect(warn.length).toBe(1)
      expect(warn[0]).toContain('מתחת למינימום הזמנה')
      expect(warn[0]).toContain(gap)
    })

    it('shows no minimum warning when the card reaches the minimum', () => {
      suppliers[1] = { ...veg(), minOrderMov: 1, deliveryDays: [], leadTimeDays: 0 }
      create()
      expect(text('.so-terms-min')).toEqual([])
    })

    it('shows no schedule line for a supplier with no terms and none on the no-supplier card', () => {
      suppliers[1] = { ...veg(), minOrderMov: 0, deliveryDays: [], leadTimeDays: 0 }
      create()
      expect(fixture.debugElement.queryAll(By.css('.so-terms')).length).toBe(0)
      expect(component['cardTerms_']()[1].nextText).toBe('')
      expect(component['termsSummary_']()).toEqual({ next: '', late: '' })
    })

    it('shows the next delivery and no order-by line for a far event, and no hint on the no-supplier card', () => {
      suppliers[1] = { ...veg(), minOrderMov: 0, deliveryDays: [], leadTimeDays: 2 }
      create()
      component['now_'].set(new Date(2026, 10, 1, 9, 0))
      fixture.detectChanges()
      const rows = text('.so-card:nth-of-type(1) .so-terms-row')
      expect(rows[0]).toContain('אספקה הבאה')
      expect(component['cardTerms_']()[0].nextText).toContain('03.11.2026')
      expect(text('.so-card:nth-of-type(1)')[0]).not.toContain('להזמין עד')
      expect(component['cardTerms_']()[1].schedule).toBeNull()
      expect(component['termsSummary_']().next).toContain('ירקן')
    })

    it('shows the late chip and counts late suppliers when the event is too close', () => {
      suppliers[1] = { ...veg(), minOrderMov: 0, deliveryDays: [], leadTimeDays: 5 }
      create()
      component['now_'].set(new Date(2026, 10, 18, 9, 0))
      fixture.detectChanges()
      expect(text('.so-terms-late').length).toBe(1)
      expect(text('.so-card:nth-of-type(1) .so-terms-row')[0]).toContain('אספקה הבאה')
      expect(text('.so-terms-late')[0]).toContain('supplier_terms_late')
      expect(text('.so-card:nth-of-type(1)')[0]).not.toContain('להזמין עד')
      expect(component['termsSummary_']().late).toContain('1')
    })
  })

  it('emits close on Escape and on a backdrop click', () => {
    create()
    const spy = jasmine.createSpy('close')
    component.close.subscribe(spy)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(spy).toHaveBeenCalledTimes(1)
    click('.c-modal-overlay')
    expect(spy).toHaveBeenCalledTimes(2)
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="dialog"]')).toBeTruthy()
  })

  describe('cheaper elsewhere and per-event move (plan 536)', () => {
    const onion = makeProduct({
      _id: 'onion',
      nameHebrew: 'בצל',
      baseUnit: 'kg',
      sources: [
        { supplierId: 'david', price: 4, addedAt: 0 },
        { supplierId: 'shuk', price: 6, addedAt: 0 }
      ]
    })
    const soup = makeRecipe({
      _id: 'soup',
      nameHebrew: 'מרק',
      recipeType: 'dish',
      ingredients: [{ ...productIng('onion', 2, 'kg', 'בצל'), supplierId: 'shuk' }]
    })

    function createWithOnion(moves?: MenuEvent['supplierMoves'], withId = true): void {
      suppliers = [
        { _id: 'david', nameHebrew: 'דוד' } as unknown as Supplier,
        { _id: 'shuk', nameHebrew: 'שוק' } as unknown as Supplier
      ]
      extraProducts = [onion]
      const base = {
        ...makeEvent([{ recipeId: 'soup', derivedPortions: 1 }]),
        ...(moves ? { supplierMoves: moves } : {})
      }
      const event: MenuEvent = withId ? base : { ...base, _id: '' }
      storedEvents = withId ? [event] : []
      plan = computeEventPlan(makeInput(event, [onion], [soup]))
      create()
      fixture.componentRef.setInput('event', event)
      fixture.detectChanges()
    }
    const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? ''
    const buttons = (): HTMLButtonElement[] => Array.from(fixture.nativeElement.querySelectorAll('.so-move-btn'))

    it('shows the hint and the move button on the dearer supplier card', () => {
      createWithOnion()
      expect(text()).toContain('cheaper_at_supplier')
      expect(buttons().length).toBe(1)
      expect(buttons()[0].getAttribute('aria-disabled')).toBeNull()
    })

    it('a click saves the stored event with the move added', async () => {
      createWithOnion()
      buttons()[0].click()
      await fixture.whenStable()
      expect(updateMenuEvent).toHaveBeenCalledTimes(1)
      const saved = updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
      expect(saved.supplierMoves).toEqual([{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }])
    })

    it('a move of a line that also holds an unpicked amount moves both, and undo brings both back', async () => {
      const salad = makeRecipe({
        _id: 'salad',
        nameHebrew: 'סלט',
        recipeType: 'dish',
        ingredients: [productIng('onion', 1, 'kg', 'בצל')]
      })
      const items = ['soup', 'salad'].map((recipeId) => ({ recipeId, derivedPortions: 1 }))
      const crates = {
        ...onion,
        purchaseOptions: [{ unitSymbol: 'ארגז', conversionRate: 10, uom: 'kg', supplierIds: ['shuk'] }]
      } as Product
      const planWith = (moves: MenuEvent['supplierMoves']): EventPlan =>
        computeEventPlan(makeInput({ ...makeEvent(items), supplierMoves: moves }, [crates], [soup, salad]))
      createWithOnion()
      const sheet = component as unknown as {
        moveLine(line: unknown, hint: { supplierId: string }): Promise<void>
        undoMove(line: unknown): Promise<void>
      }
      const [joined, ...rest] = planWith([]).rawLines
      expect([rest.length, joined.supplierId, joined.buyQty]).toEqual([0, 'shuk', 3])
      await sheet.moveLine(joined, { supplierId: 'david' })
      const saved = (updateMenuEvent.calls.mostRecent().args[0] as MenuEvent).supplierMoves
      const after = planWith(saved).rawLines
      expect(after.map((l) => [l.supplierId, l.buyQty, l.movedFrom])).toEqual([['david', 3, 'shuk']])
      storedEvents[0].supplierMoves = saved
      await sheet.undoMove(after[0])
      expect((updateMenuEvent.calls.mostRecent().args[0] as MenuEvent).supplierMoves).toEqual([])
    })

    it('a moved line shows where it came from and the undo button removes the move', async () => {
      createWithOnion([{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }])
      expect(text()).toContain('supplier_moved_from')
      expect(text()).not.toContain('cheaper_at_supplier')
      buttons()[0].click()
      await fixture.whenStable()
      expect((updateMenuEvent.calls.mostRecent().args[0] as MenuEvent).supplierMoves).toEqual([])
    })

    it('without money rights the hint stays but there is no move or undo button', () => {
      isOwner = false
      createWithOnion()
      expect(text()).toContain('cheaper_at_supplier')
      expect(buttons().length).toBe(0)
    })

    it('plan 917: staff get items and quantities, save and mark-sent, and no total, saving hint or price', async () => {
      isOwner = false
      isStaff = true
      createWithOnion()
      expect(text()).toContain('בצל')
      expect(text()).not.toContain('cheaper_at_supplier')
      expect(text()).not.toContain('supplier_orders_est_total')
      expect(text()).not.toContain('supplier_orders_can_save')
      expect(text()).not.toContain('₪')
      expect(fixture.nativeElement.querySelector('.so-total')).toBeNull()
      expect(fixture.nativeElement.querySelector('.so-saving')).toBeNull()
      expect(fixture.nativeElement.querySelector('app-supplier-picker')).toBeNull()
      expect(fixture.nativeElement.querySelector('.so-line-qty')?.textContent).toContain('2')
      expect(fixture.nativeElement.querySelector('.so-order-save')).not.toBeNull()
      click('.so-order-save')
      await fixture.whenStable()
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('.so-order-mark-sent')).not.toBeNull()
    })

    it('plan 1028: staff, who get no prices, see each product under its supplier, with no ₪', () => {
      isOwner = false
      isStaff = true
      const hidden = {
        ...onion,
        sources: onion.sources.map(({ price: _price, ...rest }) => rest as (typeof onion.sources)[number])
      }
      suppliers = [
        { _id: 'david', nameHebrew: 'דוד', minOrderMov: 500 } as unknown as Supplier,
        { _id: 'shuk', nameHebrew: 'שוק' } as unknown as Supplier
      ]
      extraProducts = [hidden]
      const salad = makeRecipe({
        _id: 'salad',
        nameHebrew: 'סלט',
        recipeType: 'dish',
        ingredients: [productIng('onion', 1, 'kg', 'בצל')]
      })
      plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'salad', derivedPortions: 1 }]), [hidden], [salad]))
      create()
      expect(fixture.nativeElement.querySelector('.so-card-name')?.textContent).toContain('דוד')
      expect(text()).not.toContain('no_supplier')
      expect(text()).not.toContain('supplier_terms_min')
      expect(text()).not.toContain('₪')
      expect(fixture.nativeElement.querySelector('.so-order-save')).not.toBeNull()
    })

    it('plan 917: the owner keeps the total and the saving hint', () => {
      createWithOnion()
      expect(fixture.nativeElement.querySelector('.so-total')).not.toBeNull()
      expect(text()).toContain('cheaper_at_supplier')
      expect(fixture.nativeElement.querySelector('.so-saving')).not.toBeNull()
    })

    it('the button is disabled while the event is not saved', () => {
      createWithOnion(undefined, false)
      expect(buttons()[0].getAttribute('aria-disabled')).toBe('true')
      buttons()[0].click()
      expect(updateMenuEvent).not.toHaveBeenCalled()
    })

    it('choosing no supplier drops the stored choice; no average entry is written (plan 815)', async () => {
      createWithOnion([{ productId: 'onion', fromSupplierId: 'average', toSupplierId: 'shuk' }])
      const picker = component as unknown as { choosePrice(line: unknown, id: string | null): Promise<void> }
      await picker.choosePrice(plan.rawLines[0], null)
      const saved = updateMenuEvent.calls.mostRecent().args[0] as MenuEvent
      expect(saved.supplierMoves).toEqual([])
    })

    it('a save error shows save_failed and writes nothing else', async () => {
      updateMenuEvent = jasmine.createSpy('updateMenuEvent').and.rejectWith(new Error('x'))
      createWithOnion()
      buttons()[0].click()
      await fixture.whenStable()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
      expect(buttons().length).toBe(1)
    })
  })

  describe('saved orders (plan 845)', () => {
    const EVENT_ID = makeEvent([])._id as string
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement
    const first = (): SupplierOrderCard => component['orders_']().cards[0]

    function createSaved(): void {
      storedEvents = [makeEvent([])]
      create()
    }

    function sentOrder(sentLines: PurchaseOrder['sentLines']): PurchaseOrder {
      const card = first()
      return {
        _id: 'po-sent',
        schemaVersion: 2,
        businessId: 'b',
        createdBy: 'me',
        createdAt: 1,
        updatedAt: 2,
        supplierId: card.supplierId as string,
        supplierName: card.name,
        eventIds: [EVENT_ID],
        source: 'event',
        status: 'sent',
        lines: orderLinesFromCard(card),
        sentAt: new Date(2026, 10, 1, 9, 5).getTime(),
        sentVia: 'whatsapp',
        sentLines,
        sendCount: 1
      }
    }

    it('save as draft creates a draft order for the event and supplier and shows the chip', async () => {
      createSaved()
      click('.so-order-save')
      await fixture.whenStable()
      fixture.detectChanges()
      expect(createOrder).toHaveBeenCalledTimes(1)
      const body = createOrder.calls.mostRecent().args[0] as NewPurchaseOrder
      expect(body).toEqual(
        jasmine.objectContaining({
          supplierId: veg()._id,
          eventIds: [EVENT_ID],
          status: 'draft',
          sendCount: 0,
          source: 'event'
        })
      )
      expect(body.lines).toEqual(orderLinesFromCard(first()))
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('purchase_order_saved')
      expect(el().querySelector('.so-order-status')?.textContent?.trim()).toBe('purchase_order_status_draft')
      expect(el().querySelector('.so-order-mark-sent')).toBeTruthy()

      // A second save updates the same order, never a second one.
      click('.so-order-save')
      await fixture.whenStable()
      expect(createOrder).toHaveBeenCalledTimes(1)
      expect(updateOrder).toHaveBeenCalledTimes(1)
    })

    it('send marks the order sent and saves the snapshot before WhatsApp opens', async () => {
      createSaved()
      createOrder.and.callFake((o: NewPurchaseOrder) => {
        expect(openSpy).not.toHaveBeenCalled()
        const saved = {
          ...o,
          _id: 'po-1',
          schemaVersion: 2,
          businessId: 'b',
          createdBy: 'me',
          createdAt: 1,
          updatedAt: 5
        } as PurchaseOrder
        orderList.set([saved])
        return Promise.resolve(saved)
      })
      await component['send'](first())
      fixture.detectChanges()
      const body = createOrder.calls.mostRecent().args[0] as NewPurchaseOrder
      expect(body).toEqual(jasmine.objectContaining({ status: 'sent', sentVia: 'whatsapp', sendCount: 1 }))
      expect(body.sentLines).toEqual(sentLinesOf(orderLinesFromCard(first())))
      expect(typeof body.sentAt).toBe('number')
      expect(openSpy).toHaveBeenCalledWith(
        'https://wa.me/972527654321?text=' + encodeURIComponent(message()),
        '_blank',
        'noopener'
      )
      expect(el().querySelector('.so-order-status')?.textContent?.trim()).toBe('purchase_order_status_sent')
      expect(el().querySelector('.so-order-sent-at')).toBeTruthy()
      expect(el().querySelector('.so-order-changed')).toBeNull()
    })

    it('a send that ends in a copy saves a draft and does not mark it sent', async () => {
      suppliers[1] = { ...veg(), phone: '' }
      createSaved()
      await component['send'](first())
      fixture.detectChanges()
      expect(writeText).toHaveBeenCalled()
      expect((createOrder.calls.mostRecent().args[0] as NewPurchaseOrder).status).toBe('draft')
      click('.so-order-mark-sent')
      await fixture.whenStable()
      const marked = updateOrder.calls.mostRecent().args[0] as PurchaseOrder
      expect(marked).toEqual(jasmine.objectContaining({ status: 'sent', sendCount: 1 }))
      expect(marked.sentVia).toBeUndefined()
    })

    it('unsaved event cannot save', async () => {
      create()
      const save = el().querySelector('.so-order-save') as HTMLElement
      expect(save.getAttribute('aria-disabled')).toBe('true')
      save.click()
      await component['send'](first())
      expect(createOrder).not.toHaveBeenCalled()
      expect(updateOrder).not.toHaveBeenCalled()
      expect(openSpy).toHaveBeenCalled()
    })

    it('changed badge and update send', async () => {
      createSaved()
      const lines = sentLinesOf(orderLinesFromCard(first()))
      const tomato = lines[0]
      orderList.set([
        sentOrder([
          { ...tomato, buyQty: tomato.buyQty - 5 },
          ...lines.slice(1),
          { productId: 'gone', name: 'בזיליקום', unit: 'kg', buyQty: 1 }
        ])
      ])
      fixture.detectChanges()
      expect(el().querySelector('.so-order-changed')?.textContent?.trim()).toBe('purchase_order_changed')
      expect(el().querySelector('.so-order-changed')?.getAttribute('aria-disabled')).toBeNull()
      expect(el().querySelectorAll('.so-order-changes li').length).toBe(2)
      expect(el().querySelector('.so-order-sent-at')?.textContent).toContain('01.11.2026 09:05')

      click('.so-order-update')
      await fixture.whenStable()
      fixture.detectChanges()
      const saved = updateOrder.calls.mostRecent().args[0] as PurchaseOrder
      expect(saved).toEqual(
        jasmine.objectContaining({ _id: 'po-sent', status: 'sent', sendCount: 2, sentVia: 'whatsapp' })
      )
      expect(saved.sentLines).toEqual(lines)
      const url = openSpy.calls.mostRecent().args[0] as string
      expect(decodeURIComponent(url.split('?text=')[1]).startsWith(RLM + 'purchase_order_update_title')).toBeTrue()
      expect(el().querySelector('.so-order-changed')).toBeNull()
      expect(el().querySelector('.so-order-update')).toBeNull()
    })

    it('a sent order whose supplier has no card any more shows a plain line', () => {
      createSaved()
      orderList.set([{ ...sentOrder([]), supplierId: 'old-sup', supplierName: 'ספק ישן' }])
      fixture.detectChanges()
      expect(el().querySelector('.so-order-gone')?.textContent?.trim()).toBe('purchase_order_no_longer_needed')
    })

    it('a failed read of the orders shows the cards with no status', () => {
      createSaved()
      orderList.set([sentOrder([])])
      orderState.set('failed')
      fixture.detectChanges()
      expect(el().querySelector('.so-order-status')).toBeNull()
      expect(el().querySelector('.so-order-changed')).toBeNull()
      expect(el().querySelectorAll('.so-card').length).toBe(2)
    })

    it('a failed save shows the error and does not open WhatsApp', async () => {
      createSaved()
      createOrder.and.rejectWith(new Error('offline'))
      click('.so-order-save')
      await fixture.whenStable()
      await component['send'](first())
      fixture.detectChanges()
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
      expect(userMsg.onSetSuccessMsg).not.toHaveBeenCalled()
      expect(openSpy).not.toHaveBeenCalled()
      expect(el().querySelector('.so-order-status')).toBeNull()
    })

    describe('send by email (plan 855)', () => {
      const hasEmail = (): void => {
        suppliers[1] = { ...veg(), email: 'orders@example.com' }
      }

      it('shows the button only for a supplier with an email', () => {
        createSaved()
        expect(el().querySelector('.so-order-email')).toBeNull()
        TestBed.resetTestingModule()
        hasEmail()
        createSaved()
        expect(el().querySelectorAll('.so-order-email').length).toBe(1)
        expect(el().querySelector('.so-order-email')?.textContent).toContain('purchase_order_send_email')
      })

      it('saves the order, calls the send, shows the message and the sent chip', async () => {
        hasEmail()
        createSaved()
        click('.so-order-email')
        await fixture.whenStable()
        fixture.detectChanges()
        expect(createOrder).toHaveBeenCalledTimes(1)
        const created = (await createOrder.calls.mostRecent().returnValue) as PurchaseOrder
        expect(emailOrder).toHaveBeenCalledOnceWith(created._id, {})
        expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('purchase_order_email_sent'.replace('{email}', ''))
        expect(el().querySelector('.so-order-status')?.textContent?.trim()).toBe('purchase_order_status_sent')
      })

      it('a refusal shows the error and leaves the order unsent', async () => {
        hasEmail()
        createSaved()
        emailOrder.and.resolveTo({ kind: 'failed' })
        click('.so-order-email')
        await fixture.whenStable()
        fixture.detectChanges()
        expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('purchase_order_email_failed')
        expect(userMsg.onSetSuccessMsg).not.toHaveBeenCalled()
        expect(el().querySelector('.so-order-status')?.textContent?.trim()).toBe('purchase_order_status_draft')
      })

      it('the not-configured answer shows its own warning', async () => {
        hasEmail()
        createSaved()
        emailOrder.and.resolveTo({ kind: 'not_configured' })
        click('.so-order-email')
        await fixture.whenStable()
        expect(userMsg.onSetWarningMsg).toHaveBeenCalledWith('purchase_order_email_not_configured')
        expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
      })

      it('an unsaved event shows the disabled tooltip and sends nothing', async () => {
        hasEmail()
        create()
        const button = el().querySelector('.so-order-email') as HTMLElement
        expect(button.getAttribute('aria-disabled')).toBe('true')
        button.click()
        await fixture.whenStable()
        expect(createOrder).not.toHaveBeenCalled()
        expect(emailOrder).not.toHaveBeenCalled()
      })

      it('an update send passes the change lines', async () => {
        hasEmail()
        createSaved()
        const lines = sentLinesOf(orderLinesFromCard(first()))
        orderList.set([sentOrder([{ ...lines[0], buyQty: lines[0].buyQty - 5 }, ...lines.slice(1)])])
        fixture.detectChanges()
        expect(el().querySelector('.so-order-email')?.textContent).toContain('purchase_order_send_email_update')
        click('.so-order-email')
        await fixture.whenStable()
        expect(emailOrder).toHaveBeenCalledTimes(1)
        const [id, opts] = emailOrder.calls.mostRecent().args as [string, { update: boolean; changes: string[] }]
        expect(id).toBe('po-sent')
        expect(opts.update).toBeTrue()
        expect(opts.changes.length).toBe(1)
      })
    })

    describe('receiving goods (plan 846)', () => {
      const withStatus = (status: PurchaseOrder['status']): PurchaseOrder => ({ ...sentOrder([]), status })

      it('shows «קבלת סחורה» for a sent and a partially received order only', () => {
        for (const [status, shown] of [
          ['sent', true],
          ['partially_received', true],
          ['received', false],
          ['draft', false]
        ] as const) {
          TestBed.resetTestingModule()
          createSaved()
          orderList.set([withStatus(status)])
          fixture.detectChanges()
          expect(!!el().querySelector('.so-card .so-order-receive')).withContext(status).toBe(shown)
        }
        TestBed.resetTestingModule()
        createSaved()
        expect(el().querySelector('.so-order-receive')).withContext('none').toBeNull()
      })

      it('the button closes the dialog and opens /receiving/<order id>', () => {
        createSaved()
        const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true)
        const closed = jasmine.createSpy('closed')
        component.close.subscribe(closed)
        orderList.set([withStatus('partially_received')])
        fixture.detectChanges()
        click('.so-order-receive')
        expect(closed).toHaveBeenCalled()
        expect(navigate).toHaveBeenCalledWith(['/receiving', 'po-sent'])
      })

      it('shows the chip «התקבלה חלקית» or «התקבלה» beside the other chips', () => {
        createSaved()
        orderList.set([withStatus('partially_received')])
        fixture.detectChanges()
        expect(el().querySelector('.so-order-received')?.textContent?.trim()).toBe('receiving_status_partial')
        orderList.set([withStatus('received')])
        fixture.detectChanges()
        expect(el().querySelector('.so-order-received')?.textContent?.trim()).toBe('receiving_status_received')
        orderList.set([withStatus('sent')])
        fixture.detectChanges()
        expect(el().querySelector('.so-order-received')).toBeNull()
      })

      it('the «כבר לא נחוצה» line of a sent order also offers the receiving button', () => {
        createSaved()
        orderList.set([{ ...sentOrder([]), supplierId: 'old-sup', supplierName: 'ספק ישן' }])
        fixture.detectChanges()
        expect(el().querySelector('.so-order-gone-receive')).not.toBeNull()
      })
    })
  })

  describe('stock offset (plan 854)', () => {
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement
    const tomatoRow = (baseQuantity: number, ageDays = 1): OnHandRow => ({
      productId: 'p-tomato',
      baseQuantity,
      countedAt: Date.now() - ageDays * 86_400_000
    })

    async function createWithStock(): Promise<void> {
      create()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    const tomatoLine = (): HTMLElement => el().querySelector('[data-product-id="p-tomato"]') as HTMLElement

    it('a counted line shows needed, in stock and to order', async () => {
      loadOnHand.and.resolveTo([tomatoRow(5)])
      await createWithStock()
      expect(tomatoLine().querySelector('.so-stock-line')?.textContent).toContain('18.75')
      expect(tomatoLine().querySelector('.so-stock-line')?.textContent).toContain('13.75')
    })

    it('stock an approved event uses is not offered again, and the line says who took it', async () => {
      storedEvents = [
        { ...makeEvent([]), _id: 'earlier', name: 'חתונה', eventDate: '2026-11-19', stage: 'deposit_paid' },
        { ...makeEvent([]), _id: 'lost', name: 'אבוד', eventDate: '2026-11-18', stage: 'not_closed' },
        { ...makeEvent([]), _id: 'quote', name: 'טיוטה', eventDate: '2026-11-18', stage: 'quote_sent' },
        { ...makeEvent([]), _id: 'later', name: 'מאוחר', eventDate: '2026-11-21' }
      ]
      const countedAt = new Date('2026-11-15T08:00:00Z').getTime()
      loadOnHand.and.resolveTo([{ productId: 'p-tomato', baseQuantity: 18.75, countedAt }])
      await createWithStock()
      expect(tomatoLine().querySelector('.so-stock-line')?.textContent).toContain('have 0')
      expect(tomatoLine().querySelector('.so-stock-line')?.textContent).toContain('order 18.75')
      const taken = tomatoLine().querySelector('[data-testid="stock-taken"]')?.textContent
      expect(taken).toContain('18.75')
      expect(taken).toContain('חתונה')
      expect(taken).not.toContain('אבוד')
      expect(taken).not.toContain('טיוטה')
      expect(taken).not.toContain('מאוחר')
    })

    it('the automatic supplier is the cheapest for what the shelf lacks; full stock-off goes back to the sack', async () => {
      const flour = makeProduct({
        _id: 'flour',
        nameHebrew: 'קמח',
        baseUnit: 'kg',
        sources: [
          { supplierId: 'sack', price: 4 },
          { supplierId: 'bag', price: 4.4 }
        ],
        purchaseOptions: [
          { unitSymbol: 'שק', conversionRate: 25, uom: 'kg', supplierIds: ['sack'] },
          { unitSymbol: 'שקית', conversionRate: 1, uom: 'kg', supplierIds: ['bag'] }
        ]
      })
      const bread = makeRecipe({
        _id: 'bread',
        nameHebrew: 'לחם',
        recipeType: 'dish',
        ingredients: [productIng('flour', 25, 'kg', 'קמח')]
      })
      extraProducts = [flour]
      suppliers = ['sack', 'bag'].map((id) => ({ _id: id, nameHebrew: id }) as unknown as Supplier)
      plan = computeEventPlan(makeInput(makeEvent([{ recipeId: 'bread', derivedPortions: 1 }]), [flour], [bread]))
      loadOnHand.and.resolveTo([{ productId: 'flour', baseQuantity: 22, countedAt: Date.now() }])
      await createWithStock()
      const sheet = component as unknown as {
        orders_: () => { cards: { supplierId: string; total: number }[] }
        useStock_: { set(v: boolean): void }
      }
      const cards = (): unknown[] => sheet.orders_().cards.map((c) => [c.supplierId, Math.round(c.total * 100) / 100])
      expect(cards()).toEqual([['bag', 13.2]])
      sheet.useStock_.set(false)
      expect(cards()).toEqual([['sack', 100]])
    })

    it('a line covered by stock says so and is left out of the copy', async () => {
      loadOnHand.and.resolveTo([tomatoRow(100)])
      await createWithStock()
      expect(tomatoLine().querySelector('[data-testid="stock-covered"]')).not.toBeNull()
      click('.so-actions .c-btn-ghost', 0)
      await fixture.whenStable()
      const text = writeText.calls.mostRecent().args[0] as string
      expect(text).not.toContain('עגבנייה')
      expect(text).toContain('שמן זית')
    })

    it('a covered line shows the real stock, not the need (plan 940)', async () => {
      loadOnHand.and.resolveTo([tomatoRow(100)])
      await createWithStock()
      const text = tomatoLine().querySelector('.so-stock-line')?.textContent ?? ''
      expect(text).toContain('have 100')
      expect(text).toContain('order 0')
    })

    it('a card with every line covered hides its copy and WhatsApp buttons', async () => {
      loadOnHand.and.resolveTo([tomatoRow(100), { productId: 'p-olive-oil', baseQuantity: 100, countedAt: Date.now() }])
      await createWithStock()
      const card = el().querySelectorAll('.so-card')[0]
      expect(card.querySelector('[data-testid="stock-covered-card"]')).not.toBeNull()
      expect(card.querySelector('.c-btn-primary')).toBeNull()
      expect(card.querySelector('.so-actions .c-btn-ghost')).toBeNull()
    })

    it('the sheet switch and the line switch bring the full amount back', async () => {
      loadOnHand.and.resolveTo([tomatoRow(5)])
      await createWithStock()
      click('[data-testid="stock-ignore"]')
      fixture.detectChanges()
      expect(tomatoLine().querySelector('.so-line-qty')?.textContent).toContain('18.75')
      expect(tomatoLine().querySelector('[data-testid="stock-ignore"]')?.textContent).toContain('stock_offset_use')
      click('[data-testid="stock-ignore"]')
      fixture.detectChanges()
      expect(tomatoLine().querySelector('.so-line-qty')?.textContent).toContain('13.75')
      click('[data-testid="stock-switch"]')
      fixture.detectChanges()
      expect(tomatoLine().querySelector('.so-line-qty')?.textContent).toContain('18.75')
    })

    it('a refused stock request leaves the full amounts with no toast and no marker', async () => {
      loadOnHand.and.rejectWith({ status: 403 })
      await createWithStock()
      expect(tomatoLine().querySelector('.so-line-qty')?.textContent).toContain('18.75')
      expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
      expect(el().querySelector('[data-testid="stock-failed"]')).toBeNull()
      expect(logWarn).not.toHaveBeenCalled()
    })

    it('a failed stock request leaves the full amounts, shows the marker and logs a warning', async () => {
      loadOnHand.and.rejectWith({ status: 500 })
      await createWithStock()
      expect(tomatoLine().querySelector('.so-line-qty')?.textContent).toContain('18.75')
      expect(userMsg.onSetErrorMsg).not.toHaveBeenCalled()
      expect(el().querySelector('[data-testid="stock-failed"]')).not.toBeNull()
      expect(logWarn).toHaveBeenCalled()
    })

    it('an old count shows the clock marker', async () => {
      loadOnHand.and.resolveTo([tomatoRow(5, 8)])
      await createWithStock()
      expect(tomatoLine().querySelector('[data-testid="stock-stale"]')).not.toBeNull()
    })

    it('plan 878: a count a little over 7 days old gets the marker, and its tooltip names the count', async () => {
      loadOnHand.and.resolveTo([tomatoRow(5, 7.5)])
      await createWithStock()
      const marker = tomatoLine().querySelector<HTMLElement>('[data-testid="stock-stale"]')!
      marker.focus()
      expect(document.body.querySelector('.c-tooltip')?.textContent).toContain('stock_offset_stale_since')
      marker.blur()
    })
  })
})
