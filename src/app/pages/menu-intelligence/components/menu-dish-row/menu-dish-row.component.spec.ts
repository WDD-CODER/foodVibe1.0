import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FormBuilder, type FormGroup } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { MenuDishRowComponent } from './menu-dish-row.component'
import { EventPlanService } from '../../../../core/engine/event-plan.service'
import { TranslationService } from '@services/translation.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { PermissionService } from '@services/permission.service'
import type { Recipe } from '@models/recipe.model'
import type { MissingItem } from 'src/app/core/engine/event-plan.types'
import { computed, signal } from '@angular/core'

const missing_ = signal<MissingItem[]>([])

describe('MenuDishRowComponent coefficient (plan 441)', () => {
  let fixture: ComponentFixture<MenuDishRowComponent>
  let component: MenuDishRowComponent
  let group: FormGroup

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? ''
  const box = (): HTMLInputElement => (fixture.nativeElement as HTMLElement).querySelector('.dish-coefficient-input')!
  const type = (value: string): void => {
    const el = box()
    el.value = value
    el.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 0, partial: false }) } },
        {
          provide: RecipeCostService,
          useValue: {
            computeRecipeCostStatus: () => ({ cost: 0, partial: missing_().length > 0, missing: missing_() })
          }
        },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        {
          provide: TranslationService,
          useValue: { translate: (k: string) => (k === 'per_diner_in_unit' ? '{{unit}} לסועד' : k) }
        }
      ]
    }).compileComponents()
    group = TestBed.inject(FormBuilder).group({
      recipeId: ['r1'],
      recipeType: ['dish'],
      sell_price: [0],
      food_cost_money: [0],
      serving_portions: [1],
      coefficient_override: [null as number | null]
    })
    fixture = TestBed.createComponent(MenuDishRowComponent)
    component = fixture.componentInstance
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('isMetaExpanded', true)
    fixture.componentRef.setInput('activeFields', ['serving_portions'])
    fixture.componentRef.setInput('portionInfo', {
      portions: 127,
      coefficient: 1.265,
      overridden: false,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
  })

  it('shows the default coefficient with three decimals and the portions (plan 915)', () => {
    expect(box().value).toBe('1.265')
    expect(text()).toContain('event_portions')
    expect(text()).toContain('127')
    expect(text()).not.toContain('coefficient_manual')
  })

  it('prices the dish for the open event, so its saved supplier moves count (plan 925)', () => {
    const costFor = spyOn(TestBed.inject(EventPlanService), 'costFor').and.returnValue({ cost: 77, partial: false })
    fixture.componentRef.setInput('eventId', 'e1')
    fixture.detectChanges()
    expect(component.getAutoFoodCost()).toBe(77)
    expect(costFor.calls.mostRecent().args[2]).toBe('e1')
  })

  it('shows portions without a float tail', () => {
    fixture.componentRef.setInput('portionInfo', {
      portions: 110.00000000000001,
      coefficient: 1.1,
      overridden: false,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
    const value = (fixture.nativeElement as HTMLElement).querySelector('.dish-portions-value')!
    expect(value.textContent?.trim()).toBe('110')
    fixture.componentRef.setInput('portionInfo', {
      portions: 5.25,
      coefficient: 1,
      overridden: false,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
    expect(value.textContent?.trim()).toBe('5.25')
  })

  it('typing 1.1 sets coefficient_override and shows the manual tag and reset button', () => {
    type('1.1')
    expect(group.get('coefficient_override')?.value).toBe(1.1)
    fixture.componentRef.setInput('portionInfo', {
      portions: 110,
      coefficient: 1.1,
      overridden: true,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
    expect(text()).toContain('coefficient_manual')
    expect(text()).toContain('coefficient_reset')
    expect(text()).toContain('110')
  })

  it('typing the shown default 1.265 is accepted and stays the default (plan 915)', () => {
    type('1.265')
    expect(group.get('coefficient_override')?.value).toBeNull()
    expect(text()).not.toContain('coefficient_invalid')
    expect(text()).not.toContain('coefficient_manual')
  })

  it('typing the default 1.27 stores no override and no manual tag', () => {
    type('1.27')
    expect(group.get('coefficient_override')?.value).toBeNull()
    expect(text()).not.toContain('coefficient_manual')
  })

  it('from an override of 1.1, typing 1.27 clears it', () => {
    group.patchValue({ coefficient_override: 1.1 })
    type('1.27')
    expect(group.get('coefficient_override')?.value).toBeNull()
  })

  it('the reset button clears the override', () => {
    group.patchValue({ coefficient_override: 1.1 })
    fixture.componentRef.setInput('portionInfo', {
      portions: 110,
      coefficient: 1.1,
      overridden: true,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
    const reset = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.dish-coefficient-reset')!
    reset.click()
    expect(group.get('coefficient_override')?.value).toBeNull()
  })

  it('typing 1.111 shows the invalid message and keeps the old value', () => {
    group.patchValue({ coefficient_override: 1.1 })
    type('1.111')
    expect(group.get('coefficient_override')?.value).toBe(1.1)
    expect(text()).toContain('coefficient_invalid')
  })

  it('typing 0 shows the invalid message and keeps the old value', () => {
    type('0')
    expect(group.get('coefficient_override')?.value).toBeNull()
    expect(text()).toContain('coefficient_invalid')
    component.onCoefficientBlur()
    fixture.detectChanges()
    expect(text()).not.toContain('coefficient_invalid')
    expect(box().value).toBe('1.265')
  })

  it('warns when portions per diner is 0', () => {
    group.patchValue({ serving_portions: 0 })
    fixture.componentRef.setInput('portionInfo', {
      portions: 0,
      coefficient: 1.265,
      overridden: false,
      defaultCoefficient: 1.265
    })
    fixture.detectChanges()
    expect(text()).toContain('portions_per_diner_zero')
  })

  it('labels a preparation per diner in its yield unit', () => {
    group.patchValue({ recipeType: 'preparation', recipeId: 'p1' })
    fixture.componentRef.setInput('recipes', [{ _id: 'p1', nameHebrew: 'רוטב', yieldUnit: 'liter' }])
    fixture.detectChanges()
    expect(component.getFieldLabel('serving_portions')).toBe('liter לסועד')
  })
})

describe('MenuDishRowComponent partial badge (plan 444)', () => {
  it('shows the חלקי badge only while the dish has a missing price', async () => {
    missing_.set([{ kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: ['r1'] }])
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 0, partial: false }) } },
        {
          provide: RecipeCostService,
          useValue: { computeRecipeCostStatus: () => ({ cost: 0, partial: true, missing: missing_() }) }
        },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        // Not staff, said here: the real service reads the signed-in user another spec may have left behind,
        // and a staff user hides the badge (the cause of this describe's occasional failures, plan 747).
        { provide: PermissionService, useValue: { isStaff_: signal(false), can: () => true } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    const group = TestBed.inject(FormBuilder).group({
      recipeId: ['r1'],
      recipeType: ['dish'],
      sell_price: [0],
      food_cost_money: [0],
      serving_portions: [1],
      coefficient_override: [null as number | null]
    })
    const fixture = TestBed.createComponent(MenuDishRowComponent)
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('recipes', [{ _id: 'r1', nameHebrew: 'סלט', ingredients: [] } as unknown as Recipe])
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    expect(el.querySelector('.partial-chip')).not.toBeNull()
    missing_.set([])
    fixture.componentRef.setInput('recipes', [{ _id: 'r1', nameHebrew: 'סלט', ingredients: [] } as unknown as Recipe])
    fixture.detectChanges()
    expect(el.querySelector('.partial-chip')).toBeNull()
  })

  it('the חלקי chip, sell price and trash never overlap on a wide screen (plan 481)', async () => {
    missing_.set([{ kind: 'deleted', productId: 'gone', name: 'נעלם', recipeIds: ['r1'] }])
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 0, partial: false }) } },
        {
          provide: RecipeCostService,
          useValue: { computeRecipeCostStatus: () => ({ cost: 0, partial: true, missing: missing_() }) }
        },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        // Not staff, said here: the real service reads the signed-in user another spec may have left behind,
        // and a staff user hides the badge (the cause of this describe's occasional failures, plan 747).
        { provide: PermissionService, useValue: { isStaff_: signal(false), can: () => true } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
    const group = TestBed.inject(FormBuilder).group({
      recipeId: ['r1'],
      recipeType: ['dish'],
      sell_price: [500],
      food_cost_money: [0],
      serving_portions: [1],
      coefficient_override: [null as number | null]
    })
    const fixture = TestBed.createComponent(MenuDishRowComponent)
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('recipes', [{ _id: 'r1', nameHebrew: 'סלט', ingredients: [] } as unknown as Recipe])
    const host = document.createElement('div')
    host.style.inlineSize = '900px'
    host.appendChild(fixture.nativeElement as HTMLElement)
    document.body.appendChild(host)
    fixture.detectChanges()
    const el = fixture.nativeElement as HTMLElement
    const box = (s: string): DOMRect => (el.querySelector(s) as HTMLElement).getBoundingClientRect()
    const apart = (a: DOMRect, b: DOMRect): boolean => a.right <= b.left || b.right <= a.left
    const chip = box('.partial-chip')
    const price = box('.dish-sell-price')
    const trash = box('.dish-remove')
    expect(apart(chip, price)).withContext('chip vs price').toBeTrue()
    expect(apart(price, trash)).withContext('price vs trash').toBeTrue()
    expect(apart(chip, trash)).withContext('chip vs trash').toBeTrue()
    host.remove()
  })
})

