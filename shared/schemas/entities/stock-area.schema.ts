import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/** Plan 863: a storage area of the kitchen. The order of `productIds` is the shelf order. */
export const STOCK_AREA_CADENCES = ['weekly', 'monthly'] as const
export const STOCK_AREA_NAME_MAX = 40
export const STOCK_AREA_PRODUCTS_MAX = 2000

export const stockAreaSchema = z.strictObject({
  ...baseDocShape,
  name: z.string().min(1).max(STOCK_AREA_NAME_MAX),
  productIds: z.array(z.string().min(1)).max(STOCK_AREA_PRODUCTS_MAX),
  /** Absent means "when needed". */
  cadence: z.enum(STOCK_AREA_CADENCES).optional()
})
export type StockArea = z.infer<typeof stockAreaSchema>
export type StockAreaCadence = (typeof STOCK_AREA_CADENCES)[number]
