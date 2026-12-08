import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { Product } from '@models/product.model'
import { STOCK_AREA_NAME_MAX, type StockAreaCadence } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { SearchComboboxComponent } from 'src/app/shared/search-combobox/search-combobox.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { StockAreaService } from '../stock-area.service'
import { shelfOrder } from '../stock-area.util'

type CadenceChoice = StockAreaCadence | 'none'

/** The dialog's own copy of an area; nothing is written before «שמור». */
interface EditArea {
  key: string
  _id?: string
  name: string
  productIds: string[]
  cadence: CadenceChoice
}

interface AreaView {
  area: EditArea
  products: Product[]
  /** The products that can still be added to this area. */
  others: Product[]
  /** Why the name cannot be saved (a dictionary key), or null. */
  nameError: string | null
}

const nameKey = (name: string): string => name.trim().toLocaleLowerCase()
const snapshotOf = (a: EditArea): string => JSON.stringify([a.name.trim(), a.productIds, a.cadence])

/** Plan 863: the owner's storage areas — add, rename, rhythm, shelf order, delete. */
@Component({
  selector: 'app-stock-areas-dialog',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    ModalShellComponent,
    CustomSelectComponent,
    EmptyStateComponent,
    ScrollAreaComponent,
    SearchComboboxComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './stock-areas-dialog.component.html',
  styleUrl: './stock-areas-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockAreasDialogComponent {
  private readonly service_ = inject(StockAreaService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly translation_ = inject(TranslationService)
  private readonly logging_ = inject(LoggingService)

  readonly closed = output<void>()

  protected readonly nameMax = STOCK_AREA_NAME_MAX
  protected readonly cadenceOptions = [
    { value: 'none', label: 'stk_cadence_none' },
    { value: 'weekly', label: 'stk_cadence_weekly' },
    { value: 'monthly', label: 'stk_cadence_monthly' }
  ]

  private seq_ = 0
  protected readonly areas_ = signal<EditArea[]>(
    this.service_.areasSorted_().map((a) => ({
      key: a._id,
      _id: a._id,
      name: a.name,
      productIds: [...a.productIds],
      cadence: a.cadence ?? 'none'
    }))
  )
  /** What each stored area looked like when it was read (or last saved). */
  private readonly saved_ = signal(new Map(this.areas_().map((a) => [a._id!, snapshotOf(a)])))
  /** Stored areas deleted in this dialog, removed on save. */
  private readonly removed_ = signal<string[]>([])
  protected readonly newName_ = signal('')
  protected readonly queries_ = signal<Record<string, string>>({})
  protected readonly saving_ = signal(false)

  private readonly products_ = computed(() =>
    [...this.kitchen_.products_()].sort((a, b) => a.nameHebrew.localeCompare(b.nameHebrew, 'he'))
  )

  protected readonly views_ = computed<AreaView[]>(() => {
    const areas = this.areas_()
    const products = this.products_()
    return areas.map((area) => {
      const held = new Set(area.productIds)
      return {
        area,
        products: shelfOrder(area, products),
        others: products.filter((p) => !held.has(p._id)),
        nameError: this.nameError_(area.name, area.key)
      }
    })
  })

  /** The products that stand in more than one area. */
  protected readonly inMany_ = computed(() => {
    const seen = new Set<string>()
    const many = new Set<string>()
    for (const area of this.areas_()) {
      for (const id of new Set(area.productIds)) (seen.has(id) ? many : seen).add(id)
    }
    return many
  })

  protected readonly addWhy_ = computed(() => this.nameError_(this.newName_(), null))
  protected readonly saveWhy_ = computed(() => this.views_().find((v) => v.nameError)?.nameError ?? null)

  private readonly unsaved_ = useUnsavedChanges({
    form: () => null,
    extra: () =>
      this.newName_().trim() !== '' ||
      this.removed_().length > 0 ||
      this.areas_().some((a) => !a._id || this.saved_().get(a._id) !== snapshotOf(a))
  })

  protected hasChanges(): boolean {
    return this.unsaved_.hasChanges()
  }

  protected readonly labelOf = (p: Product): string => p.nameHebrew
  protected readonly keyOf = (p: Product): string => p._id

  private nameError_(name: string, ownKey: string | null): string | null {
    const wanted = nameKey(name)
    if (!wanted) return 'stk_area_name_empty'
    return this.areas_().some((a) => a.key !== ownKey && nameKey(a.name) === wanted) ? 'stk_area_name_taken' : null
  }

  protected addArea(): void {
    if (this.addWhy_()) return
    const area: EditArea = {
      key: `new-${++this.seq_}`,
      name: this.newName_().trim(),
      productIds: [],
      cadence: 'none'
    }
    this.areas_.update((list) => [...list, area])
    this.newName_.set('')
  }

  private patch_(key: string, change: (a: EditArea) => Partial<EditArea>): void {
    this.areas_.update((list) => list.map((a) => (a.key === key ? { ...a, ...change(a) } : a)))
  }

  protected rename(key: string, name: string): void {
    this.patch_(key, () => ({ name }))
  }

  protected setCadence(key: string, cadence: string): void {
    this.patch_(key, () => ({ cadence: cadence as CadenceChoice }))
  }

  protected setQuery(key: string, query: string): void {
    this.queries_.update((q) => ({ ...q, [key]: query }))
  }

  protected addProduct(key: string, product: Product): void {
    this.patch_(key, (a) => ({ productIds: [...a.productIds, product._id] }))
    this.setQuery(key, '')
  }

  protected removeProduct(key: string, productId: string): void {
    this.patch_(key, (a) => ({ productIds: a.productIds.filter((id) => id !== productId) }))
  }

  /** Swaps the product with its neighbour on screen (an id of a deleted product between them stays where it is). */
  protected move(view: AreaView, productId: string, step: -1 | 1): void {
    const at = view.products.findIndex((p) => p._id === productId)
    const other = view.products[at + step]?._id
    if (at < 0 || !other) return
    this.patch_(view.area.key, (a) => ({
      productIds: a.productIds.map((id) => (id === productId ? other : id === other ? productId : id))
    }))
  }

  protected async deleteArea(area: EditArea): Promise<void> {
    const yes = await this.confirm_.open('stk_area_delete_confirm', { variant: 'danger', saveLabel: 'stk_area_delete' })
    if (!yes) return
    if (area._id) this.removed_.update((ids) => [...ids, area._id!])
    this.areas_.update((list) => list.filter((a) => a.key !== area.key))
  }

  /** Writes the deletions and the changed areas; on an error the dialog stays open and a retry sends only the rest. */
  protected async save(): Promise<void> {
    if (this.saving_() || this.saveWhy_()) return
    this.saving_.set(true)
    try {
      for (const id of this.removed_()) {
        await this.service_.removeArea(id)
        this.removed_.update((ids) => ids.filter((other) => other !== id))
      }
      for (const area of this.areas_()) {
        const snapshot = snapshotOf(area)
        if (area._id && this.saved_().get(area._id) === snapshot) continue
        const stored = await this.service_.saveArea({
          ...(area._id && { _id: area._id }),
          name: area.name.trim(),
          productIds: area.productIds,
          ...(area.cadence !== 'none' && { cadence: area.cadence })
        })
        this.patch_(area.key, () => ({ _id: stored._id }))
        this.saved_.update((map) => new Map(map).set(stored._id, snapshot))
      }
      this.closed.emit()
    } catch (err) {
      this.logging_.error({
        event: 'crud.stock_area.save_error',
        message: 'Failed to save stock areas',
        context: { err }
      })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_area_save_failed'))
    } finally {
      this.saving_.set(false)
    }
  }
}
