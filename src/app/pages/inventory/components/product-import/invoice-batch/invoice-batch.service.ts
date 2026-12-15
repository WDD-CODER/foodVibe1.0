import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'

import { INVOICE_FILE_MAX_BASE64, INVOICE_FILE_MIME_TYPES } from '@schemas/ai-invoice-read.schema'
import { GeminiService } from '@services/gemini.service'
import { LoggingService } from '@services/logging.service'
import { MetadataRegistryService } from '@services/metadata-registry.service'
import type { InvoiceReadResult } from '@services/product-import.service'
import { incrementGeminiUsage } from '@utils/gemini-usage.util'
import { importErrorKey, type ImportSummary } from '../invoice-import.util'

/** Plan 891: the most files one batch reads (one AI call each); a file past it is listed as rejected. */
export const INVOICE_BATCH_MAX = 10
/** Plan 891: reads that run at the same time. */
export const INVOICE_BATCH_PARALLEL = 2
/**
 * A PDF is sent as it is, so its base64 must fit the server's cap. A photo is shrunk by the reader first, so only
 * a photo far past anything a phone makes is refused before the read.
 */
const PDF_MAX_BYTES = Math.floor((INVOICE_FILE_MAX_BASE64 * 3) / 4)
const IMAGE_MAX_BYTES = 25 * 1024 * 1024

export type BatchEntryState = 'queued' | 'reading' | 'ready' | 'failed' | 'rejected' | 'saving' | 'saved'

/** One chosen file and what became of it. Each entry is read by its own call and never shares a result. */
export interface BatchEntry {
  id: number
  file: File
  state: BatchEntryState
  /** The read's answer once `ready` (kept while saving and after the save). */
  result: InvoiceReadResult | null
  /** Why a read failed or a file was refused (a dictionary key). */
  errorKey: string | null
  /** The counts of the save, once `saved`. */
  summary: ImportSummary | null
}

/** The key that makes the same file chosen twice count once. */
const fileKey = (file: File) => `${file.name}|${file.size}|${file.lastModified}`

/**
 * Plan 891: the queue of a several-invoice upload. Each file is read with its own `readInvoice` call,
 * at most two at a time; a failure stays with its own entry. Provided by the batch review, so it ends with it.
 */
@Injectable()
export class InvoiceBatchService implements OnDestroy {
  private readonly gemini_ = inject(GeminiService)
  private readonly metadataRegistry_ = inject(MetadataRegistryService)
  private readonly logging_ = inject(LoggingService)

  private readonly entries = signal<readonly BatchEntry[]>([])
  readonly entries_ = this.entries.asReadonly()
  private nextId_ = 1
  /** The read each entry waits for; a removed or retried entry ignores an older answer. */
  private readonly readTokens_ = new Map<number, number>()
  private nextToken_ = 1
  private isDestroyed_ = false

  readonly readyCount_ = computed(() => this.entries().filter((e) => e.state === 'ready').length)
  readonly isReading_ = computed(() => this.entries().some((e) => e.state === 'queued' || e.state === 'reading'))
  readonly lineCount_ = computed(() =>
    this.entries().reduce((sum, e) => sum + (e.result && e.state !== 'failed' ? e.result.rows.length : 0), 0)
  )

  /** Adds files to the batch: a duplicate is skipped, a wrong type, too large or past the limit is refused. */
  add(files: readonly File[]): void {
    const known = new Set(this.entries().map((e) => fileKey(e.file)))
    let counted = this.entries().filter((e) => e.state !== 'rejected').length
    const added: BatchEntry[] = []
    for (const file of files) {
      const key = fileKey(file)
      if (known.has(key)) continue
      known.add(key)
      const reason = this.rejectReason_(file, counted)
      if (!reason) counted++
      added.push({
        id: this.nextId_++,
        file,
        state: reason ? 'rejected' : 'queued',
        result: null,
        errorKey: reason,
        summary: null
      })
    }
    if (added.length === 0) return
    this.entries.update((entries) => [...entries, ...added])
    this.pump_()
  }

  /** Reads a failed entry again; only that file is read. */
  retry(id: number): void {
    const entry = this.entries().find((e) => e.id === id)
    if (!entry || entry.state !== 'failed') return
    this.patch_(id, { state: 'queued', errorKey: null })
    this.pump_()
  }

  /** Drops an entry; a read still running for it is ignored when it ends. */
  remove(id: number): void {
    this.readTokens_.delete(id)
    this.entries.update((entries) => entries.filter((e) => e.id !== id))
    this.pump_()
  }

  markSaving(id: number): void {
    this.patch_(id, { state: 'saving' })
  }

  /** Back to ready after a save that did not go through. */
  markReady(id: number): void {
    this.patch_(id, { state: 'ready' })
  }

  markSaved(id: number, summary: ImportSummary | null): void {
    this.patch_(id, { state: 'saved', summary })
  }

  clear(): void {
    this.readTokens_.clear()
    this.entries.set([])
  }

  ngOnDestroy(): void {
    this.isDestroyed_ = true
    this.readTokens_.clear()
  }

  private rejectReason_(file: File, counted: number): string | null {
    if (!(INVOICE_FILE_MIME_TYPES as readonly string[]).includes(file.type)) return 'import_batch_bad_type'
    const max = file.type === 'application/pdf' ? PDF_MAX_BYTES : IMAGE_MAX_BYTES
    if (file.size > max) return 'import_batch_too_large'
    if (counted >= INVOICE_BATCH_MAX) return 'import_batch_too_many'
    return null
  }

  private patch_(id: number, patch: Partial<BatchEntry>): void {
    this.entries.update((entries) => entries.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  /** Starts queued reads, oldest first, while fewer than two run. */
  private pump_(): void {
    if (this.isDestroyed_) return
    let running = this.entries().filter((e) => e.state === 'reading').length
    for (const entry of this.entries()) {
      if (running >= INVOICE_BATCH_PARALLEL) break
      if (entry.state !== 'queued') continue
      running++
      void this.read_(entry)
    }
  }

  private async read_(entry: BatchEntry): Promise<void> {
    const token = this.nextToken_++
    this.readTokens_.set(entry.id, token)
    this.patch_(entry.id, { state: 'reading', errorKey: null })
    let patch: Partial<BatchEntry>
    try {
      const result = await this.gemini_.readInvoice(entry.file, this.metadataRegistry_.allCategories_())
      if (this.readTokens_.get(entry.id) !== token) return
      incrementGeminiUsage()
      patch = { state: 'ready', result }
    } catch (err) {
      if (this.readTokens_.get(entry.id) !== token) return
      const status = err instanceof HttpErrorResponse ? err.status : 0
      const code = err instanceof HttpErrorResponse ? String(err.error?.error ?? '') : ''
      const reason = err instanceof Error ? err.message : ''
      this.logging_.error({
        event: 'productImport.batch_file_failed',
        message: 'Invoice file read failed in a batch',
        context: { status }
      })
      patch = { state: 'failed', errorKey: importErrorKey(true, status, code, reason) }
    }
    this.readTokens_.delete(entry.id)
    this.patch_(entry.id, patch)
    this.pump_()
  }
}
