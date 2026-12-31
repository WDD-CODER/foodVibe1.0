import { signal } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { provideRouter } from '@angular/router'
import { RouterTestingHarness } from '@angular/router/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import type { EventPlan, RawLine } from 'src/app/core/engine/event-plan.types'
import type { MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import type { ProductionUnit } from '@models/production-unit.model'
import type { Supplier } from '@models/supplier.model'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { ProductionUnitDataService } from '@services/production-unit-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { PermissionService } from '@services/permission.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { LoggingService } from '@services/logging.service'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import { ProductionUnitsPage } from './production-units.page'

const TEXTS: Record<string, string> = {
  production_unit_missing_events: '{n} missing',
  production_unit_changed: 'changed since sent',
  production_unit_sent_now: 'sent {sent} · now {now}',
  production_unit_split_line: '{event} {qty}',
  production_unit_msg_name: '{name} ({n})',
  kg: 'kg',
  stock_offset_taken: 'taken {qty}: {events}'
}

function event(_id: string, name: string, eventDate: string): MenuEvent {
  return { _id, name, eventDate, guestCount: 50, stage: 'deposit_paid' } as unknown as MenuEvent
}

let planLineCost: number | null = 99.5

function raw(buyQty: number): RawLine {
  return {
    productId: 'p1',
    name: 'tomato',
    unit: 'kg',
    netQty: buyQty,
    buyQty,
    supplierId: 's1',
    recipeSupplierId: 's1',
    movedFrom: null,
    lineCost: planLineCost === null ? null : planLineCost,
    dishIds: [],
    status: 'ok'
  }
}

function planOf(qty: number): EventPlan {
  return {
    rawLines: [raw(qty)],
    prepLines: [],
    dishCosts: [],
    eventFoodCost: 0,
    partial: false,
    missing: [],
    errors: []
  }
}

function unitOf(over: Partial<ProductionUnit> = {}): ProductionUnit {
  return {
    _id: 'u1',
    schemaVersion: 2,
    businessId: 'b1',
    createdBy: 'o',
    createdAt: 1,
    updatedAt: 1,
    name: 'weekend',
    eventIds: ['e1', 'e2'],
    ...over
  }
}

describe('ProductionUnitsPage', () => {
  const events = signal<MenuEvent[]>([])
  const units = signal<ProductionUnit[]>([])
  const qtyByEvent = signal<Record<string, number>>({})
  const money = signal(true)
  let onHandRows: OnHandRow[] = []
  let add: jasmine.Spy
  let update: jasmine.Spy

  async function open(url: string): Promise<{ root: HTMLElement; page: any; redraw: () => Promise<void> }> {
    const harness = await RouterTestingHarness.create(url)
    harness.fixture.detectChanges()
    await harness.fixture.whenStable()
    harness.fixture.detectChanges()
    const redraw = async (): Promise<void> => {
      harness.fixture.detectChanges()
      await harness.fixture.whenStable()
      harness.fixture.detectChanges()
    }
    return {
      root: harness.routeNativeElement as HTMLElement,
      page: harness.routeDebugElement?.componentInstance,
      redraw
    }
  }
  const settle = async (): Promise<void> => {
    await new Promise((r) => setTimeout(r))
  }

  beforeEach(async () => {
    events.set([event('e1', 'A', '2030-06-14'), event('e2', 'B', '2030-06-15'), event('e3', 'C', '2030-08-01')])
    units.set([])
    money.set(true)
    onHandRows = []
    planLineCost = 99.5
    qtyByEvent.set({ e1: 5, e2: 5, e3: 7 })
    add = jasmine.createSpy('add').and.callFake((u: object) => {
      const saved = { ...unitOf(), ...u, _id: 'u9' } as ProductionUnit
      units.update((l) => [...l, saved])
      return Promise.resolve(saved)
    })
    update = jasmine.createSpy('update').and.callFake((u: ProductionUnit) => {
      units.update((l) => l.map((x) => (x._id === u._id ? u : x)))
      return Promise.resolve(u)
    })
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((key: string | undefined) => TEXTS[key ?? ''] ?? key ?? '')

    await TestBed.configureTestingModule({
      imports: [ProductionUnitsPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideRouter([
          { path: 'production-units', component: ProductionUnitsPage },
          { path: 'production-units/:id', component: ProductionUnitsPage }
        ]),
        {
          provide: ProductionUnitDataService,
          useValue: {
            allUnits_: units.asReadonly(),
            loadState_: signal('ready'),
            loadFailed_: signal(false),
            add,
            update,
            remove: jasmine.createSpy('remove').and.resolveTo(),
            retryLoad: () => Promise.resolve()
          }
        },
        {
          provide: MenuEventDataService,
          useValue: {
            allMenuEvents_: events.asReadonly(),
            loadState_: signal('ready'),
            retryLoad: () => Promise.resolve()
          }
        },
        { provide: EventPlanService, useValue: { planFor: (e: MenuEvent) => planOf(qtyByEvent()[e._id] ?? 0) } },
        {
          provide: KitchenStateService,
          useValue: {
            productsById_: signal(new Map<string, Product>()),
            suppliersById_: signal(new Map([['s1', { _id: 's1', nameHebrew: 'veg', phone: '0501234567' } as Supplier]]))
          }
        },
        { provide: TranslationService, useValue: translation },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj<UserMsgService>('UserMsgService', ['onSetErrorMsg', 'onSetSuccessMsg'])
        },
        {
          provide: ConfirmModalService,
          useValue: jasmine.createSpyObj<ConfirmModalService>('ConfirmModalService', ['open'])
        },
        { provide: BusinessService, useValue: { business_: signal({ name: 'biz' }) } },
        { provide: UserService, useValue: { user_: signal({ name: 'me' }) } },
        { provide: StockCountService, useValue: { loadOnHand: () => Promise.resolve(onHandRows) } },
        { provide: PermissionService, useValue: { can: () => money(), isStaff_: () => !money() } },
        { provide: LoggingService, useValue: { warn: () => undefined } }
      ]
    }).compileComponents()
  })

  it('a range ticks the events inside it', async () => {
    const { page, root, redraw } = await open('/production-units')
    page.setFrom_('2030-06-01')
    page.setTo_('2030-06-30')
    await redraw()
    expect([...page.ticked_()].sort()).toEqual(['e1', 'e2'])
    expect(page.candidates_().map((e: MenuEvent) => e._id)).toEqual(['e1', 'e2'])
    expect(root.querySelectorAll('.pu-event input:checked').length).toBe(2)
  })

  it('plan 1046: event rows share one name column, so dates and guests start in one place beside the names', async () => {
    events.set([
      event('e1', 'A', '2030-06-14'),
      event('e2', 'a much longer event name', '2030-06-15'),
      event('e3', 'C', '')
    ])
    const { root } = await open('/production-units')
    const rects = (selector: string) => Array.from(root.querySelectorAll(selector), (e) => e.getBoundingClientRect())
    const names = rects('.pu-event-name')
    const metas = rects('.pu-event-meta')
    expect(names.length).toBe(3)
    // Left or right edge by the writing direction: one of the two is shared by all rows.
    const shared = (all: DOMRect[]): boolean =>
      new Set(all.map((r) => Math.round(r.left))).size === 1 || new Set(all.map((r) => Math.round(r.right))).size === 1
    expect(shared(names)).withContext('names').toBeTrue()
    expect(shared(metas)).withContext('dates and guests').toBeTrue()
    // The longest name has its date and guests right after it.
    const long = names.reduce((a, b) => (b.width > a.width ? b : a))
    const meta = metas[names.indexOf(long)]
    expect(Math.max(meta.left - long.right, long.left - meta.right)).toBeLessThan(24)
  })

  it('a saved unit is one row with its name, events, open link and delete (plan 1043)', async () => {
    units.set([unitOf()])
    const { root } = await open('/production-units')
    const row = root.querySelector('li.c-rows__row')!
    expect(row.querySelector('.c-rows__name')?.textContent?.trim()).toBe('weekend')
    expect(row.textContent).toContain('2 · ')
    expect(row.querySelector('a[href="/production-units/u1"]')).not.toBeNull()
    expect(row.querySelector('button[aria-label="delete"]')).not.toBeNull()
  })

  it('a purchase line is one row with the quantity, the price and the split (plan 1043)', async () => {
    units.set([unitOf()])
    const { root } = await open('/production-units/u1')
    const row = root.querySelector('li.c-rows__row')!
    expect(row.querySelectorAll('.pu-line-qty').length).toBe(1)
    expect(row.querySelector('[data-testid="line-price"]')).not.toBeNull()
    expect(row.querySelector('.pu-line-split')?.textContent).toContain('A 5 · B 5')
  })

  it('a purchase row has no line price for staff (plan 1043)', async () => {
    money.set(false)
    units.set([unitOf()])
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('li.c-rows__row .pu-line-qty')).not.toBeNull()
    expect(root.querySelector('[data-testid="line-price"]')).toBeNull()
  })

  it('a prep line is one row (plan 1043)', async () => {
    units.set([unitOf()])
    const planner = TestBed.inject(EventPlanService)
    spyOn(planner, 'planFor').and.returnValue({
      ...planOf(0),
      rawLines: [],
      prepLines: [{ prepId: 'r1', name: 'sauce', unit: 'kg', qty: 2, station: 'hot', dishIds: [] }]
    } as unknown as EventPlan)
    const { root, redraw } = await open('/production-units/u1')
    root.querySelector<HTMLButtonElement>('[data-testid="tab-prep"]')!.click()
    await redraw()
    const row = root.querySelector('li.c-rows__row')!
    expect(row.querySelector('.c-rows__name')?.textContent?.trim()).toBe('sauce')
    expect(row.querySelector('.pu-line-qty')).not.toBeNull()
  })

  it('plan 1049: one unit is one narrow column with equally wide cards', async () => {
    units.set([unitOf()])
    const { root } = await open('/production-units/u1')
    const column = root.querySelector('.pu-column')!
    expect(column.querySelector('app-page-header')).not.toBeNull()
    expect(column.querySelector('.pu-card.c-rows-card--fill')).not.toBeNull()
  })

  it('plan 1049: the list page keeps its width', async () => {
    units.set([unitOf()])
    const { root } = await open('/production-units')
    expect(root.querySelector('.pu-column')).toBeNull()
  })

  it('an unticked event drops out of the merged purchase', async () => {
    units.set([unitOf()])
    const { page, root, redraw } = await open('/production-units/u1')
    expect(root.querySelector('.pu-line-qty')?.textContent).toContain('10')
    expect(root.querySelector('.pu-line-split')?.textContent).toContain('A 5 · B 5')
    units.set([unitOf({ eventIds: ['e1'] })])
    await redraw()
    expect(page.cardViews_()[0].rows[0].qty).toBe('5')
  })

  it('"שמור" is blocked with no name or no tick and saves with both', async () => {
    const { page, root, redraw } = await open('/production-units')
    const save = (): HTMLButtonElement => root.querySelector<HTMLButtonElement>('[data-testid="unit-save"]')!
    save().click()
    await settle()
    expect(add).not.toHaveBeenCalled()
    page.setName_('weekend')
    await redraw()
    save().click()
    await settle()
    expect(add).not.toHaveBeenCalled()
    page.toggle_('e1')
    page.toggle_('e2')
    await redraw()
    save().click()
    await settle()
    expect(add).toHaveBeenCalledOnceWith({ name: 'weekend', eventIds: ['e1', 'e2'] })
  })

  it('a changed event marks the sent card, and "סמן כנשלח שוב" clears it', async () => {
    units.set([
      unitOf({ sent: { s1: { at: 1, name: 'veg', lines: [{ key: 'p1', name: 'tomato', unit: 'kg', qty: 10 }] } } })
    ])
    const { page, redraw } = await open('/production-units/u1')
    expect(page.cardViews_()[0].changed).toBeFalse()
    qtyByEvent.set({ e1: 8, e2: 5, e3: 7 })
    await redraw()
    const view = page.cardViews_()[0]
    expect(view.changed).toBeTrue()
    expect(view.diffs[0].text).toBe('sent 10 kg · now 13 kg')
    await page.markSent_(view.card)
    expect(update).toHaveBeenCalled()
    expect(page.cardViews_()[0].changed).toBeFalse()
  })

  it('a changed line says sent and now with units, and the split has at most 2 decimals', async () => {
    units.set([
      unitOf({ sent: { s1: { at: 1, name: 'veg', lines: [{ key: 'p1', name: 'tomato', unit: 'kg', qty: 8.8 }] } } })
    ])
    qtyByEvent.set({ e1: 10.521739, e2: 5, e3: 7 })
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('.pu-diffs li')?.textContent).toContain('tomato: sent 8.8 kg · now 15.52 kg')
    expect(root.querySelector('.pu-line-split')?.textContent?.trim()).toBe('A 10.52 · B 5')
  })

  it('counts a deleted event as missing', async () => {
    units.set([unitOf({ eventIds: ['e1', 'gone'] })])
    const { page } = await open('/production-units/u1')
    expect(page.missingCount_()).toBe(1)
    expect(page.missingText_()).toBe('1 missing')
  })

  it('shows no price to staff', async () => {
    money.set(false)
    units.set([unitOf()])
    const { root } = await open('/production-units/u1')
    const text = root.textContent ?? ''
    expect(text).not.toContain('₪')
    expect(text).not.toContain('99.5')
    expect(root.querySelector('[data-testid="grand-total"]')).toBeNull()
  })

  it('shows each line price, the card total and the grand total to an owner', async () => {
    units.set([unitOf()])
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('[data-testid="line-price"]')?.textContent?.trim()).toBe('₪199.00')
    expect(root.querySelector('[data-testid="card-total"]')?.textContent).toContain('₪199.00')
    expect(root.querySelector('[data-testid="grand-total"]')?.textContent).toContain('₪199.00')
  })

  it('marks the total partial and shows no price for a line with no price', async () => {
    units.set([unitOf()])
    planLineCost = null
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('[data-testid="line-price"]')).toBeNull()
    expect(root.querySelector('[data-testid="card-total"]')?.textContent).toContain('≥')
  })

  it('says covered with ₪0.00 on a line the stock covers, and staff still see the chip', async () => {
    units.set([unitOf()])
    onHandRows = [{ productId: 'p1', baseQuantity: 100, countedAt: Date.now() }]
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('[data-testid="stock-covered"]')?.textContent).toContain('stock_offset_covered')
    expect(root.querySelector('[data-testid="line-price"]')?.textContent?.trim()).toBe('₪0.00')
  })

  it('does not offer the unit stock that an earlier event outside it uses, and names that event', async () => {
    units.set([unitOf({ eventIds: ['e2', 'e3'] })])
    onHandRows = [{ productId: 'p1', baseQuantity: 5, countedAt: new Date('2030-06-01T08:00:00Z').getTime() }]
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('.pu-line-qty')?.textContent).toContain('12 kg')
    expect(root.querySelector('[data-testid="stock-taken"]')?.textContent).toBe('taken 5 kg: A')
  })

  it('shows the covered chip but no ₪ to staff', async () => {
    money.set(false)
    units.set([unitOf()])
    onHandRows = [{ productId: 'p1', baseQuantity: 100, countedAt: Date.now() }]
    const { root } = await open('/production-units/u1')
    expect(root.querySelector('[data-testid="stock-covered"]')).not.toBeNull()
    expect(root.textContent).not.toContain('₪')
  })
})
