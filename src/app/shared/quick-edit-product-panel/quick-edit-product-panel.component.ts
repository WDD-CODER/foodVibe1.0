import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { CommonModule } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { ProductDataService } from '@services/product-data.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { LoggingService } from '@services/logging.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { Product, ProductSource } from '@models/product.model'
import { Supplier } from '@models/supplier.model'
import { getEffectivePrice, getSupplierIds } from '@utils/product-source.util'
import { chooseSupplier } from 'src/app/core/engine/supplier-choice'
import { isProductNameTaken } from 'src/app/core/utils/product-name-error.util'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { ModalShellComponent } from '../modal-shell/modal-shell.component'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { DisabledWhyDirective } from '../tooltip/disabled-why.directive'
import { ChipSearchDropdownComponent } from '../chip-search-dropdown/chip-search-dropdown.component'

@Component({
  selector: 'app-quick-edit-product-panel',
  standalone: true,
  imports: [
    NumberBoxDirective,
    CommonModule,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    SelectOnFocusDirective,
    ChipSearchDropdownComponent,
    DisabledWhyDirective
  ],
  templateUrl: './quick-edit-product-panel.component.html',
  styleUrl: './quick-edit-product-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'onEscape($event)' }
})
export class QuickEditProductPanelComponent {
  /** Set when the panel sits inside a popup: the popup shell owns Escape and the discard question there. */
  private readonly shell_ = inject(ModalShellComponent, { optional: true })
  private readonly confirmModal = inject(ConfirmModalService)
  private readonly productData = inject(ProductDataService)
  private readonly unitRegistry = inject(UnitRegistryService)
  private readonly metadataRegistry = inject(MetadataRegistryService)
  private readonly kitchenState = inject(KitchenStateService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  private readonly logging = inject(LoggingService)
  private readonly addSupplierFlow = inject(AddSupplierFlowService)

  // INPUTS / OUTPUTS
  product = input.required<Product>()
  tier = input.required<'invalid' | 'incomplete'>()
  closing = input<boolean>(false)
  /** Plan 810: the supplier chosen on the recipe row; when the product has it, the panel starts with its chip marked. */
  startSupplierId = input<string | null>(null)

  saved = output<void>()
  cancelled = output<void>()
  openFullEdit = output<void>()

  // FORM STATE
  protected name = signal('')
  protected baseUnit_ = signal('')
  protected category = signal('')
  /** What the price box shows: the marked suppliers' shared price or their average, the general price when none is marked. */
  protected price_ = signal<number | null>(0)
  /** Plan 807: the average of the marked suppliers' different prices, as last shown in the box; null when they agree. */
  protected average_ = signal<number | null>(null)
  /** True while the box shows that average (the «ממוצע» label); typing another price hides it. */
  protected isAverageShown_ = computed(() => this.average_() !== null && this.price_() === this.average_())
  protected selectedSupplierIds_ = signal<string[]>([])
  protected error_ = signal<string | null>(null)
  protected isSubmitting_ = signal(false)
  protected nameError_ = signal('')
  protected unitError_ = signal('')
  /** True while the inline discard question is open, so a second close does not ask again. */
  private isAsking_ = false
  /** True once the fields were filled from the product (plan 785): before that the required input must not be read. */
  private readonly isFilled_ = signal(false)

  /** The marked supplier chips (plans 787, 804): the typed price is saved to each of them; none = the general price. */
  protected focusIds_ = signal<string[]>([])
  /** Prices typed per supplier, only those that differ from the saved one. */
  /** The chips marked when the panel opened (plan 810): not a change. */
  private readonly initialFocusIds_ = signal<string[]>([])
  private readonly ownEdits_ = signal<Record<string, number>>({})
  /** The general price typed with no chip marked; null while it is as loaded. */
  private readonly generalEdit_ = signal<number | null>(null)
  /** The marked suppliers' typed prices when the average was shown: typing the average again puts them back. */
  private averageBase_: Record<string, number | undefined> = {}
  /** Plan 809: the typed prices as they were when the price box got focus; leaving the box asks when they differ. */
  private editsAtFocus_: Record<string, number> = {}
  /** True while the price question is open, so Save waits for the answer. */
  private isAskingPrice_ = false
  /** The product's suppliers (as picked in the panel), shown as chips. */
  protected ownSuppliers_ = computed(() => {
    const all = this.suppliers_()
    return this.selectedSupplierIds_()
      .map((id) => all.find((s) => s._id === id))
      .filter((s): s is Supplier => !!s)
  })

  /** Plan 809: the product's priced suppliers' prices; with no chip marked the box shows their average, locked. */
  private readonly pricedSupplierPrices_ = computed(() =>
    this.selectedSupplierIds_()
      .map((id) => this.ownEdits_()[id] ?? this.savedSupplierPrice_(id))
      .filter((price) => price > 0)
  )
  protected isPriceLocked_ = computed(() => this.focusIds_().length === 0 && this.pricedSupplierPrices_().length > 0)
  /** The reason the price box is locked (translated), or null while it can be typed in. */
  protected priceLockedWhy_ = computed(() =>
    this.isPriceLocked_() ? this.translation.translate('why_qep_mark_supplier_for_price') : null
  )

  protected isDirty_ = computed(() => {
    const p = this.product()
    const suppliersSorted = [...this.selectedSupplierIds_()].sort().join(',')
    const originalSuppliersSorted = [...getSupplierIds(p)].sort().join(',')
    return (
      this.name() !== (p.nameHebrew ?? '') ||
      this.baseUnit_() !== (p.baseUnit ?? '') ||
      this.category() !== (p.categories?.[0] ?? '') ||
      suppliersSorted !== originalSuppliersSorted ||
      [...this.focusIds_()].sort().join(',') !== [...this.initialFocusIds_()].sort().join(',') ||
      this.generalEdit_() !== null ||
      this.selectedSupplierIds_().some((id) => id in this.ownEdits_())
    )
  })

  // VIEW REFS for focus management
  protected nameRef = viewChild<ElementRef<HTMLInputElement>>('nameInput')
  protected priceRef = viewChild<ElementRef<HTMLInputElement>>('priceInput')

  // OPTIONS
  protected unitKeys_ = this.unitRegistry.allUnitKeys_
  protected categories = this.metadataRegistry.allCategories_
  protected suppliers_ = this.kitchenState.suppliers_

  protected baseUnitOptions_ = computed(() => this.unitKeys_().map((k) => ({ value: k, label: k })))

  protected categoryOptions_ = computed(() => this.categories().map((c) => ({ value: c, label: c })))

  /** Every supplier is listed in the search field; the product's own ones carry a tick, and picking one removes it. */
  protected supplierIds_ = computed(() => this.suppliers_().map((s) => s._id))
  protected readonly supplierLabel_ = (id: string): string => {
    const name = this.suppliers_().find((s) => s._id === id)?.nameHebrew ?? id
    return this.selectedSupplierIds_().includes(id) ? `${name} ✓` : name
  }

  constructor() {
    // Pre-fill fields whenever the product input changes
    effect(() => {
      const p = this.product()
      this.name.set(p.nameHebrew ?? '')
      this.baseUnit_.set(p.baseUnit ?? '')
      this.category.set(p.categories?.[0] ?? '')
      this.price_.set(this.loadedGeneralPrice_(p))
      this.focusIds_.set([])
      this.initialFocusIds_.set([])
      this.ownEdits_.set({})
      this.generalEdit_.set(null)
      this.average_.set(null)
      this.averageBase_ = {}
      this.selectedSupplierIds_.set([...getSupplierIds(p)])
      untracked(() => {
        const start = this.startSupplierId()
        if (start && this.selectedSupplierIds_().includes(start) && this.savedSupplierPrice_(start) > 0) {
          this.focusIds_.set([start])
          this.initialFocusIds_.set([start])
        }
        this.showPrice_()
      })
      this.error_.set(null)
      this.isSubmitting_.set(false)
      this.nameError_.set('')
      this.unitError_.set('')
      this.isFilled_.set(true)
    })

    // Auto-focus the relevant field based on tier
    effect(() => {
      const t = this.tier()
      // Use setTimeout to allow the view to render before focusing
      setTimeout(() => {
        if (t === 'invalid') {
          this.nameRef()?.nativeElement?.focus()
        } else {
          this.priceRef()?.nativeElement?.focus()
        }
      }, 50)
    })
  }

  /** Mark or unmark a supplier chip; any number can be marked, none marked = the general price. */
  protected onMarkSupplier(id: string): void {
    this.focusIds_.update((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
    this.showPrice_()
  }

  protected onPriceInput(value: number | null): void {
    const price = Math.max(0, Number(value) || 0)
    this.price_.set(value === null ? null : price)
    const ids = this.focusIds_()
    if (!ids.length) {
      this.generalEdit_.set(price === this.loadedGeneralPrice_(this.product()) ? null : price)
      return
    }
    const edits = { ...this.ownEdits_() }
    const isBackToAverage = value !== null && price === this.average_()
    for (const id of ids) {
      // Typing the shown average again (plan 807): each marked supplier keeps its own price, nothing is written.
      const wanted = isBackToAverage ? this.averageBase_[id] : price
      if (wanted === undefined || wanted === this.savedSupplierPrice_(id)) delete edits[id]
      else edits[id] = wanted
    }
    this.ownEdits_.set(edits)
  }

  protected onPriceFocus(): void {
    this.editsAtFocus_ = { ...this.ownEdits_() }
  }

  /** Plan 809: leaving the price box after a change to marked suppliers' prices asks; "no" puts the old prices back. */
  protected async onPriceBlur(): Promise<boolean> {
    const count = this.focusIds_().length
    if (this.isAskingPrice_ || !count) return true
    const now = this.ownEdits_()
    const before = this.editsAtFocus_
    const keys = new Set([...Object.keys(now), ...Object.keys(before)])
    if ([...keys].every((id) => now[id] === before[id])) return true
    this.isAskingPrice_ = true
    const isConfirmed = await this.confirmModal.open(
      count > 1 ? 'confirm_price_all_marked' : 'confirm_price_one_marked',
      { variant: 'warning' }
    )
    this.isAskingPrice_ = false
    if (isConfirmed) {
      this.editsAtFocus_ = { ...now }
      return true
    }
    this.ownEdits_.set({ ...before })
    this.showPrice_()
    this.priceRef()?.nativeElement?.focus()
    return false
  }

  /** Enter in the price box leaves it (asking when needed), then saves. */
  protected async onPriceEnter(event: Event): Promise<void> {
    event.preventDefault()
    if (await this.onPriceBlur()) await this.onSave()
  }

  /** A pick in the search field: a supplier the product has is removed (its mark clears), any other is added. */
  protected onSupplierPicked(id: string): void {
    if (!this.selectedSupplierIds_().includes(id)) {
      this.addSupplier_(id)
      return
    }
    this.selectedSupplierIds_.update((ids) => ids.filter((other) => other !== id))
    this.focusIds_.update((ids) => ids.filter((other) => other !== id))
    this.showPrice_()
  }

  /** «Add new supplier», as on the product page: the shared flow, then the new supplier joins the product. */
  protected async onAddNewSupplier(typedName: string): Promise<void> {
    const supplier = await this.addSupplierFlow.open(typedName)
    if (supplier?._id) this.addSupplier_(supplier._id)
  }

  /** A supplier joins the product and is marked at once. */
  private addSupplier_(id: string): void {
    this.selectedSupplierIds_.update((ids) => (ids.includes(id) ? ids : [...ids, id]))
    this.focusIds_.update((ids) => (ids.includes(id) ? ids : [...ids, id]))
    this.showPrice_()
  }

  /** Price box for the current marks: the shared price, or the average (rounded to 2 decimals) when they differ. */
  private showPrice_(): void {
    const ids = this.focusIds_()
    this.average_.set(null)
    this.averageBase_ = {}
    if (!ids.length) {
      const priced = this.pricedSupplierPrices_()
      if (priced.length) {
        // Plan 809: no chip marked → the average of the priced suppliers, locked.
        const all = this.ruleAverage_(priced.map((price, i) => ({ supplierId: 'p' + i, price })))
        this.average_.set(all)
        this.price_.set(all)
        return
      }
      this.price_.set(this.generalEdit_() ?? this.loadedGeneralPrice_(this.product()))
      return
    }
    const prices = ids.map((id) => this.ownEdits_()[id] ?? this.savedSupplierPrice_(id))
    if (prices.every((p) => p === prices[0])) {
      this.price_.set(prices[0])
      return
    }
    const average = this.ruleAverage_(ids.map((id, i) => ({ supplierId: id || 'p' + i, price: prices[i] })))
    this.averageBase_ = Object.fromEntries(ids.map((id) => [id, this.ownEdits_()[id]]))
    this.average_.set(average)
    this.price_.set(average)
  }

  /** The one price rule (plan 805) over these supplier prices, rounded to 2 decimals. */
  private ruleAverage_(sources: { supplierId: string; price: number }[]): number {
    const price = chooseSupplier({ sources: sources.map((s) => ({ ...s, addedAt: 0 })) }).pricePerBaseUnit ?? 0
    return Math.round(price * 100) / 100
  }

  private savedSupplierPrice_(id: string): number {
    return (this.product().sources ?? []).find((s) => s.supplierId === id)?.price ?? 0
  }

  /** The general (no-supplier) price of the loaded product; without one, the price the app costs it at. */
  private loadedGeneralPrice_(product: Product): number {
    return this.generalSource_(product)?.price ?? getEffectivePrice(product)
  }

  private generalSource_(product: Product): ProductSource | undefined {
    return (product.sources ?? []).find((s) => !s.supplierId && s.price > 0)
  }

  /**
   * Each supplier keeps its own price and gets only what was typed while its chip was marked (a new one starts
   * unpriced). The price typed with no chip marked is the general price. Removing the last priced supplier keeps
   * the product's price as the general one.
   */
  private sourcesToSave_(): ProductSource[] {
    const product = this.product()
    const existing = product.sources ?? []
    const ids = this.selectedSupplierIds_()
    const named: ProductSource[] = ids.map((supplierId) => {
      const was = existing.find((s) => s.supplierId === supplierId)
      const price = this.ownEdits_()[supplierId] ?? was?.price ?? 0
      return { supplierId, price, addedBy: was?.addedBy, addedAt: was?.addedAt ?? Date.now() }
    })
    const typed = this.generalEdit_()
    const kept = this.generalSource_(product)
    if (typed === null && kept) return [...named, kept]
    const isPriceLost =
      !named.some((s) => s.price > 0) &&
      existing.some((s) => s.supplierId && s.price > 0 && !ids.includes(s.supplierId))
    const general = typed ?? (isPriceLost ? this.loadedGeneralPrice_(product) : 0)
    return general > 0 ? [...named, { supplierId: '', price: general, addedAt: Date.now() }] : named
  }

  protected async onSave(): Promise<void> {
    if (this.isSubmitting_() || this.isAskingPrice_) return

    this.nameError_.set('')
    this.unitError_.set('')

    const name = this.name().trim()
    const baseUnit = this.baseUnit_().trim()

    if (!name) {
      this.nameError_.set('field_name_required')
      this.nameRef()?.nativeElement?.focus()
      return
    }
    if (!baseUnit) {
      this.unitError_.set('field_unit_required')
      return
    }

    this.isSubmitting_.set(true)
    this.error_.set(null)

    const category = this.category().trim()

    const updated: Product = {
      ...this.product(),
      nameHebrew: name,
      baseUnit: baseUnit,
      categories: category ? [category] : [],
      sources: this.sourcesToSave_()
    }

    try {
      await this.productData.updateProduct(updated)
      this.userMsg.onSetSuccessMsg(this.translation.translate('product_saved'))
      this.isSubmitting_.set(false)
      this.saved.emit()
    } catch (err) {
      this.logging.error({
        event: 'crud.products.quick_edit_error',
        message: 'Quick edit save error',
        context: { err }
      })
      this.isSubmitting_.set(false)
      // Plan 485: a rename to a taken name is shown on the name box.
      if (isProductNameTaken(err)) {
        this.nameError_.set('duplicate_product_name_error')
        return
      }
      this.error_.set(this.translation.translate('product_save_error'))
    }
  }

  /** Plan 783: Cancel asks like Escape does — in a popup through the shell, inline through the panel. */
  protected onCancel(): void {
    if (this.shell_) void this.shell_.requestClose()
    else void this.requestClose()
  }

  /** Save from outside (the popup's discard question): true when the product was saved and the panel closed. */
  async saveAndClose(): Promise<boolean> {
    let saved = false
    const sub = this.saved.subscribe(() => (saved = true))
    await this.onSave()
    sub.unsubscribe()
    return saved
  }

  /**
   * True while a field differs from the product as loaded (the popup shell asks before an Escape discards it).
   * False before the product arrived: the popup asks on its first pass, when the panel is not bound yet (plan 785).
   */
  hasChanges(): boolean {
    return this.isFilled_() && this.isDirty_()
  }

  /** Plan 498: Escape in the inline (recipe) accordion closes it, asking first when a field was changed. */
  protected onEscape(event: Event): void {
    if (this.shell_ || event.defaultPrevented) return
    event.preventDefault()
    void this.requestClose()
  }

  /** Closes the inline panel (Cancel, Escape, the parent's click outside), asking first when a field was changed. */
  async requestClose(): Promise<void> {
    if (this.isAsking_) return
    if (!this.isDirty_()) {
      this.cancelled.emit()
      return
    }
    this.isAsking_ = true
    const answer = await this.confirmModal.openTernary('unsaved_changes_confirm', {
      variant: 'warning',
      saveLabel: 'leave_without_saving',
      saveButtonLabel: 'save_and_leave'
    })
    this.isAsking_ = false
    if (answer === 'confirm') this.cancelled.emit()
    else if (answer === 'save') await this.onSave()
  }

  protected onOpenFullEdit(): void {
    this.openFullEdit.emit()
  }
}
