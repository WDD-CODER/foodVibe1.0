import {
  ChangeDetectionStrategy,
  Component,
  input,
  inject,
  output,
  signal,
  computed,
  ChangeDetectorRef,
  effect
} from '@angular/core'
import { notifyItemAdded } from 'src/app/core/utils/add-option.util'
import { CommonModule } from '@angular/common'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, FormControl } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { take } from 'rxjs/operators'
import { KitchenStateService } from '@services/kitchen-state.service'
import { CloudinaryService } from '@services/cloudinary.service'
import { UserMsgService } from '@services/user-msg.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import { formatWeight } from 'src/app/core/engine/rounding'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { StationRegistryService } from '@services/station-registry.service'
import { AddItemModalService } from '@services/add-item-modal.service'
import { LoggingService } from '@services/logging.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LabelCreationModalService } from 'src/app/shared/label-creation-modal/label-creation-modal.service'
import { CustomMultiSelectComponent } from 'src/app/shared/custom-multi-select/custom-multi-select.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { ScalingChipComponent } from 'src/app/shared/scaling-chip/scaling-chip.component'
import { ScrollIndicatorsDirective } from '@directives/scroll-indicators.directive'
import { serverFieldErrors } from 'src/app/core/utils/server-refusal.util'
import { RecipeYieldManager } from 'src/app/core/utils/recipe-yield-manager.util'
import { RatingStarsComponent } from 'src/app/shared/rating-stars/rating-stars.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { RecipeCostService } from '@services/recipe-cost.service'
import type { Product } from '@models/product.model'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import type { Ingredient } from '@models/ingredient.model'

/**
 * Inline stand-in for the 120x120 image thumbnail before a photo is uploaded.
 *
 * Replaces a 1.27 MB PNG (plan 302 M5) that was never really seen: whenever it renders,
 * `.img-upload-prompt` covers it edge-to-edge with a 60%-opaque `--bg-muted` layer and the
 * camera icon, so all it ever contributed was a faint tint. A flat slate gradient is
 * visually indistinguishable and costs ~400 bytes inside the bundle instead of a request.
 *
 * Colours are literals, not `var(--…)`: a data: URI renders as its own isolated document
 * and cannot see the page's custom properties. These match `--bg-muted`/`--border-default`
 * in `src/styles.scss` — update both together if the palette changes.
 *
 * `preserveAspectRatio="xMidYMid slice"` plus explicit width/height give it an intrinsic
 * size, which is what the `object-fit: cover` on `.header-img` needs to behave.
 */
const IMAGE_PLACEHOLDER_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f5f9"/><stop offset="1" stop-color="#e2e8f0"/></linearGradient></defs><rect width="120" height="120" fill="url(#a)"/></svg>'

