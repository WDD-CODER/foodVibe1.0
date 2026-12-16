import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  OnInit,
  OnDestroy,
  WritableSignal,
  DestroyRef
} from '@angular/core'
import { notifyItemAdded } from 'src/app/core/utils/add-option.util'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { CommonModule } from '@angular/common'
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms'
import { Router } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { EquipmentDataService, ERR_DUPLICATE_EQUIPMENT_NAME } from '@services/equipment-data.service'
import { Equipment, EquipmentCategory } from '@models/equipment.model'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { UserService } from '@services/user.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { RequireAuthService } from 'src/app/core/utils/require-auth.util'
import { LoggingService } from '@services/logging.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { ListSelectionState } from 'src/app/shared/list-selection/list-selection.state'
import { TouchRowSelection } from 'src/app/shared/list-selection/touch-row-selection'
import { ListRowCheckboxComponent } from 'src/app/shared/list-selection/list-row-checkbox.component'
import { SelectionBarComponent } from 'src/app/shared/selection-bar/selection-bar.component'
import { BulkEditableField } from 'src/app/shared/selection-bar/bulk-editable-field.model'
import { useListState, StringParam, NullableBooleanParam, StringSetParam } from 'src/app/core/utils/list-state.util'
import { ClickOutSideDirective } from '@directives/click-out-side'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'
import { useCollapsibleCategories } from 'src/app/core/utils/collapsible-categories.util'
import { useIsDesktop } from 'src/app/core/utils/desktop-detection.util'
import { HeroFabService } from '@services/hero-fab.service'
import { TranslationKeyModalService, isTranslationKeyResult } from '@services/translation-key-modal.service'
import { EquipmentCategoryRegistryService } from '@services/equipment-category-registry.service'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { InputClearComponent } from 'src/app/shared/input-clear/input-clear.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { useListControls, matchesSearch } from 'src/app/core/utils/list-controls.util'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { scalingRuleFrom, scalingRuleErrors } from 'src/app/core/utils/scaling-rule.util'
import { useUnsavedChanges } from 'src/app/core/utils/unsaved-changes'
import type { PendingChangesComponent } from 'src/app/core/guards/pending-changes.guard'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

const ADD_NEW_CATEGORY_VALUE = '__add_new__'

type SortField = 'name' | 'category' | 'owned'
type EquipmentBulkField = 'category' | 'isConsumable'

