import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { ActivatedRoute, Router, RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { map } from 'rxjs'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import {
  changedSinceSent,
  mergePrep,
  mergePurchases,
  snapshotLines,
  type EventShare,
  type MergedCard,
  type MergedEntry,
  type MergedLine,
  type MergedPrepLine
} from 'src/app/core/engine/merged-plan'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { isActiveStage } from 'src/app/core/utils/event-stage-ui.util'
import { isIsoDate } from '../events-calendar/event-calendar.util'
import {
  buildOrderMessage,
  describeOrderLine,
  toWhatsAppPhone,
  type OrderHeader
} from 'src/app/core/utils/supplier-orders.util'
import { cleanFloat, formatMoney, formatQty } from 'src/app/core/engine/rounding'
import { useSavingState } from 'src/app/core/utils/saving-state.util'
import { stockTakenByOthers } from 'src/app/core/utils/stock-offset.util'
import type { MenuEvent } from '@models/menu-event.model'
import type { ProductionUnit } from '@models/production-unit.model'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { ProductionUnitDataService } from '@services/production-unit-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { UserService } from '@services/user.service'
import { PermissionService } from '@services/permission.service'
import { StockCountService } from 'src/app/pages/inventory/services/stock-count.service'
import { LoggingService } from '@services/logging.service'
import type { OnHandRow } from '@schemas/stock/stock-count-input.schema'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'

export type UnitTab = 'purchase' | 'prep'

interface CardView {
  card: MergedCard
  /** The first line is the card's own order text; the rows are what the card shows. */
  rows: {
    line: MergedLine
    qty: string
    unit: string
    purchase: string
    split: string
    /** Plan 940: the line price; null for staff or when the price is unknown. */
    price: string | null
    covered: boolean
    /** Stock that approved events outside the unit use first; null when none. */
    taken: string | null
  }[]
  /** Plan 940: the card total for a money role ('≥' first when a line has no price); null for staff. */
  total: string | null
  changed: boolean
  diffs: { name: string; text: string }[]
  sentAt: number | null
}

interface StationGroup {
  station: string
  rows: { line: MergedPrepLine; qty: string; unit: string; split: string }[]
}

const NO_STATION = ''

/**
 * Plan 850: events bought and prepped together. `/production-units` lists the saved units and makes a new one
 * `/production-units/:id` shows one unit's merged purchase list (one card per supplier) and merged prep list, each
 * line with the split per event. Quantities only: no price anywhere.
 */
@Component({
  selector: 'app-production-units-page',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    TooltipDirective,
    DisabledWhyDirective,
    DateFieldComponent,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent
  ],
  templateUrl: './production-units.page.html',
  styleUrl: './production-units.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductionUnitsPage {
  private readonly route_ = inject(ActivatedRoute)
  private readonly router_ = inject(Router)
  private readonly units_ = inject(ProductionUnitDataService)
  private readonly events_ = inject(MenuEventDataService)
  private readonly eventPlan_ = inject(EventPlanService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly business_ = inject(BusinessService)
  private readonly user_ = inject(UserService)
  private readonly stockCounts_ = inject(StockCountService)
  private readonly logging_ = inject(LoggingService)
  private readonly permission_ = inject(PermissionService)
  /** Plan 940: money (line prices and totals) only for a money role. */
  protected readonly showMoney_ = computed(() => this.permission_.can('editMoney', { type: 'menuEvents' }))
  /** Plan 854: the counted stock; empty until it arrives, or when it is refused or fails (the full list shows). */
  private readonly onHand_ = signal<readonly OnHandRow[]>([])
  private readonly saving_ = useSavingState()

  protected readonly t_ = (key: string): string => this.translation_.translate(key)
  protected readonly isSaving_ = this.saving_.isSaving_

  private readonly id_ = toSignal(this.route_.paramMap.pipe(map((p) => p.get('id'))), {
    initialValue: this.route_.snapshot.paramMap.get('id')
  })

  // ---- the form (new unit, or the pencil on a saved one)
  protected readonly name_ = signal('')
  protected readonly from_ = signal('')
  protected readonly to_ = signal('')
  protected readonly ticked_ = signal<ReadonlySet<string>>(new Set())
  protected readonly editing_ = signal(false)
  protected readonly tab_ = signal<UnitTab>('purchase')
  /** The message the browser refused to copy; shown in a textarea for a manual copy. */
  protected readonly manualCopy_ = signal<string | null>(null)

  protected readonly eventsState_ = this.events_.loadState_
  protected readonly unitsFailed_ = this.units_.loadFailed_
  protected readonly unitsLoaded_ = computed(() => this.units_.loadState_() === 'ready')
  protected readonly allUnits_ = this.units_.allUnits_

  protected readonly unit_ = computed<ProductionUnit | null>(() => {
    const id = this.id_()
    return id ? (this.units_.allUnits_().find((u) => u._id === id) ?? null) : null
  })
  protected readonly isUnitRoute_ = computed(() => !!this.id_())
  protected readonly showForm_ = computed(() => !this.isUnitRoute_() || this.editing_())

  /** The events the form offers: live ones (and the unit's own while it is edited), inside the range when one is set. */
  protected readonly candidates_ = computed<MenuEvent[]>(() => {
    const keep = new Set(this.editing_() ? (this.unit_()?.eventIds ?? []) : [])
    const from = this.from_()
    const to = this.to_()
    return this.events_
      .allMenuEvents_()
      .filter((e) => isActiveStage(e.stage) || keep.has(e._id))
      .filter((e) => {
        if (!from && !to) return true
        if (!e.eventDate) return false
        return (!from || e.eventDate >= from) && (!to || e.eventDate <= to)
      })
      .sort((a, b) => (a.eventDate ?? '9999').localeCompare(b.eventDate ?? '9999'))
  })
  protected readonly dated_ = computed(() => this.candidates_().filter((e) => !!e.eventDate))
  /** With a range set, events with no date are not offered; without one they close the list. */
  protected readonly undated_ = computed(() => this.candidates_().filter((e) => !e.eventDate))

  protected readonly canSave_ = computed(() => this.name_().trim().length > 0 && this.ticked_().size > 0)
  protected readonly saveWhy_ = computed(() => (this.canSave_() ? null : this.t_('why_unit_needs_name_and_events')))

  // ---- one unit
  private readonly entriesAndMissing_ = computed(() => {
    const unit = this.unit_()
    const byId = new Map(this.events_.allMenuEvents_().map((e) => [e._id, e]))
    const entries: MergedEntry[] = []
    let missing = 0
    for (const id of unit?.eventIds ?? []) {
      const event = byId.get(id)
      if (!event) missing++
      else entries.push({ eventId: id, eventName: event.name, plan: this.eventPlan_.planFor(event) })
    }
    return { entries, missing }
  })
  protected readonly entries_ = computed(() => this.entriesAndMissing_().entries)
  protected readonly missingCount_ = computed(() => this.entriesAndMissing_().missing)
  protected readonly purchases_ = computed(() =>
    mergePurchases(this.entries_(), this.kitchen_.productsById_(), this.kitchen_.suppliersById_(), this.t_, {
      onHand: this.onHand_(),
      now: Date.now(),
      taken: this.taken_()
    })
  )
  /** Shelf stock that events outside the unit use before the unit's own events. */
  private readonly taken_ = computed(() => {
    const all = this.events_.allMenuEvents_()
    const plans = new Map(this.entries_().map((e) => [e.eventId, e.plan]))
    return stockTakenByOthers(
      this.onHand_(),
      all.filter((e) => plans.has(e._id)),
      all,
      (e) => plans.get(e._id) ?? this.eventPlan_.planFor(e)
    )
  })

  protected readonly missingText_ = computed(() =>
    this.t_('production_unit_missing_events').replace('{n}', String(this.missingCount_()))
  )
  protected readonly reviewRows_ = computed(() =>
    this.purchases_().review.map((r) => ({
      name: r.name,
      unit: r.unit,
      events: r.events.map((e) => e.eventName).join(' · ')
    }))
  )

  protected readonly cardViews_ = computed<CardView[]>(() => {
    const sent = this.unit_()?.sent
    const money = this.showMoney_()
    return this.purchases_().cards.map((card) => {
      const snapshot = sent?.[card.key]
      const { changed, diffs } = changedSinceSent(card, snapshot)
      return {
        card,
        rows: card.lines.map((line) => {
          const view = describeOrderLine(line, this.t_)
          return {
            line,
            qty: String(view.qty),
            unit: view.unit,
            purchase: view.purchase,
            split: this.split_(line.perEvent, line.unit, line.buyQty),
            price: money && line.lineCost != null ? formatMoney(line.lineCost) : null,
            covered: line.stock?.covered === true,
            taken: line.stock?.taken
              ? this.t_('stock_offset_taken')
                  .replace('{qty}', this.qtyText_(line.stock.taken.qty, line.unit))
                  .replace('{events}', line.stock.taken.events.join(', '))
              : null
          }
        }),
        total: money ? this.totalText_(card.total, card.partial) : null,
        changed,
        diffs: diffs.map((d) => ({
          name: d.name,
          text: this.t_('production_unit_sent_now')
            .replace('{sent}', d.sent === null ? '—' : this.qtyText_(d.sent, d.unit))
            .replace('{now}', d.now === null ? '—' : this.qtyText_(d.now, d.unit))
        })),
        sentAt: snapshot?.at ?? null
      }
    })
  })

  /** Plan 940: the sum of the card totals (money roles only), marked partial when any card is. */
  protected readonly grandTotal_ = computed(() => {
    if (!this.showMoney_()) return null
    const cards = this.purchases_().cards
    return this.totalText_(
      cards.reduce((sum, c) => sum + c.total, 0),
      cards.some((c) => c.partial)
    )
  })

  private totalText_(total: number, partial: boolean): string {
    return (partial ? '≥ ' : '') + formatMoney(total)
  }

  protected readonly stations_ = computed<StationGroup[]>(() => {
    const groups = new Map<string, StationGroup>()
    for (const line of mergePrep(this.entries_())) {
      const key = line.station || NO_STATION
      const group = groups.get(key) ?? { station: key, rows: [] }
      const shown = formatQty(line.qty, line.unit)
      group.rows.push({
        line,
        qty: String(shown.qty),
        unit: this.unitText_(shown.unit),
        split: this.split_(line.perEvent, line.unit, line.qty)
      })
      groups.set(key, group)
    }
    return [...groups.values()].sort((a, b) =>
      a.station === NO_STATION ? 1 : b.station === NO_STATION ? -1 : a.station.localeCompare(b.station, 'he')
    )
  })

  protected readonly pageTitle_ = computed(() => this.unit_()?.name ?? '')

  constructor() {
    // Open the form for the pencil with the unit's own values.
    effect(() => {
      if (!this.isUnitRoute_()) this.editing_.set(false)
    })
    void this.loadStock_()
  }

  private async loadStock_(): Promise<void> {
    try {
      this.onHand_.set(await this.stockCounts_.loadOnHand())
    } catch (err) {
      // 403 (no right to read counts) or a failure: the full list stays; only a real failure is logged.
      if ((err as { status?: number } | null)?.status !== 403) {
        this.logging_.warn('production units: stock counts did not load', { error: String(err) })
      }
    }
  }

  // ---- form actions
  protected setName_(value: string): void {
    this.name_.set(value)
  }

  protected setFrom_(value: string): void {
    this.from_.set(isIsoDate(value) ? value : '')
    this.tickRange_()
  }

  protected setTo_(value: string): void {
    this.to_.set(isIsoDate(value) ? value : '')
    this.tickRange_()
  }

  /** The range ticks every event inside it; a manual tick wins until the range changes again. */
  private tickRange_(): void {
    if (!this.from_() && !this.to_()) return
    this.ticked_.set(
      new Set(
        this.candidates_()
          .filter((e) => !!e.eventDate)
          .map((e) => e._id)
      )
    )
  }

  protected isTicked_(id: string): boolean {
    return this.ticked_().has(id)
  }

  protected toggle_(id: string): void {
    const next = new Set(this.ticked_())
    if (next.has(id)) next.delete(id)
    else next.add(id)
    this.ticked_.set(next)
  }

  protected startEdit_(): void {
    const unit = this.unit_()
    if (!unit) return
    this.name_.set(unit.name)
    this.from_.set(unit.dateFrom ?? '')
    this.to_.set(unit.dateTo ?? '')
    this.ticked_.set(new Set(unit.eventIds))
    this.editing_.set(true)
  }

  protected cancelEdit_(): void {
    this.editing_.set(false)
  }

  protected async save_(): Promise<void> {
    if (!this.canSave_() || this.isSaving_()) return
    const eventIds = [...this.ticked_()]
    const range = { ...(this.from_() ? { dateFrom: this.from_() } : {}), ...(this.to_() ? { dateTo: this.to_() } : {}) }
    try {
      await this.saving_.withSaving(async () => {
        const unit = this.unit_()
        if (this.editing_() && unit) {
          const { dateFrom: _f, dateTo: _t, ...rest } = unit
          await this.units_.update({ ...rest, name: this.name_().trim(), eventIds, ...range })
          this.editing_.set(false)
        } else {
          const saved = await this.units_.add({ name: this.name_().trim(), eventIds, ...range })
          this.name_.set('')
          this.ticked_.set(new Set())
          await this.router_.navigate(['/production-units', saved._id])
        }
      })
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('server_error'))
    }
  }

  protected async delete_(unit: ProductionUnit): Promise<void> {
    const isConfirmed = await this.confirm_.open(this.t_('production_unit_delete_confirm'), {
      variant: 'danger',
      saveLabel: 'delete'
    })
    if (!isConfirmed) return
    try {
      await this.units_.remove(unit._id)
      if (this.id_() === unit._id) await this.router_.navigate(['/production-units'])
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('server_error'))
    }
  }

  protected retry_(): void {
    void this.units_.retryLoad()
    void this.events_.retryLoad()
  }

  protected eventCount_(unit: ProductionUnit): number {
    return unit.eventIds.length
  }

  protected rangeText_(unit: ProductionUnit): string {
    return [unit.dateFrom, unit.dateTo].filter(Boolean).join(' – ')
  }

  // ---- sending
  protected canWhatsApp_(card: MergedCard): boolean {
    return toWhatsAppPhone(card.phone) !== null
  }

  protected whatsAppWhy_(card: MergedCard): string | null {
    return this.canWhatsApp_(card) ? null : this.t_('production_unit_no_phone')
  }

  private message_(card: MergedCard): string {
    const unit = this.unit_()
    const header: OrderHeader = {
      business: this.business_.business_()?.name ?? this.user_.user_()?.name ?? '',
      eventName: this.t_('production_unit_msg_name')
        .replace('{name}', unit?.name ?? '')
        .replace('{n}', String(this.entries_().length))
    }
    return buildOrderMessage(header, card, this.t_)
  }

  protected async whatsApp_(card: MergedCard): Promise<void> {
    const phone = toWhatsAppPhone(card.phone)
    if (!phone || this.isSaving_()) return
    if (!(await this.stamp_(card))) return
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(this.message_(card))}`, '_blank', 'noopener')
  }

  protected async copy_(card: MergedCard): Promise<void> {
    if (this.isSaving_()) return
    const text = this.message_(card)
    try {
      await navigator.clipboard.writeText(text)
      this.manualCopy_.set(null)
      this.userMsg_.onSetSuccessMsg(this.t_('supplier_orders_copied'))
    } catch {
      this.manualCopy_.set(text)
    }
    await this.stamp_(card)
  }

  /** "סמן כנשלח שוב": a new snapshot, nothing is sent. */
  protected markSent_(card: MergedCard): Promise<boolean> {
    return this.stamp_(card)
  }

  /** Writes the card's lines and the time as what was sent to this supplier. */
  private async stamp_(card: MergedCard): Promise<boolean> {
    const unit = this.unit_()
    if (!unit) return false
    try {
      await this.saving_.withSaving(() =>
        this.units_.update({
          ...unit,
          sent: { ...(unit.sent ?? {}), [card.key]: { at: Date.now(), name: card.name, lines: snapshotLines(card) } }
        })
      )
      return true
    } catch {
      this.userMsg_.onSetErrorMsg(this.t_('server_error'))
      return false
    }
  }

  // ---- text helpers
  private unitText_(unit: string): string {
    return unit === 'unit' ? this.t_('unit_short_unit') : this.t_(unit)
  }

  private qtyText_(qty: number, unit: string): string {
    const shown = formatQty(qty, unit)
    return `${shown.qty} ${this.unitText_(shown.unit)}`
  }

  /** Each share in the same display unit as the total (a total of 500 g shows its shares in g too). */
  private split_(shares: EventShare[], unit: string, total: number): string {
    const factor = total > 0 ? formatQty(total, unit).qty / total : 1
    return shares
      .map((s) =>
        this.t_('production_unit_split_line')
          .replace('{event}', s.eventName)
          .replace('{qty}', String(cleanFloat(s.qty * factor, 2)))
      )
      .join(' · ')
  }

  protected setTab_(tab: UnitTab): void {
    this.tab_.set(tab)
  }
}
