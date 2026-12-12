import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { NumberBoxDirective } from 'src/app/core/directives/number-box.directive'
import { DailyPrepService } from '@services/daily-prep.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { unitLabel } from 'src/app/core/utils/supplier-orders.util'
import { isoToDmy } from 'src/app/core/utils/date-input.util'
import { cookLinkParams, dayOf, stationOrder, type PrepDayChoice } from 'src/app/core/utils/daily-prep-lines.util'
import { israelDayOf, shiftPrepDay, type DailyPrepLine } from '@schemas/entities'

interface StationChip {
  /** null = all stations. */
  key: string | null
  label: string
}

/**
 * «הכנה יומית» (plan 859, R-02): what to make today. One sheet per day built from the par levels (plan 858) minus
 * what is on the shelf, one station at a time; a box per line saves at once with who ticked it and when.
 */
@Component({
  selector: 'app-daily-prep-page',
  standalone: true,
  imports: [
    LucideAngularModule,
    RouterLink,
    TranslatePipe,
    PageHeaderComponent,
    LoaderComponent,
    EmptyStateComponent,
    TooltipDirective,
    DisabledWhyDirective,
    NumberBoxDirective
  ],
  templateUrl: './daily-prep.page.html',
  styleUrl: './daily-prep.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DailyPrepPage {
  // 1. INJECTED
  private readonly dailyPrep_ = inject(DailyPrepService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)

  // 2. SIGNALS & CONSTANTS
  protected readonly days: readonly { day: PrepDayChoice; labelKey: string }[] = [
    { day: 'today', labelKey: 'daily_prep_today' },
    { day: 'tomorrow', labelKey: 'daily_prep_tomorrow' }
  ]
  /** The picked station; null = all. */
  protected readonly station_ = signal<string | null>(null)
  /** A create or refresh is on its way (a second press does nothing). */
  protected readonly saving_ = signal(false)
  protected readonly sheet_ = this.dailyPrep_.sheet_
  /** Plan 896: the page loads the catalog itself (its route no longer blocks); the sheet shows when it has arrived too. */
  private readonly catalogStates_ = computed(() => [
    this.productData_.loadState_(),
    this.recipeData_.loadState_(),
    this.dishData_.loadState_()
  ])
  protected readonly loading_ = computed(
    () => this.dailyPrep_.loading_() || this.catalogStates_().some((s) => s === 'idle' || s === 'loading')
  )
  protected readonly loadFailed_ = computed(
    () => this.dailyPrep_.loadFailed_() || this.catalogStates_().includes('failed')
  )
  private readonly query_ = toSignal(this.route_.queryParamMap, { initialValue: this.route_.snapshot.queryParamMap })
  private readonly t_ = (key: string): string => this.translation_.translate(key)

  // 3. COMPUTED
  /** The day in the address (`?date=`) when it is today or tomorrow; else today. */
  protected readonly date_ = computed(() => {
    const asked = this.query_().get('date')
    return asked && asked === dayOf('tomorrow') ? asked : dayOf('today')
  })

  protected readonly dayChoice_ = computed<PrepDayChoice>(() =>
    this.date_() === dayOf('today') ? 'today' : 'tomorrow'
  )

  /** The pars of the shown day; empty = nothing to create from. */
  protected readonly parLines_ = computed(() => this.dailyPrep_.parLinesFor(this.date_()))

  /** Why create / refresh cannot be used: no pars yet. */
  protected readonly noParWhy_ = computed(() => (this.parLines_().length === 0 ? this.t_('daily_prep_no_par') : null))

  /** «הכול» plus one chip per station on the sheet, alphabetical, «כללי» last. */
  protected readonly stations_ = computed<StationChip[]>(() => {
    const lines = this.sheet_()?.lines ?? []
    return [
      { key: null, label: this.t_('daily_prep_all_stations') },
      ...stationOrder(lines).map((s) => ({ key: s, label: s === '' ? this.t_('daily_prep_general_station') : s }))
    ]
  })

  /** The picked station, or all when it is not on the sheet. */
  private readonly activeStation_ = computed(() => {
    const picked = this.station_()
    return picked !== null && this.stations_().some((c) => c.key === picked) ? picked : null
  })

  protected readonly lines_ = computed<DailyPrepLine[]>(() => {
    const lines = this.sheet_()?.lines ?? []
    const station = this.activeStation_()
    return station === null ? lines : lines.filter((l) => l.station === station)
  })

  protected readonly progress_ = computed(() => {
    const lines = this.lines_()
    return this.t_('daily_prep_progress')
      .replace('{done}', String(lines.filter((l) => !!l.done).length))
      .replace('{total}', String(lines.length))
  })

  protected readonly canDelete_ = computed(() => {
    const sheet = this.sheet_()
    return !!sheet && this.permission_.can('delete', { type: 'dailyPrepSheets', doc: sheet })
  })

  private readonly recipeIds_ = computed(() => new Set(this.kitchen_.recipes_().map((r) => r._id)))

  constructor() {
    void Promise.all([this.productData_.ensureLoaded(), this.recipeData_.ensureLoaded(), this.dishData_.ensureLoaded()])
    effect(() => {
      const date = this.date_()
      untracked(() => void this.dailyPrep_.load(date))
    })
  }

  // 4. METHODS
  protected isActiveStation(chip: StationChip): boolean {
    return this.activeStation_() === chip.key
  }

  protected pickStation(chip: StationChip): void {
    this.station_.set(chip.key)
  }

  protected pickDay(day: PrepDayChoice): void {
    const date = dayOf(day)
    // A press on the day already shown reads it again (the retry path after a failed read).
    if (date === this.date_()) {
      void this.dailyPrep_.load(date)
      return
    }
    void this.router_.navigate([], {
      relativeTo: this.route_,
      queryParams: { date: day === 'today' ? null : date },
      replaceUrl: true
    })
  }

  protected retry(): void {
    for (const s of [this.productData_, this.recipeData_, this.dishData_]) if (s.loadFailed_()) void s.retryLoad()
    void this.dailyPrep_.load(this.date_())
  }

  /** Creates the day's sheet, or (with a sheet) sends the pars again: the server merges. */
  protected async save(): Promise<void> {
    const lines = this.parLines_()
    if (this.saving_() || lines.length === 0) return
    const refresh = !!this.sheet_()
    this.saving_.set(true)
    try {
      const res = await this.dailyPrep_.save(this.date_(), lines)
      this.userMsg_.onSetSuccessMsg(
        refresh ? this.t_('daily_prep_refreshed').replace('{n}', String(res.changed)) : this.t_('daily_prep_created')
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    } finally {
      this.saving_.set(false)
    }
  }

  protected async toggle(line: DailyPrepLine, event: Event): Promise<void> {
    const box = event.target as HTMLInputElement
    const done = box.checked
    const ok = await this.dailyPrep_.tick(line.key, done)
    if (!ok) {
      box.checked = !done
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_tick_failed'))
    }
  }

  /** Saves the shelf amount when the field loses focus or on Enter; empty clears it; a bad number is put back. */
  protected async saveOnHand(line: DailyPrepLine, event: Event): Promise<void> {
    const field = event.target as HTMLInputElement
    const raw = field.value.trim()
    const value = raw === '' ? null : Number(raw)
    const shown = line.onHand ?? null
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > 1_000_000)) {
      field.value = shown === null ? '' : String(shown)
      return
    }
    if (value === shown) return
    const ok = await this.dailyPrep_.setOnHand(line.key, value)
    if (!ok) {
      field.value = shown === null ? '' : String(shown)
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    }
  }

  protected async remove(): Promise<void> {
    const yes = await this.confirm_.open(this.t_('daily_prep_delete_confirm'), {
      variant: 'danger',
      saveLabel: 'daily_prep_delete'
    })
    if (!yes) return
    try {
      await this.dailyPrep_.remove()
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    }
  }

  protected hasRecipe(line: DailyPrepLine): boolean {
    return this.recipeIds_().has(line.recipeId)
  }

  protected makeText(line: DailyPrepLine): string {
    return this.t_('daily_prep_make')
      .replace('{qty}', String(line.make))
      .replace('{unit}', unitLabel(line.unit, this.t_))
  }

  protected parText(line: DailyPrepLine): string {
    return this.t_('daily_prep_par_unit').replace('{qty}', String(line.par)).replace('{unit}', this.unitText(line))
  }

  protected unitText(line: DailyPrepLine): string {
    return unitLabel(line.unit, this.t_)
  }

  protected readonly linkParams = cookLinkParams

  protected changedText(line: DailyPrepLine): string {
    return this.t_('daily_prep_changed_from').replace('{qty}', String(line.changedFrom ?? 0))
  }

  /** «נשאר מאתמול», or «נשאר מ-<date>» when the line came from an older sheet. */
  protected carriedText(line: DailyPrepLine): string {
    const from = line.carriedFrom ?? ''
    if (from === shiftPrepDay(this.date_(), -1)) return this.t_('daily_prep_carried')
    return this.t_('daily_prep_carried_date').replace('{date}', isoToDmy(from))
  }

  /** The carried marker's tooltip: the day of the sheet the line came from. */
  protected carriedFromText(line: DailyPrepLine): string {
    return this.t_('daily_prep_carried_date').replace('{date}', isoToDmy(line.carriedFrom ?? ''))
  }

  /** «סומן על ידי דנה · 14:05», with the day when the tick was not today. */
  protected doneByText(line: DailyPrepLine): string {
    const done = line.done
    if (!done?.byName) return ''
    const time = new Date(done.at).toLocaleTimeString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    const day = israelDayOf(done.at)
    const when = day === israelDayOf(Date.now()) ? time : `${day.slice(8, 10)}/${day.slice(5, 7)} ${time}`
    return this.t_('daily_prep_done_by').replace('{name}', done.byName).replace('{time}', when)
  }
}
