import { Injectable, Signal } from '@angular/core'
import { HttpErrorResponse } from '@angular/common/http'
import { BaseEntityDataService } from './base-entity-data.service'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'

const ENTITY = 'purchaseOrders'

/** Plan 845: the saved supplier orders of the business — list, create and update through the generic data API. */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderDataService extends BaseEntityDataService<PurchaseOrder> {
  readonly allOrders_: Signal<PurchaseOrder[]> = this.all_

  constructor() {
    // Deferred: the supplier-orders dialog loads it when it opens.
    super(ENTITY, false, { errorEvent: 'crud.purchase_order.hydrate_error', errorMessage: 'Failed to load orders' })
  }

  /** Reads the orders again (every opening of the dialog); a failure leaves `loadFailed_` true. */
  load(): Promise<void> {
    return this.reloadFromStorage()
  }

  /** The orders of one event, newest change first. */
  ordersForEvent(eventId: string): PurchaseOrder[] {
    if (!eventId) return []
    return this.all_()
      .filter((o) => o.eventIds.includes(eventId))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  async create(order: NewPurchaseOrder): Promise<PurchaseOrder> {
    try {
      const saved = (await this.storage.post<NewPurchaseOrder>(ENTITY, order)) as PurchaseOrder
      this.updateItems((items) => [...items.filter((o) => o._id !== saved._id), saved])
      return saved
    } catch (err) {
      this.logError(err)
      throw err
    }
  }

  async update(order: PurchaseOrder): Promise<PurchaseOrder> {
    try {
      const saved = await this.storage.put<PurchaseOrder>(ENTITY, order)
      this.updateItems((items) => items.map((o) => (o._id === saved._id ? saved : o)))
      return saved
    } catch (err) {
      this.logError(err)
      throw err
    }
  }

  private logError(err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({ event: 'crud.purchase_order.save_error', message: 'Failed to save order', context: { err } })
  }
}
