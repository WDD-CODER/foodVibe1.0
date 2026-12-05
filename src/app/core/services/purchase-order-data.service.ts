import { Injectable } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from './base-entity-data.service'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'

const ENTITY = 'purchaseOrders'

/** Plan 845: the supplier orders saved for events (the generic data API). Loaded when the orders dialog opens. */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderDataService extends BaseEntityDataService<PurchaseOrder> {
  constructor() {
    super(ENTITY, false, {
      errorEvent: 'crud.purchaseOrders.hydrate_error',
      errorMessage: 'Failed to load purchase orders'
    })
  }

  /** The saved orders of one event (a read of the loaded list; call `ensureLoaded()` first). */
  ordersForEvent(eventId: string): PurchaseOrder[] {
    return this.all_().filter((o) => o.eventIds.includes(eventId))
  }

  async addOrder(order: NewPurchaseOrder): Promise<PurchaseOrder> {
    try {
      const saved = await this.storage.post<PurchaseOrder>(ENTITY, order as PurchaseOrder)
      this.updateItems((orders) => [...orders, saved])
      return saved
    } catch (err) {
      this.logFailure('create', err)
      throw err
    }
  }

  async updateOrder(order: PurchaseOrder): Promise<PurchaseOrder> {
    try {
      const updated = await this.storage.put<PurchaseOrder>(ENTITY, order)
      this.updateItems((orders) => orders.map((o) => (o._id === updated._id ? updated : o)))
      return updated
    } catch (err) {
      this.logFailure('update', err)
      throw err
    }
  }

  private logFailure(action: 'create' | 'update', err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({
      event: `crud.purchaseOrder.${action}_error`,
      message: `Failed to ${action} purchase order`,
      context: { err }
    })
  }
}
