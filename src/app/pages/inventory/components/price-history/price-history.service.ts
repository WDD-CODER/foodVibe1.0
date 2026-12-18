import { inject, Injectable } from '@angular/core'
import { HttpClient, HttpParams } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../../../environments/environment'
import { API } from '@services/http-storage.adapter'

/** Plan 856: one row of `GET /api/v1/price-history` (no ids of the row itself, no business). */
export interface PriceHistoryRow {
  supplierId: string
  price: number
  prevPrice?: number
  changePct?: number
  at: number
  source: 'invoice' | 'import' | 'manual'
  invoiceId?: string
  /** Plan 923: the date on the invoice (`yyyy-mm-dd`); `at` is when the price was saved. */
  invoiceDate?: string
}

/** Plan 856: the read-only price trail of one product, newest first (the server sorts and caps it at 200). */
@Injectable({ providedIn: 'root' })
export class PriceHistoryService {
  private readonly http_ = inject(HttpClient)

  getRows(productId: string): Promise<PriceHistoryRow[]> {
    const params = new HttpParams().set('productId', productId)
    return firstValueFrom(this.http_.get<PriceHistoryRow[]>(`${environment.apiUrl}${API.priceHistory}`, { params }))
  }
}
