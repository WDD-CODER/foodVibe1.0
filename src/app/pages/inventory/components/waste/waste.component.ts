import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core'
import { DatePipe, DecimalPipe } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { Recipe } from '@models/recipe.model'
import type { WasteEntry } from '@schemas/entities/waste-entry.schema'
import {
  WASTE_KINDS,
  WASTE_MAX_QUANTITY,
  WASTE_NOTE_MAX,
  WASTE_REASONS,
  type WasteKind,
  type WasteReason
} from '@schemas/waste/waste-input.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CounterComponent } from 'src/app/shared/counter/counter.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { unitOptionsFor } from 'src/app/core/utils/stock-count.util'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { StationRegistryService } from '@services/station-registry.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import {
  costOfEntries,
  groupEntries,
  periodBounds,
  WasteService,
  type WasteGroup,
  type WastePeriod
} from './waste.service'

type LoadState = 'loading' | 'ready' | 'failed'

interface ReportRow {
  key: string
  label: string
  count: number
  /** Null for staff, who see no money, and for a row where nothing could be priced. */
  cost: number | null
  note: string | null
}

const PERIODS: readonly { id: WastePeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'waste_period_today' },
  { id: 'week', labelKey: 'waste_period_7' },
  { id: 'month', labelKey: 'waste_period_30' }
]
/** The reasons that are counted apart from real spoilage; their chips say so in a tooltip. */
const HINTED_REASONS: readonly WasteReason[] = ['staff_meal', 'comp']

function isDish(recipe: Recipe): boolean {
  return recipe.recipeType === 'dish' || !!(recipe.prepItems?.length || recipe.prepCategories?.length)
}

