import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  output,
  signal,
  viewChildren
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'

import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ProductImportComponent } from '../product-import.component'
import { BatchEntry, BatchEntryState, InvoiceBatchService } from './invoice-batch.service'

const STATE_KEY: Readonly<Record<BatchEntryState, string>> = {
  queued: 'import_batch_reading',
  reading: 'import_batch_reading',
  ready: 'import_batch_ready',
  saving: 'import_batch_saving',
  saved: 'import_batch_saved',
  failed: 'import_batch_not_read',
  rejected: 'import_batch_not_read'
}

/**
 * Plan 891: the one review screen of a batch. Each section is the single-invoice review itself
 * (`app-product-import`, embedded) with its own rows, header and save.
 */
@Component({
  selector: 'app-invoice-batch',
  standalone: true,
  imports: [
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective,
    TooltipDirective,
    forwardRef(() => ProductImportComponent)
  ],
  templateUrl: './invoice-batch.component.html',
  styleUrl: './invoice-batch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoiceBatchComponent {
  protected readonly batch_ = inject(InvoiceBatchService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)

  /** The last section was removed. */
  readonly emptied = output<void>()

  private readonly sections_ = viewChildren<ProductImportComponent>(forwardRef(() => ProductImportComponent))
  protected readonly isSavingAll_ = signal(false)

  protected readonly summaryText_ = computed(() => {
    const listed = this.batch_.entries().filter((e) => e.state !== 'rejected')
    const lines = listed.reduce((sum, e) => {
      if (!e.read) return sum
      const shown = e.state === 'saved' ? undefined : this.sectionOf_(e.id)?.lineCount()
      return sum + (shown ?? e.read.result.rows.length)
    }, 0)
    return this.translation_
      .translate('import_batch_summary')
      .replace('{invoices}', String(listed.length))
      .replace('{lines}', String(lines))
      .replace('{ready}', String(this.readyCount_()))
  })

  private readonly readyCount_ = computed(
    () => this.batch_.entries().filter((e) => e.state === 'ready' && this.sectionOf_(e.id)?.isReadyToSave()).length
  )

  /** Why «שמירת הכל» cannot be pressed (a dictionary key); null when it can. */
  protected readonly saveAllWhy_ = computed<string | null>(() => {
    const isReading =
      this.batch_.entries().some((e) => e.state === 'queued' || e.state === 'reading') ||
      this.sections_().some((s) => s.isStillReading())
    if (isReading) return 'import_batch_save_blocked_reading'
    return this.readyCount_() === 0 ? 'import_batch_save_blocked_none' : null
  })

  protected stateKey(state: BatchEntryState): string {
    return STATE_KEY[state]
  }

  /** True while this section's save has to wait for another one: saves never run side by side. */
  protected isHeld(entry: BatchEntry): boolean {
    return this.isSavingAll_() || this.batch_.entries().some((e) => e.state === 'saving' && e.id !== entry.id)
  }

  /** Saves the ready sections one after another; a failure leaves its section unsaved and goes on. */
  protected async saveReady(): Promise<void> {
    if (this.isSavingAll_() || this.saveAllWhy_()) return
    this.isSavingAll_.set(true)
    try {
      for (const { id } of this.batch_.entries()) {
        const section = this.sectionOf_(id)
        if (section?.isReadyToSave()) await section.save()
      }
    } finally {
      this.isSavingAll_.set(false)
    }
  }

  protected async remove(entry: BatchEntry): Promise<void> {
    if (this.sectionOf_(entry.id)?.isEdited()) {
      const confirmed = await this.confirmModal_.open('import_batch_remove_confirm', {
        saveLabel: 'import_batch_remove',
        variant: 'warning'
      })
      if (!confirmed) return
    }
    const index = this.batch_.entries().findIndex((e) => e.id === entry.id)
    this.batch_.remove(entry.id)
    if (this.batch_.entries().length === 0) {
      this.emptied.emit()
      return
    }
    afterNextRender(
      () => {
        const heads = this.host_.nativeElement.querySelectorAll<HTMLElement>('.ib-section__head')
        heads[Math.min(index, heads.length - 1)]?.focus()
      },
      { injector: this.injector_ }
    )
  }

  protected addMore(event: Event): void {
    const input = event.target as HTMLInputElement
    const files = Array.from(input.files ?? [])
    input.value = ''
    this.batch_.add(files)
  }

  private sectionOf_(id: number): ProductImportComponent | undefined {
    return this.sections_().find((section) => section.read()?.id === id)
  }
}
