import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  OnInit,
  OnDestroy,
  WritableSignal
} from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { SupplierDataService } from '@services/supplier-data.service'
import { ProductDataService } from '@services/product-data.service'
import { MasterPushService } from '@services/master-push.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { TranslationService } from '@services/translation.service'
import { Supplier } from '@models/supplier.model'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { PermissionService } from '@services/permission.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { LoggingService } from '@services/logging.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { ListSelectionState } from 'src/app/shared/list-selection/list-selection.state'
import { TouchRowSelection } from 'src/app/shared/list-selection/touch-row-selection'
import { ListRowCheckboxComponent } from 'src/app/shared/list-selection/list-row-checkbox.component'
import { SelectionBarComponent } from 'src/app/shared/selection-bar/selection-bar.component'
import { BulkEditableField } from 'src/app/shared/selection-bar/bulk-editable-field.model'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { useListState, StringParam, BooleanParam, NumberSetParam } from 'src/app/core/utils/list-state.util'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { HeroFabService } from '@services/hero-fab.service'
import { getSupplierIds } from '@utils/product-source.util'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'
import { useListControls, matchesSearch } from 'src/app/core/utils/list-controls.util'

const DAY_LABELS = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat']
type SupplierBulkField = 'deliveryDays' | 'leadTimeDays'

