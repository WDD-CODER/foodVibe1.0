import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  forwardRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { firstValueFrom } from 'rxjs'
import { LucideAngularModule } from 'lucide-angular'

import { Product } from '@models/product.model'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { FormFieldComponent } from 'src/app/shared/form-field/form-field.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { pageNameKey } from 'src/app/shared/page-header/page-name.util'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { GeminiService } from '@services/gemini.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { PermissionService } from '@services/permission.service'
import { ApplyRow, ImportRow, InvoiceReadResult, ProductImportService } from '@services/product-import.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { formatMoney, roundMoney } from 'src/app/core/engine/rounding'
import { BusinessService } from '@services/business.service'
import { RecipeCostService } from '@services/recipe-cost.service'
import { MenuDishDataService } from '@services/menu-dish-data.service'
import { MenuDishCostService } from '@services/menu-dish-cost.service'
import { dishComponentsOf } from '@models/menu-dish.model'
import { ReturnToService } from '@services/return-to.service'
import { BUSINESS_SETTINGS_DEFAULTS } from '@schemas/entities'
import { hasVatInPrices, invoiceVatRule, printedVatGap, unmarkedGoods } from '@schemas/dish-analysis/purchase-vat'
import { priceInProductUnit } from '@schemas/units/price-unit'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { warnBeforeUnload } from '@utils/leave-warning.util'
import { incrementGeminiUsage } from '@utils/gemini-usage.util'
import {
  isBigPriceChange,
  isPriceRiseAlert,
  previousPriceOf,
  priceChangePct,
  recipesUsingProducts
} from '@utils/price-change.util'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { SourceFileService } from '@services/source-file.service'
import { chooseSupplier } from 'src/app/core/engine/supplier-choice'
import { PendingUnitsPanelComponent } from './pending-units-panel/pending-units-panel.component'
import { knownUnitAmount } from './pending-units.util'
import { registerDraftMetadata, resolveDraftMetadata } from '../../services/ai-draft-metadata.util'
import { TextareaAutoGrowDirective } from '@directives/textarea-auto-grow.directive'
import { SelectOnFocusDirective } from '@directives/select-on-focus.directive'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { InvoiceHeaderStripComponent } from './invoice-header-strip/invoice-header-strip.component'
import { PriceImpactPanelComponent, PriceImpactRow } from './price-impact-panel/price-impact-panel.component'
import { CreditRequestDialogComponent } from 'src/app/shared/credit-request-dialog/credit-request-dialog.component'
import { buildInvoiceLines } from '@utils/invoice-lines.util'
import {
  invoiceQtyInBase,
  priceGap,
  type CreditLine,
  type CreditReference
} from 'src/app/shared/credit-request-dialog/credit-request.util'
import { toWhatsAppPhone } from 'src/app/core/utils/supplier-orders.util'
import { InvoiceBatchComponent } from './invoice-batch/invoice-batch.component'

/** The product with the pack size this save adds to it (the row's own unit), so the invoice quantity reads by it. */
function withNewUnit_(product: Product, unit: string, amount: number | null | undefined): Product {
  if (!amount) return product
  const others = (product.purchaseOptions ?? []).filter((o) => o.unitSymbol !== unit)
  return { ...product, purchaseOptions: [...others, { unitSymbol: unit, conversionRate: amount }] }
}

/** Plan 857: what the credit-request strip needs, captured when the save ran. */
interface CreditGapState {
  lines: CreditLine[]
  supplierName: string
  phone: string | null
  reference: CreditReference
}
import {
  buildApplyInvoice,
  changeText,
  importErrorKey,
  importFlagReason,
  ImportSummary,
  InvoiceState,
  PreviewRow,
  ImportRowStatus,
  invoiceStateFrom,
  nearSupplierId,
  isIsoDate,
  isRowZeroRated,
  vatInvoiceOf,
  vatMarkOf,
  isVatNetted,
  positiveNumber,
  priceToSave,
  printedLineOf
} from './invoice-import.util'

export type { ImportRowStatus }

/** The base units a product may have (same list as the server). */
const BASE_UNITS = ['gram', 'ml', 'kg', 'liter', 'unit']

