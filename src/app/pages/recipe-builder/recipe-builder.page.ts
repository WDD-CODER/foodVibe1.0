import {
  Component,
  inject,
  signal,
  computed,
  OnInit,
  OnDestroy,
  DestroyRef,
  ElementRef,
  afterNextRender,
  Injector,
  runInInjectionContext,
  viewChild
} from '@angular/core'
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop'
import {
  filter,
  firstValueFrom,
  startWith,
  skip,
  timer,
  switchMap,
  of,
  take,
  type Observable,
  type Subscription
} from 'rxjs'
import { CommonModule } from '@angular/common'
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms'
import { ActivatedRoute, NavigationStart, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { MenuIntelligenceService } from '@services/menu-intelligence.service'
import { courseKeyForSection, linkUnlinkedMenuItem } from '../../core/utils/menu-unlinked.util'
import type { MenuEvent } from '@models/menu-event.model'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { VersionHistoryService, type VersionEntityType } from '@services/version-history.service'
import { ReturnToService } from '@services/return-to.service'
import { MENU_IMPORT_SAVED_NOTE } from '@models/menu-import.model'
import { Recipe } from '@models/recipe.model'
import { MasterPushService, ScopeEntity } from '@services/master-push.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { RecipeFormService } from './services/recipe-form.service'
import { RecipeLogisticsPickerService } from './services/recipe-logistics-picker.service'
import { RecipeBuilderExportService } from './services/recipe-builder-export.service'
import { DishDataService } from '@services/dish-data.service'
import { TranslationService } from '@services/translation.service'
import { RecipeHeaderComponent } from './components/recipe-header/recipe-header.component'
import { RecipeIngredientsTableComponent } from './components/recipe-ingredients-table/recipe-ingredients-table.component'
import { RecipeWorkflowComponent } from './components/recipe-workflow/recipe-workflow.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { HeroFabService, type HeroFabAction } from '@services/hero-fab.service'
import { ExportPreviewComponent } from '../../shared/export-preview/export-preview.component'
import {
  ExportSheetComponent,
  type ExportSheetGroup,
  type ExportSheetWide
} from '../menu-intelligence/components/menu-export-sheet/export-sheet.component'
import { ApproveStampComponent } from 'src/app/shared/approve-stamp/approve-stamp.component'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { UserService } from '@services/user.service'
import { RecipeAiFlowService } from './services/recipe-ai-flow.service'
import { refusalShownToUser } from 'src/app/core/utils/server-refusal.util'
import { findDuplicateName } from './utils/find-duplicate-name.util'
import { findRecipeCycle } from 'src/app/core/utils/recipe-cycle.util'
import { hasUncheckedAllergens, resolveIngredientAllergens } from 'src/app/core/utils/recipe-allergens.util'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { EditGateComponent } from 'src/app/shared/edit-gate/edit-gate.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'

/** Plan 905: what a recipe keeps about itself while one of its preparations is open (one link of the leave chain). */
interface ChainLink {
  /** The recipe's name, for the one leave question. */
  name: string
  /** True when it had unsaved changes when the chef opened the preparation. */
  changed: boolean
  /** The ingredient row whose pencil was pressed: it gets the focus back on return. */
  row: number
}

/** One recipe up the chain: its kept-work key, its address and its link. */
interface ChainEntry {
  key: string
  url: string
  link: ChainLink
}

/** The kept-work keys a recipe page writes next to its form copy. */
const KEPT_WORK_PARTS = ['', ':yield-manual', ':photo', ':source', ':chain'] as const

@Component({
  selector: 'app-recipe-builder-page',
  standalone: true,
  providers: [RecipeAiFlowService, RecipeLogisticsPickerService, RecipeBuilderExportService],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RecipeHeaderComponent,
    RecipeIngredientsTableComponent,
    RecipeWorkflowComponent,
    LucideAngularModule,
    TranslatePipe,
    LoaderComponent,
    SearchComboboxComponent,
    ExportPreviewComponent,
    ExportSheetComponent,
    ApproveStampComponent,
    CounterComponent,
    EditGateComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './recipe-builder.page.html',
  styleUrl: './recipe-builder.page.scss'
})
export class RecipeBuilderPage implements OnInit, OnDestroy {
  private fb = inject(FormBuilder)
  private readonly state_ = inject(KitchenStateService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly versionHistory_ = inject(VersionHistoryService)
  private readonly injector_ = inject(Injector)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly masterPush_ = inject(MasterPushService)
  private readonly recipeDataService_ = inject(RecipeDataService)
  private readonly dishDataService_ = inject(DishDataService)
  private readonly recipeFormService_ = inject(RecipeFormService)
  private readonly translation_ = inject(TranslationService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly heroFab_ = inject(HeroFabService)
  private readonly aiFlow_ = inject(RecipeAiFlowService)
  protected readonly logisticsPicker = inject(RecipeLogisticsPickerService)
  protected readonly recipeExport = inject(RecipeBuilderExportService)
  private readonly userService_ = inject(UserService)
  private readonly menuEventData_ = inject(MenuEventDataService)
  private readonly menuIntelligence_ = inject(MenuIntelligenceService)
  private readonly returnTo_ = inject(ReturnToService)
  private readonly isAdmin_ = this.userService_.isAdmin_

  // CHILD REFS
  private readonly recipeHeaderRef_ = viewChild(RecipeHeaderComponent)
  private readonly ingredientsTableRef_ = viewChild(RecipeIngredientsTableComponent)

  //SIGNALS
  private readonly saving = useSavingState()
  protected readonly isSaving_ = this.saving.isSaving_
  protected recipeId_ = signal<string | null>(null)
  protected isExistingRecord_ = computed(() => this.recipeId_() !== null)
  protected resetTrigger_ = signal(0)
  isSubmitted = false

  /** Bumped when ingredients change so cost/weight computeds re-run (form is not a signal). */
  private ingredientsFormVersion_ = signal(0)

  /** Snapshot of the form when the user entered the page (for hasRealChanges); an applied AI draft counts as a change too. */
  private readonly unsaved_ = useUnsavedChanges({
    form: () => this.recipeForm_,
    snapshot: () => this.getRecipeSnapshotForComparison(),
    extra: () => this.hasUnsavedAiDraft_,
    isSubmitted: () => this.isSubmitted
  })
  /** True after an AI draft was applied to a new recipe and not yet saved — the draft itself is unsaved work. */
  private hasUnsavedAiDraft_ = false
  /** Plan 885: the stored file this recipe was made from; saved with it, also across a type change. */
  private sourceFileId_: string | null = null
  /** Original recipe_type when the record was loaded — used to detect type-change saves. */
  private initialRecipeType_: 'dish' | 'preparation' | null = null
  /** TEMPORARY (dev-process-only, see chat 2026-09-26): source master doc's _id, if any. */
  private masterId_: string | null = null
  /** Tracks the recipe_type → name re-validation subscription so it doesn't stack on component reuse. */
  private recipeTypeRevalidationSub_?: Subscription

  /** When set, the ingredients table will focus the search input at this row index; cleared after focus. */
  protected focusIngredientSearchAtRow_ = signal<number | null>(null)

  /** When set, the workflow will focus the textarea (prep) or prep search (dish) at this row index; cleared after focus. */
  protected focusWorkflowRowAt_ = signal<number | null>(null)

  /** True when viewing an old version from history (read-only, no save). */
  protected isHistoryViewMode_ = signal(false)

  /** Set when save is blocked due to invalid ingredient rows — cleared once user resolves them. */
  protected hasBlockingIngredientsError_ = signal(false)

  /** Whether the current recipe is marked approved (stamp sets this; used in buildRecipeFromForm and for stamp UI). */
  protected isApproved_ = signal(false)

  /** True once user has explicitly confirmed the manual yield amount as neto. */
  protected isNetoConfirmed_ = signal(false)

  /** Last-saved serving_portions for existing dish recipes. Null for new dishes (hides the reset button). */
  protected savedPortions_ = signal<number | null>(null)

  /** User-uploaded recipe image as base64 data-URL; lives outside the form. */
  protected recipeImageUrl_ = signal<string | null>(null)

  /** User-assigned rating (0 = unrated, 1–5 = rated); lives outside the form. */
  protected recipeRating_ = signal<number>(0)

  /** Section cards expanded by default (matches the design) — collapsed only once the
   *  user closes one, which persists via localStorage below (true = collapsed). */
  protected isTableLogicCollapsed_ = signal(false)
  protected isWorkflowLogicCollapsed_ = signal(false)
  protected isLogisticsLogicCollapsed_ = signal(false)

  protected toggleTableLogic(): void {
    const next = !this.isTableLogicCollapsed_()
    this.isTableLogicCollapsed_.set(next)
    localStorage.setItem('rb_col_ingredients', JSON.stringify(next))
  }
  protected toggleWorkflowLogic(): void {
    const next = !this.isWorkflowLogicCollapsed_()
    this.isWorkflowLogicCollapsed_.set(next)
    localStorage.setItem('rb_col_workflow', JSON.stringify(next))
  }
  protected toggleLogisticsLogic(): void {
    const next = !this.isLogisticsLogicCollapsed_()
    this.isLogisticsLogicCollapsed_.set(next)
    localStorage.setItem('rb_col_logistics', JSON.stringify(next))
  }

  //COMPUTED
  protected totalCost_ = computed(() => {
    this.ingredientsFormVersion_()
    const raw = this.recipeForm_.getRawValue() as { ingredients?: { total_cost?: number }[] }
    const ingredients = raw?.ingredients || []
    return ingredients.reduce((acc: number, ing: { total_cost?: number }) => acc + (ing.total_cost || 0), 0)
  })

  /** Plan 897: the export popup's rows. A dish offers its prep checklist, a preparation its cooking steps. */
  protected exportGroups_ = computed<ExportSheetGroup[]>(() => {
    this.ingredientsFormVersion_()
    const raw = this.recipeForm_.getRawValue() as { ingredients?: { referenceId?: string; nameHebrew?: string }[] }
    const hasIngredients = (raw?.ingredients ?? []).some((i) => !!i?.referenceId || !!i?.nameHebrew?.trim())
    const shoppingWhy = hasIngredients ? undefined : this.translation_.translate('export_why_no_ingredients')
    const prep =
      this.recipeType_() === 'dish'
        ? { id: 'dish-checklist', labelKey: 'export_prep_checklist_by_dish' }
        : { id: 'cooking-steps', labelKey: 'export_steps_row' }
    return [
      {
        titleKey: 'export_group_recipe',
        icon: 'table-2',
        items: [{ id: 'recipe-info', labelKey: 'export_recipe_info', view: true, export: true }]
      },
      {
        titleKey: 'export_group_prep',
        icon: 'clipboard-list',
        items: [{ ...prep, view: true, export: true }]
      },
      {
        titleKey: 'toolbar_shopping',
        icon: 'shopping-cart',
        items: [
          { id: 'shopping-all', labelKey: 'export_shopping_all', view: true, export: true, disabledWhy: shoppingWhy },
          {
            id: 'shopping-supplier',
            labelKey: 'export_shopping_by_supplier',
            view: true,
            export: true,
            disabledWhy: shoppingWhy
          }
        ]
      },
      {
        titleKey: 'toolbar_all',
        icon: 'package',
        items: [{ id: 'all', labelKey: 'export_all_together', view: true, export: true }]
      }
    ]
  })

  protected exportWide_ = computed<ExportSheetWide[]>(() => [
    { id: 'print', labelKey: 'recipe_print', icon: 'printer' }
  ])

  protected totalWeightG_ = computed(() => {
    this.ingredientsFormVersion_()
    const raw = this.recipeForm_.getRawValue() as { total_weight_g?: number }
    return raw?.total_weight_g ?? 0
  })

  protected totalBrutoWeightG_ = signal(0)
  protected totalVolumeL_ = signal(0)
  protected totalVolumeMl_ = signal(0)
  protected unconvertibleForWeight_ = signal<string[]>([])
  protected unconvertibleForVolume_ = signal<string[]>([])

  protected recipeForm_ = this.fb.group(
    {
      nameHebrew: ['', Validators.required],
      recipe_type: ['preparation'],
      serving_portions: [1, [Validators.required, Validators.min(1)]],
      yield_conversions: this.fb.array([this.fb.group({ amount: [0], unit: ['gram'] })]),
      ingredients: this.fb.array([]),
      workflow_items: this.fb.array([]),
      total_weight_g: [0],
      total_cost: [0],
      labels: [[] as string[]],
      course: [''],
      default_station: [''],
      logistics: this.fb.group({
        baseline: this.fb.array([])
      })
    },
    { validators: (c) => this.recipeFormService_.recipeFormValidator(c) }
  )

  protected portions_ = toSignal(
    this.recipeForm_
      .get('serving_portions')!
      .valueChanges.pipe(startWith(this.recipeForm_.get('serving_portions')?.value ?? 1)),
    { initialValue: 1 }
  )

  /** Writable signal so patchFormFromRecipe can update it even when emitEvent:false suppresses valueChanges. */
  protected recipeType_ = signal<'dish' | 'preparation'>('preparation')

  private readonly allergenLines_ = computed(() => {
    this.ingredientsFormVersion_()
    const raw = this.recipeForm_.getRawValue() as { ingredients?: { referenceId?: string; item_type?: string }[] }
    return (raw?.ingredients ?? [])
      .filter((r) => r?.referenceId)
      .map((r) => ({
        referenceId: r.referenceId,
        type: (r.item_type === 'recipe' ? 'recipe' : 'product') as 'product' | 'recipe'
      }))
  })

  /** Allergens of the whole open recipe (sub-recipes included), read from the form so it follows every edit. */
  protected rolledUpAllergens_ = computed(() =>
    resolveIngredientAllergens(this.allergenLines_(), this.state_.recipesById_(), this.state_.productsById_())
  )

  /** ADR 0041: a product of the open recipe still waits for its allergens to be checked. */
  protected isAllergensUnchecked_ = computed(() =>
    hasUncheckedAllergens(this.allergenLines_(), this.state_.recipesById_(), this.state_.productsById_())
  )

  /** Auto-labels from current form ingredients (for header preview). */
  protected liveAutoLabels_ = computed(() => {
    this.ingredientsFormVersion_()
    const raw = this.recipeForm_.getRawValue() as { ingredients?: { referenceId?: string; item_type?: string }[] }
    const rows = raw?.ingredients ?? []
    const productIds = rows
      .filter((r: { referenceId?: string; item_type?: string }) => r?.referenceId && r?.item_type !== 'recipe')
      .map((r: { referenceId?: string }) => r.referenceId!)
    const products = this.state_.products_().filter((p) => productIds.includes(p._id))
    const triggerSet = new Set<string>()
    products.forEach((p) => {
      ;(p.categories ?? []).forEach((c) => triggerSet.add(c))
      ;(p.allergens ?? []).forEach((a) => triggerSet.add(a))
    })
    return this.metadataRegistry_
      .allLabels_()
      .filter((def) => def.autoTriggers?.some((t) => triggerSet.has(t)))
      .map((def) => def.key)
  })

  private destroyRef = inject(DestroyRef)
  private readonly host_ = inject(ElementRef)
  private isWatchingNavigation_ = false
  /** Plan 905: the name of the recipe this one was opened from (its work kept), or null. */
  protected readonly chainParentName_ = signal<string | null>(null)

  private cachedPrepItems_: {
    preparationName?: string
    categoryName?: string
    mainCategoryName?: string
    quantity?: number
    unit?: string
  }[] = []
  private cachedSteps_: { order?: number; instruction?: string; labor_time?: number; cooking_time?: number }[] = []

  constructor() {
    this.logisticsPicker.connect(this.logisticsBaselineArray)
    this.recipeExport.connect({
      recipe: () => this.buildRecipeFromForm(),
      quantity: () => this.exportQuantity_()
    })

    this.ingredientsArray.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateTotalWeightG()
      this.ingredientsFormVersion_.update((v) => v + 1)
    })

    this.recipeForm_
      .get('recipe_type')
      ?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        this.recipeType_.set(type === 'dish' ? 'dish' : 'preparation')
        this.onRecipeTypeChange(type)
      })

    // Plan 905: the router keeps this page when only the recipe id changes (a dish, its preparation, back again),
    // and `ngOnInit` runs once; a new id brings new resolved data, which loads that recipe here.
    this.route_.data.pipe(skip(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadNextRecipe_())
  }

  /** Plan 905: the same page instance shows another recipe: start clean, then load it as on first entry. */
  private loadNextRecipe_(): void {
    this.isHistoryViewMode_.set(false)
    if (this.recipeForm_.disabled) this.recipeForm_.enable({ emitEvent: false })
    this.resetToNewForm_()
    this.recipeHeaderRef_()?.yield.isManualOverride_.set(false)
    this.unsaved_.reset()
    // The header's yield helpers read the form; a new trigger after the load makes them read the new recipe.
    void this.ngOnInit().then(() => this.resetTrigger_.update((v) => v + 1))
  }

  private onRecipeTypeChange(type: string | null): void {
    if (type == null) return
    const isDish = type === 'dish'

    // Always save current form data to its own type's cache before switching
    if (!isDish) {
      // Was dish, now switching to steps — save dish data
      this.cachedPrepItems_ = this.workflowArray.controls.map((c) => c.getRawValue() as never)
    } else {
      // Was steps, now switching to dish — save steps data
      this.cachedSteps_ = this.workflowArray.controls.map((c) => c.getRawValue() as never)
    }

    this.workflowArray.clear()

    if (isDish) {
      if (this.cachedPrepItems_.length > 0) {
        // Restore original prep items (with full quantity/unit/category)
        this.cachedPrepItems_.forEach((row) => this.workflowArray.push(this.recipeFormService_.createPrepItemRow(row)))
      } else {
        this.workflowArray.push(this.recipeFormService_.createPrepItemRow())
      }
    } else {
      if (this.cachedSteps_.length > 0) {
        // Restore cached steps with full content (fixes bug: previously only order was restored)
        this.cachedSteps_.forEach((step, i) => {
          const group = this.recipeFormService_.createStepGroup(step.order ?? i + 1)
          group.patchValue({
            instruction: step.instruction ?? '',
            labor_time: step.labor_time ?? 0,
            cooking_time: step.cooking_time ?? 0
          })
          this.workflowArray.push(group)
        })
      } else if (this.cachedPrepItems_.length > 0) {
        // First-time switch: convert prep item names → step instructions
        this.cachedPrepItems_.forEach((item, i) => {
          const group = this.recipeFormService_.createStepGroup(i + 1)
          group.patchValue({ instruction: item.preparationName ?? '' })
          this.workflowArray.push(group)
        })
      } else {
        this.workflowArray.push(this.recipeFormService_.createStepGroup(1))
      }
    }
  }

  /** Resets the form to a blank state for creating a new recipe/dish. */
  private resetToNewForm_(): void {
    this.sourceFileId_ = null
    this.aiFlow_.holdPhoto(null)
    this.aiFlow_.holdSourceFileId(null)
    this.recipeImageUrl_.set(null)
    this.recipeRating_.set(0)
    this.recipeId_.set(null)
    this.isApproved_.set(false)
    this.isNetoConfirmed_.set(false)
    this.savedPortions_.set(null)
    this.hasUnsavedAiDraft_ = false
    this.cachedPrepItems_ = []
    this.cachedSteps_ = []

    this.recipeForm_.patchValue(
      {
        nameHebrew: '',
        recipe_type: 'preparation',
        serving_portions: 1,
        total_weight_g: 0,
        total_cost: 0,
        labels: []
      },
      { emitEvent: false }
    )
    // emitEvent:false skips the recipe_type subscription, so sync the signal by hand — otherwise the
    // template stays in dish mode and binds prep-item controls to the step row pushed below.
    this.recipeType_.set('preparation')

    this.yieldConversionsArray.clear()
    this.yieldConversionsArray.push(this.fb.group({ amount: [0], unit: ['gram'] }))

    this.ingredientsArray.clear()
    this.addNewIngredientRow()
    this.workflowArray.clear()
    this.workflowArray.push(this.recipeFormService_.createStepGroup(1))

    this.logisticsBaselineArray.clear()

    this.recipeForm_.updateValueAndValidity({ emitEvent: false })
    this.recipeForm_.markAsPristine()
    this.resetTrigger_.update((v) => v + 1)
  }

  private updateTotalWeightG(): void {
    const result = this.recipeFormService_.computeWeightsAndVolumes(this.recipeForm_)
    this.recipeForm_.get('total_weight_g')?.setValue(result.totalWeightG, { emitEvent: false })
    this.totalBrutoWeightG_.set(result.totalBrutoWeightG)
    this.totalVolumeL_.set(result.totalVolumeL)
    this.totalVolumeMl_.set(result.totalVolumeMl)
    this.unconvertibleForWeight_.set(result.unconvertibleForWeight)
    this.unconvertibleForVolume_.set(result.unconvertibleForVolume)
  }

  async ngOnInit(): Promise<void> {
    // Reset guard flag so canDeactivate works correctly if the component is reused
    // (Angular may reuse the same instance when navigating between recipe-builder/:id routes).
    this.isSubmitted = false
    this.hasUnsavedAiDraft_ = false
    this.chainParentName_.set(this.leaveChain_()[0]?.link.name ?? null)
    const lsIngredients = localStorage.getItem('rb_col_ingredients')
    if (lsIngredients !== null) this.isTableLogicCollapsed_.set(JSON.parse(lsIngredients))
    const lsWorkflow = localStorage.getItem('rb_col_workflow')
    if (lsWorkflow !== null) this.isWorkflowLogicCollapsed_.set(JSON.parse(lsWorkflow))
    const lsLogistics = localStorage.getItem('rb_col_logistics')
    if (lsLogistics !== null) this.isLogisticsLogicCollapsed_.set(JSON.parse(lsLogistics))

    const q = this.route_.snapshot.queryParams
    const view = q['view']
    const entityType = q['entityType'] as string | undefined
    const entityId = q['entityId']
    const versionAtStr = q['versionAt']

    if (view === 'history' && entityType && entityId && versionAtStr) {
      const versionAt = Number(versionAtStr)
      if (!Number.isNaN(versionAt) && (entityType === 'recipe' || entityType === 'dish')) {
        const entry = await this.versionHistory_.getVersionEntry(entityType as VersionEntityType, entityId, versionAt)
        if (entry && (entry.entityType === 'recipe' || entry.entityType === 'dish')) {
          const snapshot = entry.snapshot as Recipe
          this.patchFormFromRecipe(snapshot)
          this.isHistoryViewMode_.set(true)
          this.recipeForm_.disable()
        } else {
          this.userMsg_.onSetErrorMsg(this.translation_.translate('version_not_found'))
        }
      }
    } else {
      this.aiFlow_.init({
        recipeForm: this.recipeForm_,
        ingredientsFormVersion_: this.ingredientsFormVersion_,
        netoConfirmed_: this.isNetoConfirmed_,
        addNewIngredientRow: () => this.addNewIngredientRow()
      })

      const recipe = this.route_.snapshot.data['recipe'] as Recipe | null
      if (recipe) {
        this.recipeId_.set(recipe._id)
        this.patchFormFromRecipe(recipe)
      } else {
        this.recipeId_.set(null)
        const gotDraft = this.aiFlow_.applyPendingDraft()
        // The draft lands in the baseline snapshot below, so flag it explicitly:
        // an applied draft is unsaved work until the recipe is saved.
        this.hasUnsavedAiDraft_ = gotDraft
        if (!gotDraft) {
          const type = this.route_.snapshot.queryParams['type'] as string | undefined
          if (type === 'dish') {
            // Plan 614: a dish opened from the menu starts with the menu's dish name
            const startName = String(this.route_.snapshot.queryParams['name'] ?? '')
              .trim()
              .slice(0, 120)
            this.recipeForm_.patchValue(
              {
                recipe_type: 'dish',
                serving_portions: 1,
                ...(startName ? { nameHebrew: startName } : {})
              },
              { emitEvent: false }
            )
            this.applyMenuCourse_()
            this.yieldConversionsArray.clear()
            this.yieldConversionsArray.push(this.fb.group({ amount: [1], unit: ['dish'] }))
            this.workflowArray.clear()
            this.workflowArray.push(this.recipeFormService_.createPrepItemRow())
          }
        }
      }
    }

    if (this.ingredientsArray.length === 0) {
      this.addNewIngredientRow()
      runInInjectionContext(this.injector_, () => {
        afterNextRender(() => this.focusIngredientSearchAtRow_.set(0))
      })
    }
    this.ensureWorkflowRow_()
    this.recipeForm_.get('nameHebrew')?.setAsyncValidators([(ctrl) => this.duplicateNameValidator_(ctrl)])
    // Prevent stacking on component reuse (Angular reuses the same instance across
    // recipe-builder/:id navigations — destroyRef never fires).
    this.recipeTypeRevalidationSub_?.unsubscribe()
    this.recipeTypeRevalidationSub_ = this.recipeForm_
      .get('recipe_type')
      ?.valueChanges.subscribe(() => this.recipeForm_.get('nameHebrew')?.updateValueAndValidity())
    this.updateTotalWeightG()
    this.recipeForm_.markAsPristine()
    // Clear any stale async-validation errors left over from a previous recipe on
    // this reused component instance, and run a fresh check with the correct ID.
    this.recipeForm_.get('nameHebrew')?.updateValueAndValidity()
    if (!this.isHistoryViewMode_() && !this.recipeForm_.disabled) {
      // Defer snapshot capture to after the first render so that child component effects
      // (e.g. RecipeHeaderComponent auto-syncs yield from ingredient metrics) have already
      // run. Capturing the snapshot before effects fire causes false-positive dirty guards
      // whenever the computed yield differs from the stored yieldAmount.
      runInInjectionContext(this.injector_, () => {
        afterNextRender(() => {
          this.unsaved_.markSaved()
          this.recipeForm_.markAsPristine()
          this.restoreKeptWork_()
        })
      })
    }

    const actions: HeroFabAction[] = [
      { labelKey: 'ai_recipe_edit', icon: 'sparkles', run: () => this.onAiEditClick(), module: 'ai_create' },
      { labelKey: 'export', icon: 'printer', run: () => this.recipeExport.openSheet() }
    ]
    if (this.recipeId_()) {
      actions.push({
        labelKey: 'cook_view',
        icon: 'cooking-pot',
        run: () => this.goToCookFromHeroFab()
      })
    }
    this.heroFab_.setPageActions(actions, 'replace')
    // Plan 905: `ngOnInit` runs again for each recipe this page shows; one watcher is enough.
    if (this.isWatchingNavigation_) return
    this.isWatchingNavigation_ = true
    this.router_.events
      .pipe(
        filter((e): e is NavigationStart => e instanceof NavigationStart),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((e) => {
        if (!e.url.startsWith('/recipe-builder')) {
          this.recipeExport.closeAllExportOverlays()
        }
      })
  }

  ngOnDestroy(): void {
    this.recipeExport.closeAllExportOverlays()
    this.heroFab_.clearPageActions()
    this.recipeTypeRevalidationSub_?.unsubscribe()
  }

  // ─── AI Edit ─────────────────────────────────────────────────────

  protected onAiEditClick(): void {
    this.aiFlow_.openEditModal()
  }

  protected goToCookFromHeroFab(): void {
    const id = this.recipeId_()
    void this.router_.navigate(id ? ['/cook', id] : ['/cook'])
  }

  /** Async validator: duplicate name across all recipe types (excludes current id when editing).
   * Dishes and preparations share a global name namespace — same name in either
   * collection is a conflict. Excludes the record being edited (by _id) from both
   * collections so type-change saves (preparation → dish) are not falsely blocked
   * mid-edit: the preparation being converted is the same logical item. */
  private duplicateNameValidator_(control: AbstractControl): Observable<ValidationErrors | null> {
    return timer(300).pipe(
      switchMap(() => {
        const name = (control.value ?? '').toString().trim()
        if (!name) return of(null)
        const currentId = this.recipeId_()
        const combined = [...this.recipeDataService_.allRecipes_(), ...this.dishDataService_.allDishes_()]
        const twin = findDuplicateName(combined, name, currentId)
        if (!twin) return of(null)
        console.warn('[duplicateName]', twin)
        return of({
          duplicateName: {
            _id: twin._id,
            isDish: twin.recipeType === 'dish',
            fromMaster: !!twin._masterId && twin._masterId !== twin._id
          }
        })
      })
    )
  }

  private patchFormFromRecipe(recipe: Recipe): void {
    this.isApproved_.set(recipe.isApproved)
    this.recipeFormService_.patchFormFromRecipe(this.recipeForm_, recipe)
    this.recipeImageUrl_.set(recipe.imageUrl ?? null)
    this.sourceFileId_ = recipe.sourceFileId ?? null
    this.recipeRating_.set(recipe.rating ?? 0)
    this.isNetoConfirmed_.set(recipe.netoConfirmed ?? false)
    const stored = recipe.recipeType === 'dish' ? (recipe.steps ?? []) : []
    this.cachedSteps_ = stored.map((s) => ({
      order: s.order,
      instruction: s.instruction,
      labor_time: s.laborTimeMinutes,
      cooking_time: s.cookingTimeSecs
    }))
    // Capture saved portions for the dish reset button (only for existing dishes).
    const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'
    this.savedPortions_.set(isDish ? (recipe.yieldAmount ?? null) : null)
    // patchFormFromRecipe uses emitEvent:false, so recipe_type.valueChanges never fires.
    // Manually sync recipeType_ so the template renders the correct workflow format.
    this.recipeType_.set(isDish ? 'dish' : 'preparation')
    // Record the original type so save gates can detect type-change and prompt the user.
    this.initialRecipeType_ = isDish ? 'dish' : 'preparation'
    this.masterId_ = recipe._masterId ?? null
  }

  private ensureWorkflowRow_(): void {
    if (this.workflowArray.length > 0) return
    const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'
    this.workflowArray.push(
      isDish ? this.recipeFormService_.createPrepItemRow() : this.recipeFormService_.createStepGroup(1)
    )
  }

  // ─── Leave and return (plan 782) ─────────────────────────────────

  /** Opens a product's full edit form; the typed work is kept and put back when the chef returns here. */
  protected onEditProduct(id: string): void {
    const key = this.keepSideWork_()
    void this.returnTo_.leaveFor(['/inventory/edit', id], { draft: { key, value: this.buildRecipeFromForm() } })
  }

  /**
   * Plan 905: the pencil on a preparation row opens that preparation's builder with no question. This recipe's work
   * is kept (as for a product) with a chain link — its name, whether it had changes, the row — so the preparation
   * can bring the chef back here, or ask one question about both recipes when the chef goes somewhere else.
   */
  protected onEditSubRecipe(target: { id: string; row: number }): void {
    const key = this.keepSideWork_()
    const link: ChainLink = { name: this.chainName_(), changed: this.hasRealChanges(), row: target.row }
    this.returnTo_.keepDraft(key + ':chain', link)
    void this.returnTo_.leaveFor(['/recipe-builder', target.id], { draft: { key, value: this.buildRecipeFromForm() } })
  }

  /** Keeps what lives outside the form copy; returns the kept-work key of this page. */
  private keepSideWork_(): string {
    const key = this.keptWorkKey_()
    // The header's "the chef typed the yield" flag lives outside the form; without it the yield is recalculated.
    this.returnTo_.keepDraft(key + ':yield-manual', this.recipeHeaderRef_()?.yield.isManualOverride_() ?? false)
    // Plan 885: the photo of an unsaved AI draft waits for the save, so it travels with the kept work.
    this.returnTo_.keepDraft(key + ':photo', this.aiFlow_.pendingPhoto())
    this.returnTo_.keepDraft(key + ':source', this.aiFlow_.pendingSourceFileId())
    return key
  }

  /** Plan 905: back to the recipe this preparation was opened from (the usual question if this one changed). */
  protected onBackToChainParent(): void {
    void this.returnTo_.goBack(this.route_, this.backRoute_().join('/'))
  }

  /** One key per recipe page. */
  private keptWorkKey_(): string {
    return this.keptWorkKeyFor_(this.returnTo_.here())
  }

  /**
   * The kept-work key of the recipe page at `url`. The product form adds `?addedProduct=` and a saved preparation
   * adds `?saved=` on the way back (plan 905); neither is part of it.
   */
  private keptWorkKeyFor_(url: string): string {
    const tree = this.router_.parseUrl(url)
    delete tree.queryParams['addedProduct']
    delete tree.queryParams['saved']
    return 'recipe-builder:' + this.router_.serializeUrl(tree)
  }

  /** The recipe's name for the leave question; a recipe with no name yet says so. */
  private chainName_(): string {
    const name = String(this.recipeForm_.get('nameHebrew')?.value ?? '').trim()
    return name || this.translation_.translate('rb_untitled_recipe')
  }

  /** Plan 905: the recipes up the chain that keep their work while this one is open, nearest first. */
  private leaveChain_(): ChainEntry[] {
    const chain: ChainEntry[] = []
    let url = this.returnTo_.safeUrl(this.route_.snapshot.queryParams['returnUrl'] as string | undefined)
    while (url && url.startsWith('/recipe-builder') && chain.length < 10) {
      const key = this.keptWorkKeyFor_(url)
      const link = this.returnTo_.peekDraft<ChainLink>(key + ':chain')
      if (!link) break
      chain.push({ key, url, link })
      const parentReturn = this.router_.parseUrl(url).queryParams['returnUrl'] as string | undefined
      url = this.returnTo_.safeUrl(parentReturn)
    }
    return chain
  }

  /**
   * For pendingChangesGuard (plan 905): going back up the chain keeps the usual question about this recipe only (the
   * recipes up the chain keep their work). Going anywhere else asks once, naming every recipe of the chain that
   * changed; with no change anywhere it does not ask. Either way the kept work of the chain is let go.
   */
  confirmLeaveTo(nextUrl: string): Promise<boolean> | null {
    const chain = this.leaveChain_()
    if (!chain.length) return null
    const pathOf = (url: string): string => url.split(/[?#]/)[0]
    const nextPath = pathOf(nextUrl)
    if (nextPath === pathOf(this.router_.url) || chain.some((c) => pathOf(c.url) === nextPath)) return null
    return this.askLeaveChain_(chain)
  }

  private async askLeaveChain_(chain: ChainEntry[]): Promise<boolean> {
    const changedUp = chain.filter((c) => c.link.changed).reverse()
    const isChangedHere = this.hasRealChanges()
    if (!changedUp.length && !isChangedHere) {
      this.dropChain_(chain)
      return true
    }
    const names = [...changedUp.map((c) => c.link.name), ...(isChangedHere ? [this.chainName_()] : [])]
    const message = this.translation_.translate('rb_chain_unsaved_confirm').replace('{names}', names.join(', '))
    const answer = await this.confirmModal_.openTernary(message, {
      variant: 'warning',
      saveLabel: 'leave_without_saving',
      saveButtonLabel: 'rb_chain_save_all_and_leave'
    })
    if (answer === 'cancel') return false
    if (answer === 'save') {
      if (isChangedHere && !(await this.saveAndWait())) return false
      for (const entry of changedUp) {
        const kept = this.returnTo_.peekDraft<Recipe>(entry.key)
        if (!kept) continue
        try {
          await this.state_.saveRecipe({ ...kept, autoLabels: this.recipeFormService_.computeAutoLabels(kept) })
        } catch (err) {
          if (!refusalShownToUser(err)) this.userMsg_.onSetErrorMsg(this.translation_.translate('approval_error'))
          return false
        }
      }
    }
    this.dropChain_(chain)
    return true
  }

  /** Lets go of the work the chain kept: the chef left it. */
  private dropChain_(chain: ChainEntry[]): void {
    for (const entry of chain) {
      for (const part of KEPT_WORK_PARTS) this.returnTo_.takeDraft(entry.key + part)
    }
  }

  /** Plan 905: back from a preparation, its row's pencil has the focus again. */
  private focusRowEditAfterRender_(row: number): void {
    runInInjectionContext(this.injector_, () => {
      afterNextRender(() => {
        const host = this.host_.nativeElement as HTMLElement
        host.querySelector<HTMLElement>(`[data-testid="rb-row-edit"][data-row="${row}"]`)?.focus()
      })
    })
  }

  /** Puts back the work kept before leaving. The saved snapshot stays, so the leave question still protects it. */
  private restoreKeptWork_(): void {
    const key = this.keptWorkKey_()
    const kept = this.returnTo_.takeDraft<Recipe>(key)
    const isYieldManual = this.returnTo_.takeDraft<boolean>(key + ':yield-manual') === true
    const photo = this.returnTo_.takeDraft<File>(key + ':photo')
    const link = this.returnTo_.takeDraft<ChainLink>(key + ':chain')
    if (!kept) return
    if (link) this.focusRowEditAfterRender_(link.row)
    this.aiFlow_.holdPhoto(photo)
    this.aiFlow_.holdSourceFileId(this.returnTo_.takeDraft<string>(key + ':source'))
    this.recipeHeaderRef_()?.yield.isManualOverride_.set(isYieldManual)
    // These describe the stored record; the kept form copy must not replace them.
    const initialRecipeType = this.initialRecipeType_
    const masterId = this.masterId_
    const savedPortions = this.savedPortions_()
    // Patching leaves the tools rows alone when there are none, so removed tools would come back.
    this.logisticsBaselineArray.clear()
    this.patchFormFromRecipe(kept)
    this.initialRecipeType_ = initialRecipeType
    this.masterId_ = masterId
    this.savedPortions_.set(savedPortions)
    if (this.ingredientsArray.length === 0) this.addNewIngredientRow()
    this.ensureWorkflowRow_()
    this.updateTotalWeightG()
    this.ingredientsFormVersion_.update((v) => v + 1)
    this.resetTrigger_.update((v) => v + 1)
    this.recipeForm_.get('nameHebrew')?.updateValueAndValidity()
  }

  //GETTERS
  get yieldConversionsArray() {
    return this.recipeForm_.get('yield_conversions') as FormArray
  }

  get workflowArray() {
    return this.recipeForm_.get('workflow_items') as FormArray
  }

  get ingredientsArray() {
    return this.recipeForm_.get('ingredients') as FormArray
  }

  protected get logisticsBaselineArray(): FormArray {
    return (this.recipeForm_.get('logistics') as FormGroup)?.get('baseline') as FormArray
  }

  /** For pendingChangesGuard: true when current form value differs from initial state when user entered the page. */
  hasRealChanges(): boolean {
    if (this.isHistoryViewMode_() || this.recipeForm_.disabled) return false
    // New and existing recipes share the snapshot comparison: every field change counts as unsaved.
    return this.unsaved_.hasChanges()
  }

  /** For pendingChangesGuard: save the recipe and resolve once done. */
  async saveAndWait(): Promise<boolean> {
    const headerValid = this.recipeHeaderRef_()?.validate() ?? true

    // Neto/portions confirmation gate.
    const headerRef = this.recipeHeaderRef_()
    if (headerRef?.isYieldManualOverride() && !this.isNetoConfirmed_()) {
      const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'
      const confirmed = await this.confirmModal_.open(
        isDish ? 'dish_portions_confirm_message' : 'neto_confirm_message',
        {
          saveLabel: 'confirm',
          headerKey: isDish ? 'dish_portions_confirm_header' : 'neto_confirm_header'
        }
      )
      if (!confirmed) return false
      this.isNetoConfirmed_.set(true)
    }

    // Type-change confirmation gate — same check as in saveRecipe().
    if (this.recipeId_() && this.initialRecipeType_) {
      const formType = this.recipeForm_.get('recipe_type')?.value === 'dish' ? 'dish' : 'preparation'
      if (formType !== this.initialRecipeType_) {
        const toDish = formType === 'dish'
        const confirmed = await this.confirmModal_.open(
          toDish ? 'type_change_to_dish_message' : 'type_change_to_preparation_message',
          {
            saveLabel: 'confirm',
            headerKey: toDish ? 'type_change_to_dish_header' : 'type_change_to_preparation_header',
            variant: 'warning'
          }
        )
        if (!confirmed) return false
      }
    }

    // Safety net: if a stale duplicateName error survived to this point, re-validate.
    const nameCtrl = this.recipeForm_.get('nameHebrew')
    if (nameCtrl?.errors?.['duplicateName'] && !this.recipeForm_.pending) {
      nameCtrl.updateValueAndValidity()
    }

    // Wait for async validators to settle before checking validity.
    if (this.recipeForm_.pending) {
      await firstValueFrom(
        this.recipeForm_.statusChanges.pipe(
          filter((s) => s !== 'PENDING'),
          take(1)
        )
      )
    }

    if (this.recipeForm_.invalid || !headerValid) {
      this.recipeForm_.markAllAsTouched()
      const msg = this.getRecipeValidationError_()
      this.userMsg_.onSetErrorMsg(msg)
      return false
    }

    // Same scope question saveRecipe() asks. This is the leave-the-page guard's
    // save path, and without it an edit made on the way out silently lands on
    // the user's own copy only — and sets _userModified, excluding that recipe
    // from every future master update. forcePrompt mirrors saveRecipe()'s own
    // isNewRecipe-by-admin case (2026-09-30).
    const isNewRecipeOnLeave = !this.recipeId_()
    const scope = await this.masterPush_.askScope(
      { _masterId: this.masterId_ ?? undefined },
      { entity: this.scopeEntity(), isNew: isNewRecipeOnLeave && this.isAdmin_() }
    )
    if (scope === 'cancel') return false

    this.saving.setSaving(true)
    if (this.aiFlow_.pendingPhoto() || this.aiFlow_.pendingSourceFileId()) await this.keepSourcePhoto_()
    const recipe = this.buildRecipeFromForm()
    recipe.autoLabels = this.recipeFormService_.computeAutoLabels(recipe)

    try {
      const saved = await this.state_.saveRecipe(recipe)
      if (saved?._id) this.aiFlow_.confirmAiShot(saved._id)
      this.noteSavedForReturn_(saved?._id)
      if (scope === 'everyone' && saved) this.masterPush_.pushToMaster(saved)
      this.saving.setSaving(false)
      this.isSubmitted = true
      return true
    } catch (err) {
      this.saving.setSaving(false)
      // Plan 540: kitchen-state / the interceptor already showed the toast; mark the refused fields.
      this.recipeHeaderRef_()?.markServerErrors(err)
      if (!refusalShownToUser(err)) this.userMsg_.onSetErrorMsg(this.translation_.translate('error_saving_recipe'))
      return false
    }
  }

  /** Normalized form value for comparison (numbers coerced, labels sorted). */
  private getRecipeSnapshotForComparison(): string {
    const raw = this.recipeForm_.getRawValue() as Record<string, unknown>
    const labels = (raw?.['labels'] ?? []) as string[]
    const normalizedLabels = [...labels].sort((a, b) => (a ?? '').localeCompare(b ?? ''))
    const yieldConv = (raw?.['yield_conversions'] ?? []) as { amount?: number | string; unit?: string }[]
    const yieldNorm = yieldConv.map((c) => ({
      amount: Math.round(Number(c?.amount ?? 0) * 100) / 100,
      unit: (c?.unit ?? '').toString()
    }))
    const ingredients = (raw?.['ingredients'] ?? []) as {
      referenceId?: string
      nameHebrew?: string
      item_type?: string
      amount_net?: number | string
      unit?: string
      total_cost?: number
      supplierId?: string | null
    }[]
    const ingNorm = ingredients.map((ing) => ({
      referenceId: (ing?.referenceId ?? '').toString(),
      nameHebrew: (ing?.nameHebrew ?? '').toString(),
      item_type: (ing?.item_type ?? '').toString(),
      amount_net: Number(ing?.amount_net ?? 0),
      unit: (ing?.unit ?? '').toString(),
      supplierId: (ing?.supplierId ?? '').toString()
    }))
    const workflow = (raw?.['workflow_items'] ?? []) as Record<string, unknown>[]
    const workflowNorm = workflow.map((row) => {
      if (
        row?.['order'] != null ||
        row?.['instruction'] != null ||
        row?.['labor_time'] != null ||
        row?.['cooking_time'] != null
      ) {
        return {
          order: Number(row?.['order'] ?? 0),
          instruction: (row?.['instruction'] ?? '').toString(),
          labor_time: Number(row?.['labor_time'] ?? 0),
          cooking_time: Number(row?.['cooking_time'] ?? 0)
        }
      }
      return {
        preparationName: (row?.['preparationName'] ?? '').toString(),
        categoryName: (row?.['categoryName'] ?? '').toString(),
        mainCategoryName: (row?.['mainCategoryName'] ?? '').toString(),
        quantity: Number(row?.['quantity'] ?? 0),
        unit: (row?.['unit'] ?? '').toString()
      }
    })
    const logistics = raw?.['logistics'] as { baseline?: unknown[] } | undefined
    const baselineRaw = (logistics?.['baseline'] ?? []) as {
      equipmentId?: string
      quantity?: number
      phase?: string
      isCritical?: boolean
      notes?: string
    }[]
    const baselineNorm = baselineRaw.map((r) => ({
      equipmentId: (r?.equipmentId ?? '').toString(),
      quantity: Number(r?.quantity ?? 0),
      phase: (r?.phase ?? 'both').toString(),
      isCritical: !!r?.isCritical,
      notes: (r?.notes ?? '').toString()
    }))
    const normalized = {
      nameHebrew: (raw?.['nameHebrew'] ?? '').toString(),
      recipe_type: (raw?.['recipe_type'] ?? 'preparation').toString(),
      serving_portions: Number(raw?.['serving_portions'] ?? 1),
      labels: normalizedLabels,
      course: (raw?.['course'] ?? '').toString(),
      default_station: (raw?.['default_station'] ?? '').toString(),
      yield_conversions: yieldNorm,
      ingredients: ingNorm,
      workflow_items: workflowNorm,
      logistics_baseline: baselineNorm,
      // Signal-backed state saved by buildRecipeFromForm() but not held by the form:
      // mirror it here or the dirty check cannot see it (a rating-only change went unnoticed).
      imageUrl: this.recipeImageUrl_() ?? null,
      rating: this.recipeRating_(),
      isApproved: this.isApproved_(),
      netoConfirmed: this.isNetoConfirmed_()
    }
    return JSON.stringify(normalized)
  }

  //CREATE

  addNewStep(category?: string | void): void {
    const nextOrder = this.workflowArray.length + 1
    const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'

    const newGroup = isDish
      ? this.recipeFormService_.createPrepItemRow({
          categoryName: (category as string) || '',
          mainCategoryName: (category as string) || ''
        })
      : this.recipeFormService_.createStepGroup(nextOrder)

    this.workflowArray.push(newGroup)
    this.focusWorkflowRowAt_.set(this.workflowArray.length - 1)
  }

  //UPDATE

  protected onImageChange(url: string): void {
    this.recipeImageUrl_.set(url)
  }

  /** Plan 511: at most one empty row (no item name) — an existing one is focused instead of adding another. */
  addNewIngredientRow(): void {
    const emptyIndex = this.ingredientsArray.controls.findIndex(
      (g) => !(g.get('nameHebrew')?.value ?? '').toString().trim()
    )
    if (emptyIndex !== -1) {
      this.focusIngredientSearchAtRow_.set(emptyIndex)
      return
    }
    const newGroup = this.recipeFormService_.createIngredientGroup()
    this.ingredientsArray.push(newGroup)
    this.ingredientsArray.updateValueAndValidity()
    this.focusIngredientSearchAtRow_.set(this.ingredientsArray.length - 1)
  }

  protected onIngredientSearchFocusDone(): void {
    this.focusIngredientSearchAtRow_.set(null)
  }

  /** True (and a toast shown) when a sub-recipe line of the open form leads back to the recipe being edited. */
  private refuseRecipeLoop_(): boolean {
    const rootId = this.recipeId_()
    if (!rootId) return false
    const recipesById = this.state_.recipesById_()
    const rows = (this.recipeForm_.getRawValue() as { ingredients?: { referenceId?: string; item_type?: string }[] })
      .ingredients
    for (const row of rows ?? []) {
      if (row?.item_type !== 'recipe' || !row.referenceId) continue
      const sub = recipesById.get(row.referenceId)
      if (!sub) continue
      const chain = findRecipeCycle(rootId, sub, recipesById)
      if (chain) {
        this.userMsg_.onSetErrorMsg(
          this.translation_
            .translate('recipe_cycle_save_blocked')
            .replace('{name}', sub.nameHebrew)
            .replace('{path}', chain.join(' ← '))
        )
        return true
      }
    }
    return false
  }

  async saveRecipe(options?: { navigateOnSuccess?: boolean }): Promise<void> {
    const headerValid = this.recipeHeaderRef_()?.validate() ?? true
    if (this.recipeForm_.pending) {
      // Async validators (duplicate-name check) still running — block save to avoid racing
      this.userMsg_.onSetErrorMsg(this.translation_.translate('validating_please_wait'))
      return
    }
    if (this.recipeForm_.invalid || !headerValid) {
      this.recipeForm_.markAllAsTouched()
      const msg = this.getRecipeValidationError_()
      this.userMsg_.onSetErrorMsg(msg)
      return
    }

    if (this.ingredientsTableRef_()?.hasBlockingRows()) {
      this.hasBlockingIngredientsError_.set(true)
      this.userMsg_.onSetErrorMsg(this.translation_.translate('blocking_ingredients_error'))
      setTimeout(() => {
        document.querySelector('.incomplete-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 100)
      return
    }
    this.hasBlockingIngredientsError_.set(false)

    // Plan 837: last guard — a sub-recipe line that leads back to this recipe is never saved.
    if (this.refuseRecipeLoop_()) return

    // Unlinked ingredients confirmation gate
    if (this.ingredientsTableRef_()?.hasUnlinkedRows()) {
      const confirmed = await this.confirmModal_.open('save_with_unlinked_ingredients', { saveLabel: 'save_anyway' })
      if (!confirmed) return
    }

    // Neto/portions confirmation gate
    const headerRef = this.recipeHeaderRef_()
    if (headerRef?.isYieldManualOverride() && !this.isNetoConfirmed_()) {
      const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'
      const confirmed = await this.confirmModal_.open(
        isDish ? 'dish_portions_confirm_message' : 'neto_confirm_message',
        {
          saveLabel: 'confirm',
          headerKey: isDish ? 'dish_portions_confirm_header' : 'neto_confirm_header'
        }
      )
      if (!confirmed) return
      this.isNetoConfirmed_.set(true)
    }

    // Type-change confirmation gate — only fires when editing an existing record
    // and the user has switched recipe_type from what was originally loaded.
    if (this.recipeId_() && this.initialRecipeType_) {
      const formType = this.recipeForm_.get('recipe_type')?.value === 'dish' ? 'dish' : 'preparation'
      if (formType !== this.initialRecipeType_) {
        const toDish = formType === 'dish'
        const confirmed = await this.confirmModal_.open(
          toDish ? 'type_change_to_dish_message' : 'type_change_to_preparation_message',
          {
            saveLabel: 'confirm',
            headerKey: toDish ? 'type_change_to_dish_header' : 'type_change_to_preparation_header',
            variant: 'warning'
          }
        )
        if (!confirmed) return
      }
    }

    // TEMPORARY (dev-process-only, see chat 2026-09-26): editing a recipe cloned
    // from a shared master asks whether the change should also apply to that
    // master (everyone) or stay on this user's own copy. Open to any signed-in
    // user right now — see server/routes/generic.js push-to-master route header.
    let pushToMasterAfterSave = false
    const isNewRecipe = !this.recipeId_()
    if ((this.recipeId_() && this.masterId_) || (isNewRecipe && this.isAdmin_())) {
      const scope = await this.masterPush_.askScope(
        { _masterId: this.masterId_ ?? undefined },
        { entity: this.scopeEntity(), isNew: isNewRecipe }
      )
      if (scope === 'cancel') return
      pushToMasterAfterSave = scope === 'everyone'
    }

    const navigateOnSuccess = options?.navigateOnSuccess !== false
    this.saving.setSaving(true)
    if (this.aiFlow_.pendingPhoto() || this.aiFlow_.pendingSourceFileId()) await this.keepSourcePhoto_()
    const recipe = this.buildRecipeFromForm()
    recipe.autoLabels = this.recipeFormService_.computeAutoLabels(recipe)

    let saved: Recipe
    try {
      saved = await this.state_.saveRecipe(recipe)
      this.aiFlow_.confirmAiShot(saved._id)
    } catch (err) {
      this.saving.setSaving(false)
      this.recipeHeaderRef_()?.markServerErrors(err)
      if (!navigateOnSuccess && !refusalShownToUser(err)) {
        this.userMsg_.onSetErrorMsg(this.translation_.translate('approval_error'))
      }
      return
    }
    this.saving.setSaving(false)
    if (pushToMasterAfterSave) this.masterPush_.pushToMaster(saved)
    if (navigateOnSuccess) {
      this.isSubmitted = true
      const fromMenu = this.fromMenu_()
      if (fromMenu) await this.linkSavedToMenu_(fromMenu, saved)
      this.resetToNewForm_()
      this.goBack_(saved._id)
    } else {
      this.noteSavedForReturn_(saved._id)
      // If a type-change caused a new _id to be assigned, update recipeId_ so the
      // duplicate-name validator does not flag the same recipe as a conflict.
      if (saved._id && saved._id !== this.recipeId_()) {
        this.recipeId_.set(saved._id)
      }
      // Refresh the entry-time snapshot so the pending-changes guard does not
      // fire when the user navigates away after a successful in-place save.
      this.unsaved_.markSaved()
      this.hasUnsavedAiDraft_ = false
      this.initialRecipeType_ = saved.recipeType === 'dish' ? 'dish' : 'preparation'
      this.recipeForm_.markAsPristine()
      // Update savedPortions_ so the reset button reflects the newly saved value.
      if (saved.recipeType === 'dish') {
        this.savedPortions_.set(saved.yieldAmount ?? null)
      }
      this.userMsg_.onSetSuccessMsg(
        this.translation_.translate(this.isApproved_() ? 'approval_success' : 'unapproval_success')
      )
    }
  }

  protected onApproveStamp(): void {
    if (this.recipeId_() && this.hasRealChanges()) {
      this.confirmModal_.open('approve_stamp_unsaved_confirm', { saveLabel: 'save_changes' }).then((confirmed) => {
        if (!confirmed) return
        this.isApproved_.set(!this.isApproved_())
        this.saveRecipe({ navigateOnSuccess: false })
      })
      return
    }
    this.isApproved_.set(!this.isApproved_())
    if (this.recipeId_()) {
      this.saveRecipe({ navigateOnSuccess: false })
    }
  }

  navigateBackFromHistory(): void {
    this.goBack_()
  }

  /**
   * Plan 882: back and save return to the page that sent the person here (a safe `returnUrl`), with its `row` and,
   * after a save, `saved=<id>`. Without one the builder goes where it always went.
   */
  private goBack_(savedId?: string): void {
    const q = this.route_.snapshot.queryParams
    if (!this.returnTo_.safeUrl(q['returnUrl'])) {
      void this.router_.navigate(this.backRoute_())
      return
    }
    const row = q['row'] as string | undefined
    void this.returnTo_.goBack(this.route_, this.backRoute_().join('/'), {
      queryParams: { ...(row && { row }), ...(savedId && { saved: savedId }) }
    })
  }

  /** Plan 882: a save that does not navigate by itself (the leave question, the stamp) is noted for the row. */
  private noteSavedForReturn_(savedId: string | undefined): void {
    const row = this.route_.snapshot.queryParams['row'] as string | undefined
    if (row && savedId) this.returnTo_.keepDraft(MENU_IMPORT_SAVED_NOTE + row, savedId)
  }

  /** Plan 614: a dish opened from a menu section starts on the matching course (dish type), when one fits. */
  private applyMenuCourse_(): void {
    const section = String(this.route_.snapshot.queryParams['category'] ?? '')
    if (!section || !this.fromMenu_()) return
    const courses = this.metadataRegistry_
      .courses_()
      .map((c) => ({ key: c.key, label: this.translation_.translate(c.key) }))
    const course = courseKeyForSection(section, courses)
    if (course) this.recipeForm_.patchValue({ course }, { emitEvent: false })
  }

  /** Plan 614: the menu this dish builder was opened from (an unlinked dish), or null. */
  private fromMenu_(): { menuId: string; sectionId: string } | null {
    const q = this.route_.snapshot.queryParams
    const menuId = q['fromMenu'] as string | undefined
    const sectionId = q['section'] as string | undefined
    return menuId && sectionId ? { menuId, sectionId } : null
  }

  /** Plan 614: back goes to the menu when the builder was opened from one, else to the recipe book. */
  private backRoute_(): string[] {
    const menuId = this.route_.snapshot.queryParams['fromMenu'] as string | undefined
    return menuId ? ['/menu-intelligence', menuId] : ['/recipe-book']
  }

  /** Plan 614: links the saved dish to the unlinked menu item it came from; a failure only shows a message. */
  private async linkSavedToMenu_(from: { menuId: string; sectionId: string }, saved: Recipe): Promise<void> {
    const name = String(this.route_.snapshot.queryParams['name'] ?? '').trim()
    try {
      const event = await this.menuEventData_.getMenuEventById(from.menuId)
      const type = saved.recipeType === 'dish' ? 'dish' : 'preparation'
      const linked = linkUnlinkedMenuItem(event, from.sectionId, name, saved._id, type)
      if (!linked) return
      await this.menuEventData_.updateMenuEvent(this.menuIntelligence_.hydrateDerivedPortions(linked) as MenuEvent)
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('menu_link_dish_failed'))
    }
  }

  /** Quantity for export (form snapshot): dish = serving_portions, recipe = yield amount; min 1. */
  private exportQuantity_(): number {
    const raw = this.recipeForm_.getRawValue() as {
      recipe_type?: string
      serving_portions?: number
      yield_conversions?: { amount?: number }[]
    }
    if (raw?.recipe_type === 'dish') {
      const n = Number(raw?.serving_portions)
      return isNaN(n) || n < 1 ? 1 : n
    }
    const conv = raw?.yield_conversions?.[0]
    const n = conv?.amount != null ? Number(conv.amount) : 1
    return isNaN(n) || n < 1 ? 1 : n
  }

  /** Returns a user-friendly validation error message listing exactly what is missing. */
  private getRecipeValidationError_(): string {
    const isDish = this.recipeForm_.get('recipe_type')?.value === 'dish'
    const errors: string[] = []

    const name = (this.recipeForm_.get('nameHebrew')?.value ?? '').toString().trim()
    if (this.recipeForm_.get('nameHebrew')?.errors?.['duplicateName']) {
      errors.push(this.translation_.translate(isDish ? 'duplicate_dish_name' : 'duplicate_recipe_name'))
    }
    if (!name) {
      errors.push(this.translation_.translate(isDish ? 'dish_name_missing' : 'recipe_name_missing'))
    }

    const raw = this.recipeForm_.getRawValue() as {
      ingredients?: { referenceId?: string; amount_net?: number | string; nameHebrew?: string }[]
      workflow_items?: { preparationName?: string; quantity?: number | string; unit?: string }[]
    }
    const ingredients = raw?.ingredients || []
    const hasAnyIngredient = ingredients.some((ing: { referenceId?: string }) => !!ing?.referenceId)
    if (!hasAnyIngredient) {
      errors.push(this.translation_.translate('missing_ingredient_error'))
    }
    ingredients.forEach(
      (ing: { referenceId?: string; amount_net?: number | string; nameHebrew?: string }, i: number) => {
        // An unlinked line only blocks the save with a negative quantity.
        if (!ing?.referenceId && !(ing?.nameHebrew && Number(ing.amount_net) < 0)) return
        const amt = ing.amount_net
        const numAmt = typeof amt === 'number' ? amt : Number(amt)
        const label = ing.nameHebrew || this.translation_.translate('ingredient_n').replace('{n}', String(i + 1))
        if (amt == null || amt === '' || isNaN(numAmt) || numAmt < 0) {
          errors.push(this.translation_.translate('qty_missing_for').replace('{name}', label))
        } else if (numAmt === 0) {
          errors.push(this.translation_.translate('qty_positive_for').replace('{name}', label))
        }
      }
    )

    if (this.recipeForm_.get('serving_portions')?.invalid) {
      errors.push(this.translation_.translate('servings_invalid_error'))
    }
    // Plan 890: a preparation's yield of 0 is refused by the header, not by the form, so it is named here.
    if (!isDish && !(Number(this.yieldConversionsArray.at(0)?.get('amount')?.value) > 0)) {
      errors.push(this.translation_.translate('recipe_yield_missing'))
    }

    const workflowRows = raw?.workflow_items || []
    if (isDish) {
      workflowRows.forEach(
        (row: { preparationName?: string; quantity?: number | string; unit?: string }, i: number) => {
          const rowName = row?.preparationName?.trim()
          if (!rowName && !this.workflowArray.at(i)?.invalid) return
          const label = rowName || String(i + 1)
          const qty = typeof row.quantity === 'number' ? row.quantity : Number(row.quantity)
          if (row.quantity == null || row.quantity === '' || isNaN(qty) || qty < 0) {
            errors.push(this.translation_.translate('prep_qty_missing').replace('{name}', label))
          }
          if (!row?.unit?.trim()) {
            errors.push(this.translation_.translate('prep_unit_missing').replace('{name}', label))
          }
        }
      )
    }

    this.logisticsBaselineArray.controls.forEach((row, i) => {
      if (row.get('equipmentId')?.invalid) {
        errors.push(this.translation_.translate('recipe_equipment_missing').replace('{n}', String(i + 1)))
      } else if (row.get('quantity')?.invalid) {
        const equipment = this.logisticsPicker.getEquipmentNameById(row.get('equipmentId')?.value)
        errors.push(this.translation_.translate('qty_missing_for').replace('{name}', equipment))
      }
    })

    if (errors.length === 0) return this.translation_.translate('fill_required_fields')
    if (errors.length === 1) return errors[0]
    return this.translation_.translate('missing_fields_list').replace('{list}', errors.join('; '))
  }

  /** Admin scope-prompt noun (plan 365): follows the form's current recipe type. */
  private scopeEntity(): ScopeEntity {
    return this.recipeForm_.get('recipe_type')?.value === 'dish' ? 'dish' : 'recipe'
  }

  /** Plan 885: the AI draft's photo is kept right before the save; a failed upload saves without it. */
  private async keepSourcePhoto_(): Promise<void> {
    this.sourceFileId_ = (await this.aiFlow_.keepSourcePhoto()) ?? this.sourceFileId_
  }

  private buildRecipeFromForm(): Recipe {
    const recipe = this.recipeFormService_.buildRecipeFromForm(this.recipeForm_, this.recipeId_(), this.isApproved_())
    const url = this.recipeImageUrl_()
    const rating = this.recipeRating_()
    const heldSteps = recipe.recipeType === 'dish' ? this.cachedSteps_.filter((s) => (s.instruction ?? '').trim()) : []
    return {
      ...recipe,
      ...(heldSteps.length
        ? {
            steps: heldSteps.map((s, i) => ({
              order: s.order ?? i + 1,
              instruction: (s.instruction ?? '').trim(),
              laborTimeMinutes: s.labor_time ?? 0,
              ...(s.cooking_time ? { cookingTimeSecs: s.cooking_time } : {})
            }))
          }
        : {}),
      ...(url ? { imageUrl: url } : {}),
      ...(this.sourceFileId_ ? { sourceFileId: this.sourceFileId_ } : {}),
      ...(rating > 0 ? { rating: rating } : {}),
      netoConfirmed: this.isNetoConfirmed_()
    }
  }

  //DELETE

  removeIngredient(index: number): void {
    const removed = this.ingredientsArray.at(index)
    this.ingredientsArray.removeAt(index)
    let placeholder: AbstractControl | null = null
    if (this.ingredientsArray.length === 0) {
      this.addNewIngredientRow()
      placeholder = this.ingredientsArray.at(0)
    }
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () => {
        if (placeholder && this.ingredientsArray.length === 1 && this.ingredientsArray.at(0) === placeholder) {
          this.ingredientsArray.removeAt(0)
        }
        this.ingredientsArray.insert(Math.min(index, this.ingredientsArray.length), removed)
      },
      this.destroyRef
    )
  }

  protected onOpenUnitCreator(): void {
    this.unitRegistry_.openUnitCreator()
  }

  removeBaselineRow(index: number): void {
    const removed = this.logisticsPicker.takeBaselineRow(index)
    if (!removed) return
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () => this.logisticsPicker.insertBaselineRow(index, removed),
      this.destroyRef
    )
  }

  deleteStep(index: number): void {
    const removed = this.workflowArray.at(index)
    this.workflowArray.removeAt(index)
    this.renumberSteps_()
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () => {
        this.workflowArray.insert(Math.min(index, this.workflowArray.length), removed)
        this.renumberSteps_()
      },
      this.destroyRef
    )
  }

  private renumberSteps_(): void {
    if (this.recipeForm_.get('recipe_type')?.value === 'preparation') {
      this.workflowArray.controls.forEach((group, i) => {
        group.get('order')?.setValue(i + 1)
      })
    }
  }
}
