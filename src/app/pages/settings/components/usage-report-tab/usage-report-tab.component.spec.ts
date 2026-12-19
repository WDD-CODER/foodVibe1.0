import { signal } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { LucideAngularModule } from 'lucide-angular'
import { TEST_LUCIDE_ICONS } from 'src/testing/test-lucide-icons'
import { TranslationService } from '@services/translation.service'
import { UsageReport, UsageReportService } from '../../services/usage-report.service'
import { periodRange, UsageReportTabComponent } from './usage-report-tab.component'

const kind = (calls: number, totalTokens = 0) => ({
  calls,
  failedCalls: 0,
  inputTokens: 0,
  outputTokens: 0,
  totalTokens
})
const REPORT: UsageReport = {
  from: '2026-11-05',
  to: '2026-12-04',
  days: 30,
  actions: { writes: 1234, activeDays: 12, activePeople: 3 },
  ai: { regular: kind(7, 4000), scans: kind(2, 1500), totalTokens: 5500 },
  months: [
    { month: '2026-11', regularCalls: 5, scans: 1, totalTokens: 3000 },
    { month: '2026-12', regularCalls: 2, scans: 1, totalTokens: 2500 }
  ]
}
const EMPTY: UsageReport = {
  ...REPORT,
  actions: { writes: 0, activeDays: 0, activePeople: 0 },
  ai: { regular: kind(0), scans: kind(0), totalTokens: 0 },
  months: []
}

