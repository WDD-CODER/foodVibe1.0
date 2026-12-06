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
import { DailyPrepService } from '@services/daily-prep.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { unitLabel } from 'src/app/core/utils/supplier-orders.util'
import { isoToDmy } from 'src/app/core/utils/date-input.util'
import { israelToday, israelTomorrow, orderedStations } from 'src/app/core/utils/daily-prep-lines.util'
import { isPrepDay, shiftPrepDay, type DailyPrepLine } from '@schemas/entities'

export type DailyPrepDay = 'today' | 'tomorrow'

interface StationChip {
  /** null = all stations. */
  key: string | null
  label: string
}

/**
 * «הכנה יומית» (plan 859, R-02): the day's prep sheet made from the par levels — what to make per station, the shelf
 * amount typed per line, a box per line that saves at once with who ticked it and when, and what was left from before.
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
    DisabledWhyDirective
  ],
  templateUrl: './daily-prep.page.html',
  styleUrl: './daily-prep.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DailyPrepPage {
  // 1. INJECTED
  private readonly daily_ = inject(DailyPrepService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)

  // 2. SIGNALS & CONSTANTS
  protected readonly days: readonly { day: DailyPrepDay; labelKey: string }[] = [
    { day: 'today', labelKey: 'daily_prep_today' },
    { day: 'tomorrow', labelKey: 'daily_prep_tomorrow' }
  ]
  /** The picked station; null = all. */
  protected readonly station_ = signal<string | null>(null)
  protected readonly sheet_ = this.daily_.sheet_
  protected readonly loading_ = this.daily_.loading_
  protected readonly loadFailed_ = this.daily_.loadFailed_
  private readonly busy_ = signal(false)
  private readonly query_ = toSignal(this.route_.queryParamMap, { initialValue: this.route_.snapshot.queryParamMap })
  private readonly t_ = (key: string): string => this.translation_.translate(key)

  // 3. COMPUTED
  /** The day shown: `?date=` when it is a real day, else today. */
  protected readonly date_ = computed(() => {
    const date = this.query_().get('date')
    return date && isPrepDay(date) ? date : israelToday()
  })

  protected readonly day_ = computed<DailyPrepDay | null>(() => {
    const date = this.date_()
    if (date === israelToday()) return 'today'
    return date === israelTomorrow() ? 'tomorrow' : null
  })

  /** The pars of the shown day; none = the create button is blocked. */
  protected readonly parLines_ = computed(() => this.daily_.parLinesFor(this.date_()))
  protected readonly noParWhy_ = computed(() => (this.parLines_().length === 0 ? this.t_('daily_prep_no_par') : null))

  protected readonly stations_ = computed<StationChip[]>(() => {
    const sheet = this.sheet_()
    if (!sheet) return []
    return [
      { key: null, label: this.t_('daily_prep_all_stations') },
      ...orderedStations(sheet.lines).map((s) => ({
        key: s,
        label: s === '' ? this.t_('daily_prep_general_station') : s
      }))
    ]
  })

  private readonly activeStation_ = computed(() => {
    const picked = this.station_()
    return picked !== null && this.stations_().some((c) => c.key === picked) ? picked : null
  })

  protected readonly lines_ = computed<DailyPrepLine[]>(() => {
    const sheet = this.sheet_()
    if (!sheet) return []
    const station = this.activeStation_()
    const stations = orderedStations(sheet.lines)
    return [...sheet.lines]
      .filter((l) => station === null || l.station === station)
      .sort((a, b) => stations.indexOf(a.station) - stations.indexOf(b.station))
  })

  protected readonly doneCount_ = computed(() => this.lines_().filter((l) => !!l.done).length)
  protected readonly canDelete_ = computed(() => {
    const sheet = this.sheet_()
    return !!sheet && this.permission_.can('delete', { type: 'dailyPrepSheets', doc: sheet })
  })

  constructor() {
    effect(() => {
      const date = this.date_()
      untracked(() => void this.daily_.load(date))
    })
  }

  // 4. METHODS
  protected isActiveStation(chip: StationChip): boolean {
    return this.activeStation_() === chip.key
  }

  protected pickStation(chip: StationChip): void {
    this.station_.set(chip.key)
  }

  protected pickDay(day: DailyPrepDay): void {
    const date = day === 'today' ? israelToday() : israelTomorrow()
    void this.router_.navigate([], { relativeTo: this.route_, queryParams: { date }, replaceUrl: true })
    // A press on the day already shown reads it again (the retry path after a failed read).
    if (date === this.date_()) void this.daily_.load(date)
  }

  protected retry(): void {
    void this.daily_.load(this.date_())
  }

  /** Builds the day's sheet from the pars; on an existing sheet it is the refresh. */
  protected async createOrRefresh(): Promise<void> {
    if (this.busy_() || this.noParWhy_()) return
    const existed = !!this.sheet_()
    this.busy_.set(true)
    try {
      const res = await this.daily_.save(this.date_(), this.parLines_())
      this.userMsg_.onSetSuccessMsg(
        existed
          ? this.t_('daily_prep_refreshed').replace('{n}', String(res.changed + res.added + res.removed))
          : this.t_('daily_prep_created')
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    } finally {
      this.busy_.set(false)
    }
  }

  protected async toggle(line: DailyPrepLine, event: Event): Promise<void> {
    const sheet = this.sheet_()
    if (!sheet) return
    const box = event.target as HTMLInputElement
    const done = box.checked
    const ok = await this.daily_.tick(sheet._id, line.key, done)
    if (!ok) {
      box.checked = !done
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_tick_failed'))
    }
  }

  /** Saves the shelf amount when the field loses focus or Enter is pressed; empty clears it. */
  protected async saveOnHand(line: DailyPrepLine, event: Event): Promise<void> {
    const sheet = this.sheet_()
    if (!sheet) return
    const input = event.target as HTMLInputElement
    const raw = input.value.trim()
    const value = raw === '' ? null : Number(raw)
    const current = line.onHand ?? null
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      input.value = current === null ? '' : String(current)
      return
    }
    if (value === current) return
    const ok = await this.daily_.setOnHand(sheet._id, line.key, value)
    if (!ok) {
      input.value = current === null ? '' : String(current)
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    }
  }

  protected async remove(): Promise<void> {
    const sheet = this.sheet_()
    if (!sheet) return
    const yes = await this.confirm_.open(this.t_('daily_prep_delete_confirm'), {
      variant: 'danger',
      saveLabel: 'daily_prep_delete'
    })
    if (!yes) return
    try {
      await this.daily_.remove(sheet._id)
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('daily_prep_save_failed'))
    }
  }

  protected progressText(): string {
    return this.t_('daily_prep_progress')
      .replace('{done}', String(this.doneCount_()))
      .replace('{total}', String(this.lines_().length))
  }

  protected makeText(line: DailyPrepLine): string {
    return this.t_('daily_prep_make')
      .replace('{qty}', String(line.make))
      .replace('{unit}', unitLabel(line.unit, this.t_))
  }

  protected parText(line: DailyPrepLine): string {
    return this.t_('daily_prep_par').replace('{qty}', `${line.par} ${unitLabel(line.unit, this.t_)}`)
  }

  protected changedText(line: DailyPrepLine): string {
    return this.t_('daily_prep_changed_from').replace('{qty}', String(line.changedFrom ?? 0))
  }

  /** «נשאר מאתמול», or «נשאר מ-<date>» when it is older than yesterday. */
  protected carriedText(line: DailyPrepLine): string {
    const from = line.carriedFrom
    if (!from) return ''
    if (from === shiftPrepDay(this.date_(), -1)) return this.t_('daily_prep_carried')
    return this.t_('daily_prep_carried_date').replace('{date}', isoToDmy(from))
  }

  protected hasRecipe(line: DailyPrepLine): boolean {
    return this.kitchen_.recipesById_().has(line.recipeId)
  }

  /** «סומן על ידי דנה · 14:05», with the date when the tick was not today. */
  protected doneByText(line: DailyPrepLine): string {
    const done = line.done
    if (!done?.byName) return ''
    const time = new Date(done.at).toLocaleTimeString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    const day = israelToday(done.at)
    const when = day === israelToday() ? time : `${day.slice(8, 10)}/${day.slice(5, 7)} ${time}`
    return this.t_('daily_prep_done_by').replace('{name}', done.byName).replace('{time}', when)
  }

  protected dayText(): string {
    return isoToDmy(this.date_())
  }
}
