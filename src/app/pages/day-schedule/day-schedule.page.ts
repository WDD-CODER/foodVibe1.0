import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { map } from 'rxjs'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { daySchedule, overlappingEventIds, type DayRow } from 'src/app/core/utils/event-timeline.util'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { isIsoDate } from '../events-calendar/event-calendar.util'

const pad = (n: number): string => String(n).padStart(2, '0')

/** Today from local time, never UTC. */
function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function shiftDay(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

/** Plan 851: one day's steps of all live events in time order (`?date=YYYY-MM-DD&event=<id>`), printable. */
@Component({
  selector: 'app-day-schedule-page',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    TooltipDirective,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent
  ],
  templateUrl: './day-schedule.page.html',
  styleUrl: './day-schedule.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DaySchedulePage {
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly data = inject(MenuEventDataService)

  private readonly query_ = toSignal(
    this.route.queryParamMap.pipe(map((q) => ({ date: q.get('date'), event: q.get('event') }))),
    { initialValue: { date: null as string | null, event: null as string | null } }
  )

  protected readonly today_ = todayIso()
  protected readonly date_ = computed(() => {
    const date = this.query_().date
    return isIsoDate(date) ? date : this.today_
  })
  protected readonly eventId_ = computed(() => this.query_().event || null)
  protected readonly loadState_ = this.data.loadState_

  constructor() {
    void this.data.ensureLoaded() // plan 896: the page loads its own data (the route no longer blocks)
  }

  private readonly dayEvents_ = computed(() => this.data.allMenuEvents_().filter((e) => e.eventDate === this.date_()))
  protected readonly rows_ = computed<DayRow[]>(() => daySchedule(this.dayEvents_(), this.eventId_()))
  private readonly overlaps_ = computed(() => overlappingEventIds(this.dayEvents_()))
  protected readonly filteredName_ = computed(() => {
    const id = this.eventId_()
    return id ? (this.data.allMenuEvents_().find((e) => e._id === id)?.name ?? '') : ''
  })
  protected readonly title_ = computed(() =>
    new Intl.DateTimeFormat('he-IL', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${this.date_()}T00:00:00Z`))
  )

  /** The "חפיפה" chip shows once per overlapping event: on its first row of the day. */
  private readonly overlapRows_ = computed(() => {
    const seen = new Set<string>()
    const marked = new Set<DayRow>()
    for (const row of this.rows_()) {
      if (this.overlaps_().has(row.event._id) && !seen.has(row.event._id)) {
        seen.add(row.event._id)
        marked.add(row)
      }
    }
    return marked
  })

  protected isOverlap_(row: DayRow): boolean {
    return this.overlapRows_().has(row)
  }

  /** Names of the other live events the row's event overlaps (for the tooltip). */
  protected overlapNames_(row: DayRow): string {
    const ids = this.overlaps_()
    return this.dayEvents_()
      .filter((e) => ids.has(e._id) && e._id !== row.event._id)
      .map((e) => e.name)
      .join(', ')
  }

  protected kindKey_(row: DayRow): string | null {
    if (row.kind === 'noTimes') return 'day_schedule_no_times'
    if (row.kind === 'start') return 'timeline_start_row'
    if (row.kind === 'custom') return null
    return `timeline_step_${row.kind}`
  }

  protected step_(delta: number): void {
    this.go_({ date: shiftDay(this.date_(), delta) })
  }

  protected goToday_(): void {
    this.go_({ date: this.today_ })
  }

  protected clearEvent_(): void {
    this.go_({ event: null })
  }

  protected print_(): void {
    window.print()
  }

  protected retry_(): void {
    void this.data.retryLoad()
  }

  private go_(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { date: this.date_(), ...queryParams },
      queryParamsHandling: 'merge',
      replaceUrl: true
    })
  }
}
