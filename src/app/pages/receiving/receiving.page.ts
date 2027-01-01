import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core'
import { ActivatedRoute, Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { onLiveChange } from '@services/base-entity-data.service'
import { PermissionService } from '@services/permission.service'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { CreditRequestDialogComponent } from 'src/app/shared/credit-request-dialog/credit-request-dialog.component'
import {
  creditLinesFromReceipt,
  type CreditLine,
  type CreditReference
} from 'src/app/shared/credit-request-dialog/credit-request.util'
import { toWhatsAppPhone, unitLabel } from 'src/app/core/utils/supplier-orders.util'
import { formatMoney } from 'src/app/core/engine/rounding'
import { israelTodayIso } from 'src/app/core/utils/date-input.util'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import type { GoodsReceipt, ReceiptOutcome } from '@schemas/entities/goods-receipt.schema'
import type { PurchaseOrder } from '@schemas/entities/purchase-order.schema'
import {
  deriveLineOutcome,
  receivingUnitOf,
  remainingByLine,
  type ReceivingInput
} from '@schemas/receiving/receiving-input.schema'
import { ReceivingService, type OrderReceipts } from './receiving.service'

const MAX_AMOUNT = 100_000

/** What the user types for one order line (every number as typed text, so a bad one can be told apart). */
interface RowState {
  received: string
  problemOpen: boolean
  rejected: string
  substitute: string
  note: string
  paid: string
}

/** One line card: the order's line, what is still expected and what the form says now. */
export interface ReceivingRow {
  lineIndex: number
  name: string
  unit: string
  ordered: number
  remaining: number
  done: boolean
  state: RowState
  receivedQty: number | null
  rejectedQty: number | null
  paidPrice: number | null
  valid: boolean
  outcome: ReceiptOutcome | null
  expectedPerUnit: number | null
  /** paid minus expected, per receiving unit; null until a price is typed. */
  variance: number | null
  /** Plan 935: what this line would credit as typed (damaged units, plus the missing ones when closing); 0 when none. */
  credit: number
  /** An earlier receipt rejected goods on this line. */
  hadRejects: boolean
}

/** A number typed as text: `null` when it is empty or not a valid amount. Empty `fallback` reads as that number. */
function readAmount(text: string, fallback: number | null): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return fallback
  const n = Number(trimmed)
  return Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? n : null
}

/**
 * Plan 846: receive goods against one purchase order. One card per order line, filled with the amount still
 * expected; the person changes only what differs. The server works out outcomes, status and credit.
 */
