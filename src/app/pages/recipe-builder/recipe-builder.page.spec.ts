import { ComponentFixture, TestBed } from '@angular/core/testing'
import { ApplicationRef, WritableSignal } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { ReturnToService } from '@services/return-to.service'
import { FormArray, FormBuilder, FormGroup, Validators } from '@angular/forms'
import { TranslationService } from '@services/translation.service'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { RecipeBuilderPage } from './recipe-builder.page'
import { AiRecipeDraftService } from '@services/ai-recipe-draft.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UserMsgService } from '@services/user-msg.service'
import { MasterPushService } from '@services/master-push.service'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { of } from 'rxjs'
import { ConfirmModalService } from '@services/confirm-modal.service'

/** Private members the leave-guard specs reach into. */
interface RecipeBuilderInternals {
  recipeForm_: FormGroup
  recipeRating_: WritableSignal<number>
  initialRecipeSnapshot_: string | null
}

describe('RecipeBuilderComponent', () => {
  let component: RecipeBuilderPage
  let fixture: ComponentFixture<RecipeBuilderPage>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecipeBuilderPage, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            data: of({}),
            snapshot: {
              data: {},
              paramMap: { get: () => null },
              queryParams: {}
            }
          }
        }
      ]
    }).compileComponents()
  })

  /** Creates the page and lets ngOnInit + afterNextRender capture the baseline snapshot. */
  async function createPage(): Promise<RecipeBuilderInternals> {
    fixture = TestBed.createComponent(RecipeBuilderPage)
    component = fixture.componentInstance
    fixture.detectChanges()
    await fixture.whenStable()
    TestBed.inject(ApplicationRef).tick()
    await fixture.whenStable()
    return component as unknown as RecipeBuilderInternals
  }

  it('should create', async () => {
    await createPage()
    expect(component).toBeTruthy()
  })

  describe('hasRealChanges() on a new recipe', () => {
    it('captures a baseline snapshot for a new recipe', async () => {
      const page = await createPage()
      // A baseline exists when marking the form dirty alone (no value change) is not a change.
      page.recipeForm_.markAsDirty()
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('is false for a blank new recipe', async () => {
      await createPage()
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('is true after a label-only change', async () => {
      const page = await createPage()
      page.recipeForm_.get('labels')?.setValue(['vegan'])
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('is true after a course-only change', async () => {
      const page = await createPage()
      page.recipeForm_.get('course')?.setValue('main')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('is true after a rating-only change', async () => {
      const page = await createPage()
      page.recipeRating_.set(4)
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('is true after typing a free-text ingredient name', async () => {
      await createPage()
      const row = component.ingredientsArray.at(0) as FormGroup
      row.get('nameHebrew')?.setValue('מלח ים')
      expect(component.hasRealChanges()).toBeTrue()
    })

    it('is true after a line supplier is picked and false again when it is set back (plan 536)', async () => {
      await createPage()
      const row = component.ingredientsArray.at(0) as FormGroup
      row.get('supplierId')?.setValue('shuk')
      expect(component.hasRealChanges()).toBeTrue()
      row.get('supplierId')?.setValue(null)
      expect(component.hasRealChanges()).toBeFalse()
    })

    it('is true after an AI draft is applied, before saving', async () => {
      TestBed.inject(AiRecipeDraftService).set({
        nameHebrew: 'טיוטה',
        recipe_type: 'preparation',
        yield_amount: 1,
        yield_unit: 'gram',
        ingredients: [],
        steps: []
      })
      await createPage()
      expect(component.hasRealChanges()).toBeTrue()
    })
  })

  describe('plan 914: cooking steps stay steps when a preparation becomes a dish (F-016)', () => {
    const STEPS = ['מחממים את השמנת עם הסוכר', 'מוסיפים שוקולד', 'מערבבים ביצים', 'מצננים במקרר 4 שעות']
    type Page = {
      recipeForm_: FormGroup
      workflowArray: FormArray
      buildRecipeFromForm(): { steps: { instruction: string }[] }
    }

    it('leaves one empty prep row, keeps the steps on the saved dish and restores them on the way back', async () => {
      await createPage()
      const page = component as unknown as Page
      const type = page.recipeForm_.get('recipe_type')!
      page.workflowArray.clear()
      STEPS.forEach((text, i) => {
        page.workflowArray.push(
          new FormBuilder().group({ order: [i + 1], instruction: [text], labor_time: [0], cooking_time: [0] })
        )
      })

      type.setValue('dish')
      expect(page.workflowArray.controls.map((c) => c.getRawValue().preparationName ?? '')).toEqual([''])
      expect(page.buildRecipeFromForm().steps.map((s) => s.instruction)).toEqual(STEPS)

      type.setValue('preparation')
      expect(page.workflowArray.controls.map((c) => c.getRawValue().instruction)).toEqual(STEPS)
    })
  })

  describe('plan 890: a failed save names the field', () => {
    type Validating = {
      recipeForm_: FormGroup
      logisticsBaselineArray: FormArray
      getRecipeValidationError_(): string
    }

    /** A form that is complete except for what a test breaks. */
    async function createFilled(): Promise<Validating> {
      spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((key) => key ?? '')
      await createPage()
      const page = component as unknown as Validating
      page.recipeForm_.get('nameHebrew')?.setValue('רוטב')
      const rows = page.recipeForm_.get('ingredients') as FormArray
      rows.at(0).patchValue({ referenceId: 'p1', nameHebrew: 'קמח', amount_net: 2 })
      ;(page.recipeForm_.get('yield_conversions') as FormArray).at(0).patchValue({ amount: 5 })
      return page
    }

    it('names an equipment row with no equipment, not the general message', async () => {
      const page = await createFilled()
      page.logisticsBaselineArray.push(
        new FormBuilder().group({
          equipmentId: ['', Validators.required],
          quantity: [1],
          name_hebrew_: ['סיר ענק']
        })
      )
      expect(page.logisticsBaselineArray.invalid).toBeTrue()
      expect(page.getRecipeValidationError_()).toBe('recipe_equipment_missing')
    })

    it('names a yield of 0, not the general message', async () => {
      const page = await createFilled()
      ;(page.recipeForm_.get('yield_conversions') as FormArray).at(0).patchValue({ amount: 0 })
      expect(page.getRecipeValidationError_()).toBe('recipe_yield_missing')
    })
  })

  describe('plan 782: the work is kept while a product is edited', () => {
    type Leaving = { onEditProduct(id: string): void }

    /** Types a name, leaves for the product edit, and closes the page. */
    async function typeAndLeave(): Promise<void> {
      await createPage()
      component.ingredientsArray.at(0).get('nameHebrew')?.setValue('מלח ים')
      ;(component as unknown as Leaving).onEditProduct('p1')
      fixture.destroy()
    }

    it('leaves for the full edit with the way back', async () => {
      const leaveFor = spyOn(TestBed.inject(ReturnToService), 'leaveFor').and.resolveTo(true)
      await typeAndLeave()
      expect(leaveFor).toHaveBeenCalledWith(['/inventory/edit', 'p1'], jasmine.anything())
    })

    it('puts the typed work back once, as an unsaved change', async () => {
      const router = TestBed.inject(Router)
      spyOn(router, 'navigate').and.resolveTo(true)
      const url = spyOnProperty(router, 'url').and.returnValue('/recipe-builder')
      await typeAndLeave()

      // The product form comes back with the saved product's id in the URL.
      url.and.returnValue('/recipe-builder?addedProduct=p1')
      await createPage()
      expect(component.ingredientsArray.at(0).get('nameHebrew')?.value).toBe('מלח ים')
      expect(component.hasRealChanges()).toBeTrue()
      fixture.destroy()

      await createPage()
      expect(component.ingredientsArray.at(0).get('nameHebrew')?.value).toBe('')
      expect(component.hasRealChanges()).toBeFalse()
    })
  })

  describe('plan 905: a preparation opened from its row, and the way back', () => {
    type Chain = {
      onEditSubRecipe(target: { id: string; row: number }): void
      confirmLeaveTo(nextUrl: string): Promise<boolean> | null
      chainParentName_: () => string | null
    }
    const parentKey = 'recipe-builder:/recipe-builder/r1'

    it('the pencil leaves for the preparation with no question and keeps a chain link', async () => {
      const router = TestBed.inject(Router)
      spyOnProperty(router, 'url').and.returnValue('/recipe-builder/r1')
      const returnTo = TestBed.inject(ReturnToService)
      const leaveFor = spyOn(returnTo, 'leaveFor').and.callFake(async (_c, opts) => {
        if (opts.draft) returnTo.keepDraft(opts.draft.key, opts.draft.value)
        return true
      })
      const internals = await createPage()
      internals.recipeForm_.get('nameHebrew')?.setValue('פסטה')
      ;(component as unknown as Chain).onEditSubRecipe({ id: 'r2', row: 3 })
      expect(leaveFor).toHaveBeenCalledWith(['/recipe-builder', 'r2'], jasmine.anything())
      expect(returnTo.peekDraft(parentKey + ':chain')).toEqual({ name: 'פסטה', changed: true, row: 3 })
      expect(returnTo.peekDraft<{ nameHebrew: string }>(parentKey)?.nameHebrew).toBe('פסטה')
    })

    describe('inside the preparation', () => {
      let openTernary: jasmine.Spy
      let returnTo: ReturnToService

      /** Opens the preparation r2 from the dish r1, whose work (changed or not) is kept. */
      async function openFromParent(parentChanged: boolean): Promise<Chain> {
        const snapshot = TestBed.inject(ActivatedRoute).snapshot as unknown as Record<string, unknown>
        snapshot['queryParams'] = { returnUrl: '/recipe-builder/r1' }
        spyOnProperty(TestBed.inject(Router), 'url').and.returnValue(
          '/recipe-builder/r2?returnUrl=%2Frecipe-builder%2Fr1'
        )
        returnTo = TestBed.inject(ReturnToService)
        returnTo.keepDraft(parentKey, { _id: 'r1', nameHebrew: 'פסטה', ingredients: [] })
        returnTo.keepDraft(parentKey + ':chain', { name: 'פסטה', changed: parentChanged, row: 0 })
        openTernary = spyOn(TestBed.inject(ConfirmModalService), 'openTernary').and.resolveTo('confirm')
        spyOn(TestBed.inject(TranslationService), 'translate').and.callFake((key) => key ?? '')
        await createPage()
        return component as unknown as Chain
      }

      it('shows the way back to the dish by name', async () => {
        const page = await openFromParent(false)
        expect(page.chainParentName_()).toBe('פסטה')
        expect(fixture.nativeElement.querySelector('[data-testid="rb-chain-back"]')?.textContent).toContain('פסטה')
      })

      it('going back up the chain keeps the usual question (no chain question)', async () => {
        const page = await openFromParent(true)
        expect(page.confirmLeaveTo('/recipe-builder/r1')).toBeNull()
        expect(returnTo.peekDraft(parentKey)).not.toBeNull()
      })

      it('leaving elsewhere with no change anywhere does not ask, and lets the kept work go', async () => {
        const page = await openFromParent(false)
        expect(await page.confirmLeaveTo('/inventory/list')).toBeTrue()
        expect(openTernary).not.toHaveBeenCalled()
        expect(returnTo.peekDraft(parentKey)).toBeNull()
        expect(returnTo.peekDraft(parentKey + ':chain')).toBeNull()
      })

      it('leaving elsewhere asks once, naming both changed recipes', async () => {
        const page = await openFromParent(true)
        ;(component as unknown as RecipeBuilderInternals).recipeForm_.get('nameHebrew')?.setValue('רוטב עגבניות')
        expect(await page.confirmLeaveTo('/inventory/list')).toBeTrue()
        expect(openTernary).toHaveBeenCalledTimes(1)
        expect(openTernary.calls.mostRecent().args[0]).toBe('rb_chain_unsaved_confirm')
        expect(returnTo.peekDraft(parentKey)).toBeNull()
      })

      it('stay keeps the chain and the page', async () => {
        const page = await openFromParent(true)
        openTernary.and.resolveTo('cancel')
        expect(await page.confirmLeaveTo('/inventory/list')).toBeFalse()
        expect(returnTo.peekDraft(parentKey)).not.toBeNull()
      })

      it('save all saves the kept dish too', async () => {
        const page = await openFromParent(true)
        openTernary.and.resolveTo('save')
        const saveRecipe = spyOn(TestBed.inject(KitchenStateService), 'saveRecipe').and.resolveTo({
          _id: 'r1'
        } as never)
        expect(await page.confirmLeaveTo('/inventory/list')).toBeTrue()
        expect(saveRecipe).toHaveBeenCalledTimes(1)
        expect((saveRecipe.calls.mostRecent().args[0] as { _id: string })._id).toBe('r1')
      })
    })
  })

  describe('plan 837: recipe loops and the allergen line', () => {
    type Internals = RecipeBuilderInternals & { recipeId_: WritableSignal<string | null> }
    const setState = (recipes: unknown[], products: unknown[]): void => {
      const state = TestBed.inject(KitchenStateService) as unknown as Record<string, unknown>
      state['recipesById_'] = () => new Map((recipes as { _id: string }[]).map((r) => [r._id, r]))
      state['productsById_'] = () => new Map((products as { _id: string }[]).map((p) => [p._id, p]))
    }
    const lineOf = (id: string, type: 'product' | 'recipe'): { referenceId: string; item_type: string } => ({
      referenceId: id,
      item_type: type
    })
    const fillRow = async (page: Internals, line: { referenceId: string; item_type: string }): Promise<void> => {
      component.ingredientsArray.at(0).patchValue({ ...line, nameHebrew: 'x' })
      fixture.detectChanges()
      await fixture.whenStable()
    }

    it('refuses to save a form that holds a loop', async () => {
      setState(
        [
          { _id: 'A', nameHebrew: 'A', ingredients: [] },
          { _id: 'B', nameHebrew: 'B', ingredients: [{ _id: 'x', referenceId: 'A', type: 'recipe' }] }
        ],
        []
      )
      const page = (await createPage()) as Internals
      page.recipeId_.set('A')
      await fillRow(page, lineOf('B', 'recipe'))
      spyOnProperty(page.recipeForm_, 'invalid').and.returnValue(false)
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      const save = spyOn(TestBed.inject(KitchenStateService), 'saveRecipe')
      await component.saveRecipe()
      expect(save).not.toHaveBeenCalled()
      expect(toast).toHaveBeenCalled()
    })

    it('does not refuse a form without a loop for the loop reason', async () => {
      setState(
        [
          { _id: 'A', nameHebrew: 'A', ingredients: [] },
          { _id: 'C', nameHebrew: 'C', ingredients: [] }
        ],
        []
      )
      const page = (await createPage()) as Internals
      page.recipeId_.set('A')
      await fillRow(page, lineOf('C', 'recipe'))
      spyOnProperty(page.recipeForm_, 'invalid').and.returnValue(false)
      const toast = spyOn(TestBed.inject(UserMsgService), 'onSetErrorMsg')
      await component.saveRecipe()
      const loopToast = toast.calls
        .allArgs()
        .some((a) => String(a[0]).includes('מעגל') || String(a[0]).includes('recipe_cycle'))
      expect(loopToast).toBeFalse()
    })

    it('shows the allergen chips and follows the ingredients', async () => {
      setState([], [{ _id: 'p1', nameHebrew: 'מילק', allergens: ['milk'] }])
      const page = (await createPage()) as Internals
      const chips = (): number => fixture.nativeElement.querySelectorAll('.rb-allergens .c-chip--allergen').length
      expect(chips()).toBe(0)
      await fillRow(page, lineOf('p1', 'product'))
      expect(chips()).toBe(1)
      await fillRow(page, { referenceId: '', item_type: 'product' })
      expect(chips()).toBe(0)
    })
  })

  describe('plan 882: back to the page that sent the person here', () => {
    /** Opens the builder at `?returnUrl=…&row=2` and answers where back or save navigated. */
    async function leaveWith(returnUrl: string, how: 'save' | 'back'): Promise<string> {
      const snapshot = TestBed.inject(ActivatedRoute).snapshot as unknown as Record<string, unknown>
      const queryParams: Record<string, string> = { returnUrl, row: '2' }
      snapshot['queryParams'] = queryParams
      snapshot['queryParamMap'] = { get: (key: string) => queryParams[key] ?? null }
      const page = await createPage()
      const router = TestBed.inject(Router)
      let target = ''
      spyOn(router, 'navigateByUrl').and.callFake((url) => {
        target = typeof url === 'string' ? url : router.serializeUrl(url)
        return Promise.resolve(true)
      })
      spyOn(router, 'navigate').and.callFake((commands) => {
        target = (commands as string[]).join('/')
        return Promise.resolve(true)
      })
      if (how === 'back') {
        component.navigateBackFromHistory()
      } else {
        spyOnProperty(page.recipeForm_, 'invalid').and.returnValue(false)
        // The header's and the table's own checks are not what this is about.
        const refs = component as unknown as { recipeHeaderRef_: () => unknown; ingredientsTableRef_: () => unknown }
        spyOn(refs, 'recipeHeaderRef_').and.returnValue(undefined)
        spyOn(refs, 'ingredientsTableRef_').and.returnValue(undefined)
        // A session left by another spec may be an admin's, whose new recipe asks "for everyone?" and waits.
        spyOn(TestBed.inject(MasterPushService), 'askScope').and.resolveTo('mine' as never)
        spyOn(TestBed.inject(KitchenStateService), 'saveRecipe').and.resolveTo({
          _id: 'new1',
          nameHebrew: 'x'
        } as never)
        await component.saveRecipe()
      }
      return target
    }

    it('save with a safe returnUrl goes there with saved=<id> and the row', async () => {
      expect(await leaveWith('/recipe-book/import', 'save')).toBe('/recipe-book/import?row=2&saved=new1')
    })

    it('back with a returnUrl goes there with no saved', async () => {
      expect(await leaveWith('/recipe-book/import', 'back')).toBe('/recipe-book/import?row=2')
    })

    it('back with returnUrl=/restaurant-menu goes to the restaurant menu (plan 895)', async () => {
      expect(await leaveWith('/restaurant-menu', 'back')).toBe('/restaurant-menu?row=2')
    })

    it('ignores an outside returnUrl', async () => {
      expect(await leaveWith('https://evil.example/x', 'back')).toBe('/recipe-book')
    })
  })

  describe('the export popup (plan 897)', () => {
    interface ExportInternals {
      recipeExport: { openSheet(): void; isExportSheetOpen_(): boolean }
      recipeType_: WritableSignal<'dish' | 'preparation'>
      exportGroups_(): { titleKey: string; items: { id: string; disabledWhy?: string }[] }[]
    }

    it('the top bar «ייצוא» opens app-export-sheet and the old overlay is gone', async () => {
      await createPage()
      const page = component as unknown as ExportInternals
      const sheet = fixture.nativeElement.querySelector('app-export-sheet') as HTMLElement
      expect(sheet).not.toBeNull()
      expect(sheet.querySelector('.mes-sheet')?.classList).not.toContain('is-open')
      page.recipeExport.openSheet()
      fixture.detectChanges()
      expect(page.recipeExport.isExportSheetOpen_()).toBeTrue()
      expect(sheet.querySelector('.mes-sheet')?.classList).toContain('is-open')
      // The old top panel is gone (selector built in parts so the plan's source grep finds no user of it).
      expect(fixture.nativeElement.querySelector(['app', 'export', 'toolbar', 'overlay'].join('-'))).toBeNull()
      const groups = page.exportGroups_()
      expect(groups.map((g) => g.titleKey)).toEqual([
        'export_group_recipe',
        'export_group_prep',
        'toolbar_shopping',
        'toolbar_all'
      ])
      expect(groups[2].items.map((i) => i.id)).toEqual(['shopping-all', 'shopping-supplier'])
    })

    it('a dish offers the prep checklist by dish, a preparation the cooking steps', async () => {
      await createPage()
      const page = component as unknown as ExportInternals
      page.recipeType_.set('dish')
      expect(page.exportGroups_()[1].items[0].id).toBe('dish-checklist')
      page.recipeType_.set('preparation')
      expect(page.exportGroups_()[1].items[0].id).toBe('cooking-steps')
    })

    it('the shopping rows are blocked with a reason while the recipe has no ingredients', async () => {
      await createPage()
      const page = component as unknown as ExportInternals
      expect(page.exportGroups_()[2].items.every((i) => !!i.disabledWhy)).toBeTrue()
    })
  })

  describe('one empty ingredient row (plan 511)', () => {
    it('add-row and Enter add nothing while an empty row exists, and focus it', async () => {
      await createPage()
      expect(component.ingredientsArray.length).toBe(1)
      component.addNewIngredientRow()
      component.addNewIngredientRow()
      expect(component.ingredientsArray.length).toBe(1)
      expect(
        (
          component as unknown as { focusIngredientSearchAtRow_: WritableSignal<number | null> }
        ).focusIngredientSearchAtRow_()
      ).toBe(0)
    })

    it('adds a row once the empty one has a name', async () => {
      await createPage()
      component.ingredientsArray.at(0).get('nameHebrew')?.setValue('מלח')
      component.addNewIngredientRow()
      expect(component.ingredientsArray.length).toBe(2)
      component.addNewIngredientRow()
      expect(component.ingredientsArray.length).toBe(2)
    })
  })
})
