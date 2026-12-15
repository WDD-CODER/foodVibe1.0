import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import type { SupportReport, SupportReportStatus } from '@schemas/support-report.schema'
import { environment } from '../../../environments/environment'
import { LoggingService, maskTokenUrl } from './logging.service'

export type SupportKind = 'problem' | 'idea'
export type SupportSendResult = { ok: true } | { ok: false; reason: 'rate_limited' | 'failed' }

const URL = () => `${environment.apiUrl}/api/v1/support`

/** The screen address as a report carries it: tokens masked, no query and no hash. */
export function supportPage(url: string): string {
  return maskTokenUrl(url).split(/[?#]/)[0]
}

/**
 * Plan 840: the support and feedback channel. Every signed-in person sends a problem or an idea; the server adds
 * the person, the business and the recent errors. The platform admin lists, marks and deletes reports.
 */
@Injectable({ providedIn: 'root' })
export class SupportService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)

  private readonly _whatsappUrl_ = signal<string | null>(null)
  readonly whatsappUrl_ = this._whatsappUrl_.asReadonly()
  private configRead_: Promise<void> | null = null

  /** Reads `GET /support/config` once; a failure leaves the WhatsApp link hidden and logs a warning. */
  config(): Promise<void> {
    if (!this.configRead_) {
      this.configRead_ = firstValueFrom(this.http.get<{ whatsappUrl: string | null }>(`${URL()}/config`))
        .then((res) => this._whatsappUrl_.set(res.whatsappUrl ?? null))
        .catch((err: unknown) => {
          this.logging.warn({
            event: 'support.config_failed',
            message: 'Support config could not be loaded',
            context: { status: String((err as { status?: number }).status) }
          })
        })
    }
    return this.configRead_
  }

  /** Sends one report. 429 is `rate_limited`; any other failure is `failed`. */
  async send(report: { kind: SupportKind; message: string; page: string }): Promise<SupportSendResult> {
    try {
      await firstValueFrom(
        this.http.post<{ id: string }>(`${URL()}/reports`, {
          kind: report.kind,
          message: report.message,
          page: supportPage(report.page).slice(0, 300)
        })
      )
      return { ok: true }
    } catch (err) {
      const status = (err as { status?: number }).status
      return { ok: false, reason: status === 429 ? 'rate_limited' : 'failed' }
    }
  }

  /** Platform admin only: every report, newest first, optionally one status. */
  async list(status?: SupportReportStatus): Promise<SupportReport[]> {
    const query = status ? `?status=${status}` : ''
    const res = await firstValueFrom(this.http.get<{ rows: SupportReport[] }>(`${URL()}/reports${query}`))
    return res.rows
  }

  /** Platform admin only. */
  async setStatus(id: string, status: SupportReportStatus): Promise<void> {
    await firstValueFrom(this.http.patch(`${URL()}/reports/${encodeURIComponent(id)}`, { status }))
  }

  /** Platform admin only. */
  async remove(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${URL()}/reports/${encodeURIComponent(id)}`))
  }
}
