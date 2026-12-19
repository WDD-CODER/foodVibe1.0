import { DOCUMENT } from '@angular/common'
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { prepSheetMetaLine } from 'src/app/core/utils/prep-sheet-groups.util'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import {
  buildLoadingList,
  servingStyleOf,
  summarizeReturns,
  type LoadingDish,
  type LoadingReturn,
  type LoadingRow
} from '@schemas/logistics/loading-list'
import { israelDayOf } from '@schemas/entities'
import { EquipmentDataService } from '@services/equipment-data.service'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LogisticsItemRegistryService } from '@services/logistics-item-registry.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'

const BODY_CLASS = 'loading-list-open'

type ReturnField = 'returned' | 'missing' | 'broken'

/** Plan 853: the numbers typed for one return row before they are saved. */
interface ReturnDraft {
  returned: number
  missing: number
  broken: number
  lossCost: number | null
}

interface LoadingGroup {
  key: string
  title: string
  equipment: boolean
  rows: LoadingRow[]
}

/**
 * Plan 624 (C-LOAD): the loading list of one stored event as a popup sheet. Rows come from `buildLoadingList`
 * a tick is saved at once through `EventPipelineService.saveLoading`, so everyone loading sees the same state.
 */
@Component({
  selector: 'app-loading-list',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    LoaderComponent,
    EmptyStateComponent,
    ModalShellComponent,
    DisabledWhyDirective,
    NumberBoxDirective
  ],
  templateUrl: './loading-list.component.html',
  styleUrl: './loading-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' }
})
export class LoadingListComponent {
  // 1. INJECTED
  private readonly eventData_ = inject(MenuEventDataService)
  private readonly equipment_ = inject(EquipmentDataService)
  private readonly pipeline_ = inject(EventPipelineService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly registry_ = inject(LogisticsItemRegistryService)
  private readonly translation_ = inject(TranslationService)
  private readonly document_ = inject(DOCUMENT)
  private readonly destroyRef_ = inject(DestroyRef)

  // 2. INPUTS
  readonly eventId = input.required<string>()

  // 3. OUTPUTS
  readonly close = output<void>()

  // 4. SIGNALS & CONSTANTS
  protected readonly equipmentReady_ = signal(false)
  protected readonly pendingKeys_ = signal<ReadonlySet<string>>(new Set())
  protected readonly t_ = (key: string): string => this.translation_.translate(key)

  // 5. COMPUTED
  protected readonly event_ = computed(
    () => this.eventData_.allMenuEvents_().find((e) => e._id === this.eventId()) ?? null
  )
  protected readonly finished_ = computed(() => this.event_()?.stage === 'finished')
  protected readonly metaLine_ = computed(() => {
    const event = this.event_()
    return event ? prepSheetMetaLine(event, this.t_) : ''
  })

  /** Plan 853: the menu's linked dishes that carry equipment, in menu order, each recipe once. */
  private readonly dishes_ = computed<LoadingDish[]>(() => {
    const event = this.event_()
    if (!event) return []
    const recipes = this.kitchen_.recipesById_()
    const seen = new Set<string>()
    const dishes: LoadingDish[] = []
    for (const section of event.sections) {
      for (const item of section.items) {
        if (!item.recipeId || seen.has(item.recipeId)) continue
        seen.add(item.recipeId)
        const logistics = recipes.get(item.recipeId)?.logistics
        if (!logistics) continue
        dishes.push({
          name: recipes.get(item.recipeId)?.nameHebrew ?? '',
          baseline: logistics.baseline,
          serviceOverrides: logistics.serviceOverrides
        })
      }
    }
    return dishes
  })

  protected readonly rows_ = computed<LoadingRow[]>(() => {
    const event = this.event_()
    if (!event) return []
    const hidden = new Set(event.siteLogistics?.hiddenKeys ?? [])
    return buildLoadingList({
      equipment: this.equipment_.allEquipment_(),
      guestCount: event.guestCount,
      answers: (event.siteLogistics?.answers ?? []).filter((a) => !hidden.has(a.itemKey)),
      dishes: this.dishes_(),
      servingStyle: servingStyleOf(event.servingTypeSnapshot?.key ?? event.servingType)
    })
  })

  /** Plan 853: equipment the kitchen owns too few of. */
  protected readonly rentRows_ = computed(() => this.rows_().filter((r) => (r.shortage ?? 0) > 0))

  protected readonly returnFields: readonly ReturnField[] = ['returned', 'missing', 'broken']
  protected readonly view_ = signal<'load' | 'return'>('load')
  private readonly drafts_ = signal<Record<string, ReturnDraft>>({})
  private readonly savingKeys_ = signal<ReadonlySet<string>>(new Set())
  /** The cost box and the cost total are for who may edit money. */
  protected readonly canMoney_ = computed(() => {
    const event = this.event_()
    return !!event && this.permission_.can('editMoney', { type: 'menuEvents', doc: event })
  })
  private readonly storedReturns_ = computed<LoadingReturn[]>(() => this.event_()?.siteLogistics?.returns ?? [])
  protected readonly summary_ = computed(() => {
    // The totals follow the typed numbers at once: a row with a draft counts the draft.
    const drafts = this.drafts_()
    const returns = this.rows_().flatMap((row): LoadingReturn[] => {
      const d = this.draftOf(row)
      const stored = this.storedReturns_().find((r) => r.key === row.key)
      if (!stored && !drafts[row.key]) return []
      return [{ key: row.key, label: row.label, planned: row.quantity, ...d, lossCost: d.lossCost ?? undefined }]
    })
    return summarizeReturns(this.rows_(), returns)
  })
  protected readonly totalsLine_ = computed(() =>
    this.t_('loading_return_totals')
      .replace('{missing}', String(this.summary_().missing))
      .replace('{broken}', String(this.summary_().broken))
  )
  protected readonly costLine_ = computed(() =>
    this.t_('loading_return_cost_total').replace('{cost}', String(this.summary_().lossCost))
  )

  private readonly loadedKeys_ = computed(() => new Set((this.event_()?.siteLogistics?.loaded ?? []).map((r) => r.key)))
  /** Plan 948: the stored stamp of each loaded row, by key. */
  private readonly loadedStamps_ = computed(
    () => new Map((this.event_()?.siteLogistics?.loaded ?? []).map((r) => [r.key, r] as const))
  )

  protected readonly groups_ = computed<LoadingGroup[]>(() => {
    const rows = this.rows_()
    const groups: LoadingGroup[] = []
    const equipmentRows = rows.filter((r) => r.source === 'equipment')
    if (equipmentRows.length) {
      groups.push({ key: 'equipment', title: 'equipment', equipment: true, rows: equipmentRows })
    }
    for (const section of this.registry_.sections_()) {
      const sectionRows = rows.filter((r) => r.source === 'logistics' && r.section === section)
      if (sectionRows.length) {
        groups.push({ key: section, title: this.registry_.sectionLabel(section), equipment: false, rows: sectionRows })
      }
    }
    return groups
  })

  protected readonly doneCount_ = computed(() => this.rows_().filter((r) => this.loadedKeys_().has(r.key)).length)
  protected readonly progress_ = computed(() =>
    this.t_('loading_list_progress')
      .replace('{x}', String(this.doneCount_()))
      .replace('{y}', String(this.rows_().length))
  )

  constructor() {
    this.document_.body.classList.add(BODY_CLASS)
    this.destroyRef_.onDestroy(() => this.document_.body.classList.remove(BODY_CLASS))
    void this.equipment_.ensureLoaded().finally(() => this.equipmentReady_.set(true))
  }

  // 6. METHODS
  protected isLoaded(key: string): boolean {
    return this.loadedKeys_().has(key)
  }

  /**
   * Plan 948: «נטען על ידי מיכל · 14:05» under a loaded row, with the day when the tick was not today
   * (the same rule as the daily prep sheet's «סומן על ידי»). Empty when the row is not loaded or has no name.
   */
  protected loadedByText(key: string): string {
    const stamp = this.loadedStamps_().get(key)
    if (!stamp?.byName) return ''
    const time = new Date(stamp.at).toLocaleTimeString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    const day = israelDayOf(stamp.at)
    const when = day === israelDayOf(Date.now()) ? time : `${day.slice(8, 10)}/${day.slice(5, 7)} ${time}`
    return this.t_('loading_loaded_by').replace('{name}', stamp.byName).replace('{time}', when)
  }

  protected isPending(key: string): boolean {
    return this.pendingKeys_().has(key)
  }

  protected async tick(row: LoadingRow, event: Event): Promise<void> {
    const box = event.target as HTMLInputElement
    const checked = box.checked
    this.pendingKeys_.update((s) => new Set(s).add(row.key))
    try {
      await this.pipeline_.saveLoading(this.eventId(), row.key, checked)
    } finally {
      this.pendingKeys_.update((s) => {
        const next = new Set(s)
        next.delete(row.key)
        return next
      })
      // A failed call leaves the box as the stored state says.
      box.checked = this.isLoaded(row.key)
    }
  }

  protected draftOf(row: LoadingRow): ReturnDraft {
    const draft = this.drafts_()[row.key]
    if (draft) return draft
    const stored = this.storedReturns_().find((r) => r.key === row.key)
    return {
      returned: stored?.returned ?? 0,
      missing: stored?.missing ?? 0,
      broken: stored?.broken ?? 0,
      lossCost: stored?.lossCost ?? null
    }
  }

  protected setReturn(row: LoadingRow, field: ReturnField | 'lossCost', event: Event): void {
    const raw = (event.target as HTMLInputElement).value
    const parsed = raw === '' ? NaN : Number(raw)
    const current = this.draftOf(row)
    const next: ReturnDraft =
      field === 'lossCost'
        ? { ...current, lossCost: Number.isFinite(parsed) && parsed >= 0 ? parsed : null }
        : { ...current, [field]: Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0 }
    this.drafts_.update((d) => ({ ...d, [row.key]: next }))
  }

  protected isDirty(row: LoadingRow): boolean {
    return !!this.drafts_()[row.key]
  }

  protected overPlanned(row: LoadingRow): boolean {
    const d = this.draftOf(row)
    return d.returned + d.missing + d.broken > row.quantity
  }

  protected uncounted(row: LoadingRow): number {
    const d = this.draftOf(row)
    return Math.max(0, row.quantity - d.returned - d.missing - d.broken)
  }

  protected uncountedText(row: LoadingRow): string {
    return this.t_('loading_return_uncounted').replace('{n}', String(this.uncounted(row)))
  }

  /** Why the save button of a row cannot be pressed, or null when it can. */
  protected saveBlockedWhy(row: LoadingRow): string | null {
    if (this.finished_()) return this.t_('why_menu_event_finished')
    if (this.overPlanned(row)) return this.t_('loading_return_over_planned')
    if (!this.isDirty(row)) return this.t_('loading_return_no_changes')
    return null
  }

  protected async saveReturn(row: LoadingRow, draft: ReturnDraft = this.draftOf(row)): Promise<void> {
    if (this.savingKeys_().has(row.key)) return
    this.savingKeys_.update((s) => new Set(s).add(row.key))
    try {
      const result = await this.pipeline_.saveReturn(this.eventId(), {
        key: row.key,
        label: row.label,
        planned: row.quantity,
        returned: draft.returned,
        missing: draft.missing,
        broken: draft.broken,
        ...(this.canMoney_() && draft.lossCost !== null && { lossCost: draft.lossCost })
      })
      // On success the draft resets to the stored row; on failure it stays and the pipeline shows its error.
      if (result.ok) {
        this.drafts_.update((d) => {
          const { [row.key]: _saved, ...rest } = d
          return rest
        })
      }
    } finally {
      this.savingKeys_.update((s) => {
        const next = new Set(s)
        next.delete(row.key)
        return next
      })
    }
  }

  protected allBack(row: LoadingRow): Promise<void> {
    return this.saveReturn(row, { ...this.draftOf(row), returned: row.quantity, missing: 0, broken: 0 })
  }

  protected print(): void {
    window.print()
  }
}
