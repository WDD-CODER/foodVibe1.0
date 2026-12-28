import { inject, Injectable, signal } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { DEFAULT_MODULES, type BusinessKind, type ModuleKey } from '@schemas/modules-pure'
import type { PlatformHistoryRow } from '@schemas/modules'
import type { KitchenPack } from '@schemas/kitchen-pack.schema'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'
import type { FrontDeskAdminStats } from '../models/frontdesk-stats.model'
import type { AiShotRow, AiShotsReport } from '../models/ai-shot.model'
import type { AiUsageParams, AiUsageReport } from '../models/ai-usage.model'

/** One line of the platform admin's table (plan 448): counts and dates only, never a business's content. */
export interface BusinessRow {
  _id: string
  name: string
  ownerName: string | null
  staffCount: number
  createdAt: number | null
  internal: boolean
  lastActivityAt: number | null
  activeDays7: number
  events: { total: number; active: number; closed: number; finished: number }
  /** closed / (closed + not closed), 0..1; null when there is nothing to divide. */
  closeRate: number | null
  lastEventDate: string | null
  /** Plan 556: the front desk checklist progress; null while the business has no profile. */
  frontDesk: {
    status: 'draft' | 'pilot' | 'active' | 'suspended'
    done: number
    total: number
    /** Plan 557: the assistant level; absent means 0 (the server sends it only when raised). */
    assistantLevel?: number
  } | null
  /** Plan 620: the resolved modules, the private-mode flag, the monthly token cap (null = none) and this month's tokens. */
  modules: ModuleKey[]
  /** Plan 799: the business type; null = not chosen. */
  businessKind?: BusinessKind | null
  aiPrivate: boolean
  aiMonthlyTokenCap: number | null
  aiTokensThisMonth: number
  /** Plan 796: the business's regular AI calls a month (null = the default 300) and this month's use. */
  aiMonthlyCalls: number | null
  aiCallsThisMonth: number
  /** Plan 803: the invoice-scan allowance (null = unlimited), this month's scans and their tokens. */
  aiMonthlyScans: number | null
  aiScansThisMonth: number
  aiScanTokensThisMonth: number
  /** ADR 0041: a kitchen loaded from a file; `waiting` until a real owner took it, null for every other business. */
  prepared?: 'waiting' | 'handed_over' | null
}

/** ADR 0041: what loading a kitchen file made. */
export interface LoadedKitchen {
  businessId: string
  name: string
  products: number
  dishes: number
}

/** ADR 0041: the state of a kitchen's one-time owner link, never the link itself. */
export interface OwnerLinkState {
  createdAt: number
  expiresAt: number
  status: 'pending' | 'expired'
}

/** Plan 797: the usage-report options the scan export needs (`month` grouping, scan or regular calls only). */
export type AiUsageCsvParams = Omit<AiUsageParams, 'groupBy'> & {
  groupBy?: AiUsageParams['groupBy'] | 'month'
  kind?: 'scan' | 'regular'
}

/** Plan 630: one week of one AI flow and model. */
export interface LearningWeekRow {
  week: string
  drafts: number
  confirmed: number
  /** Plan 642: saved drafts, saved ÷ made (two decimals), pending older than 24 hours. */
  confirmedCount?: number
  confirmedRate?: number
  abandoned?: number
  avgKeptRatio: number | null
}

/** Plan 630: one AI flow and model; `model` is null while drafts carry none. */
export interface LearningFlowRow extends Omit<LearningWeekRow, 'week'> {
  feature: string
  model: string | null
  weeks: LearningWeekRow[]
}

/** Plan 630: counts and averages only, never an id, a name or a document. */
export interface LearningStats {
  days: number
  from: string
  to: string
  flows: LearningFlowRow[]
  brain: { suppliers: number; names: number; businesses: number }
  privateBusinesses: number
  truncated: boolean
}

/** Plan 620: body of the platform admin's modules, AI cap and private-mode change; `reason` is required. */
export interface PlatformUpdateBody {
  modules?: ModuleKey[]
  businessKind?: BusinessKind
  aiMonthlyTokenCap?: number | null
  aiMonthlyCalls?: number | null
  /** `null` = unlimited invoice scans. */
  aiMonthlyScans?: number | null
  aiPrivate?: boolean
  reason: string
}

/** Plan 557: body of the platform admin's front desk change; `reason` is required and kept on the profile. */
export interface FrontDeskAdminBody {
  status?: 'draft' | 'pilot' | 'active' | 'suspended'
  assistantLevel?: 0 | 1
  plan?: 'pilot' | 'basic' | 'pro'
  reason: string
}