describe('MenuDishRowComponent money for staff (plan 487)', () => {
  let fixture: ComponentFixture<MenuDishRowComponent>
  const isStaff = signal(false)
  const el = (): HTMLElement => fixture.nativeElement as HTMLElement

  beforeEach(async () => {
    missing_.set([{ kind: 'unpriced', productId: 'oil', name: 'שמן', recipeIds: ['r1'] }])
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 40, partial: false }) } },
        {
          provide: RecipeCostService,
          useValue: { computeRecipeCostStatus: () => ({ cost: 0, partial: true, missing: missing_() }) }
        },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        { provide: PermissionService, useValue: { isStaff_: isStaff } },
        { provide: TranslationService, useValue: { translate: (k: string) => k } }
      ]
    }).compileComponents()
  })

  afterEach(() => missing_.set([]))

  function create(staff: boolean): void {
    isStaff.set(staff)
    const group = TestBed.inject(FormBuilder).group({
      recipeId: ['r1'],
      recipeType: ['dish'],
      sell_price: [55],
      food_cost_money: [0],
      food_cost_pct: [30],
      serving_portions: [1],
      coefficient_override: [null as number | null]
    })
    fixture = TestBed.createComponent(MenuDishRowComponent)
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('isMetaExpanded', true)
    fixture.componentRef.setInput('activeFields', [
      'sell_price',
      'food_cost_money',
      'food_cost_pct',
      'serving_portions'
    ])
    fixture.componentRef.setInput('portionInfo', {
      portions: 50,
      coefficient: 1,
      overridden: false,
      defaultCoefficient: 1.265
    })
    fixture.componentRef.setInput('recipes', [{ _id: 'r1', nameHebrew: 'סלט', ingredients: [] } as unknown as Recipe])
    fixture.detectChanges()
  }

  it('staff: no sell price, no cost badge, no food cost fields; coefficient and portions stay', () => {
    create(true)
    const text = el().textContent ?? ''
    expect(el().querySelector('.dish-sell-price')).toBeNull()
    expect(el().querySelector('app-partial-cost-badge')).toBeNull()
    expect(text).not.toContain('dish_food_cost_per_portion')
    expect(text).not.toContain('dish_food_cost_money')
    expect(text).not.toContain('dish_food_cost_pct')
    expect(text).not.toContain('₪')
    expect(el().querySelector('.dish-coefficient-input')).not.toBeNull()
    expect(text).toContain('event_portions')
    expect(el().querySelectorAll('.dish-data .dish-field').length).toBe(3)
  })

  it('owner: the price box, the badge and every money field show as before', () => {
    create(false)
    const text = el().textContent ?? ''
    expect(el().querySelector('.dish-sell-price')).not.toBeNull()
    expect(el().querySelector('app-partial-cost-badge')).not.toBeNull()
    expect(text).toContain('dish_food_cost_per_portion')
    expect(text).toContain('dish_food_cost_money')
    expect(text).toContain('dish_food_cost_pct')
    expect(el().querySelectorAll('.dish-data .dish-field').length).toBe(7)
  })
})

