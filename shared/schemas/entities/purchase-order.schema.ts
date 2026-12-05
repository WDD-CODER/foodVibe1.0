import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 845: a supplier order saved for an event. Written through the generic data API. */
export const PURCHASE_ORDER_STATUSES = ['draft', 'sent', 'partially_received', 'received', 'cancelled'] as const
export const PURCHASE_ORDER_SOURCES = ['event', 'manual'] as const
export const PURCHASE_ORDER_SENT_VIA = ['whatsapp', 'share'] as const

const purchaseShape = z.strictObject({ unit: z.string().max(40), count: z.number() })

export const purchaseOrderSchema = z.strictObject({
  ...baseDocShape,
  supplierId: z.string().min(1),
  supplierName: z.string().max(200),
  eventIds: z.array(z.string().min(1)).min(1).max(20),
  source: z.enum(PURCHASE_ORDER_SOURCES),
  status: z.enum(PURCHASE_ORDER_STATUSES),
  /** `YYYY-MM-DD`. */
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  lines: z
    .array(
      z.strictObject({
        productId: z.string().min(1).nullable(),
        name: z.string().max(200),
        unit: z.string().max(40),
        buyQty: z.number().gt(0),
        purchase: purchaseShape.optional(),
        /** Money field. */
        expectedPrice: z.number().min(0).optional()
      })
    )
    .min(1)
    .max(500),
  /** Money field. */
  expectedTotal: z.number().min(0).optional(),
  sentAt: z.number().optional(),
  sentVia: z.enum(PURCHASE_ORDER_SENT_VIA).optional(),
  /** The lines exactly as last sent (no prices). */
  sentLines: z
    .array(
      z.strictObject({
        productId: z.string().min(1).nullable(),
        name: z.string().max(200),
        unit: z.string().max(40),
        buyQty: z.number().gt(0),
        purchase: purchaseShape.optional()
      })
    )
    .max(500)
    .optional(),
  sendCount: z.number().int().min(0),
  note: z.string().max(500).optional()
})
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>
