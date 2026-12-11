import { CdkDrag, CdkDragHandle, CdkDragPlaceholder, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop'
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal
} from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { Product } from '@models/product.model'
import type { StockArea } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { ReorderKeysDirective } from 'src/app/core/directives/reorder-keys.directive'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import {
  CustomMultiSelectComponent,
  type CustomMultiSelectOption
} from 'src/app/shared/custom-multi-select/custom-multi-select.component'
import { ScrollAreaComponent } from 'src/app/shared/scroll-area/scroll-area.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { StockAreaService } from '../stock-area.service'
import { moveProduct, shelfOrder, withoutProduct, withProducts } from '../stock-area.util'

/** The list shows about five picks before it scrolls inside (px). */
const PICK_LIST_MAX = 240

/** Plan 892: the products of one storage area, edited on the count page — add many, drag to order, remove. */
@Component({
  selector: 'app-stock-area-editor',
  standalone: true,
  imports: [
    FormsModule,
    LucideAngularModule,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    CdkDragPlaceholder,
    ReorderKeysDirective,
    TranslatePipe,
    CustomMultiSelectComponent,
    ScrollAreaComponent,
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './stock-area-editor.component.html',
  styleUrl: './stock-area-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockAreaEditorComponent {
  private readonly service_ = inject(StockAreaService)
  private readonly kitchen_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly confirm_ = inject(ConfirmModalService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly translation_ = inject(TranslationService)
  private readonly logging_ = inject(LoggingService)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)

  readonly area = input.required<StockArea>()
  /** Products already counted in the open draft: they cannot leave the area. */
  readonly countedIds = input<readonly string[]>([])
  readonly closed = output<void>()

  protected readonly pickListMax = PICK_LIST_MAX
  protected readonly isOwner_ = computed(() => this.permission_.isOwner_())
  private readonly areaId_ = computed(() => this.area()._id)
  /** The draft's shelf order; read again only when another area is edited. */
  protected readonly ids_ = linkedSignal<string, string[]>({
    source: this.areaId_,
    computation: () => [...this.area().productIds]
  })
  /** Picked in the multi-select, not yet added: they join the list when it closes (or on save). */
  protected readonly picked_ = signal<string[]>([])
  protected readonly saving_ = signal(false)

  private readonly products_ = computed(() =>
    [...this.kitchen_.products_()].sort((a, b) => a.nameHebrew.localeCompare(b.nameHebrew, 'he'))
  )
  protected readonly rows_ = computed(() => shelfOrder({ productIds: this.ids_() }, this.products_()))

  /** The products that stand in another area too. */
  protected readonly inOther_ = computed(
    () =>
      new Set(
        this.service_
          .areasSorted_()
          .filter((a) => a._id !== this.areaId_())
          .flatMap((a) => a.productIds)
      )
  )

  protected readonly options_ = computed<CustomMultiSelectOption[]>(() => {
    const held = new Set(this.ids_())
    const other = this.inOther_()
    const marker = this.translation_.translate('stk_area_in_many')
    return this.products_()
      .filter((p) => !held.has(p._id))
      .map((p) => ({ value: p._id, label: other.has(p._id) ? `${p.nameHebrew} · ${marker}` : p.nameHebrew }))
  })

  private readonly dirty_ = computed(
    () => JSON.stringify(withProducts(this.ids_(), this.picked_())) !== JSON.stringify(this.area().productIds)
  )

  private readonly unsaved_ = useUnsavedChanges({ form: () => null, extra: () => this.dirty_() })

  constructor() {
    // Keyboard focus: the panel opens on the product search.
    afterNextRender(() => this.focus_('.custom-multi-select-trigger'))
  }

  hasRealChanges(): boolean {
    return this.unsaved_.hasChanges()
  }

  protected title_(): string {
    return this.translation_.translate('stk_area_editor_title').replace('{name}', this.area().name)
  }

  protected named_(key: string, product: Product): string {
    return this.translation_.translate(key).replace('{name}', product.nameHebrew)
  }

  protected saveWhy_(): string | null {
    return this.dirty_() ? null : 'stk_area_editor_nothing_changed'
  }

  /** The multi-select closed: what was picked goes to the end of the list, in the order picked. */
  protected addPicked(ids: string[]): void {
    this.ids_.update((list) => withProducts(list, ids))
    // A new empty array: the multi-select is written back and drops its chips.
    this.picked_.set([])
  }

  protected remove(product: Product, index: number): void {
    if (this.countedIds().includes(product._id)) return
    this.ids_.update((list) => withoutProduct(list, product._id))
    afterNextRender(
      () => {
        const handles = this.host_.nativeElement.querySelectorAll<HTMLElement>('[data-reorder-key]')
        if (handles.length) handles[Math.min(index, handles.length - 1)].focus()
        else this.focus_('.custom-multi-select-trigger')
      },
      { injector: this.injector_ }
    )
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move_(event.previousIndex, event.currentIndex)
  }

  protected step(index: number, by: -1 | 1): void {
    this.move_(index, index + by)
  }

  /** `from` and `to` are places on screen; an id with no product keeps its place in the stored list. */
  private move_(from: number, to: number): void {
    const rows = this.rows_()
    if (!rows[from] || !rows[to]) return
    const ids = this.ids_()
    this.ids_.set(moveProduct(ids, ids.indexOf(rows[from]._id), ids.indexOf(rows[to]._id)))
  }

  /** One `saveArea` with the draft's order; true when nothing is left unsaved. */
  async save(): Promise<boolean> {
    if (this.saving_()) return false
    if (!this.dirty_()) return true
    this.addPicked(this.picked_())
    this.saving_.set(true)
    const area = this.area()
    try {
      await this.service_.saveArea({
        _id: area._id,
        name: area.name,
        productIds: this.ids_(),
        ...(area.cadence && { cadence: area.cadence })
      })
      this.userMsg_.onSetSuccessMsg(this.translation_.translate('stk_area_editor_saved'))
      this.closed.emit()
      return true
    } catch (err) {
      this.logging_.error({
        event: 'crud.stock_area.save_error',
        message: 'Failed to save the products of a stock area',
        context: { err }
      })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('stk_area_editor_save_failed'))
      return false
    } finally {
      this.saving_.set(false)
    }
  }

  /** True when the panel may close: nothing changed, or the person agreed to drop the draft. */
  async confirmDiscard(): Promise<boolean> {
    if (!this.dirty_()) return true
    return this.confirm_.open('unsaved_changes_confirm', { variant: 'warning', saveLabel: 'leave_without_saving' })
  }

  async requestClose(): Promise<void> {
    if (this.saving_()) return
    if (await this.confirmDiscard()) this.closed.emit()
  }

  private focus_(selector: string): void {
    this.host_.nativeElement.querySelector<HTMLElement>(selector)?.focus()
  }
}
