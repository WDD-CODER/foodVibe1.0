import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { STOCK_AREA_NAME_MAX, type StockAreaCadence } from '@schemas/entities/stock-area.schema'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { LoggingService } from '@services/logging.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { StockAreaService } from '../stock-area.service'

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
  /** Why the name cannot be saved (a dictionary key), or null. */
  nameError: string | null
}

const nameKey = (name: string): string => name.trim().toLocaleLowerCase()
const snapshotOf = (a: EditArea): string => JSON.stringify([a.name.trim(), a.cadence])

/** Plans 863/892: the owner's storage areas — add, rename, rhythm, delete. Their products are edited on the count page. */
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
    TooltipDirective,
    DisabledWhyDirective
  ],
  templateUrl: './stock-areas-dialog.component.html',
  styleUrl: './stock-areas-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StockAreasDialogComponent {
  private readonly service_ = inject(StockAreaService)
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
  protected readonly saving_ = signal(false)

  protected readonly views_ = computed<AreaView[]>(() =>
    this.areas_().map((area) => ({ area, nameError: this.nameError_(area.name, area.key) }))
  )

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

  protected async deleteArea(area: EditArea): Promise<void> {
    const yes = await this.confirm_.open('stk_area_delete_confirm', { variant: 'danger', saveLabel: 'stk_area_delete' })
    if (!yes) return
    if (area._id) this.removed_.update((ids) => [...ids, area._id!])
    this.areas_.update((list) => list.filter((a) => a.key !== area.key))
  }

  private storedProductIds_(area: EditArea): string[] {
    return this.service_.areasSorted_().find((a) => a._id === area._id)?.productIds ?? area.productIds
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
          // The products are not the popup's: an existing area keeps what is stored now.
          productIds: this.storedProductIds_(area),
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