@Component({
  selector: 'app-recipe-header',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
    ClickOutSideDirective,
    TranslatePipe,
    CustomMultiSelectComponent,
    CustomSelectComponent,
    ScalingChipComponent,
    ScrollIndicatorsDirective,
    RatingStarsComponent,
    PartialCostBadgeComponent,
    RouterLink,
    SourceFileButtonComponent
  ],
  templateUrl: './recipe-header.component.html',
  styleUrl: './recipe-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RecipeHeaderComponent {
  // INJECTED
  private fb = inject(FormBuilder)
  private unitRegistryService = inject(UnitRegistryService)
  private kitchenStateService = inject(KitchenStateService)
  private metadataRegistry = inject(MetadataRegistryService)
  private translationService = inject(TranslationService)
  private labelCreationModal = inject(LabelCreationModalService)
  private cdr = inject(ChangeDetectorRef)
  private confirmModal = inject(ConfirmModalService)
  private cloudinary = inject(CloudinaryService)
  private userMsg = inject(UserMsgService)
  private stationRegistry = inject(StationRegistryService)
  private addItemModal = inject(AddItemModalService)
  private logging = inject(LoggingService)
  private recipeCost = inject(RecipeCostService)
  private route = inject(ActivatedRoute, { optional: true })

  // INPUTS
  form = input.required<FormGroup>()
  recipeType = input<'dish' | 'preparation'>()
  imageUrl = input<string | null>(null)
  readonlyMode = input<boolean>(false)
  currentCost = input<number>(0)
  totalWeightG = input<number>(0)
  totalBrutoWeightG = input<number>(0)
  totalVolumeL = input<number>(0)
  totalVolumeMl = input<number>(0)
  unconvertibleForWeight = input<string[]>([])
  unconvertibleForVolume = input<string[]>([])
  resetTrigger = input<number>(0)
  autoLabels = input<string[]>([])
  rating = input<number>(0)
  netoConfirmed = input<boolean>(false)
  /** Last-saved serving_portions for existing dishes. Null for new dishes (no reset button shown). */
  savedPortions = input<number | null>(null)
  /** True when editing a saved recipe/dish — its type change is confirmed at save time instead. */
  isExistingRecord = input<boolean>(false)

  /** Plan 945: a weight from 1,000 g as kg text; null below, where the chip keeps its grams. */
  protected readonly heavyWeightText_ = computed(() => {
    const grams = this.totalBrutoWeightG()
    if (Math.round(grams) < 1000) return null
    return formatWeight(grams, (key) => this.translationService.translate(key))
  })

  // OUTPUTS
  openUnitCreator = output<string>()
  imageChange = output<string>()
  ratingChange = output<number>()
  /** Fires whenever the user actively changes the primary yield amount or unit. */
  yieldManuallyChanged = output<void>()

  // PARTIAL COST (plan 444)
  /** Bumped when the ingredient rows change, so the missing list re-reads the (non-signal) form. */
  private readonly ingredientsVersion_ = signal(0)

  /** The recipe being edited: its saved id, or a stand-in while it is new. */
  protected readonly ownerRecipeId_ = (): string => this.route?.snapshot?.paramMap?.get('id') || 'form'

  /** Plan 885: the file the saved recipe was made from (none while it is new). */
  protected readonly sourceFileId_ = computed(() => {
    const id = this.route?.snapshot?.paramMap?.get('id')
    if (!id) return null
    return this.kitchenStateService.recipes_().find((r) => r._id === id)?.sourceFileId ?? null
  })

  /** What keeps the header cost from being final: unpriced, unlinked and deleted ingredients, through preps. */
  protected readonly missing_ = computed(() => {
    this.currentCost()
    this.ingredientsVersion_()
    const rows = (this.form().getRawValue()?.ingredients ?? []) as {
      referenceId?: string
      item_type?: string
      nameHebrew?: string
    }[]
    return this.recipeCost.findMissing(rows, this.ownerRecipeId_())
  })

  /** The badge linked a free-text ingredient to a product: show it in the unsaved form right away (plan 466). */
  protected onLinked(link: { name: string; product: Product }): void {
    const rows = this.form().get('ingredients')
    if (!(rows instanceof FormArray)) return
    for (const group of rows.controls) {
      const value = group.getRawValue() as { referenceId?: string; nameHebrew?: string; nameSnapshot?: string }
      const name = (value.nameSnapshot || value.nameHebrew || '').trim()
      if (value.referenceId || name !== link.name) continue
      group.patchValue({ referenceId: link.product._id, item_type: 'product', nameSnapshot: link.product.nameHebrew })
      // The ingredients table only prices a row when its item is picked or the catalogues change, so price it here.
      const raw = group.getRawValue() as { amount_net?: number; unit?: string }
      const totalCost = this.recipeCost.getCostForIngredient({
        referenceId: link.product._id,
        type: 'product',
        amount: Number(raw.amount_net) || 0,
        unit: raw.unit || ''
      } as Ingredient)
      group.get('total_cost')?.setValue(totalCost)
    }
    rows.parent?.updateValueAndValidity()
  }

  protected readonly ownRecipeNames_ = computed(() => {
    this.ingredientsVersion_()
    return { [this.ownerRecipeId_()]: (this.form().get('nameHebrew')?.value ?? '').toString() }
  })

  // YIELD WRAPPERS — emit yieldManuallyChanged so the parent can reset netoConfirmed
  onPrimaryAmountChange(val: number): void {
    this.yield.onScalingChipAmountChange(val)
    this.yieldManuallyChanged.emit()
  }

  onPrimaryUnitChange(unit: string): void {
    this.yield.setPrimaryUnit(unit)
    this.yieldManuallyChanged.emit()
  }

  onResetDishToSaved(): void {
    const saved = this.savedPortions()
    if (saved !== null) {
      this.yield.resetToSavedPortions(saved)
      this.yieldManuallyChanged.emit()
    }
  }

  // YIELD MANAGER
  readonly yield = new RecipeYieldManager(
    this.form,
    this.unitRegistryService.allUnitKeys_,
    this.resetTrigger,
    this.fb,
    {
      totalWeightG: this.totalWeightG,
      totalVolumeMl: this.totalVolumeMl,
      getConversion: (key: string) => this.unitRegistryService.getConversion(key)
    }
  )

  /**
   * Plan 905: dish or preparation, from the page's `recipeType` when it gives one. The yield helper's own value is
   * kept from the form and is not told when the same page loads another recipe (a dish, then its preparation).
   */
  protected readonly typeDisplay_ = computed<'dish' | 'prep'>(() => {
    this.resetTrigger()
    const type = this.recipeType()
    if (type) return type === 'dish' ? 'dish' : 'prep'
    return this.yield.currentRecipeTypeDisplay_()
  })

  constructor() {
    effect(() => {
      const computed = this.yield.computedYieldAmount_()
      // Do not auto-sync if the user already confirmed a neto override and saved it
      if (computed !== null && !this.yield.isManualOverride_() && !this.netoConfirmed()) {
        this.yield.syncYieldFromMetrics()
      }
    })
    effect((onCleanup) => {
      const ingredients = this.form().get('ingredients')
      if (!ingredients) return
      const sub = ingredients.valueChanges.subscribe(() => this.ingredientsVersion_.update((v) => v + 1))
      onCleanup(() => sub.unsubscribe())
    })
    effect((onCleanup) => {
      const ctrl = this.form().get('course')
      if (!ctrl) return
      this.courseValue_.set(ctrl.value ?? '')
      const sub = ctrl.valueChanges.subscribe((v: string | null) => this.courseValue_.set(v ?? ''))
      onCleanup(() => sub.unsubscribe())
    })
    effect((onCleanup) => {
      const ctrl = this.form().get('default_station')
      if (!ctrl) return
      this.stationValue_.set(ctrl.value ?? '')
      this.lastStation_ = ctrl.value ?? ''
      const sub = ctrl.valueChanges.subscribe((v: string | null) => {
        this.stationValue_.set(v ?? '')
        if (v !== RecipeHeaderComponent.ADD_STATION_VALUE) this.lastStation_ = v ?? ''
      })
      onCleanup(() => sub.unsubscribe())
    })
  }

  // VALIDATION
  validationErrors_ = signal<Record<string, string>>({})

  validate(): boolean {
    const errors: Record<string, string> = {}
    const f = this.form()
    const name = (f.get('nameHebrew')?.value ?? '').toString().trim()
    if (!name) errors['nameHebrew'] = 'field_name_required'
    const yieldAmount = this.yield.primaryAmount_()
    if (!yieldAmount || yieldAmount <= 0) errors['yield_amount'] = 'field_amount_required'
    const yieldUnit = this.yield.primaryUnitLabel_()
    if (!yieldUnit?.trim()) errors['yield_unit'] = 'field_unit_required'
    this.validationErrors_.set(errors)
    return Object.keys(errors).length === 0
  }

  /** Plan 540: mark the fields the server refused (the toast already came from the interceptor). */
  markServerErrors(err: unknown): void {
    const marks = serverFieldErrors(err, {
      nameHebrew: 'nameHebrew',
      yieldAmount: 'yield_amount',
      yieldUnit: 'yield_unit'
    })
    this.validationErrors_.update((cur) => ({ ...cur, ...marks }))
  }

  isYieldManualOverride(): boolean {
    if (this.typeDisplay_() === 'dish') {
      return this.yield.isManualOverride_()
    }
    return this.yield.isManualOverride_() && this.yield.yieldDiffersFromComputed_()
  }

  // SIGNALS & CONSTANTS
  readonly placeholderPath = `data:image/svg+xml,${encodeURIComponent(IMAGE_PLACEHOLDER_SVG)}`
  readonly isUploadingImage_ = signal(false)

  // LABELS
  protected labelMultiSelectOptions_ = computed(() => {
    const all = this.metadataRegistry.allLabels_().map((l) => ({
      value: l.key,
      label: l.key,
      color: l.color
    }))
    return [...all, { value: '__add_label__', label: 'create_new_label' }]
  })

  protected get labelsControl(): FormControl<string[]> {
    return this.form().get('labels') as FormControl<string[]>
  }

  protected hasAnyLabelsInContainer_ = computed(() => {
    const manual = (this.form().get('labels')?.value ?? []) as string[]
    const auto = this.autoLabels()
    return manual.length > 0 || auto.length > 0
  })

  // COURSE
  private readonly courseValue_ = signal('')

  /** A course that is no longer a dish type (plan 376, e.g. restored from trash) shows as "ללא", never as a raw key. */
  protected courseSelectOptions_ = computed(() => {
    const keys = this.metadataRegistry.courses_().map((c) => c.key)
    const current = this.courseValue_()
    const isStale = !!current && keys.length > 0 && !keys.includes(current)
    return [
      { value: '', label: 'no_course' },
      ...(isStale ? [{ value: current, label: 'no_course' }] : []),
      ...keys.map((key) => ({ value: key, label: key }))
    ]
  })

  protected get courseControl(): FormControl<string> {
    return this.form().get('course') as FormControl<string>
  }

  // STATION (plan 436)
  private static readonly ADD_STATION_VALUE = '__add_station__'
  private readonly stationValue_ = signal('')
  /** The last real station value, so a cancelled add window can put it back. */
  private lastStation_ = ''

  /** "כללי" (no station) first, then the stations, then the add option. A station deleted elsewhere shows as "כללי". */
  protected stationSelectOptions_ = computed(() => {
    const keys = this.stationRegistry.stations_()
    const current = this.stationValue_()
    const isStale =
      !!current && current !== RecipeHeaderComponent.ADD_STATION_VALUE && keys.length > 0 && !keys.includes(current)
    return [
      { value: '', label: 'general_group' },
      ...(isStale ? [{ value: current, label: 'general_group' }] : []),
      ...keys.map((key) => ({ value: key, label: key })),
      { value: RecipeHeaderComponent.ADD_STATION_VALUE, label: 'add_new_station' }
    ]
  })

  protected get stationControl(): FormControl<string> {
    return this.form().get('default_station') as FormControl<string>
  }

  /** Add-option flow: the typed name prefills the add window; the key that was stored gets selected; cancel restores the old value. */
  protected async onAddStation(typed: string): Promise<void> {
    const previous = this.lastStation_
    const ctrl = this.stationControl
    const name = (
      (await this.addItemModal.open({
        title: 'add_new_station',
        label: 'station',
        placeholder: 'station',
        saveLabel: 'save',
        initialValue: typed
      })) ?? ''
    ).trim()
    if (!name) {
      ctrl.setValue(previous)
      return
    }
    try {
      const existed = this.stationRegistry.hasStation(name)
      const key = await this.stationRegistry.addStation(name)
      ctrl.setValue(key || previous)
      if (key && !existed) notifyItemAdded(this.userMsg, (k) => this.translationService.translate(k), key)
    } catch (err) {
      ctrl.setValue(previous)
      this.logging.error({ event: 'crud.stations.persist_error', message: 'Failed to add station', context: { err } })
      this.userMsg.onSetErrorMsg(this.translationService.translate('server_error'))
    }
  }

  // WRAPPERS — CDR / output handling

  /** Existing records are confirmed once, at save time; a new record with content gets one confirm here. */
  protected async toggleTypeWrapper(): Promise<void> {
    if (!this.isExistingRecord() && this.form().dirty) {
      const toDish = this.form().get('recipe_type')?.value !== 'dish'
      const confirmed = await this.confirmModal.open(
        toDish ? 'type_toggle_to_dish_message' : 'type_toggle_to_preparation_message',
        { saveLabel: 'confirm', headerKey: 'type_toggle_header', variant: 'warning' }
      )
      if (!confirmed) return
    }
    if (this.yield.toggleType()) this.yieldManuallyChanged.emit()
    this.cdr.markForCheck()
  }

  protected changeSecondaryUnitWrapper(chipIndex: number, newUnit: string): void {
    this.yield.changeSecondaryUnit(chipIndex, newUnit)
    this.cdr.detectChanges()
  }

  // CREATE UNIT
  /** prefillName: the unit name typed in the yield dropdown (rule W); '' opens the window empty. */
  protected onCreateUnit(prefillName = '', secondaryChipIndex?: number): void {
    this.unitRegistryService.openUnitCreator({ prefillName })
    void this.unitRegistryService.awaitUnitCreated().then((newUnit) => {
      if (!newUnit) return
      if (secondaryChipIndex === undefined) {
        this.yield.setPrimaryUnit(newUnit)
      } else {
        this.changeSecondaryUnitWrapper(secondaryChipIndex, newUnit)
      }
    })
  }

  // METRICS
  metricsDisplayMode_ = signal<'weight' | 'volume'>('weight')
  isMetricsNoticeOpen_ = signal(false)

  toggleMetricsDisplayMode(): void {
    this.metricsDisplayMode_.update((m) => (m === 'weight' ? 'volume' : 'weight'))
    this.isMetricsNoticeOpen_.set(false)
  }

  toggleMetricsNotice(): void {
    this.isMetricsNoticeOpen_.update((v) => !v)
  }

  closeMetricsNotice(): void {
    this.isMetricsNoticeOpen_.set(false)
  }

  private metricsNoticeCloseTimeout_: ReturnType<typeof setTimeout> | null = null

  onMetricsNoticeZoneEnter(): void {
    if (this.metricsNoticeCloseTimeout_ != null) {
      clearTimeout(this.metricsNoticeCloseTimeout_)
      this.metricsNoticeCloseTimeout_ = null
    }
    if (this.unconvertibleNamesFiltered_().length > 0) {
      this.isMetricsNoticeOpen_.set(true)
    }
  }

  onMetricsNoticeZoneLeave(): void {
    if (this.metricsNoticeCloseTimeout_ != null) {
      clearTimeout(this.metricsNoticeCloseTimeout_)
    }
    this.metricsNoticeCloseTimeout_ = setTimeout(() => {
      this.metricsNoticeCloseTimeout_ = null
      this.isMetricsNoticeOpen_.set(false)
    }, 150)
  }

  protected unconvertibleNamesForCurrentMode_ = computed(() => {
    return this.metricsDisplayMode_() === 'weight' ? this.unconvertibleForWeight() : this.unconvertibleForVolume()
  })

  protected unconvertibleNamesFiltered_ = computed(() =>
    this.unconvertibleNamesForCurrentMode_().filter((n) => n != null && String(n).trim().length > 0)
  )

  protected showMetricsNoticeIcon_ = computed(
    () => this.metricsDisplayMode_() === 'volume' && this.unconvertibleNamesFiltered_().length > 0
  )

  // LABELS ACTIONS
  protected clearAllManualLabels(): void {
    this.form().get('labels')?.setValue([], { emitEvent: true })
  }

  protected async openCreateLabel(prefillName?: string): Promise<void> {
    const result = await this.labelCreationModal.open(prefillName)
    if (!result?.key || !result?.hebrewLabel) return
    try {
      this.translationService.updateDictionary(result.key, result.hebrewLabel)
      await this.metadataRegistry.registerLabel(result.key, result.color, result.autoTriggers)
      const current = (this.form().get('labels')?.value ?? []) as string[]
      if (!current.includes(result.key)) {
        this.form()
          .get('labels')
          ?.setValue([...current, result.key], { emitEvent: true })
      }
      notifyItemAdded(this.userMsg, (k) => this.translationService.translate(k), result.hebrewLabel)
    } catch {
      // Error already shown by registry
    }
  }

  // UPDATE
  onImageSelected(event: Event): void {
    if (this.readonlyMode()) return
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    this.isUploadingImage_.set(true)
    this.cloudinary
      .upload(file)
      .pipe(take(1))
      .subscribe({
        next: (url) => {
          this.imageChange.emit(url)
          this.isUploadingImage_.set(false)
        },
        error: () => {
          this.isUploadingImage_.set(false)
          this.userMsg.onSetErrorMsg(this.translationService.translate('image_upload_failed'))
        }
      })
  }
}
