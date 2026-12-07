import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { SearchComboboxComponent, type SearchPick } from 'src/app/shared/search-combobox/search-combobox.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { StockAreaService } from '../stock-area.service'

type Cadence = 'none' | 'weekly' | 'monthly'

interface DraftArea {
  /** A key that stays the same while the dialog is open (the stored id, or a new one for a new area). */
  key: string
  /** The stored id; absent for an area added in this dialog. */
  id?: string
  name: string
  cadence: Cadence
  productIds: string[]
}

interface ProductOption {
  id: string
  name: string
}

const NAME_MAX = 40
const CADENCE_OPTIONS = [
  { value: 'none', label: 'stk_cadence_none' },
  { value: 'weekly', label: 'stk_cadence_weekly' },
  { value: 'monthly', label: 'stk_cadence_monthly' }
]

/** The key two names share when they are the same area name: trimmed and case-folded. */
const nameKey = (name: string): string => name.trim().toLocaleLowerCase('he')

/** Plan 863: add, rename, order and delete the storage areas. It works on a copy and writes only on «שמור». */
@Component({
  selector: 'app-stock-areas-dialog',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    ModalShellComponent,
    SearchComboboxComponent,
    DisabledWhyDirective,
    TooltipDirective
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

  /** The areas were saved (the page may reload what depends on them). */
  readonly saved = output<void>()
  readonly closed = output<void>()

  protected readonly nameMax = NAME_MAX
  protected readonly cadenceOptions = CADENCE_OPTIONS

  protected readonly areas_ = signal<DraftArea[]>([])
  protected readonly newName_ = signal('')
  protected readonly saving_ = signal(false)
  /** The key of the area whose product picker is open. */
  protected readonly pickerFor_ = signal<string | null>(null)
  protected readonly query_ = signal('')
  protected readonly pickerOpen_ = signal(true)
  private readonly removedIds_ = signal<string[]>([])
  private nextKey_ = 0
  private initial_ = ''

  private readonly productsById_ = computed(
    () => new Map(this.kitchen_.products_().map((p) => [p._id, p.nameHebrew] as const))
  )

  protected readonly hasChanges_ = computed(() => this.snapshot_() !== this.initial_)

  /** Why «הוסף אזור» is blocked (a translated reason), or null. */
  protected readonly addWhy_ = computed<string | null>(() => {
    const name = this.newName_().trim()
    if (!name) return this.translation_.translate('stk_area_name_empty')
    return this.nameTaken_(name) ? this.translation_.translate('stk_area_name_taken') : null
  })

  /** Why the save is blocked, or null. */
  protected readonly saveWhy_ = computed<string | null>(() => {
    const keys = new Set<string>()
    for (const a of this.areas_()) {
      const key = nameKey(a.name)
      if (!key) return this.translation_.translate('stk_area_name_empty')
      if (keys.has(key)) return this.translation_.translate('stk_area_name_taken')
      keys.add(key)
    }
    return this.hasChanges_() ? null : this.translation_.translate('why_nothing_to_save')
  })

  /** Products that sit in more than one area (for the tooltip on a row). */
  protected readonly inMany_ = computed(() => {
    const seen = new Map<string, number>()
    for (const a of this.areas_()) for (const id of new Set(a.productIds)) seen.set(id, (seen.get(id) ?? 0) + 1)
    return new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id))
  })

  constructor() {
    this.areas_.set(
      this.service_.areasSorted_().map((a) => ({
        key: a._id,
        id: a._id,
        name: a.name,
        cadence: a.cadence ?? 'none',
        productIds: [...a.productIds]
      }))
    )
    this.initial_ = this.snapshot_()
  }

  private snapshot_(): string {
    return JSON.stringify([this.areas_().map((a) => [a.key, a.name, a.cadence, a.productIds]), this.removedIds_()])
  }

  private nameTaken_(name: string, exceptKey?: string): boolean {
    const key = nameKey(name)
    return this.areas_().some((a) => a.key !== exceptKey && nameKey(a.name) === key)
  }

  protected nameTakenBy_(area: DraftArea): boolean {
    return !!area.name.trim() && this.nameTaken_(area.name, area.key)
  }

  protected productName_(id: string): string {
    return this.productsById_().get(id) ?? id
  }

  /** Products the area does not hold yet (and that still exist), for the picker. */
  protected optionsFor_(area: DraftArea): ProductOption[] {
    const inside = new Set(area.productIds)
    return this.kitchen_
      .products_()
      .filter((p) => !inside.has(p._id))
      .map((p) => ({ id: p._id, name: p.nameHebrew }))
      .sort((a, b) => a.name.localeCompare(b.name, 'he'))
  }

  protected readonly optionLabel_ = (o: ProductOption): string => o.name
  protected readonly optionKey_ = (o: ProductOption): string => o.id

  protected addArea(): void {
    if (this.addWhy_()) return
    this.areas_.update((list) => [
      ...list,
      { key: `new-${++this.nextKey_}`, name: this.newName_().trim(), cadence: 'none', productIds: [] }
    ])
    this.newName_.set('')
  }

  protected rename(key: string, name: string): void {
    this.patch_(key, { name })
  }

  protected setCadence(key: string, value: string): void {
    if (value === 'none' || value === 'weekly' || value === 'monthly') this.patch_(key, { cadence: value })
  }

  protected openPicker(key: string): void {
    this.query_.set('')
    this.pickerOpen_.set(true)
    this.pickerFor_.set(this.pickerFor_() === key ? null : key)
  }

  protected addProduct(key: string, pick: SearchPick<ProductOption>): void {
    const area = this.areas_().find((a) => a.key === key)
    if (!area || area.productIds.includes(pick.option.id)) return
    this.patch_(key, { productIds: [...area.productIds, pick.option.id] })
    this.query_.set('')
    this.pickerFor_.set(null)
  }

  protected removeProduct(key: string, id: string): void {
    const area = this.areas_().find((a) => a.key === key)
    if (area) this.patch_(key, { productIds: area.productIds.filter((p) => p !== id) })
  }

  /** Moves a product one place up (`-1`) or down (`+1`) in the shelf order. */
  protected move(key: string, id: string, step: -1 | 1): void {
    const area = this.areas_().find((a) => a.key === key)
    if (!area) return
    const at = area.productIds.indexOf(id)
    const to = at + step
    if (at < 0 || to < 0 || to >= area.productIds.length) return
    const next = [...area.productIds]
    ;[next[at], next[to]] = [next[to], next[at]]
    this.patch_(key, { productIds: next })
  }

  protected async deleteArea(area: DraftArea): Promise<void> {
    if (!(await this.confirm_.open('stk_area_delete_confirm'))) return
    this.areas_.update((list) => list.filter((a) => a.key !== area.key))
    if (area.id) this.removedIds_.update((ids) => [...ids, area.id!])
  }

  private patch_(key: string, change: Partial<DraftArea>): void {
    this.areas_.update((list) => list.map((a) => (a.key === key ? { ...a, ...change } : a)))
  }

  protected async save(): Promise<void> {
    if (this.saveWhy_() || this.saving_()) return
    this.saving_.set(true)
    try {
      // Each write that succeeds is recorded at once (a deleted id leaves the list, a new area keeps its stored id),
      // so pressing save again after a partly failed save does only what is left: no area is created twice and no
      // deleted area is deleted again.
      for (const id of [...this.removedIds_()]) {
        await this.service_.removeArea(id)
        this.removedIds_.update((ids) => ids.filter((x) => x !== id))
      }
      for (const draft of this.areas_()) {
        const old = draft.id ? this.service_.areasSorted_().find((a) => a._id === draft.id) : undefined
        const name = draft.name.trim()
        const cadence = draft.cadence === 'none' ? undefined : draft.cadence
        if (
          old &&
          old.name === name &&
          old.cadence === cadence &&
          JSON.stringify(old.productIds) === JSON.stringify(draft.productIds)
        ) {
          continue
        }
        const { cadence: oldCadence, ...rest } = old ?? ({} as Partial<StockArea>)
        // An update is merged over the stored area, so a rhythm set back to «לפי הצורך» is sent as null.
        const rhythm = cadence ? { cadence } : oldCadence ? { cadence: null } : {}
        const saved = await this.service_.saveArea({ ...rest, name, productIds: draft.productIds, ...rhythm })
        if (draft.id !== saved._id) this.patch_(draft.key, { id: saved._id })
      }
      this.saved.emit()
      this.closed.emit()
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_area_save_failed'))
    } finally {
      this.saving_.set(false)
    }
  }

  protected close(): void {
    this.closed.emit()
  }
}
