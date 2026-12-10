import { ChangeDetectionStrategy, Component, computed, ElementRef, inject } from '@angular/core'
import { DOCUMENT } from '@angular/common'
import { HttpErrorResponse } from '@angular/common/http'
import { FormsModule } from '@angular/forms'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { Product } from '@models/product.model'
import { BUSINESS_SETTINGS_DEFAULTS } from '@schemas/entities'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { formatMoney } from 'src/app/core/engine/rounding'
import { BusinessService } from '@services/business.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ProductImportService } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { TranslationService } from '@services/translation.service'
import { UnitRegistryService } from '@services/unit-registry.service'
import { UserMsgService } from '@services/user-msg.service'
import { AddSupplierFlowService } from '@services/add-supplier-flow.service'
import { NumberBoxDirective } from '@directives/number-box.directive'
import { CustomSelectComponent } from 'src/app/shared/custom-select/custom-select.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { InvoiceHeaderStripComponent } from '../invoice-header-strip/invoice-header-strip.component'
import {
  applyRowsOf,
  bigChangeMessage,
  buildApplyInvoice,
  changeText,
  ImportRowStatus,
  InvoiceReview,
  PreviewRow,
  positiveNumber,
  resolveImportCategories,
  ReviewItem,
  reviewItems
} from '../invoice-import.util'
import { BatchEntry, BatchEntryState, InvoiceBatchService } from './invoice-batch.service'

/** The base units a product may have (same list as the server and the single review). */
const BASE_UNITS = ['gram', 'ml', 'kg', 'liter', 'unit']

/** One section of the batch: the entry and, once read, its rows with what the save would do. */
interface BatchSection {
  entry: BatchEntry
  review: InvoiceReview | null
  items: ReviewItem[]
  supplierName: string
  /** Why this section's save cannot be pressed (a dictionary key); null when it can. */
  saveWhy: string | null
}

/**
 * Plan 891: the one review screen of several invoices. Each section is one file, read on its own: its own header
 * strip (supplier, date, number), its own lines and its own save, through the same `apply` request as the single
 * review. «שמירת הכל» saves the ready sections one after another.
 */
