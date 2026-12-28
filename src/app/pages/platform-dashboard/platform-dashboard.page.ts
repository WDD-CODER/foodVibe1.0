import { MODULE_KEYS } from '@schemas/modules-pure'
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal, WritableSignal } from '@angular/core'
import { DatePipe } from '@angular/common'
import { RouterLink } from '@angular/router'
import { LucideAngularModule } from 'lucide-angular'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import type { FrontDeskAdminRow } from 'src/app/core/models/frontdesk-stats.model'
import type { AiUsageReport, AiUsageRow } from 'src/app/core/models/ai-usage.model'
import { PlatformAdminService, type AiUsageCsvParams, type BusinessRow } from '@services/platform-admin.service'
import { BusinessService } from '@services/business.service'
import { LoggingService } from '@services/logging.service'
import { UserMsgService } from '@services/user-msg.service'
import { TranslationService } from '@services/translation.service'
import { GrantAccessDialogComponent } from './components/grant-access-dialog/grant-access-dialog.component'
import { GrantAccessDialogService } from './components/grant-access-dialog/grant-access-dialog.service'
import { UserService } from '@services/user.service'
import { ConfirmModalService } from '@services/confirm-modal.service'
import { KitchenLoadDialogComponent } from './components/kitchen-load-dialog/kitchen-load-dialog.component'
import { OwnerLinkDialogComponent } from './components/owner-link-dialog/owner-link-dialog.component'
import { FrontDeskAdminDialogComponent } from './components/front-desk-admin-dialog/front-desk-admin-dialog.component'
import { PlatformBusinessDialogComponent } from './components/platform-business-dialog/platform-business-dialog.component'
import { PlatformBusinessDialogService } from './components/platform-business-dialog/platform-business-dialog.service'
import { FrontDeskAdminDialogService } from './components/front-desk-admin-dialog/front-desk-admin-dialog.service'
import { PlatformAiShotsComponent } from './components/platform-ai-shots/platform-ai-shots.component'
import { PlatformLearningComponent } from './components/platform-learning/platform-learning.component'
import { PlatformLogisticsItemsComponent } from './components/platform-logistics-items/platform-logistics-items.component'
import { COLUMN_CAROUSEL } from 'src/app/shared/column-carousel'
import { RowActionsMenuComponent } from 'src/app/shared/row-actions-menu/row-actions-menu.component'
import { formatPctInt } from 'src/app/core/engine/rounding'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { ListShellComponent } from 'src/app/shared/list-shell/list-shell.component'
import type { ListColumn } from 'src/app/shared/list-shell/list-columns.util'
import { NameFitDirective } from 'src/app/shared/list-shell/name-fit.directive'
import { useResponsivePanelState } from 'src/app/core/utils/panel-preference.util'

export type SortKey =
  | 'name'
  | 'ownerName'
  | 'staffCount'
  | 'createdAt'
  | 'lastActivityAt'
  | 'activeDays7'
  | 'total'
  | 'active'
  | 'closed'
  | 'finished'
  | 'closeRate'
  | 'lastEventDate'
export type SortDir = 'asc' | 'desc'
export type IdleClass = '' | 'is-idle-7' | 'is-idle-14'

interface Column {
  key: SortKey
  labelKey: string
}

/** Plan 907: a column that shows a value but does not sort. */
interface InfoColumn {
  key: string
  labelKey: string
}

const DAY_MS = 86_400_000

/** Sort value of a row for one column; null means "no value" and always sorts last. */
function sortValue(row: BusinessRow, key: SortKey): string | number | null {
  switch (key) {
    case 'total':
    case 'active':
    case 'closed':
    case 'finished':
      return row.events[key]
    case 'name':
    case 'ownerName':
      return row[key]?.toLocaleLowerCase('he') ?? null
    default:
      return row[key]
  }
}

