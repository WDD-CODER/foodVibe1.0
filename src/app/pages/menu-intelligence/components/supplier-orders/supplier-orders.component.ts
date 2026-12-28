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
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { PartialCostBadgeComponent } from 'src/app/shared/partial-cost-badge/partial-cost-badge.component'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import type { RawLine } from 'src/app/core/engine/event-plan.types'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import { formatMoney, formatQty } from 'src/app/core/engine/rounding'
import {
  buildAllOrdersMessage,
  buildOrderMessage,
  cardSavings,
  describeOrderLine,
  moveWholeLine,
  toWhatsAppPhone,
  unitLabel,
  undoWholeLine,
  type CheaperElsewhere,
  type OrderHeader,
  type OrderLineView,
  formatDate,
  type SupplierOrderCard
} from 'src/app/core/utils/supplier-orders.util'
import {
  checkMinimum,
  earliestDeadline,
  planSchedule,
  weekdayOf,
  type MinimumCheck,
  type PlanSchedule
} from 'src/app/core/utils/supplier-schedule.util'
import {
  buildOrdersAfterStock,
  nothingToOrder,
  stockTakenByOthers,
  type StockInput,
  type StockOffsetResult,
  type StockTaken
} from 'src/app/core/utils/stock-offset.util'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import { LoggingService } from '@services/logging.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { PRICE_CHOICE_FROM, type MenuEvent } from '@models/menu-event.model'
import type { Product } from '@models/product.model'
import { ShoppingTripComponent } from '../shopping-trip/shopping-trip.component'
import { SupplierPickerComponent } from 'src/app/shared/supplier-picker/supplier-picker.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { BusinessService } from '@services/business.service'
import { UserService } from '@services/user.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { PermissionService } from '@services/permission.service'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import type { PurchaseOrder, PurchaseOrderSentVia } from '@models/purchase-order.model'
import {
  buildUpdateMessage,
  changeText,
  diffOrderLines,
  orderFromCard,
  orderLinesFromCard,
  sentAtLabel,
  sentLinesOf,
  withCardLines,
  type OrderChange
} from 'src/app/core/utils/purchase-orders.util'

/** Plan 855: one address, no spaces (the server checks the same shape). */
const EMAIL_SHAPE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/

/** Plan 845: per card, its saved open order (draft or sent) and what changed since it was sent. */
interface CardOrder {
  order: PurchaseOrder | null
  changes: OrderChange[]
  /** Plan 846: the supplier's newest order that was sent (sent, partially received or received): the one goods are received against. */
  receiving: PurchaseOrder | null
}

/** Plan 847: per card, the supplier's schedule and minimum check (an empty one on the card with no supplier). */
interface CardTerms {
  schedule: PlanSchedule | null
  minimum: MinimumCheck
  nextText: string
  minimumText: string
}

const DAY_KEYS = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']

