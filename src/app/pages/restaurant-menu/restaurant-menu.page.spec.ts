import { ComponentFixture, TestBed } from '@angular/core/testing'
import { Component, input, output, signal, WritableSignal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { RestaurantMenuPage } from './restaurant-menu.page'
import { MenuDishDialogComponent } from './components/menu-dish-dialog/menu-dish-dialog.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuDishCostService, type MenuDishCost } from '@services/menu-dish-cost.service'
import { PermissionService } from '@services/permission.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { BusinessService } from '@services/business.service'
import { TranslationService } from '@services/translation.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserMsgService } from '@services/user-msg.service'
import { NotificationsService } from '@services/notifications.service'
import { TaxonomyStore } from '@services/taxonomy-store.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ReturnToService } from '@services/return-to.service'
import type { MenuDish } from '@models/menu-dish.model'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TOOLTIP_HOVER_DELAY_MS } from 'src/app/shared/tooltip/tooltip.directive'
import { stubPhoneWidth } from 'src/testing/phone-width'

@Component({ selector: 'app-menu-dish-dialog', standalone: true, template: '<div data-testid="dialog-stub"></div>' })
class DialogStub {
  readonly dish = input<MenuDish | null>(null)
  readonly closed = output<void>()
}

@Component({
  selector: 'app-partial-cost-badge',
  standalone: true,
  template: '<span data-testid="partial-badge"></span>'
})
class BadgeStub {
  readonly missing = input<unknown[]>([])
}

const dish = (_id: string, extra: Partial<MenuDish> = {}): MenuDish =>
  ({
    _id,
    name: 'מנה ' + _id,
    costSource: 'typed',
    typedCost: 10,
    priceWithVat: 118,
    active: true,
    // Plan 884: accepted at its current cost, so a dish is neither baselined on load nor marked.
    costSnapshot: { cost: extra.typedCost ?? 10, left: 90, at: 1 },
    ...extra
  }) as MenuDish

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

