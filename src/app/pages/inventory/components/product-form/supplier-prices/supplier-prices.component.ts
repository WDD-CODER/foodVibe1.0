import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PermissionService } from '@services/permission.service'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { PriceHistoryComponent } from '../../price-history/price-history.component'
import { fillSupplierPrices, type SupplierPrices } from './supplier-prices.util'

/**
 * Plan 473: one price box per selected supplier, in chip order. A child component because
 * `product-form.component.ts` is growth-frozen. The first row starts from `seed`, later rows copy it.
 * Plan 881: a price saved without a supplier has its own row, which can be given to a supplier.
 */
@Component({
  selector: 'app-supplier-prices',
  standalone: true,
  imports: [
    NumberBoxDirective,
    SelectOnFocusDirective,
    FormsModule,
    TranslatePipe,
    CustomSelectComponent,
    FormFieldComponent,
    DisabledWhyDirective,
    TooltipDirective,
    ModalShellComponent,
    PriceHistoryComponent
  ],
  templateUrl: './supplier-prices.component.html',
  styleUrl: './supplier-prices.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupplierPricesComponent {
  private readonly permission = inject(PermissionService)

  readonly supplierIds = input.required<string[]>()
  /** Supplier name shown on a row. */
  readonly displayFn = input<(id: string) => string>((id) => id)
  readonly prices = input.required<SupplierPrices>()
  /** The price saved without a supplier; null = there is none. */
  readonly noSupplierPrice = input<number | null>(null)
  /** The suppliers that price can be given to. */
  readonly supplierOptions = input<{ value: string; label: string }[]>([])
  /** The product's existing price: where the first row starts. */
  readonly seed = input(0)
  readonly baseUnit = input('')
  /** The whole form is read-only (staff on a product another member created). */
  readonly viewOnly = input(false)
  /** Plan 856: the saved product's id; with it (and money rights) the price-history link shows. */
  readonly productId = input<string | null>(null)
  readonly pricesChange = output<SupplierPrices>()
  readonly noSupplierPriceChange = output<number | null>()
  /** The supplier chosen for the price that had none. */
  readonly assignSupplier = output<string>()

  /** Why a price cannot be typed (a dictionary key), null when it can. Staff: prices are the owner's job. */
  protected readonly lockWhy_ = computed<string | null>(() => {
    if (this.viewOnly()) return 'view_only_not_yours'
    const moneyLocked = this.permission.isStaff_() && !this.permission.can('editMoney', { type: 'products' })
    return moneyLocked ? 'prices_locked_owner_only' : null
  })

  /** Plan 917 (ADR 0038): a staff user is never sent prices; he sees the supplier names without the price boxes. */
  protected readonly hidePrices_ = computed(() => this.permission.isStaff_())

  /** Plan 856: the history of an existing product is money data: owner and consultant only. */
  protected readonly canSeeHistory_ = computed(
    () => !!this.productId() && this.permission.can('editMoney', { type: 'products' })
  )
  /** Plan 904: the price history popup over the form. */
  protected readonly isHistoryOpen_ = signal(false)

  protected openHistory_(): void {
    this.isHistoryOpen_.set(true)
  }

  protected closeHistory_(): void {
    this.isHistoryOpen_.set(false)
  }

  constructor() {
    // Rows follow the supplier chips: a new supplier gets a row, a removed one loses it.
    effect(() => {
      const ids = this.supplierIds()
      const current = untracked(() => this.prices())
      const next = fillSupplierPrices(
        ids,
        current,
        untracked(() => this.seed())
      )
      const same = Object.keys(next).length === Object.keys(current).length && ids.every((id) => id in current)
      if (!same) this.pricesChange.emit(next)
    })
  }

  protected setPrice_(id: string, event: Event): void {
    if (this.lockWhy_()) return
    this.pricesChange.emit({ ...this.prices(), [id]: this.priceOf_(event) })
  }

  protected setNoSupplierPrice_(event: Event): void {
    if (this.lockWhy_()) return
    this.noSupplierPriceChange.emit(this.priceOf_(event))
  }

  protected assign_(supplierId: string): void {
    if (this.lockWhy_() || !supplierId) return
    this.assignSupplier.emit(supplierId)
  }

  private priceOf_(event: Event): number | null {
    const raw = (event.target as HTMLInputElement).value
    const value = raw === '' ? null : Number(raw)
    return value != null && Number.isFinite(value) && value >= 0 ? value : null
  }
}
