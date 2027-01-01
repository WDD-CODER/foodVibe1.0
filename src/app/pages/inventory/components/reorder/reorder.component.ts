import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { SupplierPickerComponent } from 'src/app/shared/supplier-picker/supplier-picker.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { formatMoney, formatQty } from 'src/app/core/engine/rounding'
import { parFor, type ParDay } from 'src/app/core/utils/par-level.util'
import {
  buildReorderMessage,
  buildReorderSuggestions,
  cardTotal,
  itemFor,
  packLabel,
  reorderOrderLines,
  type ReorderItem,
  type ReorderLine
} from 'src/app/core/utils/reorder-suggestions.util'
import { sentAtLabel, sentLinesOf } from 'src/app/core/utils/purchase-orders.util'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { isoFromCountedAt } from 'src/app/core/utils/stock-count.util'
import { formatDate, toWhatsAppPhone, unitLabel } from 'src/app/core/utils/supplier-orders.util'
import {
  checkMinimum,
  planSchedule,
  weekdayOf,
  type MinimumCheck,
  type PlanSchedule
} from 'src/app/core/utils/supplier-schedule.util'
import { onLiveChange } from '@services/base-entity-data.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { ProductDataService } from '@services/product-data.service'
import { RecipeDataService } from '@services/recipe-data.service'
import { DishDataService } from '@services/dish-data.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { PurchaseOrderDataService } from '@services/purchase-order-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import type { NewPurchaseOrder, PurchaseOrder, PurchaseOrderSentVia } from '@models/purchase-order.model'
import { remainingByLine } from '@schemas/receiving/receiving-input.schema'
import { ReceivingService } from 'src/app/pages/receiving/receiving.service'
import { StockCountService } from '../../services/stock-count.service'

type LoadState = 'loading' | 'ready' | 'orders-failed'
type StockState = 'loading' | 'ready' | 'failed'

const DAY_KEYS = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']

/** One supplier's card: its lines as the chef sees them now, with the schedule and the minimum check. */
export interface ReorderCard {
  /** null = the «no supplier» group: it can be copied, never saved or sent. */
  supplierId: string | null
  name: string
  phone: string | null
  items: ReorderItem[]
  /** At least one line still has a quantity above 0. */
  hasLines: boolean
  total: number
  partial: boolean
  nextText: string
  minimum: MinimumCheck
  minimumText: string
  schedule: PlanSchedule | null
}

/** Plan 1037: one order made here that is still on the way. */
interface OnTheWayRow {
  id: string
  supplierName: string
  sentText: string
  /** Part of it has arrived already. */
  partly: boolean
}

