import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { map } from 'rxjs'
import type { EventStage, MenuEvent } from '@models/menu-event.model'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { stageLabelKey } from 'src/app/core/utils/event-stage-ui.util'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import {
  clashDays,
  eventsByDay,
  isIsoDate,
  monthGrid,
  shiftAnchor,
  undatedCount,
  weekDays,
  type CalendarView
} from './event-calendar.util'

const MAX_PILLS = 3

function todayIso(): string {
  const d = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Plan 833: month and week calendar of events; view and date live in the address (`?view=week&date=2026-12-15`). */
@Component({
  selector: 'app-events-calendar-page',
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
  templateUrl: './events-calendar.page.html',
  styleUrl: './events-calendar.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventsCalendarPage {
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly data = inject(MenuEventDataService)

  private readonly query_ = toSignal(
    this.route.queryParamMap.pipe(map((q) => ({ view: q.get('view'), date: q.get('date') }))),
    {
      initialValue: { view: null as string | null, date: null as string | null }
    }
  )

  protected readonly today_ = todayIso()
  protected readonly view_ = computed<CalendarView>(() => (this.query_().view === 'week' ? 'week' : 'month'))
  protected readonly anchor_ = computed(() => {
    const date = this.query_().date
    return isIsoDate(date) ? date : this.today_
  })

  protected readonly loadState_ = this.data.loadState_

  constructor() {
    void this.data.ensureLoaded() // plan 896: the page loads its own data (the route no longer blocks)
  }
  protected readonly events_ = computed(() => this.data.allMenuEvents_())
  protected readonly byDay_ = computed(() => eventsByDay(this.events_()))
  protected readonly clashes_ = computed(() => clashDays(this.events_()))
  protected readonly undated_ = computed(() => undatedCount(this.events_()))
  protected readonly hasDated_ = computed(() => this.byDay_().size > 0)

  protected readonly weeks_ = computed(() => monthGrid(this.anchor_()))
  protected readonly week_ = computed(() => weekDays(this.anchor_()))

  protected readonly title_ = computed(() => {
    const anchor = this.anchor_()
    if (this.view_() === 'month') {
      return new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        this.utc_(anchor)
      )
    }
    const days = this.week_()
    return `${this.shortDate_(days[0])} – ${this.shortDate_(days[6])}`
  })

  protected readonly weekdayNames_ = computed(() =>
    weekDays('2026-12-13').map((d) =>
      new Intl.DateTimeFormat('he-IL', { weekday: 'short', timeZone: 'UTC' }).format(this.utc_(d))
    )
  )

  protected readonly maxPills_ = MAX_PILLS

  protected eventsOf_(day: string): MenuEvent[] {
    return this.byDay_().get(day) ?? []
  }

  protected dayNumber_(day: string): number {
    return Number(day.slice(8, 10))
  }

  protected inMonth_(day: string): boolean {
    return day.slice(0, 7) === this.anchor_().slice(0, 7)
  }

  protected dayLabel_(day: string): string {
    return new Intl.DateTimeFormat('he-IL', {
      weekday: 'long',
      day: 'numeric',
      month: 'numeric',
      timeZone: 'UTC'
    }).format(this.utc_(day))
  }

  protected stageKey_(stage: EventStage | undefined): string {
    return stageLabelKey(stage ?? 'inquiry')
  }

  protected setView_(view: CalendarView): void {
    this.go_({ view, date: this.anchor_() })
  }

  protected step_(delta: number): void {
    this.go_({ date: shiftAnchor(this.anchor_(), this.view_(), delta) })
  }

  protected goToday_(): void {
    this.go_({ date: this.today_ })
  }

  protected openWeekOf_(day: string): void {
    this.go_({ view: 'week', date: day })
  }

  protected retry_(): void {
    void this.data.retryLoad()
  }

  private go_(queryParams: Record<string, string>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: this.view_(), date: this.anchor_(), ...queryParams },
      queryParamsHandling: 'merge',
      replaceUrl: true
    })
  }

  private utc_(iso: string): Date {
    return new Date(`${iso}T00:00:00Z`)
  }

  private shortDate_(iso: string): string {
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
  }
}
