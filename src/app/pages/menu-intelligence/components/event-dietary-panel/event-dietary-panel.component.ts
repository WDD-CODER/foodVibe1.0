import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { TranslationService } from '@services/translation.service'
import { hasUncheckedAllergens, resolveRecipeAllergens } from 'src/app/core/utils/recipe-allergens.util'
import {
  conflictLine,
  findAllergenConflicts,
  uncheckedAllergenDishes,
  guestsOverCount,
  dietarySummaryLine
} from 'src/app/core/utils/event-dietary.util'
import { DIETARY_KINDS, DIETARY_NEEDS_MAX, type DietaryKind, type DietaryNeed } from '@schemas/entities/event-dietary'
import type { MenuEvent } from '@models/menu-event.model'

const OTHER_MAX = 60
const NOTE_MAX = 200
const FIXED_LABEL_KEYS: Partial<Record<DietaryKind, string>> = {
  vegetarian: 'event_dietary_kind_vegetarian',
  vegan: 'event_dietary_kind_vegan',
  kosher: 'event_dietary_kind_kosher'
}

/**
 * Plan 838: the guests' dietary needs of one stored event. Rows live in a local draft until "שמירה"
 * (`EventPipelineService.saveDietary`); the warning and the summary recompute as the draft changes.
 */
@Component({
  selector: 'app-event-dietary-panel',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    CounterComponent,
    EmptyStateComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './event-dietary-panel.component.html',
  styleUrl: './event-dietary-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventDietaryPanelComponent {
  // 1. INJECTED
  private readonly pipeline = inject(EventPipelineService)
  private readonly kitchenState = inject(KitchenStateService)
  private readonly registry = inject(MetadataRegistryService)
  private readonly translation = inject(TranslationService)

  // 2. INPUTS
  readonly event = input.required<MenuEvent>()
  readonly canEdit = input<boolean>(false)

  // 4. SIGNALS & CONSTANTS
  protected readonly otherMax = OTHER_MAX
  protected readonly noteMax = NOTE_MAX
  protected readonly draft_ = signal<DietaryNeed[]>([])
  protected readonly kind_ = signal<DietaryKind>('allergy')
  protected readonly allergenKey_ = signal('')
  protected readonly otherName_ = signal('')
  protected readonly guests_ = signal(1)
  protected readonly note_ = signal('')
  protected readonly saving_ = signal(false)
  protected readonly error_ = signal(false)
  protected readonly t_ = (key: string): string => this.translation.translate(key)

  protected readonly kindOptions = DIETARY_KINDS.map((value) => ({ value, label: `event_dietary_kind_${value}` }))

  // 5. COMPUTED
  protected readonly stored_ = computed<DietaryNeed[]>(() => this.event().dietaryNeeds ?? [])
  protected readonly editable_ = computed(() => this.canEdit() && this.event().stage !== 'finished')
  protected readonly allergenOptions_ = computed(() =>
    this.registry.allAllergens_().map((key) => ({ value: key, label: key }))
  )
  protected readonly dirty_ = computed(() => JSON.stringify(this.draft_()) !== JSON.stringify(this.stored_()))
  protected readonly summary_ = computed(() => dietarySummaryLine(this.draft_()))
  protected readonly conflicts_ = computed(() => {
    const recipes = this.kitchenState.recipesById_()
    const products = this.kitchenState.productsById_()
    return findAllergenConflicts(
      { sections: this.event().sections, dietaryNeeds: this.draft_() },
      (id) => {
        const recipe = recipes.get(id)
        return recipe ? resolveRecipeAllergens(recipe, recipes, products) : []
      },
      (item) => recipes.get(item.recipeId)?.nameHebrew ?? item.unlinkedName ?? ''
    ).map((c) => ({ ...c, text: conflictLine(c) }))
  })
  /** ADR 0041: with an allergic guest, the dishes nothing can be said about yet. */
  protected readonly uncheckedDishes_ = computed(() => {
    const recipes = this.kitchenState.recipesById_()
    const products = this.kitchenState.productsById_()
    return uncheckedAllergenDishes(
      { sections: this.event().sections, dietaryNeeds: this.draft_() },
      (id) => hasUncheckedAllergens(recipes.get(id)?.ingredients, recipes, products),
      (item) => recipes.get(item.recipeId)?.nameHebrew ?? ''
    )
  })
  protected readonly overCount_ = computed(() => guestsOverCount(this.draft_(), this.event().guestCount ?? 0))
  protected readonly hasDietNeed_ = computed(() =>
    this.draft_().some((n) => n.kind !== 'allergy' && n.kind !== 'other')
  )
  protected readonly canAdd_ = computed(() => {
    if (this.draft_().length >= DIETARY_NEEDS_MAX) return false
    if (this.guests_() < 1) return false
    if (this.kind_() === 'allergy') return !!this.allergenKey_()
    if (this.kind_() === 'other') return !!this.otherName_().trim()
    return true
  })

  constructor() {
    // A new stored list (after a save, or another tab) resets the draft.
    effect(() => {
      const stored = this.stored_()
      untracked(() => this.draft_.set(stored.map((n) => ({ ...n }))))
    })
  }

  // 6. PUBLIC METHODS
  protected setKind(value: string): void {
    this.kind_.set(value as DietaryKind)
  }

  protected setGuests(value: number | string): void {
    const n = Math.floor(Number(value))
    this.guests_.set(Number.isFinite(n) && n > 0 ? Math.min(n, 100000) : 1)
  }

  protected add(): void {
    if (!this.editable_() || !this.canAdd_()) return
    const kind = this.kind_()
    const note = this.note_().trim()
    const need: DietaryNeed = {
      _id: crypto.randomUUID(),
      kind,
      label: this.labelFor(kind),
      guests: this.guests_(),
      ...(kind === 'allergy' && { allergenKey: this.allergenKey_() }),
      ...(note && { note })
    }
    this.draft_.update((list) => [...list, need])
    this.error_.set(false)
    this.allergenKey_.set('')
    this.otherName_.set('')
    this.note_.set('')
    this.guests_.set(1)
  }

  protected remove(id: string): void {
    if (!this.editable_()) return
    this.draft_.update((list) => list.filter((n) => n._id !== id))
  }

  protected async save(): Promise<void> {
    if (!this.editable_() || !this.dirty_() || this.saving_()) return
    this.saving_.set(true)
    this.error_.set(false)
    const result = await this.pipeline.saveDietary(this.event()._id, this.draft_())
    this.saving_.set(false)
    if (!result.ok) this.error_.set(true)
  }

  protected kindName(need: DietaryNeed): string {
    return `event_dietary_kind_${need.kind}`
  }

  // 7. PRIVATE
  private labelFor(kind: DietaryKind): string {
    if (kind === 'allergy') return this.translation.translate(this.allergenKey_()).slice(0, OTHER_MAX)
    if (kind === 'other') return this.otherName_().trim().slice(0, OTHER_MAX)
    return this.translation.translate(FIXED_LABEL_KEYS[kind] ?? '')
  }
}
