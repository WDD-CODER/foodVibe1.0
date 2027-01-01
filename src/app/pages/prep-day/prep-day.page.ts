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
import { onLiveChange } from '@services/base-entity-data.service'
import { PrepSheetService } from '@services/prep-sheet.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { OfflineSyncService } from '@services/offline-sync.service'
import { PermissionService } from '@services/permission.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { unitLabel } from 'src/app/core/utils/supplier-orders.util'
import { isoToDmy } from 'src/app/core/utils/date-input.util'
import { israelDayOf, shiftPrepDay, type PrepSheet, type PrepSheetLine } from '@models/prep-sheet.model'

export type PrepPeriod = 'today' | 'tomorrow' | 'week'

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The `from`..`to` days of a period in the Israel calendar. */
export function periodRange(period: PrepPeriod, today: string): { from: string; to: string } {
  if (period === 'tomorrow') {
    const tomorrow = shiftPrepDay(today, 1)
    return { from: tomorrow, to: tomorrow }
  }
  return { from: today, to: period === 'week' ? shiftPrepDay(today, 6) : today }
}

interface StationChip {
  /** null = all stations. */
  key: string | null
  label: string
}

interface SheetCard {
  sheet: PrepSheet
  lines: PrepSheetLine[]
  done: number
  /** The event was edited after the sheet was saved. */
  eventChanged: boolean
  canDelete: boolean
}

/**
 * «דפי הכנה» (plan 848, C-07): the live prep sheets of a day (or the next 7 days) across events — one card per saved
 * sheet, one station at a time, a box per line that saves at once with who ticked it and when.
 */
