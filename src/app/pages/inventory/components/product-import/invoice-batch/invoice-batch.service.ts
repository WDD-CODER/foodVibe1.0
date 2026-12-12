import { HttpErrorResponse } from '@angular/common/http'
import { computed, DestroyRef, inject, Injectable, Signal, signal } from '@angular/core'
import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import type { InvoiceReadResult } from '@services/product-import.service'
import { INVOICE_FILE_MAX_BASE64, INVOICE_FILE_MIME_TYPES } from '@schemas/ai-invoice-read.schema'
import { incrementGeminiUsage } from '@utils/gemini-usage.util'
import { importErrorKey } from '../invoice-import.util'

export const INVOICE_BATCH_MAX = 10
export const INVOICE_BATCH_CONCURRENCY = 2

export type BatchStatus = 'queued' | 'reading' | 'ready' | 'failed' | 'rejected' | 'saving' | 'saved'

/** What one section's review is filled from; the object stays the same for the life of the read. */
export interface BatchRead {
  id: number
  file: File
  result: InvoiceReadResult
}

export interface BatchEntry {
  id: number
  file: File
  status: BatchStatus
  /** Why it failed or was rejected (a dictionary key). */
  errorKey: string | null
  read: BatchRead | null
}

/** What a section's review tells the batch about itself. */
export interface BatchSection {
  lines: Signal<number>
  isEdited: Signal<boolean>
  isSupplierMissing: Signal<boolean>
  canSave: Signal<boolean>
  save(): Promise<boolean>
}

/** Plan 891: the files of one upload. Each is read with its own call, a few at a time; nothing is shared between them. */
@Injectable()
export class InvoiceBatchService {
  private readonly gemini_ = inject(GeminiService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly logging_ = inject(LoggingService)

  private readonly list_ = signal<BatchEntry[]>([])
  private readonly sectionMap_ = signal<ReadonlyMap<number, BatchSection>>(new Map())
  private nextId_ = 1
  private active_ = 0

  readonly entries_ = this.list_.asReadonly()
  readonly sections_ = this.sectionMap_.asReadonly()
  readonly isOpen_ = computed(() => this.list_().length > 0)
  /** True while an invoice is on its way or waits for its save (the leave guard). */
  readonly hasUnsaved_ = computed(() =>
    this.list_().some((entry) => ['queued', 'reading', 'ready', 'saving'].includes(entry.status))
  )

  constructor() {
    // Leaving the page stops the queue: a file not yet sent is never read.
    inject(DestroyRef).onDestroy(() => this.list_.set([]))
  }

  add(files: readonly File[]): void {
    for (const file of files) {
      const isListed = this.list_().some(
        ({ file: f }) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
      )
      if (isListed) continue
      const errorKey = this.rejectionOf_(file)
      const entry: BatchEntry = {
        id: this.nextId_++,
        file,
        status: errorKey ? 'rejected' : 'queued',
        errorKey,
        read: null
      }
      this.list_.update((list) => [...list, entry])
    }
    this.pump_()
  }

  remove(id: number): void {
    this.list_.update((list) => list.filter((entry) => entry.id !== id))
  }

  retry(id: number): void {
    if (this.list_().find((entry) => entry.id === id)?.status !== 'failed') return
    this.patch_(id, { status: 'queued', errorKey: null })
    this.pump_()
  }

  setStatus(id: number, status: 'ready' | 'saving' | 'saved'): void {
    this.patch_(id, { status })
  }

  attach(id: number, section: BatchSection): void {
    this.sectionMap_.update((map) => new Map(map).set(id, section))
  }

  detach(id: number): void {
    this.sectionMap_.update((map) => new Map([...map].filter(([key]) => key !== id)))
  }

  private rejectionOf_(file: File): string | null {
    if (!(INVOICE_FILE_MIME_TYPES as readonly string[]).includes(file.type)) return 'import_batch_bad_type'
    // A PDF is sent as it is; an image is scaled down first, so its size is judged by the read.
    if (file.type === 'application/pdf' && Math.ceil(file.size / 3) * 4 > INVOICE_FILE_MAX_BASE64) {
      return 'import_batch_too_large'
    }
    const taken = this.list_().filter((entry) => entry.status !== 'rejected').length
    return taken >= INVOICE_BATCH_MAX ? 'import_batch_too_many' : null
  }

  private patch_(id: number, patch: Partial<BatchEntry>): void {
    this.list_.update((list) => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)))
  }

  private pump_(): void {
    while (this.active_ < INVOICE_BATCH_CONCURRENCY) {
      const next = this.list_().find((entry) => entry.status === 'queued')
      if (!next) return
      this.active_++
      this.patch_(next.id, { status: 'reading' })
      void this.read_(next.id, next.file).finally(() => {
        this.active_--
        this.pump_()
      })
    }
  }

  private async read_(id: number, file: File): Promise<void> {
    try {
      const result = await this.gemini_.readInvoice(file, this.metadataRegistry_.allCategories_())
      incrementGeminiUsage()
      // A removed entry's answer is dropped: `patch_` finds nothing to change.
      if (result.rows.length === 0) this.patch_(id, { status: 'failed', errorKey: 'import_nothing_found' })
      else this.patch_(id, { status: 'ready', read: { id, file, result } })
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      const code = err instanceof HttpErrorResponse ? String(err.error?.error ?? '') : ''
      const reason = err instanceof Error ? err.message : ''
      if (reason === 'FILE_TOO_LARGE') this.patch_(id, { status: 'rejected', errorKey: 'import_batch_too_large' })
      else this.patch_(id, { status: 'failed', errorKey: importErrorKey(true, status, code, reason) })
      this.logging_.error({
        event: 'productImport.file_failed',
        message: 'Invoice file read failed',
        context: { status }
      })
    }
  }
}
