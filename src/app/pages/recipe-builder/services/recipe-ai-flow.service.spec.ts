import { TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { FormArray, FormBuilder, FormGroup } from '@angular/forms'
import { signal } from '@angular/core'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { AiRecipeDraftService } from '@services/ai-recipe-draft.service'
import { GeminiShotsService } from '@services/gemini-shots.service'
import { SourceFileService } from '@services/source-file.service'
import { EquipmentDataService } from '@services/equipment-data.service'
import type { Equipment } from '@models/equipment.model'
import { of } from 'rxjs'
import type { Product } from '@models/product.model'
import type { Recipe } from '@models/recipe.model'
import { RecipeAiFlowService } from './recipe-ai-flow.service'
import { RecipeFormService } from './recipe-form.service'

describe('RecipeAiFlowService.applyPendingDraft', () => {
  let service: RecipeAiFlowService
  let draftService: AiRecipeDraftService
  let recipeForm: FormGroup
  let confirmShot: jasmine.Spy

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        RecipeAiFlowService,
        {
          provide: GeminiShotsService,
          useValue: {
            confirmShot: (confirmShot = jasmine
              .createSpy('confirmShot')
              .and.returnValue(of({ confirmed: true, keptRatio: 1 })))
          }
        },
        {
          provide: KitchenStateService,
          useValue: {
            products_: signal([{ _id: 'p1', nameHebrew: 'עגבניות', baseUnit: 'kg' } as Product]),
            recipes_: signal<Recipe[]>([])
          }
        },
        { provide: UnitRegistryService, useValue: { allUnitKeys_: signal(['kg', 'gram', 'unit']) } }
      ]
    })
    service = TestBed.inject(RecipeAiFlowService)
    draftService = TestBed.inject(AiRecipeDraftService)
    const fb = TestBed.inject(FormBuilder)
    recipeForm = fb.group({
      nameHebrew: [''],
      recipe_type: ['preparation'],
      serving_portions: [1],
      yield_conversions: fb.array([]),
      ingredients: fb.array([]),
      workflow_items: fb.array([]),
      logistics: fb.group({ baseline: fb.array([]) })
    })
    service.init({
      recipeForm,
      ingredientsFormVersion_: signal(0),
      netoConfirmed_: signal(false),
      addNewIngredientRow: () => undefined
    })
    void TestBed.inject(RecipeFormService)
  })

  const rows = () => (recipeForm.get('ingredients') as FormArray).controls

  it('links a draft ingredient with a known unit to the product of that name', () => {
    draftService.set({
      nameHebrew: 'רוטב',
      recipe_type: 'preparation',
      yield_amount: 1,
      yield_unit: 'kg',
      ingredients: [{ name: 'עגבניות', amount: 2, unit: 'kg' }],
      steps: []
    })
    expect(service.applyPendingDraft()).toBeTrue()
    expect(rows()[0].get('referenceId')?.value).toBe('p1')
    expect(rows()[0].get('unit')?.value).toBe('kg')
  })

  it('keeps a draft ingredient with an unknown unit unlinked and puts the unit text in its name', () => {
    draftService.set({
      nameHebrew: 'רוטב',
      recipe_type: 'preparation',
      yield_amount: 1,
      yield_unit: 'kg',
      ingredients: [{ name: 'עגבניות', amount: 2, unit: 'קופסה' }],
      steps: []
    })
    service.applyPendingDraft()
    expect(rows()[0].get('referenceId')?.value).toBeNull()
    expect(rows()[0].get('nameHebrew')?.value).toBe('עגבניות (קופסה)')
    expect(rows()[0].get('unit')?.value).toBe('unit')
  })

  it('keeps the photo of a draft once, at save time (plan 885)', async () => {
    const upload = spyOn(TestBed.inject(SourceFileService), 'upload').and.resolveTo('f1')
    const photo = new File(['x'], 'page.jpg', { type: 'image/jpeg' })
    draftService.set(
      { nameHebrew: 'רוטב', recipe_type: 'preparation', yield_amount: 1, yield_unit: 'kg', ingredients: [], steps: [] },
      undefined,
      photo
    )
    service.applyPendingDraft()
    expect(upload).not.toHaveBeenCalled()
    expect(await service.keepSourcePhoto()).toBe('f1')
    expect(await service.keepSourcePhoto()).toBeUndefined()
    expect(upload).toHaveBeenCalledOnceWith(photo, 'recipe-photo')
  })

  it('adds no equipment row for a name that matches no equipment (plan 890)', () => {
    spyOn(TestBed.inject(EquipmentDataService), 'allEquipment_').and.returnValue([
      { _id: 'e1', nameHebrew: 'סיר' } as Equipment
    ])
    draftService.set({
      nameHebrew: 'רוטב',
      recipe_type: 'preparation',
      yield_amount: 1,
      yield_unit: 'kg',
      ingredients: [],
      steps: [],
      equipment: [
        { name: 'סיר', quantity: 1 },
        { name: 'מכונה שאין', quantity: 1 }
      ]
    })
    service.applyPendingDraft()
    const baseline = (recipeForm.get('logistics') as FormGroup).get('baseline') as FormArray
    expect(baseline.controls.map((c) => c.get('equipmentId')?.value)).toEqual(['e1'])
  })

  it('hands back the draft stored file once when the draft has no photo (plan 890)', async () => {
    draftService.set(
      { nameHebrew: 'רוטב', recipe_type: 'preparation', yield_amount: 1, yield_unit: 'kg', ingredients: [], steps: [] },
      undefined,
      undefined,
      'f-menu'
    )
    service.applyPendingDraft()
    expect(await service.keepSourcePhoto()).toBe('f-menu')
    expect(await service.keepSourcePhoto()).toBeUndefined()
  })

  describe('confirmAiShot', () => {
    const draft = {
      nameHebrew: 'רוטב',
      recipe_type: 'preparation' as const,
      yield_amount: 1,
      yield_unit: 'kg',
      ingredients: [{ name: 'עגבניות', amount: 2, unit: 'kg' }],
      steps: []
    }

    it('confirms once with the key, the form snapshot and the recipe id', () => {
      draftService.set(draft, 'shot-key-0001')
      service.applyPendingDraft()
      service.confirmAiShot('r1')
      service.confirmAiShot('r1')
      expect(confirmShot).toHaveBeenCalledTimes(1)
      const [key, snapshot, id] = confirmShot.calls.mostRecent().args
      expect(key).toBe('shot-key-0001')
      expect(snapshot.nameHebrew).toBe('רוטב')
      expect(id).toBe('r1')
    })

    it('never confirms without a key', () => {
      draftService.set(draft)
      service.applyPendingDraft()
      service.confirmAiShot('r1')
      expect(confirmShot).not.toHaveBeenCalled()
    })
  })
})
