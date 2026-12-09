import { HttpErrorResponse } from '@angular/common/http'
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core'
import { INVOICE_FILE_MAX_BASE64, INVOICE_FILE_MIME_TYPES } from '@schemas/ai-invoice-read.schema'
import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import { incrementGeminiUsage } from '@utils/gemini-usage.util'
import { importErrorKey, ReadInvoiceFile } from '../invoice-import.util'

/** At most this many invoices in one batch: well inside the server's read limit. */
export const INVOICE_BATCH_MAX = 10
const READS_AT_ONCE = 2

export type BatchEntryState = 'queued' | 'reading' | 'ready' | 'failed' | 'rejected' | 'saving' | 'saved'

export interface BatchEntry {
  id: number
  file: File
  state: BatchEntryState
  /** Why a `failed` or `rejected` entry is so (a dictionary key). */
  reasonKey: string | null
  /** The file with its read's answer; set once the entry is `ready` and kept after that. */
  read: ReadInvoiceFile | null
}

const sameFile = (a: File, b: File): boolean =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified

/**
 * Plan 891: the files of one batch. Each is read by its own `readInvoice` call, at most two at a time, so one
 * invoice's lines can never reach another's. Provided by the import page.
 */
@Injectable()
export class InvoiceBatchService {
  private readonly gemini_ = inject(GeminiService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly logging_ = inject(LoggingService)

  private readonly entries_ = signal<BatchEntry[]>([])
  readonly entries = this.entries_.asReadonly()
  /** True while leaving the page would lose a file not read yet or an invoice not saved yet. */
  readonly hasUnsaved = computed(() =>
    this.entries_().some((e) => e.state !== 'saved' && e.state !== 'failed' && e.state !== 'rejected')
  )

  private nextId_ = 1
  private running_ = 0

  constructor() {
    inject(DestroyRef).onDestroy(() => this.entries_.set([]))
  }

  /** Lists the files; a file already listed is not listed again. */
  add(files: readonly File[]): void {
    for (const file of files) {
      const entries = this.entries_()
      if (entries.some((e) => sameFile(e.file, file))) continue
      const reasonKey = this.refusalOf_(file, entries.filter((e) => e.state !== 'rejected').length)
      const state: BatchEntryState = reasonKey ? 'rejected' : 'queued'
      this.entries_.set([...entries, { id: this.nextId_++, file, state, reasonKey, read: null }])
    }
    this.pump_()
  }

  retry(id: number): void {
    if (this.entries_().find((e) => e.id === id)?.state !== 'failed') return
    this.patch_(id, { state: 'queued', reasonKey: null })
    this.pump_()
  }

  /** A read still running for a removed entry is dropped when it ends. */
  remove(id: number): void {
    this.entries_.update((entries) => entries.filter((e) => e.id !== id))
  }

  setSaving(id: number, isSaving: boolean): void {
    const from: BatchEntryState = isSaving ? 'ready' : 'saving'
    if (this.entries_().find((e) => e.id === id)?.state !== from) return
    this.patch_(id, { state: isSaving ? 'saving' : 'ready' })
  }

  markSaved(id: number): void {
    this.patch_(id, { state: 'saved' })
  }

  private refusalOf_(file: File, listed: number): string | null {
    if (!(INVOICE_FILE_MIME_TYPES as readonly string[]).includes(file.type)) return 'import_batch_bad_type'
    // A PDF is sent as it is; an image is shrunk by the read, which refuses it if it is still too big.
    if (file.type === 'application/pdf' && Math.ceil(file.size / 3) * 4 > INVOICE_FILE_MAX_BASE64) {
      return 'import_batch_too_large'
    }
    return listed >= INVOICE_BATCH_MAX ? 'import_batch_too_many' : null
  }

  private patch_(id: number, patch: Partial<BatchEntry>): void {
    this.entries_.update((entries) => entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  private pump_(): void {
    while (this.running_ < READS_AT_ONCE) {
      const next = this.entries_().find((e) => e.state === 'queued')
      if (!next) return
      void this.read_(next)
    }
  }

  private async read_({ id, file }: BatchEntry): Promise<void> {
    this.running_++
    this.patch_(id, { state: 'reading' })
    try {
      const result = await this.gemini_.readInvoice(file, this.metadataRegistry_.allCategories_())
      incrementGeminiUsage()
      if (result.rows.length === 0) this.patch_(id, { state: 'failed', reasonKey: 'import_nothing_found' })
      else this.patch_(id, { state: 'ready', read: { id, file, result } })
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0
      const code = err instanceof HttpErrorResponse ? String(err.error?.error ?? '') : ''
      const reason = err instanceof Error ? err.message : ''
      if (reason === 'FILE_TOO_LARGE') {
        this.patch_(id, { state: 'rejected', reasonKey: 'import_batch_too_large' })
        return
      }
      this.patch_(id, { state: 'failed', reasonKey: importErrorKey(true, status, code, reason) })
      this.logging_.error({
        event: 'productImport.file_failed',
        message: 'Invoice file read failed',
        context: { status }
      })
    } finally {
      this.running_--
      this.pump_()
    }
  }
}
