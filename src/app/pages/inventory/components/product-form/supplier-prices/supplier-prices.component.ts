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
import { RouterLink } from '@angular/router'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { PermissionService } from '@services/permission.service'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import {
  EMPTY_PACK,
  fillSupplierPrices,
  packNeedsName,
  reconcilePack,
  type SupplierPack,
  type SupplierPacks,
  type SupplierPrices
} from './supplier-prices.util'

/**
 * Plan 473: one price box per selected supplier, in chip order. A child component because
 * `product-form.component.ts` is growth-frozen. The first row starts from `seed`, later rows copy it.
 * Plan 843: each row also opens the supplier's pack (size, name, price, code, the supplier's product name).
 */
@Component({
  selector: 'app-supplier-prices',
  standalone: true,
  imports: [
    NumberBoxDirective,
    SelectOnFocusDirective,
    TranslatePipe,
    FormFieldComponent,
    DisabledWhyDirective,
    TooltipDirective,
    RouterLink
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
  /** Plan 843: the packs by supplier id. */
  readonly packs = input<SupplierPacks>({})
  /** The product's existing price: where the first row starts. */
  readonly seed = input(0)
  readonly baseUnit = input('')
  /** The whole form is read-only (staff on a product another member created). */
  readonly viewOnly = input(false)
  /** Plan 856: the saved product's id; with it (and money rights) the price-history link shows. */
  readonly productId = input<string | null>(null)
  readonly pricesChange = output<SupplierPrices>()
  readonly packsChange = output<SupplierPacks>()

  /** Rows the user opened (a row that already has a pack is open too). */
  private readonly opened_ = signal<ReadonlySet<string>>(new Set())

  /** Why a price cannot be typed (a dictionary key), null when it can. Staff: prices are the owner's job. */
  protected readonly lockWhy_ = computed<string | null>(() => {
    if (this.viewOnly()) return 'view_only_not_yours'
    const moneyLocked = this.permission.isStaff_() && !this.permission.can('editMoney', { type: 'products' })
    return moneyLocked ? 'prices_locked_owner_only' : null
  })

  /** Plan 856: the history of an existing product is money data: owner and consultant only. */
  protected readonly canSeeHistory_ = computed(
    () => !!this.productId() && this.permission.can('editMoney', { type: 'products' })
  )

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
      // A removed supplier loses its pack.
      const packs = untracked(() => this.packs())
      const kept = Object.keys(packs).filter((id) => ids.includes(id))
      if (kept.length !== Object.keys(packs).length) {
        this.packsChange.emit(Object.fromEntries(kept.map((id) => [id, packs[id]])))
      }
    })
  }

  protected packOf_(id: string): SupplierPack {
    return this.packs()[id] ?? EMPTY_PACK
  }

  protected isOpen_(id: string): boolean {
    return this.opened_().has(id) || id in this.packs()
  }

  protected needsName_(id: string): boolean {
    return packNeedsName(this.packs()[id])
  }

  protected toggle_(id: string): void {
    const next = new Set(this.opened_())
    if (next.has(id) || id in this.packs()) next.delete(id)
    else next.add(id)
    this.opened_.set(next)
  }

  protected setPrice_(id: string, event: Event): void {
    if (this.lockWhy_()) return
    const raw = (event.target as HTMLInputElement).value
    const value = raw === '' ? null : Number(raw)
    const price = value != null && Number.isFinite(value) && value >= 0 ? value : null
    const { price: nextPrice, pack } = reconcilePack(price, this.packOf_(id), 'price')
    this.pricesChange.emit({ ...this.prices(), [id]: nextPrice })
    if (pack !== this.packOf_(id)) this.emitPack_(id, pack)
  }

  protected setSize_(id: string, event: Event): void {
    if (this.lockWhy_()) return
    this.apply_(id, { ...this.packOf_(id), size: this.numberOf_(event) }, 'size')
  }

  protected setPackPrice_(id: string, event: Event): void {
    if (this.lockWhy_()) return
    this.apply_(id, { ...this.packOf_(id), price: this.numberOf_(event) }, 'packPrice')
  }

  protected setText_(id: string, field: 'unit' | 'sku' | 'name', event: Event): void {
    if (this.lockWhy_()) return
    const value = (event.target as HTMLInputElement).value
    this.apply_(id, { ...this.packOf_(id), [field]: value }, 'other')
  }

  private numberOf_(event: Event): number | null {
    const raw = (event.target as HTMLInputElement).value
    const value = raw === '' ? null : Number(raw)
    return value != null && Number.isFinite(value) && value > 0 ? value : null
  }

  private apply_(id: string, pack: SupplierPack, edited: 'size' | 'packPrice' | 'other'): void {
    const out = reconcilePack(this.prices()[id] ?? null, pack, edited)
    if (out.price !== (this.prices()[id] ?? null)) this.pricesChange.emit({ ...this.prices(), [id]: out.price })
    this.emitPack_(id, out.pack)
  }

  private emitPack_(id: string, pack: SupplierPack): void {
    this.packsChange.emit({ ...this.packs(), [id]: pack })
  }
}