describe('MenuDishRowComponent preparation share (plan 916)', () => {
  let fixture: ComponentFixture<MenuDishRowComponent>
  let group: FormGroup
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement
  const text = (): string => root().textContent ?? ''

  const setup = (recipeType: 'dish' | 'preparation'): void => {
    group = TestBed.inject(FormBuilder).group({
      recipeId: ['p1'],
      recipeType: [recipeType],
      sell_price: [0],
      food_cost_money: [0],
      serving_portions: [108.8],
      coefficient_override: [null as number | null]
    })
    fixture = TestBed.createComponent(MenuDishRowComponent)
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('isMetaExpanded', true)
    fixture.componentRef.setInput('activeFields', ['serving_portions'])
    fixture.componentRef.setInput('guestCount', 50)
    fixture.componentRef.setInput('recipes', [
      { _id: 'p1', nameHebrew: 'רוטב', yieldAmount: 5440, yieldUnit: 'gram', recipeType }
    ])
    fixture.componentRef.setInput('portionInfo', {
      portions: 5450,
      coefficient: 1,
      overridden: false,
      defaultCoefficient: 1
    })
    fixture.detectChanges()
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 75.76, partial: false }) } },
        {
          provide: RecipeCostService,
          useValue: { computeRecipeCostStatus: () => ({ cost: 0, partial: false, missing: [] }) }
        },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        { provide: PermissionService, useValue: { isStaff_: () => false } },
        {
          provide: TranslationService,
          useValue: { translate: (k: string) => (k === 'per_diner_in_unit' ? '{{unit}} לסועד' : k) }
        }
      ]
    }).compileComponents()
  })

  it('a preparation row shows an editable share with a pencil, a quantity label and the cost per guest', () => {
    setup('preparation')
    const value = root().querySelector('.dish-field-value--editable')!
    expect(value.textContent).toContain('108.8')
    expect(value.querySelector('.dish-field-pencil')).not.toBeNull()
    expect(text()).toContain('event_quantity_in_unit')
    expect(text()).not.toContain('event_portions')
    expect(text()).toContain('5450')
    expect(text()).toContain('dish_food_cost_per_guest')
    expect(text()).toContain('₪1.52')
    expect(text()).not.toContain('dish_food_cost_per_portion')
  })

  it('lists the own recipe before 17 starter recipes with the same words (plan 933)', () => {
    setup('dish')
    const starters = Array.from({ length: 17 }, (_, n) => ({
      _id: `s${n}`,
      nameHebrew: `מוס שוקולד ${n}`,
      recipeType: 'dish',
      _masterId: `m${n}`
    }))
    fixture.componentRef.setInput('recipes', [
      ...starters.slice(0, 7),
      { _id: 'own', nameHebrew: 'מוס שוקולד', recipeType: 'dish' },
      ...starters.slice(7)
    ])
    fixture.detectChanges()
    expect(fixture.componentInstance.recipes()[0]._id).toBe('own')
    expect(fixture.componentInstance.recipes().length).toBe(18)
  })

  it('a dish row keeps the portions label and the cost per portion', () => {
    setup('dish')
    fixture.componentRef.setInput('recipes', [
      { _id: 'p1', nameHebrew: 'מנה', yieldAmount: 5440, yieldUnit: 'gram', recipeType: 'dish' }
    ])
    fixture.detectChanges()
    expect(text()).toContain('event_portions')
    expect(text()).not.toContain('event_quantity_in_unit')
    expect(text()).toContain('dish_food_cost_per_portion')
    expect(text()).not.toContain('dish_food_cost_per_guest')
  })
})