@Component({
  selector: 'app-product-import',
  standalone: true,
  imports: [
    NumberBoxDirective,
    SelectOnFocusDirective,
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    FormFieldComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    TextareaAutoGrowDirective,
    InvoiceHeaderStripComponent,
    PriceImpactPanelComponent,
    CreditRequestDialogComponent,
    DisabledWhyDirective,
    TooltipDirective,
    PendingUnitsPanelComponent,
    // Plan 891: the batch review repeats this review once per invoice, so the two import each other.
    forwardRef(() => InvoiceBatchComponent)
  ],
  templateUrl: './product-import.component.html',
  styleUrl: './product-import.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductImportComponent {
  // 1. INJECTED
  private readonly gemini_ = inject(GeminiService)
  private readonly importService_ = inject(ProductImportService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly destroyRef_ = inject(DestroyRef)
  private readonly logging_ = inject(LoggingService)
  private readonly matcher_ = inject(ProductNameMatcherService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly business_ = inject(BusinessService)
  private readonly recipeCost_ = inject(RecipeCostService)
  private readonly menuDishes_ = inject(MenuDishDataService)
  private readonly menuDishCost_ = inject(MenuDishCostService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly route_ = inject(ActivatedRoute)
  private readonly returnTo_ = inject(ReturnToService)
  private readonly addSupplierFlow_ = inject(AddSupplierFlowService)
  private readonly sourceFiles_ = inject(SourceFileService)

  // 3. INPUTS & OUTPUTS (plan 634: a second host, the diagnosis queue, hands over one file and hears about the apply)
  /** Hides the page header, the back link and the paste box; nothing else changes. */
  readonly embedded = input(false)
  /** A file to read as if it was chosen (once per file object); null clears the preview. */
  readonly file = input<File | null>(null)
  /** Plan 891: an invoice the batch already read; it fills the review like a chosen file, with no second AI call. */
  readonly preRead = input<{ file: File; result: InvoiceReadResult } | null>(null)
  /** Emitted after a successful apply; `invoiceId` is null when the apply recorded no invoice. */
  readonly applied = output<{ invoiceId: string | null }>()

  // 4. SIGNALS & CONSTANTS
  /** Plan 782: where the back arrow and the summary's back link go — the page that sent the person here. */
  protected readonly backUrl_ = this.returnTo_.backUrl(this.route_, '/inventory/list')
  /** A router link would encode the `?` of a back URL with a query, so such a URL goes through `goBack`. */
  protected readonly backHasQuery_ = this.backUrl_.includes('?')
  /** "Back to inventory" only when that is where it leads; a plain "back" when it returns somewhere else. */
  protected readonly backLabelKey_ = this.backUrl_ === '/inventory/list' ? 'import_back_to_inventory' : 'back'
  /** The page name above the title. */
  protected readonly backPageKey_ = pageNameKey(this.backUrl_) ?? 'back'
  private lastFile_: File | null = null
  protected readonly text_ = signal('')
  protected readonly supplierId_ = signal('')
  protected readonly rows_ = signal<PreviewRow[]>([])
  protected readonly isParsed_ = signal(false)
  protected readonly isTruncated_ = signal(false)
  protected readonly isParsing_ = signal(false)
  /** True when the rows in the preview were read from a photo or a PDF (shows the "check every line" note). */
  protected readonly isFromPhoto_ = signal(false)
  protected readonly isSaving_ = signal(false)
  /** True while the AI name-matching step runs after a parse. */
  protected readonly isMatching_ = signal(false)
  protected readonly hasMatchFailed_ = signal(false)
  /** Ids of the rows sent to the AI step and not answered yet; they show a neutral status instead of `new`. */
  protected readonly pendingIds_ = signal<ReadonlySet<number>>(new Set())
  protected readonly formatMoney = formatMoney
  /** Rows the user removed from the preview; they count as skipped in the summary. */
  protected readonly deleted_ = signal(0)
  protected readonly errorKey_ = signal<string | null>(null)
  protected readonly summary_ = signal<ImportSummary | null>(null)
  /** Plan 629: the recipes and dishes a save made dearer (null = no price went up, no panel). Cleared with summary_. */
  protected readonly impact_ = signal<PriceImpactRow[] | null>(null)
  /** Plan 857: the lines priced above the agreed price in the last save, with who to ask (null = no strip). Cleared with impact_. */
  protected readonly gap_ = signal<CreditGapState | null>(null)
  protected readonly isCreditOpen_ = signal(false)
  protected readonly businessName_ = computed(() => this.business_.business_()?.name ?? '')
  protected readonly stripText_ = computed(() =>
    this.translation_.translate('credit_request_strip').replace('{count}', String(this.gap_()?.lines.length ?? 0))
  )
  protected readonly changeText = changeText
  protected readonly invoice_ = signal<InvoiceState | null>(null)
  protected readonly invoiceDate_ = signal('')
  protected readonly invoiceNumber_ = signal('')
  /** Plan 881: starts as the reader saw it; the owner can change it. */
  protected readonly isCreditNote_ = signal(false)
  private nextRowId_ = 1
  /** Plan 891: true once a line of this review was edited or removed (the batch asks before it drops it). */
  private readonly edited_ = signal(false)
  /** Plan 891: the files of the open several-invoice review (a new array per choice); null when none is open. */
  protected readonly batchFiles_ = signal<readonly File[] | null>(null)
  /** By the template name: the two components import each other, so a class locator would run before it exists. */
  private readonly batch_ = viewChild<InvoiceBatchComponent>('batch')
  private readonly uploadButton_ = viewChild<ElementRef<HTMLButtonElement>>('uploadButton')
  private lastPreRead_: { file: File; result: InvoiceReadResult } | null = null

  constructor() {
    warnBeforeUnload(() => this.hasRealChanges())
    effect(() => {
      const file = this.file()
      untracked(() => {
        if (file === this.lastFile_) return
        this.lastFile_ = file
        if (file) void this.readFile_(file)
        else this.resetPreview_()
      })
    })
    effect(() => {
      const read = this.preRead()
      untracked(() => {
        if (!read || read === this.lastPreRead_) return
        this.lastPreRead_ = read
        void this.readAndFill_(() => Promise.resolve(read.result), read.file, false)
      })
    })
  }

  // 5. COMPUTED
  protected readonly allowed_ = computed(() => this.permission_.can('editMoney', { type: 'products' }))

  protected readonly supplierOptions_ = computed(() => [
    { value: '', label: 'import_no_supplier' },
    ...this.kitchenState_.suppliers_().map((s) => ({ value: s._id, label: s.nameHebrew }))
  ])

  protected readonly unitOptions_ = BASE_UNITS.map((unit) => ({ value: unit, label: unit }))

  protected readonly categoryOptions_ = computed(() => [
    { value: '', label: 'general_group' },
    ...this.metadataRegistry_.allCategories_().map((key) => ({ value: key, label: key }))
  ])

  /** Pack words the server can store: a base unit or a unit in the registry. */
  private readonly knownPurchaseUnits_ = computed(
    () => new Set<string>([...BASE_UNITS, ...this.unitRegistry_.allUnitKeys_()])
  )

  /** The preview rows with what the save would do to each: create, update the price, or nothing. */
  protected readonly view_ = computed(() => {
    const supplierKey = this.supplierId_()
    const products = this.kitchenState_.products_()
    const knownUnits = this.knownPurchaseUnits_()
    const pendingIds = this.pendingIds_()
    const suppliers = new Map(this.kitchenState_.suppliers_().map((s) => [s._id, s]))
    const sameName = (a: string | null | undefined, b: string | null | undefined) =>
      !!a?.trim() && !!b?.trim() && a.trim().toLowerCase() === b.trim().toLowerCase()
    const threshold =
      this.business_.business_()?.settings?.priceRiseAlertPct ?? BUSINESS_SETTINGS_DEFAULTS.priceRiseAlertPct
    // Plan 844: VAT comes off the printed price when the invoice says prices include it (not for an exempt dealer).
    // The invoice's printed totals say it when the header does not.
    const vatInvoice = this.vatInvoice_()
    const vatRows = this.vatRows_()
    const vatSettings = this.business_.business_()?.settings
    const vatRatePct = this.vatRatePct_()
    const vatIncluded = vatInvoice !== null && hasVatInPrices(vatInvoice, vatRatePct)
    const dealerType = vatSettings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType
    const isCredit = this.isCreditNote_()
    const printed = this.invoice_()?.printed ?? []
    return this.rows_().map((row, index) => {
      const match = this.matchOf_(row, products)
      let status: ImportRowStatus = !match && pendingIds.has(row.id) ? 'matching' : 'new'
      let oldPrice: number | null = null
      /** The supplier the old price belongs to; null = it is the product's average. */
      let comparedName: string | null = null
      let otherSupplierName: string | null = null
      let targetSupplierId: string | null = null
      let canChoose = false
      let isSameSupplier = false
      let choice: 'update' | 'add' | null = null
      let unitHeld = false
      // Plan 881: a unit that does not fit the product becomes its purchase unit; the amount makes it priceable.
      let newUnit: { symbol: string; amount: number | null } | null = null
      // Plan 843: compare at the price per the product's own unit; another unit family is held (the server holds it too).
      let rowPrice = row.price
      // Fresh produce carries no VAT: its printed price is saved as it is, whatever the invoice says of its prices.
      const vatZeroRated = vatRows[index].isZeroRated
      const rowVatIncluded = vatIncluded && !vatZeroRated
      if (match && row.price !== null && !isCredit) {
        const converted = priceInProductUnit(row.price, row.baseUnit, match.baseUnit)
        if (converted === null) {
          const symbol = knownUnits.has(row.baseUnit) ? row.baseUnit : 'unit'
          const amount = row.unitAmount ?? knownUnitAmount(match, symbol, supplierKey)
          newUnit = { symbol, amount }
          unitHeld = amount === null
        } else rowPrice = converted
      }
      if (rowPrice !== null && !unitHeld) rowPrice = priceToSave(rowPrice, rowVatIncluded, vatRatePct, dealerType)
      if (rowPrice !== null && newUnit?.amount) rowPrice = Math.round((rowPrice / newUnit.amount) * 1e6) / 1e6
      if (match) {
        const previous = previousPriceOf(match, supplierKey)
        if (previous && !previous.isOwnSupplier && supplierKey !== '') {
          // Plan 641: the price comes from another supplier; the owner updates it or adds the invoice's one.
          otherSupplierName = suppliers.get(previous.supplierId)?.nameHebrew ?? ''
          canChoose = true
          // Plan 645: a supplier with the same name is the same supplier — only "update" exists.
          isSameSupplier = sameName(otherSupplierName, suppliers.get(supplierKey)?.nameHebrew)
          choice = isSameSupplier ? 'update' : (row.supplierChoice ?? 'add')
          if (choice === 'update') targetSupplierId = previous.supplierId
        }
        // Plan 881: against that supplier's own price when it is the one written, else against the average.
        if (previous?.isOwnSupplier && supplierKey !== '') {
          oldPrice = previous.price
          comparedName = suppliers.get(supplierKey)?.nameHebrew ?? ''
        } else if (previous && choice === 'update') {
          oldPrice = previous.price
          comparedName = otherSupplierName
        } else {
          oldPrice = chooseSupplier(match).pricePerBaseUnit
        }
        const written = match.sources?.find((s) => s.supplierId === (targetSupplierId ?? supplierKey))?.price
        const isUnchanged = rowPrice === null || unitHeld || (written === rowPrice && !newUnit)
        status = isUnchanged || isCredit ? 'same' : 'update'
      }
      if (isCredit) status = 'same'
      const unitText = row.purchaseUnit.trim()
      const unknownPack = !match && status !== 'matching' && unitText !== '' && !knownUnits.has(unitText)
      // Plan 930: an unknown pack name with a quantity is kept on the new product; with no quantity it is not saved.
      const hasNewPack = unknownPack && (row.purchaseQty ?? 0) > 0
      const hasUnknownPurchaseUnit = unknownPack && !hasNewPack
      const changePct = status === 'update' ? priceChangePct(oldPrice, rowPrice) : null
      const isRiseAlert = isPriceRiseAlert(changePct, threshold)
      return {
        row,
        status,
        match,
        oldPrice,
        changePct,
        isRiseAlert,
        isBigChange: isBigPriceChange(changePct, threshold),
        hasUnknownPurchaseUnit,
        hasNewPack,
        unitHeld,
        newUnit,
        comparedName,
        printed: printedLineOf(printed, row.printedName),
        savePrice: rowPrice,
        vatNetted: isVatNetted(rowVatIncluded, dealerType) && rowPrice !== null,
        vatZeroRated,
        invoiceUnit: match && row.baseUnit !== match.baseUnit ? row.baseUnit : null,
        otherSupplierName,
        targetSupplierId,
        canChoose,
        isSameSupplier,
        choice,
        invoiceSupplierName: suppliers.get(supplierKey)?.nameHebrew ?? ''
      }
    })
  })

  private readonly vatRatePct_ = computed(
    () => this.business_.business_()?.settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct
  )

  /** Each row's VAT mark, apart from `view_`: the printed totals need all of them to say if the prices include VAT. */
  private readonly vatRows_ = computed(() => {
    const products = this.kitchenState_.products_()
    const hasInvoice = this.invoice_() !== null
    return this.rows_().map((row) => ({
      row,
      isZeroRated: hasInvoice && isRowZeroRated(row, this.matchOf_(row, products))
    }))
  })
  private readonly vatInvoice_ = computed(() => {
    const invoice = this.invoice_()
    return invoice ? vatInvoiceOf(invoice, this.vatRows_()) : null
  })

  /** The printed VAT does not fit the rows marked as bought with no VAT: says both amounts, else ''. */
  protected readonly vatGapText_ = computed(() => {
    const invoice = this.vatInvoice_()
    const gap = invoice && printedVatGap(invoice, this.vatRatePct_())
    if (!gap) return ''
    return this.translation_
      .translate('invoice_vat_lines_gap')
      .replace('{printed}', formatMoney(gap.printedAgorot / 100))
      .replace('{lines}', formatMoney(gap.linesAgorot / 100))
  })

  /** A VAT of 0 is printed (or misread) and some rows are goods that carry VAT: the owner says which, once for all. */
  protected readonly isZeroVatAsked_ = computed(() => {
    const invoice = this.vatInvoice_()
    return invoice !== null && invoiceVatRule(invoice, this.vatRatePct_()).doubt === 'zero_vat'
  })

  /** The owner's one answer for every row nobody marked. */
  protected answerZeroVat(isZeroRated: boolean): void {
    if (this.isSaving_()) return
    const open = new Set(unmarkedGoods(this.vatInvoice_()?.lines ?? []))
    this.edited_.set(true)
    this.rows_.update((rows) => rows.map((row, i) => (open.has(i) ? { ...row, vatZeroRated: isZeroRated } : row)))
  }

  /** The strip shows while the preview came from a file and has rows. */
  protected readonly showStrip_ = computed(() => this.invoice_() !== null && this.rows_().length > 0)

  /** The name saved on the invoice: the chosen supplier's own name, else the printed one. */
  private readonly invoiceSupplierName_ = computed(() => {
    const chosen = this.kitchenState_.suppliers_().find((s) => s._id === this.supplierId_())
    return chosen?.nameHebrew ?? this.invoice_()?.header.supplierName?.trim() ?? ''
  })

  protected readonly isSupplierMissing_ = computed(() => this.showStrip_() && this.invoiceSupplierName_() === '')

  protected readonly canSave_ = computed(
    () =>
      this.rows_().length > 0 &&
      !this.isSaving_() &&
      !this.isParsing_() &&
      !this.isMatching_() &&
      !this.isSupplierMissing_()
  )
  /** Plan 747: the save's own work (a native disabled, no tooltip), apart from the reasons below. */
  protected readonly saveBusy_ = computed(() => this.isSaving_() || this.isParsing_() || this.isMatching_())
  /** Why the save cannot be pressed (a dictionary key); null when it can or while it is only busy. */
  protected readonly saveWhy_ = computed<string | null>(() => {
    if (this.rows_().length === 0) return 'why_list_empty'
    return this.isSupplierMissing_() ? 'invoice_supplier_required' : null
  })

  // 6. METHODS
  /** True when there is text in the box or a preview that a save has not cleared (plan 464, leave guard). */
  hasRealChanges(): boolean {
    return this.text_().trim() !== '' || this.rows_().length > 0 || this.batch_()?.hasUnsaved() === true
  }

  /** Plan 891: a line was edited or removed since the read. */
  isEdited(): boolean {
    return this.edited_()
  }

  /** Plan 891: the save is blocked because no supplier is named. */
  isSupplierMissing(): boolean {
    return this.isSupplierMissing_()
  }

  /** Plan 891: the counts of the last save; null before one. */
  lastSummary(): ImportSummary | null {
    return this.summary_()
  }

  protected goBack(): void {
    void this.returnTo_.goBack(this.route_, '/inventory/list')
  }

  /** Reads the pasted list with one AI call; the text stays in the box whatever happens. */
  protected async parse(): Promise<void> {
    const text = this.text_().trim()
    if (!text || this.isParsing_()) return
    await this.readAndFill_(
      () => firstValueFrom(this.gemini_.parsePriceList(text, this.metadataRegistry_.allCategories_())),
      null
    )
  }

  /** Plan 628: reads a photo or a PDF of an invoice (camera or file) with one AI call; the text box is left untouched. */
  protected async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = '' // the same file can be chosen again
    await this.takeFiles_(files)
  }

  /** Plan 891: files dropped on the import area are taken as if chosen. */
  protected async onFilesDropped(event: DragEvent): Promise<void> {
    if (!event.dataTransfer?.files.length) return
    event.preventDefault()
    await this.takeFiles_(Array.from(event.dataTransfer.files))
  }

  /** A drag that carries files may be dropped here. */
  protected onDragOver(event: DragEvent): void {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
  }

  /** Plan 891: one file keeps the single review; two or more, or any file while a batch is open, go to the batch. */
  private async takeFiles_(files: File[]): Promise<void> {
    if (files.length === 0) return
    if (files.length > 1 || this.batchFiles_() !== null) {
      this.batchFiles_.set(files)
      return
    }
    if (this.isParsing_() || this.isSaving_()) return
    await this.readFile_(files[0])
  }

  /** Plan 891: the last section of the batch was removed; the focus goes back to the file picker. */
  protected onBatchEmptied(): void {
    this.batchFiles_.set(null)
    this.uploadButton_()?.nativeElement.focus()
  }

  private async readFile_(file: File): Promise<void> {
    await this.readAndFill_(() => this.gemini_.readInvoice(file, this.metadataRegistry_.allCategories_()), file)
  }

  /** The preview of a file that was skipped is dropped. */
  private resetPreview_(): void {
    this.rows_.set([])
    this.isParsed_.set(false)
    this.isFromPhoto_.set(false)
    this.errorKey_.set(null)
    this.summary_.set(null)
    this.impact_.set(null)
    this.clearGap_()
    this.clearInvoice_()
  }

  /**
   * The one read-and-fill path for pasted text and for a file: runs the AI call, counts the usage, fills the
   * preview, asks memory (file only), matches against the inventory, and maps a failure to a message.
   * Existing rows are kept on failure.
   */
  private async readAndFill_(
    call: () => Promise<{ rows: ImportRow[]; truncated: boolean }>,
    file: File | null,
    countsUse = true
  ): Promise<void> {
    this.isParsing_.set(true)
    this.edited_.set(false)
    this.errorKey_.set(null)
    this.summary_.set(null)
    this.impact_.set(null)
    this.clearGap_()
    this.hasMatchFailed_.set(false)
    try {
      const result = await call()
      if (countsUse) incrementGeminiUsage()
      this.rows_.set(result.rows.map((row) => this.toPreviewRow_(row)))
      this.isTruncated_.set(result.truncated)
      this.isFromPhoto_.set(file !== null)
      this.deleted_.set(0)
      this.isParsed_.set(true)
      if (file) {
        this.setInvoiceFrom_(result as InvoiceReadResult, file)
        // Plan 890: the same words as every other upload that could not be kept; the review still opens.
        if (!(result as InvoiceReadResult).fileId) {
          this.userMsg_.onSetWarningMsg(this.translation_.translate('source_file_not_saved'))
        }
      } else this.clearInvoice_()
      if (result.rows.length === 0) this.errorKey_.set('import_nothing_found')
      else {
        if (file) await this.resolveFromMemory_()
        await this.matchWithAi_()
      }
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      const code = err instanceof HttpErrorResponse ? String(err.error?.error ?? '') : ''
      const reason = err instanceof Error ? err.message : ''
      this.errorKey_.set(importErrorKey(file !== null, status, code, reason))
      this.logging_.error({
        event: file ? 'productImport.file_failed' : 'productImport.parse_failed',
        message: file ? 'Invoice file read failed' : 'Price list parse failed',
        context: { status }
      })
    } finally {
      this.isParsing_.set(false)
    }
  }

  private clearGap_(): void {
    this.gap_.set(null)
    this.isCreditOpen_.set(false)
  }

  /** Plan 857: rows saved above the same supplier's agreed price (not another supplier's, not held). None without money rights. */
  private gapLines_(): CreditLine[] {
    if (!this.allowed_()) return []
    // Plan 937: a pasted price list is an agreement, not a bill; only a read invoice can be overcharged.
    const state = this.invoice_()
    if (!state) return []
    const invoiceLines = buildInvoiceLines(
      this.view_().map(({ row }) => row),
      state.printed
    )
    const lines: CreditLine[] = []
    for (const [index, item] of this.view_().entries()) {
      const { status, match, oldPrice, unitHeld, savePrice, comparedName, row } = item
      if (status !== 'update' || !match || unitHeld || oldPrice === null || savePrice === null) continue
      // The average is nobody's agreed price.
      if (comparedName === null) continue
      if (!priceGap(oldPrice, savePrice)) continue
      const printed = invoiceLines[index]
      // With no printed unit the quantity is in the unit the row was read in.
      const qty =
        printed?.quantity === undefined
          ? null
          : invoiceQtyInBase(
              printed.quantity,
              printed.unit ?? row.baseUnit,
              withNewUnit_(match, row.baseUnit, item.newUnit?.amount),
              this.unitRegistry_,
              this.supplierId_()
            )
      lines.push({
        id: String(row.id),
        kind: 'price',
        name: match.nameHebrew,
        unit: match.baseUnit,
        agreedPrice: oldPrice,
        chargedPrice: savePrice,
        qty
      })
    }
    return lines
  }

  private gapState_(lines: CreditLine[]): CreditGapState | null {
    if (lines.length === 0) return null
    const chosen = this.kitchenState_.suppliers_().find((s) => s._id === this.supplierId_())
    const phones = [chosen?.phone, chosen?.phone2]
    const phone = phones.find((p) => toWhatsAppPhone(p) !== null) ?? chosen?.phone ?? null
    const number = this.invoiceNumber_().trim()
    const date = this.invoiceDate_()
    return {
      lines,
      supplierName: this.invoiceSupplierName_(),
      phone: phone ?? null,
      reference: { kind: 'invoice', ...(number && { number }), ...(date && { date }) }
    }
  }

  private clearInvoice_(): void {
    this.invoice_.set(null)
    this.invoiceDate_.set('')
    this.invoiceNumber_.set('')
    this.isCreditNote_.set(false)
  }

  /** Plan 881: adds the printed supplier, or a name typed in the field (plan 890); the save stores its tax id (plan 626). */
  protected async addPrintedSupplier(name?: string): Promise<void> {
    const saved = await this.addSupplierFlow_.open(name || this.invoice_()?.header.supplierName)
    if (saved) this.supplierId_.set(saved._id)
  }

  /** Keeps what the read said about the invoice and preselects the supplier it recognised. */
  private setInvoiceFrom_(read: InvoiceReadResult, file: File): void {
    const known = this.kitchenState_.suppliers_().some((s) => s._id === read.supplier.supplierId)
    const state = invoiceStateFrom(read, file, known)
    // Plan 944: a supplier the chef picked stays; otherwise the recognised one, else a unique near-name supplier.
    const suppliers = this.kitchenState_.suppliers_()
    const picked = suppliers.some((s) => s._id === this.supplierId_()) ? this.supplierId_() : ''
    const chosen = picked || state.suggestedSupplierId || nearSupplierId(read.header?.supplierName, suppliers)
    this.supplierId_.set(chosen)
    // The strip offers "add this supplier" only while no supplier is chosen.
    this.invoice_.set(chosen ? { ...state, suggestedSupplierId: chosen } : state)
    this.invoiceDate_.set(isIsoDate(read.header?.invoiceDate) ? read.header.invoiceDate! : '')
    this.invoiceNumber_.set((read.header?.invoiceNumber ?? '').slice(0, 40))
    this.isCreditNote_.set(read.header?.isCreditNote === true)
  }

  /** Plan 627: rows the business already linked arrive linked, so the model is asked only about the rest. */
  private async resolveFromMemory_(): Promise<void> {
    const invoice = this.invoice_()
    if (!invoice) return
    try {
      const names = this.rows_()
        .slice(0, 200)
        .map((row) => row.name)
      const matches = await this.importService_.resolve(invoice.supplierKey, names)
      const ids = new Set(this.kitchenState_.products_().map((p) => p._id))
      const linked = new Map(matches.filter((m) => ids.has(m.productId)).map((m) => [m.i, m.productId]))
      this.rows_.update((rows) => rows.map((row, i) => (linked.has(i) ? { ...row, matchedId: linked.get(i)! } : row)))
    } catch (err) {
      this.logging_.error({
        event: 'productImport.resolve_failed',
        message: 'Memory match failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
    }
  }

  /** Saves every kept row in one request; true when it went through (plan 891: the batch saves each invoice by it). */
  async saveAll(): Promise<boolean> {
    if (!this.canSave_()) return false
    const bigChanges = this.bigChangeMessage_()
    if (bigChanges !== null && !(await this.confirmBigChanges_(bigChanges))) return false
    this.isSaving_.set(true)
    try {
      const categoryKeys = await this.resolveCategories_()
      const rows: ApplyRow[] = this.view_().map(({ row, status, match, targetSupplierId, newUnit, vatZeroRated }) => ({
        name: match ? match.nameHebrew : row.name.trim(),
        baseUnit: row.baseUnit,
        // Plan 950: the printed price; the server takes the VAT off (from `invoice.vatIncluded`) and converts the unit.
        price: row.price,
        category: status === 'new' ? (categoryKeys.get(row.category) ?? null) : null,
        purchaseUnit: status === 'new' && row.purchaseUnit.trim() ? row.purchaseUnit.trim() : null,
        purchaseQty: status === 'new' ? row.purchaseQty : null,
        ...(targetSupplierId ? { targetSupplierId } : {}),
        ...(vatMarkOf(row, vatZeroRated) === undefined ? {} : { vatZeroRated }),
        ...(newUnit
          ? { asPurchaseUnit: { unitSymbol: newUnit.symbol, ...(row.unitAmount ? { amount: row.unitAmount } : {}) } }
          : {})
      }))
      const supplierId = this.supplierId_() || null
      const state = this.invoice_()
      const invoice = state
        ? buildApplyInvoice(
            state,
            this.invoiceSupplierName_(),
            this.invoiceNumber_(),
            this.invoiceDate_(),
            this.view_().map(({ row }) => row),
            this.isCreditNote_()
          )
        : undefined
      // Plan 629: the cost of every affected recipe at the OLD prices (apply reloads the products).
      const risen = new Set<string>()
      for (const { status, match, changePct } of this.view_()) {
        if (status === 'update' && match && changePct !== null && changePct > 0) risen.add(match._id)
      }
      const gapState = this.gapState_(this.gapLines_())
      this.clearGap_()
      const recipesReady = risen.size ? await this.kitchenState_.ensureRecipesLoaded() : false
      const affected = recipesReady ? recipesUsingProducts(this.kitchenState_.recipes_(), risen) : []
      const before = new Map(affected.map((recipe) => [recipe._id, this.recipeCost_.computeRecipeCost(recipe)]))
      const noSupplier = supplierId ? [] : this.namesPricedWithoutSupplier_()
      const sourceFileId = invoice ? null : await this.keepPastedList_()
      const result = sourceFileId
        ? await this.importService_.apply(supplierId, rows, invoice, sourceFileId)
        : await this.importService_.apply(supplierId, rows, invoice)
      if (recipesReady) {
        // Plan 834: the menu dishes are read before the suggestions; a failed load only leaves them out.
        if (this.allowed_() && this.menuDishes_.loadState_() === 'idle') await this.menuDishes_.load()
        this.impact_.set(this.impactRows_(affected, before))
      }
      this.gap_.set(gapState)
      const skippedNames = new Set(result.skippedRows.map((skipped) => skipped.name))
      const saved = noSupplier.filter((name) => !skippedNames.has(name))
      const summary = {
        created: result.created,
        updated: result.updated,
        skipped: result.skipped + this.deleted_(),
        ...(saved.length ? { noSupplier: saved } : {})
      }
      this.summary_.set(summary)
      this.userMsg_.onSetSuccessMsg(this.summaryText_(summary))
      this.rows_.set([])
      this.isParsed_.set(false)
      this.isFromPhoto_.set(false)
      this.text_.set('')
      this.clearInvoice_()
      if (invoice && result.invoiceId === null) {
        this.userMsg_.onSetErrorMsg(this.translation_.translate('invoice_trail_failed'))
      }
      this.applied.emit({ invoiceId: invoice ? (result.invoiceId ?? null) : null })
      return true
    } catch (err) {
      this.logging_.error({
        event: 'productImport.apply_failed',
        message: 'Price list apply failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
      this.userMsg_.onSetErrorMsg(this.translation_.translate('save_failed'))
      return false
    } finally {
      this.isSaving_.set(false)
    }
  }

  /** Plan 881: the rows whose price this save writes with no supplier. */
  private namesPricedWithoutSupplier_(): string[] {
    return this.view_()
      .filter(
        (item) => item.savePrice !== null && !item.unitHeld && (item.status === 'new' || item.status === 'update')
      )
      .map((item) => item.match?.nameHebrew ?? item.row.name.trim())
  }

  /** Plan 885: a pasted list is kept as the source of the products it creates; a failure never blocks the save. */
  private async keepPastedList_(): Promise<string | null> {
    const text = this.text_().trim()
    if (!text || !this.view_().some((item) => item.status === 'new')) return null
    return this.sourceFiles_.upload(new File([text], 'price-list.txt', { type: 'text/plain' }), 'invoice-text')
  }

  /** «יחידה חדשה לרכישה: {unit}». */
  protected newUnitText(unit: string): string {
    return this.translation_.translate('import_new_purchase_unit').replace('{unit}', this.translation_.translate(unit))
  }

  /** «כמה {base unit} ביחידה». */
  protected unitAmountText(baseUnit: string): string {
    return this.translation_.translate('import_pending_amount').replace('{unit}', this.translation_.translate(baseUnit))
  }

  protected setUnitAmount(id: number, value: string | number | null): void {
    this.updateRow(id, { unitAmount: positiveNumber(value) })
  }

  protected noSupplierText(names: string[]): string {
    return this.translation_.translate('import_saved_no_supplier').replace('{names}', names.join(', '))
  }

  /**
   * Plan 645: a price that moves by the business threshold or more, up or down, is saved only after one confirm
   * that lists each such item (one line each). Null when no row needs it.
   */
  private bigChangeMessage_(): string | null {
    const big = this.view_().filter((item) => item.status === 'update' && item.isBigChange)
    if (big.length === 0) return null
    const line = this.translation_.translate('import_confirm_big_change_row')
    return big
      .map((item) =>
        line
          .replace('{name}', item.match?.nameHebrew ?? item.row.name.trim())
          .replace('{from}', formatMoney(item.oldPrice ?? 0))
          .replace('{to}', formatMoney(item.savePrice ?? 0))
          .replace('{pct}', changeText(item.changePct ?? 0))
      )
      .join('\n')
  }

  /** True when the owner confirmed the listed price changes. */
  private confirmBigChanges_(message: string): Promise<boolean> {
    return this.confirmModal_.open(message, {
      headerKey: 'import_confirm_big_change_title',
      saveLabel: 'import_confirm_big_change_ok',
      variant: 'warning'
    })
  }

  /** The recipes whose cost changed once the new prices are loaded, biggest rise first. */
  private impactRows_(
    affected: ReturnType<typeof recipesUsingProducts>,
    before: Map<string, number>
  ): PriceImpactRow[] {
    const rows: PriceImpactRow[] = []
    const menu = this.allowed_() && this.menuDishes_.loadState_() === 'ready' ? this.menuDishes_.allDishes_() : []
    for (const captured of affected) {
      // Plan 937: the recipe is read again after the save, as the recipe screen reads it.
      const recipe = this.kitchenState_.recipesById_().get(captured._id) ?? captured
      const was = before.get(recipe._id) ?? 0
      const now = this.recipeCost_.computeRecipeCost(recipe)
      if (roundMoney(now) === roundMoney(was)) continue
      const suggestions =
        recipe.recipeType === 'dish'
          ? menu
              .filter(
                (d) =>
                  !d.deletedAt &&
                  d.active !== false &&
                  dishComponentsOf(d).some((c) => c.kind === 'recipe' && c.id === recipe._id)
              )
              .flatMap((d) => {
                const s = this.menuDishCost_.suggestedPrice(d)
                return s ? [{ dishName: d.name, price: s.price, raiseBy: s.raiseBy }] : []
              })
          : []
      rows.push({
        id: recipe._id,
        name: recipe.nameHebrew,
        isDish: recipe.recipeType === 'dish',
        before: was,
        after: now,
        changePct: priceChangePct(was, now),
        ...(suggestions.length ? { suggestions } : {})
      })
    }
    return rows.sort((a, b) => b.after - b.before - (a.after - a.before))
  }

  protected removeRow(id: number): void {
    if (this.isSaving_()) return
    const index = this.rows_().findIndex((row) => row.id === id)
    const removed = this.rows_()[index]
    if (!removed) return
    this.rows_.update((rows) => rows.filter((row) => row.id !== id))
    this.deleted_.update((count) => count + 1)
    this.edited_.set(true)
    this.userMsg_.onLineRemoved(
      this.translation_.translate('line_removed'),
      () => {
        if (this.isSaving_()) return
        this.rows_.update((rows) => {
          const next = [...rows]
          next.splice(Math.min(index, next.length), 0, removed)
          return next
        })
        this.deleted_.update((count) => Math.max(0, count - 1))
      },
      this.destroyRef_
    )
  }

  protected updateRow(id: number, patch: Partial<PreviewRow>): void {
    if (this.isSaving_()) return
    // A new name is matched by name only; the AI link belonged to the old text.
    const next = 'name' in patch ? { ...patch, matchedId: null } : patch
    this.edited_.set(true)
    this.rows_.update((rows) => rows.map((row) => (row.id === id ? { ...row, ...next } : row)))
    // The AI answer for the old text is ignored, so the row stops waiting for it.
    if ('name' in patch && this.pendingIds_().has(id)) {
      this.pendingIds_.update((ids) => new Set([...ids].filter((pendingId) => pendingId !== id)))
    }
  }

  /** «היה {price} אצל {name}» for a row compared with another supplier's price. */
  protected wasAtText(price: number, name: string): string {
    return this.translation_
      .translate('import_price_was_at')
      .replace('{price}', formatMoney(price))
      .replace('{name}', name)
  }

  /** «בחשבונית: {unit}» for a row the invoice priced in another unit than the product's. */
  protected invoiceUnitText(unit: string): string {
    return this.translation_.translate('import_invoice_unit_note').replace('{unit}', this.translation_.translate(unit))
  }

  protected choiceText(key: 'import_update_supplier_price' | 'import_add_as_new_supplier', name: string): string {
    return this.translation_.translate(key).replace('{name}', name)
  }

  protected setChoice(id: number, choice: 'update' | 'add'): void {
    this.updateRow(id, { supplierChoice: choice })
  }

  /** Plan 929: a new-product row's unit changed; a present price converts inside the family, else it stays. */
  protected setRowUnit(id: number, unit: string): void {
    const current = this.rows_().find((r) => r.id === id)
    const converted =
      current?.price != null && current.baseUnit && current.baseUnit !== unit
        ? priceInProductUnit(current.price, current.baseUnit, unit)
        : null
    this.updateRow(id, converted === null ? { baseUnit: unit } : { baseUnit: unit, price: converted })
  }

  protected setPrice(id: number, value: string | number | null): void {
    this.updateRow(id, { price: positiveNumber(value) })
  }

  /** The owner says whether this line was bought with no VAT. */
  protected setVatZeroRated(id: number, event: Event): void {
    const box = event.target as HTMLInputElement
    // Rows are locked during a save, so the box goes back to what it was.
    if (this.isSaving_()) box.checked = !box.checked
    else this.updateRow(id, { vatZeroRated: box.checked })
  }

  protected setPurchaseQty(id: number, value: string | number | null): void {
    this.updateRow(id, { purchaseQty: positiveNumber(value) })
  }

  protected summaryText_(summary: ImportSummary): string {
    const t = (key: string) => this.translation_.translate(key)
    return `${summary.created} ${t('import_created')}, ${summary.updated} ${t('import_updated')}, ${summary.skipped} ${t('import_skipped')}`
  }

  protected readonly flagReason = importFlagReason

  /** The status chip's tooltip key; a row that stays as it is or is still matching has none. */
  protected statusHintKey(status: ImportRowStatus): string | null {
    return status === 'new' || status === 'update' ? `import_flag_${status}_hint` : null
  }

  protected statusKey(status: ImportRowStatus): string {
    return {
      new: 'import_status_new',
      update: 'import_status_update',
      same: 'import_status_same',
      matching: 'import_status_matching'
    }[status]
  }

  private toPreviewRow_(row: ImportRow): PreviewRow {
    return {
      id: this.nextRowId_++,
      name: row.name,
      printedName: row.name,
      baseUnit: row.baseUnit,
      price: row.price,
      purchaseUnit: row.purchaseUnit ?? '',
      purchaseQty: row.purchaseQty,
      category: row.category ?? '',
      needsReview: row.needsReview,
      reviewReason: row.reviewReason,
      duplicate: row.duplicate,
      matchedId: null,
      supplierChoice: null,
      unitAmount: null,
      vatZeroRated: null
    }
  }

  /** The existing product a row stands for: its AI link, else an exact or variant name match (ambiguous counts as none). */
  private matchOf_(row: PreviewRow, products: readonly Product[]): Product | null {
    if (row.matchedId) {
      const linked = products.find((product) => product._id === row.matchedId)
      if (linked) return linked
    }
    const hit = this.matcher_.matchExact(row.name)
    return hit && hit.kind !== 'ambiguous' ? hit.product : null
  }

  /** One AI call for the names that exact and variant matching could not settle; failure leaves them as new. */
  private async matchWithAi_(): Promise<void> {
    const products = this.kitchenState_.products_()
    const pending = this.rows_().filter((row) => !this.matchOf_(row, products))
    if (pending.length === 0) return
    this.pendingIds_.set(new Set(pending.map((row) => row.id)))
    this.isMatching_.set(true)
    try {
      const found = await this.matcher_.matchNames(
        pending.map((row) => ({ key: String(row.id), name: row.name, unit: row.baseUnit })),
        { onAiFailure: () => this.hasMatchFailed_.set(true) }
      )
      this.rows_.update((rows) =>
        rows.map((row) => {
          const hit = found.get(String(row.id))
          const unchanged = pending.some((p) => p.id === row.id && p.name === row.name)
          return hit && unchanged ? { ...row, matchedId: hit.product._id } : row
        })
      )
    } finally {
      this.pendingIds_.set(new Set())
      this.isMatching_.set(false)
    }
  }

  /**
   * Category texts of the rows about to be created that are not known keys yet go through the canonical
   * flow once each (the translation-key modal for an unknown Hebrew value), then are registered before the save.
   * Returns text -> canonical key; a cancelled text is missing (the product is created without it).
   */
  private async resolveCategories_(): Promise<Map<string, string>> {
    const known = new Set(this.metadataRegistry_.allCategories_())
    const resolved = new Map<string, string>()
    const unknown = new Set<string>()
    for (const { row, status } of this.view_()) {
      if (status !== 'new' || !row.category) continue
      if (known.has(row.category)) resolved.set(row.category, row.category)
      else unknown.add(row.category)
    }
    const keys: string[] = []
    for (const text of unknown) {
      const [key] = (await resolveDraftMetadata({ categories: [text] }, this.metadataRegistry_)).categories
      if (key) {
        resolved.set(text, key)
        keys.push(key)
      }
    }
    await registerDraftMetadata({ categories: keys, allergens: [] }, this.metadataRegistry_)
    return resolved
  }
}
