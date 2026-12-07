import { inject, Injectable } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import type { DishSalesAlias } from '@schemas/entities'
import { environment } from '../../../../environments/environment'
import { StorageService } from '@services/async-storage.service'
import { LoggingService } from '@services/logging.service'
import { nameKeyOf, type SalesDay } from 'src/app/core/utils/sales-import.util'

const ALIASES = 'dishSalesAliases'
const BASE = '/api/v1/sales-days'

/** One stored day as the server answers it (money data: owner and consultant only). */
export interface StoredSalesDay {
  _id: string
  date: string
  month: string
  rows: { menuDishId: string; nameSnapshot: string; sold: number; netSales?: number; source: 'typed' | 'import' }[]
  /** Plan 885: the file this day was imported from. */
  sourceFileId?: string
}

export interface MonthTotal {
  menuDishId: string
  sold: number
  netSales: number
}

/** Plan 864: the daily sales router and the "printed name = dish" aliases (through the generic API). */
@Injectable({ providedIn: 'root' })
export class DishSalesDayService {
  private readonly http_ = inject(HttpClient)
  private readonly storage_ = inject(StorageService)
  private readonly logging_ = inject(LoggingService)

  /** Saves up to 31 days; the server replaces the listed dishes of each date. */
  async importDays(
    days: Pick<SalesDay, 'date' | 'rows'>[],
    sourceFileId?: string
  ): Promise<{ saved: number; unchanged: number }> {
    try {
      return await firstValueFrom(
        this.http_.post<{ saved: number; unchanged: number }>(`${environment.authApiUrl}${BASE}/import`, {
          days: days.map((d) => ({ date: d.date, rows: d.rows })),
          ...(sourceFileId && { sourceFileId })
        })
      )
    } catch (err) {
      this.logError_('sales_days.import_failed', 'Importing sales days failed', err)
      throw err
    }
  }

  async loadMonth(month: string): Promise<StoredSalesDay[]> {
    try {
      const res = await firstValueFrom(
        this.http_.get<{ days: StoredSalesDay[] }>(`${environment.authApiUrl}${BASE}`, { params: { month } })
      )
      return res.days
    } catch (err) {
      this.logError_('sales_days.load_failed', 'Loading sales days failed', err)
      throw err
    }
  }

  async monthTotals(month: string): Promise<MonthTotal[]> {
    try {
      const res = await firstValueFrom(
        this.http_.get<{ month: string; dishes: MonthTotal[] }>(`${environment.authApiUrl}${BASE}/month-totals`, {
          params: { month }
        })
      )
      return res.dishes
    } catch (err) {
      this.logError_('sales_days.totals_failed', 'Loading sales totals failed', err)
      throw err
    }
  }

  async loadAliases(): Promise<DishSalesAlias[]> {
    try {
      const rows = await this.storage_.query<DishSalesAlias>(ALIASES)
      return Array.isArray(rows) ? rows : []
    } catch (err) {
      this.logError_('sales_days.aliases_failed', 'Loading sales aliases failed', err)
      throw err
    }
  }

  /** Stores one link (a name already stored is updated, not duplicated); the server writes `nameKey` and `hits`. */
  async saveAlias(
    name: string,
    action: 'dish' | 'skip',
    menuDishId: string | undefined,
    factor: number,
    existing?: DishSalesAlias
  ): Promise<DishSalesAlias> {
    try {
      if (existing) {
        const { menuDishId: oldDish, ...rest } = existing
        void oldDish
        const next = {
          ...rest,
          action,
          portionFactor: factor,
          ...(action === 'dish' && menuDishId ? { menuDishId } : {})
        } as DishSalesAlias
        return await this.storage_.put<DishSalesAlias>(ALIASES, next)
      }
      const body = {
        name: name.slice(0, 200),
        nameKey: nameKeyOf(name),
        action,
        portionFactor: factor,
        hits: 0,
        ...(action === 'dish' && menuDishId ? { menuDishId } : {})
      } as DishSalesAlias
      return await this.storage_.post<DishSalesAlias>(ALIASES, body)
    } catch (err) {
      this.logError_('sales_days.alias_failed', 'Saving a sales alias failed', err)
      throw err
    }
  }

  private logError_(event: string, message: string, err: unknown): void {
    this.logging_.error({ event, message, context: { status: err instanceof HttpErrorResponse ? err.status : 0 } })
  }
}
