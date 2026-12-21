import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core'
import { CommonModule } from '@angular/common'
import { UntypedFormGroup, ReactiveFormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { EventPlanService } from '../../../../core/engine/event-plan.service'
import {
  formatCoefficientExact,
  isDefaultCoefficient,
  isMeasuredPreparation,
  isValidCoefficient,
  type ItemPortions
} from '../../../../core/engine/portions'
import { cleanFloat, roundMoney } from '../../../../core/engine/rounding'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { ALL_DISH_FIELDS, type DishFieldKey } from '@models/menu-event.model'
import { Recipe } from '@models/recipe.model'
import { isOwnItem, ownFirst } from '@utils/own-first.util'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'

/** Detail fields that show money (plan 487: hidden from staff). */
const MONEY_DISH_FIELDS: readonly DishFieldKey[] = ['sell_price', 'food_cost_money', 'food_cost_pct']

@Component({
  selector: 'app-menu-dish-row',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LucideAngularModule,
    TranslatePipe,
    ClickOutSideDirective,
    SelectOnFocusDirective,
    SearchComboboxComponent,
    TooltipDirective,
    ScrollRailComponent,
    PartialCostBadgeComponent
  ],
  templateUrl: './menu-dish-row.component.html',
  styleUrl: './menu-dish-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuDishRowComponent {
  // ── Injected ──────────────────────────────────────────────────────────────
  private readonly eventPlan_ = inject(EventPlanService)
  private readonly translation_ = inject(TranslationService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly permission_ = inject(PermissionService)

  // ── Inputs ────────────────────────────────────────────────────────────────
  readonly itemGroup = input.required<UntypedFormGroup>()
  readonly sectionIndex = input.required<number>()
  readonly itemIndex = input.required<number>()
  readonly recipes = input<Recipe[], Recipe[] | null | undefined>([], { transform: ownFirst })
  readonly activeFields = input<DishFieldKey[]>([])
  readonly dishSearchQuery = input<string>('')
  readonly isMetaExpanded = input<boolean>(false)
  readonly editingDishField = input<string | null>(null)
  /** Portions, coefficient and override flag of this row, from `MenuPortionsService` (null = unknown row). */
  readonly portionInfo = input<ItemPortions | null>(null)
  /** The event's guests: one guest's share of a measured preparation's cost. */
  readonly guestCount = input<number>(0)
  /** Plan 925: the open event, so the row's cost follows its saved supplier moves. */
  readonly eventId = input<string | null>(null)

  // ── State ─────────────────────────────────────────────────────────────────
  /** Text being typed in the coefficient box (null = show the stored value). */
  protected readonly coefficientDraft_ = signal<string | null>(null)
  protected readonly isCoefficientInvalid_ = signal(false)
  /** Portions as shown: float noise gone, at most 2 decimals (cost maths keeps the exact value). */
  protected readonly portionsText_ = computed(() => String(cleanFloat(this.portionInfo()?.portions ?? 0, 2)))
  protected readonly coefficientText_ = computed(
    () => this.coefficientDraft_() ?? formatCoefficientExact(this.portionInfo()?.coefficient ?? 1)
  )

  /** Plan 487: a signed-in staff member sees no price, food cost or cost warning on the row. */
  protected readonly isMoneyHidden_ = computed(() => this.permission_.isStaff_())
  /** The detail fields to show: the serving type's list, without the money fields for staff. */
  protected readonly visibleFields_ = computed(() =>
    this.isMoneyHidden_() ? this.activeFields().filter((key) => !MONEY_DISH_FIELDS.includes(key)) : this.activeFields()
  )

  /** Id of the dish in this row, kept in step with the form control (the form is not a signal). */
  private readonly recipeId_ = signal('')

  /** What keeps this dish's cost from being final: unpriced, unlinked and deleted ingredients, through preps. */
  protected readonly missing_ = computed(() => {
    const recipe = this.recipes().find((r) => r._id === this.recipeId_())
    return recipe ? this.recipeCost_.computeRecipeCostStatus(recipe).missing : []
  })

  constructor() {
    effect((onCleanup) => {
      const ctrl = this.itemGroup().get('recipeId')
      this.recipeId_.set((ctrl?.value as string | undefined) ?? '')
      const sub = ctrl?.valueChanges.subscribe((v: string | null) => this.recipeId_.set(v ?? ''))
      onCleanup(() => sub?.unsubscribe())
    })
  }

  // ── Outputs ───────────────────────────────────────────────────────────────
  readonly remove = output<void>()
  /** Plan 614: click on an unlinked dish — the page saves the menu and opens the dish builder. */
  readonly buildUnlinked = output<void>()
  readonly selectRecipe = output<{ recipe: Recipe }>()
  readonly startEditName = output<void>()
  readonly searchQueryChange = output<string>()
  readonly metaToggle = output<void>()
  readonly editDishFieldStart = output<string>()
  readonly editDishFieldCommit = output<void>()
  readonly sellPriceKeydown = output<KeyboardEvent>()
  readonly dishFieldKeydown = output<{ fieldKey: string; event: KeyboardEvent }>()
  /** Tab / Shift+Tab in the dish search: the page moves focus (and restores a renamed dish). */
  readonly dishSearchTab = output<KeyboardEvent>()
  readonly clearSearch = output<void>()

  // ── Read ──────────────────────────────────────────────────────────────────
  getRecipeName(recipeId: string): string {
    return this.recipes().find((r) => r._id === recipeId)?.nameHebrew || ''
  }

  getInputWidth(value: unknown): string {
    const len = String(value ?? '').length
    return `${Math.max(4, len + 2)}ch`
  }

  isDishFieldReadOnly(fieldKey: DishFieldKey): boolean {
    return fieldKey === 'food_cost_money'
  }

  getDishFieldLabelKey(fieldKey: DishFieldKey): string {
    return ALL_DISH_FIELDS.find((f) => f.key === fieldKey)?.labelKey ?? fieldKey
  }

  isEditingField(fieldKey: string): boolean {
    return this.editingDishField() === `${this.sectionIndex()}-${this.itemIndex()}-${fieldKey}`
  }

  getAutoFoodCost(): number {
    const recipeId = this.itemGroup()?.get('recipeId')?.value as string | undefined
    if (!recipeId) return 0
    return roundMoney(this.eventPlan_.costFor(recipeId, this.getDerivedPortions(), this.eventId() ?? '').cost)
  }

  getFoodCostPerPortion(): number {
    const total = this.getAutoFoodCost()
    const derivedPortions = this.getDerivedPortions()
    return Math.round((total / Math.max(1, derivedPortions)) * 100) / 100
  }

  /** Cost of one guest's share: the row's cost divided by the guests (at least 1). */
  getFoodCostPerGuest(): number {
    return Math.round((this.getAutoFoodCost() / Math.max(1, this.guestCount())) * 100) / 100
  }

  /** The recipe's yield unit when this row is a weight or volume preparation, else ''. */
  measuredUnit(): string {
    const unit = this.prepYieldUnit()
    if (!unit) return ''
    const id = this.itemGroup().get('recipeId')?.value as string | undefined
    const recipe = this.recipes().find((r) => r._id === id)
    return isMeasuredPreparation('preparation', recipe) ? unit : ''
  }

  /** Label of the row's total quantity: "כמות לאירוע (unit)" for a measured preparation, else portions. */
  quantityLabel(): string {
    const unit = this.measuredUnit()
    if (!unit) return this.translation_.translate('event_portions')
    return this.translation_.translate('event_quantity_in_unit').replace('{{unit}}', this.translation_.translate(unit))
  }

  getDerivedPortions(): number {
    return this.portionInfo()?.portions ?? 0
  }

  /** Label of a detail field: a preparation counts per diner in its own yield unit, a dish in portions. */
  getFieldLabel(fieldKey: DishFieldKey): string {
    const unit = this.prepYieldUnit()
    if (fieldKey === 'serving_portions' && unit) {
      return this.translation_.translate('per_diner_in_unit').replace('{{unit}}', this.translation_.translate(unit))
    }
    return this.translation_.translate(this.getDishFieldLabelKey(fieldKey))
  }

  isPerDinerZero(): boolean {
    return Number(this.itemGroup().get('serving_portions')?.value ?? 1) === 0
  }

  /** Typing a coefficient: valid → stored as this dish's override; invalid → message, old value kept. */
  onCoefficientInput(text: string): void {
    this.coefficientDraft_.set(text)
    const trimmed = text.trim()
    if (!trimmed) {
      this.isCoefficientInvalid_.set(false)
      return
    }
    const value = Number(trimmed.replace(',', '.'))
    const info = this.portionInfo()
    const isExactDefault = info != null && Number.isFinite(value) && Math.abs(value - info.defaultCoefficient) < 1e-9
    if (!isExactDefault && !isValidCoefficient(value)) {
      this.isCoefficientInvalid_.set(true)
      return
    }
    this.isCoefficientInvalid_.set(false)
    const isDefault = isExactDefault || (info != null && isDefaultCoefficient(value, info.defaultCoefficient))
    this.itemGroup().patchValue({ coefficient_override: isDefault ? null : value })
  }

  /** Leaving the box shows the stored value again. */
  onCoefficientBlur(): void {
    this.coefficientDraft_.set(null)
    this.isCoefficientInvalid_.set(false)
  }

  resetCoefficient(): void {
    this.itemGroup().patchValue({ coefficient_override: null })
    this.coefficientDraft_.set(null)
    this.isCoefficientInvalid_.set(false)
  }

  private prepYieldUnit(): string {
    if (this.itemGroup().get('recipeType')?.value !== 'preparation') return ''
    const id = this.itemGroup().get('recipeId')?.value as string | undefined
    return this.recipes().find((r) => r._id === id)?.yieldUnit ?? ''
  }

  protected readonly recipeLabel_ = (recipe: Recipe): string => recipe.nameHebrew ?? ''
  protected readonly recipeKey_ = (recipe: Recipe): string => recipe._id
  /** Plan 964: the business's own dish, not a starter copy — its search row carries the "own" chip. */
  protected readonly isOwn_ = (recipe: Recipe): boolean => isOwnItem(recipe)

  /** Escape with no list showing still ends the search (and restores a renamed dish), like click-outside. */
  protected onSearchKeyUnhandled(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    this.clearSearch.emit()
  }
}
