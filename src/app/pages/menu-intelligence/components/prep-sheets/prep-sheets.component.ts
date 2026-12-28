import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Renderer2,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import {
  buildPrepSheetGroups,
  buildSupplierSheetGroups,
  prepSheetMetaLine,
  prepSheetTableRows,
  type PrepSheetGroup
} from 'src/app/core/utils/prep-sheet-groups.util'
import { buildSupplierOrders } from 'src/app/core/utils/supplier-orders.util'
import { plansAfterStock, stockTakenByOthers } from 'src/app/core/utils/stock-offset.util'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { MenuEvent } from '@models/menu-event.model'
import { ExportService } from '@services/export.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import {
  conflictLine,
  dietarySummaryLine,
  findAllergenConflicts,
  uncheckedAllergenDishes
} from 'src/app/core/utils/event-dietary.util'
import { hasUncheckedAllergens, resolveRecipeAllergens } from 'src/app/core/utils/recipe-allergens.util'
import { LoggingService } from '@services/logging.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { PrepSheetService, linesFromGroups } from '@services/prep-sheet.service'
import { UserMsgService } from '@services/user-msg.service'

export type PrepSheetsMode = 'by_dish' | 'by_category' | 'by_station' | 'by_supplier'

interface PrepSheetPage {
  group: PrepSheetGroup
  header: (string | number)[]
  body: (string | number)[][]
}

const BODY_CLASS = 'prep-sheets-open'