@Component({
  selector: 'app-prep-day-page',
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
  templateUrl: './prep-day.page.html',
  styleUrl: './prep-day.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PrepDayPage {
  // 1. INJECTED
  private readonly prepSheets_ = inject(PrepSheetService)
  private readonly menuEvents_ = inject(MenuEventDataService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly offline_ = inject(OfflineSyncService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)

  // 2. SIGNALS & CONSTANTS
  protected readonly periods: readonly { period: PrepPeriod; labelKey: string }[] = [
    { period: 'today', labelKey: 'live_prep_today' },
    { period: 'tomorrow', labelKey: 'live_prep_tomorrow' },
    { period: 'week', labelKey: 'live_prep_week' }
  ]
  /** The picked station; null = all. */
  protected readonly station_ = signal<string | null>(null)
  protected readonly loading_ = this.prepSheets_.loading_
  protected readonly loadFailed_ = this.prepSheets_.loadFailed_
  /** Plan 869: ticks kept on the phone and not sent yet. */
  protected readonly pending_ = this.offline_.pending_
  protected readonly online_ = this.offline_.online_
  /** True after «שליחה עכשיו» when the signal was still missing. */
  protected readonly stillOffline_ = signal(false)
  protected readonly sending_ = signal(false)
  private readonly query_ = toSignal(this.route_.queryParamMap, { initialValue: this.route_.snapshot.queryParamMap })
  private readonly t_ = (key: string): string => this.translation_.translate(key)

  // 3. COMPUTED
  protected readonly empty_ = computed(() => this.prepSheets_.sheets_().length === 0)

  protected readonly range_ = computed(() => {
    const from = this.query_().get('from')
    const to = this.query_().get('to')
    if (from && to && DAY.test(from) && DAY.test(to) && from <= to) return { from, to }
    return periodRange('today', israelDayOf(Date.now()))
  })

  /** The period chip that matches the address; null for a range picked by hand. */
  protected readonly period_ = computed<PrepPeriod | null>(() => {
    const today = israelDayOf(Date.now())
    const { from, to } = this.range_()
    return (
      this.periods
        .map((p) => p.period)
        .find((p) => {
          const r = periodRange(p, today)
          return r.from === from && r.to === to
        }) ?? null
    )
  })

  /** «הכול» plus one chip per station found in the loaded sheets; general («כללי») last. */
  protected readonly stations_ = computed<StationChip[]>(() => {
    const found: string[] = []
    for (const sheet of this.prepSheets_.sheets_())
      for (const line of sheet.lines) if (!found.includes(line.station)) found.push(line.station)
    const named = found.filter((s) => s !== '')
    const chips: StationChip[] = [
      { key: null, label: this.t_('live_prep_all_stations') },
      ...named.map((s) => ({ key: s, label: s }))
    ]
    if (found.includes('')) chips.push({ key: '', label: this.t_('live_prep_general_station') })
    return chips
  })

  /** The picked station, or all when it is not in the loaded sheets. */
  private readonly activeStation_ = computed(() => {
    const picked = this.station_()
    return picked !== null && this.stations_().some((c) => c.key === picked) ? picked : null
  })

  protected readonly cards_ = computed<SheetCard[]>(() => {
    const station = this.activeStation_()
    const eventsById = new Map(this.menuEvents_.allMenuEvents_().map((e) => [e._id, e]))
    return this.prepSheets_
      .sheets_()
      .map((sheet) => {
        const lines = station === null ? sheet.lines : sheet.lines.filter((l) => l.station === station)
        const updatedAt = eventsById.get(sheet.eventId)?.updatedAt
        return {
          sheet,
          lines,
          done: lines.filter((l) => !!l.done).length,
          eventChanged: updatedAt !== undefined && sheet.eventUpdatedAt > 0 && updatedAt > sheet.eventUpdatedAt,
          canDelete: this.permission_.can('delete', { type: 'prepSheets', doc: sheet })
        }
      })
      .filter((card) => station === null || card.lines.length > 0)
  })

  constructor() {
    onLiveChange(['prepSheets'], () => void this.prepSheets_.refresh())
    effect(() => {
      const { from, to } = this.range_()
      untracked(() => void this.prepSheets_.load(from, to))
    })
  }

  // 4. METHODS
  /** Plan 869: this line's tick is on the phone and not sent yet. */
  protected isUnsent(sheet: PrepSheet, line: PrepSheetLine): boolean {
    return this.prepSheets_.unsentKeys_().has(`${sheet._id}|${line.key}`)
  }

  protected pendingText(): string {
    return this.t_('offline_pending').replace('{n}', String(this.pending_()))
  }

  /** «מוצג מהשמירה האחרונה · 14:05»; empty when the list is fresh. */
  protected cachedText(): string {
    const at = this.prepSheets_.cachedAt_()
    if (at === null) return ''
    const time = new Date(at).toLocaleTimeString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    return this.t_('offline_cached').replace('{time}', time)
  }

  protected async sendNow(): Promise<void> {
    if (this.sending_()) return
    this.sending_.set(true)
    try {
      this.stillOffline_.set(!(await this.prepSheets_.sendNow()))
    } finally {
      this.sending_.set(false)
    }
  }

  protected isActiveStation(chip: StationChip): boolean {
    return this.activeStation_() === chip.key
  }

  protected pickStation(chip: StationChip): void {
    this.station_.set(chip.key)
  }

  protected pickPeriod(period: PrepPeriod): void {
    const range = periodRange(period, israelDayOf(Date.now()))
    void this.router_.navigate([], { relativeTo: this.route_, queryParams: range, replaceUrl: true })
    // A press on the period already shown reads it again (the retry path after a failed read).
    const { from, to } = this.range_()
    if (range.from === from && range.to === to) void this.prepSheets_.load(from, to)
  }

  protected retry(): void {
    const { from, to } = this.range_()
    void this.prepSheets_.load(from, to)
  }

  protected async toggle(sheet: PrepSheet, line: PrepSheetLine, event: Event): Promise<void> {
    const box = event.target as HTMLInputElement
    const done = box.checked
    const ok = await this.prepSheets_.tick(sheet._id, line.key, done)
    if (!ok) {
      box.checked = !done
      this.userMsg_.onSetErrorMsg(this.t_('live_prep_tick_failed'))
    }
  }

  protected async remove(sheet: PrepSheet): Promise<void> {
    const yes = await this.confirm_.open(this.t_('live_prep_delete_confirm'), {
      variant: 'danger',
      saveLabel: 'live_prep_delete'
    })
    if (!yes) return
    try {
      await this.prepSheets_.remove(sheet._id)
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('delete_error_generic'))
    }
  }

  protected progressText(card: SheetCard): string {
    return this.t_('live_prep_progress')
      .replace('{done}', String(card.done))
      .replace('{total}', String(card.lines.length))
  }

  protected qtyText(qty: number, unit: string): string {
    return `${qty} ${unitLabel(unit, this.t_)}`
  }

  protected changedText(line: PrepSheetLine): string {
    return this.t_('live_prep_changed_from').replace('{qty}', this.qtyText(line.changedFrom ?? 0, line.unit))
  }

  /** «סומן על ידי דנה · 14:05», with the date when the tick was not today. */
  protected doneByText(line: PrepSheetLine): string {
    const done = line.done
    if (!done?.byName) return ''
    const at = new Date(done.at)
    const time = at.toLocaleTimeString('he-IL', {
      timeZone: 'Asia/Jerusalem',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    })
    const day = israelDayOf(done.at)
    const when = day === israelDayOf(Date.now()) ? time : `${day.slice(8, 10)}/${day.slice(5, 7)} ${time}`
    return this.t_('live_prep_done_by').replace('{name}', done.byName).replace('{time}', when)
  }

  protected dayText(day: string): string {
    return isoToDmy(day)
  }
}
