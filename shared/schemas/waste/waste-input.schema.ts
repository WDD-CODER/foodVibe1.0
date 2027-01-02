import { z } from 'zod'

/** Plan 862: what a member may send to log waste. The server owns `itemName`, `baseQuantity` and who logged it. */
export const WASTE_REASONS = [
  'expired',
  'spoiled',
  'overproduction',
  'prep_trim',
  'dropped',
  'returned',
  'staff_meal',
  'comp',
  'other'
] as const
export type WasteReason = (typeof WASTE_REASONS)[number]

export const WASTE_KINDS = ['product', 'prep', 'dish'] as const
export type WasteKind = (typeof WASTE_KINDS)[number]

export const WASTE_MAX_QUANTITY = 100_000
export const WASTE_NOTE_MAX = 200

export const wasteInputSchema = z.strictObject({
  kind: z.enum(WASTE_KINDS),
  itemId: z.string().min(1).max(80),
  quantity: z.number().gt(0).max(WASTE_MAX_QUANTITY),
  unit: z.string().trim().min(1).max(80),
  /** Products only: whose unit it is, when suppliers use one unit name for different sizes. */
  supplierId: z.string().min(1).max(64).optional(),
  reason: z.enum(WASTE_REASONS),
  station: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().max(WASTE_NOTE_MAX).optional(),
  wastedAt: z.number().int().positive().optional(),
  /** Plan 1057: the event the waste came from; the server checks it and copies its name. */
  eventId: z.string().min(1).max(64).optional()
})
export type WasteInput = z.infer<typeof wasteInputSchema>
