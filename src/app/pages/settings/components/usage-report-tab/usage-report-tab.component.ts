import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core'
import { DecimalPipe } from '@angular/common'
import { TranslatePipe } from 'src/app/core/pipes/translation-pipe.pipe'
import { TranslationService } from '@services/translation.service'
import { LoaderComponent } from 'src/app/shared/loader/loader.component'
import { EmptyStateComponent } from 'src/app/shared/empty-state/empty-state.component'
import { TooltipDirective } from 'src/app/shared/tooltip/tooltip.directive'
import { DisabledWhyDirective } from 'src/app/shared/tooltip/disabled-why.directive'
import { downloadCsv, toCsv } from 'src/app/core/utils/csv.util'
import { monthKeyLabel } from 'src/app/core/utils/month-key.util'
import { UsageReport, UsageReportService } from '../../services/usage-report.service'

export type UsagePeriod = 'this_month' | 'last_month' | '30' | '90'

export const USAGE_PERIODS: { key: UsagePeriod; labelKey: string }[] = [
  { key: 'this_month', labelKey: 'usage_period_this_month' },
  { key: 'last_month', labelKey: 'usage_period_last_month' },
  { key: '30', labelKey: 'usage_period_30' },
  { key: '90', labelKey: 'usage_period_90' }
]

const DAY_MS = 86400000
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

/** Today's date in Israel as `YYYY-MM-DD`. */
export function israelToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jerusalem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now)
}

/** The [from, to] Israel dates (inclusive) of a period, counted in the Israel calendar. */
export function periodRange(period: UsagePeriod, today: string): { from: string; to: string } {
  const todayMs = Date.parse(`${today}T00:00:00Z`)
  if (period === '30') return { from: iso(todayMs - 29 * DAY_MS), to: today }
  if (period === '90') return { from: iso(todayMs - 89 * DAY_MS), to: today }
  const firstOfMonth = `${today.slice(0, 8)}01`
  if (period === 'this_month') return { from: firstOfMonth, to: today }
  const lastOfPrev = Date.parse(`${firstOfMonth}T00:00:00Z`) - DAY_MS
  return { from: `${iso(lastOfPrev).slice(0, 8)}01`, to: iso(lastOfPrev) }
}

/** The owner's «שימוש» tab (plan 842): numbers of one period, the monthly AI list and the CSV download. */
@Component({
  selector: 'app-usage-report-tab',
  standalone: true,
  imports: [DecimalPipe, TranslatePipe, LoaderComponent, EmptyStateComponent, TooltipDirective, DisabledWhyDirective],
  templateUrl: './usage-report-tab.component.html',
  styleUrl: './usage-report-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class UsageReportTabComponent implements OnInit {
  // 1. INJECTED
  private readonly service = inject(UsageReportService)
  private readonly translation = inject(TranslationService)

  // 4. SIGNALS & CONSTANTS
  protected readonly periods = USAGE_PERIODS
  protected readonly period_ = signal<UsagePeriod>('this_month')
  protected readonly report_ = this.service.report_
  protected readonly isLoading_ = this.service.isLoading_
  protected readonly hasError_ = this.service.hasError_

  // 5. COMPUTED
  /** True when nothing happened in the period: no actions, no AI calls, scans or tokens. */
  protected readonly isEmpty_ = computed(() => {
    const r = this.report_()
    if (!r) return false
    return r.actions.writes === 0 && r.ai.regular.calls === 0 && r.ai.scans.calls === 0 && r.ai.totalTokens === 0
  })
  protected readonly canDownload_ = computed(() => !!this.report_() && !this.isLoading_() && !this.hasError_())
  protected readonly downloadHint_ = computed(() =>
    this.canDownload_() ? null : this.translation.translate('usage_download_disabled')
  )

  ngOnInit(): void {
    void this.read()
  }

  // 6. METHODS (UI handlers)
  choose(period: UsagePeriod): void {
    this.period_.set(period)
    void this.read()
  }

  retry(): void {
    void this.read()
  }

  /** Builds the CSV from the answer on screen (no new request). */
  download(): void {
    const report = this.report_()
    if (!report || !this.canDownload_()) return
    downloadCsv(this.csvOf(report), `usage-${report.from}-${report.to}.csv`)
  }

  monthLabel(month: string): string {
    return monthKeyLabel(month)
  }

  /** The summary rows (label, value), then three rows (calls, scans, tokens) per month. */
  csvOf(report: UsageReport): string {
    const t = (key: string) => this.translation.translate(key)
    const rows: string[][] = [
      [t('usage_report_title'), `${report.from} – ${report.to}`],
      [t('usage_actions'), String(report.actions.writes)],
      [t('usage_active_days'), String(report.actions.activeDays)],
      [t('usage_active_people'), String(report.actions.activePeople)],
      [t('usage_ai_calls'), String(report.ai.regular.calls)],
      [t('usage_scans'), String(report.ai.scans.calls)],
      [t('usage_tokens'), String(report.ai.totalTokens)]
    ]
    for (const m of report.months) {
      const label = `${t('usage_by_month')} ${m.month}`
      rows.push(
        [`${label} · ${t('usage_ai_calls')}`, String(m.regularCalls)],
        [`${label} · ${t('usage_scans')}`, String(m.scans)],
        [`${label} · ${t('usage_tokens')}`, String(m.totalTokens)]
      )
    }
    return toCsv<string[]>(
      [
        { header: t('usage_csv_label'), value: (r) => r[0] },
        { header: t('usage_csv_value'), value: (r) => r[1] }
      ],
      rows
    )
  }

  private read(): Promise<void> {
    const { from, to } = periodRange(this.period_(), israelToday())
    return this.service.load(from, to)
  }
}
