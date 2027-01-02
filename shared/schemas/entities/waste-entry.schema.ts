import { z } from 'zod'
import { baseDocShape } from '../base.schema'
import { WASTE_KINDS, WASTE_REASONS } from '../waste/waste-input.schema'

/** Plan 862: one thing thrown away. Read through the generic API, written only by its router. No money is stored. */
export const wasteEntrySchema = z.strictObject({
  ...baseDocShape,
  kind: z.enum(WASTE_KINDS),
  itemId: z.string().min(1),
  /** Copied from the stored item when the entry is made. */
  itemName: z.string(),
  quantity: z.number().gt(0),
  unit: z.string().min(1).max(80),
  /** Products only: whose unit it is, when suppliers use one unit name for different sizes. */
  supplierId: z.string().max(64).optional(),
  /** Products only: the amount in the product's base unit. */
  baseQuantity: z.number().min(0).optional(),
  reason: z.enum(WASTE_REASONS),
  station: z.string().max(80).optional(),
  note: z.string().max(200).optional(),
  wastedAt: z.number(),
  createdByName: z.string(),
  /** Plan 1057: the event the waste came from, and its name as it was when the entry was made. */
  eventId: z.string().max(64).optional(),
  eventName: z.string().optional(),
  voidedAt: z.number().optional(),
  voidedBy: z.string().optional()
})
export type WasteEntry = z.infer<typeof wasteEntrySchema>
