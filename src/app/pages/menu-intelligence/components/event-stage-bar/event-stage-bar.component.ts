import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { DatePipe } from '@angular/common'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import {
  EVENT_STAGE_ORDER,
  canPickNotClosed,
  needsDateFor,
  stageAfterDeposit,
  stageLabelKey
} from 'src/app/core/utils/event-stage-ui.util'
import { snapshotOnStageChange } from 'src/app/core/engine/plan-snapshot'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { EventPipelineService } from '@services/event-pipeline.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { formatMoney } from 'src/app/core/engine/rounding'
import { RouterLink } from '@angular/router'
import { ClientDataService } from '@services/client-data.service'
import { EventSnapshotService } from '../../services/event-snapshot.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { ScrollRailComponent } from 'src/app/shared/scroll-rail/scroll-rail.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import type { EventStage, MenuEvent } from '@models/menu-event.model'
import type { Client } from '@models/client.model'
import { ClientPickerComponent } from 'src/app/shared/client-picker/client-picker.component'
import { NotClosedAnswer, NotClosedDialogComponent } from '../not-closed-dialog/not-closed-dialog.component'
import { EventClosingDialogComponent } from '../event-closing-dialog/event-closing-dialog.component'
import { DepositPaidAnswer, DepositPaidDialogComponent } from '../deposit-paid-dialog/deposit-paid-dialog.component'
import { EventPaymentsPanelComponent } from '../event-payments-panel/event-payments-panel.component'
import { eventBalance } from 'src/app/core/engine/event-payments'
import { todayIso } from 'src/app/core/utils/date-input.util'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'

/**
 * Plan 443: the stage bar at the top of the event screen. Click a stage to move the event; "לא נסגר" asks why.
 * Plan 493: "הסתיים" asks "close without post-production?" and, on yes, finishes through the finish route (never the
 * stage route); the closing dialog this bar hosts finishes too (plan 446). Also holds the client details
 * (name, phone, and the deposit for whoever may see money edits) and the stage history.
 * The server decides every move (plan 442); this component only hides or locks what the user may not do.
 */
