import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core'
import { DatePipe } from '@angular/common'
import { LucideAngularModule } from 'lucide-angular'
import type { Invoice } from '@schemas/entities'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { InvoiceDataService } from '@services/invoice-data.service'
import { PermissionService } from '@services/permission.service'
import { ReturnToService } from '@services/return-to.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'

/** Newest first: by invoice date (a missing date sorts last), then by the day it was saved. */
function newestFirst(a: Invoice, b: Invoice): number {
  const byDate = (b.invoiceDate ?? '').localeCompare(a.invoiceDate ?? '')
  return byDate !== 0 ? byDate : b.createdAt - a.createdAt
}

/** Plan 628: the invoices the owner saved from a photo or a PDF, with the stored file one tap away. */
@Component({
  selector: 'app-invoices-list',
  standalone: true,
  imports: [DatePipe, LucideAngularModule, TranslatePipe, EmptyStateComponent, ListShellComponent, ...COLUMN_CAROUSEL],
  templateUrl: './invoices-list.component.html',
  styleUrl: './invoices-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoicesListComponent implements OnInit {
  private readonly data_ = inject(InvoiceDataService)
  private readonly permission_ = inject(PermissionService)
  private readonly returnTo_ = inject(ReturnToService)
  private readonly translation_ = inject(TranslationService)
  private readonly userMsg_ = inject(UserMsgService)

  /** Only a load that worked may show rows or the empty message (plan 779). */
  protected readonly loadState = computed(() => this.data_.loadState_())
  protected readonly isOwner_ = computed(() => this.permission_.can('editMoney', { type: 'products' }))
  protected readonly invoices_ = computed(() => [...this.data_.allInvoices_()].sort(newestFirst))
  /**
   * Declared columns (plans 746, 747): file → saved at → lines count → invoice number → date; only the supplier
   * stays (there is no actions column).
   */
  protected readonly columns_ = computed<readonly ListColumn[]>(() => {
    const head: ListColumn[] = [
      { id: 'supplier', track: '1.6fr', min: '9rem', phoneMin: '7rem', stay: true },
      { id: 'date', track: '1fr', min: '7rem' },
      { id: 'number', track: '1fr', min: '7rem', fall: 4 }
    ]
    if (!this.isOwner_()) return [...head, { id: 'saved', track: '1fr', min: '7rem', fall: 2 }]
    return [
      ...head,
      { id: 'lines', track: '0.7fr', min: '4.5rem', fall: 3 },
      { id: 'saved', track: '1fr', min: '7rem', fall: 2 },
      { id: 'file', track: '1.2fr', min: '7rem', fall: 1 }
    ]
  })

  ngOnInit(): void {
    // An apply writes on the server, so a list cached from an earlier visit is stale.
    void this.data_.reloadFromStorage()
  }

  protected onRetry(): void {
    void this.data_.retryLoad()
  }

  protected scanNew(): void {
    void this.returnTo_.leaveFor('/inventory/import', {})
  }

  protected async openFile(fileId: string): Promise<void> {
    // window.open runs synchronously inside openFile, before its first await.
    const isOpened = await this.data_.openFile(fileId)
    if (!isOpened) this.userMsg_.onSetErrorMsg(this.translation_.translate('invoice_file_open_failed'))
  }
}
