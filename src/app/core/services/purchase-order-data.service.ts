import { Injectable, Signal, inject } from '@angular/core'
import { HttpClient, HttpErrorResponse } from '@angular/common/http'
import { firstValueFrom } from 'rxjs'
import { environment } from '../../../environments/environment'
import { API } from './http-storage.adapter'
import { BaseEntityDataService } from './base-entity-data.service'
import type { NewPurchaseOrder, PurchaseOrder } from '@models/purchase-order.model'

const ENTITY = 'purchaseOrders'

/** Plan 855: what an email send came to. */
export type EmailOrderResult =
  { kind: 'sent'; order: PurchaseOrder; sentTo: string } | { kind: 'not_configured' } | { kind: 'failed' }

/** Plan 845: the saved supplier orders of the business — list, create and update through the generic data API. */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderDataService extends BaseEntityDataService<PurchaseOrder> {
  readonly allOrders_: Signal<PurchaseOrder[]> = this.all_
  private readonly http = inject(HttpClient)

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

  /** Plan 860: drafts and orders still on the way (sent or partly received), newest change first. */
  openOrders(): PurchaseOrder[] {
    return this.all_()
      .filter((o) => o.status === 'draft' || o.status === 'sent' || o.status === 'partially_received')
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }

  /** Plan 860: the supplier's open draft made from stock (one is updated in place, never duplicated), if any. */
  openStockDraft(supplierId: string): PurchaseOrder | null {
    return (
      this.openOrders().find((o) => o.source === 'stock' && o.status === 'draft' && o.supplierId === supplierId) ?? null
    )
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

  /** Plan 855: the server mails the saved order to its supplier and marks it sent; returns the refreshed order or why not. */
  async emailOrder(orderId: string, opts: { update?: boolean; changes?: string[] } = {}): Promise<EmailOrderResult> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ order?: PurchaseOrder; sentTo?: string; sent?: boolean; reason?: string }>(
          `${environment.apiUrl}${API.purchaseOrders(`${orderId}/send-email`)}`,
          opts
        )
      )
      if (res.order && res.sentTo) {
        const saved = res.order
        this.updateItems((items) => items.map((o) => (o._id === saved._id ? saved : o)))
        return { kind: 'sent', order: saved, sentTo: res.sentTo }
      }
      return { kind: 'not_configured' }
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.error?.error === 'MAIL_NOT_CONFIGURED')
        return { kind: 'not_configured' }
      this.logError(err)
      return { kind: 'failed' }
    }
  }

  private logError(err: unknown): void {
    if (err instanceof HttpErrorResponse && err.status === 401) return
    this.logging.error({ event: 'crud.purchase_order.save_error', message: 'Failed to save order', context: { err } })
  }
}
