import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core'
import { DatePipe, DecimalPipe } from '@angular/common'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { toSignal } from '@angular/core/rxjs-interop'
import { map } from 'rxjs'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { priceForReading } from '@schemas/units/price-unit'
import { changeText } from '../product-import/invoice-import.util'
import { PriceHistoryService, type PriceHistoryRow } from './price-history.service'

type LoadState = 'loading' | 'ready' | 'failed'

interface SupplierGroup {
  readonly supplierId: string
  readonly name: string | null
  readonly rows: readonly PriceHistoryRow[]
}

/** Plan 856: every price change of one product, per supplier, newest first. Owner and consultant only (money). */
@Component({
  selector: 'app-price-history',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent
  ],
  templateUrl: './price-history.component.html',
  styleUrl: './price-history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PriceHistoryComponent {
  private readonly route_ = inject(ActivatedRoute)
  private readonly service_ = inject(PriceHistoryService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)

  /** Plan 904: the product to show; when set it wins over the route's `:id` (the popup on the product form). */
  readonly productId = input<string | null>(null)
  /** Plan 904: inside a popup: no page header or back link, the popup's own title names the screen. */
  readonly embedded = input(false)

  private readonly routeId_ = toSignal(this.route_.paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' })
  private readonly id_ = computed(() => this.productId() || this.routeId_())
  private readonly rows_ = signal<readonly PriceHistoryRow[]>([])
  protected readonly state_ = signal<LoadState>('loading')

  protected readonly canSee_ = computed(() => this.permission_.can('editMoney', { type: 'products' }))
  protected readonly product_ = computed(() => this.kitchen_.productsById_().get(this.id_()) ?? null)
  protected readonly backLink_ = computed(() => `/inventory/edit/${this.id_()}`)

  /** One group per supplier, ordered by each supplier's newest change; rows stay newest first. */
  protected readonly groups_ = computed<readonly SupplierGroup[]>(() => {
    const byId = this.kitchen_.suppliersById_()
    const groups = new Map<string, PriceHistoryRow[]>()
    for (const row of [...this.rows_()].sort((a, b) => b.at - a.at)) {
      const list = groups.get(row.supplierId) ?? []
      list.push(row)
      groups.set(row.supplierId, list)
    }
    return [...groups].map(([supplierId, rows]) => ({
      supplierId,
      name: byId.get(supplierId)?.nameHebrew ?? null,
      rows
    }))
  })

  constructor() {
    effect(() => {
      const id = this.id_()
      if (!id || !this.canSee_()) return
      untracked(() => void this.load_(id))
    })
  }

  protected onRetry(): void {
    void this.load_(this.id_())
  }

  /** Plan 929: a gram product reads per kg, an ml product per liter; the stored price is untouched. */
  protected read_(price: number): number {
    return priceForReading(price, this.product_()?.baseUnit ?? '').price
  }

  /** The unit word beside the prices ("לק"ג"); empty when the product is not known. */
  protected readonly unit_ = computed(() => {
    const base = this.product_()?.baseUnit
    return base ? 'ל' + this.translation_.translate(priceForReading(1, base).unit) : ''
  })

  protected change_(row: PriceHistoryRow): string | null {
    return row.changePct === undefined ? null : changeText(row.changePct)
  }

  protected isRise_(row: PriceHistoryRow): boolean {
    return (row.changePct ?? 0) > 0
  }

  private async load_(id: string): Promise<void> {
    this.state_.set('loading')
    try {
      this.rows_.set(await this.service_.getRows(id))
      this.state_.set('ready')
    } catch {
      this.state_.set('failed')
    }
  }
}
