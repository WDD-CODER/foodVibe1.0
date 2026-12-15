import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/**
 * Plan 845: one order to one supplier, saved from the event's supplier-orders dialog. This plan writes only `draft`
 * and `sent`; `partially_received`, `received` and `cancelled` are reserved for goods receiving.
 */
export const PURCHASE_ORDER_STATUSES = ['draft', 'sent', 'partially_received', 'received', 'cancelled'] as const
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number]
export const PURCHASE_ORDER_SOURCES = ['event', 'manual', 'stock'] as const
export type PurchaseOrderSource = (typeof PURCHASE_ORDER_SOURCES)[number]
export const PURCHASE_ORDER_SENT_VIA = ['whatsapp', 'share', 'email'] as const
export type PurchaseOrderSentVia = (typeof PURCHASE_ORDER_SENT_VIA)[number]
export const PURCHASE_ORDER_MAX_LINES = 500

/** `unit` may be empty: a supplier pack with no name (plan 843). */
const purchaseShape = z.strictObject({ unit: z.string().max(40), count: z.number().gt(0) })

/** A line as it was sent: what to buy and how much, never a price. */
export const purchaseOrderSentLineSchema = z.strictObject({
  productId: z.string().min(1).nullable(),
  name: z.string().min(1).max(300),
  unit: z.string().min(1).max(40),
  buyQty: z.number().gt(0),
  purchase: purchaseShape.optional()
})
export type PurchaseOrderSentLine = z.infer<typeof purchaseOrderSentLineSchema>

/** A line of the order now; `expectedPrice` (what the whole line is expected to cost) is a money field, stripped from a staff write. */
export const purchaseOrderLineSchema = purchaseOrderSentLineSchema.extend({
  expectedPrice: z.number().min(0).optional()
})
export type PurchaseOrderLine = z.infer<typeof purchaseOrderLineSchema>

export const purchaseOrderSchema = z
  .strictObject({
    ...baseDocShape,
    supplierId: z.string().min(1),
    /** A copy, so the order still reads right when the supplier is renamed or deleted. */
    supplierName: z.string().min(1).max(300),
    /** 1 to 20 events; empty only for a `stock` order (plan 860: made from par levels and the last count). */
    eventIds: z.array(z.string().min(1)).max(20),
    source: z.enum(PURCHASE_ORDER_SOURCES),
    status: z.enum(PURCHASE_ORDER_STATUSES),
    deliveryDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    lines: z.array(purchaseOrderLineSchema).min(1).max(PURCHASE_ORDER_MAX_LINES),
    expectedTotal: z.number().min(0).optional(),
    sentAt: z.number().optional(),
    sentVia: z.enum(PURCHASE_ORDER_SENT_VIA).optional(),
    sentLines: z.array(purchaseOrderSentLineSchema).max(PURCHASE_ORDER_MAX_LINES).optional(),
    sendCount: z.number().int().min(0),
    note: z.string().max(500).optional()
  })
  .superRefine((order, ctx) => {
    if (order.source !== 'stock' && order.eventIds.length < 1) {
      ctx.addIssue({ code: 'custom', path: ['eventIds'], message: 'at least one event id unless the source is stock' })
    }
  })
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>
