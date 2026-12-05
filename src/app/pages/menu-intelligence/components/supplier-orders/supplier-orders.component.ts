import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import type { RawLine } from 'src/app/core/engine/event-plan.types'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import { formatMoney } from 'src/app/core/engine/rounding'
import {
  buildAllOrdersMessage,
  buildOrderMessage,
  buildSupplierOrders,
  cardSavings,
  describeOrderLine,
  toWhatsAppPhone,
  withMove,
  withoutMove,
  type CheaperElsewhere,
  type OrderHeader,
  type OrderLineView,
  type SupplierOrderCard
} from 'src/app/core/utils/supplier-orders.util'
import { PRICE_CHOICE_FROM, type MenuEvent } from '@models/menu-event.model'
import type { PurchaseOrder } from '@models/purchase-order.model'
import {
  buildUpdateMessage,
  changeText,
  diffOrderLines,
  formatSentAt,
  orderFromCard,
  orderLinesFromCard,
  snapshotLine,
  type OrderChange
} from 'src/app/core/utils/purchase-orders.util'
import type { Product } from '@models/product.model'
import { ShoppingTripComponent } from '../shopping-trip/shopping-trip.component'
import { SupplierPickerComponent } from 'src/app/shared/supplier-picker/supplier-picker.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { BusinessService } from '@services/business.service'
import { UserService } from '@services/user.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import { PermissionService } from '@services/permission.service'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

/**
 * "הזמנות לספקים" (plan 435) — one order card per supplier for a menu, ready to copy or to send to the
 * supplier's WhatsApp. Quantities come from the engine plan; nothing is saved. Opened from the menu page.
 */
