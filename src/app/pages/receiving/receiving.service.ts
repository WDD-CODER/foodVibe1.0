import { inject, Injectable } from '@angular/core'
import { HttpClient } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import { API } from '@services/http-storage.adapter'
import type { GoodsReceipt } from '@schemas/entities/goods-receipt.schema'
import type { PurchaseOrder } from '@schemas/entities/purchase-order.schema'
import type { ReceivingInput } from '@schemas/receiving/receiving-input.schema'

export interface OrderReceipts {
  order: PurchaseOrder
  receipts: GoodsReceipt[]
}

/** Plan 846: the browser's one client of the receiving routes. The server works out every outcome, status and credit. */
@Injectable({ providedIn: 'root' })
export class ReceivingService {
  private readonly http_ = inject(HttpClient)
  private readonly base_ = environment.apiUrl

  private url_(path?: string): string {
    return `${this.base_}${API.receiving(path)}`
  }

  loadReceipts(orderId: string): Promise<OrderReceipts> {
    return firstValueFrom(this.http_.get<OrderReceipts>(this.url_(`orders/${encodeURIComponent(orderId)}`)))
  }

  saveReceipt(input: ReceivingInput): Promise<{ receipt: GoodsReceipt; status: string }> {
    return firstValueFrom(this.http_.post<{ receipt: GoodsReceipt; status: string }>(this.url_(), input))
  }

  markCreditReceived(id: string): Promise<GoodsReceipt> {
    return firstValueFrom(this.http_.post<GoodsReceipt>(this.url_(`${encodeURIComponent(id)}/credit-received`), {}))
  }
}
