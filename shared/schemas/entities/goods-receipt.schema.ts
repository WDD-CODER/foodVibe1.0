import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 846: what arrived against one purchase order. Read through the generic API, written only by its router. */
export const RECEIPT_OUTCOMES = ['ok', 'short', 'not_delivered', 'over', 'damaged', 'substitute'] as const
export type ReceiptOutcome = (typeof RECEIPT_OUTCOMES)[number]
export const CREDIT_STATUSES = ['open', 'received'] as const
export const GOODS_RECEIPT_MAX_LINES = 200

export const goodsReceiptLineSchema = z.strictObject({
  /** The position of the line in the order's `lines`. */
  lineIndex: z.number().int().min(0),
  productId: z.string().min(1).optional(),
  name: z.string().min(1).max(300),
  /** The receiving unit (the pack unit when the line has one); may be empty for a nameless pack. */
  unit: z.string().max(40),
  /** What was still expected when this receipt was saved. */
  orderedQty: z.number().min(0),
  receivedQty: z.number().min(0),
  rejectedQty: z.number().min(0),
  outcome: z.enum(RECEIPT_OUTCOMES),
  substituteName: z.string().max(80).optional(),
  note: z.string().max(200).optional(),
  baseQuantity: z.number().min(0).optional(),
  /** Money: per receiving unit. */
  expectedPrice: z.number().min(0).optional(),
  paidPrice: z.number().min(0).optional()
})
export type GoodsReceiptLine = z.infer<typeof goodsReceiptLineSchema>

export const goodsReceiptSchema = z.strictObject({
  ...baseDocShape,
  supplierId: z.string().min(1),
  orderId: z.string().min(1),
  receivedAt: z.number(),
  receivedBy: z.string().max(200),
  note: z.string().max(200).optional(),
  closedOrder: z.boolean(),
  lines: z.array(goodsReceiptLineSchema).min(1).max(GOODS_RECEIPT_MAX_LINES),
  creditDue: z.number().min(0).optional(),
  creditStatus: z.enum(CREDIT_STATUSES).optional(),
  creditReceivedAt: z.number().optional()
})
export type GoodsReceipt = z.infer<typeof goodsReceiptSchema>