@Component({
  selector: 'app-event-stage-bar',
  standalone: true,
  imports: [
    SelectOnFocusDirective,
    EmptyStateComponent,
    DatePipe,
    LucideAngularModule,
    RouterLink,
    TranslatePipe,
    ScrollRailComponent,
    TooltipDirective,
    DisabledWhyDirective,
    DateFieldComponent,
    ClientPickerComponent,
    NotClosedDialogComponent,
    EventClosingDialogComponent,
    DepositPaidDialogComponent,
    EventPaymentsPanelComponent
  ],
  templateUrl: './event-stage-bar.component.html',
  styleUrl: './event-stage-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventStageBarComponent {
  // 1. INJECTED
  private readonly eventData = inject(MenuEventDataService)
  private readonly pipeline = inject(EventPipelineService)
  private readonly permission = inject(PermissionService)
  private readonly clientData = inject(ClientDataService)
  private readonly snapshots = inject(EventSnapshotService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly injector = inject(Injector)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly rail_ = viewChild(ScrollRailComponent)

  // 2. INPUTS
  readonly eventId = input<string | null>(null)
  /** True once the supplier-orders screen exists (plan 435); only then is the "open supplier orders" offer made. */
  readonly supplierOrdersAvailable = input(false)

  // 3. OUTPUTS
  readonly openSupplierOrders = output<void>()

  // 4. SIGNALS & CONSTANTS
  protected readonly flowStages: readonly EventStage[] = EVENT_STAGE_ORDER.filter((stage) => stage !== 'not_closed')
  protected readonly stageLabelKey = stageLabelKey
  protected readonly isNotClosedDialogOpen_ = signal(false)
  protected readonly isDepositDialogOpen_ = signal(false)
  protected readonly isClosingOpen_ = signal(false)
  protected readonly isDetailsOpen_ = signal(false)
  protected readonly isHistoryOpen_ = signal(false)
  protected readonly isPaymentsOpen_ = signal(false)
  protected readonly isPickerOpen_ = signal(false)
  protected readonly isBusy_ = signal(false)

  // 5. COMPUTED
  protected readonly event_ = computed(
    () => this.eventData.allMenuEvents_().find((e) => e._id === this.eventId()) ?? null
  )
  protected readonly current_ = computed<EventStage>(() => this.event_()?.stage ?? 'inquiry')
  protected readonly currentIndex_ = computed(() => this.flowStages.indexOf(this.current_()))
  protected readonly canChangeStage_ = computed(() => this.can('changeStage'))
  protected readonly canEditMoney_ = computed(() => this.can('editMoney'))
  /** Why the owner's click on «הסתיים» is refused (a dictionary key), or null. One rule for the click and the pill. */
  protected readonly finishRefusal_ = computed<string | null>(() => {
    const event = this.event_()
    const current = this.current_()
    if (!event || current === 'finished') return null
    if (!this.canEditMoney_()) return 'stage_finish_owner_only'
    if (current === 'not_closed') return 'stage_finish_from_not_closed'
    if (
      EVENT_STAGE_ORDER.indexOf(current) < EVENT_STAGE_ORDER.indexOf('deposit_paid') &&
      needsDateFor('deposit_paid', event.eventDate)
    )
      return 'stage_finish_needs_date'
    return null
  })
  /** «סגירת אירוע» is offered from "ביצוע" on (a finished event too: to look at it, or to reopen it). */
  protected readonly canOpenClosing_ = computed(() =>
    ['execution', 'post_production', 'finished'].includes(this.current_())
  )
  protected readonly history_ = computed(() => [...(this.event_()?.stageHistory ?? [])].sort((a, b) => b.at - a.at))
  /** Plan 917 (ADR 0038): a staff user is never sent the deposit; its link, chip and fields leave the bar. */
  protected readonly hideMoney_ = computed(() => this.permission.isStaff_())
  protected readonly detailsSummary_ = computed(() => {
    if (this.hideMoney_()) return ''
    const deposit = this.event_()?.deposit
    const amount = deposit?.amount !== undefined && deposit.amount !== null ? formatMoney(deposit.amount) : ''
    return [amount, deposit?.date].filter(Boolean).join(' · ')
  })
  /** Plan 835: the money received so far, shown beside the payments link. */
  protected readonly paymentsSummary_ = computed(() => {
    const event = this.event_()
    if (!event) return ''
    const { received } = eventBalance(event, todayIso())
    return received > 0 ? formatMoney(received) : ''
  })
  /** The linked client, or null for an unlinked (legacy) event, which shows its name/phone snapshot. */
  protected readonly client_ = computed<Client | null>(() => {
    const id = this.event_()?.clientId
    return id ? (this.clientData.getClientById(id) ?? null) : null
  })
  protected readonly canChangeClient_ = computed(() => this.permission.can('edit', { type: 'clients' }))

  constructor() {
    // On a phone the rail scrolls: bring the current stage to the middle when the screen opens and when the stage changes.
    effect(() => {
      const rail = this.rail_()
      this.current_()
      if (!rail) return
      afterNextRender(
        () => {
          const pill = this.host_.nativeElement.querySelector<HTMLElement>('.stage-tab.active')
          if (pill) rail.centerChild(pill)
        },
        { injector: this.injector }
      )
    })
  }

  // 6. METHODS
  /** A locked stage keeps its look and its click (which says why); `finished` has its own refusal. */
  protected isLocked(stage: EventStage): boolean {
    return stage === 'finished' ? this.finishRefusal_() !== null : !this.canChangeStage_()
  }

  /** The reason a locked stage is locked, for its tooltip; null when it is not locked. */
  protected lockTip(stage: EventStage): string | null {
    const key = stage === 'finished' ? this.finishRefusal_() : !this.canChangeStage_() ? 'stage_not_allowed' : null
    return key ? this.translation.translate(key) : null
  }

  /** Moves the event to `stage` after the checks the screen can make itself; the server has the last word. */
  protected async pick(stage: EventStage): Promise<void> {
    const event = this.event_()
    if (!event || this.isBusy_()) return
    if (stage === 'finished') return this.finishFromBar(event)
    if (!this.canChangeStage_()) return this.showError('stage_not_allowed')
    if (stage === this.current_()) return
    if (stage === 'not_closed') {
      if (!canPickNotClosed(this.current_())) return this.showError('stage_not_closed_from')
      this.isNotClosedDialogOpen_.set(true)
      return
    }
    if (needsDateFor(stage, event.eventDate)) return this.showError('stage_needs_date')
    if (stage === 'deposit_paid' && this.canEditMoney_()) {
      // Plan 467: the owner says what was paid first; staff (no money edit) move straight through.
      this.isDepositDialogOpen_.set(true)
      return
    }
    await this.move(event, { stage })
  }

  /** Plan 493: the owner closes the event without post-production, after a yes. The finish route does the rest. */
  private async finishFromBar(event: MenuEvent): Promise<void> {
    if (this.current_() === 'finished') return
    const refusal = this.finishRefusal_()
    if (refusal) return this.showError(refusal)
    if (!(await this.confirmModal.open('stage_finish_confirm', { saveLabel: 'closing_finish' }))) return
    this.isBusy_.set(true)
    // Same rule as a move into "פוסט-פרודקשן": send the plan only when the event has no frozen one.
    const snapshot =
      snapshotOnStageChange('post_production', event.planSnapshot) === 'none'
        ? undefined
        : await this.snapshots.build(event)
    const result = await this.pipeline.finish(event._id, snapshot)
    this.isBusy_.set(false)
    if (result.ok) this.userMsg.onSetSuccessMsg(this.translation.translate('stage_changed'))
  }

  /** Moves the stage first; only when that worked is the deposit saved (a refused move saves nothing). */
  protected async onDepositPaid(answer: DepositPaidAnswer): Promise<void> {
    const event = this.event_()
    this.isDepositDialogOpen_.set(false)
    if (!event) return
    if (!(await this.move(event, { stage: 'deposit_paid' }))) return
    const latest = this.event_() ?? event
    await this.saveFields(latest, { deposit: this.depositWith(latest, { date: answer.date, amount: answer.amount }) })
  }

  protected async onNotClosed(answer: NotClosedAnswer): Promise<void> {
    const event = this.event_()
    this.isNotClosedDialogOpen_.set(false)
    if (!event) return
    await this.move(event, { stage: 'not_closed', reason: answer.reason, reasonText: answer.reasonText })
  }

  protected togglePicker(): void {
    this.isPickerOpen_.update((open) => !open)
  }

  protected closePicker(): void {
    this.isPickerOpen_.set(false)
  }

  protected async onClientPicked(c: Client): Promise<void> {
    const event = this.event_()
    this.isPickerOpen_.set(false)
    if (!event) return
    await this.saveFields(event, { clientId: c._id, clientName: c.name, clientPhone: c.phone })
  }

  protected onDepositAmountChange(value: string): void {
    const event = this.event_()
    if (!event) return
    const amount = value.trim() === '' ? undefined : Number(value)
    if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) return
    if (amount === event.deposit?.amount) return
    void this.saveDepositAmount(event, amount)
  }

  protected onDepositDateChange(value: string): void {
    const event = this.event_()
    if (!event) return
    const date = value || undefined
    if (date === event.deposit?.date) return
    void this.saveFields(event, { deposit: this.depositWith(event, { date }) })
  }

  protected openClosing(): void {
    this.isClosingOpen_.set(true)
  }

  protected toggleDetails(): void {
    this.isDetailsOpen_.update((open) => !open)
  }

  protected togglePayments(): void {
    this.isPaymentsOpen_.update((open) => !open)
  }

  protected toggleHistory(): void {
    this.isHistoryOpen_.update((open) => !open)
  }

  /** Plan 938: the deposit is saved first; then a deposit above 0 takes a still-open event to "מקדמה שולמה". */
  private async saveDepositAmount(event: MenuEvent, amount: number | undefined): Promise<void> {
    if (!(await this.saveFields(event, { deposit: this.depositWith(event, { amount }) }))) return
    if (!this.canChangeStage_()) return
    const latest = this.event_()
    if (!latest || latest._id !== event._id) return
    const next = stageAfterDeposit(latest.stage ?? 'inquiry', amount, latest.eventDate)
    if (next === 'needs_date') return this.showError('stage_needs_date')
    if (next) await this.move(latest, { stage: next })
  }

  /** True when the user may do `action` on this event (the server decides again). */
  private can(action: 'changeStage' | 'edit' | 'editMoney'): boolean {
    const event = this.event_()
    return !!event && this.permission.can(action, { type: 'menuEvents', doc: event })
  }

  private async move(event: MenuEvent, change: Parameters<EventPipelineService['changeStage']>[1]): Promise<boolean> {
    this.isBusy_.set(true)
    // Plan 446: entering "הזמנות" / "ביצוע" / "פוסט-פרודקשן" stores or freezes the planning snapshot (the server applies the same rule).
    const withSnapshot =
      snapshotOnStageChange(change.stage, event.planSnapshot) === 'none'
        ? change
        : { ...change, planSnapshot: await this.snapshots.build(event) }
    const result = await this.pipeline.changeStage(event._id, withSnapshot)
    this.isBusy_.set(false)
    if (!result.ok) return false
    this.userMsg.onSetSuccessMsg(this.translation.translate('stage_changed'))
    if (change.stage === 'post_production') this.isClosingOpen_.set(true)
    if (change.stage === 'ordering' && this.supplierOrdersAvailable()) {
      if (await this.confirmModal.open('open_supplier_orders_prompt', { saveLabel: 'yes' }))
        this.openSupplierOrders.emit()
    }
    return true
  }

  private depositWith(event: MenuEvent, part: { amount?: number; date?: string }): { amount?: number; date?: string } {
    const next = { ...event.deposit, ...part }
    return Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined))
  }

  /** False when the save failed (the user was told). */
  private async saveFields(event: MenuEvent, fields: Partial<MenuEvent>): Promise<boolean> {
    try {
      await this.eventData.updateMenuEvent({ ...event, ...fields })
      return true
    } catch (err) {
      // A 403 already got the "no permission" toast from the interceptor.
      if ((err as { status?: number }).status !== 403) this.showError('server_error')
      return false
    }
  }

  private showError(key: string): void {
    this.userMsg.onSetErrorMsg(this.translation.translate(key))
  }
}
