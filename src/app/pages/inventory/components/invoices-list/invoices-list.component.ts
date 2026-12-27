import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { FormsModule } from '@angular/forms'
import { LucideAngularModule } from 'lucide-angular'
import type { Invoice } from '@schemas/entities'
import { isZeroRatedProduct } from '@schemas/dish-analysis/purchase-vat'
import { BUSINESS_SETTINGS_DEFAULTS } from '@schemas/entities/business.schema'
import { buildJournalRows, exportToFile, type CheckReason } from 'src/app/core/utils/accounting-export.util'
import { currentMonthKey, shiftMonthKey } from 'src/app/core/utils/month-key.util'
import { DateFieldComponent } from 'src/app/shared/date-field/date-field.component'
import { ModalShellComponent } from 'src/app/shared/modal-shell/modal-shell.component'
import { SourceFileButtonComponent } from 'src/app/shared/source-file-button/source-file-button.component'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { BusinessService } from '@services/business.service'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import { KitchenStateService } from '@services/kitchen-state.service'
import { InvoiceDataService } from '@services/invoice-data.service'
import { PermissionService } from '@services/permission.service'
import { ReturnToService } from '@services/return-to.service'
import { TranslationService } from '@services/translation.service'
import { UserMsgService } from '@services/user-msg.service'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'

/** Newest first: by invoice date (a missing date sorts last), then by the day it was saved. */
function newestFirst(a: Invoice, b: Invoice): number {
  const byDate = (b.invoiceDate ?? '').localeCompare(a.invoiceDate ?? '')
  return byDate !== 0 ? byDate : b.createdAt - a.createdAt
}

const CODES_KEY = 'accounting-export-codes'
const CODE_MAX = 40

/** First and last day of a calendar month (`YYYY-MM`) as `YYYY-MM-DD`. */
function monthPeriod(key: string): { from: string; to: string } {
  const [y, m] = key.split('-').map(Number)
  const lastDay = new Date(y, m, 0).getDate()
  return { from: `${key}-01`, to: `${key}-${String(lastDay).padStart(2, '0')}` }
}

/** The month the export dialog opens on: this one (Israel time) when an invoice is dated in it, else last month. */
function exportPeriod(invoices: readonly Invoice[]): { from: string; to: string } {
  const current = currentMonthKey()
  const dated = invoices.some((i) => i.invoiceDate?.startsWith(current))
  return monthPeriod(dated ? current : shiftMonthKey(current, -1))
}

const AGOROT = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** `185500` to `1,855.00`. */
function money(agorot: number): string {
  return AGOROT.format(agorot / 100)
}

const REASON_KEYS: Readonly<Record<CheckReason, string>> = {
  vat: 'accounting_export_check_vat',
  no_vat: 'accounting_export_check_no_vat',
  zero_vat: 'accounting_export_check_zero_vat',
  fresh: 'accounting_export_check_fresh',
  date: 'accounting_export_check_date'
}

