import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ProductDataService } from '@services/product-data.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { formatMoney } from 'src/app/core/engine/rounding'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { positiveNumber } from '../invoice-import.util'
import { completePendingUnit, pendingUnitRows, removePendingUnit, type PendingUnitRow } from '../pending-units.util'

/** Plan 881: the purchase units an invoice left without an amount, so they can be finished here. */
@Component({
  selector: 'app-pending-units-panel',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    NumberBoxDirective,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective
  ],
  templateUrl: './pending-units-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PendingUnitsPanelComponent {
  private readonly products_ = inject(ProductDataService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  protected readonly loadState_ = this.products_.loadState_
  protected readonly rows_ = computed(() => pendingUnitRows(this.products_.allProducts_()))
  private readonly amounts_ = signal<Record<string, number | null>>({})
  protected readonly isSaving_ = signal(false)
  protected readonly formatMoney = formatMoney

  protected keyOf(row: PendingUnitRow): string {
    return `${row.product._id}:${row.unit.unitSymbol}`
  }

  protected amountOf(row: PendingUnitRow): number | null {
    return this.amounts_()[this.keyOf(row)] ?? null
  }

  protected setAmount(row: PendingUnitRow, value: string | number | null): void {
    this.amounts_.update((all) => ({ ...all, [this.keyOf(row)]: positiveNumber(value) }))
  }

  protected amountText(row: PendingUnitRow): string {
    return this.translation_
      .translate('import_pending_amount')
      .replace('{unit}', this.translation_.translate(row.product.baseUnit))
  }

  protected onRetry(): void {
    void this.products_.retryLoad()
  }

  protected async save(row: PendingUnitRow): Promise<void> {
    const amount = this.amountOf(row)
    if (amount === null) return
    await this.write_(completePendingUnit(row.product, row.unit.unitSymbol, amount))
  }

  /** Only the suggestion goes; the next import of that unit brings it back. */
  protected async remove(row: PendingUnitRow): Promise<void> {
    await this.write_(removePendingUnit(row.product, row.unit.unitSymbol))
  }

  private async write_(product: PendingUnitRow['product']): Promise<void> {
    if (this.isSaving_()) return
    this.isSaving_.set(true)
    try {
      await this.products_.updateProduct(product)
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('save_failed'))
    } finally {
      this.isSaving_.set(false)
    }
  }
}