/** A group name as the content of a CSS string: backslash and quote escaped, newlines removed. */
function cssString(text: string): string {
  return (
    '"' +
    text
      .replace(/[\r\n]+/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"') +
    '"'
  )
}

/**
 * "דפי הכנה" (plan 437) — the prep checklist as printed pages: one A4 page (or more) per dish, category,
 * station or supplier, with a checkbox per group to choose what prints. Rows come from the event plan, the
 * same groups the Excel export writes. Plan 848: «שמירה כדף הכנה חי» / «עדכון הדף החי» saves the station grouping as
 * a live prep sheet (`PrepSheetService`); printing and the export are unchanged.
 */
@Component({
  selector: 'app-prep-sheets',
  standalone: true,
  imports: [LucideAngularModule, TranslatePipe, ModalShellComponent, EmptyStateComponent, DisabledWhyDirective],
  templateUrl: './prep-sheets.component.html',
  styleUrl: './prep-sheets.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrepSheetsComponent {
  // 1. INJECTED
  private readonly eventPlan_ = inject(EventPlanService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly stations_ = inject(StationRegistryService)
  private readonly translation_ = inject(TranslationService)
  private readonly exportService_ = inject(ExportService)
  private readonly logging_ = inject(LoggingService)
  private readonly renderer_ = inject(Renderer2)
  private readonly document_ = inject(DOCUMENT)
  private readonly destroyRef_ = inject(DestroyRef)
  private readonly prepSheets_ = inject(PrepSheetService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly menuEvents_ = inject(MenuEventDataService)
  private readonly stockCounts_ = inject(StockCountService)

  // 2. INPUTS
  readonly event = input.required<MenuEvent>()
  readonly mode = input<PrepSheetsMode>('by_station')

  // 3. OUTPUTS
  readonly close = output<void>()

  // 4. SIGNALS & CONSTANTS
  /** The tab the chef picked; null = the mode the sheet was opened with. */
  private readonly pickedMode_ = signal<PrepSheetsMode | null>(null)
  /** Group keys the chef unchecked; empty on open (everything prints). */
  protected readonly excluded_ = signal<ReadonlySet<string>>(new Set())
  protected readonly modes: readonly { mode: PrepSheetsMode; labelKey: string }[] = [
    { mode: 'by_dish', labelKey: 'export_checklist_by_dish' },
    { mode: 'by_category', labelKey: 'export_checklist_by_category' },
    { mode: 'by_station', labelKey: 'export_checklist_by_station' },
    { mode: 'by_supplier', labelKey: 'prep_sheets_by_supplier' }
  ]
  protected readonly t_ = (key: string): string => this.translation_.translate(key)
  private styleEl_: HTMLStyleElement | null = null
  /** Plan 848: whether the event already has a live sheet; null while it is read. */
  protected readonly hasLiveSheet_ = signal<boolean | null>(null)
  protected readonly savingLive_ = signal(false)
  /** The counted stock; empty until it arrives, or when it cannot be read. */
  private readonly onHand_ = signal<OnHandRow[]>([])

  // 5. COMPUTED
  protected readonly activeMode_ = computed(() => this.pickedMode_() ?? this.mode())

  private readonly plan_ = computed(() => this.eventPlan_.planFor(this.event()))

  /** The plan with the suppliers the order sheet names once the stock is off (its default); the amounts stay whole. */
  private readonly settledPlan_ = computed(() => {
    const onHand = this.onHand_()
    const event = this.event()
    const taken = stockTakenByOthers(onHand, [event], this.menuEvents_.allMenuEvents_(), (e) =>
      e._id === event._id ? this.plan_() : this.eventPlan_.planFor(e)
    )
    const products = this.kitchenState_.productsById_()
    return plansAfterStock([this.plan_()], products, this.kitchenState_.suppliersById_(), { onHand, taken })[0]
  })

  protected readonly groups_ = computed<PrepSheetGroup[]>(() => {
    const mode = this.activeMode_()
    if (mode === 'by_supplier') {
      const orders = buildSupplierOrders(
        this.settledPlan_(),
        this.kitchenState_.productsById_(),
        this.kitchenState_.suppliersById_(),
        this.t_
      )
      return buildSupplierSheetGroups(orders, this.t_)
    }
    return buildPrepSheetGroups(
      this.plan_(),
      this.event(),
      this.kitchenState_.recipesById_(),
      mode,
      this.t_,
      this.stations_.stations_()
    )
  })

  protected readonly pages_ = computed<PrepSheetPage[]>(() =>
    this.groups_().map((group) => {
      const [header, ...body] = prepSheetTableRows(group, this.t_)
      return { group, header, body }
    })
  )

  protected readonly printedCount_ = computed(() => this.groups_().filter((g) => !this.excluded_().has(g.key)).length)

  /** Event name · date · guests · serving type, printed under every group title. */
  protected readonly metaLine_ = computed(() => prepSheetMetaLine(this.event(), this.t_))

  /** Plan 838: "צרכים תזונתיים: גלוטן ×2 · טבעוני ×1" under the meta line; '' when the event has no needs. */
  protected readonly dietaryLine_ = computed(() => {
    const summary = dietarySummaryLine(this.event().dietaryNeeds)
    return summary ? `${this.t_('event_dietary_print_needs')}: ${summary}` : ''
  })

  /** Plan 838: one "אזהרת אלרגן: פסטה — גלוטן" line per flagged allergen found in the menu. */
  protected readonly dietaryWarnings_ = computed(() => {
    const recipes = this.kitchenState_.recipesById_()
    const products = this.kitchenState_.productsById_()
    const conflicts = findAllergenConflicts(
      this.event(),
      (id) => {
        const recipe = recipes.get(id)
        return recipe ? resolveRecipeAllergens(recipe, recipes, products) : []
      },
      (item) => recipes.get(item.recipeId)?.nameHebrew ?? item.unlinkedName ?? ''
    ).map((c) => `${this.t_('event_dietary_print_warning')}: ${conflictLine(c)}`)
    // ADR 0041: no conflict is known for these dishes, and none can be ruled out.
    const unchecked = uncheckedAllergenDishes(
      this.event(),
      (id) => hasUncheckedAllergens(recipes.get(id)?.ingredients, recipes, products),
      (item) => recipes.get(item.recipeId)?.nameHebrew ?? ''
    )
    return unchecked.length
      ? [...conflicts, `${this.t_('event_dietary_unchecked')}: ${unchecked.join(', ')}`]
      : conflicts
  })

  /** Plan 848: why the live sheet cannot be saved; null when it can. */
  protected readonly liveSaveWhy_ = computed<string | null>(() => {
    if (!this.event().eventDate) return this.t_('live_prep_no_date')
    if (this.plan_().prepLines.length === 0) return this.t_('live_prep_nothing_to_save')
    return null
  })

  constructor() {
    effect(() => {
      const eventId = this.event()._id
      untracked(() => void this.readLiveSheet(eventId))
    })
    void this.loadStock()
    this.document_.body.classList.add(BODY_CLASS)
    const style = this.renderer_.createElement('style') as HTMLStyleElement
    this.renderer_.appendChild(this.document_.head, style)
    this.styleEl_ = style
    this.destroyRef_.onDestroy(() => {
      this.document_.body.classList.remove(BODY_CLASS)
      if (this.styleEl_) this.renderer_.removeChild(this.document_.head, this.styleEl_)
      this.styleEl_ = null
    })
    effect(() => {
      const groups = this.groups_()
      const excluded = this.excluded_()
      if (this.styleEl_) this.styleEl_.textContent = this.pageRules(groups, excluded)
    })
  }

  // 6. METHODS
  protected isIncluded(group: PrepSheetGroup): boolean {
    return !this.excluded_().has(group.key)
  }

  protected pickMode(mode: PrepSheetsMode): void {
    this.pickedMode_.set(mode)
    this.excluded_.set(new Set())
  }

  protected toggleGroup(group: PrepSheetGroup): void {
    const next = new Set(this.excluded_())
    if (!next.delete(group.key)) next.add(group.key)
    this.excluded_.set(next)
  }

  protected print(): void {
    window.print()
  }

  protected async exportExcel(): Promise<void> {
    const mode = this.activeMode_()
    if (mode === 'by_supplier') return
    try {
      await this.exportService_.exportChecklist(this.event(), this.kitchenState_.recipes_(), mode)
    } catch (err) {
      this.logging_.error({
        event: 'export.prep_sheets_error',
        message: 'Failed to export prep sheets',
        context: { err }
      })
    }
  }

  /** Plan 848: saves (or updates) the live sheet from the station groups, whatever tab is shown. */
  protected async saveLive(): Promise<void> {
    if (this.liveSaveWhy_() || this.savingLive_()) return
    const event = this.event()
    const plan = this.plan_()
    const groups = buildPrepSheetGroups(
      plan,
      event,
      this.kitchenState_.recipesById_(),
      'by_station',
      this.t_,
      this.stations_.stations_()
    )
    const guests = event.guestCount
    this.savingLive_.set(true)
    try {
      const saved = await this.prepSheets_.save(event._id, {
        eventName: (event.name ?? '').slice(0, 120),
        eventDate: event.eventDate ?? '',
        eventUpdatedAt: this.currentEventUpdatedAt_(event),
        ...(Number.isInteger(guests) && guests >= 0 ? { guests } : {}),
        lines: linesFromGroups(groups, plan.prepLines)
      })
      const wasSaved = this.hasLiveSheet_() === true
      this.hasLiveSheet_.set(true)
      this.userMsg_.onSetSuccessMsg(
        wasSaved ? this.t_('live_prep_updated').replace('{n}', String(saved.changed)) : this.t_('live_prep_saved')
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('live_prep_save_failed'))
    } finally {
      this.savingLive_.set(false)
    }
  }

  /**
   * Plan 877: the event's newest `updatedAt` — the open copy may be older than the stored one (the event's own save
   * stamps it), and the live-sheet page compares against the stored one, so a fresh sheet must carry that time.
   */
  private currentEventUpdatedAt_(event: MenuEvent): number {
    const stored = this.menuEvents_.allMenuEvents_().find((e) => e._id === event._id)?.updatedAt ?? 0
    return Math.max(stored, event.updatedAt ?? 0)
  }

  private async loadStock(): Promise<void> {
    try {
      this.onHand_.set(await this.stockCounts_.loadOnHand())
    } catch (err) {
      this.logging_.warn('prep sheets: stock counts did not load, full amounts used', { error: String(err) })
    }
  }

  private async readLiveSheet(eventId: string): Promise<void> {
    this.hasLiveSheet_.set(null)
    try {
      const sheet = await this.prepSheets_.forEvent(eventId)
      if (this.event()._id === eventId) this.hasLiveSheet_.set(sheet !== null)
    } catch {
      // The read failed: offer «שמירה»; the server turns a second save into an update.
      if (this.event()._id === eventId) this.hasLiveSheet_.set(false)
    }
  }

  /** One named `@page` per printed group, its footer "page X of Y · group" from the dictionary text. */
  private pageRules(groups: PrepSheetGroup[], excluded: ReadonlySet<string>): string {
    const template = this.t_('prep_sheets_page_footer')
    return groups
      .map((group, index) => ({ group, index }))
      .filter(({ group }) => !excluded.has(group.key))
      .map(({ group, index }) => {
        const content = template
          .split(/(\{x\}|\{y\}|\{group\})/)
          .filter((part) => part !== '')
          .map((part) => {
            if (part === '{x}') return 'counter(page)'
            if (part === '{y}') return 'counter(pages)'
            return cssString(part === '{group}' ? group.title : part)
          })
          .join(' ')
        return `@page pg-${index} { size: A4 portrait; margin: 12mm; @bottom-center { content: ${content}; font-size: 10pt } }`
      })
      .join('\n')
  }
}
