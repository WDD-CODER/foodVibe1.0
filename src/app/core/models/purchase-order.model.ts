import { PURCHASE_ORDER_MAX_LINES, PURCHASE_ORDER_SENT_VIA, PURCHASE_ORDER_STATUSES } from '@schemas/entities'
import type {
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderSentLine,
  PurchaseOrderSentVia,
  PurchaseOrderSource,
  PurchaseOrderStatus
} from '@schemas/entities'

/** Plan 845: a saved order to one supplier. Mirror of shared/schemas/entities/purchase-order.schema.ts. */
export { PURCHASE_ORDER_MAX_LINES, PURCHASE_ORDER_SENT_VIA, PURCHASE_ORDER_STATUSES }
export type {
  PurchaseOrder,
  PurchaseOrderLine,
  PurchaseOrderSentLine,
  PurchaseOrderSentVia,
  PurchaseOrderSource,
  PurchaseOrderStatus
}

/** An order not yet stored: the server adds the id and the base fields. */
export type NewPurchaseOrder = Omit<
  PurchaseOrder,
  | '_id'
  | 'schemaVersion'
  | 'userId'
  | 'businessId'
  | 'createdBy'
  | 'createdAt'
  | 'updatedAt'
  | 'deletedAt'
  | 'deletedBy'
>
