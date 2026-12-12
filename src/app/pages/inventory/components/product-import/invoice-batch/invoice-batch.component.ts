import { NgTemplateOutlet } from '@angular/common'
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  TemplateRef
} from '@angular/core'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { TranslationService } from '@services/translation.service'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { BatchEntry, BatchRead, InvoiceBatchService } from './invoice-batch.service'

/** Plan 891: the one review screen of several invoices, a section per invoice. */
@Component({
  selector: 'app-invoice-batch',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    LoaderComponent,
    DisabledWhyDirective,
    TooltipDirective
  ],
  templateUrl: './invoice-batch.component.html',
  styleUrl: './invoice-batch.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoiceBatchComponent {
  private readonly batch_ = inject(InvoiceBatchService)
  private readonly confirmModal_ = inject(ConfirmModalService)
  private readonly translation_ = inject(TranslationService)
  private readonly host_ = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector_ = inject(Injector)

  /** The review of one read invoice (the single review repeated); the host owns it. */
  readonly sectionTemplate = input.required<TemplateRef<{ $implicit: BatchRead }>>()
  readonly addMore = output<void>()
  /** The focus has no next section to go to. */
  readonly focusPicker = output<void>()

  protected readonly entries_ = this.batch_.entries_
  protected readonly isSavingAll_ = signal(false)

  private readonly readyIds_ = computed(() => {
    const sections = this.batch_.sections_()
    return this.entries_()
      .filter((entry) => entry.status === 'ready' && sections.get(entry.id)?.canSave())
      .map((entry) => entry.id)
  })

  protected readonly summaryText_ = computed(() => {
    const invoices = this.entries_().filter((entry) => entry.status !== 'rejected').length
    const lines = [...this.batch_.sections_().values()].reduce((sum, section) => sum + section.lines(), 0)
    return this.translation_
      .translate('import_batch_summary')
      .replace('{invoices}', String(invoices))
      .replace('{lines}', String(lines))
      .replace('{ready}', String(this.readyIds_().length))
  })

  /** Why «save all» cannot be pressed (a dictionary key); null when it can or while it is only busy. */
  protected readonly saveAllWhy_ = computed<string | null>(() => {
    if (this.isSavingAll_()) return 'import_batch_saving'
    if (this.readyIds_().length > 0) return null
    const entries = this.entries_()
    if (entries.some((entry) => entry.status === 'queued' || entry.status === 'reading')) {
      return 'import_batch_save_blocked_reading'
    }
    const sections = this.batch_.sections_()
    const lacksSupplier = entries.some(
      (entry) => entry.status === 'ready' && sections.get(entry.id)?.isSupplierMissing()
    )
    return lacksSupplier ? 'invoice_supplier_required' : 'import_batch_save_blocked_none'
  })

  /** One after another: a price one invoice saves is what the next one is compared with. */
  protected async saveAll(): Promise<void> {
    if (this.isSavingAll_()) return
    this.isSavingAll_.set(true)
    try {
      for (const id of this.readyIds_()) {
        const section = this.batch_.sections_().get(id)
        if (section?.canSave()) await section.save()
      }
    } finally {
      this.isSavingAll_.set(false)
    }
  }

  protected retry(id: number): void {
    this.batch_.retry(id)
  }

  protected async remove(entry: BatchEntry): Promise<void> {
    if (this.batch_.sections_().get(entry.id)?.isEdited()) {
      const confirmed = await this.confirmModal_.open(this.translation_.translate('import_batch_remove_confirm'), {
        saveLabel: 'import_batch_remove',
        variant: 'warning'
      })
      if (!confirmed) return
    }
    const index = this.entries_().findIndex((e) => e.id === entry.id)
    this.batch_.remove(entry.id)
    afterNextRender(
      () => {
        const next = this.host_.nativeElement.querySelectorAll<HTMLElement>('.ib-section__head')[index]
        if (next) next.focus()
        else this.focusPicker.emit()
      },
      { injector: this.injector_ }
    )
  }
}