@Component({
  selector: 'app-receiving-page',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    PageHeaderComponent,
    LoaderComponent,
    EmptyStateComponent,
    DisabledWhyDirective,
    TooltipDirective,
    CreditRequestDialogComponent
  ],
  templateUrl: './receiving.page.html',
  styleUrl: './receiving.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReceivingPage {
  // 1. INJECTED
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)
  private readonly service_ = inject(ReceivingService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly business_ = inject(BusinessService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly saving = useSavingState()

  // 2. SIGNALS & CONSTANTS
  /** Plan 857: the receipt whose credit-request popup is open. */
  protected readonly creditReceiptId_ = signal<string | null>(null)
  protected readonly t_ = (key: string): string => this.translation_.translate(key)
  protected readonly isSaving_ = this.saving.isSaving_
  protected readonly loadState_ = signal<'loading' | 'ready' | 'error'>('loading')
  protected readonly order_ = signal<PurchaseOrder | null>(null)
  protected readonly receipts_ = signal<GoodsReceipt[]>([])
  private readonly states_ = signal<RowState[]>([])
  protected readonly closeOrder_ = signal(false)
  protected readonly note_ = signal('')
  private readonly submitted_ = signal(false)
  /** The typed values as they were when the page loaded or last saved. */
  private readonly savedSnapshot_ = signal('')
  private readonly unsaved_ = useUnsavedChanges({
    form: () => null,
    extra: () => !this.submitted_() && this.snapshot_() !== this.savedSnapshot_(),
    isSubmitted: () => this.submitted_()
  })

  /** Plan 1050: the newest quiet read, whether it still runs, and a notice that waits for a save to end. */
  private reads_ = 0
  private reading_ = false
  private readLater_ = false

  // 3. COMPUTED
  /** Owner and consultant see and type prices; staff never. */
  protected readonly canMoney_ = this.permission_.isOwner_
  protected readonly orderId_ = computed(() => this.route_.snapshot.paramMap.get('orderId') ?? '')
  protected readonly readOnly_ = computed(() => {
    const status = this.order_()?.status
    return status === 'received' || status === 'cancelled'
  })
  private readonly snapshot_ = computed(() => JSON.stringify([this.states_(), this.closeOrder_(), this.note_()]))
  private readonly remaining_ = computed(() => {
    const order = this.order_()
    return order ? remainingByLine(order.lines, this.receipts_()) : []
  })
  protected readonly rows_ = computed<ReceivingRow[]>(() => {
    const order = this.order_()
    const states = this.states_()
    if (!order) return []
    const remaining = this.remaining_()
    return order.lines.map((line, lineIndex) => {
      const { unit, count } = receivingUnitOf(line)
      const left = remaining[lineIndex] ?? 0
      const state = states[lineIndex] ?? this.blankState(left)
      const done = left <= 0
      const receivedQty = readAmount(state.received, null)
      const rejectedQty = readAmount(state.rejected, 0)
      const paidPrice = readAmount(state.paid, null)
      const valid =
        done || (receivedQty !== null && rejectedQty !== null && (state.paid.trim() === '' || paidPrice !== null))
      const outcome =
        done || receivedQty === null || rejectedQty === null
          ? null
          : deriveLineOutcome({
              receivedQty,
              rejectedQty,
              substituteName: state.substitute,
              remaining: left
            })
      const expectedPerUnit = typeof line.expectedPrice === 'number' && count > 0 ? line.expectedPrice / count : null
      const variance = paidPrice !== null && expectedPerUnit !== null ? paidPrice - expectedPerUnit : null
      let credit = 0
      if (!done && expectedPerUnit !== null && receivedQty !== null) {
        credit = (rejectedQty ?? 0) * expectedPerUnit
        if (this.closeOrder_()) credit += Math.max(0, left - receivedQty) * expectedPerUnit
      }
      const hadRejects = this.receipts_().some((r) =>
        r.lines.some((l) => l.lineIndex === lineIndex && l.rejectedQty > 0)
      )
      return {
        lineIndex,
        name: line.name,
        unit,
        ordered: count,
        remaining: left,
        done,
        state,
        receivedQty,
        rejectedQty,
        paidPrice,
        valid,
        outcome,
        expectedPerUnit,
        variance,
        credit: Math.round(credit * 100) / 100,
        hadRejects
      }
    })
  })
  protected readonly allValid_ = computed(() => this.rows_().every((r) => r.valid))
  /** The counts under the title: fine (ok, over, substitute), missing (short, not delivered) and damaged lines. */
  protected readonly summary_ = computed(() => {
    let ok = 0
    let short = 0
    let damaged = 0
    for (const r of this.rows_()) {
      if (r.done || !r.outcome) continue
      if (r.outcome === 'damaged') damaged++
      else if (r.outcome === 'short' || r.outcome === 'not_delivered') short++
      else ok++
    }
    return { ok, short, damaged }
  })
  protected readonly summaryText_ = computed(() => {
    const s = this.summary_()
    return this.t_('receiving_summary')
      .replace('{ok}', String(s.ok))
      .replace('{short}', String(s.short))
      .replace('{damaged}', String(s.damaged))
  })
  /** Owner: the credit this form would create (damaged units, plus the missing ones when the order is closed). */
  protected readonly creditDue_ = computed(() => {
    return Math.round(this.rows_().reduce((sum, r) => sum + r.credit, 0) * 100) / 100
  })
  protected readonly saveWhy_ = computed(() => (this.allValid_() ? null : this.t_('receiving_bad_number')))
  /** The screen the order came from (plan 1037): its event, or the reorder screen for an order made from stock. */
  protected readonly backLink_ = computed(() => {
    const order = this.order_()
    if (!order) return '/menu-intelligence'
    const eventId = order.eventIds[0]
    return order.source === 'stock' || !eventId ? '/inventory/reorder' : `/menu-intelligence/${eventId}`
  })
  protected readonly statusKey_ = computed(() => {
    const status = this.order_()?.status
    if (status === 'partially_received') return 'receiving_status_partial'
    if (status === 'received') return 'receiving_status_received'
    return status ? `purchase_order_status_${status}` : ''
  })
  /** An order that cannot take a receipt (draft or cancelled) says so instead of drawing a form. */
  protected readonly notReceivable_ = computed(() => {
    const status = this.order_()?.status
    return status === 'draft' || status === 'cancelled'
  })

  constructor() {
    onLiveChange(['purchaseOrders', 'goodsReceipts'], (ids) => {
      const mine = (id: string): boolean => id === this.orderId_() || this.receipts_().some((r) => r._id === id)
      // While the page loads its receipts are not known yet, so any notice may be about one of them.
      if (this.loadState_() === 'loading' || ids.length === 0 || ids.some(mine)) void this.refresh_()
    })
    inject(DestroyRef).onDestroy(() => this.reads_++)
    void this.load()
  }

  // 4. METHODS
  /** The page's own lines open in the shared leave question while anything typed is not saved. */
  hasRealChanges(): boolean {
    return this.unsaved_.hasChanges()
  }

  protected async load(): Promise<void> {
    this.reads_++
    this.readLater_ = false
    this.loadState_.set('loading')
    try {
      const { order, receipts } = await this.service_.loadReceipts(this.orderId_())
      this.order_.set(order)
      this.receipts_.set(receipts)
      const remaining = remainingByLine(order.lines, receipts)
      this.states_.set(remaining.map((left) => this.blankState(left)))
      this.closeOrder_.set(false)
      this.note_.set('')
      this.savedSnapshot_.set(this.snapshot_())
      this.unsaved_.markSaved()
      this.loadState_.set('ready')
      this.resumeReads_()
    } catch {
      this.loadState_.set('error')
    }
  }

  /** Plan 1050: another window changed this order. Reads it again with no loader; a failure keeps the page as it is. */
  private async refresh_(): Promise<void> {
    if (this.loadState_() === 'loading') this.readLater_ = true
    if (this.loadState_() !== 'ready' || this.submitted_()) return
    if (this.isSaving_()) {
      this.readLater_ = true
      return
    }
    const mine = ++this.reads_
    this.reading_ = true
    let fresh: OrderReceipts | null = null
    try {
      fresh = await this.service_.loadReceipts(this.orderId_())
    } catch {
      /* the next notice reads it again */
    }
    if (mine !== this.reads_) return
    this.reading_ = false
    if (fresh) this.takeRemote_(fresh)
  }

  /** A save or a credit mark begins: a quiet read still on its way is dropped and done again after it. */
  private holdReads_(): void {
    this.reads_++
    if (this.reading_) this.readLater_ = true
    this.reading_ = false
  }

  private resumeReads_(): void {
    if (!this.readLater_) return
    this.readLater_ = false
    void this.refresh_()
  }

  /**
   * Plan 1050 (option A): what was typed stays, everything else follows the changed order, and a message says so. An
   * order that takes no more goods clears the form. True when the message was shown.
   */
  private takeRemote_({ order, receipts }: OrderReceipts): boolean {
    const old = this.order_()
    if (!old) return false
    const orderMoved = old.updatedAt !== order.updatedAt
    if (!orderMoved && JSON.stringify(receipts) === JSON.stringify(this.receipts_())) return false
    const before = this.remaining_()
    const states = this.states_()
    const after = remainingByLine(order.lines, receipts)
    const isTyped = (i: number): boolean =>
      JSON.stringify({ ...states[i], problemOpen: false }) !== JSON.stringify(this.blankState(before[i] ?? 0))
    const sameLine = (i: number): boolean => {
      const [a, b] = [old.lines[i], order.lines[i]]
      return (
        !!a && a.productId === b.productId && a.name === b.name && receivingUnitOf(a).unit === receivingUnitOf(b).unit
      )
    }
    const typed = this.closeOrder_() || this.note_() !== '' || states.some((_, i) => isTyped(i))
    const clean = after.map((left) => this.blankState(left))

    this.order_.set(order)
    this.receipts_.set(receipts)
    if (this.readOnly_()) {
      this.states_.set(clean)
      this.closeOrder_.set(false)
      this.note_.set('')
    } else {
      this.states_.set(
        clean.map((blank, i) => {
          if (!states[i] || !sameLine(i)) return blank
          return isTyped(i) ? states[i] : { ...blank, problemOpen: states[i].problemOpen }
        })
      )
    }
    this.savedSnapshot_.set(JSON.stringify([clean, false, '']))
    const say = typed && (orderMoved || JSON.stringify(before) !== JSON.stringify(after))
    if (say) this.sayChanged_()
    return say
  }

  private sayChanged_(): void {
    this.userMsg_.onSetWarningMsg(
      this.t_(this.readOnly_() ? 'receiving_closed_elsewhere' : 'receiving_changed_elsewhere')
    )
  }

  private blankState(left: number): RowState {
    return { received: String(left), problemOpen: false, rejected: '', substitute: '', note: '', paid: '' }
  }

  private patch(index: number, change: Partial<RowState>): void {
    this.states_.update((list) => list.map((s, i) => (i === index ? { ...s, ...change } : s)))
  }

  protected setReceived(index: number, value: string): void {
    this.patch(index, { received: value })
  }
  protected setRejected(index: number, value: string): void {
    this.patch(index, { rejected: value })
  }
  protected setSubstitute(index: number, value: string): void {
    this.patch(index, { substitute: value })
  }
  protected setNote(index: number, value: string): void {
    this.patch(index, { note: value })
  }
  protected setPaid(index: number, value: string): void {
    this.patch(index, { paid: value })
  }
  protected toggleProblem(index: number): void {
    const open = this.states_()[index]?.problemOpen ?? false
    this.patch(index, { problemOpen: !open })
  }

  protected outcomeLabel(outcome: ReceiptOutcome): string {
    return this.t_(`receiving_outcome_${outcome}`)
  }

  protected outcomeHint(outcome: ReceiptOutcome): string | null {
    return outcome === 'ok' ? null : this.t_(`receiving_outcome_hint_${outcome}`)
  }

  protected priceChip(variance: number): string {
    const amount = Math.abs(variance).toFixed(2)
    return this.t_(variance > 0 ? 'receiving_price_higher' : 'receiving_price_lower').replace('{amount}', amount)
  }

  protected money(n: number): string {
    return formatMoney(n)
  }

  /** The unit as a Hebrew word; a pack name the supplier typed shows as typed; a nameless pack reads "pack". */
  protected unitText(unit: string): string {
    return unit ? unitLabel(unit, this.t_) : this.t_('pack_default')
  }

  /** What one line of a saved receipt credited: its rejected units, plus the missing ones when the order was closed. */
  protected receiptLineCredit(receipt: GoodsReceipt, line: GoodsReceipt['lines'][number]): number {
    if (typeof line.expectedPrice !== 'number') return 0
    const missing = receipt.closedOrder ? Math.max(0, line.orderedQty - line.receivedQty) : 0
    return Math.round((line.rejectedQty + missing) * line.expectedPrice * 100) / 100
  }

  /** The lines of a saved receipt that carry a credit, for a money role. */
  protected creditedLines(receipt: GoodsReceipt): { name: string; credit: number }[] {
    if (!this.canMoney_()) return []
    return receipt.lines
      .map((l) => ({ name: l.name, credit: this.receiptLineCredit(receipt, l) }))
      .filter((l) => l.credit > 0)
  }

  protected receiptDate(receipt: GoodsReceipt): string {
    return new Date(receipt.receivedAt).toLocaleDateString('he-IL')
  }

  /** The outcome counts of a saved receipt, in the same words as the live summary. */
  protected receiptSummary(receipt: GoodsReceipt): string {
    let ok = 0
    let short = 0
    let damaged = 0
    for (const l of receipt.lines) {
      if (l.outcome === 'damaged') damaged++
      else if (l.outcome === 'short' || l.outcome === 'not_delivered') short++
      else ok++
    }
    return this.t_('receiving_summary')
      .replace('{ok}', String(ok))
      .replace('{short}', String(short))
      .replace('{damaged}', String(damaged))
  }

  protected async save(): Promise<void> {
    const order = this.order_()
    if (!order || this.readOnly_() || !this.allValid_() || this.isSaving_()) return
    const lines: ReceivingInput['lines'] = this.rows_()
      .filter((r) => !r.done && r.receivedQty !== null)
      .map((r) => ({
        lineIndex: r.lineIndex,
        receivedQty: r.receivedQty as number,
        ...((r.rejectedQty ?? 0) > 0 && { rejectedQty: r.rejectedQty as number }),
        ...(r.state.substitute.trim() && { substituteName: r.state.substitute.trim() }),
        ...(r.state.note.trim() && { note: r.state.note.trim() }),
        ...(this.canMoney_() && r.paidPrice !== null && { paidPrice: r.paidPrice })
      }))
    if (lines.length === 0) return
    // Plan 1037: a saved receipt changes the stock and cannot be edited or deleted, so it is asked about once.
    if (!(await this.confirmModal_.open('receiving_save_confirm', { saveLabel: 'receiving_save' }))) return
    // Plan 1050: the lines were collected before the question; an order that changed meanwhile is checked again first.
    if (this.order_()?.updatedAt !== order.updatedAt) {
      this.sayChanged_()
      return
    }
    const input: ReceivingInput = {
      orderId: order._id,
      lines,
      ...(this.note_().trim() && { note: this.note_().trim() }),
      ...(this.closeOrder_() && { closeOrder: true })
    }
    this.holdReads_()
    let changed: OrderReceipts | null = null
    try {
      await this.saving.withSaving(async () => {
        // The notice of a change may still be on its way, and old amounts would count the goods twice: ask the server.
        const now = await this.service_.loadReceipts(order._id)
        if (now.order.updatedAt !== order.updatedAt) changed = now
        else await this.service_.saveReceipt(input)
      })
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
      this.resumeReads_()
      return
    }
    if (changed) {
      if (!this.takeRemote_(changed)) this.sayChanged_()
      this.resumeReads_()
      return
    }
    this.submitted_.set(true)
    this.userMsg_.onSetSuccessMsg(this.t_('receiving_saved'))
    await this.router_.navigateByUrl(this.backLink_())
  }

  /** Plan 857: what to ask the supplier for on a receipt; nothing for staff or once the credit was received. */
  protected creditLines(receipt: GoodsReceipt): CreditLine[] {
    if (!this.canMoney_() || receipt.creditStatus === 'received') return []
    return creditLinesFromReceipt(receipt)
  }

  protected creditReference(receipt: GoodsReceipt): CreditReference {
    return { kind: 'delivery', date: israelTodayIso(new Date(receipt.receivedAt)) }
  }

  protected creditPhone(): string | null {
    const supplier = this.kitchenState_.suppliers_().find((s) => s._id === this.order_()?.supplierId)
    const phone = [supplier?.phone, supplier?.phone2].find((p) => toWhatsAppPhone(p) !== null)
    return phone ?? supplier?.phone ?? null
  }

  protected businessName(): string {
    return this.business_.business_()?.name ?? ''
  }

  protected async markCredit(receipt: GoodsReceipt): Promise<void> {
    if (!this.canMoney_() || this.isSaving_()) return
    this.holdReads_()
    try {
      const updated = await this.saving.withSaving(() => this.service_.markCreditReceived(receipt._id))
      this.receipts_.update((list) => list.map((r) => (r._id === updated._id ? updated : r)))
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
    }
    this.resumeReads_()
  }

  protected cancel(): void {
    void this.router_.navigateByUrl(this.backLink_())
  }
}