@Component({
  selector: 'app-platform-dashboard-page',
  standalone: true,
  imports: [
    TooltipDirective,
    DatePipe,
    RouterLink,
    LucideAngularModule,
    TranslatePipe,
    ListShellComponent,
    NameFitDirective,
    LoaderComponent,
    EmptyStateComponent,
    PlatformLogisticsItemsComponent,
    PlatformAiShotsComponent,
    PlatformLearningComponent,
    FrontDeskAdminDialogComponent,
    GrantAccessDialogComponent,
    PlatformBusinessDialogComponent,
    KitchenLoadDialogComponent,
    OwnerLinkDialogComponent,
    ...COLUMN_CAROUSEL,
    RowActionsMenuComponent
  ],
  templateUrl: './platform-dashboard.page.html',
  styleUrl: './platform-dashboard.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PlatformDashboardPage implements OnInit {
  // 1. INJECTED
  private readonly platformAdmin = inject(PlatformAdminService)
  private readonly logging = inject(LoggingService)
  private readonly userMsg = inject(UserMsgService)
  private readonly translation = inject(TranslationService)
  protected readonly fdDialog = inject(FrontDeskAdminDialogService)
  protected readonly bizDialog = inject(PlatformBusinessDialogService)
  protected readonly grantDialog = inject(GrantAccessDialogService)
  private readonly userService = inject(UserService)
  private readonly businessService = inject(BusinessService)
  private readonly confirmModal = inject(ConfirmModalService)

  // 4. SIGNALS & CONSTANTS
  protected readonly sortKey_ = signal<SortKey>('lastActivityAt')
  protected readonly sortDir_ = signal<SortDir>('desc')
  protected readonly isLoading_ = signal(true)
  /** Plan 907: the business list did not load; the list shows the error with a retry. */
  protected readonly isLoadFailed_ = signal(false)
  /** ADR 0041: the kitchen-file dialog, and the prepared kitchen whose owner link is open. */
  protected readonly isKitchenLoadOpen_ = signal(false)
  protected readonly ownerLinkRow_ = signal<BusinessRow | null>(null)
  protected readonly isPanelOpen_: WritableSignal<boolean>
  private readonly togglePanelState_: () => void
  /** Plan 566: this month's AI usage per business, and the per-feature breakdown of the open row. */
  protected readonly aiUsage_ = signal<AiUsageReport | null>(null)
  protected readonly aiDrill_ = signal<{ businessId: string; rows: AiUsageRow[] } | null>(null)
  protected readonly aiLoading_ = signal(true)
  /** Plan 559: the front desk numbers (last 30 days) per business id; a row with none shows a dash. */
  protected readonly fdStats_ = signal<Map<string, FrontDeskAdminRow>>(new Map())
  protected readonly columns: Column[] = [
    { key: 'name', labelKey: 'platform_col_business' },
    { key: 'ownerName', labelKey: 'platform_col_owner' },
    { key: 'staffCount', labelKey: 'platform_col_staff' },
    { key: 'createdAt', labelKey: 'platform_col_joined' },
    { key: 'lastActivityAt', labelKey: 'platform_col_last_activity' },
    { key: 'activeDays7', labelKey: 'platform_col_active_days_7' },
    { key: 'total', labelKey: 'platform_col_events_total' },
    { key: 'active', labelKey: 'platform_col_events_active' },
    { key: 'closed', labelKey: 'platform_col_events_closed' },
    { key: 'finished', labelKey: 'platform_col_events_finished' },
    { key: 'closeRate', labelKey: 'platform_col_close_rate' },
    { key: 'lastEventDate', labelKey: 'platform_col_last_event' }
  ]
  /** The sortable columns after the pinned name column; the phone carousel shows one at a time. */
  protected readonly carouselColumns: Column[] = this.columns.slice(1)
  /** Plan 907: the columns after the sortable ones (front desk, internal, modules, AI). */
  protected readonly infoColumns: InfoColumn[] = [
    { key: 'frontDesk', labelKey: 'platform_frontdesk_col' },
    { key: 'fdRequests', labelKey: 'platform_col_fd_requests' },
    { key: 'fdMedian', labelKey: 'platform_col_fd_median' },
    { key: 'fdNoShow', labelKey: 'platform_col_fd_no_show' },
    { key: 'internal', labelKey: 'platform_col_internal' },
    { key: 'modules', labelKey: 'platform_col_modules' },
    { key: 'aiMonth', labelKey: 'platform_col_ai_month' }
  ]
  /**
   * Plan 907: the shared list frame's columns. The name and the actions stay; the rest fall into the switching
   * column, the front desk detail first and the last activity last.
   */
  protected readonly listColumns: readonly ListColumn[] = [
    { id: 'name', track: 'minmax(10rem, 2fr)', min: '11rem', phoneMin: '7rem', stay: true },
    { id: 'ownerName', track: '1.2fr', min: '8rem', fall: 17 },
    { id: 'staffCount', track: '0.6fr', min: '4.5rem', fall: 14 },
    { id: 'createdAt', track: '0.9fr', min: '6.5rem', fall: 6 },
    { id: 'lastActivityAt', track: '0.9fr', min: '6.5rem', fall: 18 },
    { id: 'activeDays7', track: '0.6fr', min: '4.5rem', fall: 8 },
    { id: 'total', track: '0.6fr', min: '4.5rem', fall: 16 },
    { id: 'active', track: '0.6fr', min: '4.5rem', fall: 11 },
    { id: 'closed', track: '0.6fr', min: '4.5rem', fall: 10 },
    { id: 'finished', track: '0.6fr', min: '4.5rem', fall: 9 },
    { id: 'closeRate', track: '0.6fr', min: '4.5rem', fall: 15 },
    { id: 'lastEventDate', track: '0.9fr', min: '6.5rem', fall: 7 },
    { id: 'frontDesk', track: '1.6fr', min: '11rem', fall: 12 },
    { id: 'fdRequests', track: '0.6fr', min: '4.5rem', fall: 3 },
    { id: 'fdMedian', track: '0.6fr', min: '4.5rem', fall: 1 },
    { id: 'fdNoShow', track: '0.6fr', min: '4.5rem', fall: 2 },
    { id: 'internal', track: '0.6fr', min: '4.5rem', fall: 5 },
    { id: 'modules', track: '1.2fr', min: '8rem', fall: 4 },
    { id: 'aiMonth', track: '1fr', min: '7rem', fall: 13 },
    // Up to five row actions sit on one line (2.25 rem each and the gaps); on a phone they open from the ⋮.
    { id: 'actions', track: '13rem', min: '13rem', phoneTrack: '40px', phoneMin: '40px', stay: true }
  ]

  // 5. COMPUTED
  protected readonly rows_ = this.platformAdmin.rows_
  /** Rows ordered by the chosen column; rows without a value stay last in both directions. */
  protected readonly sortedRows_ = computed(() => {
    const key = this.sortKey_()
    const dir = this.sortDir_() === 'asc' ? 1 : -1
    return [...this.rows_()].sort((a, b) => {
      const x = sortValue(a, key)
      const y = sortValue(b, key)
      if (x === null && y === null) return 0
      if (x === null) return 1
      if (y === null) return -1
      if (x === y) return 0
      return (x < y ? -1 : 1) * dir
    })
  })
  /** Totals over the real customers: not the businesses marked internal, nor the kitchens still waiting for an owner. */
  protected readonly totals_ = computed(() => {
    const rows = this.rows_().filter((row) => !row.internal && row.prepared !== 'waiting')
    const sum = (pick: (row: BusinessRow) => number): number => rows.reduce((acc, row) => acc + pick(row), 0)
    const total = sum((row) => row.events.total)
    const active = sum((row) => row.events.active)
    const closed = sum((row) => row.events.closed)
    const finished = sum((row) => row.events.finished)
    const notClosed = total - active - finished
    return {
      businesses: rows.length,
      staff: sum((row) => row.staffCount),
      total,
      active,
      closed,
      finished,
      closeRate: closed + notClosed > 0 ? closed / (closed + notClosed) : null
    }
  })

  constructor() {
    const panel = useResponsivePanelState('platform')
    this.isPanelOpen_ = panel.isPanelOpen_
    this.togglePanelState_ = panel.togglePanel
  }

  // 6. METHODS
  async ngOnInit(): Promise<void> {
    void this.loadAiUsage()
    void this.loadFrontDeskStats()
    await this.loadBusinesses_()
  }

  protected togglePanel(): void {
    this.togglePanelState_()
  }

  /** Plan 907: the list's retry after a failed load. */
  protected onRetry(): void {
    void this.loadBusinesses_()
  }

  private async loadBusinesses_(): Promise<void> {
    this.isLoading_.set(true)
    this.isLoadFailed_.set(false)
    try {
      await this.platformAdmin.load()
    } catch (err) {
      this.isLoadFailed_.set(true)
      this.logging.error({
        event: 'platform.load_failed',
        message: 'Loading the business table failed',
        context: { err: String(err) }
      })
    } finally {
      this.isLoading_.set(false)
    }
  }

  private async loadFrontDeskStats(): Promise<void> {
    try {
      const stats = await this.platformAdmin.getFrontDeskStats()
      this.fdStats_.set(new Map(stats.rows.map((r) => [r.businessId, r])))
    } catch (err) {
      this.logging.error({
        event: 'platform.frontdesk_stats_failed',
        message: 'Loading the front desk numbers failed',
        context: { err: String(err) }
      })
    }
  }

  /** A front desk number for the table: the value, or a dash when there is none. */
  protected fdNumber(value: number | null | undefined): string {
    return typeof value === 'number' ? String(Math.round(value * 10) / 10) : '—'
  }

  protected async exportFrontDeskCsv(): Promise<void> {
    try {
      await this.platformAdmin.downloadFrontDeskCsv()
    } catch (err) {
      this.logging.error({
        event: 'platform.frontdesk_csv_failed',
        message: 'Downloading the front desk CSV failed',
        context: { err: String(err) }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('export_failed'))
    }
  }

  private async loadAiUsage(): Promise<void> {
    try {
      this.aiUsage_.set(await this.platformAdmin.getAiUsage({ groupBy: 'business' }))
    } catch (err) {
      this.logging.error({
        event: 'platform.ai_usage_failed',
        message: 'Loading the AI usage table failed',
        context: { err: String(err) }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('load_failed'))
    } finally {
      this.aiLoading_.set(false)
    }
  }

  /** Opens the per-feature rows of one business; a second click on the same row closes it. */
  protected async toggleAiDrill(businessId: string): Promise<void> {
    if (this.aiDrill_()?.businessId === businessId) {
      this.aiDrill_.set(null)
      return
    }
    try {
      const report = await this.platformAdmin.getAiUsage({ groupBy: 'feature', businessId })
      this.aiDrill_.set({ businessId, rows: report.rows })
    } catch (err) {
      this.logging.error({
        event: 'platform.ai_usage_drill_failed',
        message: 'Loading the AI usage breakdown failed',
        context: { err: String(err) }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('load_failed'))
    }
  }

  protected async exportAiCsv(): Promise<void> {
    await this.downloadCsv({ groupBy: 'business' })
  }

  /** Plan 797: scans and their tokens per business per month, for pricing. */
  protected async exportScansCsv(): Promise<void> {
    await this.downloadCsv({ groupBy: 'month', kind: 'scan' })
  }

  private async downloadCsv(params: AiUsageCsvParams): Promise<void> {
    try {
      await this.platformAdmin.downloadAiUsageCsv(params)
    } catch (err) {
      this.logging.error({
        event: 'platform.ai_usage_csv_failed',
        message: 'Downloading the AI usage CSV failed',
        context: { err: String(err) }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('export_failed'))
    }
  }

  /** Plan 580: hover text of a failed-calls cell: the reasons, most frequent first. */
  protected failureTitle(row: AiUsageRow): string | null {
    const entries = Object.entries(row.failures ?? {})
    if (entries.length === 0) return null
    return entries
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => {
        const key = 'ai_fail_' + reason
        const text = this.translation.translate(key)
        const label = text && text !== key ? text : this.translation.translate('ai_fail_other') + ' (' + reason + ')'
        return label + ': ' + count
      })
      .join(' · ')
  }

  protected cost(value: number): string {
    return value.toFixed(4)
  }

  protected sortBy(key: SortKey): void {
    if (this.sortKey_() === key) {
      this.sortDir_.update((dir) => (dir === 'asc' ? 'desc' : 'asc'))
      return
    }
    this.sortKey_.set(key)
    this.sortDir_.set('desc')
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
    if (this.sortKey_() !== key) return 'none'
    return this.sortDir_() === 'asc' ? 'ascending' : 'descending'
  }

  protected idleClass(row: BusinessRow): IdleClass {
    if (row.prepared === 'waiting') return ''
    if (row.lastActivityAt === null) return 'is-idle-14'
    const days = (Date.now() - row.lastActivityAt) / DAY_MS
    if (days > 14) return 'is-idle-14'
    return days > 7 ? 'is-idle-7' : ''
  }

  protected rate(closeRate: number | null): string {
    return closeRate === null ? '—' : formatPctInt(closeRate * 100)
  }

  protected async toggleInternal(row: BusinessRow, event: Event): Promise<void> {
    const internal = (event.target as HTMLInputElement).checked
    try {
      await this.platformAdmin.setInternal(row._id, internal)
    } catch (err) {
      this.logging.error({
        event: 'platform.internal_failed',
        message: 'Setting the internal flag failed',
        context: { err: String(err) }
      })
      this.userMsg.onSetErrorMsg(this.translation.translate('save_failed'))
    }
  }

  /** Plan 557: opens the front desk dialog for one row; the table reloads in the service after a save. */
  protected async editFrontDesk(row: BusinessRow): Promise<void> {
    const fd = row.frontDesk
    if (!fd) return
    await this.fdDialog.open({
      businessId: row._id,
      name: row.name,
      status: fd.status
    })
  }

  /** Plan 632: the platform admin enters one business (not his own home business, which he is in already). */
  protected canEnter(row: BusinessRow): boolean {
    return row._id !== this.userService.homeBusinessId_()
  }

  protected async enterBusiness(row: BusinessRow): Promise<void> {
    const ok = await this.userService.switchBusiness(row._id)
    if (!ok) this.userMsg.onSetErrorMsg(this.translation.translate('switch_failed'))
  }

  /** ADR 0041: from the finished file dialog straight into the new account. */
  protected async openLoadedKitchen(businessId: string): Promise<void> {
    this.isKitchenLoadOpen_.set(false)
    if (!(await this.userService.switchBusiness(businessId)))
      this.userMsg.onSetErrorMsg(this.translation.translate('switch_failed'))
  }

  /** ADR 0041: a prepared kitchen nobody took is deleted whole, after its name was typed. */
  protected async deleteKitchen(row: BusinessRow): Promise<void> {
    const confirmed = await this.confirmModal.open(this.translation.translate('kitchen_delete_confirm'), {
      variant: 'danger',
      saveLabel: 'delete',
      typedConfirm: { expected: row.name, labelKey: 'delete_business_type_name' }
    })
    if (!confirmed) return
    try {
      await this.platformAdmin.deleteKitchen(row._id)
      this.userMsg.onSetSuccessMsg(this.translation.translate('kitchen_deleted'))
    } catch (err) {
      const status = (err as { status?: number }).status
      this.logging.error({
        event: 'platform.kitchen_delete_failed',
        message: 'Deleting a prepared kitchen failed',
        context: { status }
      })
      this.userMsg.onSetErrorMsg(
        this.translation.translate(
          status === 403 ? 'kitchen_delete_inside' : status === 404 ? 'kitchen_already_taken' : 'kitchen_delete_failed'
        )
      )
    }
  }

  /** Plan 632: opens the one-field dialog that gives a consultant access to this business. */
  protected async giveAccess(row: BusinessRow): Promise<void> {
    await this.grantDialog.open({ businessId: row._id, name: row.name })
  }

  /** Plan 620: the short module names of one row, in MODULE_KEYS order; a dash when none is on. */
  protected modulesText(row: BusinessRow): string {
    const names = MODULE_KEYS.filter((key) => row.modules.includes(key)).map((key) =>
      this.translation.translate('module_' + key)
    )
    return names.length ? names.join(' · ') : '—'
  }

  /** Plan 620: this month's tokens over the cap, or "no cap". */
  protected aiMonthText(row: BusinessRow): string {
    const cap =
      row.aiMonthlyTokenCap === null
        ? this.translation.translate('platform_ai_no_cap')
        : this.tokens(row.aiMonthlyTokenCap)
    return `${this.tokens(row.aiTokensThisMonth)} / ${cap}`
  }

  /** Plan 620: a number with thousands separators. */
  protected tokens(n: number): string {
    return n.toLocaleString('en-US')
  }

  /** Plan 620: opens the modules, AI cap and private-mode dialog for one row; the table reloads in the service after a save. */
  protected async editPlatform(row: BusinessRow): Promise<void> {
    const saved = await this.bizDialog.open({
      businessId: row._id,
      name: row.name,
      modules: row.modules,
      aiPrivate: row.aiPrivate,
      aiMonthlyTokenCap: row.aiMonthlyTokenCap,
      aiTokensThisMonth: row.aiTokensThisMonth,
      aiMonthlyCalls: row.aiMonthlyCalls,
      aiCallsThisMonth: row.aiCallsThisMonth,
      aiMonthlyScans: row.aiMonthlyScans,
      aiScansThisMonth: row.aiScansThisMonth,
      aiScanTokensThisMonth: row.aiScanTokensThisMonth
    })
    // A change to the business this session works in shows at once: the header, the chips and the screens read the
    // modules from the business document, so reading it again is enough. No page refresh.
    if (saved && row._id === this.businessService.business_()?._id) this.businessService.reload()
  }
}