describe('RestaurantMenuPage (plan 725)', () => {
  // The Karma frame is wider than a phone since plan 874 (≤599px); these cases check the phone layout.
  beforeEach(() => stubPhoneWidth())

  let fixture: ComponentFixture<RestaurantMenuPage>
  let dishes_: WritableSignal<MenuDish[]>
  let loadFailed_: WritableSignal<boolean>
  let data: jasmine.SpyObj<MenuDishDataService>
  let confirm: jasmine.SpyObj<ConfirmModalService>
  let sendAlert: jasmine.Spy
  let leaveFor: jasmine.Spy

  const el = (): HTMLElement => fixture.nativeElement
  const rows = () => Array.from(el().querySelectorAll('[data-testid="menu-dish-row"]')) as HTMLElement[]
  const flush = async () => {
    await fixture.whenStable()
    fixture.detectChanges()
  }

  const costOf = (d: MenuDish): MenuDishCost => {
    if (d._id.startsWith('gone')) return { state: 'missing', costPerPortion: null, missing: [] }
    if (d.costSource === 'components') {
      const sum = (d.components ?? []).reduce((total, c) => total + c.amount, 0)
      return { state: 'costed', costPerPortion: sum, missing: [] }
    }
    if (d.costSource === 'units') return { state: 'units', costPerPortion: null, missing: [] }
    if (d.costSource === 'recipe') {
      return { state: 'partial', costPerPortion: 4, missing: [{ kind: 'unpriced', name: 'x', recipeIds: [] }] }
    }
    return { state: 'costed', costPerPortion: d.typedCost ?? 0, missing: [] }
  }

  async function setup(
    list: MenuDish[],
    opts: { staff?: boolean; settings?: Record<string, unknown>; words?: Record<string, string> } = {}
  ): Promise<void> {
    dishes_ = signal(list)
    loadFailed_ = signal(false)
    data = Object.assign(jasmine.createSpyObj('MenuDishDataService', ['load', 'updateDish']), {
      allDishes_: dishes_,
      loadFailed_
    }) as unknown as jasmine.SpyObj<MenuDishDataService>
    data.load.and.resolveTo()
    data.updateDish.and.callFake((d: MenuDish) => {
      dishes_.update((l) => l.map((x) => (x._id === d._id ? d : x)))
      return Promise.resolve(d)
    })
    confirm = jasmine.createSpyObj('ConfirmModalService', ['open'])
    const translation = jasmine.createSpyObj<TranslationService>('TranslationService', ['translate'])
    translation.translate.and.callFake((k: string | undefined) => opts.words?.[k ?? ''] ?? k ?? '')
    leaveFor = jasmine.createSpy('leaveFor').and.resolveTo(true)
    sendAlert = jasmine.createSpy('sendMenuCostAlert').and.resolveTo()
    const cost = {
      costOf,
      // Plan 884: the real compare rules, over the stubbed numbers.
      snapshotOf: (d: MenuDish) => MenuDishCostService.prototype.snapshotOf.call(cost, d, 2),
      costChange: (d: MenuDish) => MenuDishCostService.prototype.costChange.call(cost, d),
      netPrice: (d: MenuDish) => (d.priceWithVat == null ? null : d.priceWithVat / 1.18),
      leftPerDish: (d: MenuDish) => {
        const { state, costPerPortion } = costOf(d)
        if (state !== 'costed' || d.priceWithVat == null) return null
        return Math.round((d.priceWithVat / 1.18 - costPerPortion!) * 100) / 100
      },
      commissionPct: (p: 'wolt' | 'tenbis') => {
        const c = (opts.settings?.['deliveryCommission'] ?? {}) as { woltPct?: number; tenBisPct?: number }
        return (p === 'wolt' ? c.woltPct : c.tenBisPct) ?? 0
      },
      commissionOf: (d: MenuDish, p: 'wolt' | 'tenbis') =>
        d.priceWithVat == null ? null : Math.round((d.priceWithVat / 1.18) * cost.commissionPct(p)) / 100,
      leftOnPlatform: (d: MenuDish, p: 'wolt' | 'tenbis') => {
        const { state, costPerPortion } = costOf(d)
        const commission = cost.commissionOf(d, p)
        if (state !== 'costed' || commission == null) return null
        return Math.round((d.priceWithVat! / 1.18 - commission - costPerPortion!) * 100) / 100
      },
      platformPrice: (d: MenuDish) => (d.priceWithVat == null ? null : 157.33),
      foodTargetPct: () => 32,
      foodCostPct: (d: MenuDish) => {
        const { state, costPerPortion } = costOf(d)
        if (state !== 'costed' || d.priceWithVat == null) return null
        return (costPerPortion! / (d.priceWithVat / 1.18)) * 100
      },
      isOverTarget: (d: MenuDish) => {
        const pct = cost.foodCostPct(d)
        return pct != null && pct > 32
      }
    }
    TestBed.configureTestingModule({
      imports: [RestaurantMenuPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: MenuDishDataService, useValue: data },
        { provide: ProductDataService, useValue: catalog },
        { provide: RecipeDataService, useValue: catalog },
        { provide: DishDataService, useValue: catalog },
        { provide: MenuDishCostService, useValue: cost },
        { provide: PermissionService, useValue: { isStaff_: signal(!!opts.staff) } },
        { provide: MetadataRegistryService, useValue: { courses_: signal([{ key: 'starter' }, { key: 'main' }]) } },
        {
          provide: BusinessService,
          useValue: { business_: signal(opts.settings ? { settings: opts.settings } : null), loaded_: signal(true) }
        },
        { provide: TaxonomyStore, useValue: { isLoaded_: signal(true) } },
        { provide: KitchenStateService, useValue: { recipesById_: signal(new Map([['r1', { _id: 'r1' }]])) } },
        { provide: ReturnToService, useValue: { leaveFor } },
        { provide: NotificationsService, useValue: { sendMenuCostAlert: sendAlert } },
        { provide: TranslationService, useValue: translation },
        { provide: ConfirmModalService, useValue: confirm },
        {
          provide: UserMsgService,
          useValue: jasmine.createSpyObj('UserMsgService', ['onSetSuccessMsg', 'onSetErrorMsg'])
        }
      ]
    })
    TestBed.overrideComponent(RestaurantMenuPage, {
      remove: { imports: [MenuDishDialogComponent, PartialCostBadgeComponent] },
      add: { imports: [DialogStub, BadgeStub] }
    })
    fixture = TestBed.createComponent(RestaurantMenuPage)
    fixture.detectChanges()
    await flush()
  }

  it('staff see the dishes with name and course only: no money cell, no write control, no owner-only notice', async () => {
    await setup([dish('1', { course: 'main' }), dish('2', { course: 'starter' })], { staff: true })
    expect(el().querySelector('[data-testid="restaurant-menu-owner-only"]')).toBeNull()
    expect(rows().length).toBe(2)
    expect(rows()[0].textContent).toContain('מנה 2')
    expect(rows()[0].textContent).toContain('starter')
    expect(rows()[0].textContent).not.toContain('118')
    for (const id of [
      'menu-dish-price',
      'menu-dish-net',
      'menu-dish-cost',
      'menu-dish-left',
      'menu-dish-profit-pct',
      'menu-dish-add',
      'menu-dish-remove',
      'menu-dish-restore',
      'menu-dish-confirm-price',
      'menu-dish-recipe-link'
    ]) {
      expect(el().querySelector(`[data-testid="${id}"]`))
        .withContext(id)
        .toBeNull()
    }
    expect(data.load).toHaveBeenCalled()
  })

  it('staff in a business with no dish see the empty message', async () => {
    await setup([], { staff: true })
    expect(el().querySelector('[data-testid="restaurant-menu-staff-empty"]')?.textContent).toContain(
      'restaurant_menu_empty'
    )
  })

  it('an empty menu says so and offers the add button', async () => {
    await setup([])
    expect(el().textContent).toContain('restaurant_menu_empty')
    expect(rows().length).toBe(0)
  })

  it('ADR 0041: a dish loaded from a file is marked as an estimate until its note is cleared', async () => {
    await setup([dish('a', { note: 'kitchen_pack_dish_note עם לחם' }), dish('b', { note: 'עם לחם' })])
    const marks = () => rows().map((r) => !!r.querySelector('[data-testid="menu-dish-estimate"]'))
    expect(marks()).toEqual([true, false])
    dishes_.update((l) => l.map((d) => ({ ...d, note: '' })))
    fixture.detectChanges()
    expect(marks()).toEqual([false, false])
  })

  it('a row shows the price, the net price, the cost and what is left', async () => {
    await setup([dish('1')])
    expect(rows().length).toBe(1)
    const row = rows()[0]
    expect(row.querySelector('[data-testid="menu-dish-price"]')?.textContent).toContain('118')
    expect(row.querySelector('[data-testid="menu-dish-net"]')?.textContent?.trim()).toBe('₪100.00')
    expect(row.querySelector('[data-testid="menu-dish-cost"]')?.textContent).toContain('10')
    expect(row.querySelector('[data-testid="menu-dish-left"]')?.textContent).toContain('90')
  })

  describe('plan 884: a cost that changed since the menu was built', () => {
    const WORDS = {
      menu_dish_cost_changed_hint: 'עלות {{costFrom}}>{{costTo}} רווח {{profitFrom}}>{{profitTo}}',
      menu_dish_cost_changed_hint_no_price: 'עלות {{costFrom}}>{{costTo}}'
    }
    const nameCell = (i = 0) => rows()[i].querySelector<HTMLElement>('.rm-row__cell--name')!
    const confirmButton = (i = 0) =>
      rows()[i].querySelector<HTMLButtonElement>('[data-testid="menu-dish-confirm-price"]')
    const changed = dish('1', { name: 'א', typedCost: 12, costSnapshot: { cost: 10, left: 90, at: 1 } })
    const hoverText = (target: HTMLElement) => {
      jasmine.clock().install()
      target.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      jasmine.clock().tick(TOOLTIP_HOVER_DELAY_MS)
      const text = document.body.querySelector('.c-tooltip')?.textContent?.trim()
      target.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
      jasmine.clock().uninstall()
      return text
    }

    it('marks the changed row with old → new cost and profit; an unchanged row has neither', async () => {
      await setup([changed, dish('2', { name: 'ב' })], { words: WORDS })
      expect(rows()[0].classList).toContain('c-list-row--changed')
      expect(nameCell(0).getAttribute('tabindex')).toBe('0')
      expect(hoverText(nameCell(0))).toBe('עלות ₪10.00>₪12.00 רווח ₪90.00>₪88.00')
      expect(confirmButton(0)).not.toBeNull()
      expect(rows()[1].classList).not.toContain('c-list-row--changed')
      expect(nameCell(1).getAttribute('tabindex')).toBeNull()
      expect(hoverText(nameCell(1))).toBe('ב')
      expect(confirmButton(1)).toBeNull()
    })

    it('a dish with no price drops the profit part', async () => {
      await setup([{ ...changed, priceWithVat: undefined }], { words: WORDS })
      expect(hoverText(nameCell())).toBe('עלות ₪10.00>₪12.00')
    })

    it('sends one alert for the changed dish', async () => {
      await setup([changed, dish('2')])
      expect(sendAlert).toHaveBeenCalledOnceWith({
        dishId: '1',
        dishName: 'א',
        costFrom: 10,
        costTo: 12,
        profitFrom: 90,
        profitTo: 88
      })
      expect(data.updateDish).not.toHaveBeenCalled()
    })

    it('«אישור המחיר» stores a new snapshot and clears the marker', async () => {
      await setup([changed])
      confirmButton()!.click()
      await flush()
      expect(data.updateDish).toHaveBeenCalledOnceWith(
        jasmine.objectContaining({ _id: '1', costSnapshot: { cost: 12, left: 88, at: 2 } })
      )
      expect(rows()[0].classList).not.toContain('c-list-row--changed')
      expect(confirmButton()).toBeNull()
    })

    it('a dish with no snapshot is stored silently on load and not marked or alerted', async () => {
      await setup([dish('1', { costSnapshot: undefined }), dish('2', { costSource: 'units', costSnapshot: undefined })])
      expect(data.updateDish).toHaveBeenCalledOnceWith(
        jasmine.objectContaining({ _id: '1', costSnapshot: { cost: 10, left: 90, at: 2 } })
      )
      expect(rows().some((r) => r.classList.contains('c-list-row--changed'))).toBeFalse()
      expect(sendAlert).not.toHaveBeenCalled()
    })

    it('staff get no snapshot and no alert', async () => {
      await setup([changed, dish('2', { costSnapshot: undefined })], { staff: true })
      expect(data.updateDish).not.toHaveBeenCalled()
      expect(sendAlert).not.toHaveBeenCalled()
    })
  })

  it('plan 883: a components dish shows its summed cost; a gone old recipe or product says which', async () => {
    const components = [
      { kind: 'recipe' as const, id: 'r', amount: 7, unit: 'unit' },
      { kind: 'product' as const, id: 'p', amount: 6, unit: 'kg' }
    ]
    await setup([
      dish('1', { name: 'א', costSource: 'components', typedCost: undefined, components }),
      dish('gone-recipe', { name: 'ב', costSource: 'recipe', recipeId: 'r' }),
      dish('gone-product', { name: 'ג', costSource: 'product', productId: 'p' })
    ])
    const cost = (i: number) => rows()[i].querySelector('[data-testid="menu-dish-cost"]')?.textContent?.trim()
    expect(cost(0)).toContain('₪13.00')
    expect(cost(1)).toBe('menu_dish_recipe_gone')
    expect(cost(2)).toBe('menu_dish_product_gone')
  })

  it('a partial dish shows the badge and «לא מלא»; a units dish shows «ללא עלות»', async () => {
    await setup([dish('1', { costSource: 'recipe', recipeId: 'r' }), dish('2', { costSource: 'units' })])
    const [partial, units] = rows()
    expect(partial.querySelector('[data-testid="partial-badge"]')).not.toBeNull()
    expect(partial.querySelector('[data-testid="menu-dish-left"]')?.textContent).toContain('menu_dish_left_unknown')
    expect(units.querySelector('[data-testid="menu-dish-cost"]')?.textContent).toContain('menu_dish_no_cost')
    expect(units.querySelector('[data-testid="menu-dish-left"]')?.textContent).toContain('menu_dish_left_unknown')
  })

  it('rows follow the course order, then the name; the search filters by name', async () => {
    await setup([
      dish('1', { name: 'ב', course: 'main' }),
      dish('2', { name: 'א', course: 'main' }),
      dish('3', { name: 'ת', course: 'starter' })
    ])
    expect(rows().map((r) => r.querySelector('.rm-row__cell--name')?.textContent?.trim())).toEqual(['ת', 'א', 'ב'])
    ;(fixture.componentInstance as unknown as { searchQuery_: WritableSignal<string> }).searchQuery_.set('ב')
    fixture.detectChanges()
    expect(rows().length).toBe(1)
  })

  it('the add button opens the dish popup', async () => {
    await setup([dish('1')])
    ;(el().querySelector('[data-testid="menu-dish-add"]') as HTMLButtonElement).click()
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="dialog-stub"]')).not.toBeNull()
  })

  it('remove: cancel keeps the dish; confirm sets active false; the removed toggle lists it and restore brings it back', async () => {
    await setup([dish('1')])
    const remove = () => (el().querySelector('[data-testid="menu-dish-remove"]') as HTMLButtonElement).click()
    confirm.open.and.resolveTo(false)
    remove()
    await flush()
    expect(data.updateDish).not.toHaveBeenCalled()
    expect(rows().length).toBe(1)

    confirm.open.and.resolveTo(true)
    remove()
    await flush()
    expect(data.updateDish).toHaveBeenCalledWith(jasmine.objectContaining({ _id: '1', active: false }))
    expect(rows().length).toBe(0)

    ;(el().querySelector('[data-testid="menu-dish-show-removed"]') as HTMLInputElement).click()
    await flush()
    expect(rows().length).toBe(1)
    ;(el().querySelector('[data-testid="menu-dish-restore"]') as HTMLButtonElement).click()
    await flush()
    expect(data.updateDish).toHaveBeenCalledWith(jasmine.objectContaining({ _id: '1', active: true }))
  })

  // Plan 748: filters in the panel, plain titles and numbers, a profit percent column, icon actions.

  const chip = (label: string): HTMLInputElement => {
    const chips = Array.from(el().querySelectorAll('.filter-panel [data-testid="menu-dish-type-chip"]'))
    return chips.find((c) => c.textContent?.trim() === label)!.querySelector('input')!
  }
  const names = () => rows().map((r) => r.querySelector('.rm-row__cell--name')?.textContent?.trim())
  const clearButton = () => el().querySelector('[data-testid="menu-dish-clear-filters"]') as HTMLButtonElement | null
  /** Categories start collapsed when the test frame is tablet width or narrower. */
  const openTypes = () => {
    if (el().querySelector('[data-testid="menu-dish-type-chip"]')) return
    ;(el().querySelector('[data-testid="menu-dish-type-category"]') as HTMLButtonElement).click()
    fixture.detectChanges()
  }
  const typed = [
    dish('1', { name: 'א', course: 'starter' }),
    dish('2', { name: 'ב', course: 'main' }),
    dish('3', { name: 'ג' })
  ]

  it('the type chips and the removed toggle sit in the filter panel, not in the column titles', async () => {
    await setup(typed)
    openTypes()
    expect(el().querySelector('.rm-row__filters')).toBeNull()
    expect(el().querySelector('.table-header input')).toBeNull()
    expect(el().querySelector('.table-header .c-chip')).toBeNull()
    const panel = el().querySelector('.filter-panel')!
    expect(panel.querySelector('[data-testid="menu-dish-show-removed"]')).not.toBeNull()
    expect(
      Array.from(panel.querySelectorAll('[data-testid="menu-dish-type-chip"]')).map((c) => c.textContent?.trim())
    ).toEqual(['starter', 'main', 'menu_dish_no_type'])
  })

  it('the sliders button opens and closes the filter panel', async () => {
    localStorage.removeItem('list-panel:restaurant-menu')
    await setup(typed)
    const toggle = el().querySelector('.open-panel-btn') as HTMLButtonElement
    const before = toggle.getAttribute('aria-expanded')
    toggle.click()
    fixture.detectChanges()
    expect(toggle.getAttribute('aria-expanded')).not.toBe(before)
    localStorage.removeItem('list-panel:restaurant-menu')
  })

  it('picking two types lists both, «ללא סוג מנה» lists dishes with no type, «נקה סינון» lists all again', async () => {
    await setup(typed)
    openTypes()
    expect(clearButton()).toBeNull()
    chip('starter').click()
    chip('main').click()
    fixture.detectChanges()
    expect(names()).toEqual(['א', 'ב'])
    expect(el().querySelector('.c-filter-category-count')?.textContent?.trim()).toBe('2')
    chip('starter').click()
    chip('main').click()
    chip('menu_dish_no_type').click()
    fixture.detectChanges()
    expect(names()).toEqual(['ג'])
    clearButton()!.click()
    fixture.detectChanges()
    expect(names()).toEqual(['א', 'ב', 'ג'])
    expect(chip('menu_dish_no_type').checked).toBeFalse()
    expect(el().querySelector('.c-filter-category-count')).toBeNull()
    expect(clearButton()).toBeNull()
  })

  it('«נקה סינון» also turns the removed toggle off', async () => {
    await setup([dish('1'), dish('2', { active: false })])
    const removed = () => el().querySelector('[data-testid="menu-dish-show-removed"]') as HTMLInputElement
    removed().click()
    fixture.detectChanges()
    expect(names()).toEqual(['מנה 2'])
    clearButton()!.click()
    fixture.detectChanges()
    expect(removed().checked).toBeFalse()
    expect(names()).toEqual(['מנה 1'])
  })

  it('a filter that matches nothing says so', async () => {
    await setup([dish('1', { course: 'main' }), dish('2', { course: 'starter', active: false })])
    openTypes()
    chip('starter').click()
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="restaurant-menu-no-match"]')).not.toBeNull()
  })

  it('a picked type that no dish uses any more is dropped from the filter', async () => {
    await setup(typed)
    openTypes()
    chip('main').click()
    fixture.detectChanges()
    expect(names()).toEqual(['ב'])
    dishes_.set(typed.filter((d) => d.course !== 'main'))
    fixture.detectChanges()
    expect(names()).toEqual(['א', 'ג'])
    expect(clearButton()).toBeNull()
  })

  describe('plan 866: sold through a delivery platform', () => {
    const WORDS = {
      menu_platform_profit_tip: 'עמלת {{platform}} {{commission}} · מחיר בפלטפורמה לשמירת הרווח {{price}}',
      delivery_platform_wolt: 'Wolt'
    }
    const choice = () => el().querySelector('[data-testid="menu-dish-sold-through"]')
    const left = (i = 0) => rows()[i].querySelector<HTMLElement>('[data-testid="menu-dish-left"]')!
    const pct = (i = 0) => rows()[i].querySelector<HTMLElement>('[data-testid="menu-dish-profit-pct"]')!
    const pick = (value: string) => {
      ;(fixture.componentInstance as unknown as { soldThrough_: WritableSignal<string> }).soldThrough_.set(value)
      fixture.detectChanges()
    }

    it('the choice is hidden with no commission and shown with one', async () => {
      await setup([dish('1')], { settings: { deliveryCommission: { woltPct: 0, tenBisPct: 0 } } })
      expect(choice()).toBeNull()
      fixture.destroy()
      TestBed.resetTestingModule()
      await setup([dish('1')], { settings: { deliveryCommission: { woltPct: 25, tenBisPct: 0 } } })
      expect(choice()).not.toBeNull()
    })

    it('Wolt changes the profit and the profit percent and puts the tooltip on the profit; the room restores them', async () => {
      await setup([dish('1')], {
        words: WORDS,
        settings: { deliveryCommission: { woltPct: 25, tenBisPct: 0 } }
      })
      expect(left().textContent).toContain('90.00')
      expect(left().getAttribute('tabindex')).toBeNull()
      pick('wolt')
      expect(left().textContent).toContain('65.00')
      expect(pct().textContent).toContain('65.0')
      expect(left().getAttribute('tabindex')).toBe('0')
      pick('room')
      expect(left().textContent).toContain('90.00')
      expect(pct().textContent).toContain('90.0')
      expect(left().getAttribute('tabindex')).toBeNull()
    })

    it('a partial-cost dish keeps its text on a platform', async () => {
      await setup([dish('1', { costSource: 'recipe', recipeId: 'r' })], {
        settings: { deliveryCommission: { woltPct: 25, tenBisPct: 0 } }
      })
      pick('wolt')
      expect(left().textContent).toContain('menu_dish_left_unknown')
      expect(left().getAttribute('tabindex')).toBeNull()
    })
  })

  describe('plan 759: VAT in the shared tooltip', () => {
    const WORDS = {
      restaurant_menu_vat_rate: 'מע"מ {{rate}}%',
      restaurant_menu_vat_none: 'עוסק פטור — אין מע"מ',
      restaurant_menu_vat_amount: 'מע"מ: {{amount}}'
    }
    const tip = () => document.body.querySelector('.c-tooltip')?.textContent?.trim() ?? null
    const netCell = (i = 0) => rows()[i].querySelector<HTMLElement>('[data-testid="menu-dish-net"]')!
    const title = () => el().querySelector<HTMLElement>('[data-testid="restaurant-menu-net-title"]')!
    const hover = (target: HTMLElement) => {
      target.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
      jasmine.clock().tick(TOOLTIP_HOVER_DELAY_MS)
    }
    const leave = (target: HTMLElement) =>
      target.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))

    afterEach(() => {
      jasmine.clock().uninstall()
      fixture.destroy()
      document.body.querySelectorAll('.c-tooltip').forEach((n) => n.remove())
    })

    it('hovering a net price says the dish VAT: the price with VAT minus the price without, money-rounded', async () => {
      await setup([dish('1', { name: 'א', priceWithVat: 100 }), dish('2', { name: 'ב' })], { words: WORDS })
      jasmine.clock().install()
      // 100 − 100 / 1.18 = 15.2542…
      hover(netCell(0))
      expect(tip()).toBe('מע"מ: ₪15.25')
      leave(netCell(0))
      expect(tip()).toBeNull()
      hover(netCell(1))
      expect(tip()).toBe('מע"מ: ₪18.00')
    })

    it('the column title says the rate in the same tooltip, and no native title carries a VAT note', async () => {
      await setup([dish('1')], { words: WORDS, settings: { dealerType: 'murshe', vatRatePct: 17 } })
      jasmine.clock().install()
      hover(title())
      expect(tip()).toBe('מע"מ 17%')
      expect(title().getAttribute('title')).toBeNull()
      expect(netCell().getAttribute('title')).toBeNull()
      const titles = Array.from(el().querySelectorAll('[title]')).map((n) => n.getAttribute('title')!)
      expect(titles.filter((t) => t.includes('מע"מ'))).toEqual([])
      expect(netCell().tabIndex).toBe(0)
    })

    it('a dealer without VAT (patur) reads «עוסק פטור — אין מע"מ» on the title and on a dish', async () => {
      await setup([dish('1')], { words: WORDS, settings: { dealerType: 'patur' } })
      jasmine.clock().install()
      hover(title())
      expect(tip()).toBe('עוסק פטור — אין מע"מ')
      leave(title())
      hover(netCell())
      expect(tip()).toBe('עוסק פטור — אין מע"מ')
    })

    it('a dish without a price has no VAT hint', async () => {
      await setup([dish('1', { priceWithVat: undefined })], { words: WORDS })
      jasmine.clock().install()
      hover(netCell())
      expect(tip()).toBeNull()
      expect(netCell().getAttribute('tabindex')).toBeNull()
    })
  })

  it('the column titles are the new ones and the VAT note is not written beside them', async () => {
    await setup([dish('1')])
    const titles = Array.from(el().querySelectorAll('.table-header .c-grid-header-cell'))
    expect(titles.map((t) => t.textContent?.trim())).toEqual([
      'menu_dish_name',
      'menu_dish_col_type',
      'menu_dish_price_with_vat',
      'menu_dish_col_net',
      'menu_dish_cost_per_portion',
      'menu_dish_col_profit',
      'menu_dish_col_profit_pct',
      ''
    ])
    expect(titles[3].getAttribute('title')).toBeNull()
    expect(el().textContent).not.toContain('restaurant_menu_vat')
  })

  it('net 100 and cost 25: the net is a number only, profit 75 and profit percent 75.0%', async () => {
    await setup([dish('1', { typedCost: 25 })])
    const cell = (id: string) => rows()[0].querySelector(`[data-testid="${id}"]`)?.textContent?.trim()
    expect(cell('menu-dish-net')).not.toContain('menu_dish_net_price')
    expect(cell('menu-dish-net')).toBe('₪100.00')
    expect(cell('menu-dish-left')).toBe('₪75.00')
    expect(cell('menu-dish-profit-pct')).toBe('75.0%')
  })

  it('the profit percent says «לא מלא» for a priced dish with no full cost, and «—» without a price', async () => {
    await setup([
      dish('1', { name: 'א', costSource: 'recipe', recipeId: 'r' }),
      dish('2', { name: 'ב', costSource: 'units' }),
      dish('3', { name: 'ג', priceWithVat: undefined })
    ])
    expect(rows().map((r) => r.querySelector('[data-testid="menu-dish-profit-pct"]')?.textContent?.trim())).toEqual([
      'menu_dish_left_unknown',
      'menu_dish_left_unknown',
      '—'
    ])
  })

  it('an over-target dish shows the amber chip; an under-target and a partial-cost dish do not', async () => {
    await setup([
      dish('1', { name: 'א', typedCost: 40 }),
      dish('2', { name: 'ב', typedCost: 25 }),
      dish('3', { name: 'ג', costSource: 'recipe', recipeId: 'r' })
    ])
    const chip = (i: number) => rows()[i].querySelector('[data-testid="menu-dish-over-target"]')
    expect(chip(0)?.textContent?.trim()).toBe('menu_dish_over_target')
    expect(chip(0)?.classList).toContain('c-chip--amber')
    expect(chip(1)).toBeNull()
    expect(chip(2)).toBeNull()
  })

  describe('plan 895: the row opens the dish, the name links to its recipe', () => {
    const withRecipe = dish('1', {
      costSource: 'components',
      components: [
        { kind: 'product', id: 'p1', amount: 1, unit: 'kg' },
        { kind: 'recipe', id: 'r1', amount: 1, unit: 'unit' }
      ]
    })
    const dialogOpen = () => el().querySelector('[data-testid="dialog-stub"]') !== null
    const click = (target: Element) => {
      ;(target as HTMLElement).click()
      fixture.detectChanges()
    }

    it('a click on the type, price or cost cell opens the dish popup', async () => {
      await setup([withRecipe])
      for (const testId of ['menu-dish-price', 'menu-dish-cost']) {
        click(rows()[0].querySelector(`[data-testid="${testId}"]`)!)
        expect(dialogOpen()).withContext(testId).toBeTrue()
        fixture.componentInstance['closeForm']()
        fixture.detectChanges()
      }
      click(rows()[0].querySelector('.rm-row__cell:not(.rm-row__cell--name):not(.rm-row__num)')!)
      expect(dialogOpen()).toBeTrue()
    })

    it('a click on the name link does not open the popup and leaves for the recipe with the menu as return', async () => {
      await setup([withRecipe])
      const link = rows()[0].querySelector<HTMLAnchorElement>('[data-testid="menu-dish-recipe-link"]')!
      click(link)
      expect(dialogOpen()).toBeFalse()
      expect(leaveFor).toHaveBeenCalledOnceWith(['/recipe-builder', 'r1'], {
        queryParams: { returnUrl: '/restaurant-menu' }
      })
    })

    it('the name is an anchor to the recipe route carrying returnUrl=/restaurant-menu', async () => {
      await setup([withRecipe])
      const href = rows()[0].querySelector('[data-testid="menu-dish-recipe-link"]')!.getAttribute('href')!
      expect(href).toContain('/recipe-builder/r1')
      expect(decodeURIComponent(href)).toContain('returnUrl=/restaurant-menu')
    })

    it('a dish with no recipe, or a deleted recipe, shows plain text', async () => {
      await setup([
        dish('1'),
        dish('2', { costSource: 'components', components: [{ kind: 'product', id: 'p1', amount: 1, unit: 'kg' }] }),
        dish('3', { costSource: 'recipe', recipeId: 'deleted' })
      ])
      expect(rows().length).toBe(3)
      expect(el().querySelectorAll('[data-testid="menu-dish-recipe-link"]').length).toBe(0)
    })

    it('the remove button opens only the confirmation, not the popup', async () => {
      await setup([withRecipe])
      confirm.open.and.resolveTo(false)
      click(rows()[0].querySelector('[data-testid="menu-dish-remove"]')!)
      expect(confirm.open).toHaveBeenCalledTimes(1)
      expect(dialogOpen()).toBeFalse()
    })

    it('Enter on the focused row opens the popup; the row is a Tab stop; there is no pencil', async () => {
      await setup([withRecipe])
      const row = rows()[0]
      expect(row.getAttribute('tabindex')).toBe('0')
      expect(row.classList).toContain('c-list-row--link')
      expect(row.querySelector('[data-testid="menu-dish-edit"]')).toBeNull()
      row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      fixture.detectChanges()
      expect(dialogOpen()).toBeTrue()
    })
  })

  it('each row has a remove icon button, a removed dish a restore icon', async () => {
    await setup([dish('1'), dish('2', { active: false })])
    const expectIcon = (testId: string, icon: string, label: string) => {
      const button = rows()[0].querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement
      expect(button.classList).withContext(testId).toContain('c-icon-btn')
      expect(button.querySelector('lucide-icon')?.getAttribute('name')).withContext(testId).toBe(icon)
      expect(button.textContent?.trim()).withContext(testId).toBe('')
      expect(button.getAttribute('aria-label')).withContext(testId).toBe(label)
    }
    expectIcon('menu-dish-remove', 'trash-2', 'menu_dish_remove')
    expect(rows()[0].querySelector('[data-testid="menu-dish-remove"]')?.classList).toContain('danger')
    ;(el().querySelector('[data-testid="menu-dish-show-removed"]') as HTMLInputElement).click()
    fixture.detectChanges()
    expectIcon('menu-dish-restore', 'rotate-ccw', 'menu_dish_restore')
    expect(rows()[0].querySelector('[data-testid="menu-dish-remove"]')).toBeNull()
  })

  it('a failed load shows the error with a retry that loads again', async () => {
    await setup([])
    loadFailed_.set(true)
    fixture.detectChanges()
    expect(el().querySelector('[data-testid="restaurant-menu-error"]')?.textContent).toContain(
      'restaurant_menu_load_failed'
    )
    ;(el().querySelector('[data-testid="restaurant-menu-retry"]') as HTMLButtonElement).click()
    await flush()
    expect(data.load).toHaveBeenCalledTimes(2)
  })
})
