import { computed, inject, Injectable, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { INVOICE_FILE_MAX_BASE64, INVOICE_FILE_MIME_TYPES } from '@schemas/ai-invoice-read.schema'
import { GeminiService } from '@services/gemini.service'
import { KitchenStateService } from '@services/kitchen-state.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { ProductImportService } from '@services/product-import.service'
import { ProductNameMatcherService } from '@services/product-name-matcher.service'
import { incrementGeminiUsage } from '@utils/gemini-usage.util'
import { importErrorKey, ImportSummary, InvoiceReview, reviewFromRead } from '../invoice-import.util'

/** Plan 891: at most this many files in one batch (each is one AI read; the server allows 60 per 15 minutes). */
export const INVOICE_BATCH_MAX = 10
/** Plan 891: reads that run at the same time. */
export const INVOICE_BATCH_PARALLEL = 2
/** A photo is shrunk before it is sent, so only an absurd one is refused up front. */
export const INVOICE_BATCH_IMAGE_MAX_BYTES = 25 * 1024 * 1024

export type BatchEntryState = 'queued' | 'reading' | 'ready' | 'failed' | 'rejected' | 'saving' | 'saved'

/** One chosen file and its own invoice: never shares rows, supplier, date or number with another entry. */
export interface BatchEntry {
  id: number
  file: File
  state: BatchEntryState
  /** Why it was rejected, why the read failed, or why the last save failed (a dictionary key). */
  errorKey: string | null
  review: InvoiceReview | null
  /** Rows the owner removed from this invoice; they count as skipped. */
  deleted: number
  /** True once the owner changed something in this section (removing it then asks first). */
  isEdited: boolean
  hasMatchFailed: boolean
  result: ImportSummary | null
}

/** The reason a file is refused before any call (a dictionary key), or null when it may be read. */
export function batchRejectReason(file: File): string | null {
  if (!(INVOICE_FILE_MIME_TYPES as readonly string[]).includes(file.type)) return 'import_batch_bad_type'
  // A PDF is sent as it is: its base64 must fit the server's cap.
  if (file.type === 'application/pdf' && Math.ceil(file.size / 3) * 4 > INVOICE_FILE_MAX_BASE64) {
    return 'import_batch_too_large'
  }
  if (file.size > INVOICE_BATCH_IMAGE_MAX_BYTES) return 'import_batch_too_large'
  return null
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified

/**
 * Plan 891: the queue of several invoices chosen together. Each file is read with its own
 * `GeminiService.readInvoice` call (never one call for several), at most two at a time; a failure stays with its file.
 * Provided by the import page, so the queue lives and dies with it.
 */
@Injectable()
export class InvoiceBatchService {
  private readonly gemini_ = inject(GeminiService)
  private readonly importService_ = inject(ProductImportService)
  private readonly kitchenState_ = inject(KitchenStateService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly matcher_ = inject(ProductNameMatcherService)
  private readonly logging_ = inject(LoggingService)

  readonly entries_ = signal<BatchEntry[]>([])
  /** True while an invoice of the batch is still to be read, reviewed or saved (the leave warning). */
  readonly hasUnsaved_ = computed(() =>
    this.entries_().some(
      (e) => e.state === 'queued' || e.state === 'reading' || e.state === 'ready' || e.state === 'saving'
    )
  )
  private running_ = 0
  private nextId_ = 1
  private nextRowId_ = 1

  /** Lists the files: a duplicate is listed once, a refused or extra file is `rejected` with its reason. */
  add(files: readonly File[]): void {
    const added: BatchEntry[] = []
    for (const file of files) {
      const listed = [...this.entries_(), ...added]
      if (listed.some((e) => sameFile(e.file, file))) continue
      const counted = listed.filter((e) => e.state !== 'rejected').length
      const reason = counted >= INVOICE_BATCH_MAX ? 'import_batch_too_many' : batchRejectReason(file)
      added.push({
        id: this.nextId_++,
        file,
        state: reason ? 'rejected' : 'queued',
        errorKey: reason,
        review: null,
        deleted: 0,
        isEdited: false,
        hasMatchFailed: false,
        result: null
      })
    }
    if (added.length === 0) return
    this.entries_.update((entries) => [...entries, ...added])
    this.pump_()
  }

  /** Drops the entry; a read still running for it is ignored when it ends. */
  remove(id: number): void {
    this.entries_.update((entries) => entries.filter((e) => e.id !== id))
  }

  /** Reads a failed file again, alone. */
  retry(id: number): void {
    const entry = this.entry(id)
    if (entry?.state !== 'failed') return
    this.patch(id, { state: 'queued', errorKey: null })
    this.pump_()
  }

  entry(id: number): BatchEntry | undefined {
    return this.entries_().find((e) => e.id === id)
  }

  patch(id: number, patch: Partial<BatchEntry>): void {
    this.entries_.update((entries) => entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  /** The owner's edit of one entry's review; the other entries are never touched. */
  edit(id: number, change: (review: InvoiceReview) => InvoiceReview): void {
    const entry = this.entry(id)
    if (!entry?.review || entry.state !== 'ready') return
    this.patch(id, { review: change(entry.review), isEdited: true })
  }

  private pump_(): void {
    while (this.running_ < INVOICE_BATCH_PARALLEL) {
      const next = this.entries_().find((e) => e.state === 'queued')
      if (!next) return
      this.running_++
      this.patch(next.id, { state: 'reading', errorKey: null })
      void this.read_(next.id, next.file).finally(() => {
        this.running_--
        this.pump_()
      })
    }
  }

  private async read_(id: number, file: File): Promise<void> {
    try {
      const read = await this.gemini_.readInvoice(file, this.metadataRegistry_.allCategories_())
      incrementGeminiUsage()
      if (!this.entry(id)) return
      const known = this.kitchenState_.suppliers_().some((s) => s._id === read.supplier.supplierId)
      let review = reviewFromRead(read, file, known, () => this.nextRowId_++)
      let hasMatchFailed = false
      if (review.rows.length > 0) {
        review = await this.resolveFromMemory_(review)
        const matched = await this.matchWithAi_(review)
        review = matched.review
        hasMatchFailed = matched.hasMatchFailed
      }
      if (!this.entry(id)) return
      this.patch(id, { state: 'ready', review, hasMatchFailed })
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      const code = err instanceof HttpErrorResponse ? String(err.error?.error ?? '') : ''
      const reason = err instanceof Error ? err.message : ''
      this.logging_.error({
        event: 'productImport.batch_file_failed',
        message: 'Invoice file read failed (batch)',
        context: { status }
      })
      if (this.entry(id)) this.patch(id, { state: 'failed', errorKey: importErrorKey(true, status, code, reason) })
    }
  }

  /** Plan 627, per invoice: rows this supplier's lines were linked to before arrive linked. */
  private async resolveFromMemory_(review: InvoiceReview): Promise<InvoiceReview> {
    try {
      const names = review.rows.slice(0, 200).map((row) => row.name)
      const matches = await this.importService_.resolve(review.invoice.supplierKey, names)
      const ids = new Set(this.kitchenState_.products_().map((p) => p._id))
      const linked = new Map(matches.filter((m) => ids.has(m.productId)).map((m) => [m.i, m.productId]))
      return {
        ...review,
        rows: review.rows.map((row, i) => (linked.has(i) ? { ...row, matchedId: linked.get(i)! } : row))
      }
    } catch (err) {
      this.logging_.error({
        event: 'productImport.resolve_failed',
        message: 'Memory match failed',
        context: { status: err instanceof HttpErrorResponse ? err.status : 0 }
      })
      return review
    }
  }

  /** One matching call for this invoice's names that no link or exact name settles. */
  private async matchWithAi_(review: InvoiceReview): Promise<{ review: InvoiceReview; hasMatchFailed: boolean }> {
    const products = this.kitchenState_.products_()
    const ids = new Set(products.map((p) => p._id))
    const pending = review.rows.filter((row) => {
      if (row.matchedId && ids.has(row.matchedId)) return false
      const hit = this.matcher_.matchExact(row.name)
      return !hit || hit.kind === 'ambiguous'
    })
    if (pending.length === 0) return { review, hasMatchFailed: false }
    let hasMatchFailed = false
    try {
      const found = await this.matcher_.matchNames(
        pending.map((row) => ({ key: String(row.id), name: row.name, unit: row.baseUnit })),
        { onAiFailure: () => (hasMatchFailed = true) }
      )
      const rows = review.rows.map((row) => {
        const hit = found.get(String(row.id))
        return hit ? { ...row, matchedId: hit.product._id } : row
      })
      return { review: { ...review, rows }, hasMatchFailed }
    } catch {
      return { review, hasMatchFailed: true }
    }
  }
}
