import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import type { SupportReport, SupportReportStatus } from '@schemas/support-report.schema'
import { environment } from '../../../environments/environment'
import { LoggingService, maskTokenUrl } from './logging.service'

export type SupportSendResult = { ok: true } | { ok: false; reason: 'rate_limited' | 'failed' }

const URL = () => `${environment.apiUrl}/api/v1/support`

/**
 * Plan 840: the support channel. `send` posts a problem report or an idea (the server adds the person, the business
 * and the recent errors); `config` reads the WhatsApp link once; the platform admin lists, marks and deletes reports.
 */
@Injectable({ providedIn: 'root' })
export class SupportService {
  private readonly http = inject(HttpClient)
  private readonly logging = inject(LoggingService)

  private readonly _whatsappUrl_ = signal<string | null>(null)
  /** The `https://wa.me/...` link, or null when the host has none (or before `config` ran). */
  readonly whatsappUrl_ = this._whatsappUrl_.asReadonly()
  private configRead = false

  /** Reads the config once; a failure leaves null and logs a warning. */
  async config(): Promise<void> {
    if (this.configRead) return
    this.configRead = true
    try {
      const res = await firstValueFrom(this.http.get<{ whatsappUrl: string | null }>(`${URL()}/config`))
      this._whatsappUrl_.set(res.whatsappUrl ?? null)
    } catch (err) {
      this.logging.warn({
        event: 'support.config_failed',
        message: 'Support config could not be loaded',
        context: { status: String((err as { status?: number }).status) }
      })
    }
  }

  async send(input: { kind: 'problem' | 'idea'; message: string; page: string }): Promise<SupportSendResult> {
    const page = maskTokenUrl(input.page).split(/[?#]/)[0]
    try {
      await firstValueFrom(
        this.http.post<{ id: string }>(`${URL()}/reports`, { kind: input.kind, message: input.message, page })
      )
      return { ok: true }
    } catch (err) {
      return { ok: false, reason: (err as { status?: number }).status === 429 ? 'rate_limited' : 'failed' }
    }
  }

  /** Platform admin only. */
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