@Component({
  selector: 'app-invoice-batch',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    NumberBoxDirective,
    CustomSelectComponent,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective,
    TooltipDirective,
    InvoiceHeaderStripComponent
  ],
  templateUrl: './invoice-batch.component.html',
  // The rows, messages and actions look exactly as in the single review: its stylesheet is shared, not copied.
  styleUrls: ['../product-import.component.scss', './invoice-batch.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoiceBatchComponent {
  private readonly batch_ = inject(InvoiceBatchService)
  private readonly importService_ = inject(ProductImportService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly matcher_ = inject(ProductNameMatcherService)
  private readonly unitRegistry_ = inject(UnitRegistryService)
  private readonly business_ = inject(BusinessService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly addSupplierFlow_ = inject(AddSupplierFlowService)
  private readonly logging_ = inject(LoggingService)
  private readonly host_ = inject(ElementRef<HTMLElement>)
  private readonly document_ = inject(DOCUMENT)

  protected readonly formatMoney = formatMoney
  protected readonly changeText = changeText
  protected readonly unitOptions_ = BASE_UNITS.map((unit) => ({ value: unit, label: unit }))
  /** True while «שמירת הכל» runs. */
  private isSavingAll_ = false

  protected readonly supplierOptions_ = computed(() => [
    { value: '', label: 'import_no_supplier' },
    ...this.kitchenState_.suppliers_().map((s) => ({ value: s._id, label: s.nameHebrew }))
  ])

  protected readonly categoryOptions_ = computed(() => [
    { value: '', label: 'general_group' },
    ...this.metadataRegistry_.allCategories_().map((key) => ({ value: key, label: key }))
  ])

  private readonly knownUnits_ = computed(() => new Set<string>([...BASE_UNITS, ...this.unitRegistry_.allUnitKeys_()]))

  /** Every entry as a section; each section's rows are compared with its own supplier only. */
  protected readonly sections_ = computed<BatchSection[]>(() => {
    const products = this.kitchenState_.products_()
    const supplierList = this.kitchenState_.suppliers_()
    const suppliers = new Map(supplierList.map((s) => [s._id, s]))
    const settings = this.business_.business_()?.settings
    const knownUnits = this.knownUnits_()
    return this.batch_.entries_().map((entry) => {
      const review = entry.review
      if (!review) return { entry, review: null, items: [], supplierName: '', saveWhy: null }
      const items = reviewItems(review.rows, {
        supplierKey: review.supplierId,
        products,
        knownUnits,
        pendingIds: new Set(),
        suppliers,
        threshold: settings?.priceRiseAlertPct ?? BUSINESS_SETTINGS_DEFAULTS.priceRiseAlertPct,
        vatIncluded: review.invoice.header.vatIncluded,
        vatRatePct: settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct,
        dealerType: settings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType,
        isCredit: review.isCreditNote,
        printed: review.invoice.printed,
        matchOf: (row) => this.matchOf_(row, products)
      })
      const supplierName =
        suppliers.get(review.supplierId)?.nameHebrew ?? review.invoice.header.supplierName?.trim() ?? ''
      const saveWhy =
        review.rows.length === 0 ? 'why_list_empty' : supplierName === '' ? 'invoice_supplier_required' : null
      return { entry, review, items, supplierName, saveWhy }
    })
  })

  /** «N חשבוניות · M שורות · K מוכנות לשמירה» — the refused files are not invoices. */
  protected readonly sumText_ = computed(() => {
    const sections = this.sections_().filter((s) => s.entry.state !== 'rejected')
    const lines = sections.reduce((sum, s) => sum + (s.review?.rows.length ?? 0), 0)
    const ready = sections.filter((s) => s.entry.state === 'ready' && s.saveWhy === null).length
    return this.translation_
      .translate('import_batch_summary')
      .replace('{invoices}', String(sections.length))
      .replace('{lines}', String(lines))
      .replace('{ready}', String(ready))
  })

  /** Why «שמירת הכל» cannot be pressed (a dictionary key); null when it can. */
  protected readonly saveAllWhy_ = computed<string | null>(() => {
    const sections = this.sections_()
    if (sections.some((s) => s.entry.state === 'ready' && s.saveWhy === null)) return null
    const isReading = sections.some((s) => s.entry.state === 'queued' || s.entry.state === 'reading')
    return isReading ? 'import_batch_save_blocked_reading' : 'import_batch_save_blocked_none'
  })

  protected readonly isSaving_ = computed(() => this.batch_.entries_().some((e) => e.state === 'saving'))

  // ---- the head of a section ----

  protected isReading(state: BatchEntryState): boolean {
    return state === 'queued' || state === 'reading'
  }

  protected retry(id: number): void {
    this.batch_.retry(id)
  }

  /** Removes a section; one whose lines were edited asks first. The focus moves to the next section, else the picker. */
  protected async remove(id: number): Promise<void> {
    const entry = this.batch_.entry(id)
    if (!entry || entry.state === 'saving') return
    if (entry.isEdited && entry.state !== 'saved') {
      const ok = await this.confirmModal_.open(this.translation_.translate('discard_changes_confirm'), {
        headerKey: 'import_batch_remove',
        variant: 'danger'
      })
      if (!ok) return
    }
    const ids = this.batch_.entries_().map((e) => e.id)
    const nextId = ids[ids.indexOf(id) + 1] ?? ids[ids.indexOf(id) - 1] ?? null
    this.batch_.remove(id)
    queueMicrotask(() => this.focusAfterRemove_(nextId))
  }

  private focusAfterRemove_(nextId: number | null): void {
    const root = this.host_.nativeElement as HTMLElement
    const head = nextId === null ? null : root.querySelector<HTMLElement>(`[data-batch-head="${nextId}"]`)
    const picker = this.document_.querySelector<HTMLElement>('[data-testid="import-photo-upload"]')
    ;(head ?? picker)?.focus()
  }

  /** «הוספת עוד חשבוניות»: the chosen files join this batch. */
  protected onMoreFiles(event: Event): void {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length) this.batch_.add(files)
  }

  // ---- edits of one section (never another) ----

  protected setHeader(
    id: number,
    patch: Partial<Pick<InvoiceReview, 'supplierId' | 'invoiceDate' | 'invoiceNumber' | 'isCreditNote'>>
  ): void {
    this.batch_.edit(id, (review) => ({ ...review, ...patch }))
  }

  protected async addPrintedSupplier(id: number): Promise<void> {
    const saved = await this.addSupplierFlow_.open(this.batch_.entry(id)?.review?.invoice.header.supplierName)
    if (saved) this.setHeader(id, { supplierId: saved._id })
  }

  protected updateRow(id: number, rowId: number, patch: Partial<PreviewRow>): void {
    // A new name is matched by name only; the link belonged to the old text.
    const next = 'name' in patch ? { ...patch, matchedId: null } : patch
    this.batch_.edit(id, (review) => ({
      ...review,
      rows: review.rows.map((row) => (row.id === rowId ? { ...row, ...next } : row))
    }))
  }

  protected setPrice(id: number, rowId: number, value: string | number | null): void {
    this.updateRow(id, rowId, { price: positiveNumber(value) })
  }

  protected removeRow(id: number, rowId: number): void {
    const entry = this.batch_.entry(id)
    if (entry?.state !== 'ready') return
    this.batch_.edit(id, (review) => ({ ...review, rows: review.rows.filter((row) => row.id !== rowId) }))
    this.batch_.patch(id, { deleted: entry.deleted + 1 })
  }

  // ---- saving ----

  /** Saves one section with the same `apply` request the single review sends; true when it was saved. */
  protected async saveOne(id: number): Promise<boolean> {
    const section = this.sections_().find((s) => s.entry.id === id)
    if (!section?.review || section.entry.state !== 'ready' || section.saveWhy !== null) return false
    const bigChanges = bigChangeMessage(section.items, this.translation_.translate('import_confirm_big_change_row'))
    if (bigChanges !== null) {
      const ok = await this.confirmModal_.open(bigChanges, {
        headerKey: 'import_confirm_big_change_title',
        saveLabel: 'import_confirm_big_change_ok',
        variant: 'warning'
      })
      if (!ok) return false
    }
    const { review, items, supplierName, entry } = section
    this.batch_.patch(id, { state: 'saving', errorKey: null })
    try {
      const categoryKeys = await resolveImportCategories(items, this.metadataRegistry_)
      const settings = this.business_.business_()?.settings
      const rows = applyRowsOf(
        items,
        categoryKeys,
        review.invoice.header.vatIncluded,
        settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct,
        settings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType
      )
      const invoice = buildApplyInvoice(
        review.invoice,
        supplierName,
        review.invoiceNumber,
        review.invoiceDate,
        review.rows,
        review.isCreditNote
      )
      const result = await this.importService_.apply(review.supplierId || null, rows, invoice)
      this.batch_.patch(id, {
        state: 'saved',
        result: { created: result.created, updated: result.updated, skipped: result.skipped + entry.deleted }
      })
      if (result.invoiceId === null) this.userMsg_.onSetErrorMsg(this.translation_.translate('invoice_trail_failed'))
      return true
    } catch (err) {
      this.logging_.error({
        event: 'productImport.batch_apply_failed',
        message: 'Invoice apply failed (batch)',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
      if (this.batch_.entry(id)) this.batch_.patch(id, { state: 'ready', errorKey: 'save_failed' })
      return false
    }
  }

  /**
   * «שמירת הכל»: the ready sections one after another (a price one invoice saves is what the next compares
   * against); a section with no supplier is skipped, a failed save leaves the rest going.
   */
  protected async saveAll(): Promise<void> {
    if (this.isSavingAll_ || this.saveAllWhy_() !== null) return
    this.isSavingAll_ = true
    let failed = 0
    try {
      const ids = this.sections_()
        .filter((s) => s.entry.state === 'ready' && s.saveWhy === null)
        .map((s) => s.entry.id)
      // Each section shows its own result line; one message says when any of them failed.
      for (const id of ids) {
        if (!(await this.saveOne(id)) && this.batch_.entry(id)?.errorKey === 'save_failed') failed++
      }
    } finally {
      this.isSavingAll_ = false
    }
    if (failed > 0) this.userMsg_.onSetErrorMsg(this.translation_.translate('save_failed'))
  }

  protected resultText(entry: BatchEntry): string {
    const r = entry.result
    if (!r) return ''
    const t = (key: string) => this.translation_.translate(key)
    return `${r.created} ${t('import_created')}, ${r.updated} ${t('import_updated')}, ${r.skipped} ${t('import_skipped')}`
  }

  protected statusKey(status: ImportRowStatus): string {
    return {
      new: 'import_status_new',
      update: 'import_status_update',
      same: 'import_status_same',
      matching: 'import_status_matching'
    }[status]
  }

  private matchOf_(row: PreviewRow, products: readonly Product[]): Product | null {
    if (row.matchedId) {
      const linked = products.find((product) => product._id === row.matchedId)
      if (linked) return linked
    }
    const hit = this.matcher_.matchExact(row.name)
    return hit && hit.kind !== 'ambiguous' ? hit.product : null
  }
}