@Component({
  selector: 'app-supplier-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    LoaderComponent,
    ListShellComponent,
    ListRowCheckboxComponent,
    SelectionBarComponent,
    EmptyStateComponent,
    RowActionsMenuComponent,
    ...COLUMN_CAROUSEL,
    InputClearComponent,
    TooltipDirective,
    NameFitDirective
  ],
  templateUrl: './supplier-list.component.html',
  styleUrl: './supplier-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SupplierListComponent implements OnInit, OnDestroy {
  /** Declared columns (plan 746): linked products → lead time → minimum order → delivery days → contact → phone. */
  protected readonly columns: readonly ListColumn[] = [
    { id: 'name', track: '2fr', min: '11rem', phoneMin: '8rem', stay: true },
    { id: 'min-order', track: '0.8fr', min: '6rem', fall: 3 },
    { id: 'contact', track: '1fr', min: '7rem', fall: 5 },
    { id: 'phone', track: '1fr', min: '9rem', fall: 6 },
    { id: 'delivery', track: '0.8fr', min: '6rem', fall: 4 },
    { id: 'lead', track: '0.8fr', min: '4.5rem', fall: 2 },
    { id: 'linked', track: '0.8fr', min: '4.5rem', fall: 1 },
    { id: 'actions', track: '80px', min: '80px', phoneTrack: '40px', phoneMin: '40px', stay: true },
    { id: 'select', track: 'auto', min: '1.75rem', phoneTrack: '28px', phoneMin: '28px', hideOnTouchPhone: true }
  ]

  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  protected readonly supplierData = inject(SupplierDataService)
  private readonly kitchenState = inject(KitchenStateService)
  private readonly heroFab = inject(HeroFabService)
  private readonly translation = inject(TranslationService)
  private readonly router = inject(Router)
  private readonly requireAuthService = inject(RequireAuthService)
  private readonly logging = inject(LoggingService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly productData = inject(ProductDataService)
  private readonly masterPush = inject(MasterPushService)
  private readonly permission = inject(PermissionService)
  private readonly userMsg = inject(UserMsgService)

  /** Plan 918: suppliers are business-wide, so staff only read them (a translation key, or null). */
  protected readonly staffLock_ = computed(() => this.permission.lockReason('create', { type: 'suppliers' }))
  /** Why the add, edit and delete buttons cannot be used (a translation key), or null when they can. */
  protected readonly lockWhy_ = computed(() => (this.isLoggedIn() ? this.staffLock_() : 'sign_in_to_use'))

  protected searchQuery_ = signal('')
  protected readonly listControls = useListControls<never>({ search: this.searchQuery_ })
  protected deletingId_ = signal<string | null>(null)
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void

  protected selection = new ListSelectionState()
  protected touchSelect = new TouchRowSelection({ selection: this.selection, historyKey: 'supplierSelection' })

  protected editableFields_: BulkEditableField[] = [
    {
      key: 'deliveryDays',
      label: 'delivery_days',
      options: DAY_LABELS.map((label, i) => ({ value: String(i), label })),
      multi: true
    },
    {
      key: 'leadTimeDays',
      label: 'lead_time',
      options: ['1', '2', '3', '5', '7', '10', '14', '21', '30'].map((d) => ({ value: d, label: d })),
      multi: false
    }
  ]

  constructor() {
    const panel = useResponsivePanelState('suppliers')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel

    useListState('suppliers', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'days', signal: this.selectedDays_, serializer: NumberSetParam },
      { urlParam: 'linkedOnly', signal: this.hasLinkedOnly_, serializer: BooleanParam }
    ])

    // Open the delivery-days category whenever it gains a selection (e.g. restored from the URL).
    let hadDays = false
    effect(() => {
      const hasDays = this.selectedDays_().size > 0
      if (hasDays && !hadDays) this.filterCategories.expandIfActive('delivery_days', true)
      hadDays = hasDays
    })
  }

  ngOnInit(): void {
    this.heroFab.setPageActions([{ labelKey: 'add_supplier', icon: 'plus', run: () => this.onAdd() }], 'replace')
  }

  ngOnDestroy(): void {
    this.heroFab.clearPageActions()
  }

  /** Delivery days to filter (0=Sun .. 6=Sat). Empty set = show all. */
  protected selectedDays_ = signal<Set<number>>(new Set())
  protected hasLinkedOnly_ = signal(false)
  /** Filter-category open state: collapsed on mobile (≤1023px), expanded on desktop (plan 345). */
  protected readonly filterCategories = useCollapsibleCategories()

  protected isEmptyList_ = computed(() => this.supplierData.allSuppliers_().length === 0)

  /** Only a load that worked may show rows or the empty message (plan 779). */
  protected readonly loadState = computed(() => this.supplierData.loadState_())

  protected onRetry(): void {
    void this.supplierData.retryLoad()
  }

  protected hasActiveFilters_ = computed(() => {
    const days = this.selectedDays_()
    const linked = this.hasLinkedOnly_()
    return days.size > 0 || linked
  })

  protected filteredSuppliers_ = computed(() => {
    let list = this.supplierData.allSuppliers_()
    const search = this.searchQuery_().trim()
    const days = this.selectedDays_()
    const linkedOnly = this.hasLinkedOnly_()

    if (search) {
      list = list.filter((s) => matchesSearch(search, s.nameHebrew, s.contactPerson))
    }
    if (days.size > 0) {
      list = list.filter((s) => (s.deliveryDays ?? []).some((d) => days.has(d)))
    }
    if (linkedOnly) {
      list = list.filter((s) => this.linkedProductCount_(s._id) > 0)
    }
    return [...list].sort((a, b) => (a.nameHebrew ?? '').localeCompare(b.nameHebrew ?? '', 'he'))
  })

  /** Visible supplier IDs for header select-all. */
  protected filteredSupplierIds_ = computed(() =>
    this.filteredSuppliers_()
      .map((s) => s._id ?? '')
      .filter(Boolean)
  )

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  protected toggleDay(day: number): void {
    this.selectedDays_.update((set) => {
      const next = new Set(set)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })
  }

  protected clearAllFilters(): void {
    this.listControls.clearAll(
      () => this.selectedDays_.set(new Set()),
      () => this.hasLinkedOnly_.set(false)
    )
  }

  protected linkedProductCount_(supplierId: string): number {
    return this.kitchenState.products_().filter((p) => getSupplierIds(p).includes(supplierId)).length
  }

  /** For the actions that have no button of their own to lock (the round button, the selection bar): says why not. */
  private refusedForStaff_(): boolean {
    const key = this.staffLock_()
    if (key) this.userMsg.onSetErrorMsg(this.translation.translate(key))
    return key !== null
  }

  protected onAdd(): void {
    if (!this.requireAuthService.requireAuth() || this.refusedForStaff_()) return
    this.router.navigate(['/suppliers/add'])
  }

  protected onRowClick(item: Supplier, event: MouseEvent): void {
    if (this.touchSelect.consumeClick()) return
    const el = event.target as HTMLElement
    if (el.closest('button') || el.closest('a') || el.closest('app-list-row-checkbox')) return
    if (this.selection.selectionMode()) {
      this.selection.toggle(item._id ?? '')
      return
    }
    this.onEdit(item)
  }

  protected onEdit(item: Supplier): void {
    if (!this.requireAuthService.requireAuth()) return
    this.router.navigate(['/suppliers/edit', item._id])
  }

  async onDelete(item: Supplier): Promise<void> {
    if (!this.requireAuthService.requireAuth()) return
    const count = this.linkedProductCount_(item._id)
    if (!(await this.confirmDelete_(count, 'confirm_delete_supplier', this.masterPush.willAskDeleteScope(item)))) return
    const scope = await this.masterPush.askDeleteScope(item, { entity: 'supplier' })
    if (scope === 'cancel') return
    this.deletingId_.set(item._id)
    try {
      await this.deleteSupplier_(item, scope === 'everyone')
    } finally {
      this.deletingId_.set(null)
    }
  }

  protected async onBulkDeleteSelected(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    if (!this.requireAuthService.requireAuth() || this.refusedForStaff_()) return
    const idSet = new Set(ids)
    const count = this.kitchenState.products_().filter((p) => getSupplierIds(p).some((id) => idSet.has(id))).length
    const suppliers = this.supplierData.allSuppliers_().filter((s) => idSet.has(s._id))
    // askDeleteScope only inspects _masterId, so the first master-linked supplier is enough.
    const masterLinked = suppliers.find((s) => s._masterId) ?? null
    const fallback = this.translation.translate('confirm_bulk_delete_suppliers').replace('{n}', String(ids.length))
    if (!(await this.confirmDelete_(count, fallback, this.masterPush.willAskDeleteScope(masterLinked)))) return
    const scope = await this.masterPush.askDeleteScope(masterLinked, { entity: 'supplier', count: ids.length })
    if (scope === 'cancel') return
    for (const supplier of suppliers) {
      this.deletingId_.set(supplier._id)
      try {
        await this.deleteSupplier_(supplier, scope === 'everyone')
      } finally {
        this.deletingId_.set(null)
      }
    }
    this.selection.clear()
  }

  /**
   * In use → the warning with the linked-product count. Not in use → a plain "are you sure",
   * skipped when the admin scope prompt follows anyway (one dialog, not two — plan 365).
   */
  private async confirmDelete_(
    linkedCount: number,
    plainMessage: string,
    scopePromptFollows: boolean
  ): Promise<boolean> {
    if (linkedCount > 0) {
      // Plan 913: the dialog says what the delete does and that a restore from the bin undoes it.
      const warning = this.translation
        .translate('supplier_delete_in_use_restorable')
        .replace('{n}', String(linkedCount))
      return this.confirmModal.open(warning, { variant: 'warning', saveLabel: 'delete' })
    }
    if (scopePromptFollows) return true
    return this.confirmModal.open(plainMessage, { variant: 'danger', saveLabel: 'delete' })
  }

  /** Deletes one supplier; the server also unlinks it from the user's products (plan 366). */
  private async deleteSupplier_(supplier: Supplier, everyone: boolean): Promise<void> {
    try {
      // Before the own delete: the server finds the master through the caller's own copy.
      if (everyone && supplier._masterId) await this.masterPush.deleteSupplierFromMaster(supplier)
      await this.supplierData.removeSupplier(supplier._id)
      this.productData.unlinkSuppliersLocally([supplier._id])
    } catch (e) {
      this.logging.error({ event: 'supplier.list_error', message: 'Supplier list error', context: { err: e } })
    }
  }

  protected async onBulkEdit(event: { field: string; value: string; ids: string[] }): Promise<void> {
    const field = event.field as SupplierBulkField
    const suppliers = this.supplierData.allSuppliers_()
    for (const id of event.ids) {
      const supplier = suppliers.find((s) => s._id === id)
      if (!supplier) continue
      let updated: Supplier
      if (field === 'deliveryDays') {
        const day = parseInt(event.value, 10)
        const current = supplier.deliveryDays ?? []
        if (current.includes(day)) continue
        updated = { ...supplier, deliveryDays: [...current, day] }
      } else {
        updated = { ...supplier, leadTimeDays: parseInt(event.value, 10) }
      }
      void this.supplierData.updateSupplier(updated)
    }
  }

  /** Min-order cell: "₪500", or "—" when empty or 0 (plan 361). */
  protected minOrderDisplay(value: number | null | undefined): string {
    return value ? `₪${value}` : '—'
  }

  protected deliveryDaysDisplay(days: number[] | undefined): string {
    if (!days?.length) return '—'
    return days.map((d) => this.translation.translate(DAY_LABELS[d]) || String(d)).join(', ')
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }
}