/** Plan 532: one business's own term (a logistics item) as the platform admin sees it. */
export interface AdminTermRow {
  id: string
  businessId: string
  businessName: string | null
  key: string
  phase: 'intake' | 'site_visit' | null
  section: string | null
  answerType: 'status' | 'quantity' | 'text' | null
  environments: string[] | null
  hint: string | null
  createdAt: number | null
}

/** Plan 639: what the platform admin's erase of learned data removed, per kind. */
export interface EraseCounts {
  promoted: number
  drafts: number
  aliasesPulled: number
  aliasesDeleted: number
  profilesPulled: number
  profilesDeleted: number
}

/** Plan 620: a row from an older server answer has no module or AI fields; give it the defaults. */
function withPlatformFields(row: BusinessRow): BusinessRow {
  return {
    ...row,
    modules: row.modules ?? [...DEFAULT_MODULES],
    businessKind: row.businessKind ?? null,
    aiPrivate: row.aiPrivate ?? false,
    aiMonthlyTokenCap: row.aiMonthlyTokenCap ?? null,
    aiTokensThisMonth: row.aiTokensThisMonth ?? 0,
    aiMonthlyCalls: row.aiMonthlyCalls ?? null,
    aiCallsThisMonth: row.aiCallsThisMonth ?? 0,
    aiMonthlyScans: row.aiMonthlyScans ?? null,
    aiScansThisMonth: row.aiScansThisMonth ?? 0,
    aiScanTokensThisMonth: row.aiScanTokensThisMonth ?? 0,
    prepared: row.prepared ?? null
  }
}

/** Cross-business numbers for the platform admin. The server refuses everyone else. */
@Injectable({ providedIn: 'root' })
export class PlatformAdminService {
  private readonly http = inject(HttpClient)

  private readonly _rows_ = signal<BusinessRow[]>([])
  public readonly rows_ = this._rows_.asReadonly()

