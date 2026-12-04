import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { eventBalance, paymentStatus, type PaymentStatus } from 'src/app/core/engine/event-payments'
import { formatMoney } from 'src/app/core/engine/rounding'
import { todayIso } from 'src/app/core/utils/date-input.util'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import type { EventPayment, EventPaymentMethod } from '@models/menu-event.model'

/** A row the user is still typing: it is saved only when its amount is above 0 and "שמור" is pressed. */
interface DraftRow {
  _id: string
  amount: string
  dueDate: string
  paidDate: string
  method: EventPaymentMethod | ''
  note: string
}

const METHODS: readonly EventPaymentMethod[] = ['cash', 'transfer', 'card', 'bit', 'paybox', 'cheque', 'other']
const NOTE_MAX = 200
const PAYMENTS_MAX = 100

/**
 * Plan 835: the payments of one event (planned and received), its open balance, and the read-only deposit row.
 * The maths is `eventBalance` (core/engine/event-payments); this component only displays it and saves the
 * `payments` array through the generic event update. Owner and consultant only (`editMoney`).
 */
@Component({
  selector: 'app-event-payments-panel',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    DateFieldComponent,
    CustomSelectComponent,
    EmptyStateComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './event-payments-panel.component.html',
  styleUrl: './event-payments-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EventPaymentsPanelComponent {
  // 1. INJECTED
  private readonly eventData = inject(MenuEventDataService)
  private readonly permission = inject(PermissionService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)

  // 2. INPUTS
  readonly eventId = input.required<string>()

  // 4. SIGNALS & CONSTANTS
  protected readonly noteMax = NOTE_MAX
  protected readonly methodOptions = METHODS.map((value) => ({ value, label: `payment_method_${value}` }))
  protected readonly drafts_ = signal<DraftRow[]>([])
  /** The id of the row whose amount was refused (0 or empty). */
  protected readonly amountErrorId_ = signal<string | null>(null)
  protected readonly isBusy_ = signal(false)

  // 5. COMPUTED
  protected readonly event_ = computed(
    () => this.eventData.allMenuEvents_().find((e) => e._id === this.eventId()) ?? null
  )
  protected readonly canEditMoney_ = computed(() => {
    const event = this.event_()
    return !!event && this.permission.can('editMoney', { type: 'menuEvents', doc: event })
  })
  protected readonly today_ = computed(() => todayIso())
  protected readonly balance_ = computed(() => {
    const event = this.event_()
    return event ? eventBalance(event, this.today_()) : null
  })
  protected readonly payments_ = computed<EventPayment[]>(() => this.event_()?.payments ?? [])
  protected readonly depositAmount_ = computed(() => {
    const amount = this.event_()?.deposit?.amount ?? 0
    return amount > 0 ? amount : 0
  })
  protected readonly isEmpty_ = computed(
    () => this.payments_().length === 0 && this.drafts_().length === 0 && this.depositAmount_() === 0
  )
  protected readonly canAddMore_ = computed(() => this.payments_().length + this.drafts_().length < PAYMENTS_MAX)

  // 6. METHODS
  protected money(value: number): string {
    return formatMoney(value)
  }

  protected status(payment: EventPayment): PaymentStatus {
    return paymentStatus(payment, this.today_())
  }

  protected lockedWhy(): string | null {
    return this.canEditMoney_() ? null : this.translation.translate('money_locked_hint')
  }

  protected addDraft(): void {
    if (!this.canEditMoney_() || !this.canAddMore_()) return
    const row: DraftRow = {
      _id: crypto.randomUUID(),
      amount: '',
      dueDate: '',
      paidDate: '',
      method: '',
      note: ''
    }
    this.drafts_.update((rows) => [...rows, row])
    setTimeout(() => document.getElementById(`payment-amount-${row._id}`)?.focus(), 0)
  }

  protected patchDraft(id: string, part: Partial<DraftRow>): void {
    this.drafts_.update((rows) => rows.map((row) => (row._id === id ? { ...row, ...part } : row)))
  }

  protected discardDraft(id: string): void {
    this.drafts_.update((rows) => rows.filter((row) => row._id !== id))
    if (this.amountErrorId_() === id) this.amountErrorId_.set(null)
  }

  /** Saves a draft row when its amount is above 0; otherwise shows the amount error and saves nothing. */
  protected async saveDraft(shown: DraftRow): Promise<void> {
    const draft = this.drafts_().find((row) => row._id === shown._id) ?? shown
    const amount = Number(draft.amount.trim().replace(',', '.'))
    if (!draft.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
      this.amountErrorId_.set(draft._id)
      return
    }
    this.amountErrorId_.set(null)
    const payment: EventPayment = { _id: draft._id, amount }
    if (draft.dueDate) payment.dueDate = draft.dueDate
    if (draft.paidDate) payment.paidDate = draft.paidDate
    if (draft.method) payment.method = draft.method
    if (draft.note.trim()) payment.note = draft.note.trim().slice(0, NOTE_MAX)
    if (await this.save([...this.payments_(), payment])) this.discardDraft(draft._id)
  }

  /** Changes one field of a saved row; each commit saves the whole array. */
  protected async patchSaved(payment: EventPayment, part: Partial<EventPayment>): Promise<void> {
    const next = { ...payment, ...part }
    if (!(next.amount > 0)) {
      this.amountErrorId_.set(payment._id)
      return
    }
    this.amountErrorId_.set(null)
    const clean = Object.fromEntries(
      Object.entries(next).filter(([, v]) => v !== undefined && v !== '')
    ) as unknown as EventPayment
    await this.save(this.payments_().map((p) => (p._id === payment._id ? clean : p)))
  }

  protected onSavedAmount(payment: EventPayment, value: string): void {
    const amount = Number(value.trim().replace(',', '.'))
    if (!value.trim() || !Number.isFinite(amount)) {
      this.amountErrorId_.set(payment._id)
      return
    }
    if (amount === payment.amount) return
    void this.patchSaved(payment, { amount })
  }

  protected markPaid(payment: EventPayment): void {
    void this.patchSaved(payment, { paidDate: todayIso() })
  }

  protected async remove(payment: EventPayment): Promise<void> {
    if (!this.canEditMoney_()) return
    if (!(await this.confirmModal.open('payment_remove', { saveLabel: 'delete', variant: 'danger' }))) return
    await this.save(this.payments_().filter((p) => p._id !== payment._id))
  }

  private async save(payments: EventPayment[]): Promise<boolean> {
    const event = this.event_()
    if (!event || this.isBusy_()) return false
    this.isBusy_.set(true)
    try {
      await this.eventData.updateMenuEvent({ ...event, payments })
      return true
    } catch (err) {
      // A 403 already got the "no permission" toast from the interceptor.
      if ((err as { status?: number }).status !== 403)
        this.userMsg.onSetErrorMsg(this.translation.translate('server_error'))
      return false
    } finally {
      this.isBusy_.set(false)
    }
  }
}
