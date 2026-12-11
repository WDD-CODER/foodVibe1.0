import { Injectable, WritableSignal, inject } from '@angular/core'
import { FormArray, FormBuilder, FormGroup } from '@angular/forms'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { EquipmentDataService } from '@services/equipment-data.service'
import { RecipeFormService } from './recipe-form.service'
import { AiRecipeDraftService, type AiRecipeDraft } from '@services/ai-recipe-draft.service'
import { GeminiShotsService } from '@services/gemini-shots.service'
import { SourceFileService } from '@services/source-file.service'
import { AiRecipeModalService } from '../../../shared/ai-recipe-modal/ai-recipe-modal.service'
import type { AiRecipePatch } from '@services/gemini.service'
import type { Equipment } from '@models/equipment.model'
import { findIngredientMatch, type IngredientMatch } from '@utils/ingredient-match.util'

export interface RecipeAiFormRefs {
  recipeForm: FormGroup
  ingredientsFormVersion_: WritableSignal<number>
  /** An AI-stated yield is explicit: the header must not overwrite it with the ingredients' total weight. */
  netoConfirmed_: WritableSignal<boolean>
  addNewIngredientRow: () => void
}

@Injectable()
export class RecipeAiFlowService {
  private readonly fb_ = inject(FormBuilder)
  private readonly state_ = inject(KitchenStateService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly equipmentData_ = inject(EquipmentDataService)
  private readonly recipeFormService_ = inject(RecipeFormService)
  private readonly aiRecipeDraft_ = inject(AiRecipeDraftService)
  private readonly aiModal_ = inject(AiRecipeModalService)
  private readonly geminiShots_ = inject(GeminiShotsService)
  private readonly sourceFiles_ = inject(SourceFileService)

  /** Plan 600: key of the pending example the pending draft came with; held until the first save confirms it. */
  private pendingShotKey_: string | null = null

  /** Plan 885: the picture the applied draft was read from, until a save keeps it. */
  private pendingPhoto_: File | null = null

  /** Plan 890: the stored file the applied draft came from (a menu import), until a save takes it. */
  private pendingSourceFileId_: string | null = null

  private refs_: RecipeAiFormRefs | null = null

  // Derived form array getters — computed from the bound recipeForm each call
  private get ingredientsArray(): FormArray {
    return this.refs_!.recipeForm.get('ingredients') as FormArray
  }
  private get workflowArray(): FormArray {
    return this.refs_!.recipeForm.get('workflow_items') as FormArray
  }
  private get yieldConversionsArray(): FormArray {
    return this.refs_!.recipeForm.get('yield_conversions') as FormArray
  }
  private get logisticsBaselineArray(): FormArray {
    return (this.refs_!.recipeForm.get('logistics') as FormGroup)?.get('baseline') as FormArray
  }

  /** Call once from RecipeBuilderPage ngOnInit before any AI operation. */
  init(refs: RecipeAiFormRefs): void {
    this.refs_ = refs
  }

  /**
   * Checks for a pending AI draft (cross-page handoff from AI modal).
   * Returns true if a draft was found and applied to the form.
   */
  applyPendingDraft(): boolean {
    const draft = this.aiRecipeDraft_.consume()
    if (!draft) return false
    this.pendingShotKey_ = this.aiRecipeDraft_.consumeShotKey()
    this.pendingPhoto_ = this.aiRecipeDraft_.consumePhoto()
    this.pendingSourceFileId_ = this.aiRecipeDraft_.consumeSourceFileId()
    this.prefillFromDraft(draft)
    return true
  }

  /**
   * Plan 600: the recipe was saved — confirms the pending AI example with the form as saved.
   * Fire-and-forget, once per applied draft; does nothing without a key.
   */
  confirmAiShot(recipeId: string): void {
    const key = this.pendingShotKey_
    if (!key) return
    this.pendingShotKey_ = null
    this.geminiShots_.confirmShot(key, this.buildDraftSnapshot(), recipeId).subscribe({
      error: () => {
        /* non-blocking */
      }
    })
  }

  pendingPhoto(): File | null {
    return this.pendingPhoto_
  }

  /** Puts back (or drops) the photo that waits for the save, around a leave-and-return or a form reset. */
  holdPhoto(photo: File | null): void {
    this.pendingPhoto_ = photo
  }

  pendingSourceFileId(): string | null {
    return this.pendingSourceFileId_
  }

  /** The same as `holdPhoto`, for the draft's already stored file. */
  holdSourceFileId(id: string | null): void {
    this.pendingSourceFileId_ = id
  }

  /**
   * Plan 885: keeps the pending photo, once; without one, hands over the draft's stored file (plan 890).
   * Undefined when there is neither or the photo could not be kept.
   */
  async keepSourcePhoto(): Promise<string | undefined> {
    const photo = this.pendingPhoto_
    const stored = this.pendingSourceFileId_ ?? undefined
    this.pendingPhoto_ = null
    this.pendingSourceFileId_ = null
    if (!photo) return stored
    return (await this.sourceFiles_.upload(photo, 'recipe-photo')) ?? stored
  }

  /** Opens the AI edit modal with the current form state as context. */
  openEditModal(): void {
    const snapshot = this.buildDraftSnapshot()
    this.aiModal_.open('edit', snapshot, (patch) => this.applyPatch(patch))
  }

  // ─── Private: form mutation ────────────────────────────────────────

  private prefillFromDraft(draft: AiRecipeDraft): void {
    const { recipeForm } = this.refs_!
    const isDish = draft.recipe_type === 'dish'

    recipeForm.patchValue({ recipe_type: draft.recipe_type })
    recipeForm.patchValue({ nameHebrew: draft.nameHebrew }, { emitEvent: false })

    this.refs_!.netoConfirmed_.set(true)
    this.yieldConversionsArray.clear()
    if (isDish) {
      recipeForm.patchValue({ serving_portions: draft.yield_amount }, { emitEvent: false })
      this.yieldConversionsArray.push(this.fb_.group({ amount: [draft.yield_amount], unit: ['dish'] }))
    } else {
      this.yieldConversionsArray.push(this.fb_.group({ amount: [draft.yield_amount], unit: [draft.yield_unit] }))
    }

    this.ingredientsArray.clear()
    const knownUnits = new Set(this.unitRegistry_.allUnitKeys_())
    for (const ing of draft.ingredients) {
      this.ingredientsArray.push(this.recipeFormService_.createIngredientGroup())
      const last = this.ingredientsArray.at(this.ingredientsArray.length - 1)
      // An unknown unit is never guessed: the row keeps the unit text in its name and stays unlinked (not ready).
      const unitText = (ing.unit ?? '').trim()
      if (unitText && !knownUnits.has(unitText)) {
        last.patchValue({ nameHebrew: `${ing.name} (${unitText})`, amount_net: ing.amount, unit: 'unit' })
        continue
      }
      const matched = this.findIngredientMatch_(ing.name)
      last.patchValue({
        nameHebrew: ing.name,
        amount_net: ing.amount,
        unit: unitText || 'unit',
        ...(matched && { referenceId: matched.entity._id, item_type: matched.type })
      })
    }

    this.workflowArray.clear()
    if (isDish) {
      for (const step of draft.steps) {
        this.workflowArray.push(this.recipeFormService_.createPrepItemRow({ preparationName: step }))
      }
      if (this.workflowArray.length === 0) {
        this.workflowArray.push(this.recipeFormService_.createPrepItemRow())
      }
    } else {
      draft.steps.forEach((step, i) => {
        const group = this.recipeFormService_.createStepGroup(i + 1)
        group.patchValue({ instruction: step })
        this.workflowArray.push(group)
      })
      if (this.workflowArray.length === 0) {
        this.workflowArray.push(this.recipeFormService_.createStepGroup(1))
      }
    }

    if (draft.equipment?.length) {
      this.logisticsBaselineArray.clear()
      // Plan 890: a name that matches no equipment gets no row — an empty row blocks the save.
      for (const item of draft.equipment) {
        const matched = this.findEquipmentMatch_(item.name)
        if (!matched) continue
        this.logisticsBaselineArray.push(
          this.recipeFormService_.createBaselineRow({
            equipmentId: matched._id,
            quantity: item.quantity,
            phase: 'both',
            isCritical: true
          })
        )
      }
    }
  }

  private buildDraftSnapshot(): AiRecipeDraft {
    const { recipeForm } = this.refs_!
    const formVal = recipeForm.getRawValue()
    const isDish = formVal.recipe_type === 'dish'
    const primaryYield = this.yieldConversionsArray.at(0)?.getRawValue() ?? { amount: 0, unit: 'gram' }

    const ingredients = (this.ingredientsArray.controls as FormGroup[])
      .map((g) => g.getRawValue())
      .filter((v) => v.nameHebrew)
      .map((v) => ({
        name: v.nameHebrew as string,
        amount: (v.amount_net as number) ?? 0,
        unit: (v.unit as string) ?? 'unit'
      }))

    const steps = (this.workflowArray.controls as FormGroup[])
      .map((g) => g.getRawValue())
      .map((v) => (v.instruction as string | undefined) ?? (v.preparationName as string | undefined) ?? '')
      .filter((s) => s.length > 0)

    const equipment = (this.logisticsBaselineArray.controls as FormGroup[])
      .map((g) => g.getRawValue())
      .filter((v) => v.equipmentId)
      .map((v) => {
        const eq = this.equipmentData_
          .allEquipment_()
          .find((e) => e._id === v.equipmentId || (e as { _masterId?: string })._masterId === v.equipmentId)
        return { name: eq?.nameHebrew ?? v.equipmentId, quantity: v.quantity as number }
      })

    return {
      nameHebrew: formVal.nameHebrew ?? '',
      recipe_type: isDish ? 'dish' : 'preparation',
      yield_amount: primaryYield.amount,
      yield_unit: primaryYield.unit,
      ingredients,
      steps,
      ...(equipment.length > 0 ? { equipment } : {})
    }
  }

  private applyPatch(patch: AiRecipePatch): void {
    const { recipeForm, ingredientsFormVersion_, addNewIngredientRow } = this.refs_!
    const isDish = (recipeForm.get('recipe_type')?.value as string) === 'dish'

    if (patch.nameHebrew !== undefined) {
      recipeForm.patchValue({ nameHebrew: patch.nameHebrew }, { emitEvent: false })
    }

    if (patch.yield_amount !== undefined || patch.yield_unit !== undefined) {
      this.refs_!.netoConfirmed_.set(true)
      if (isDish && patch.yield_amount !== undefined) {
        recipeForm.patchValue({ serving_portions: patch.yield_amount }, { emitEvent: false })
      }
      const primary = this.yieldConversionsArray.at(0)
      if (primary) {
        if (patch.yield_amount !== undefined) primary.patchValue({ amount: patch.yield_amount }, { emitEvent: false })
        if (patch.yield_unit !== undefined) primary.patchValue({ unit: patch.yield_unit }, { emitEvent: false })
      }
    }

    if (patch.ingredients !== undefined) {
      this.ingredientsArray.clear()
      for (const ing of patch.ingredients) {
        this.ingredientsArray.push(this.recipeFormService_.createIngredientGroup())
        const last = this.ingredientsArray.at(this.ingredientsArray.length - 1)
        const knownUnits = new Set(this.unitRegistry_.allUnitKeys_())
        const safeUnit = knownUnits.has(ing.unit) ? ing.unit : 'unit'
        const matched = this.findIngredientMatch_(ing.name)
        last.patchValue({
          nameHebrew: ing.name,
          amount_net: ing.amount,
          unit: safeUnit,
          ...(matched && { referenceId: matched.entity._id, item_type: matched.type })
        })
      }
      if (this.ingredientsArray.length === 0) addNewIngredientRow()
      ingredientsFormVersion_.update((v) => v + 1)
    }

    if (patch.steps !== undefined) {
      this.workflowArray.clear()
      if (isDish) {
        for (const step of patch.steps) {
          this.workflowArray.push(this.recipeFormService_.createPrepItemRow({ preparationName: step }))
        }
        if (this.workflowArray.length === 0) {
          this.workflowArray.push(this.recipeFormService_.createPrepItemRow())
        }
      } else {
        patch.steps.forEach((step, i) => {
          const group = this.recipeFormService_.createStepGroup(i + 1)
          group.patchValue({ instruction: step })
          this.workflowArray.push(group)
        })
        if (this.workflowArray.length === 0) {
          this.workflowArray.push(this.recipeFormService_.createStepGroup(1))
        }
      }
    }

    if (patch.equipment !== undefined) {
      this.logisticsBaselineArray.clear()
      for (const item of patch.equipment) {
        const matched = this.findEquipmentMatch_(item.name)
        this.logisticsBaselineArray.push(
          this.recipeFormService_.createBaselineRow({
            equipmentId: matched?._id ?? '',
            quantity: item.quantity,
            phase: 'both',
            isCritical: true,
            name_hebrew_: matched ? '' : item.name
          })
        )
      }
    }

    this.applyJustFilledHighlight_()
  }

  private applyJustFilledHighlight_(): void {
    const el = document.querySelector('.recipe-builder-container') as HTMLElement | null
    el?.classList.add('just-filled')
    setTimeout(() => el?.classList.remove('just-filled'), 1500)
  }

  private findIngredientMatch_(name: string): IngredientMatch | null {
    return findIngredientMatch(name, this.state_.products_(), this.state_.recipes_())
  }

  private findEquipmentMatch_(name: string): Equipment | null {
    const norm = (s: string) => s.trim().toLowerCase()
    const q = norm(name)
    return this.equipmentData_.allEquipment_().find((e) => norm(e.nameHebrew) === q) ?? null
  }
}