@Component({
  selector: 'app-equipment-list',
  standalone: true,
  imports: [
    NameFitDirective,
    SelectOnFocusDirective,
    NumberBoxDirective,
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    LucideAngularModule,
    TranslatePipe,
    DisabledWhyDirective,
    LoaderComponent,
    EmptyStateComponent,
    ListShellComponent,
    CustomSelectComponent,
    ListRowCheckboxComponent,
    SelectionBarComponent,
    ClickOutSideDirective,
    RowActionsMenuComponent,
    ...COLUMN_CAROUSEL,
    InputClearComponent,
    ModalShellComponent,
    FormFieldComponent,
    TooltipDirective
  ],
  templateUrl: './equipment-list.component.html',
  styleUrl: './equipment-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EquipmentListComponent implements OnInit, OnDestroy, PendingChangesComponent {
  /** Declared columns (plan 746): consumable → scaling rule → category → owned quantity. */
  protected readonly columns: readonly ListColumn[] = [
    { id: 'name', track: '2fr', min: '11rem', phoneMin: '8rem', stay: true },
    { id: 'category', track: '1fr', min: '7rem', fall: 3 },
    { id: 'owned', track: '0.8fr', min: '4.5rem', fall: 4 },
    { id: 'scaling', track: '1.2fr', min: '8rem', fall: 2 },
    { id: 'consumable', track: '0.8fr', min: '5rem', fall: 1 },
    { id: 'actions', track: '80px', min: '80px', phoneTrack: '40px', phoneMin: '40px', stay: true },
    { id: 'select', track: 'auto', min: '1.75rem', phoneTrack: '28px', phoneMin: '28px', hideOnTouchPhone: true }
  ]

  protected readonly isLoggedIn = inject(UserService).isLoggedIn
  private readonly requireAuthService = inject(RequireAuthService)
  protected readonly equipmentData = inject(EquipmentDataService)
  private readonly router = inject(Router)
  private readonly heroFab = inject(HeroFabService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly fb = inject(FormBuilder)
  private readonly destroyRef = inject(DestroyRef)
  private readonly translationKeyModal = inject(TranslationKeyModalService)
  private readonly equipmentCategoryRegistry = inject(EquipmentCategoryRegistryService)

  protected searchQuery_ = signal('')
  /** Typed name from the add option (addNewChosen), read by the add flow (add-option rule 2). */
  protected readonly pendingAddName_ = signal('')
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void

  /** Row edit panel: inline on desktop, modal on tablet + mobile (plan 305 decision 2). */
  protected readonly isDesktop_ = useIsDesktop()

  /** The item behind editingId_/closingId_ — needed once the modal path renders the
   * panel outside the row @for loop (see shell-modal projection in the template). */
  protected readonly editingItem_ = computed(() => {
    const id = this.editingId_() ?? this.closingId_()
    if (!id) return null
    return this.filteredEquipment_().find((e) => e._id === id) ?? null
  })

  constructor() {
    void this.equipmentData.ensureLoaded() // plan 896: the page loads its own data (the route no longer blocks)
    const panel = useResponsivePanelState('inventory')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel

    this.buildEditForm()
    useListState('equipment', [
      { urlParam: 'q', signal: this.searchQuery_, serializer: StringParam },
      { urlParam: 'sort', signal: this.sortBy_, serializer: StringParam },
      { urlParam: 'order', signal: this.sortOrder_, serializer: StringParam },
      { urlParam: 'categories', signal: this.selectedCategories_, serializer: StringSetParam },
      { urlParam: 'consumable', signal: this.consumableFilter_, serializer: NullableBooleanParam }
    ])

    // Open a filter category whenever it gains a selection (e.g. restored from the URL).
    let hadCategories = false
    let hadConsumable = false
    effect(() => {
      const hasCategories = this.selectedCategories_().size > 0
      const hasConsumable = this.consumableFilter_() !== null
      if (hasCategories && !hadCategories) this.filterCategories.expandIfActive('category', true)
      if (hasConsumable && !hadConsumable) this.filterCategories.expandIfActive('is_consumable', true)
      hadCategories = hasCategories
      hadConsumable = hasConsumable
    })
  }

  ngOnInit(): void {
    this.heroFab.setPageActions(
      [{ labelKey: 'add_equipment', icon: 'plus', run: () => this.router.navigate(['/inventory/equipment/add']) }],
      'replace'
    )
  }

  ngOnDestroy(): void {
    this.heroFab.clearPageActions()
  }

  /** Selected categories; empty set = show all. */
  protected selectedCategories_ = signal<Set<EquipmentCategory>>(new Set())
  /** null = no filter, true = consumable only, false = non-consumable only. */
  protected consumableFilter_ = signal<boolean | null>(null)
  /** Filter-category open state: collapsed on mobile (≤1023px), expanded on desktop (plan 345). */
  protected readonly filterCategories = useCollapsibleCategories()
  protected sortBy_ = signal<SortField>('name')
  protected deletingId_ = signal<string | null>(null)
  protected sortOrder_ = signal<'asc' | 'desc'>('asc')
  protected readonly listControls = useListControls<SortField>({
    search: this.searchQuery_,
    sortBy: this.sortBy_,
    sortOrder: this.sortOrder_
  })
  protected editingId_ = signal<string | null>(null)
  protected closingId_ = signal<string | null>(null)
  protected selection = new ListSelectionState()
  protected touchSelect = new TouchRowSelection({ selection: this.selection, historyKey: 'equipmentSelection' })
  protected isSavingEdit_ = signal(false)

  protected editableFields_ = computed<BulkEditableField[]>(() => [
    {
      key: 'category',
      label: 'category',
      options: this.categories.map((c) => ({ value: c, label: c })),
      multi: false
    },
    {
      key: 'isConsumable',
      label: 'consumable',
      options: [
        { value: 'true', label: 'yes' },
        { value: 'false', label: 'no' }
      ],
      multi: false
    }
  ])
  protected editForm_!: FormGroup
  /** Plan 640: the popup's loading-rule switch (the three numbers show only while on) and its field errors. */
  protected scalingEnabled_ = signal(false)
  protected scalingErrors_ = signal<Record<string, string>>({})
  private isAsking_ = false
  /** The row panel's fields as loaded: a value changed and put back is not a change (plan 498). Idle while no row is open. */
  private readonly unsaved_ = useUnsavedChanges({
    form: () => this.editForm_,
    isSubmitted: () => this.editingId_() === null
  })

  protected hasActiveFilters_ = computed(() => {
    const cats = this.selectedCategories_()
    const cons = this.consumableFilter_()
    return cats.size > 0 || cons !== null
  })

  /** Only a load that worked may show rows or the no-equipment message (plan 779). */
  protected readonly loadState = computed(() => this.equipmentData.loadState_())

  protected onRetry(): void {
    void this.equipmentData.retryLoad()
  }

  protected filteredEquipment_ = computed(() => {
    let list = this.equipmentData.allEquipment_()
    const search = this.searchQuery_().trim()
    const cats = this.selectedCategories_()
    const consumableOnly = this.consumableFilter_()
    const sortBy = this.sortBy_()
    const order = this.sortOrder_()

    if (search) {
      list = list.filter((e) => matchesSearch(search, e.nameHebrew))
    }
    if (cats.size > 0) {
      list = list.filter((e) => cats.has(e.category))
    }
    if (consumableOnly !== null) {
      list = list.filter((e) => e.isConsumable === consumableOnly)
    }
    list = [...list].sort((a, b) => {
      let cmp = 0
      if (sortBy === 'name') {
        cmp = (a.nameHebrew ?? '').localeCompare(b.nameHebrew ?? '', 'he')
      } else if (sortBy === 'category') {
        cmp = (a.category ?? '').localeCompare(b.category ?? '')
      } else {
        cmp = (a.ownedQuantity ?? 0) - (b.ownedQuantity ?? 0)
      }
      return order === 'asc' ? cmp : -cmp
    })
    return list
  })

  /** Visible equipment IDs for header select-all. */
  protected filteredEquipmentIds_ = computed(() =>
    this.filteredEquipment_()
      .map((e) => e._id ?? '')
      .filter(Boolean)
  )

  protected categories: EquipmentCategory[] = [
    'heat_source',
    'tool',
    'container',
    'packaging',
    'infrastructure',
    'consumable'
  ]
  protected customCategories_ = signal<string[]>([])
  protected categoryOptions = computed(() => {
    const fixed = this.categories.map((c) => ({ value: c, label: c }))
    const persisted = this.equipmentCategoryRegistry.customCategories_()
    const hydrated = this.customCategories_()
    const merged = Array.from(new Set([...persisted, ...hydrated]))
    const custom = merged
      .filter((c) => !this.categories.includes(c as EquipmentCategory))
      .map((c) => ({ value: c, label: c }))
    return [...fixed, ...custom, { value: ADD_NEW_CATEGORY_VALUE, label: 'add_new_category' }]
  })

  private buildEditForm(): void {
    this.editForm_ = this.fb.group({
      nameHebrew: ['', [Validators.required]],
      category: ['tool', [Validators.required]],
      ownedQuantity: [1, [Validators.required, Validators.min(0)]],
      isConsumable: [false],
      notes: [''],
      scalingEnabled: [false],
      perGuests: [null],
      minQuantity: [1],
      maxQuantity: [null]
    })
    this.editForm_
      .get('scalingEnabled')!
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((on: boolean) => this.scalingEnabled_.set(!!on))
  }

  private hydrateEditForm(e: Equipment): void {
    const cat = (e.category ?? 'tool') as string
    if (cat && cat !== ADD_NEW_CATEGORY_VALUE && !this.categories.includes(cat as EquipmentCategory)) {
      this.customCategories_.update((list) => (list.includes(cat) ? list : [...list, cat]))
    }
    this.lastCategory_.set(cat && cat !== ADD_NEW_CATEGORY_VALUE ? cat : 'tool')
    const hasRule = (e.scalingRule?.perGuests ?? 0) > 0
    this.editForm_.patchValue({
      nameHebrew: e.nameHebrew ?? '',
      category: cat,
      ownedQuantity: e.ownedQuantity ?? 0,
      isConsumable: e.isConsumable ?? false,
      notes: e.notes ?? '',
      scalingEnabled: hasRule,
      perGuests: hasRule ? e.scalingRule!.perGuests : null,
      minQuantity: hasRule ? e.scalingRule!.minQuantity : 1,
      maxQuantity: hasRule ? (e.scalingRule!.maxQuantity ?? null) : null
    })
    this.scalingEnabled_.set(hasRule)
    this.scalingErrors_.set({})
    this.unsaved_.markSaved()
  }

  /** True while a row panel is open and holds a really changed value (the leave guard asks). */
  hasRealChanges(): boolean {
    return this.editingId_() !== null && this.unsaved_.hasChanges()
  }

  /** The leave question's «שמור וצא»: saves the open row panel. */
  async saveAndWait(): Promise<boolean> {
    const ok = await this.saveCurrentInlineEdit()
    if (ok) this.unsaved_.markSaved()
    return ok
  }

  /** Last non-sentinel category used so we can restore when user cancels add-new. */
  private lastCategory_ = signal<string>('tool')

  protected onCategoryValueChange(value: string, context: 'inline'): void {
    if (value === ADD_NEW_CATEGORY_VALUE) {
      void this.openAddNewCategory(context)
      return
    }
    this.lastCategory_.set(value)
    if (context === 'inline') {
      this.editForm_.patchValue({ category: value })
    }
  }

  /** Add a category: always the key window, prefilled with the typed name (rule W); cancel restores the previous category. */
  protected async openAddNewCategory(context: 'inline'): Promise<void> {
    const previousCategory = this.lastCategory_()
    const typed = this.pendingAddName_()
    this.pendingAddName_.set('')
    let keyToUse = ''
    const modalResult = await this.translationKeyModal.open(typed.trim(), 'category')
    if (isTranslationKeyResult(modalResult)) {
      this.translation.addKeyAndHebrew(modalResult.englishKey, modalResult.hebrewLabel)
      keyToUse = modalResult.englishKey
      notifyItemAdded(this.userMsg, (k) => this.translation.translate(k), modalResult.hebrewLabel)
    }
    if (keyToUse) {
      if (!this.customCategories_().includes(keyToUse)) {
        this.customCategories_.update((list) => [...list, keyToUse])
      }
      void this.equipmentCategoryRegistry.addCategory(keyToUse)
      if (context === 'inline') {
        this.lastCategory_.set(keyToUse)
        this.editForm_.patchValue({ category: keyToUse })
      }
    } else if (context === 'inline') {
      this.editForm_.patchValue({ category: previousCategory })
    }
  }

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  protected toggleCategory(cat: EquipmentCategory): void {
    this.selectedCategories_.update((set) => {
      const next = new Set(set)
      if (next.has(cat)) next.delete(cat)
      else next.add(cat)
      return next
    })
  }

  protected clearAllFilters(): void {
    this.listControls.clearAll(
      () => this.selectedCategories_.set(new Set()),
      () => this.consumableFilter_.set(null)
    )
  }

  protected setSort(field: SortField): void {
    this.listControls.setSort(field)
  }

  protected onAdd(): void {
    this.router.navigate(['/inventory/equipment/add'])
  }

  protected onRowClick(item: Equipment, event: MouseEvent): void {
    if (this.touchSelect.consumeClick()) return
    const el = event.target as HTMLElement
    if (
      el.closest('button') ||
      el.closest('a') ||
      el.closest('.inline-edit-panel') ||
      el.closest('app-list-row-checkbox')
    )
      return
    if (this.selection.selectionMode()) {
      this.selection.toggle(item._id ?? '')
      return
    }
    if (this.editingId_() === item._id) {
      void this.onInlinePanelClickOutside()
      return
    }
    void this.onEdit(item)
  }

  protected toggleRowEdit(item: Equipment): void {
    if (this.editingId_() === item._id) {
      void this.onInlinePanelClickOutside()
    } else {
      void this.onEdit(item)
    }
  }

  async onEdit(item: Equipment): Promise<void> {
    if (!this.requireAuthService.requireAuth()) return
    const currentId = this.editingId_()
    if (currentId !== null && currentId !== item._id && !(await this.mayLeaveRowPanel_())) return
    this.editingId_.set(item._id)
    this.hydrateEditForm(item)
  }

  /** Plan 624: "N guests · min X–Y" for an item with a loading-list rule, a dash for none. */
  protected scalingSummary(item: Equipment): string {
    const rule = item.scalingRule
    if (!rule || !(rule.perGuests > 0)) return this.translation.translate('no_scaling')
    const range = rule.maxQuantity !== undefined ? `${rule.minQuantity}–${rule.maxQuantity}` : String(rule.minQuantity)
    return this.translation
      .translate('scaling_summary')
      .replace('{n}', String(rule.perGuests))
      .replace('{range}', range)
  }

  private async saveCurrentInlineEdit(): Promise<boolean> {
    const id = this.editingId_()
    if (!id || this.editForm_.invalid) return false
    const equipment = this.equipmentData.allEquipment_().find((e) => e._id === id)
    if (!equipment) return false
    const ruleErrors = scalingRuleErrors(this.editForm_.getRawValue())
    this.scalingErrors_.set(ruleErrors)
    if (Object.keys(ruleErrors).length > 0) return false
    this.isSavingEdit_.set(true)
    try {
      const v = this.editForm_.getRawValue()
      const now = Date.now()
      const updated: Equipment = {
        ...equipment,
        nameHebrew: v.nameHebrew,
        category: v.category as EquipmentCategory,
        ownedQuantity: Number(v.ownedQuantity),
        isConsumable: !!v.isConsumable,
        notes: v.notes ?? undefined,
        updatedAt: now
      }
      const rule = scalingRuleFrom(v, !!equipment.scalingRule)
      if (rule) updated.scalingRule = rule
      await this.equipmentData.updateEquipment(updated)
      return true
    } catch (err) {
      this.logging.error({ event: 'equipment.save_error', message: 'Equipment save error', context: { err } })
      const msg =
        err instanceof Error && err.message === ERR_DUPLICATE_EQUIPMENT_NAME
          ? this.translation.translate('duplicate_equipment_name')
          : this.translation.translate('save_failed')
      this.userMsg.onSetErrorMsg(msg)
      return false
    } finally {
      this.isSavingEdit_.set(false)
    }
  }

  private closeWithAnimation(): void {
    const id = this.editingId_()
    if (!id) return
    this.closingId_.set(id)
    setTimeout(() => {
      if (this.closingId_() === id) {
        this.editingId_.set(null)
        this.closingId_.set(null)
      }
    }, 200)
  }

  protected async onInlineSave(): Promise<void> {
    const ok = await this.saveAndWait()
    if (ok) this.closeWithAnimation()
  }

  protected onInlineCancel(): void {
    this.closeWithAnimation()
  }

  /** Close inline panel on click outside; confirm if form has unsaved changes.
   * The explicit Cancel button (onInlineCancel) skips this — matching the same
   * split already established in supplier-list.component.ts: a deliberate Cancel
   * click doesn't need re-confirming, only an accidental outside-click does. */
  protected async onInlinePanelClickOutside(): Promise<void> {
    if (!(await this.mayLeaveRowPanel_())) return
    this.closeWithAnimation()
  }

  /**
   * True when the row panel may close: nothing really changed, or the user chose save / leave without saving.
   * While the question is open the panel stays open and every other accidental way out (a click on the question
   * itself counts as «outside» the panel) is ignored, so one tap never asks twice or closes the panel behind it.
   */
  private async mayLeaveRowPanel_(): Promise<boolean> {
    if (this.isAsking_) return false
    if (!this.hasRealChanges()) return true
    this.isAsking_ = true
    try {
      const answer = await this.askAboutChanges_()
      if (answer === 'cancel') return false
      return answer === 'confirm' || (await this.saveAndWait())
    } finally {
      // The tap that answered the question also reaches the click-outside listener: keep ignoring it one tick.
      setTimeout(() => (this.isAsking_ = false))
    }
  }

  /** Stay / save and leave / leave without saving — the one question for every accidental way out of the row panel. */
  private askAboutChanges_(): Promise<'cancel' | 'confirm' | 'save'> {
    return this.confirmModal.openTernary('unsaved_changes_confirm', {
      variant: 'warning',
      saveLabel: 'leave_without_saving',
      saveButtonLabel: 'save_and_leave'
    })
  }

  async onDelete(item: Equipment): Promise<void> {
    if (!this.requireAuthService.requireAuth()) return
    if (
      !(await this.confirmModal.open(
        this.translation.translate('confirm_delete_equipment_named').replace('{name}', item.nameHebrew ?? ''),
        {
          variant: 'danger'
        }
      ))
    )
      return
    this.deletingId_.set(item._id)
    try {
      await this.equipmentData.deleteEquipment(item._id)
    } catch (e) {
      this.logging.error({ event: 'equipment.list_error', message: 'Equipment list error', context: { err: e } })
    } finally {
      this.deletingId_.set(null)
    }
  }

  protected async onBulkEdit(event: { field: string; value: string; ids: string[] }): Promise<void> {
    const field = event.field as EquipmentBulkField
    const equipment = this.equipmentData.allEquipment_()
    for (const id of event.ids) {
      const item = equipment.find((e) => e._id === id)
      if (!item) continue
      let updated: Equipment
      if (field === 'category') {
        updated = { ...item, category: event.value as EquipmentCategory }
      } else {
        updated = { ...item, isConsumable: event.value === 'true' }
      }
      void this.equipmentData.updateEquipment(updated)
    }
  }

  protected async onBulkDeleteSelected(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    if (!this.requireAuthService.requireAuth()) return
    const message = this.translation.translate('confirm_bulk_delete_equipment').replace('{n}', String(ids.length))
    if (!(await this.confirmModal.open(message, { variant: 'danger' }))) return
    for (const id of ids) {
      this.deletingId_.set(id)
      try {
        await this.equipmentData.deleteEquipment(id)
      } catch (e) {
        this.logging.error({ event: 'equipment.list_error', message: 'Equipment list error', context: { err: e } })
      } finally {
        this.deletingId_.set(null)
      }
    }
    this.selection.clear()
  }

  protected onClearSearch(input: HTMLInputElement): void {
    this.listControls.onClearSearch(input)
  }

  protected onSearchEscape(event: Event, input: HTMLInputElement): void {
    this.listControls.onSearchEscape(event, input)
  }
}
