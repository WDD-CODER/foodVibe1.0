import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import { LoggingService } from '@services/logging.service'

/** The counts of one kind of AI call (plan 842). `calls` are the answered ones; failed calls are apart. */
export interface UsageAiKind {
  calls: number
  failedCalls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

/** The answer of `GET /api/v1/business/usage-report`: counts only, never any cost. */
export interface UsageReport {
  from: string
  to: string
  days: number
  actions: { writes: number; activeDays: number; activePeople: number }
  ai: { regular: UsageAiKind; scans: UsageAiKind; totalTokens: number }
  months: { month: string; regularCalls: number; scans: number; totalTokens: number }[]
}

const REPORT_URL = `${environment.apiUrl}${API.business('usage-report')}`

/**
 * The owner's usage report for a period (plan 842). Lives with the lazy settings page. One read at a time
 * counts: when the period changes while a read runs, the older answer is dropped.
 */
@Injectable({ providedIn: 'root' })
export class UsageReportService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)

  private readonly report = signal<UsageReport | null>(null)
  private readonly loading = signal(false)
  private readonly failed = signal(false)
  private readId = 0

  /** The last answer that arrived for the latest period; null while loading or after a failure. */
  readonly report_ = this.report.asReadonly()
  readonly isLoading_ = this.loading.asReadonly()
  readonly hasError_ = this.failed.asReadonly()

  /** Reads the report for [from, to] (Israel dates, inclusive). */
  async load(from: string, to: string): Promise<void> {
    const id = ++this.readId
    this.report.set(null)
    this.failed.set(false)
    this.loading.set(true)
    try {
      const answer = await firstValueFrom(this.http.get<UsageReport>(REPORT_URL, { params: { from, to } }))
      if (id !== this.readId) return
      this.report.set(answer)
    } catch (err) {
      if (id !== this.readId) return
      this.failed.set(true)
      const status = (err as { status?: number }).status
      this.logging.error('Usage report could not be loaded', { status: String(status), err: String(err) })
    } finally {
      if (id === this.readId) this.loading.set(false)
    }
  }
}
