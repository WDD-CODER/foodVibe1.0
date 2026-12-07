import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 863: a storage area of the kitchen. `productIds` is the shelf order; a product may be in several areas. */
export const STOCK_AREA_CADENCES = ['weekly', 'monthly'] as const

export const stockAreaSchema = z.strictObject({
  ...baseDocShape,
  name: z.string().min(1).max(40),
  productIds: z.array(z.string().min(1).max(64)).max(2000),
  cadence: z.enum(STOCK_AREA_CADENCES).optional()
})
export type StockArea = z.infer<typeof stockAreaSchema>
