import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'

import { BUSINESS_SETTINGS_DEFAULTS } from '@schemas/entities'
import { netCostOfVat } from '@schemas/dish-analysis/net-price'
import { isZeroRatedProduct } from '@schemas/dish-analysis/purchase-vat'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { PageHeaderComponent } from 'src/app/shared/page-header/page-header.component'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { PermissionService } from '@services/permission.service'
import { SourceFilePurpose, SourceFileService } from '@services/source-file.service'
import { ApplyRow, ProductImportService } from '@services/product-import.service'
import { TranslationService } from '@services/translation.service'
import { downloadCsv } from '@utils/csv.util'
import { warnBeforeUnload } from '@utils/leave-warning.util'
import {
  BATCH_SIZE,
  CleanBase,
  classifyProductRow,
  cleanClientRows,
  cleanProductRows,
  CleanProduct,
  cleanSupplierRows,
  defaultPricePerPack,
  isVatIncludedHeader,
  FIELDS_BY_KIND,
  groupBySupplier,
  guessColumns,
  ImportFileError,
  ImportKind,
  ImportTable,
  isSendable,
  normalizeName,
  PICKABLE_UNITS,
  priceListCsv,
  readImportFile,
  RowReason,
  suppliersCsv,
  templateCsv,
  toBaseUnit
} from 'src/app/core/utils/import-file.util'
import { CustomerImportService } from '../../services/customer-import.service'

export type FileRowStatus = 'new' | 'update' | 'same' | 'problem'

interface PreviewRow {
  base: CleanBase
  status: FileRowStatus
  cells: string[]
  reasons: RowReason[]
  newSupplier: boolean
  /** The unit the product is kept in, for a unit mismatch. */
  productUnit: string
  /** Plan 944: true when the unit cell shows a picker. */
  pickUnit: boolean
  /** The unit the picker shows ('' = none picked yet). */
  unitValue: string
}

const PREVIEW_LIMIT = 50
const LEFT_OUT_SHOWN = 5
const KINDS: ImportKind[] = ['products', 'suppliers', 'clients']
const PURPOSE_BY_KIND: Record<ImportKind, SourceFilePurpose> = {
  products: 'prices',
  suppliers: 'suppliers',
  clients: 'clients'
}
/** The cells the preview table shows, per kind. */
const PREVIEW_COLUMNS: Record<ImportKind, string[]> = {
  products: [
    'file_import_field_name',
    'file_import_field_unit',
    'file_import_field_price',
    'file_import_field_supplier'
  ],
  suppliers: ['file_import_field_name', 'file_import_field_phone', 'file_import_field_tax_id'],
  clients: ['file_import_field_name', 'file_import_field_phone', 'file_import_field_email']
}