describe('MenuDishRowComponent own-dish mark in the search (plan 964)', () => {
  let fixture: ComponentFixture<MenuDishRowComponent>
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement
  const rows = (): HTMLElement[] => Array.from(root().querySelectorAll<HTMLElement>('[role="option"]'))
  const marks = (row: HTMLElement): NodeListOf<HTMLElement> => row.querySelectorAll('[data-testid="dish-own-mark"]')
  const dish = (_id: string, _masterId?: string): Recipe =>
    ({ _id, _masterId, nameHebrew: 'מוס שוקולד אלינאה', ingredients: [] }) as unknown as Recipe

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuDishRowComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: EventPlanService, useValue: { costFor: () => ({ cost: 0, partial: false }) } },
        { provide: RecipeCostService, useValue: { computeRecipeCostStatus: () => ({ missing: [] }) } },
        {
          provide: KitchenStateService,
          useValue: { productsById_: computed(() => new Map()), recipesById_: computed(() => new Map()) }
        },
        { provide: ProductDataService, useValue: { updateProduct: () => Promise.resolve() } },
        { provide: PermissionService, useValue: { isStaff_: signal(false), can: () => true } },
        { provide: TranslationService, useValue: { translate: (k: string) => (k === 'own_item_mark' ? 'שלי' : k) } }
      ]
    }).compileComponents()
  })

  function search(recipes: Recipe[]): void {
    const group = TestBed.inject(FormBuilder).group({ recipeId: [''], recipeType: ['dish'] })
    fixture = TestBed.createComponent(MenuDishRowComponent)
    fixture.componentRef.setInput('itemGroup', group)
    fixture.componentRef.setInput('sectionIndex', 0)
    fixture.componentRef.setInput('itemIndex', 0)
    fixture.componentRef.setInput('recipes', recipes)
    fixture.detectChanges()
    const field = root().querySelector<HTMLInputElement>('input[role="combobox"]')!
    field.value = 'מוס שוקולד'
    field.dispatchEvent(new Event('input'))
    fixture.detectChanges()
  }

  it('marks only the own dish of two with the same name, which is listed first', () => {
    search([dish('starter', 'm1'), dish('own')])
    expect(rows().length).toBe(2)
    expect(marks(rows()[0]).length).toBe(1)
    expect(marks(rows()[0])[0].textContent?.trim()).toBe('שלי')
    expect(marks(rows()[1]).length).toBe(0)
  })

  it('shows no mark when every dish is a starter one', () => {
    search([dish('s1', 'm1'), dish('s2', 'm2')])
    expect(rows().length).toBe(2)
    expect(root().querySelector('[data-testid="dish-own-mark"]')).toBeNull()
  })

  it('shows no mark on a starter copy the chef edited', () => {
    search([{ ...dish('edited', 'm1'), nameHebrew: 'מוס שוקולד של השף' }])
    expect(rows().length).toBe(1)
    expect(marks(rows()[0]).length).toBe(0)
  })

  it('a click on a row still picks that row dish', () => {
    search([dish('starter', 'm1'), dish('own')])
    const picked: string[] = []
    fixture.componentInstance.selectRecipe.subscribe((e) => picked.push(e.recipe._id))
    rows()[1].click()
    expect(picked).toEqual(['starter'])
  })
})