/** Plan 628: the invoices the owner saved from a photo or a PDF, with the stored file one tap away. */
@Component({
  selector: 'app-invoices-list',
  standalone: true,
  imports: [
    NameFitDirective,
    DatePipe,
    FormsModule,
    LucideAngularModule,
    TranslatePipe,
    EmptyStateComponent,
    ListShellComponent,
    ModalShellComponent,
    DateFieldComponent,
    DisabledWhyDirective,
    TooltipDirective,
    SourceFileButtonComponent,
    ...COLUMN_CAROUSEL
  ],
  templateUrl: './invoices-list.component.html',
  styleUrl: './invoices-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class InvoicesListComponent implements OnInit {
  private readonly data_ = inject(InvoiceDataService)
  private readonly business_ = inject(BusinessService).business_
  private readonly kitchenState_ = inject(KitchenStateService)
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

  // Plan 865: the export dialog. The codes are remembered in this browser only.
  protected readonly isExportOpen_ = signal(false)
  protected readonly exportFrom_ = signal('')
  protected readonly exportTo_ = signal('')
  protected readonly codePurchases_ = signal('')
  protected readonly codeVat_ = signal('')
  protected readonly codeSupplier_ = signal('')
  protected readonly exportDone_ = signal('')
  private readonly journal_ = computed(() => {
    const settings = this.business_()?.settings
    const products = new Map(this.kitchenState_.products_().map((p) => [p._id, p]))
    return buildJournalRows(this.invoices_(), {
      fromDate: this.exportFrom_(),
      toDate: this.exportTo_(),
      vatRatePct: settings?.vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct,
      dealerType: settings?.dealerType ?? BUSINESS_SETTINGS_DEFAULTS.dealerType,
      codes: { purchases: this.codePurchases_(), inputVat: this.codeVat_(), supplier: this.codeSupplier_() },
      isFreshLine: (line) => isZeroRatedProduct(products.get(line.productId ?? '') ?? {}, line.printedName)
    })
  })
  protected readonly exportCounts_ = computed(() => this.journal_().counts)
  protected readonly exportCountsText_ = computed(() => {
    const c = this.exportCounts_()
    return this.translation_
      .translate('accounting_export_counts')
      .replace('{invoices}', String(c.invoices))
      .replace('{left}', String(c.left))
      .replace('{check}', String(c.check))
  })
  /** The invoices of the period as the dialog lists them, with the reason of each one to check in words. */
  protected readonly exportRows_ = computed(() =>
    this.journal_().invoices.map((i) => ({
      id: i.id,
      name: `${i.supplierName} ${i.documentNo}`.trim(),
      purchases: money(i.purchasesAgorot),
      vat: money(i.vatAgorot),
      credit: money(i.creditAgorot),
      reason: i.reasons.map((r) => this.translation_.translate(REASON_KEYS[r])).join(' · ')
    }))
  )
  protected readonly exportTotals_ = computed(() => {
    const t = this.journal_().totals
    return { purchases: money(t.purchasesAgorot), vat: money(t.vatAgorot), credit: money(t.creditAgorot) }
  })
  /** Why the download cannot run now, or null. */
  protected readonly exportWhy_ = computed(() =>
    this.exportCounts_().entries === 0 ? this.translation_.translate('accounting_export_none_in_period') : null
  )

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

  protected openExport(): void {
    try {
      const saved = JSON.parse(localStorage.getItem(CODES_KEY) ?? '{}') as Record<string, unknown>
      const read = (k: string): string => (typeof saved[k] === 'string' ? (saved[k] as string).slice(0, CODE_MAX) : '')
      this.codePurchases_.set(read('purchases'))
      this.codeVat_.set(read('inputVat'))
      this.codeSupplier_.set(read('supplier'))
    } catch {
      // The dialog works without remembered codes.
    }
    const period = exportPeriod(this.invoices_())
    this.exportFrom_.set(period.from)
    this.exportTo_.set(period.to)
    this.exportDone_.set('')
    this.isExportOpen_.set(true)
  }

  protected closeExport(): void {
    this.isExportOpen_.set(false)
  }

  protected downloadExport(): void {
    if (this.exportWhy_()) return
    try {
      localStorage.setItem(
        CODES_KEY,
        JSON.stringify({ purchases: this.codePurchases_(), inputVat: this.codeVat_(), supplier: this.codeSupplier_() })
      )
    } catch {
      // Not remembering is fine.
    }
    try {
      const { rows, counts } = this.journal_()
      exportToFile(rows, this.exportFrom_(), this.exportTo_())
      this.exportDone_.set(
        this.translation_
          .translate('accounting_export_done_totals')
          .replace('{entries}', String(counts.entries))
          .replace('{purchases}', this.exportTotals_().purchases)
          .replace('{vat}', this.exportTotals_().vat)
          .replace('{credit}', this.exportTotals_().credit)
          .replace('{check}', String(counts.check))
      )
    } catch {
      this.userMsg_.onSetErrorMsg(this.translation_.translate('export_failed'))
    }
  }
}