/** Plan 862: log what was thrown away, see today's entries and where the loss comes from. */
@Component({
  selector: 'app-waste',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CounterComponent,
    CustomSelectComponent,
    EmptyStateComponent,
    FormFieldComponent,
    LoaderComponent,
    PageHeaderComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './waste.component.html',
  styleUrl: './waste.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class WasteComponent implements OnInit {
  private readonly waste_ = inject(WasteService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly stationRegistry_ = inject(StationRegistryService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly logging_ = inject(LoggingService)
  private readonly translation_ = inject(TranslationService)

  protected readonly kinds = WASTE_KINDS
  protected readonly reasons = WASTE_REASONS
  protected readonly periods = PERIODS
  protected readonly maxQuantity = WASTE_MAX_QUANTITY
  protected readonly noteMax = WASTE_NOTE_MAX

  protected readonly kind_ = signal<WasteKind>('product')
  protected readonly itemId_ = signal('')
  protected readonly amount_ = signal(0)
  protected readonly unit_ = signal('')
  protected readonly reason_ = signal<WasteReason | null>(null)
  /** '' is the general station. */
  protected readonly station_ = signal('')
  protected readonly note_ = signal('')
  protected readonly saving_ = signal(false)
  protected readonly loadState_ = signal<LoadState>('loading')
  protected readonly period_ = signal<WastePeriod>('today')
  /** The last 30 days, newest first: today's list and every period of the report are cut from it. */
  private readonly entries_ = signal<WasteEntry[]>([])

  protected readonly showMoney_ = this.permission_.isOwner_

  protected readonly itemOptions_ = computed(() => {
    const kind = this.kind_()
    const items =
      kind === 'product'
        ? this.kitchen_.products_()
        : this.kitchen_.recipes_().filter((r) => isDish(r) === (kind === 'dish'))
    return items
      .map((i) => ({ value: i._id, label: i.nameHebrew }))
      .sort((a, b) => a.label.localeCompare(b.label, 'he'))
  })

  protected readonly unitOptions_ = computed(() => {
    if (this.kind_() !== 'product') return []
    const product = this.kitchen_.productsById_().get(this.itemId_())
    return product ? unitOptionsFor(product).map((u) => ({ value: u, label: u })) : []
  })

  protected readonly stations_ = computed(() => {
    const known = this.stationRegistry_.stations_()
    const chosen = this.station_()
    return chosen && !known.includes(chosen) ? [...known, chosen] : known
  })

  protected readonly blockedWhy_ = computed(() => {
    const ready = !!this.itemId_() && this.amount_() > 0 && !!this.reason_() && !this.saving_()
    return ready ? null : this.translation_.translate('waste_save_blocked')
  })

  protected readonly todayEntries_ = computed(() => this.inPeriod_('today'))
  protected readonly periodEntries_ = computed(() => this.inPeriod_(this.period_()))
  private readonly groups_ = computed(() => groupEntries(this.periodEntries_()))
  protected readonly cost_ = computed(() =>
    this.showMoney_() ? costOfEntries(this.periodEntries_(), (e) => this.costOne_(e)) : null
  )

  protected readonly sections_ = computed<{ titleKey: string; rows: ReportRow[] }[]>(() => {
    const groups = this.groups_()
    const cost = this.cost_()
    const row = (group: WasteGroup, label: string, costs: Map<string, number> | undefined): ReportRow => ({
      key: group.key,
      label,
      count: group.count,
      cost: costs?.get(group.key) ?? null,
      note: null
    })
    return [
      {
        titleKey: 'waste_by_reason',
        rows: groups.byReason.map((g) => row(g, this.reasonLabel_(g.key), cost?.byReason))
      },
      {
        titleKey: 'waste_by_station',
        rows: groups.byStation.map((g) => row(g, this.stationLabel_(g.key), cost?.byStation))
      },
      {
        titleKey: 'waste_top_items',
        rows: groups.topItems.map((g) => ({
          ...row(g, g.name, cost?.byItem),
          note: this.translation_
            .translate('waste_most_common_reason')
            .replace('{reason}', this.reasonLabel_(g.topReason))
        }))
      }
    ]
  })

  ngOnInit(): void {
    void this.load()
  }

  protected async load(): Promise<void> {
    this.loadState_.set('loading')
    try {
      const { from, to } = periodBounds('month', Date.now())
      this.entries_.set(await this.waste_.load(from, to))
      this.loadState_.set('ready')
    } catch (err) {
      this.logging_.error({ event: 'waste.load_error', message: 'Failed to load waste', context: { err } })
      this.loadState_.set('failed')
    }
  }

  protected pickKind(kind: WasteKind): void {
    if (kind === this.kind_()) return
    this.kind_.set(kind)
    this.itemId_.set('')
    this.unit_.set('')
  }

  /** A product starts in its base unit; a prep or dish takes its yield unit and its station. */
  protected pickItem(id: string): void {
    this.itemId_.set(id)
    if (this.kind_() === 'product') {
      this.unit_.set(this.kitchen_.productsById_().get(id)?.baseUnit ?? '')
      return
    }
    const recipe = this.kitchen_.recipesById_().get(id)
    this.unit_.set(recipe ? recipe.yieldUnit || 'unit' : '')
    if (recipe?.defaultStation) this.station_.set(recipe.defaultStation)
  }

  protected hintKey(reason: WasteReason): string | null {
    return HINTED_REASONS.includes(reason) ? 'waste_reason_hint_staff_meal' : null
  }

  protected async save(): Promise<void> {
    const reason = this.reason_()
    if (this.blockedWhy_() || !reason) return
    const note = this.note_().trim()
    this.saving_.set(true)
    try {
      const entry = await this.waste_.create({
        kind: this.kind_(),
        itemId: this.itemId_(),
        quantity: this.amount_(),
        unit: this.unit_(),
        reason,
        ...(this.station_() && { station: this.station_() }),
        ...(note && { note })
      })
      this.entries_.update((list) => [entry, ...list])
      this.itemId_.set('')
      this.unit_.set('')
      this.amount_.set(0)
      this.note_.set('')
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('waste_saved'))
    } catch (err) {
      this.logging_.error({ event: 'waste.save_error', message: 'Failed to save waste', context: { err } })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('waste_save_failed'))
    } finally {
      this.saving_.set(false)
    }
  }

  protected canCancel(entry: WasteEntry): boolean {
    return this.permission_.can('delete', { type: 'wasteEntries', doc: entry })
  }

  protected async cancel(entry: WasteEntry): Promise<void> {
    const sure = await this.confirm_.open('waste_cancel_confirm', { variant: 'danger', saveLabel: 'confirm' })
    if (!sure) return
    try {
      await this.waste_.void(entry._id)
      this.entries_.update((list) => list.filter((e) => e._id !== entry._id))
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('waste_cancelled'))
    } catch (err) {
      this.logging_.error({ event: 'waste.void_error', message: 'Failed to cancel waste', context: { err } })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('waste_save_failed'))
    }
  }

  protected countText(key: string, n: number): string {
    return this.translation_.translate(key).replace('{n}', String(n))
  }

  protected loggedByText(entry: WasteEntry): string {
    return this.translation_.translate('waste_logged_by').replace('{name}', entry.createdByName)
  }

  protected stationLabel_(station: string): string {
    return this.translation_.translate(station || 'waste_station_none')
  }

  private reasonLabel_(reason: string): string {
    return this.translation_.translate(`waste_reason_${reason}`)
  }

  private inPeriod_(period: WastePeriod): WasteEntry[] {
    const { from, to } = periodBounds(period, Date.now())
    return this.entries_().filter((e) => e.wastedAt >= from && e.wastedAt <= to)
  }

  /** Today's price of what was thrown away; null when the item is gone or has no price. */
  private costOne_(entry: WasteEntry): number | null {
    const isProduct = entry.kind === 'product'
    const items = isProduct ? this.kitchen_.productsById_() : this.kitchen_.recipesById_()
    if (!items.has(entry.itemId)) return null
    const cost = this.recipeCost_.getCostForIngredient({
      _id: entry._id,
      type: isProduct ? 'product' : 'recipe',
      referenceId: entry.itemId,
      amount: entry.quantity,
      unit: entry.unit
    })
    return cost > 0 ? cost : null
  }
}
