import { ComponentFixture, TestBed } from '@angular/core/testing'
import { signal } from '@angular/core'
import { Bookmark, LucideAngularModule, Palette } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router'
import { BehaviorSubject, of } from 'rxjs'
import type { ModuleKey } from '@schemas/modules-pure'
import { MenuLibraryListComponent } from './menu-library-list.component'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { ModuleService } from '@services/module.service'
import { UserService } from '@services/user.service'
import type { EventStage, MenuEvent } from '@models/menu-event.model'
import { PermissionService } from '@services/permission.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { ProductImportService, type PriceRise } from '@services/product-import.service'

describe('MenuLibraryListComponent stage filter', () => {
  let fixture: ComponentFixture<MenuLibraryListComponent>
  let component: MenuLibraryListComponent
  let store: ReturnType<typeof signal<MenuEvent[]>>

  const make = (_id: string, stage: EventStage | undefined, extra: Partial<MenuEvent> = {}): MenuEvent => ({
    _id,
    name: `אירוע ${_id}`,
    eventType: '',
    servingType: '',
    guestCount: 10,
    sections: [],
    stage,
    ...extra
  })

  const names = () =>
    Array.from(fixture.nativeElement.querySelectorAll('.c-list-row .c-row-link')).map((n) =>
      (n as HTMLElement).textContent?.trim()
    )
  const filter = () => component as unknown as { stageFilter_: { (): string; set(v: string): void } }

  const modulesOn = signal<ModuleKey[]>([])
  let canEditMoney: boolean
  let rises: PriceRise[]

  beforeEach(async () => {
    canEditMoney = true
    rises = []
    modulesOn.set([])
    sessionStorage.clear()
    store = signal<MenuEvent[]>([
      make('a', 'inquiry'),
      make('b', 'quote_sent'),
      make('c', 'ordering'),
      make('d', 'finished'),
      make('e', 'not_closed'),
      make('f', 'inquiry', { legacy: true })
    ])
    await TestBed.configureTestingModule({
      imports: [MenuLibraryListComponent, LucideAngularModule.pick({ ...TEST_LUCIDE_ICONS, Palette, Bookmark })],
      providers: [
        { provide: ModuleService, useValue: { has: (key: ModuleKey) => modulesOn().includes(key) } },
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: MenuEventDataService,
          useValue: {
            allMenuEvents_: store.asReadonly(),
            loadState_: signal('ready'),
            ensureLoaded: () => Promise.resolve()
          }
        },
        { provide: UserService, useValue: { isLoggedIn: () => true, user_: signal(null), isOwner_: () => false } },
        {
          provide: PermissionService,
          useValue: { can: () => canEditMoney, isOwner_: () => canEditMoney, isStaff_: () => false }
        },
        {
          provide: KitchenStateService,
          useValue: {
            recipes_: () => [
              { _id: 'r1', ingredients: [{ type: 'product', referenceId: 'p1' }] },
              { _id: 'r2', ingredients: [{ type: 'product', referenceId: 'p2' }] },
              { _id: 'prep1', ingredients: [{ type: 'product', referenceId: 'p2' }] },
              { _id: 'r3', ingredients: [{ type: 'recipe', referenceId: 'prep1' }] }
            ],
            productsById_: () =>
              new Map([
                ['p1', { _id: 'p1', nameHebrew: 'עגבניות', baseUnit: 'kg' }],
                ['p2', { _id: 'p2', nameHebrew: 'סלמון', baseUnit: 'kg' }]
              ])
          }
        },
        { provide: ProductImportService, useValue: { getPriceRises: () => Promise.resolve(rises) } }
      ]
    }).compileComponents()
    fixture = TestBed.createComponent(MenuLibraryListComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('opens on the default view that keeps finished events and hides not-closed ones (plan 880)', () => {
    expect(filter().stageFilter_()).toBe('active')
    expect(names()).toEqual(jasmine.arrayWithExactContents(['אירוע a', 'אירוע b', 'אירוע c', 'אירוע d', 'אירוע f']))
  })

  it('marks only the finished row as done, with the chip, dimmed (plan 880)', () => {
    const host = fixture.nativeElement as HTMLElement
    document.body.appendChild(host)
    const done = Array.from(host.querySelectorAll<HTMLElement>('.c-list-row.event-row--done'))
    expect(done.length).toBe(1)
    expect(done[0].querySelector('.c-row-link')?.textContent?.trim()).toBe('אירוע d')
    expect(done[0].querySelector('.done-chip')?.textContent?.trim()).toBe('event_done_chip')
    expect(host.querySelectorAll('.done-chip').length).toBe(1)
    expect(getComputedStyle(done[0].querySelector('.c-row-link')!).opacity).toBe('0.6')
    host.remove()
  })

  it('plan 994: the sort direction button sits beside its select at a readable size', () => {
    const host = fixture.nativeElement as HTMLElement
    const button = host.querySelector<HTMLElement>('[data-testid="menu-sort-order"]')!
    const select = button.parentElement!.querySelector<HTMLElement>('app-custom-select')!
    // the 250px desktop filter panel minus its 1rem side padding
    button.parentElement!.style.inlineSize = '218px'
    const middle = (el: HTMLElement): number => {
      const box = el.getBoundingClientRect()
      return box.top + box.height / 2
    }
    expect(button.getBoundingClientRect().height).toBeGreaterThan(0)
    expect(Math.abs(middle(button) - middle(select))).toBeLessThanOrEqual(4)
    expect(parseFloat(getComputedStyle(button).fontSize)).toBeGreaterThanOrEqual(14)
  })

  it('stage=all shows every event', () => {
    filter().stageFilter_.set('all')
    fixture.detectChanges()
    expect(names().length).toBe(6)
  })

  it('stage=quote_sent shows only that stage', () => {
    filter().stageFilter_.set('quote_sent')
    fixture.detectChanges()
    expect(names()).toEqual(['אירוע b'])
  })

  it('a finished or lost stage can be picked from the filter', () => {
    filter().stageFilter_.set('not_closed')
    fixture.detectChanges()
    expect(names()).toEqual(['אירוע e'])
  })

  it('shows a stage chip on every card and the "ישן" tag only on legacy events', () => {
    const cards = Array.from(fixture.nativeElement.querySelectorAll('.c-list-row')) as HTMLElement[]
    expect(cards.length).toBe(5)
    expect(cards.every((card) => !!card.querySelector('.c-chip--tag'))).toBeTrue()
    const legacy = cards.filter((card) => (card.textContent ?? '').includes('event_legacy'))
    expect(legacy.length).toBe(1)
    expect(legacy[0].querySelector('.c-row-link')?.textContent?.trim()).toBe('אירוע f')
  })

  it('renders one .c-list-row per event', () => {
    filter().stageFilter_.set('all')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.c-list-row').length).toBe(6)
  })

  it('a stage filter set to closed leaves only the closed event', () => {
    filter().stageFilter_.set('finished')
    fixture.detectChanges()
    expect(names()).toEqual(['אירוע d'])
  })

  it('a search with no match renders an empty state', () => {
    ;(component as unknown as { searchQuery_: { set(v: string): void } }).searchQuery_.set('zzzz-no-match')
    fixture.detectChanges()
    expect(fixture.nativeElement.querySelectorAll('.c-list-row').length).toBe(0)
    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull()
  })

  it("the row menu's delete runs the existing delete path", () => {
    const c = component as unknown as { onDelete(e: MenuEvent): Promise<void> }
    const spy = spyOn(c, 'onDelete').and.resolveTo()
    const del = fixture.nativeElement.querySelector(
      '.c-list-row app-row-actions-menu .c-icon-btn.danger'
    ) as HTMLButtonElement
    del.click()
    expect(spy).toHaveBeenCalledTimes(1)
  })

  describe('open balances (plan 835)', () => {
    const priced = { foodCost: 0, revenue: 1000, profit: 0, profitPct: null, partial: false, computedAt: 1 }
    const chips = () => Array.from(fixture.nativeElement.querySelectorAll('.balance-chip')) as HTMLElement[]
    const toggle = () => fixture.nativeElement.querySelector('.open-balances-btn') as HTMLButtonElement | null

    beforeEach(() => {
      filter().stageFilter_.set('all')
      store.set([
        make('o', 'ordering', { pricing: priced, deposit: { amount: 400 } }),
        make('l', 'ordering', {
          pricing: priced,
          payments: [{ _id: 'p', amount: 100, dueDate: '2020-01-01' }]
        }),
        make('d', 'finished', { pricing: priced, deposit: { amount: 100 } }),
        make('paid', 'ordering', { pricing: priced, deposit: { amount: 1000 } }),
        make('q', 'quote_sent', { pricing: priced }),
        make('n', 'not_closed', { pricing: priced })
      ])
      fixture.detectChanges()
    })

    it('shows a chip on booked events with money owed, red when overdue or finished', () => {
      expect(chips().length).toBe(3)
      const byName = (name: string) => chips().find((c) => c.closest('.c-list-row')?.textContent?.includes(name))!
      expect(byName('אירוע o').classList).toContain('c-chip--amber')
      expect(byName('אירוע o').textContent).toContain('₪600.00')
      expect(byName('אירוע l').classList).toContain('c-chip--red')
      expect(byName('אירוע d').classList).toContain('c-chip--red')
    })

    it('the header button shows the total and filters to events with a balance', () => {
      expect(toggle()!.textContent).toContain('₪2,500.00')
      toggle()!.click()
      fixture.detectChanges()
      expect(names()).toEqual(jasmine.arrayWithExactContents(['אירוע o', 'אירוע l', 'אירוע d']))
      toggle()!.click()
      fixture.detectChanges()
      expect(names().length).toBe(6)
    })

    it('with the button on and the default stage filter, a finished event that owes money is listed (plan 880)', () => {
      filter().stageFilter_.set('active')
      fixture.detectChanges()
      toggle()!.click()
      fixture.detectChanges()
      expect(names()).toEqual(jasmine.arrayWithExactContents(['אירוע o', 'אירוע l', 'אירוע d']))
    })

    it('the button ignores a picked stage but keeps the other filters (plan 880)', () => {
      filter().stageFilter_.set('quote_sent')
      toggle()!.click()
      fixture.detectChanges()
      expect(names().length).toBe(3)
      ;(component as unknown as { searchQuery_: { set(v: string): void } }).searchQuery_.set('אירוע d')
      fixture.detectChanges()
      expect(names()).toEqual(['אירוע d'])
    })

    it('?balances=1 turns the open-balances filter on (plan 880)', () => {
      const route = TestBed.inject(ActivatedRoute)
      Object.defineProperty(route, 'queryParamMap', { value: of(convertToParamMap({ balances: '1' })) })
      fixture = TestBed.createComponent(MenuLibraryListComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
      expect(toggle()!.getAttribute('aria-pressed')).toBe('true')
      expect(names()).toEqual(jasmine.arrayWithExactContents(['אירוע o', 'אירוע l', 'אירוע d']))
    })

    it('turning the button off after ?balances=1 stays off on later URL changes (plan 880)', () => {
      const params$ = new BehaviorSubject(convertToParamMap({ balances: '1' }))
      Object.defineProperty(TestBed.inject(ActivatedRoute), 'queryParamMap', { value: params$ })
      fixture = TestBed.createComponent(MenuLibraryListComponent)
      component = fixture.componentInstance
      filter().stageFilter_.set('all')
      fixture.detectChanges()
      toggle()!.click()
      params$.next(convertToParamMap({ balances: '1', q: 'x' }))
      params$.next(convertToParamMap({ balances: '1', new: 'inquiry' }))
      fixture.detectChanges()
      expect(toggle()!.getAttribute('aria-pressed')).toBe('false')
      expect(names().length).toBe(6)
    })

    it('a user who may not edit money sees no chip and no button', () => {
      canEditMoney = false
      fixture = TestBed.createComponent(MenuLibraryListComponent)
      component = fixture.componentInstance
      filter().stageFilter_.set('all')
      fixture.detectChanges()
      expect(chips().length).toBe(0)
      expect(toggle()).toBeNull()
    })
  })

  describe('revenue and food cost from the pricing summary (plan 445)', () => {
    const pricing = { foodCost: 4000, revenue: 10000, profit: 6000, profitPct: 60, partial: false, computedAt: 1 }
    const ts = () =>
      component as unknown as {
        getTotalSalePriceDisplay(e: MenuEvent): string
        getFoodCostPctDisplay(e: MenuEvent): string
        sortBy_: { set(v: string): void }
        sortOrder_: { set(v: string): void }
      }

    it('shows pricing.revenue and the food cost % of it', () => {
      const event = make('p', 'inquiry', { pricing })
      expect(ts().getTotalSalePriceDisplay(event)).toBe('₪10,000.00')
      expect(ts().getFoodCostPctDisplay(event)).toBe('40.0%')
    })

    it('shows "—" when the event has no pricing', () => {
      const event = make('p', 'inquiry')
      expect(ts().getTotalSalePriceDisplay(event)).toBe('—')
      expect(ts().getFoodCostPctDisplay(event)).toBe('—')
    })

    it('marks a partial summary on the card', () => {
      store.set([make('p', 'inquiry', { pricing: { ...pricing, partial: true } })])
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('.c-list-row .col-cost')?.textContent).toContain('partial_total')
    })

    it('sorts by food cost % with events without pricing last, in both directions', () => {
      store.set([
        make('none', 'inquiry'),
        make('high', 'inquiry', { pricing: { ...pricing, foodCost: 8000 } }),
        make('low', 'inquiry', { pricing })
      ])
      filter().stageFilter_.set('all')
      ts().sortBy_.set('food_cost')
      ts().sortOrder_.set('asc')
      fixture.detectChanges()
      expect(names()).toEqual(['אירוע low', 'אירוע high', 'אירוע none'])
      ts().sortOrder_.set('desc')
      fixture.detectChanges()
      expect(names()).toEqual(['אירוע high', 'אירוע low', 'אירוע none'])
    })
  })

  describe('out-of-date price marker (plan 828)', () => {
    const cache = {
      foodCost: 4000,
      revenue: 10000,
      grossRevenue: 11800,
      profit: 6000,
      profitPct: 60,
      partial: false,
      computedAt: 1000
    }
    const withItem = (recipeId: string): Partial<MenuEvent> => ({
      sections: [
        {
          _id: 's1',
          name: '',
          sortOrder: 1,
          items: [{ recipeId, recipeType: 'dish', derivedPortions: 0 }]
        }
      ]
    })
    const marker = () => fixture.nativeElement.querySelector('[data-testid="event-price-stale"]') as HTMLElement | null
    const rise = (productId: string, at: number): PriceRise => ({
      productId,
      supplierId: 's',
      from: 1,
      to: 2,
      changePct: 100,
      at
    })

    /** Recreates the component so the rise lookup runs against the current `rises` / `canEditMoney`. */
    async function reload(events: MenuEvent[]): Promise<void> {
      store.set(events)
      fixture = TestBed.createComponent(MenuLibraryListComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
      await fixture.whenStable()
      fixture.detectChanges()
    }

    it('shows for a cache without grossRevenue, with the VAT text', async () => {
      const { grossRevenue: _g, ...old } = cache
      await reload([make('x', 'inquiry', { pricing: old })])
      expect(marker()).not.toBeNull()
      expect(fixture.nativeElement.querySelector('.c-list-row')?.textContent).not.toContain('event_price_stale_rise')
    })

    it('shows when a used product rose after computedAt', async () => {
      rises = [rise('p1', 2000)]
      await reload([make('x', 'inquiry', { pricing: cache, ...withItem('r1') })])
      expect(marker()).not.toBeNull()
    })

    it('names the product, the percent and the new price in the tip (plan 937)', async () => {
      const dict: Record<string, string> = {
        kg: 'ק"ג',
        event_price_stale_rise_detail: '{product} עלה ב־{pct}% ל־{price}. פתחו ושמרו כדי לעדכן.',
        event_price_stale_more: ' ועוד {n}'
      }
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((k: string) => dict[k] ?? k)
      const tip = (e: MenuEvent): string => (component as unknown as { staleTip(e: MenuEvent): string }).staleTip(e)
      rises = [{ ...rise('p1', 2000), from: 8, to: 10, changePct: 25 }]
      const one = make('x', 'inquiry', { pricing: cache, ...withItem('r1') })
      await reload([one])
      expect(tip(one)).toBe('עגבניות עלה ב־25.0% ל־₪10.00 לק"ג. פתחו ושמרו כדי לעדכן.')

      rises = [
        { ...rise('p1', 2000), from: 8, to: 10, changePct: 25 },
        { ...rise('p2', 2000), from: 90, to: 99, changePct: 10 }
      ]
      const both = make('y', 'inquiry', {
        pricing: cache,
        sections: [
          {
            _id: 's1',
            name: '',
            sortOrder: 1,
            items: [
              { recipeId: 'r1', recipeType: 'dish', derivedPortions: 0 },
              { recipeId: 'r2', recipeType: 'dish', derivedPortions: 0 }
            ]
          }
        ]
      })
      await reload([both])
      expect(tip(both)).toBe('עגבניות ועוד 1 עלה ב־25.0% ל־₪10.00 לק"ג. פתחו ושמרו כדי לעדכן.')

      // A product that rose inside a preparation of the event's dish is named too.
      rises = [{ ...rise('p2', 2000), from: 90, to: 99, changePct: 10 }]
      const prep = make('z', 'inquiry', { pricing: cache, ...withItem('r3') })
      await reload([prep])
      expect(tip(prep)).toBe('סלמון עלה ב־10.0% ל־₪99.00 לק"ג. פתחו ושמרו כדי לעדכן.')
    })

    it('does not show for a rise before computedAt or on an unused product', async () => {
      rises = [rise('p1', 500), rise('p2', 2000)]
      await reload([make('x', 'inquiry', { pricing: cache, ...withItem('r1') })])
      expect(marker()).toBeNull()
    })

    it('does not show for a finished event', async () => {
      const { grossRevenue: _g, ...old } = cache
      store.set([make('x', 'finished', { pricing: old })])
      filter().stageFilter_.set('all')
      await reload([make('x', 'finished', { pricing: old })])
      filter().stageFilter_.set('all')
      fixture.detectChanges()
      expect(marker()).toBeNull()
    })

    it('does not show for a user who may not edit money', async () => {
      canEditMoney = false
      const { grossRevenue: _g, ...old } = cache
      await reload([make('x', 'inquiry', { pricing: old })])
      expect(marker()).toBeNull()
    })

    it('the revenue column shows grossRevenue, falling back to revenue', () => {
      const ts = component as unknown as { getTotalSalePriceDisplay(e: MenuEvent): string }
      expect(ts.getTotalSalePriceDisplay(make('x', 'inquiry', { pricing: cache }))).toBe('₪11,800.00')
      const { grossRevenue: _g, ...old } = cache
      expect(ts.getTotalSalePriceDisplay(make('x', 'inquiry', { pricing: old }))).toBe('₪10,000.00')
    })
  })

  describe('the menu designs entry (plan 765)', () => {
    const button = (): HTMLButtonElement | null => fixture.nativeElement.querySelector('.header-designs-btn')
    const headerButtons = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('.ph-end > button')) as HTMLElement[]

    const switchOn = (modules: ModuleKey[]): void => {
      modulesOn.set(modules)
      fixture.detectChanges()
    }

    it('shows the button before "new menu" only with both menu_design and events', () => {
      expect(button()).toBeNull()
      switchOn(['menu_design'])
      expect(button()).toBeNull()
      switchOn(['events'])
      expect(button()).toBeNull()
      switchOn(['events', 'menu_design'])
      expect(button()?.textContent?.trim()).toBe('menu_designs')
      const buttons = headerButtons()
      const newMenu = buttons.find((b) => b.classList.contains('c-btn-primary'))!
      expect(buttons.indexOf(button()!)).toBeLessThan(buttons.indexOf(newMenu))
    })

    it('goes to /menu-design', () => {
      const router = TestBed.inject(Router)
      const navigate = spyOn(router, 'navigate').and.resolveTo(true)
      switchOn(['events', 'menu_design'])
      button()!.click()
      expect(navigate).toHaveBeenCalledWith(['/menu-design'])
    })

    for (const width of [1100, 360]) {
      it(`lies on no other part of the header at ${width}px`, () => {
        const host: HTMLElement = fixture.nativeElement
        host.style.display = 'block'
        host.style.width = `${width}px`
        document.body.appendChild(host)
        switchOn(['events', 'menu_design'])
        const mine = button()!.getBoundingClientRect()
        expect(mine.width).toBeGreaterThan(0)
        const others = [
          host.querySelector<HTMLElement>('.ph-title')!,
          host.querySelector<HTMLElement>('.ph-search')!,
          ...headerButtons().filter((b) => b !== button())
        ].map((part) => part.getBoundingClientRect())
        for (const other of others.filter((box) => box.width > 0)) {
          const overlaps =
            mine.left < other.right - 1 &&
            other.left < mine.right - 1 &&
            mine.top < other.bottom - 1 &&
            other.top < mine.bottom - 1
          expect(overlaps)
            .withContext(`${JSON.stringify(mine)} / ${JSON.stringify(other)}`)
            .toBeFalse()
        }
        host.remove()
      })
    }
  })

  describe('duplicate and templates (plan 832)', () => {
    const rowButtons = () =>
      Array.from(
        fixture.nativeElement.querySelectorAll('.c-list-row app-row-actions-menu .c-icon-btn')
      ) as HTMLElement[]
    const dialog = () => fixture.nativeElement.querySelector('app-event-copy-dialog') as HTMLElement | null

    it('the duplicate icon opens the popup in duplicate mode', () => {
      const copy = fixture.nativeElement.querySelector(
        '.c-list-row [aria-label="event_duplicate"]'
      ) as HTMLButtonElement
      expect(dialog()).toBeNull()
      copy.click()
      fixture.detectChanges()
      expect(dialog()).not.toBeNull()
      expect(dialog()!.textContent).toContain('event_copy_client_none')
    })

    it('an owner gets the save-as-template icon and the "מתבנית" header button', () => {
      expect(rowButtons().some((b) => b.getAttribute('aria-label') === 'event_save_as_template')).toBeTrue()
      expect(fixture.nativeElement.querySelector('[data-testid="event-from-template"]')).not.toBeNull()
    })

    it('save as template opens the popup in save mode', () => {
      const save = fixture.nativeElement.querySelector(
        '.c-list-row [data-testid="event-save-template"]'
      ) as HTMLButtonElement
      save.click()
      fixture.detectChanges()
      expect(dialog()?.textContent).toContain('event_template_name')
    })

    it('a user who is not an owner sees neither template control but keeps the duplicate icon', () => {
      canEditMoney = false
      fixture = TestBed.createComponent(MenuLibraryListComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
      expect(fixture.nativeElement.querySelector('[data-testid="event-save-template"]')).toBeNull()
      expect(fixture.nativeElement.querySelector('[data-testid="event-from-template"]')).toBeNull()
      expect(fixture.nativeElement.querySelector('.c-list-row [aria-label="event_duplicate"]')).not.toBeNull()
    })

    it('renders the popup outside .menu-library-container', () => {
      ;(fixture.nativeElement.querySelector('.c-list-row [aria-label="event_duplicate"]') as HTMLButtonElement).click()
      fixture.detectChanges()
      expect(dialog()?.closest('.menu-library-container')).toBeNull()
    })
  })

  it('gives every header action its own cell, so none hides another (plan 1034)', () => {
    const header = fixture.nativeElement.querySelector('app-page-header .ph-end') as HTMLElement
    const actions = Array.from(header.children).filter((e) => !e.hasAttribute('header-leading'))
    const cells = actions.map((e) => getComputedStyle(e).gridColumnStart)
    expect(new Set(cells).size).toBe(actions.length)
  })

  describe('new-inquiry window placement (plan 460)', () => {
    it('renders the dialog outside .menu-library-container, whose backdrop-filter would shrink its overlay', () => {
      const open = component as unknown as { isInquiryOpen_: { set(v: boolean): void } }
      expect(fixture.nativeElement.querySelector('app-new-inquiry-dialog')).toBeNull()
      open.isInquiryOpen_.set(true)
      fixture.detectChanges()
      const dialog = fixture.nativeElement.querySelector('app-new-inquiry-dialog') as HTMLElement | null
      expect(dialog).not.toBeNull()
      expect(dialog?.closest('.menu-library-container')).toBeNull()
      expect(dialog?.querySelector('.c-modal-overlay')).not.toBeNull()
    })
  })
})
