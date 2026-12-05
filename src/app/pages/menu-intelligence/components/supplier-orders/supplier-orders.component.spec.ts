import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { By } from '@angular/platform-browser'
import { LucideAngularModule } from 'lucide-angular'
import { MessageCircle, Undo2 } from 'lucide-angular'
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
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'
import { PermissionService } from '@services/permission.service'
import type { MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import { makeProduct, makeRecipe, makeInput, productIng } from 'src/app/core/engine/testing/event-plan.fixture'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { SupplierOrdersComponent } from './supplier-orders.component'

const RLM = '\u200F'
const TEXTS: Record<string, string> = {
  no_supplier: 'ללא ספק',
  order_msg_title: 'הזמנה – {business}',
  order_msg_event: 'לאירוע: {event}',
  order_msg_thanks: 'תודה!',
  unit_short_unit: "יח'",
  kg: 'ק"ג',
  purchase_order_change_qty: '{name}: מ-{from} ל-{to}',
  supplier_orders_copied: 'הועתק – הדבק ב-WhatsApp',
  supplier_orders_invalid_phone: 'מספר לא תקין – הועתק להדבקה'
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
  let savedOrders: ReturnType<typeof signal<PurchaseOrder[]>>
  let addOrder: jasmine.Spy
  let updateOrder: jasmine.Spy
  let extraProducts: Product[]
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
      imports: [SupplierOrdersComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, MessageCircle, Undo2 })],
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
        {
          provide: PurchaseOrderDataService,
          useValue: {
            ensureLoaded: () => Promise.resolve(),
            loadFailed_: signal(false),
            ordersForEvent: (id: string) => savedOrders().filter((o) => o.eventIds.includes(id)),
            addOrder,
            updateOrder
          }
        },
        { provide: PermissionService, useValue: { can: () => isOwner } },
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
    storedEvents = []
    savedOrders = signal<PurchaseOrder[]>([])
    addOrder = jasmine.createSpy('addOrder').and.callFake((o: NewPurchaseOrder) => {
      const saved = {
        ...o,
        _id: 'o1',
        schemaVersion: 2,
        businessId: 'b',
        createdBy: 'u',
        createdAt: 1,
        updatedAt: 1
      } as PurchaseOrder
      savedOrders.update((l) => [...l, saved])
      return Promise.resolve(saved)
    })
    updateOrder = jasmine.createSpy('updateOrder').and.callFake((o: PurchaseOrder) => {
      savedOrders.update((l) => l.map((x) => (x._id === o._id ? o : x)))
      return Promise.resolve(o)
    })
    isOwner = true
    extraProducts = []
    updateMenuEvent = jasmine.createSpy('updateMenuEvent').and.callFake((e: MenuEvent) => Promise.resolve(e))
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

  describe('saved orders (plan 845)', () => {
    const saveBtn = (): HTMLButtonElement =>
      Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('.so-actions button')).find((b) =>
        (b.textContent ?? '').includes('purchase_order_save')
      ) as HTMLButtonElement
    const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? ''
    const createSaved = (): void => {
      storedEvents = [makeEvent([])]
      create()
    }
    /** An order already sent for the veg supplier, with the lines it was sent with. */
    const sentOrder = (qtyFactor: number, over: Partial<PurchaseOrder> = {}): PurchaseOrder => {
      const card = component['orders_']().cards[0]
      return {
        _id: 'o9',
        schemaVersion: 2,
        businessId: 'b',
        createdBy: 'u',
        createdAt: 1,
        updatedAt: 1,
        supplierId: card.supplierId as string,
        supplierName: card.name,
        eventIds: [makeEvent([])._id as string],
        source: 'event',
        status: 'sent',
        lines: card.lines.map((l) => ({ productId: l.productId, name: l.name, unit: l.unit, buyQty: l.buyQty })),
        sentAt: 1_700_000_000_000,
        sentLines: card.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          unit: l.unit,
          buyQty: l.buyQty * qtyFactor
        })),
        sendCount: 1,
        ...over
      }
    }

    it('save as draft creates the order and shows the draft chip', async () => {
      createSaved()
      saveBtn().click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(addOrder).toHaveBeenCalledTimes(1)
      const body = addOrder.calls.mostRecent().args[0] as NewPurchaseOrder
      expect(body).toEqual(
        jasmine.objectContaining({ supplierId: veg()._id, status: 'draft', sendCount: 0, source: 'event' })
      )
      expect(userMsg.onSetSuccessMsg).toHaveBeenCalledWith('purchase_order_saved')
      expect(text()).toContain('purchase_order_status_draft')
    })

    it('a second save updates the open order instead of creating another', async () => {
      createSaved()
      saveBtn().click()
      await fixture.whenStable()
      fixture.detectChanges()
      saveBtn().click()
      await fixture.whenStable()
      expect(addOrder).toHaveBeenCalledTimes(1)
      expect(updateOrder).toHaveBeenCalledTimes(1)
    })

    it('send saves, opens WhatsApp, then marks the order sent with the snapshot', async () => {
      createSaved()
      const card = component['orders_']().cards[0]
      await component['send'](card)
      expect(addOrder).toHaveBeenCalledTimes(1)
      expect(openSpy).toHaveBeenCalledTimes(1)
      const sent = updateOrder.calls.mostRecent().args[0] as PurchaseOrder
      expect(sent).toEqual(jasmine.objectContaining({ status: 'sent', sentVia: 'whatsapp', sendCount: 1 }))
      expect(sent.sentAt).toEqual(jasmine.any(Number))
      expect(sent.sentLines?.length).toBe(card.lines.length)
      expect(sent.sentLines?.[0]).not.toEqual(jasmine.objectContaining({ expectedPrice: jasmine.anything() }))
    })

    it('a copy does not mark the order sent and the card offers the manual mark', async () => {
      suppliers[1] = { ...veg(), phone: '' }
      createSaved()
      await component['send'](component['orders_']().cards[0])
      fixture.detectChanges()
      expect(addOrder).toHaveBeenCalledTimes(1)
      expect(updateOrder).not.toHaveBeenCalled()
      expect(text()).toContain('purchase_order_mark_sent')
      const mark = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('.so-actions button')).find(
        (b) => (b.textContent ?? '').includes('purchase_order_mark_sent')
      ) as HTMLButtonElement
      mark.click()
      await fixture.whenStable()
      const sent = updateOrder.calls.mostRecent().args[0] as PurchaseOrder
      expect(sent.status).toBe('sent')
      expect(sent.sentVia).toBeUndefined()
    })

    it('an unsaved event cannot save, and sending works as before without saving', async () => {
      create()
      expect(saveBtn().getAttribute('aria-disabled')).toBe('true')
      saveBtn().click()
      expect(addOrder).not.toHaveBeenCalled()
      await component['send'](component['orders_']().cards[0])
      expect(openSpy).toHaveBeenCalledTimes(1)
      expect(addOrder).not.toHaveBeenCalled()
    })

    it('shows the changed badge with the exact difference, and sends the update', async () => {
      createSaved()
      savedOrders.set([sentOrder(0.5)])
      fixture.detectChanges()
      expect(text()).toContain('purchase_order_status_sent')
      expect(text()).toContain('purchase_order_changed')
      const card = component['orders_']().cards[0]
      const change = component['cardOrders_']()[0].changeLines[0]
      expect(change).toContain(card.lines[0].name)
      const update = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('.so-actions button')).find(
        (b) => (b.textContent ?? '').includes('purchase_order_send_update')
      ) as HTMLButtonElement
      update.click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(openSpy).toHaveBeenCalledTimes(1)
      const url = openSpy.calls.mostRecent().args[0] as string
      expect(decodeURIComponent(url)).toContain('purchase_order_update_title')
      const refreshed = updateOrder.calls.mostRecent().args[0] as PurchaseOrder
      expect(refreshed.sendCount).toBe(2)
      expect(component['cardOrders_']()[0].changes).toEqual([])
      expect(text()).not.toContain('purchase_order_send_update')
    })

    it('a sent order of a supplier the event no longer needs shows a plain line', () => {
      createSaved()
      savedOrders.set([sentOrder(1, { supplierId: 'gone', supplierName: 'ספק ישן', _id: 'o8' })])
      fixture.detectChanges()
      expect(text()).toContain('purchase_order_no_longer_needed')
    })

    it('a failed save shows the error and does not open WhatsApp', async () => {
      addOrder.and.rejectWith(new Error('x'))
      createSaved()
      await component['send'](component['orders_']().cards[0])
      expect(userMsg.onSetErrorMsg).toHaveBeenCalledWith('save_failed')
      expect(openSpy).not.toHaveBeenCalled()
      fixture.detectChanges()
      expect(text()).not.toContain('purchase_order_status_draft')
    })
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

    it('a moved line shows where it came from and the undo button removes the move', async () => {
      createWithOnion([{ productId: 'onion', fromSupplierId: 'shuk', toSupplierId: 'david' }])
      expect(text()).toContain('supplier_moved_from')
      expect(text()).not.toContain('cheaper_at_supplier')
      buttons()[0].click()
      await fixture.whenStable()
      expect((updateMenuEvent.calls.mostRecent().args[0] as MenuEvent).supplierMoves).toEqual([])
    })

    it('staff see the hint but no move or undo button', () => {
      isOwner = false
      createWithOnion()
      expect(text()).toContain('cheaper_at_supplier')
      expect(buttons().length).toBe(0)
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
})