/** Plan 860: «הזמנה לפי המלאי» — per supplier, what to order so the shelf reaches its par (par − on hand − on order). */
@Component({
  selector: 'app-reorder',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent,
    SupplierPickerComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './reorder.component.html',
  styleUrl: './reorder.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ReorderComponent implements OnInit {
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly productData_ = inject(ProductDataService)
  private readonly recipeData_ = inject(RecipeDataService)
  private readonly dishData_ = inject(DishDataService)
  private readonly stock_ = inject(StockCountService)
  private readonly orders_ = inject(PurchaseOrderDataService)
  private readonly receiving_ = inject(ReceivingService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly logging_ = inject(LoggingService)
  private readonly router_ = inject(Router)
  private readonly saving = useSavingState()

  protected readonly t_ = (key: string): string => this.translation_.translate(key)
  protected readonly isSaving_ = this.saving.isSaving_
  /** The clock the schedule and the stale marks count from (a test sets it). */
  protected readonly now_ = signal(new Date())
  protected readonly ordersState_ = signal<LoadState>('loading')
  protected readonly stockState_ = signal<StockState>('loading')
  private readonly onHand_ = signal<OnHandRow[]>([])
  /** What each partly received order still expects, per line, from its saved receipts. */
  private readonly remaining_ = signal<ReadonlyMap<string, readonly number[]>>(new Map())
  /** Plan 1050: the partly received orders as text; it changes when one of them moves. */
  private readonly partlyKey_ = computed(() =>
    this.partly_()
      .map((o) => `${o._id}:${o.updatedAt}`)
      .sort()
      .join('|')
  )
  /** The `partlyKey_` that `remaining_` was read for; null after a failed read. */
  private remainingFor_: string | null = null
  private remainingAsk_ = 0
  private stockAsk_ = 0
  /** The stock changed while it was still loading: read it once more when it is ready. */
  private stockLater_ = false
  /** The chef's own quantities by product (base unit); kept only while the screen is open. */
  private readonly edits_ = signal<Readonly<Record<string, number>>>({})
  /** The chef's own supplier pick by product; lasts for this visit only. */
  private readonly picks_ = signal<Readonly<Record<string, string>>>({})
  /** Cards whose text was copied (not sent): they offer «סימון כנשלחה». */
  protected readonly copied_ = signal<ReadonlySet<string>>(new Set())
  /** The message the browser refused to copy, shown for a manual copy. */
  protected readonly manualCopy_ = signal<string | null>(null)

  /** Money (estimates, totals, the minimum gap) only for a role that passes the same check as the event sheet. */
  protected readonly canMoney_ = computed(() => this.permission_.can('editMoney', { type: 'menuEvents' }))

  private readonly day_ = computed(() => this.now_().getDay() as ParDay)
  private readonly supplierIds_ = computed(() => new Set(this.kitchen_.suppliers_().map((s) => s._id)))
  protected readonly hasPar_ = computed(() =>
    this.kitchen_
      .products_()
      .some((p) => parFor(p.par, 'all') > 0 || ([0, 1, 2, 3, 4, 5, 6] as const).some((d) => parFor(p.par, d) > 0))
  )

  private readonly suggestions_ = computed(() =>
    buildReorderSuggestions(
      this.kitchen_.products_(),
      this.onHand_(),
      this.orders_.allOrders_(),
      this.day_(),
      this.now_().getTime(),
      this.supplierIds_(),
      this.remaining_()
    )
  )
  protected readonly covered_ = computed(() => this.suggestions_().covered)
  protected readonly coveredCount_ = computed(() => this.covered_().length)

  private readonly items_ = computed<ReorderItem[]>(() => {
    const edits = this.edits_()
    const picks = this.picks_()
    return this.suggestions_().lines.map((line) => {
      const picked = picks[line.productId]
      const supplierId = picked && line.sources.some((s) => s.supplierId === picked) ? picked : line.supplierId
      return itemFor(line, supplierId, edits[line.productId] ?? null)
    })
  })

  protected readonly cards_ = computed<ReorderCard[]>(() => {
    const now = this.now_()
    const suppliers = this.kitchen_.suppliersById_()
    const groups = new Map<string | null, ReorderItem[]>()
    for (const item of this.items_()) groups.set(item.supplierId, [...(groups.get(item.supplierId) ?? []), item])
    const cards: ReorderCard[] = []
    for (const [supplierId, items] of groups) {
      const supplier = supplierId ? suppliers.get(supplierId) : undefined
      if (supplierId && !supplier) continue
      const { total, partial } = cardTotal(items)
      const schedule = supplier ? planSchedule(supplier, undefined, now) : null
      const minimum: MinimumCheck = supplier ? checkMinimum(supplier, total, partial) : { kind: 'ok' }
      const min = supplier ? formatMoney(supplier.minOrderMov) : ''
      cards.push({
        supplierId,
        name: supplier?.nameHebrew ?? this.t_('no_supplier'),
        phone: supplier ? this.phoneOf(supplier.phone, supplier.phone2) : null,
        items,
        hasLines: items.some((i) => i.qty > 0),
        total,
        partial,
        nextText:
          schedule && schedule.kind !== 'none'
            ? this.t_('reorder_next_delivery_for').replace('{when}', this.whenText(schedule.nextDelivery))
            : '',
        minimum,
        minimumText:
          minimum.kind === 'below'
            ? this.t_('supplier_terms_below_min').replace('{min}', min).replace('{gap}', formatMoney(minimum.gap))
            : minimum.kind === 'unknown'
              ? this.t_('supplier_terms_min_unknown').replace('{min}', min)
              : '',
        schedule
      })
    }
    return cards.sort((a, b) =>
      a.supplierId === null ? 1 : b.supplierId === null ? -1 : a.name.localeCompare(b.name, 'he')
    )
  })

  /** Plan 1037: the sent orders made here that have not fully arrived, the oldest first; no date = last. */
  protected readonly onTheWay_ = computed<OnTheWayRow[]>(() => {
    const suppliers = this.kitchen_.suppliersById_()
    return this.orders_
      .allOrders_()
      .filter((o) => o.source === 'stock' && (o.status === 'sent' || o.status === 'partially_received'))
      .sort((a, b) => (a.sentAt ?? Infinity) - (b.sentAt ?? Infinity) || 0)
      .map((o) => ({
        id: o._id,
        supplierName: suppliers.get(o.supplierId)?.nameHebrew ?? this.t_('supplier_unknown'),
        sentText: o.sentAt ? this.t_('purchase_order_sent_at').replace('{date}', sentAtLabel(o.sentAt)) : '',
        partly: o.status === 'partially_received'
      }))
  })

  constructor() {
    // An effect, so it runs after the live order list itself was read again.
    effect(() => {
      this.partlyKey_()
      if (this.ordersState_() === 'ready') untracked(() => void this.refreshRemaining_())
    })
    onLiveChange(['goodsReceipts', 'stockCounts', 'wasteEntries'], () => {
      void this.refreshStock_()
      if (this.ordersState_() === 'ready') void this.refreshRemaining_()
    })
  }

  ngOnInit(): void {
    void this.load()
  }

  protected async load(): Promise<void> {
    this.ordersState_.set('loading')
    void this.loadStock()
    const [, catalogOk] = await Promise.all([
      this.orders_.load(),
      this.loadCatalog_().then(
        () => true,
        () => false
      )
    ])
    const receiptsOk = this.orders_.loadFailed_() || !catalogOk ? false : await this.loadRemaining_()
    this.ordersState_.set(this.orders_.loadFailed_() || !catalogOk || !receiptsOk ? 'orders-failed' : 'ready')
  }

  private partly_(): PurchaseOrder[] {
    return this.orders_.allOrders_().filter((o) => o.status === 'partially_received')
  }

  /** Plan 1050: reads the receipts again only when a partly received order moved since they were read. */
  private async refreshRemaining_(): Promise<void> {
    if (this.partlyKey_() !== this.remainingFor_) await this.loadRemaining_(true)
  }

  /**
   * Plan 935 (F-072, R-D21): the part of a half-delivered order that has already arrived is stock, so it is not
   * on order. Reads the receipts of each partly received order once per load; false when any read fails. A `quiet` read
   * (plan 1050) keeps the last amounts when it fails; only the newest answer is used.
   */
  private async loadRemaining_(quiet = false): Promise<boolean> {
    const partly = this.partly_()
    const ask = ++this.remainingAsk_
    this.remainingFor_ = this.partlyKey_()
    try {
      const rows = await Promise.all(
        partly.map(async (o) => {
          const { receipts } = await this.receiving_.loadReceipts(o._id)
          return [o._id, remainingByLine(o.lines, receipts)] as const
        })
      )
      if (ask === this.remainingAsk_) this.remaining_.set(new Map(rows))
      return true
    } catch (err) {
      if (ask === this.remainingAsk_) {
        this.remainingFor_ = null
        if (!quiet) this.remaining_.set(new Map())
      }
      this.logging_.warn('reorder: receipts did not load', { error: String(err) })
      return false
    }
  }

  /** Plan 896: the page loads the catalog itself (its route no longer blocks); a failed earlier load is tried again. */
  private async loadCatalog_(): Promise<void> {
    const services = [this.productData_, this.recipeData_, this.dishData_]
    await Promise.all(services.map((s) => (s.loadFailed_() ? s.retryLoad() : s.ensureLoaded())))
    if (services.some((s) => s.loadFailed_())) throw new Error('catalog load failed')
  }

  /** A refused (403) or failed read leaves the cards without suggestions and a retry. */
  protected async loadStock(): Promise<void> {
    const ask = ++this.stockAsk_
    this.stockLater_ = false
    this.stockState_.set('loading')
    try {
      const rows = await this.stock_.loadOnHand()
      if (ask !== this.stockAsk_) return
      this.onHand_.set(rows)
      this.stockState_.set('ready')
      if (this.stockLater_) void this.refreshStock_()
    } catch (err) {
      if (ask !== this.stockAsk_) return
      this.onHand_.set([])
      this.stockState_.set('failed')
      this.logging_.warn('reorder: stock counts did not load', { error: String(err) })
    }
  }

  /** Plan 1050: another window changed the stock: read it again with no loader; a failure keeps the last amounts. */
  private async refreshStock_(): Promise<void> {
    if (this.stockState_() === 'loading') this.stockLater_ = true
    if (this.stockState_() !== 'ready') return
    const ask = ++this.stockAsk_
    try {
      const rows = await this.stock_.loadOnHand()
      if (ask === this.stockAsk_) this.onHand_.set(rows)
    } catch (err) {
      this.logging_.warn('reorder: stock counts did not refresh', { error: String(err) })
    }
  }

  protected goToPar(): void {
    void this.router_.navigate(['/inventory/par'])
  }

  // ----- line editing -----
  protected editQty(line: ReorderLine, raw: string): void {
    const text = raw.trim().replace(',', '.')
    const qty = text === '' ? 0 : Number(text)
    if (!Number.isFinite(qty) || qty < 0) return
    this.edits_.update((e) => ({ ...e, [line.productId]: qty }))
  }

  protected pickSupplier(line: ReorderLine, supplierId: string | null): void {
    this.picks_.update((p) => {
      const next = { ...p }
      if (supplierId) next[line.productId] = supplierId
      else delete next[line.productId]
      return next
    })
    // A new supplier has its own packs: the suggestion is worked out again for it.
    this.resetQty(line)
  }

  /** Drops the chef's own number, so the line shows the suggestion again. */
  protected resetQty(line: ReorderLine, box?: HTMLInputElement): void {
    this.edits_.update((e) => {
      const next = { ...e }
      delete next[line.productId]
      return next
    })
    // An emptied box keeps its text when the suggestion is also 0: the binding sees no change.
    const item = this.items_().find((i) => i.line.productId === line.productId)
    if (box && item) box.value = String(item.qty)
  }

  protected productOf(line: ReorderLine) {
    return this.kitchen_.productsById_().get(line.productId) ?? null
  }

  // ----- texts -----
  protected qtyText(qty: number, unit: string): string {
    const v = formatQty(qty, unit)
    return `${v.qty} ${unitLabel(v.unit, this.t_)}`
  }

  protected unitText(unit: string): string {
    return unitLabel(unit, this.t_)
  }

  protected packText(item: ReorderItem): string {
    return packLabel(item.pack, this.t_)
  }

  protected staleText(line: ReorderLine): string {
    return this.t_('reorder_stale_hint').replace('{n}', String(line.staleDays ?? 0))
  }

  protected coveredText(): string {
    const n = this.coveredCount_()
    return n === 1 ? this.t_('reorder_covered_one') : this.t_('reorder_covered').replace('{n}', String(n))
  }

  protected money(n: number): string {
    return formatMoney(n)
  }

  protected noLinesWhy(card: ReorderCard): string | null {
    return card.hasLines ? null : this.t_('reorder_no_lines')
  }

  private whenText(iso: string): string {
    const day = DAY_KEYS[weekdayOf(iso)]
    return (day ? this.t_('supplier_terms_day').replace('{d}', this.t_(day)) + ' ' : '') + formatDate(iso)
  }

  private phoneOf(...phones: (string | undefined)[]): string | null {
    const numbers = phones.map((p) => (p ?? '').trim()).filter((p) => p !== '')
    return numbers.find((p) => toWhatsAppPhone(p) !== null) ?? numbers[0] ?? null
  }

  private messageOf(card: ReorderCard): string {
    return buildReorderMessage(card.name, isoFromCountedAt(this.now_().getTime()), card.items, this.t_)
  }

  // ----- actions -----
  protected async copyCard(card: ReorderCard): Promise<void> {
    await this.copy(this.messageOf(card))
    if (card.supplierId) this.copied_.update((s) => new Set(s).add(card.supplierId as string))
  }

  protected async saveDraft(card: ReorderCard): Promise<void> {
    if (!card.supplierId || !card.hasLines) return
    if (await this.saveOrder(card)) this.userMsg_.onSetSuccessMsg(this.t_('purchase_order_saved'))
  }

  /** The chef sent it another way (a copy): mark the saved order sent, with no channel. */
  protected async markAsSent(card: ReorderCard): Promise<void> {
    if (!card.supplierId || !card.hasLines) return
    await this.saveOrder(card, { via: null })
  }

  /** WhatsApp number → saved first, then the chat opens; no number → share sheet; no share → copy. */
  protected async send(card: ReorderCard): Promise<void> {
    if (!card.supplierId || !card.hasLines || this.isSaving_()) return
    const message = this.messageOf(card)
    const phone = toWhatsAppPhone(card.phone)
    if (phone) {
      if (!(await this.saveOrder(card, { via: 'whatsapp' }))) return
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
      return
    }
    if (!(await this.saveOrder(card))) return
    if (card.phone) {
      await this.copy(message, 'supplier_orders_invalid_phone', true)
    } else if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: message })
      } catch (err) {
        if ((err as DOMException | undefined)?.name !== 'AbortError') await this.copy(message)
        return
      }
      await this.saveOrder(card, { via: 'share' })
    } else {
      await this.copy(message)
    }
    if (card.supplierId) this.copied_.update((s) => new Set(s).add(card.supplierId as string))
  }

  /**
   * Creates the supplier's stock order, or brings its open stock draft up to date; with `sent` also marks it sent.
   * Returns the stored order, or null after showing «השמירה נכשלה».
   */
  private async saveOrder(
    card: ReorderCard,
    sent?: { via: PurchaseOrderSentVia | null }
  ): Promise<PurchaseOrder | null> {
    const supplierId = card.supplierId
    if (!supplierId || this.isSaving_()) return null
    const withPrice = this.canMoney_()
    const lines = reorderOrderLines(card.items, withPrice)
    if (lines.length === 0) return null
    const existing = this.orders_.openStockDraft(supplierId)
    const delivery = card.schedule?.nextDelivery
    const deliveryDate = delivery ? { deliveryDate: delivery } : {}
    const total = withPrice && !card.partial ? { expectedTotal: card.total } : {}
    const sentFields: Partial<PurchaseOrder> = sent
      ? {
          status: 'sent',
          sentAt: Date.now(),
          ...(sent.via ? { sentVia: sent.via } : {}),
          sentLines: sentLinesOf(lines),
          sendCount: (existing?.sendCount ?? 0) + 1
        }
      : {}
    try {
      const saved = await this.saving.withSaving(async () => {
        if (existing && this.permission_.can('edit', { type: 'purchaseOrders', doc: existing })) {
          const { expectedTotal: _total, deliveryDate: _date, ...rest } = existing
          void _total
          void _date
          return this.orders_.update({
            ...rest,
            supplierName: card.name,
            lines,
            ...deliveryDate,
            ...total,
            ...sentFields
          })
        }
        const fresh: NewPurchaseOrder = {
          supplierId,
          supplierName: card.name,
          eventIds: [],
          source: 'stock',
          status: 'draft',
          ...deliveryDate,
          lines,
          ...total,
          sendCount: 0
        }
        return this.orders_.create({ ...fresh, ...sentFields })
      })
      if (sent) this.afterSent(card)
      return saved
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('save_failed'))
      return null
    }
  }

  /** A sent card counts as on order now: its typed quantities go, so the suggestion is read again. */
  private afterSent(card: ReorderCard): void {
    const ids = new Set(card.items.map((i) => i.line.productId))
    this.edits_.update((e) => Object.fromEntries(Object.entries(e).filter(([id]) => !ids.has(id))))
    if (card.supplierId) {
      this.copied_.update((s) => {
        const next = new Set(s)
        next.delete(card.supplierId as string)
        return next
      })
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