@Component({
  selector: 'app-supplier-orders',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    PartialCostBadgeComponent,
    ModalShellComponent,
    DisabledWhyDirective,
    TooltipDirective,
    SupplierPickerComponent,
    ShoppingTripComponent
  ],
  templateUrl: './supplier-orders.component.html',
  styleUrl: './supplier-orders.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupplierOrdersComponent {
  // 1. INJECTED
  private readonly eventPlan_ = inject(EventPlanService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly businessService_ = inject(BusinessService)
  private readonly userService_ = inject(UserService)
  private readonly menuEventData_ = inject(MenuEventDataService)
  private readonly orderData_ = inject(PurchaseOrderDataService)
  private readonly permission_ = inject(PermissionService)
  private readonly saving = useSavingState()

  // 2. INPUTS
  readonly event = input.required<MenuEvent>()

  // 3. OUTPUTS
  readonly close = output<void>()

  // 4. SIGNALS & CONSTANTS
  /** The message the browser refused to copy; shown selected in a textarea for a manual copy. */
  protected readonly manualCopy_ = signal<string | null>(null)
  /** Plan 836: the self-shopping sheet is open. */
  protected readonly shoppingOpen_ = signal(false)
  private readonly manualEl_ = viewChild<ElementRef<HTMLTextAreaElement>>('manual')
  protected readonly t_ = (key: string): string => this.translation_.translate(key)
  protected readonly isSaving_ = this.saving.isSaving_

  // 5. COMPUTED
  /** The saved event with this id, if any: the source of truth for supplier moves (plan 536). */
  private readonly stored_ = computed(() => {
    const id = this.event()._id
    return id ? (this.menuEventData_.allMenuEvents_().find((e) => e._id === id) ?? null) : null
  })
  private readonly plan_ = computed(() => {
    const event = this.event()
    const stored = this.stored_()
    return this.eventPlan_.planFor(stored ? { ...event, supplierMoves: stored.supplierMoves } : event)
  })
  /** Owner only: staff see the hint but get no move or undo button. */
  protected readonly canMove_ = computed(() => this.permission_.can('editMoney', { type: 'menuEvents' }))
  protected readonly canSaveMove_ = computed(() => !!this.event()._id && !!this.stored_())
  /** Plan 836: the stored event's id for the shopping sheet; null while the event is not saved. */
  protected readonly shoppingEventId_ = computed(() => this.stored_()?._id ?? null)
  protected readonly orders_ = computed(() =>
    buildSupplierOrders(this.plan_(), this.kitchenState_.productsById_(), this.kitchenState_.suppliersById_(), this.t_)
  )
  /** Plan 536: per card, the cheaper-elsewhere hint of each unmoved line and the card's total possible saving. */
  protected readonly savings_ = computed(() =>
    this.orders_().cards.map((card) =>
      cardSavings(card, this.kitchenState_.productsById_(), this.kitchenState_.suppliersById_())
    )
  )
  /** Per card: the plan's unpriced products that are lines of that card (plan 444). */
  protected readonly cardMissing_ = computed(() => {
    const unpriced = this.plan_().missing.filter((m) => m.kind === 'unpriced')
    return this.orders_().cards.map((card) => {
      const ids = new Set(card.lines.map((l) => l.productId))
      return unpriced.filter((m) => !!m.productId && ids.has(m.productId))
    })
  })
  /** Plan 845: the open (draft or sent) saved order of each supplier of this event; empty while the event is not saved or the read failed. */
  private readonly savedOrders_ = computed(() => {
    const id = this.stored_()?._id
    const bySupplier = new Map<string, PurchaseOrder>()
    if (!id || this.orderData_.loadFailed_()) return bySupplier
    for (const o of this.orderData_.ordersForEvent(id)) {
      if (o.status === 'draft' || o.status === 'sent') bySupplier.set(o.supplierId, o)
    }
    return bySupplier
  })
  /** Per card: its saved order and, for a sent one, what changed since (quantities only). */
  protected readonly cardOrders_ = computed(() =>
    this.orders_().cards.map((card) => {
      const order = (card.supplierId && this.savedOrders_().get(card.supplierId)) || null
      const changes: OrderChange[] =
        order?.status === 'sent'
          ? diffOrderLines(
              order.sentLines ?? [],
              card.lines.filter((l) => l.buyQty > 0)
            )
          : []
      return { order, changes, changeLines: changes.map((c) => changeText(c, this.t_)) }
    })
  )
  /** Sent orders whose supplier the event no longer needs anything from. */
  protected readonly staleOrders_ = computed(() => {
    const live = new Set(this.orders_().cards.map((c) => c.supplierId))
    return [...this.savedOrders_().values()].filter((o) => o.status === 'sent' && !live.has(o.supplierId))
  })
  protected readonly empty_ = computed(() => this.plan_().rawLines.length === 0)
  private readonly header_ = computed<OrderHeader>(() => {
    const event = this.event()
    return {
      business: this.businessService_.business_()?.name ?? this.userService_.user_()?.name ?? '',
      eventName: event.name,
      eventDate: event.eventDate
    }
  })

  constructor() {
    // The saved orders are read when the dialog opens; a failed read leaves the cards as before.
    void this.orderData_.ensureLoaded()
    effect(() => {
      const el = this.manualEl_()?.nativeElement
      if (!el) return
      el.focus()
      el.select()
    })
  }

  // 6. METHODS
  protected view(line: RawLine): OrderLineView {
    return describeOrderLine(line, this.t_)
  }

  protected money(n: number): string {
    return formatMoney(n)
  }

  protected hintText(h: CheaperElsewhere): string {
    return this.t_('cheaper_at_supplier')
      .replace('{name}', h.supplierName)
      .replace('{cost}', formatMoney(h.cost))
      .replace('{currentCost}', formatMoney(h.currentCost))
  }

  protected canSaveText(total: number): string {
    return this.t_('supplier_orders_can_save').replace('{amount}', formatMoney(total))
  }

  protected supplierName(id: string | null): string {
    return (id && this.kitchenState_.suppliersById_().get(id)?.nameHebrew) || ''
  }

  protected movedFromText(line: RawLine): string {
    return this.t_('supplier_moved_from').replace('{name}', this.supplierName(line.movedFrom))
  }

  protected moveToText(h: CheaperElsewhere): string {
    return this.t_('supplier_move_to').replace('{name}', h.supplierName)
  }

  protected moveBackText(line: RawLine): string {
    return this.t_('supplier_move_back').replace('{name}', this.supplierName(line.movedFrom))
  }

  /** Move one item to the cheaper supplier for this event only (saved on the event). */
  protected async moveLine(line: RawLine, hint: CheaperElsewhere): Promise<void> {
    if (!line.productId || !line.recipeSupplierId) return
    const move = { productId: line.productId, fromSupplierId: line.recipeSupplierId, toSupplierId: hint.supplierId }
    await this.saveMoves(withMove(this.stored_()?.supplierMoves, move, this.kitchenState_.productsById_()))
  }

  /** Undo a move: the item goes back to the supplier its recipes use. */
  protected async undoMove(line: RawLine): Promise<void> {
    if (!line.productId || !line.movedFrom) return
    await this.saveMoves(
      withoutMove(this.stored_()?.supplierMoves, line.productId, line.movedFrom, this.kitchenState_.productsById_())
    )
  }

  protected productOf(line: RawLine): Product | null {
    return (line.productId && this.kitchenState_.productsById_().get(line.productId)) || null
  }

  /** Plan 805: the supplier this event plans the line's product on; null = the average (the default). */
  protected priceChoice(line: RawLine): string | null {
    const pick = this.stored_()?.supplierMoves?.find(
      (m) => m.productId === line.productId && m.fromSupplierId === PRICE_CHOICE_FROM
    )
    return pick && pick.toSupplierId !== PRICE_CHOICE_FROM ? pick.toSupplierId : null
  }

  protected priceChoiceWhy(): string | null {
    if (!this.canMove_()) return this.t_('money_locked_hint')
    return this.canSaveMove_() ? null : this.t_('supplier_move_save_first')
  }

  /** Plan the product on a supplier's price (id) or on the average (null); saved on the event. */
  protected async choosePrice(line: RawLine, supplierId: string | null): Promise<void> {
    if (!line.productId) return
    const rest = (this.stored_()?.supplierMoves ?? []).filter(
      (m) => !(m.productId === line.productId && m.fromSupplierId === PRICE_CHOICE_FROM)
    )
    // Plan 815: no average choice is stored any more; null (no pick) just drops the entry.
    await this.saveMoves(
      supplierId
        ? [...rest, { productId: line.productId, fromSupplierId: PRICE_CHOICE_FROM, toSupplierId: supplierId }]
        : rest
    )
  }

  private async saveMoves(moves: NonNullable<MenuEvent['supplierMoves']>): Promise<void> {
    const stored = this.stored_()
    if (!stored || !this.canMove_() || this.isSaving_()) return
    try {
      await this.saving.withSaving(() => this.menuEventData_.updateMenuEvent({ ...stored, supplierMoves: moves }))
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
    }
  }

  protected statusKey(line: RawLine): string {
    return `line_status_${line.status}`
  }

  protected async copyCard(card: SupplierOrderCard): Promise<void> {
    await this.copy(buildOrderMessage(this.header_(), card, this.t_))
  }

  protected async copyAll(): Promise<void> {
    await this.copy(buildAllOrdersMessage(this.header_(), this.orders_().cards, this.t_))
  }

  protected async send(card: SupplierOrderCard): Promise<void> {
    await this.deliver(card, buildOrderMessage(this.header_(), card, this.t_))
  }

  /** Sends the supplier what changed, with the full current order. */
  protected async sendUpdate(card: SupplierOrderCard, changes: OrderChange[]): Promise<void> {
    await this.deliver(card, buildUpdateMessage(this.header_(), card, changes, this.t_))
  }

  protected sentAtText(order: PurchaseOrder): string {
    return this.t_('purchase_order_sent_at').replace('{date}', formatSentAt(order.sentAt ?? order.updatedAt))
  }

  protected noLongerNeededText(order: PurchaseOrder): string {
    return this.t_('purchase_order_no_longer_needed').replace('{supplier}', order.supplierName)
  }

  /** Saves the card as a draft order (or brings the open one up to the card). */
  protected async saveAsOrder(card: SupplierOrderCard): Promise<void> {
    if (this.isSaving_()) return
    const order = await this.persist(card)
    if (order) this.userMsg_.onSetSuccessMsg(this.t_('purchase_order_saved'))
  }

  /** «סימון כנשלחה»: the chef sent it outside the app (a copy). */
  protected async markAsSent(card: SupplierOrderCard, order: PurchaseOrder): Promise<void> {
    if (this.isSaving_()) return
    await this.markSent(order, card, undefined)
  }

  /** The saved event this dialog belongs to; null while it is not saved (nothing can be saved as an order then). */
  private orderEvent_(): { _id: string; eventDate?: string } | null {
    const stored = this.stored_()
    return stored?._id ? { _id: stored._id, eventDate: this.event().eventDate } : null
  }

  /** Creates the card's order, or brings the open one up to the card as it is now. Null (and a message) on failure. */
  private async persist(card: SupplierOrderCard): Promise<PurchaseOrder | null> {
    const event = this.orderEvent_()
    if (!event || !card.supplierId) return null
    const withPrices = this.canMove_()
    const existing = this.savedOrders_().get(card.supplierId) ?? null
    const fresh = orderFromCard(card, event, withPrices)
    try {
      return await this.saving.withSaving(() =>
        existing
          ? this.orderData_.updateOrder({
              ...existing,
              supplierName: fresh.supplierName,
              lines: fresh.lines,
              ...(withPrices ? { expectedTotal: fresh.expectedTotal } : {})
            })
          : this.orderData_.addOrder(fresh)
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
      return null
    }
  }

  /** Marks the order sent with the lines of the card as they are now. */
  private async markSent(order: PurchaseOrder, card: SupplierOrderCard, via: PurchaseOrder['sentVia']): Promise<void> {
    try {
      const { sentVia: _previous, ...rest } = order
      await this.saving.withSaving(() =>
        this.orderData_.updateOrder({
          ...rest,
          status: 'sent',
          sentAt: Date.now(),
          ...(via ? { sentVia: via } : {}),
          sentLines: orderLinesFromCard(card, false).map(snapshotLine),
          sendCount: order.sendCount + 1
        })
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
    }
  }

  /**
   * Plan 845: a saved event's order is saved first (a failed save sends nothing), then sent, then marked sent when it went
   * out by WhatsApp or the share sheet. A copy never marks it sent. An unsaved event sends as before, with nothing saved.
   */
  private async deliver(card: SupplierOrderCard, message: string): Promise<void> {
    if (this.isSaving_()) return
    const order = await this.persist(card)
    if (this.orderEvent_() && card.supplierId && !order) return
    const via = await this.dispatch(card, message)
    if (order && via) await this.markSent(order, card, via)
  }

  /** WhatsApp number → wa.me chat; no number → share sheet; no share → copy; bad number → copy and say so. */
  private async dispatch(card: SupplierOrderCard, message: string): Promise<'whatsapp' | 'share' | null> {
    const phone = toWhatsAppPhone(card.phone)
    if (phone) {
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
      return 'whatsapp'
    }
    if (card.phone) {
      await this.copy(message, 'supplier_orders_invalid_phone', true)
      return null
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
        return 'share'
      } catch (err) {
        // The chef closing the share sheet is not an error.
        if ((err as DOMException | undefined)?.name !== 'AbortError') await this.copy(message)
        return null
      }
    }
    await this.copy(message)
    return null
  }

  private async copy(text: string, msgKey = 'supplier_orders_copied', warn = false): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      this.manualCopy_.set(text)
      return
    }
    this.manualCopy_.set(null)
    const msg = this.t_(msgKey)
    if (warn) this.userMsg_.onSetWarningMsg(msg)
    else this.userMsg_.onSetSuccessMsg(msg)
  }
}