  async load(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{ rows: BusinessRow[] }>(`${environment.apiUrl}${API.admin('businesses')}`)
    )
    this._rows_.set(res.rows.map(withPlatformFields))
  }

  private readonly _termRows_ = signal<AdminTermRow[]>([])
  public readonly termRows_ = this._termRows_.asReadonly()

  /** Plan 532: every business's own terms of one kind (platform admin only). */
  async loadTerms(kind: 'logisticsItem'): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{ rows: AdminTermRow[] }>(`${environment.apiUrl}${API.admin('taxonomy')}`, { params: { kind } })
    )
    this._termRows_.set(res.rows)
  }

  /** Plan 630: AI draft accuracy per flow and model by week, and the size of the shared supplier brain. */
  async getLearningStats(days = 90): Promise<LearningStats> {
    return firstValueFrom(
      this.http.get<LearningStats>(`${environment.apiUrl}${API.admin('learning/stats')}`, {
        params: { days: String(days) }
      })
    )
  }

  /** Plan 630: is the private file store configured? */
  async getLearningStatus(): Promise<{ fileStore: boolean }> {
    return firstValueFrom(this.http.get<{ fileStore: boolean }>(`${environment.apiUrl}${API.admin('learning/status')}`))
  }

  /** Plan 600: recipe AI examples of businesses that opted in (candidates) and the shared pool. */
  async getAiShots(): Promise<AiShotsReport> {
    return firstValueFrom(this.http.get<AiShotsReport>(`${environment.apiUrl}${API.admin('ai-shots')}`))
  }

  /** Plan 600: copies one candidate into the shared pool. */
  async promoteAiShot(id: string): Promise<AiShotRow> {
    return firstValueFrom(this.http.post<AiShotRow>(`${environment.apiUrl}${API.admin(`ai-shots/${id}/promote`)}`, {}))
  }

  /** Plan 600: removes one shared copy (the owner's own example stays). */
  async removeSharedAiShot(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`${environment.apiUrl}${API.admin(`ai-shots/shared/${id}`)}`))
  }

  /** Plan 566: AI call totals for the platform admin, grouped by business, feature, model or day. */
  async getAiUsage(params: AiUsageParams = {}): Promise<AiUsageReport> {
    const query: Record<string, string> = {}
    for (const [key, value] of Object.entries(params)) if (value) query[key] = value
    return firstValueFrom(
      this.http.get<AiUsageReport>(`${environment.apiUrl}${API.admin('ai-usage')}`, { params: query })
    )
  }

  /** Plan 566: the same report as a CSV file (fetched with the session, then saved by the browser). */
  async downloadAiUsageCsv(params: AiUsageCsvParams = {}): Promise<void> {
    const query: Record<string, string> = { format: 'csv' }
    for (const [key, value] of Object.entries(params)) if (value) query[key] = value
    const blob = await firstValueFrom(
      this.http.get(`${environment.apiUrl}${API.admin('ai-usage')}`, { params: query, responseType: 'blob' })
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ai-usage-${params.from ?? 'month'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  /** Plan 559: the front desk numbers per business (default last 30 days). */
  async getFrontDeskStats(): Promise<FrontDeskAdminStats> {
    return firstValueFrom(this.http.get<FrontDeskAdminStats>(`${environment.apiUrl}${API.admin('frontdesk-stats')}`))
  }

  /** Plan 559: the same numbers as a CSV file (fetched with the session, then saved by the browser). */
  async downloadFrontDeskCsv(): Promise<void> {
    const blob = await firstValueFrom(
      this.http.get(`${environment.apiUrl}${API.admin('frontdesk-stats')}`, {
        params: { format: 'csv' },
        responseType: 'blob'
      })
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'frontdesk-stats.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  /** Optimistic: flips the row first, puts it back and rethrows when the server refuses. */
  async setInternal(id: string, internal: boolean): Promise<void> {
    const before = this._rows_()
    this._rows_.set(before.map((row) => (row._id === id ? { ...row, internal } : row)))
    try {
      await firstValueFrom(
        this.http.put(`${environment.apiUrl}${API.admin(`businesses/${id}/internal`)}`, { internal })
      )
    } catch (err) {
      this._rows_.set(before)
      throw err
    }
  }

  /** Plan 557: sets one business's front desk status, assistant level and plan, then reloads the table. */
  async updateFrontDesk(id: string, body: FrontDeskAdminBody): Promise<void> {
    await firstValueFrom(this.http.put(`${environment.apiUrl}${API.admin(`businesses/${id}/front-desk`)}`, body))
    await this.load()
  }

  /** Plan 620: sets one business's modules, monthly AI cap and private mode (with a reason), then reloads the table. */
  async updatePlatform(id: string, body: PlatformUpdateBody): Promise<void> {
    await firstValueFrom(this.http.put(`${environment.apiUrl}${API.admin(`businesses/${id}/platform`)}`, body))
    await this.load()
  }

  /** ADR 0041: loads a kitchen file as one new account, then reloads the table. */
  async loadKitchen(pack: KitchenPack): Promise<LoadedKitchen> {
    const made = await firstValueFrom(
      this.http.post<LoadedKitchen>(`${environment.apiUrl}${API.admin('kitchens')}`, pack)
    )
    await this.reloadQuietly_()
    return made
  }

  /** ADR 0041: is an owner link open for this prepared kitchen, and until when. */
  async getOwnerLink(businessId: string): Promise<OwnerLinkState | null> {
    const res = await firstValueFrom(this.http.get<{ open: OwnerLinkState | null }>(this.ownerLinkUrl_(businessId)))
    return res.open
  }

  /** ADR 0041: a new one-time owner link; the one before it stops working. The server never shows it again. */
  async makeOwnerLink(businessId: string): Promise<{ link: string; open: OwnerLinkState }> {
    return firstValueFrom(this.http.post<{ link: string; open: OwnerLinkState }>(this.ownerLinkUrl_(businessId), {}))
  }

  async cancelOwnerLink(businessId: string): Promise<void> {
    await firstValueFrom(this.http.delete(this.ownerLinkUrl_(businessId)))
  }

  /** ADR 0041: deletes a prepared kitchen nobody took yet, then reloads the table. */
  async deleteKitchen(businessId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`${environment.apiUrl}${API.admin(`kitchens/${encodeURIComponent(businessId)}`)}`)
    )
    await this.reloadQuietly_()
  }

  private ownerLinkUrl_(businessId: string): string {
    return `${environment.apiUrl}${API.admin(`kitchens/${encodeURIComponent(businessId)}/owner-link`)}`
  }

  /** The change itself is saved; a failed reload of the table must not read as a failed change. */
  private async reloadQuietly_(): Promise<void> {
    try {
      await this.load()
    } catch {
      /* the table keeps its old rows until the next visit */
    }
  }

  /** Plan 638: the change history of one business (newest first), read when the panel is opened. */
  async getPlatformHistory(businessId: string): Promise<PlatformHistoryRow[]> {
    const res = await firstValueFrom(
      this.http.get<{ rows: PlatformHistoryRow[] }>(
        `${environment.apiUrl}${API.admin(`businesses/${businessId}/platform-history`)}`
      )
    )
    return res.rows
  }

  /** Plan 639: erases what the platform learned from one business; the reason is kept in its history. */
  async eraseLearnedData(businessId: string, reason: string): Promise<EraseCounts> {
    const res = await firstValueFrom(
      this.http.post<{ ok: boolean; counts: EraseCounts }>(
        `${environment.apiUrl}${API.admin(`businesses/${businessId}/erase-learned`)}`,
        { reason }
      )
    )
    return res.counts
  }
}