describe('periodRange (plan 842)', () => {
  it('this month runs from the 1st to today', () => {
    expect(periodRange('this_month', '2026-12-04')).toEqual({ from: '2026-12-01', to: '2026-12-04' })
  })
  it('last month is the whole previous month, across a year end too', () => {
    expect(periodRange('last_month', '2026-12-04')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(periodRange('last_month', '2027-01-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(periodRange('last_month', '2028-03-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' })
  })
  it('30 and 90 days end today and include it', () => {
    expect(periodRange('30', '2026-12-04')).toEqual({ from: '2026-11-05', to: '2026-12-04' })
    expect(periodRange('90', '2026-12-04')).toEqual({ from: '2026-09-06', to: '2026-12-04' })
  })
})

describe('UsageReportTabComponent (plan 842)', () => {
  let fixture: ComponentFixture<UsageReportTabComponent>
  const report_ = signal<UsageReport | null>(null)
  const isLoading_ = signal(false)
  const hasError_ = signal(false)
  let load: jasmine.Spy

  const el = () => fixture.nativeElement as HTMLElement
  const q = (id: string) => el().querySelector(`[data-testid="${id}"]`) as HTMLElement | null

  beforeEach(() => {
    report_.set(REPORT)
    isLoading_.set(false)
    hasError_.set(false)
    load = jasmine.createSpy('load').and.resolveTo()
    TestBed.configureTestingModule({
      imports: [UsageReportTabComponent, LucideAngularModule.pick(TEST_LUCIDE_ICONS)],
      providers: [
        { provide: UsageReportService, useValue: { report_, isLoading_, hasError_, load } },
        { provide: TranslationService, useValue: { translate: (key: string) => key } }
      ]
    })
    fixture = TestBed.createComponent(UsageReportTabComponent)
    fixture.detectChanges()
  })

  it('reads the last 30 days when it opens', () => {
    expect(load).toHaveBeenCalledTimes(1)
    const [from, to] = load.calls.mostRecent().args
    expect((Date.parse(to) - Date.parse(from)) / 86400000).toBe(29)
    expect(q('usage-period-30')!.classList.contains('active')).toBeTrue()
  })

  it('a period button reads again with that period', () => {
    q('usage-period-90')!.click()
    fixture.detectChanges()
    expect(load).toHaveBeenCalledTimes(2)
    const [from, to] = load.calls.mostRecent().args
    expect((Date.parse(to) - Date.parse(from)) / 86400000).toBe(89)
    expect(q('usage-period-90')!.classList.contains('active')).toBeTrue()
  })

  it('shows the numbers with thousands separators and the monthly list', () => {
    expect(q('usage-actions')!.textContent).toContain('1,234')
    expect(q('usage-active-days')!.textContent).toContain('12 / 30')
    expect(q('usage-active-people')!.textContent).toContain('3')
    expect(q('usage-ai-calls')!.textContent).toContain('7')
    expect(q('usage-scans')!.textContent).toContain('2')
    expect(q('usage-tokens')!.textContent).toContain('5,500')
    expect(q('usage-empty')).toBeNull()
    expect(el().querySelectorAll('[data-testid="usage-month-row"]').length).toBe(2)
  })

  it('an all-zero period shows the empty line and no monthly list; the download stays on', () => {
    report_.set(EMPTY)
    fixture.detectChanges()
    expect(q('usage-empty')).not.toBeNull()
    expect(q('usage-months')).toBeNull()
    expect(q('usage-download')!.getAttribute('aria-disabled')).toBeNull()
  })

  it('a loading read shows no numbers and disables the download', () => {
    isLoading_.set(true)
    report_.set(null)
    fixture.detectChanges()
    expect(q('usage-numbers')).toBeNull()
    expect(el().querySelector('app-loader')).not.toBeNull()
    expect(q('usage-download')!.getAttribute('aria-disabled')).toBe('true')
  })

  it('a failed read shows the message and a retry that reads again; the download is disabled', () => {
    report_.set(null)
    hasError_.set(true)
    fixture.detectChanges()
    expect(q('usage-error')!.textContent).toContain('usage_load_failed')
    expect(q('usage-download')!.getAttribute('aria-disabled')).toBe('true')
    q('usage-retry')!.click()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('plan 959: the numbers are stat tiles inside a titled panel, with the chips and the download', () => {
    const panel = q('usage-panel')!
    expect(panel.classList.contains('c-glass-panel')).toBeTrue()
    expect(panel.querySelector('.c-card-head h2')!.getAttribute('data-testid')).toBe('usage-title')
    expect(panel.querySelectorAll('.c-stat-tile.c-stat-tile--inset').length).toBe(6)
    expect(q('usage-tokens')!.classList.contains('c-stat-tile')).toBeTrue()
    expect(panel.contains(q('usage-period-30'))).toBeTrue()
    expect(panel.contains(q('usage-download'))).toBeTrue()
    expect(el().querySelectorAll('.c-chip--tab').length).toBe(4)
  })

  it('plan 959: the months are a list in their own titled panel', () => {
    const months = q('usage-months')!
    expect(months.classList.contains('c-glass-panel')).toBeTrue()
    expect(months.querySelector('.c-card-head h2')!.textContent).toContain('usage_by_month')
    expect(months.querySelectorAll('ul.c-list > li.c-list-row[data-testid="usage-month-row"]').length).toBe(2)
  })

  it('plan 959: an all-zero period shows the empty state in place of the tiles, never both', () => {
    report_.set(EMPTY)
    fixture.detectChanges()
    expect(q('usage-empty')).not.toBeNull()
    expect(q('usage-numbers')).toBeNull()
    expect(el().querySelector('.c-stat-tile')).toBeNull()
  })

  it('plan 959: a failed read shows its message inside the panel, the chips still there', () => {
    report_.set(null)
    hasError_.set(true)
    fixture.detectChanges()
    expect(q('usage-panel')!.contains(q('usage-error'))).toBeTrue()
    expect(q('usage-period-30')).not.toBeNull()
    expect(q('usage-months')).toBeNull()
  })

  it('the CSV has one row per number, then three rows per month', () => {
    const csv = fixture.componentInstance.csvOf(REPORT)
    const lines = csv.replace('﻿', '').trim().split('\r\n')
    expect(lines[0]).toBe('usage_csv_label,usage_csv_value')
    expect(lines[1]).toBe('usage_report_title,2026-11-05 – 2026-12-04')
    expect(lines.slice(2, 8)).toEqual([
      'usage_actions,1234',
      'usage_active_days,12',
      'usage_active_people,3',
      'usage_ai_calls,7',
      'usage_scans,2',
      'usage_tokens,5500'
    ])
    expect(lines.length).toBe(1 + 7 + 6)
    expect(lines[8]).toBe('usage_by_month 2026-11 · usage_ai_calls,5')
  })
})
