import { z } from 'zod'

/**
 * Plan 646: an in-app alert to one user about one business's product. Server-only collection; one document per recipient.
 * Plan 884: `menu_cost_changed` is about a menu dish (`productName` holds the dish name too).
 */
export const notificationSchema = z.strictObject({
  _id: z.string().min(1),
  businessId: z.string().min(1),
  userId: z.string().min(1),
  kind: z.enum(['price_change', 'menu_cost_changed']),
  productId: z.string().min(1).optional(),
  productName: z.string().max(200),
  supplierName: z.string().max(200).optional(),
  from: z.number().optional(),
  to: z.number().optional(),
  changePct: z.number().optional(),
  dishId: z.string().min(1).optional(),
  dishName: z.string().max(200).optional(),
  costFrom: z.number().optional(),
  costTo: z.number().optional(),
  profitFrom: z.number().nullable().optional(),
  profitTo: z.number().nullable().optional(),
  createdAt: z.number(),
  readAt: z.number().optional()
})
export type Notification = z.infer<typeof notificationSchema>
