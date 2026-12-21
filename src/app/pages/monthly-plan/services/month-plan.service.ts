import { inject, Injectable } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import type { MonthCloseInput, MonthPlan, MonthPlanUpdateInput, MonthReopenInput } from '@schemas/entities'
import { API } from '@services/http-storage.adapter'
import { environment } from '../../../../environments/environment'

/** One frozen dish row of a close (the body's own element type). */
export type FrozenDish = NonNullable<MonthCloseInput['dishes']>[number]

/** The sum `GET /month-plans/:month/invoice-purchases` answers. */
export interface InvoicePurchases {
  total: number
  invoices: number
  lines: number
  undated: number
  unfinished: number
  /** Plan 924: the lines left out of `total`, by name (at most 20; `unfinished` counts them all). */
  unfinishedLines: UnfinishedLine[]
}

/** One invoice line the month leaves out. `amount` is what closing it adds; `null` = no amount, it cannot be closed. */
export interface UnfinishedLine {
  invoiceId: string
  invoiceNumber: string | null
  supplierName: string
  printedName: string
  amount: number | null
  /** Its index in the invoice's lines. */
  line: number
}

const url = (path?: string): string => `${environment.apiUrl}${API.monthPlans(path)}`

/**
 * Plan 727: the browser's client of the month plan routes. `monthPlans` is server-only (never the generic data API), so
 * this is a page-scoped HTTP client. Every call throws the HttpErrorResponse on a refusal; the caller maps the code.
 */
@Injectable({ providedIn: 'root' })
export class MonthPlanService {
  private readonly http = inject(HttpClient)

  /** The business's months, newest first. */
  async list(): Promise<MonthPlan[]> {
    const res = await firstValueFrom(this.http.get<{ months: MonthPlan[] }>(url()))
    return res.months
  }

  get(month: string): Promise<MonthPlan> {
    return firstValueFrom(this.http.get<MonthPlan>(url(month)))
  }

  /** Opens a month; `409 MONTH_EXISTS` when it is already there. */
  create(month: string): Promise<MonthPlan> {
    return firstValueFrom(this.http.post<MonthPlan>(url(), { month }))
  }

  /** Sends only the named fields; `null` clears an amount. */
  update(month: string, body: MonthPlanUpdateInput): Promise<MonthPlan> {
    return firstValueFrom(this.http.put<MonthPlan>(url(month), body))
  }

  /** Plan 868: closes the month (and freezes its dish costs); `409 MONTH_CLOSED` when it is already closed. */
  close(month: string, dishes: FrozenDish[]): Promise<MonthPlan> {
    const body: MonthCloseInput = { dishes }
    return firstValueFrom(this.http.post<MonthPlan>(url(`${month}/close`), body))
  }

  /** Plan 868: reopens a closed month with a reason of 3 to 200 characters; `409 MONTH_OPEN` when it is open. */
  reopen(month: string, reason: string): Promise<MonthPlan> {
    const body: MonthReopenInput = { reason }
    return firstValueFrom(this.http.post<MonthPlan>(url(`${month}/reopen`), body))
  }

  /** Plan 868: the month's approved invoices added up (purchases, not usage). */
  invoicePurchases(month: string): Promise<InvoicePurchases> {
    return firstValueFrom(this.http.get<InvoicePurchases>(url(`${month}/invoice-purchases`)))
  }

  /** Plan 924: confirms the price of one flagged invoice line, so the month counts it. */
  async closeInvoiceLine(month: string, invoiceId: string, line: number): Promise<void> {
    await firstValueFrom(this.http.post(url(`${month}/invoice-lines/close`), { invoiceId, line }))
  }
}
