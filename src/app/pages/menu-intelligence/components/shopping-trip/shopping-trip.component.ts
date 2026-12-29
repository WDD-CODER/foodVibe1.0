import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from '@pipes/translation-pipe.pipe'
import { EventPlanService } from 'src/app/core/engine/event-plan.service'
import { buildShoppingTrip, type ShoppingTripLine } from 'src/app/core/utils/shopping-list-table.util'
import { plansAfterStock, type StockInput } from 'src/app/core/utils/stock-offset.util'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { EventPipelineService } from '@services/event-pipeline.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { MenuEventDataService } from '@services/menu-event-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'

/**
 * Plan 836: "קניות בעצמי" — the shopping list of one stored event as a popup sheet: grouped by aisle, a tick per
 * row, manual items. Every tick and every added item is saved at once through `EventPipelineService.saveShopping`,
 * so a second phone sees the same state.
 */
@Component({
  selector: 'app-shopping-trip',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    LoaderComponent,
    EmptyStateComponent,
    ModalShellComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './shopping-trip.component.html',
  styleUrl: './shopping-trip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' }
})
export class ShoppingTripComponent {
  // 1. INJECTED
  private readonly eventData_ = inject(MenuEventDataService)
  private readonly eventPlan_ = inject(EventPlanService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly pipeline_ = inject(EventPipelineService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly destroyRef_ = inject(DestroyRef)

  // 2. INPUTS
  readonly eventId = input.required<string>()
  /** The order sheet's stock, so both name the same supplier; the amounts here stay whole. */
  readonly stock = input<Omit<StockInput, 'now'>>({ onHand: [] })

  // 3. OUTPUTS
  readonly close = output<void>()

  // 4. SIGNALS & CONSTANTS
  protected readonly newName_ = signal('')
  protected readonly newQty_ = signal('')
  protected readonly pendingKeys_ = signal<ReadonlySet<string>>(new Set())
  protected readonly adding_ = signal(false)
  protected readonly t_ = (key: string): string => this.translation_.translate(key)

  // 5. COMPUTED
  protected readonly event_ = computed(
    () => this.eventData_.allMenuEvents_().find((e) => e._id === this.eventId()) ?? null
  )
  protected readonly finished_ = computed(() => this.event_()?.stage === 'finished')
  protected readonly trip_ = computed(() => {
    const event = this.event_()
    if (!event) return null
    const suppliersById = this.kitchenState_.suppliersById_()
    const [plan] = plansAfterStock(
      [this.eventPlan_.planFor(event)],
      this.kitchenState_.productsById_(),
      suppliersById,
      this.stock()
    )
    return buildShoppingTrip(plan, this.kitchenState_.products_(), suppliersById, event.shopping, this.t_)
  })
  protected readonly progress_ = computed(() => {
    const trip = this.trip_()
    return this.t_('shopping_trip_progress')
      .replace('{x}', String(trip?.done ?? 0))
      .replace('{y}', String(trip?.total ?? 0))
  })
  protected readonly addWhy_ = computed(() => {
    if (this.finished_()) return this.t_('why_menu_event_finished')
    return this.newName_().trim() ? null : this.t_('shopping_trip_name_required')
  })
  protected readonly finishedWhy_ = computed(() => (this.finished_() ? this.t_('why_menu_event_finished') : null))

  // 6. METHODS
  protected isPending(key: string): boolean {
    return this.pendingKeys_().has(key)
  }

  protected async tick(line: ShoppingTripLine, event: Event): Promise<void> {
    const box = event.target as HTMLInputElement
    const checked = box.checked
    if (this.isPending(line.key)) {
      box.checked = !checked
      return
    }
    this.pendingKeys_.update((s) => new Set(s).add(line.key))
    try {
      await this.pipeline_.saveShopping(this.eventId(), { key: line.key, taken: checked })
    } finally {
      this.pendingKeys_.update((s) => {
        const next = new Set(s)
        next.delete(line.key)
        return next
      })
      // A failed call leaves the box as the stored state says.
      box.checked = this.keyOf(line.key)?.taken ?? false
    }
  }

  protected async add(): Promise<void> {
    const name = this.newName_().trim()
    if (!name || this.finished_() || this.adding_()) return
    const qtyText = this.newQty_().trim()
    this.adding_.set(true)
    try {
      const res = await this.pipeline_.saveShopping(this.eventId(), {
        addExtra: { name, ...(qtyText ? { qtyText } : {}) }
      })
      if (res.ok) {
        this.newName_.set('')
        this.newQty_.set('')
      }
    } finally {
      this.adding_.set(false)
    }
  }

  protected async remove(line: ShoppingTripLine): Promise<void> {
    if (!line.extraId || this.finished_()) return
    const was = { name: line.name, qtyText: line.qtyText, note: line.note, taken: line.taken }
    const res = await this.pipeline_.saveShopping(this.eventId(), { removeExtra: line.extraId })
    if (!res.ok) return
    this.userMsg_.onLineRemoved(
      this.t_('shopping_trip_removed'),
      async () => {
        const back = await this.pipeline_.saveShopping(this.eventId(), {
          addExtra: {
            name: was.name,
            ...(was.qtyText ? { qtyText: was.qtyText } : {}),
            ...(was.note ? { note: was.note } : {})
          }
        })
        if (!back.ok || !was.taken) return
        const id = back.event.shopping?.extras?.find(
          (x) => x.name === was.name && !back.event.shopping?.taken?.some((r) => r.key === `x:${x.id}`)
        )?.id
        if (id) await this.pipeline_.saveShopping(this.eventId(), { key: `x:${id}`, taken: true })
      },
      this.destroyRef_
    )
  }

  private keyOf(key: string): ShoppingTripLine | undefined {
    return this.trip_()
      ?.groups.flatMap((g) => g.lines)
      .find((l) => l.key === key)
  }
}