/**
 * "הזמנות לספקים" (plan 435) — one order card per supplier for a menu, ready to copy or to send to the
 * supplier's WhatsApp. Quantities come from the engine plan. Plan 845: a card of a saved event is saved as a
 * purchase order (draft, or sent on WhatsApp / share) and shows when the event changed after it was sent.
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
  private readonly permission_ = inject(PermissionService)
  private readonly purchaseOrders_ = inject(PurchaseOrderDataService)
  private readonly router_ = inject(Router)
  private readonly stockCounts_ = inject(StockCountService)
  private readonly logging_ = inject(LoggingService)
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
  /** Plan 847: the clock the supplier schedule counts from (a test sets it). */
  protected readonly now_ = signal(new Date())

  /** Plan 854: where the counts request stands ('unavailable' = the role may not read counts). */
  protected readonly stockState_ = signal<'loading' | 'ready' | 'unavailable' | 'failed'>('loading')
  private readonly onHand_ = signal<OnHandRow[]>([])
  /** Plan 854: the sheet switch (off = every line at its full amount); lives while the sheet is open. */
  protected readonly useStock_ = signal(true)
  /** Plan 854: products the chef put back to their full amount. */
  private readonly ignored_ = signal<ReadonlySet<string>>(new Set())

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
  /** Plan 917 (ADR 0038): a staff user is never sent prices; the cards keep items and quantities, never a total. */
  protected readonly hideMoney_ = computed(() => this.permission_.isStaff_())
  protected readonly canSaveMove_ = computed(() => !!this.event()._id && !!this.stored_())
  /** Plan 836: the stored event's id for the shopping sheet; null while the event is not saved. */
  protected readonly shoppingEventId_ = computed(() => this.stored_()?._id ?? null)
  /** Shelf stock that approved events use first: it is not offered to this one. */
  private readonly taken_ = computed(() =>
    stockTakenByOthers(this.onHand_(), [this.event()], this.menuEventData_.allMenuEvents_(), (e) =>
      e._id === this.event()._id ? this.plan_() : this.eventPlan_.planFor(e)
    )
  )
  /** The stock this sheet takes off, with the chef's switches; the self-shopping list reads the same. */
  protected readonly stock_ = computed<StockInput>(() => {
    const onHand = this.onHand_()
    return {
      onHand,
      now: this.now_().getTime(),
      taken: this.taken_(),
      ignored: this.useStock_() ? this.ignored_() : new Set(onHand.map((r) => r.productId))
    }
  })
  /**
   * Plan 854: the orders with the counted stock taken off (the full amounts until the counts arrive). A supplier nobody
   * chose is the cheapest one for what is left to buy.
   */
  protected readonly orders_ = computed(() =>
    buildOrdersAfterStock(
      this.plan_(),
      this.kitchenState_.productsById_(),
      this.kitchenState_.suppliersById_(),
      this.t_,
      this.stock_()
    )
  )
  /** Plan 854: at least one line has a count row: the sheet switch shows. */
  protected readonly hasStockLines_ = computed(() => this.orders_().products.size > 0)
  /** Plan 854: per card, whether every line is covered by stock. */
  protected readonly cardCovered_ = computed(() => this.orders_().cards.map((c) => nothingToOrder(c)))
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
  /** Plan 847: per card, the supplier's next delivery and minimum-order check. */
  protected readonly cardTerms_ = computed<CardTerms[]>(() => {
    const now = this.now_()
    const eventDate = this.event().eventDate
    return this.orders_().cards.map((card) => {
      const supplier = card.supplierId ? this.kitchenState_.suppliersById_().get(card.supplierId) : undefined
      if (!supplier) {
        return { schedule: null, minimum: { kind: 'ok' }, nextText: '', minimumText: '' }
      }
      const schedule = planSchedule(supplier, eventDate, now)
      const minimum = checkMinimum(supplier, card.total, card.partial)
      const nextText =
        schedule.kind === 'none'
          ? ''
          : this.t_('supplier_terms_next_delivery').replace('{when}', this.whenText(schedule.nextDelivery))
      const min = formatMoney(supplier.minOrderMov)
      // Plan 1028: the minimum is an amount, so a user whose prices are hidden gets no line about it.
      const minimumText = this.hideMoney_()
        ? ''
        : minimum.kind === 'below'
          ? this.t_('supplier_terms_below_min').replace('{min}', min).replace('{gap}', formatMoney(minimum.gap))
          : minimum.kind === 'unknown'
            ? this.t_('supplier_terms_min_unknown').replace('{min}', min)
            : ''
      return { schedule, minimum, nextText, minimumText }
    })
  })
  /** Plan 847: the strip above the cards: the nearest order deadline and how many suppliers are already too late. */
  protected readonly termsSummary_ = computed(() => {
    const cards = this.orders_().cards
    const terms = this.cardTerms_()
    const withSchedule = terms.filter((x) => x.schedule && x.schedule.kind !== 'none')
    if (withSchedule.length === 0) return { next: '', late: '' }
    const best = earliestDeadline(terms.map((x, i) => ({ item: cards[i], schedule: x.schedule })))
    const lateCount = withSchedule.filter((x) => x.schedule?.kind === 'late').length
    return {
      next: best
        ? this.t_('supplier_terms_summary_next')
            .replace('{supplier}', best.item.name)
            .replace('{when}', this.whenText(best.orderBy))
        : '',
      late: lateCount > 0 ? this.t_('supplier_terms_summary_late').replace('{n}', String(lateCount)) : ''
    }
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

  /** Plan 845: the open (draft or sent) orders of this saved event, newest first; none while the read failed. */
  private readonly eventOrders_ = computed(() => {
    const id = this.stored_()?._id
    if (!id || this.purchaseOrders_.loadState_() !== 'ready') return []
    return this.purchaseOrders_.ordersForEvent(id).filter((o) => o.status === 'draft' || o.status === 'sent')
  })
  /** Plan 846: the sent orders of this saved event (sent, partially received, received), newest first. */
  private readonly sentOrders_ = computed(() => {
    const id = this.stored_()?._id
    if (!id || this.purchaseOrders_.loadState_() !== 'ready') return []
    return this.purchaseOrders_
      .ordersForEvent(id)
      .filter((o) => o.status === 'sent' || o.status === 'partially_received' || o.status === 'received')
  })
  /** Plan 845: per card, its saved order and, for a sent one, what changed since it was sent (quantities only). */
  protected readonly cardOrders_ = computed<CardOrder[]>(() => {
    const orders = this.eventOrders_()
    const sentOrders = this.sentOrders_()
    return this.orders_().cards.map((card) => {
      const order = (card.supplierId && orders.find((o) => o.supplierId === card.supplierId)) || null
      const receiving = (card.supplierId && sentOrders.find((o) => o.supplierId === card.supplierId)) || null
      const changes =
        order?.status === 'sent' && order.sentLines ? diffOrderLines(order.sentLines, orderLinesFromCard(card)) : []
      return { order, changes, receiving }
    })
  })
  /** Plan 845: sent orders whose supplier has no card any more (the event no longer needs anything from him). */
  protected readonly noLongerNeeded_ = computed(() => {
    const onCards = new Set(this.orders_().cards.map((c) => c.supplierId))
    const seen = new Set<string>()
    return this.sentOrders_().filter((o) => {
      if (o.status === 'received' || onCards.has(o.supplierId) || seen.has(o.supplierId)) return false
      seen.add(o.supplierId)
      return true
    })
  })

  constructor() {
    // Plan 845: read the saved orders each time the dialog opens; a failed read leaves the cards without a status.
    void this.purchaseOrders_.load()
    void this.loadStock()
    effect(() => {
      const el = this.manualEl_()?.nativeElement
      if (!el) return
      el.focus()
      el.select()
    })
  }

  // 6. METHODS
  /** Plan 854: one read of the counts; a refused or failed read leaves the full order and no toast. */
  private async loadStock(): Promise<void> {
    try {
      this.onHand_.set(await this.stockCounts_.loadOnHand())
      this.stockState_.set('ready')
    } catch (err) {
      if ((err as { status?: number } | null)?.status === 403) {
        this.stockState_.set('unavailable')
        return
      }
      this.stockState_.set('failed')
      this.logging_.warn('supplier orders: stock counts did not load', { error: String(err) })
    }
  }

  /** Plan 854: what the offset did to one line (null = untouched). */
  protected stockOf(cardIndex: number, lineIndex: number): StockOffsetResult | null {
    return this.orders_().lines[cardIndex]?.[lineIndex] ?? null
  }

  private qtyText(n: number, unit: string): string {
    const q = formatQty(n, unit)
    return `${q.qty} ${unitLabel(q.unit, this.t_)}`
  }

  /** The stock approved events use first, and which events. */
  protected takenText(taken: StockTaken, line: RawLine): string {
    return this.t_('stock_offset_taken')
      .replace('{qty}', this.qtyText(taken.qty, line.unit))
      .replace('{events}', taken.events.join(', '))
  }

  protected stockLineText(r: StockOffsetResult, line: RawLine): string {
    const part = (n: number): string => this.qtyText(n, line.unit)
    return this.t_('stock_offset_line')
      .replace('{need}', part(r.needed))
      .replace('{have}', part(r.inStock))
      .replace('{order}', part(r.toOrder))
  }

  protected staleText(r: StockOffsetResult): string {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(r.countedAt))
    return this.t_('stock_offset_stale_since').replace('{date}', formatDate(day))
  }

  protected isIgnored(line: RawLine): boolean {
    return !!line.productId && this.ignored_().has(line.productId)
  }

  protected toggleIgnore(line: RawLine): void {
    const id = line.productId
    if (!id) return
    this.ignored_.update((set) => {
      const next = new Set(set)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  protected toggleStock(): void {
    this.useStock_.update((on) => !on)
  }

  protected view(line: RawLine): OrderLineView {
    return describeOrderLine(line, this.t_)
  }

  /** Plan 847: "יום {letter} dd.mm.yyyy". */
  private whenText(iso: string): string {
    const day = DAY_KEYS[weekdayOf(iso)]
    return (day ? this.t_('supplier_terms_day').replace('{d}', this.t_(day)) + ' ' : '') + formatDate(iso)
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
    const products = this.kitchenState_.productsById_()
    await this.saveMoves(moveWholeLine(this.stored_()?.supplierMoves, line, hint.supplierId, products))
  }

  /** Undo a move: the item goes back to the supplier its recipes use. */
  protected async undoMove(line: RawLine): Promise<void> {
    if (!line.productId || !line.movedFrom) return
    await this.saveMoves(undoWholeLine(this.stored_()?.supplierMoves, line, this.kitchenState_.productsById_()))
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

  /** WhatsApp number → wa.me chat; no number → share sheet; no share → copy; bad number → copy and say so. */
  protected async send(card: SupplierOrderCard): Promise<void> {
    await this.dispatch(card, buildOrderMessage(this.header_(), card, this.t_))
  }

  /** Plan 845: send a changed order again as an update (same path as a normal send). */
  protected async sendUpdate(card: SupplierOrderCard, changes: readonly OrderChange[]): Promise<void> {
    await this.dispatch(card, buildUpdateMessage(this.header_(), card, changes, this.t_))
  }

  /** Plan 855: the supplier's saved email when it is a usable address; the button shows only then. */
  protected emailOf(card: SupplierOrderCard): string | null {
    const email = card.supplierId ? this.kitchenState_.suppliersById_().get(card.supplierId)?.email?.trim() : ''
    return email && EMAIL_SHAPE.test(email) ? email : null
  }

  /**
   * Plan 855: save the card as the event's order first, then let the server mail it to the supplier's saved address.
   * Only a send that went out marks the order sent (the server does it); every other outcome leaves it as it was.
   */
  protected async sendEmail(card: SupplierOrderCard, changes: readonly OrderChange[] = []): Promise<void> {
    if (!this.canSaveMove_() || !card.supplierId || this.isSaving_()) return
    const order = await this.saveOrder(card)
    if (!order) return
    const update = changes.length > 0
    const result = await this.saving.withSaving(() =>
      this.purchaseOrders_.emailOrder(
        order._id,
        update ? { update, changes: changes.map((c) => this.changeLine(c)) } : {}
      )
    )
    if (result.kind === 'sent') {
      this.userMsg_.onSetSuccessMsg(this.t_('purchase_order_email_sent').replace('{email}', result.sentTo))
    } else if (result.kind === 'not_configured') {
      this.userMsg_.onSetWarningMsg(this.t_('purchase_order_email_not_configured'))
    } else {
      this.userMsg_.onSetErrorMsg(this.t_('purchase_order_email_failed'))
    }
  }

  /** Plan 845: save the card as this event's order for its supplier (a draft, or the open order brought up to date). */
  protected async saveAsOrder(card: SupplierOrderCard): Promise<void> {
    if (!this.canSaveMove_() || !card.supplierId) return
    if (await this.saveOrder(card)) this.userMsg_.onSetSuccessMsg(this.t_('purchase_order_saved'))
  }

  /** Plan 845: the chef sent it another way (a copy): mark the saved order sent, with no channel. */
  protected async markAsSent(card: SupplierOrderCard): Promise<void> {
    if (!this.canSaveMove_() || !card.supplierId) return
    await this.saveOrder(card, { via: null })
  }

  protected saveOrderWhy(): string | null {
    return this.canSaveMove_() ? null : this.t_('purchase_order_save_first')
  }

  protected orderStatusKey(order: PurchaseOrder): string {
    return `purchase_order_status_${order.status}`
  }

  /** Plan 846: goods can be received against a sent or partially received order. */
  protected canReceive(order: PurchaseOrder | null): boolean {
    return order?.status === 'sent' || order?.status === 'partially_received'
  }

  /** Plan 846: the chip of an order that already took a delivery. */
  protected receivedChipKey(order: PurchaseOrder | null): string | null {
    if (order?.status === 'partially_received') return 'receiving_status_partial'
    if (order?.status === 'received') return 'receiving_status_received'
    return null
  }

  /** Plan 846: closes the dialog and opens the receiving page of the order. */
  protected openReceiving(order: PurchaseOrder): void {
    this.close.emit()
    void this.router_.navigate(['/receiving', order._id])
  }

  protected sentAtText(order: PurchaseOrder): string {
    return order.sentAt ? this.t_('purchase_order_sent_at').replace('{date}', sentAtLabel(order.sentAt)) : ''
  }

  protected changeLine(change: OrderChange): string {
    return changeText(change, this.t_)
  }

  protected noLongerNeededText(order: PurchaseOrder): string {
    return this.t_('purchase_order_no_longer_needed').replace('{supplier}', order.supplierName)
  }

  /**
   * Plan 845: a card of a saved event is saved before it leaves — WhatsApp opens only after the save (which marks the
   * order sent); the share sheet marks it sent once it was shared; a copy never marks it. A failed save sends nothing.
   */
  private async dispatch(card: SupplierOrderCard, message: string): Promise<void> {
    const saves = !!card.supplierId && this.canSaveMove_()
    if (saves && this.isSaving_()) return
    const phone = toWhatsAppPhone(card.phone)
    if (phone) {
      if (saves && !(await this.saveOrder(card, { via: 'whatsapp' }))) return
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
      return
    }
    if (saves && !(await this.saveOrder(card))) return
    if (card.phone) {
      await this.copy(message, 'supplier_orders_invalid_phone', true)
    } else if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
      } catch (err) {
        // The chef closing the share sheet is not an error.
        if ((err as DOMException | undefined)?.name !== 'AbortError') await this.copy(message)
        return
      }
      if (saves) await this.saveOrder(card, { via: 'share' })
    } else {
      await this.copy(message)
    }
  }

  /** This card's saved open order, if any. */
  private orderOf(card: SupplierOrderCard): PurchaseOrder | null {
    return this.cardOrders_()[this.orders_().cards.indexOf(card)]?.order ?? null
  }

  /**
   * Creates or updates the card's open order with the lines as they are now; with `sent`, also marks it sent (time,
   * channel, the lines as sent, one more send). Returns the stored order, or null after showing «השמירה נכשלה».
   */
  private async saveOrder(
    card: SupplierOrderCard,
    sent?: { via: PurchaseOrderSentVia | null }
  ): Promise<PurchaseOrder | null> {
    const stored = this.stored_()
    if (!stored?._id || !card.supplierId || this.isSaving_()) return null
    const existing = this.orderOf(card)
    const sentFields: Partial<PurchaseOrder> = sent
      ? {
          status: 'sent',
          sentAt: Date.now(),
          ...(sent.via ? { sentVia: sent.via } : {}),
          sentLines: sentLinesOf(orderLinesFromCard(card)),
          sendCount: (existing?.sendCount ?? 0) + 1
        }
      : {}
    try {
      return await this.saving.withSaving(async () => {
        if (existing && this.permission_.can('edit', { type: 'purchaseOrders', doc: existing })) {
          return this.purchaseOrders_.update({ ...withCardLines(existing, card), ...sentFields })
        }
        const fresh = orderFromCard(card, { _id: stored._id, eventDate: stored.eventDate })
        if (!fresh) throw new Error('purchase order has no line')
        // Staff cannot change an order someone else saved: a new one carries its status and send history on.
        const history: Partial<PurchaseOrder> = existing
          ? {
              status: existing.status,
              sendCount: existing.sendCount,
              ...(existing.sentAt ? { sentAt: existing.sentAt } : {}),
              ...(existing.sentVia ? { sentVia: existing.sentVia } : {}),
              ...(existing.sentLines ? { sentLines: existing.sentLines } : {})
            }
          : {}
        return this.purchaseOrders_.create({ ...fresh, ...history, ...sentFields })
      })
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
      return null
    }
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
