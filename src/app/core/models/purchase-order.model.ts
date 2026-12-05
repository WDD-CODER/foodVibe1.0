import { PURCHASE_ORDER_SENT_VIA, PURCHASE_ORDER_SOURCES, PURCHASE_ORDER_STATUSES } from '@schemas/entities'
import type { PurchaseOrder } from '@schemas/entities'

/** Plan 845: a supplier order saved for an event. Mirror of shared/schemas/entities/purchase-order.schema.ts. */
export { PURCHASE_ORDER_SENT_VIA, PURCHASE_ORDER_SOURCES, PURCHASE_ORDER_STATUSES }
export type { PurchaseOrder }

export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number]
export type PurchaseOrderSentVia = (typeof PURCHASE_ORDER_SENT_VIA)[number]
export type PurchaseOrderLine = PurchaseOrder['lines'][number]
/** A line as last sent: no prices. */
export type PurchaseOrderSentLine = NonNullable<PurchaseOrder['sentLines']>[number]

/** What the client writes on create: the server stamps the id, the business and the dates. */
export type NewPurchaseOrder = Omit<
  PurchaseOrder,
  | '_id'
  | 'schemaVersion'
  | 'businessId'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'
  | 'userId'
  | 'deletedAt'
  | 'deletedBy'
>
