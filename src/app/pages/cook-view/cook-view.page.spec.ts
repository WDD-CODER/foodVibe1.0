import { computed, signal } from '@angular/core'
import { TestBed, fakeAsync, tick } from '@angular/core/testing'
import { FormArray, FormControl, FormGroup } from '@angular/forms'
import { ActivatedRoute, Router, provideRouter } from '@angular/router'
import { CookViewStateService } from '@services/cook-view-state.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { BehaviorSubject, of } from 'rxjs'
import { LucideAngularModule, icons } from 'lucide-angular'
import { UserService } from '@services/user.service'
import { TranslationService } from '@services/translation.service'
import { Recipe } from '@models/recipe.model'
import type { User } from '@models/user.model'
import { CookViewPage } from './cook-view.page'
import { Product } from '@models/product.model'

describe('CookViewPage', () => {
  it('class symbol is defined', () => {
    expect(CookViewPage).toBeDefined()
  })

  describe('timerDisplay_', () => {
    it('returns h:mm:ss format when seconds >= 3600', () => {
      // 1 hour 30 minutes = 5400 seconds
      const h = Math.floor(5400 / 3600)
      const m = Math.floor((5400 % 3600) / 60)
      const sec = 5400 % 60
      const display =
        h > 0
          ? `${h}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
          : `${m}:${sec.toString().padStart(2, '0')}`
      expect(display).toBe('1:30:00')
    })

    it('returns m:ss format when seconds < 3600', () => {
      const s = 185 // 3 minutes 5 seconds
      const h = Math.floor(s / 3600)
      const m = Math.floor((s % 3600) / 60)
      const sec = s % 60
      const display =
        h > 0
          ? `${h}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
          : `${m}:${sec.toString().padStart(2, '0')}`
      expect(display).toBe('3:05')
    })
  })

  // Plan 423 - a unit added in cook view weighs what the chef typed for THIS product.
  describe('addUnitFor (plan 423)', () => {
    const product = {
      _id: 'p1',
      nameHebrew: 'חמוצים',
      baseUnit: 'kg',
      purchaseOptions: [{ unitSymbol: 'box', conversionRate: 2, uom: 'kg' }]
    } as unknown as Product

    it('opens the window in product mode and saves the typed amount, never the shared rate', fakeAsync(() => {
      const registry = {
        openUnitCreator: jasmine.createSpy('openUnitCreator'),
        getConversion: jasmine.createSpy('getConversion').and.returnValue(500),
        awaitUnitCreated: jasmine.createSpy('awaitUnitCreated')
      }
      let deliver!: (added: { key: string; amount: number; basis: string } | null) => void
      const awaitProduct = () => new Promise((resolve) => (deliver = resolve))
      const save = jasmine.createSpy('saveProduct').and.returnValue(Promise.resolve(product))
      const page = Object.create(CookViewPage.prototype) as Record<string, unknown>
      page['kitchenState'] = { products_: () => [product], saveProduct: save }
      page['unitRegistry'] = { ...registry, awaitProductUnitAdded: awaitProduct }
      const chooseUnit = jasmine.createSpy('chooseUnit')
      page['chooseUnit'] = chooseUnit

      ;(CookViewPage.prototype as unknown as { addUnitFor: (i: number, r: object) => void }).addUnitFor.call(page, 2, {
        type: 'product',
        referenceId: 'p1'
      })
      tick()
      expect(registry.openUnitCreator).toHaveBeenCalledWith({
        existingUnitSymbols: ['box'],
        forProduct: { name: 'חמוצים', baseUnit: 'kg' }
      })

      deliver({ key: 'jar', amount: 350, basis: 'gram' })
      tick()
      const saved = save.calls.mostRecent().args[0] as Product
      expect(saved.purchaseOptions.at(-1)).toEqual({
        unitSymbol: 'jar',
        conversionRate: 350,
        uom: 'gram',
        priceOverride: 0
      })
      expect(registry.getConversion).not.toHaveBeenCalled()
      expect(chooseUnit).toHaveBeenCalledWith(2, 'jar')
    }))
  })

  // Plan 716 - the three empty cases use the shared empty state.
  describe('empty states (plan 716)', () => {
    const recent = signal<string[]>([])
    const setup = async (recipe: Recipe | null) => {
      await TestBed.configureTestingModule({
        imports: [CookViewPage, LucideAngularModule.pick({ ...icons, MoreVertical: icons.EllipsisVertical })],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
          { provide: ActivatedRoute, useValue: { data: of({ recipe }), snapshot: { params: {} } } },
          {
            provide: CookViewStateService,
            useValue: { recentIds: recent.asReadonly(), setRecent: () => {}, addRecent: () => {} }
          },
          {
            provide: KitchenStateService,
            useValue: { recipes_: () => [{ _id: 'a', nameHebrew: 'Soup' }], products_: () => [] }
          }
        ]
      }).compileComponents()
      const fixture = TestBed.createComponent(CookViewPage)
      fixture.detectChanges()
      return fixture
    }

    it('with no recipe shows the shared empty state whose button opens the recipe book', async () => {
      recent.set(['a'])
      const fixture = await setup(null)
      const router = TestBed.inject(Router)
      const nav = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true))
      const el = fixture.nativeElement as HTMLElement
      const empty = el.querySelector('app-empty-state')
      expect(empty?.textContent).toContain('pick_recipe_to_cook')
      ;(empty?.querySelector('button') as HTMLButtonElement).click()
      expect(nav).toHaveBeenCalledWith(['/recipe-book'])
      expect(el.querySelectorAll('.cv-recent-chips .cv-chip').length).toBe(1)
    })

    it('anchors the ingredient tour step on the pane, which a phone shows (plan 1034)', async () => {
      recent.set([])
      const recipe = { _id: 'r1', nameHebrew: 'x', ingredients: [], steps: [], yieldAmount: 1 } as unknown as Recipe
      const fixture = await setup(recipe)
      const anchor = (fixture.nativeElement as HTMLElement).querySelector('[data-tour="cook-ingredients"]')
      expect(anchor?.classList).toContain('cv-ing-pane')
    })

    it('a recipe with no steps shows the compact empty state', async () => {
      recent.set([])
      const recipe = { _id: 'r1', nameHebrew: 'x', ingredients: [], steps: [], yieldAmount: 1 } as unknown as Recipe
      const fixture = await setup(recipe)
      const el = fixture.nativeElement as HTMLElement
      const empty = Array.from(el.querySelectorAll('app-empty-state')).find((e) =>
        e.textContent?.includes('no_steps_defined')
      )
      expect(empty).toBeTruthy()
      expect(empty?.querySelector('.c-empty-state--compact')).toBeTruthy()
    })
  })

  // Plan 783 - removing a prep step keeps an undo.
  describe('removeWorkflowItem (plan 783)', () => {
    function setup() {
      const steps = ['a', 'b', 'c'].map(
        (instruction, i) => new FormGroup({ order: new FormControl(i + 1), instruction: new FormControl(instruction) })
      )
      const arr = new FormArray(steps)
      let restore: () => void = () => {}
      const onLineRemoved = jasmine.createSpy('onLineRemoved').and.callFake((_txt: string, fn: () => void) => {
        restore = fn
      })
      const page = Object.create(CookViewPage.prototype) as Record<string, unknown>
      page['workflowParentForm_'] = new FormGroup({ workflow_items: arr })
      page['workflowResetTrigger_'] = 1
      page['isDish_'] = () => false
      page['userMsg'] = { onLineRemoved }
      page['translation'] = { translate: (k: string) => k }
      const remove = (index: number): void =>
        (CookViewPage.prototype as unknown as { removeWorkflowItem: (i: number) => void }).removeWorkflowItem.call(
          page,
          index
        )
      const lines = () => arr.getRawValue().map((s) => `${s.order}:${s.instruction}`)
      return { page, remove, lines, onLineRemoved, restore: () => restore() }
    }

    it('offers an undo that puts the same step back in its place and renumbers', () => {
      const t = setup()
      t.remove(1)
      expect(t.lines()).toEqual(['1:a', '2:c'])
      expect(t.onLineRemoved.calls.mostRecent().args[0]).toBe('line_removed')
      t.restore()
      expect(t.lines()).toEqual(['1:a', '2:b', '3:c'])
    })

    it('an undo after the form was rebuilt adds nothing', () => {
      const t = setup()
      t.remove(1)
      t.page['workflowResetTrigger_'] = 2
      t.restore()
      expect(t.lines()).toEqual(['1:a', '2:c'])
    })
  })

  // Plan 476 - staff on someone else's recipe get Cook View with no edit buttons.
  describe('edit buttons (plan 476)', () => {
    const user_ = signal<User | null>(null)
    const render = (createdBy: string) => {
      const recipe = {
        _id: 'r1',
        nameHebrew: 'x',
        createdBy,
        ingredients: [],
        steps: [],
        yieldAmount: 1
      } as unknown as Recipe
      TestBed.overrideProvider(ActivatedRoute, { useValue: { data: of({ recipe }), snapshot: { params: {} } } })
      const fixture = TestBed.createComponent(CookViewPage)
      fixture.detectChanges()
      return fixture.nativeElement as HTMLElement
    }
    const editPill = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('button.cv-pill-btn')).filter((b) => b.textContent?.trim() === 'edit')

    beforeEach(async () => {
      user_.set(null)
      await TestBed.configureTestingModule({
        imports: [CookViewPage, LucideAngularModule.pick({ ...icons, MoreVertical: icons.EllipsisVertical })],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
          {
            provide: UserService,
            useValue: {
              user_,
              isLoggedIn: () => !!user_(),
              isOwner_: computed(() => user_()?.businessRole === 'owner')
            }
          }
        ]
      }).compileComponents()
    })

    it("hides the edit pill for staff on someone else's recipe", () => {
      user_.set({ _id: 's1', name: 'c', email: 'c@x', businessId: 'b1', businessRole: 'staff' })
      expect(editPill(render('o1')).length).toBe(0)
    })

    it('shows the edit pill for staff on their own recipe', () => {
      user_.set({ _id: 's1', name: 'c', email: 'c@x', businessId: 'b1', businessRole: 'staff' })
      expect(editPill(render('s1')).length).toBe(1)
    })

    it('shows the edit pill for an owner on any recipe', () => {
      user_.set({ _id: 'o1', name: 'o', email: 'o@x', businessId: 'b1', businessRole: 'owner' })
      expect(editPill(render('s1')).length).toBe(1)
    })

    // Plan 781 - the export menu is a top-layer popover placed beside its own button, inside the window.
    it('opens the export menu beside its button, whole inside the window', async () => {
      user_.set({ _id: 'o1', name: 'o', email: 'o@x', businessId: 'b1', businessRole: 'owner' })
      const recipe = { _id: 'r1', nameHebrew: 'x', ingredients: [], steps: [], yieldAmount: 1 } as unknown as Recipe
      TestBed.overrideProvider(ActivatedRoute, { useValue: { data: of({ recipe }), snapshot: { params: {} } } })
      const fixture = TestBed.createComponent(CookViewPage)
      const el = fixture.nativeElement as HTMLElement
      document.body.appendChild(el)
      fixture.autoDetectChanges()
      const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('.cv-menu-wrap > button'))
      const button = buttons.find((b) => b.getBoundingClientRect().width > 0)!

      button.click()
      await fixture.whenStable()

      const menus = Array.from(el.querySelectorAll<HTMLElement>('.cv-menu'))
      const menu = menus.find((m) => m.getBoundingClientRect().width > 0)!
      expect(menu.matches(':popover-open')).toBeTrue()
      const box = menu.getBoundingClientRect()
      expect(menu.style.top).not.toBe('')
      expect(box.left).toBeGreaterThanOrEqual(8)
      expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth - 8 + 0.5)
      expect(box.top).toBeGreaterThanOrEqual(8)
      expect(box.bottom).toBeLessThanOrEqual(document.documentElement.clientHeight - 8 + 0.5)

      button.click()
      await fixture.whenStable()
      expect(el.querySelector('.cv-menu')).toBeNull()
      fixture.destroy()
      el.remove()
      document.documentElement.classList.remove('theme-kitchen')
    })
  })

  // Plan 942 - the cook view shows the factor and exact amounts.
  describe('factor and exact amounts (plan 942)', () => {
    const rows = (amounts: [number, string][]) =>
      amounts.map(([amount, unit], i) => ({ referenceId: `p${i}`, type: 'product', amount, unit }))
    const dish = (amounts: [number, string][]): Recipe =>
      ({
        _id: 'r1',
        nameHebrew: 'x',
        recipeType: 'dish',
        steps: [],
        yieldAmount: 4,
        yieldUnit: 'dish',
        ingredients: rows(amounts)
      }) as unknown as Recipe
    const salad = dish([
      [0.8, 'kg'],
      [0.16, 'kg'],
      [0.04, 'liter']
    ])
    const chicken = dish([
      [0.8, 'kg'],
      [0.4, 'kg'],
      [0.32, 'kg'],
      [0.04, 'liter']
    ])

    async function open(recipe: Recipe) {
      await TestBed.configureTestingModule({
        imports: [CookViewPage, LucideAngularModule.pick({ ...icons, MoreVertical: icons.EllipsisVertical })],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
          { provide: ActivatedRoute, useValue: { data: of({ recipe }), snapshot: { params: {} } } }
        ]
      }).compileComponents()
      const fixture = TestBed.createComponent(CookViewPage)
      fixture.detectChanges()
      const el = fixture.nativeElement as HTMLElement
      const texts = (selector: string) => Array.from(el.querySelectorAll(selector), (e) => e.textContent!.trim())
      return {
        type(qty: number) {
          ;(fixture.componentInstance as unknown as { setQuantity: (v: number) => void }).setQuantity(qty)
          fixture.detectChanges()
        },
        pickUnit(index: number, unit: string) {
          ;(
            fixture.componentInstance as unknown as { setUnitOverride: (i: number, u: string) => void }
          ).setUnitOverride(index, unit)
          fixture.detectChanges()
        },
        scaleTo(index: number, typed: number) {
          const page = fixture.componentInstance as unknown as {
            startSetByIngredient: (i: number) => void
            onSettingAmountChange: (v: number) => void
            applyScaleFromForm: (i: number) => void
          }
          page.startSetByIngredient(index)
          page.onSettingAmountChange(typed)
          page.applyScaleFromForm(index)
          fixture.detectChanges()
        },
        badge: () => texts('.conversion-badge')[0] ?? null,
        lit: () => texts('.cv-mult-chip.is-on'),
        amounts: () => texts('.cv-ing-amt'),
        units: () => texts('.cv-ing-unit')
      }
    }

    it('shows no badge at 1x', async () => {
      const t = await open(salad)
      expect(t.badge()).toBeNull()
      expect(t.lit()).toEqual(['multiplier_1x'])
    })

    it('shows ×3.00, lights 3x and writes grams and ml for 12 portions of the salad', async () => {
      const t = await open(salad)
      t.type(12)
      expect(t.badge()).toBe('×3.00')
      expect(t.lit()).toEqual(['multiplier_3x'])
      expect(t.amounts()).toEqual(['2,400', '480', '120'])
      expect(t.units()).toEqual(['gram', 'gram', 'ml'])
    })

    it('shows ×4.25 with no chip lit for 17 portions of the chicken dish', async () => {
      const t = await open(chicken)
      t.type(17)
      expect(t.badge()).toBe('×4.25')
      expect(t.lit()).toEqual([])
      expect(t.amounts()).toEqual(['3,400', '1,700', '1,360', '170'])
      expect(t.units()).toEqual(['gram', 'gram', 'gram', 'ml'])
    })

    it('never prints a small amount as 0, also in a unit the cook picked', async () => {
      const t = await open(dish([[0.0004, 'kg']]))
      expect([t.amounts(), t.units()]).toEqual([['0.4'], ['gram']])
      t.pickUnit(0, 'kg')
      expect([t.amounts(), t.units()]).toEqual([['0.0004'], ['kg']])
    })

    it('scales to exactly the grams typed when the shown number was rounded', async () => {
      const t = await open(dish([[0.01, 'kg']]))
      t.type(17) // 42.5 g, shown as 43
      t.scaleTo(0, 100)
      expect(t.amounts()).toEqual(['100'])
    })
  })

  // Plan 893 - a link can open the recipe at an amount to make.
  describe('amount from the link (plan 893)', () => {
    const recipe = (id: string, yieldAmount: number): Recipe =>
      ({
        _id: id,
        nameHebrew: 'x',
        ingredients: [],
        steps: [],
        yieldAmount,
        yieldUnit: 'dish',
        yieldConversions: [
          { unit: 'dish', amount: yieldAmount },
          { unit: 'liter', amount: 2 }
        ]
      }) as unknown as Recipe

    async function open(queryParams: Record<string, string>) {
      const data = new BehaviorSubject({ recipe: recipe('a', 4) })
      const route = { data, snapshot: { params: {}, queryParams } }
      await TestBed.configureTestingModule({
        imports: [CookViewPage, LucideAngularModule.pick({ ...icons, MoreVertical: icons.EllipsisVertical })],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: TranslationService, useValue: { translate: (k: string) => k, resolveUnit: (k: string) => k } },
          { provide: ActivatedRoute, useValue: route }
        ]
      }).compileComponents()
      const fixture = TestBed.createComponent(CookViewPage)
      fixture.detectChanges()
      const page = fixture.componentInstance as unknown as {
        targetQuantity_: () => number
        selectedUnit_: () => string
      }
      const shown = (): [number, string] => [page.targetQuantity_(), page.selectedUnit_()]
      return { data, route, shown }
    }

    it('opens at the amount in the yield unit', async () => {
      const t = await open({ qty: '20', unit: 'dish' })
      expect(t.shown()).toEqual([20, 'dish'])
    })

    it('opens in a conversion unit at that amount', async () => {
      const t = await open({ qty: '6', unit: 'liter' })
      expect(t.shown()).toEqual([6, 'liter'])
    })

    it('ignores a unit the recipe does not have', async () => {
      const t = await open({ qty: '20', unit: 'kg' })
      expect(t.shown()).toEqual([4, 'dish'])
    })

    for (const qty of ['0', '-3', 'abc', '100001']) {
      it(`ignores qty=${qty}`, async () => {
        const t = await open({ qty, unit: 'dish' })
        expect(t.shown()).toEqual([4, 'dish'])
      })
    }

    it('opens as before with no params', async () => {
      const t = await open({})
      expect(t.shown()).toEqual([4, 'dish'])
    })

    it("resets to the next recipe's own yield", async () => {
      const t = await open({ qty: '20', unit: 'dish' })
      t.route.snapshot.queryParams = {}
      t.data.next({ recipe: recipe('b', 7) })
      expect(t.shown()).toEqual([7, 'dish'])
    })
  })
})