@Component({
  selector: 'app-file-import',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    CustomSelectComponent,
    EmptyStateComponent,
    LoaderComponent,
    PageHeaderComponent,
    DisabledWhyDirective,
    TooltipDirective,
    SourceFileButtonComponent
  ],
  templateUrl: './file-import.component.html',
  styleUrl: './file-import.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class FileImportComponent {
  // 1. INJECTED
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly permission_ = inject(PermissionService)
  private readonly translation_ = inject(TranslationService)
  private readonly productImport_ = inject(ProductImportService)
  private readonly customerImport_ = inject(CustomerImportService)
  private readonly sourceFiles_ = inject(SourceFileService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly logging_ = inject(LoggingService)
  private readonly business_ = inject(BusinessService)

  // 4. SIGNALS & CONSTANTS
  protected readonly kinds = KINDS
  protected readonly kind_ = signal<ImportKind>('products')
  protected readonly table_ = signal<ImportTable | null>(null)
  protected readonly mapping_ = signal<string[]>([])
  /** Plan 944: the owner's own tick of the pack-price box; null = follow the file (ticked when it lists pack sizes). */
  private readonly pricePerPackChoice_ = signal<boolean | null>(null)
  /** The owner's own tick of "prices include VAT"; null = as the column's header says. */
  private readonly priceIncludesVatChoice_ = signal<boolean | null>(null)
  protected readonly fileUnit_ = signal('')
  protected readonly rowUnits_ = signal<Record<number, string>>({})
  /** Plan 944: the rows the last save left out, by name. */
  private readonly leftOut_ = signal<string[]>([])
  protected readonly supplierId_ = signal('')
  protected readonly isReading_ = signal(false)
  protected readonly readErrorKey_ = signal<string | null>(null)
  protected readonly isSaving_ = signal(false)
  /** Set when a save stopped part way: how many rows were already saved. */
  protected readonly saveFailedAfter_ = signal<number | null>(null)
  protected readonly summary_ = signal<{ created: number; updated: number; skipped: number } | null>(null)
  protected readonly previewColumns = PREVIEW_COLUMNS
  private lastFile_: File | null = null
  /** Plan 885: the kept copy of the chosen file; uploaded once, at save time. */
  protected readonly sourceFile_ = signal<{ id: string; name: string } | null>(null)

  constructor() {
    warnBeforeUnload(() => this.hasRealChanges())
  }

  // 5. COMPUTED
  private readonly dealerType_ = computed(
    () => this.business_.business_()?.settings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType
  )
  private readonly vatRatePct_ = computed(
    () => this.business_.business_()?.settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct
  )
  /** An exempt dealer pays the VAT, so its prices stay as they are and the question is not asked. */
  protected readonly canTakeVatOff_ = computed(() => this.hasPriceColumn_() && this.dealerType_() !== 'patur')
  /** The price column includes VAT: the owner's tick, else what its header says. */
  protected readonly priceIncludesVat_ = computed(() => {
    const header = this.table_()?.header[this.mapping_().indexOf('price')] ?? ''
    return this.canTakeVatOff_() && (this.priceIncludesVatChoice_() ?? isVatIncludedHeader(header))
  })
  protected readonly priceVatText_ = computed(() =>
    this.translation_.translate('file_import_vat_taken_off').replace('{rate}', String(this.vatRatePct_()))
  )

  /** A price without VAT; goods bought with no VAT (fresh produce) keep the price of the file. */
  private withoutVat_(): (price: number, name: string, category: string) => number {
    const products = new Map(this.kitchenState_.products_().map((p) => [normalizeName(p.nameHebrew), p]))
    return (price, name, category) =>
      isZeroRatedProduct(products.get(normalizeName(name)) ?? { categories: [category], nameHebrew: name })
        ? price
        : netCostOfVat(price, this.vatRatePct_(), this.dealerType_())
  }

  protected readonly pricePerPackDefault_ = computed(() => {
    const table = this.table_()
    return table ? defaultPricePerPack(table.rows, this.mapping_()) : false
  })

  protected readonly pricePerPack_ = computed(() => this.pricePerPackChoice_() ?? this.pricePerPackDefault_())

  protected readonly unitOptions_ = [
    { value: '', label: 'file_import_pick_unit' },
    ...PICKABLE_UNITS.map((u) => ({ value: u, label: u }))
  ]

  protected readonly fileUnitOptions_ = [
    { value: '', label: 'file_import_unit_for_file' },
    ...PICKABLE_UNITS.map((u) => ({ value: u, label: u }))
  ]

  protected readonly hasUnitColumn_ = computed(() => this.mapping_().includes('unit'))

  /** The supplier chosen in the file-wide box, for the preview's supplier cell. */
  private readonly fileSupplierName_ = computed(
    () => this.kitchenState_.suppliers_().find((s) => s._id === this.supplierId_())?.nameHebrew ?? ''
  )

  protected readonly allowed_ = computed(() => this.permission_.can('editMoney', { type: 'products' }))

  protected readonly fieldOptions_ = computed(() => [
    { value: '', label: 'file_import_field_none' },
    ...FIELDS_BY_KIND[this.kind_()].map((f) => ({ value: f.key, label: f.labelKey }))
  ])

  protected readonly supplierOptions_ = computed(() => [
    { value: '', label: 'import_no_supplier' },
    ...this.kitchenState_.suppliers_().map((s) => ({ value: s._id, label: s.nameHebrew }))
  ])

  protected readonly hasSupplierColumn_ = computed(() => this.mapping_().includes('supplier'))
  protected readonly hasPriceColumn_ = computed(() => this.mapping_().includes('price'))

  /** The file's rows cleaned by the chosen mapping. */
  private readonly cleaned_ = computed<CleanBase[]>(() => {
    const table = this.table_()
    if (!table) return []
    const mapping = this.mapping_()
    switch (this.kind_()) {
      case 'products':
        return cleanProductRows(table.rows, mapping, {
          pricePerPack: this.pricePerPack_(),
          fileUnit: this.fileUnit_(),
          rowUnits: this.rowUnits_(),
          ...(this.priceIncludesVat_() ? { withoutVat: this.withoutVat_() } : {})
        })
      case 'suppliers':
        return cleanSupplierRows(table.rows, mapping)
      default:
        return cleanClientRows(table.rows, mapping)
    }
  })

  /** Why the file cannot be saved yet (a dictionary key), or null. */
  protected readonly missingKey_ = computed<string | null>(() => {
    if (!this.mapping_().includes('name')) return 'file_import_name_required'
    if (this.kind_() === 'clients' && !this.mapping_().includes('phone')) return 'file_import_phone_required'
    return null
  })

  private readonly existingSuppliers_ = computed(
    () => new Map(this.kitchenState_.suppliers_().map((s) => [normalizeName(s.nameHebrew), s._id]))
  )

  /** Every row with what the save would do to it. Nothing is sent until the owner presses save. */
  protected readonly preview_ = computed<PreviewRow[]>(() => {
    const kind = this.kind_()
    const suppliers = this.existingSuppliers_()
    const productsByName = new Map(this.kitchenState_.products_().map((p) => [normalizeName(p.nameHebrew), p]))
    return this.cleaned_().map((row) => {
      let status: FileRowStatus = row.reasons.length ? 'problem' : 'new'
      let reasons: RowReason[] = row.reasons
      let newSupplier = false
      let pickUnit = false
      let unitValue = ''
      let productUnit = ''
      let cells: string[] = [row.name]
      if (kind === 'products') {
        const p = row as CleanProduct
        const supplierName = this.hasSupplierColumn_() ? p.supplierName : ''
        const supplierId = this.hasSupplierColumn_()
          ? (suppliers.get(normalizeName(supplierName)) ?? null)
          : this.supplierId_() || null
        newSupplier = this.hasSupplierColumn_() && supplierName !== '' && supplierId === null
        const match = productsByName.get(normalizeName(p.name))
        // The save uses this same classification (plan 877), so the result line equals the preview counts.
        const verdict = classifyProductRow(p, match, supplierId)
        status = verdict.status
        reasons = verdict.reasons
        const unitUnreadable = p.reasons.includes('unit_unknown')
        pickUnit =
          status !== 'same' && (unitUnreadable || !toBaseUnit(p.unitWord ?? '') || reasons.includes('unit_mismatch'))
        unitValue = unitUnreadable ? '' : p.baseUnit
        if (reasons.includes('unit_mismatch') && verdict.productUnit) productUnit = verdict.productUnit
        cells = [
          p.name,
          unitUnreadable ? '' : this.labelOf_(p.baseUnit),
          p.price === null ? '' : String(p.price),
          this.hasSupplierColumn_() ? p.supplierName : this.fileSupplierName_()
        ]
      } else if (kind === 'suppliers') {
        const s = row as unknown as { phone: string; taxId: string }
        if (!row.reasons.length && suppliers.has(normalizeName(row.name))) status = 'same'
        cells = [row.name, s.phone, s.taxId]
      } else {
        const c = row as unknown as { phone: string; email: string }
        cells = [row.name, c.phone, c.email]
      }
      return { base: row, status, cells, reasons, newSupplier, pickUnit, unitValue, productUnit }
    })
  })

  protected readonly shownRows_ = computed(() => this.preview_().slice(0, PREVIEW_LIMIT))

  protected readonly counts_ = computed(() => {
    const rows = this.preview_()
    const count = (s: FileRowStatus) => rows.filter((r) => r.status === s).length
    return {
      total: rows.length,
      new: count('new'),
      changed: count('update'),
      same: count('same'),
      problems: count('problem')
    }
  })

  protected readonly newSupplierNames_ = computed(() => {
    if (this.kind_() !== 'products') return []
    const names = new Map<string, string>()
    const sending = new Set(this.sendable_().map((r) => r.base.index))
    for (const r of this.preview_()) {
      const p = r.base as CleanProduct
      if (r.newSupplier && sending.has(p.index) && !names.has(normalizeName(p.supplierName)))
        names.set(normalizeName(p.supplierName), p.supplierName)
    }
    return [...names.values()]
  })

  /**
   * Products: only rows with no problem are saved (a row that needs review waits until the file is fixed). An unchanged
   * row in a unit the server does not take (plan 878: `unit_unknown` yet `same`) is not sent either.
   */
  private readonly sendable_ = computed(() =>
    this.preview_().filter((r) =>
      this.kind_() === 'products'
        ? r.status !== 'problem' && !r.base.reasons.includes('unit_unknown')
        : isSendable(r.base)
    )
  )

  /** Why the save button is off (a dictionary key), or null when it works. */
  protected readonly saveWhy_ = computed<string | null>(() => {
    if (!this.table_()) return 'file_import_why_no_file'
    if (this.missingKey_()) return this.missingKey_()
    if (this.sendable_().length === 0) return 'file_import_why_nothing'
    return null
  })

  // 6. METHODS
  /** True while a file is previewed and not yet saved (leave guard). */
  hasRealChanges(): boolean {
    return this.table_() !== null && this.summary_() === null
  }

  protected labelOf_(key: string): string {
    return this.translation_.translate(key)
  }

  protected reasonKey_(reason: RowReason): string {
    return `file_import_reason_${reason}`
  }

  /** Plan 944: the text of one held-back reason; a unit mismatch names both units. */
  protected reasonText_(row: PreviewRow, reason: RowReason): string {
    if (reason === 'unit_mismatch' && row.productUnit) {
      return this.translation_
        .translate('file_import_reason_unit_mismatch_named')
        .replace('{product}', this.labelOf_(row.productUnit))
        .replace('{file}', this.labelOf_((row.base as CleanProduct).baseUnit))
    }
    return this.translation_.translate(this.reasonKey_(reason))
  }

  protected setRowUnit(index: number, unit: string): void {
    this.rowUnits_.update((m) => {
      const next = { ...m }
      if (unit) next[index] = unit
      else delete next[index]
      return next
    })
  }

  protected togglePerPack(): void {
    this.pricePerPackChoice_.set(!this.pricePerPack_())
  }

  protected toggleIncludesVat(): void {
    this.priceIncludesVatChoice_.set(!this.priceIncludesVat_())
  }

  protected leftOutText_(): string {
    const names = this.leftOut_()
    if (!names.length) return ''
    const shown = names.slice(0, LEFT_OUT_SHOWN).join(', ')
    const more =
      names.length > LEFT_OUT_SHOWN
        ? ' ' +
          this.translation_.translate('file_import_left_out_more').replace('{n}', String(names.length - LEFT_OUT_SHOWN))
        : ''
    return this.translation_.translate('file_import_left_out').replace('{names}', shown) + more
  }

  protected statusKey_(status: FileRowStatus): string {
    return `file_import_status_${status}`
  }

  protected sampleOf_(index: number): string {
    return this.table_()?.rows[0]?.[index] ?? ''
  }

  protected async setKind(kind: ImportKind): Promise<void> {
    if (kind === this.kind_()) return
    if (this.table_()) {
      const ok = await this.confirmModal_.open(this.translation_.translate('file_import_change_kind_confirm'))
      if (!ok) return
      this.clearFile_()
    }
    this.kind_.set(kind)
  }

  protected setMapping(index: number, field: string): void {
    this.mapping_.update((m) => {
      const next = m.map((f, i) => (i === index ? field : f === field && field !== '' ? '' : f))
      return next
    })
  }

  protected async onFileChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0] ?? null
    input.value = ''
    if (file) await this.read_(file)
  }

  protected retryRead(): void {
    if (this.lastFile_) void this.read_(this.lastFile_)
  }

  private async read_(file: File): Promise<void> {
    this.lastFile_ = file
    this.sourceFile_.set(null)
    this.isReading_.set(true)
    this.readErrorKey_.set(null)
    this.summary_.set(null)
    this.leftOut_.set([])
    this.saveFailedAfter_.set(null)
    try {
      const table = await readImportFile(file)
      this.table_.set(table)
      this.mapping_.set(guessColumns(this.kind_(), table.header))
      this.supplierId_.set('')
      this.pricePerPackChoice_.set(null)
      this.priceIncludesVatChoice_.set(null)
      this.fileUnit_.set('')
      this.rowUnits_.set({})
    } catch (err) {
      this.table_.set(null)
      const code = err instanceof ImportFileError ? err.code : 'unreadable'
      this.readErrorKey_.set(
        code === 'too_big'
          ? 'file_import_too_big'
          : code === 'bad_type'
            ? 'file_import_bad_type'
            : 'file_import_unreadable'
      )
    } finally {
      this.isReading_.set(false)
    }
  }

  private clearFile_(): void {
    this.table_.set(null)
    this.mapping_.set([])
    this.pricePerPackChoice_.set(null)
    this.priceIncludesVatChoice_.set(null)
    this.fileUnit_.set('')
    this.rowUnits_.set({})
    this.leftOut_.set([])
    this.summary_.set(null)
    this.saveFailedAfter_.set(null)
    this.readErrorKey_.set(null)
    this.lastFile_ = null
    this.sourceFile_.set(null)
  }

  protected downloadTemplate(): void {
    downloadCsv(templateCsv(this.kind_()), `template-${this.kind_()}.csv`)
  }

  protected downloadPrices(): void {
    downloadCsv(priceListCsv(this.kitchenState_.products_(), this.kitchenState_.suppliers_()), 'price-list.csv')
  }

  protected downloadSuppliers(): void {
    downloadCsv(suppliersCsv(this.kitchenState_.suppliers_()), 'suppliers.csv')
  }

  /** Saves what the preview shows: suppliers first, then one batch at a time, each after the previous answered. */
  protected async save(): Promise<void> {
    if (this.saveWhy_() || this.isSaving_()) return
    this.isSaving_.set(true)
    this.saveFailedAfter_.set(null)
    const total = { created: 0, updated: 0, skipped: 0 }
    let saved = 0
    try {
      const sending = this.sendable_()
      const heldBack = this.preview_().length - sending.length
      const rows = sending.map((r) => r.base)
      const sentIndexes = new Set(sending.map((r) => r.base.index))
      this.leftOut_.set(
        this.preview_()
          .filter((r) => !sentIndexes.has(r.base.index))
          .map((r) => r.base.name || `#${r.base.index + 1}`)
      )
      const sourceFileId = await this.keepFile_()
      if (this.kind_() === 'products') {
        saved = await this.saveProducts_(rows as CleanProduct[], total, sourceFileId)
      } else if (this.kind_() === 'suppliers') saved = await this.saveSuppliers_(rows, total, sourceFileId)
      else saved = await this.saveClients_(rows, total, sourceFileId)
      // Rows held back are skipped, as the preview counted them (plan 944: for every kind).
      total.skipped += heldBack
      this.summary_.set(total)
    } catch (err) {
      this.logging_.error({
        event: 'fileImport.save_failed',
        message: 'Customer file import failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0, savedRows: saved }
      })
      this.saveFailedAfter_.set(this.savedRows_)
    } finally {
      this.isSaving_.set(false)
    }
  }

  /** Keeps the chosen file right before the rows are saved; a retry after a stopped save reuses the kept copy. */
  private async keepFile_(): Promise<string | undefined> {
    const kept = this.sourceFile_()
    if (kept) return kept.id
    const file = this.lastFile_
    if (!file) return undefined
    const id = await this.sourceFiles_.upload(file, PURPOSE_BY_KIND[this.kind_()])
    if (id) this.sourceFile_.set({ id, name: file.name })
    return id ?? undefined
  }

  /** Rows already saved by the running save (for the "stopped after N rows" message). */
  private savedRows_ = 0

  private async saveSuppliers_(
    rows: CleanBase[],
    total: { created: number; updated: number; skipped: number },
    sourceFileId?: string
  ): Promise<number> {
    this.savedRows_ = 0
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE) as unknown as {
        name: string
        contactPerson: string
        phone: string
        taxId: string
        minOrderMov: number
        leadTimeDays: number
      }[]
      const result = await this.customerImport_.applySuppliers(
        batch.map((r) => ({
          name: r.name,
          contactPerson: r.contactPerson,
          phone: r.phone,
          taxId: r.taxId,
          minOrderMov: r.minOrderMov,
          leadTimeDays: r.leadTimeDays
        })),
        sourceFileId
      )
      total.created += result.created
      total.skipped += result.skipped
      this.savedRows_ += batch.length
    }
    return this.savedRows_
  }

  private async saveClients_(
    rows: CleanBase[],
    total: { created: number; updated: number; skipped: number },
    sourceFileId?: string
  ): Promise<number> {
    this.savedRows_ = 0
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE) as unknown as {
        name: string
        phone: string
        email: string
        companyName: string
        notes: string
      }[]
      const result = await this.customerImport_.applyClients(
        batch.map((r) => ({
          name: r.name,
          phone: r.phone,
          email: r.email,
          companyName: r.companyName,
          notes: r.notes
        })),
        sourceFileId
      )
      total.created += result.created
      total.skipped += result.skipped
      this.savedRows_ += batch.length
    }
    return this.savedRows_
  }

  private async saveProducts_(
    rows: CleanProduct[],
    total: { created: number; updated: number; skipped: number },
    sourceFileId?: string
  ): Promise<number> {
    this.savedRows_ = 0
    // Suppliers named in the file that the business does not have yet are created first, name only.
    const names = this.newSupplierNames_()
    for (let i = 0; i < names.length; i += BATCH_SIZE) {
      await this.customerImport_.applySuppliers(
        names.slice(i, i + BATCH_SIZE).map((name) => ({ name })),
        sourceFileId
      )
    }
    const known = this.existingSuppliers_()
    const groups = this.hasSupplierColumn_() ? [...groupBySupplier(rows).values()] : [{ name: '', rows }]
    for (const group of groups) {
      const supplierId = this.hasSupplierColumn_()
        ? group.name
          ? (known.get(normalizeName(group.name)) ?? null)
          : null
        : this.supplierId_() || null
      for (let i = 0; i < group.rows.length; i += BATCH_SIZE) {
        const batch = group.rows.slice(i, i + BATCH_SIZE)
        const applyRows: ApplyRow[] = batch.map((r) => ({
          name: r.name,
          baseUnit: r.baseUnit,
          price: r.price,
          category: r.category ? (this.translation_.resolveCategory(r.category) ?? r.category) : r.category,
          purchaseUnit: r.purchaseUnit,
          purchaseQty: r.purchaseQty
        }))
        const result = await this.productImport_.apply(supplierId, applyRows, undefined, sourceFileId)
        total.created += result.created
        total.updated += result.updated
        total.skipped += result.skipped
        this.savedRows_ += batch.length
      }
    }
    return this.savedRows_
  }

  protected foundText_(): string {
    return this.translation_.translate('file_import_found').replace('{n}', String(this.counts_().total))
  }

  protected countsText_(): string {
    const c = this.counts_()
    return this.translation_
      .translate('file_import_counts')
      .replace('{new}', String(c.new))
      .replace('{changed}', String(c.changed))
      .replace('{same}', String(c.same))
      .replace('{problems}', String(c.problems))
  }

  protected summaryText_(): string {
    const s = this.summary_()
    if (!s) return ''
    return this.translation_
      .translate('file_import_saved_summary')
      .replace('{created}', String(s.created))
      .replace('{updated}', String(s.updated))
      .replace('{skipped}', String(s.skipped))
  }

  protected failedText_(): string {
    return this.translation_
      .translate('file_import_partial_failed')
      .replace('{n}', String(this.saveFailedAfter_() ?? 0))
  }
}
