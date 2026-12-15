import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 861: one change to stock. Written only by server code (receiving, count finish); read through the stock router. */
export const STOCK_MOVEMENT_KINDS = ['receipt', 'count_adjustment', 'waste', 'usage'] as const
export const STOCK_MOVEMENT_SOURCES = ['goodsReceipt', 'stockCount'] as const

export const stockMovementSchema = z.strictObject({
  ...baseDocShape,
  productId: z.string().min(1).max(64),
  kind: z.enum(STOCK_MOVEMENT_KINDS),
  /** Signed, in the product's base unit: plus puts goods in, minus takes them out. */
  quantity: z.number().min(-1_000_000).max(1_000_000),
  at: z.number(),
  sourceType: z.enum(STOCK_MOVEMENT_SOURCES).optional(),
  sourceId: z.string().min(1).max(64).optional(),
  sourceLine: z.number().int().min(0).optional(),
  note: z.string().max(200).optional()
})
export type StockMovement = z.infer<typeof stockMovementSchema>
