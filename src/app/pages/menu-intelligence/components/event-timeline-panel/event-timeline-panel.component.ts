import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import type { EventTimelineKey, EventTimelineStep } from '@models/menu-event.model'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { nextStepTime, sortTimeline, timelineFromServeTime } from 'src/app/core/utils/event-timeline.util'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { TimeFieldComponent } from 'src/app/shared/time-field/time-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

const MAX_STEPS = 20
const KINDS: readonly EventTimelineKey[] = [
  'prep',
  'loading',
  'departure',
  'arrival',
  'setup',
  'serving',
  'teardown',
  'return',
  'custom'
]

/** A step as held by the panel: its time may still be empty while the chef types it. */
type Row = EventTimelineStep

/**
 * Plan 851: the day-schedule card under the logistics panel. Collapsed by default. It saves nothing itself: every
 * change is emitted as the whole new sorted list through `stepsChange` and saved with the event by the editor. The
 * rows on screen keep their places while the card is open and are sorted when its button closes it (plan 894).
 */
@Component({
  selector: 'app-event-timeline-panel',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    TimeFieldComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './event-timeline-panel.component.html',
  styleUrl: './event-timeline-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventTimelinePanelComponent {
  // 1. INJECTED
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly translation = inject(TranslationService)

  // 2. INPUTS
  readonly steps = input<EventTimelineStep[]>([])
  readonly serveTime = input<string>('')
  readonly eventDate = input<string>('')
  readonly eventId = input<string | null>(null)
  readonly readOnly = input<boolean>(false)

  // 3. OUTPUTS
  readonly stepsChange = output<EventTimelineStep[]>()

  // 4. SIGNALS & CONSTANTS
  protected readonly open_ = signal(false)
  protected readonly rows_ = signal<Row[]>([])
  protected readonly maxHint_ = signal(false)
  protected readonly kindOptions = KINDS.map((key) => ({ value: key, label: `timeline_step_${key}` }))
  private lastEmitted: EventTimelineStep[] | null = null

  // 5. COMPUTED
  /** Why the card cannot be changed or filled (translated), or null. */
  protected readonly fillWhy_ = computed<string | null>(() => {
    if (this.readOnly()) return this.translation.translate('why_menu_event_finished')
    if (!this.serveTime()) return this.translation.translate('timeline_need_serve_time')
    return null
  })
  protected readonly editWhy_ = computed<string | null>(() =>
    this.readOnly() ? this.translation.translate('why_menu_event_finished') : null
  )

  constructor() {
    // An outside change (the loaded event) replaces the rows; the panel's own emit does not.
    effect(() => {
      const steps = this.steps()
      if (steps !== this.lastEmitted) this.rows_.set(steps.map((s) => ({ ...s })))
    })
  }

  protected toggle_(): void {
    if (this.open_()) this.rows_.set(this.sorted_(this.rows_()))
    this.open_.set(!this.open_())
  }

  protected addStep_(): void {
    if (this.rows_().length >= MAX_STEPS) {
      this.maxHint_.set(true)
      return
    }
    this.maxHint_.set(false)
    this.update_([...this.rows_(), { _id: this.newId_(), key: 'custom', time: nextStepTime(this.rows_()) }])
  }

  protected async fill_(): Promise<void> {
    if (this.fillWhy_()) return
    if (this.rows_().length > 0) {
      const ok = await this.confirmModal.open(this.translation.translate('timeline_replace_confirm'))
      if (!ok) return
    }
    this.maxHint_.set(false)
    this.update_(timelineFromServeTime(this.serveTime(), () => this.newId_()))
  }

  protected remove_(id: string): void {
    this.maxHint_.set(false)
    this.update_(this.rows_().filter((r) => r._id !== id))
  }

  protected setKind_(id: string, key: string): void {
    this.patch_(id, { key: key as EventTimelineKey })
  }

  protected setTime_(id: string, time: string): void {
    this.patch_(id, { time })
  }

  protected setLabel_(id: string, label: string): void {
    this.patch_(id, { label })
  }

  protected setNote_(id: string, note: string): void {
    this.patch_(id, { note })
  }

  protected inputValue_(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  protected missingName_(row: Row): boolean {
    return row.key === 'custom' && !(row.label ?? '').trim()
  }

  private patch_(id: string, change: Partial<Row>): void {
    this.update_(this.rows_().map((r) => (r._id === id ? { ...r, ...change } : r)))
  }

  /** The panel keeps the given order; the rows with a time are emitted, sorted. */
  private update_(rows: Row[]): void {
    const clean = rows.map((r) => {
      const { label, note, ...rest } = r
      return { ...rest, ...(label ? { label } : {}), ...(note ? { note } : {}) }
    })
    const timed = sortTimeline(clean.filter((r) => r.time))
    this.rows_.set(clean)
    this.lastEmitted = timed
    this.stepsChange.emit(timed)
  }

  /** By time; rows with no time yet go last. */
  private sorted_(rows: Row[]): Row[] {
    return [...sortTimeline(rows.filter((r) => r.time)), ...rows.filter((r) => !r.time)]
  }

  private newId_(): string {
    return crypto.randomUUID().slice(0, 12)
  }
}
