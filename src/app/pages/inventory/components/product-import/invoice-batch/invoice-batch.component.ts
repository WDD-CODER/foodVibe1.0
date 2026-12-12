import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren
} from '@angular/core'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'

import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ConfirmModalService } from '@services/confirm-modal.service'
import type { InvoiceReadResult } from '@services/product-import.service'
import { TranslationService } from '@services/translation.service'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ProductImportComponent } from '../product-import.component'
import { BatchEntry, BatchEntryState, InvoiceBatchService } from './invoice-batch.service'

type PreRead = { file: File; result: InvoiceReadResult }

/**
 * Plan 891: the one review screen of several invoices. Each read invoice gets its own section, and the section is
 * the single-invoice review itself (embedded), so every invoice keeps its own rows, supplier, date and number.
 */
@Component({
  selector: 'app-invoice-batch',
  standalone: true,
  imports: [
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective,
    TooltipDirective,
    forwardRef(() => ProductImportComponent)
  ],
  providers: [InvoiceBatchService],
  templateUrl: './invoice-batch.component.html',
  styleUrl: './invoice-batch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoiceBatchComponent {
  // 1. INJECTED
  private readonly batch_ = inject(InvoiceBatchService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)

  // 3. INPUTS & OUTPUTS
  /** Files to add to the batch; each new array is added once. */
  readonly files = input<readonly File[]>([])
  /** The last section was removed. */
  readonly emptied = output<void>()

  // 4. SIGNALS & CONSTANTS
  protected readonly entries_ = this.batch_.entries_
  protected readonly isSavingAll_ = signal(false)
  /** Why a section was not saved by «שמירת הכל» (a dictionary key per entry id). */
  protected readonly notes_ = signal<ReadonlyMap<number, string>>(new Map())
  /** By the template name: the two components import each other, so a class locator would run before it exists. */
  private readonly reviews_ = viewChildren<ProductImportComponent>('review')
  private readonly addButton_ = viewChild<ElementRef<HTMLButtonElement>>('addButton')
  /** One stable pre-read object per entry and read, so a section is filled once. */
  private readonly preReads_ = new Map<number, PreRead>()

  constructor() {
    effect(() => {
      const files = this.files()
      untracked(() => this.batch_.add(files))
    })
  }

  // 5. COMPUTED
  /** Ready sections that have lines to save. */
  private readonly readyToSave_ = computed(() =>
    this.entries_().filter((e) => e.state === 'ready' && (e.result?.rows.length ?? 0) > 0)
  )

  protected readonly summaryText_ = computed(() => {
    const invoices = this.entries_().filter((e) => e.state !== 'rejected').length
    return this.translation_
      .translate('import_batch_summary')
      .replace('{invoices}', String(invoices))
      .replace('{lines}', String(this.batch_.lineCount_()))
      .replace('{ready}', String(this.readyToSave_().length))
  })

  /** Why «שמירת הכל» cannot be pressed (a dictionary key); null when it can. */
  protected readonly saveAllWhy_ = computed<string | null>(() => {
    if (this.isSavingAll_()) return 'import_batch_saving'
    if (this.batch_.isReading_()) return 'import_batch_save_blocked_reading'
    return this.readyToSave_().length === 0 ? 'import_batch_save_blocked_none' : null
  })

  // 6. METHODS
  /** True while a section holds work that is not saved (a read running or a ready invoice). */
  hasUnsaved(): boolean {
    return this.entries_().some(
      (e) =>
        e.state === 'queued' ||
        e.state === 'reading' ||
        e.state === 'saving' ||
        (e.state === 'ready' && (e.result?.rows.length ?? 0) > 0)
    )
  }

  protected preReadOf(entry: BatchEntry): PreRead | null {
    const result = entry.result
    if (!result) return null
    let read = this.preReads_.get(entry.id)
    if (read?.result !== result) {
      read = { file: entry.file, result }
      this.preReads_.set(entry.id, read)
    }
    return read
  }

  protected stateKey(state: BatchEntryState): string {
    return {
      queued: 'import_batch_reading',
      reading: 'import_batch_reading',
      ready: 'import_batch_ready',
      failed: 'import_batch_not_read',
      rejected: 'import_batch_not_read',
      saving: 'import_batch_saving',
      saved: 'import_batch_saved'
    }[state]
  }

  protected savedText(entry: BatchEntry): string {
    const summary = entry.summary
    if (!summary) return this.translation_.translate('import_batch_saved')
    const t = (key: string) => this.translation_.translate(key)
    return `${summary.created} ${t('import_created')}, ${summary.updated} ${t('import_updated')}, ${summary.skipped} ${t('import_skipped')}`
  }

  protected onAddChosen(event: Event): void {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length) this.batch_.add(files)
  }

  protected retry(entry: BatchEntry): void {
    this.clearNote_(entry.id)
    this.batch_.retry(entry.id)
  }

  /** A section saved by its own button. */
  protected onApplied(entry: BatchEntry, review: ProductImportComponent): void {
    this.clearNote_(entry.id)
    this.batch_.markSaved(entry.id, review.lastSummary())
  }

  /** Removes a section; one whose lines were edited asks first. The focus goes to the next section, else the picker. */
  protected async remove(entry: BatchEntry): Promise<void> {
    if (entry.state === 'saving') return
    const review = this.reviewOf_(entry)
    if (review?.isEdited()) {
      const isSure = await this.confirmModal_.open(this.translation_.translate('import_batch_remove_confirm'), {
        headerKey: 'import_batch_remove',
        saveLabel: 'import_batch_remove',
        variant: 'danger'
      })
      if (!isSure) return
    }
    const entries = this.entries_()
    const index = entries.findIndex((e) => e.id === entry.id)
    const next = entries[index + 1] ?? null
    this.clearNote_(entry.id)
    this.preReads_.delete(entry.id)
    this.batch_.remove(entry.id)
    if (this.entries_().length === 0) {
      this.emptied.emit()
      return
    }
    afterNextRender(
      () => {
        const head = next ? this.host_.nativeElement.querySelector<HTMLElement>(`[data-entry-head="${next.id}"]`) : null
        ;(head ?? this.addButton_()?.nativeElement)?.focus()
      },
      { injector: this.injector_ }
    )
  }

  /**
   * Saves the ready sections one after another (a price saved by one is what the next compares against). A section
   * with no supplier is skipped with its reason; a failed one stays ready and the rest go on.
   */
  protected async saveAll(): Promise<void> {
    if (this.isSavingAll_() || this.saveAllWhy_()) return
    this.isSavingAll_.set(true)
    try {
      for (const entry of this.readyToSave_()) {
        const review = this.reviewOf_(entry)
        if (!review) continue
        if (review.isSupplierMissing()) {
          this.setNote_(entry.id, 'invoice_supplier_required')
          continue
        }
        this.clearNote_(entry.id)
        this.batch_.markSaving(entry.id)
        const isSaved = await review.saveAll()
        if (!isSaved) {
          this.batch_.markReady(entry.id)
          this.setNote_(entry.id, 'import_batch_not_saved')
        }
      }
    } finally {
      this.isSavingAll_.set(false)
    }
  }

  private reviewOf_(entry: BatchEntry): ProductImportComponent | null {
    const read = this.preReads_.get(entry.id)
    return (read && this.reviews_().find((review) => review.preRead() === read)) ?? null
  }

  private setNote_(id: number, key: string): void {
    this.notes_.update((notes) => new Map(notes).set(id, key))
  }

  private clearNote_(id: number): void {
    if (!this.notes_().has(id)) return
    this.notes_.update((notes) => {
      const next = new Map(notes)
      next.delete(id)
      return next
    })
  }
}
