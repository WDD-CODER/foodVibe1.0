import { z } from 'zod'

/** One row of opening hours (venues and front desk profiles share it; plan 548). `dayIndexes` 0 = Sunday. */
export const operatingHoursRowSchema = z.strictObject({
  days: z.string(),
  time: z.string(),
  dayIndexes: z.array(z.number().int().min(0).max(6)).optional(),
  open: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  close: z.string().regex(/^\d{2}:\d{2}$/).optional()
})
export type OperatingHoursRow = z.infer<typeof operatingHoursRowSchema>

export const ingredientSchema = z.strictObject({
  _id: z.string(),
  referenceId: z.string().optional(),
  type: z.enum(['product', 'recipe']).optional(),
  amount: z.number(),
  unit: z.string(),
  note: z.string().optional(),
  calculatedCost: z.number().optional(),
  nameSnapshot: z.string().optional(),
  /** Plan 536: the supplier this line is bought from (owner-only money field); absent = automatic = cheapest. */
  supplierId: z.string().optional(),
  /** Plan 966: the deleted product this unlinked line stood for; a restore from the bin links it again. */
  removedProductId: z.string().optional()
})

/** Plan 858: a daily target. `base` = every day; `byWeekday` = 7 entries (0 = Sunday), null = same as base. */
export const parLevelSchema = z.strictObject({
  base: z.number().min(0).max(1000000).optional(),
  byWeekday: z.array(z.number().min(0).max(1000000).nullable()).length(7).optional()
})

export const baselineEntrySchema = z.strictObject({
  equipmentId: z.string(),
  quantity: z.number(),
  phase: z.enum(['prep', 'service', 'both']),
  isCritical: z.boolean(),
  notes: z.string().optional()
})

export const dishLogisticsSchema = z.strictObject({
  baseline: z.array(baselineEntrySchema),
  serviceOverrides: z.array(z.strictObject({
    serviceStyle: z.enum(['plated', 'takeaway', 'buffet']),
    equipment: z.array(baselineEntrySchema)
  })).optional()
})

export const environmentTypeSchema = z.enum(['professional_kitchen', 'outdoor_field', 'client_home', 'popup_venue'])

export const eventLogisticsSchema = z.strictObject({
  environmentType: environmentTypeSchema,
  venueProfileId: z.string().optional(),
  resolvedItems: z.array(z.strictObject({
    equipmentId: z.string(),
    autoQuantity: z.number(),
    source: z.enum(['baseline', 'environmental', 'service_style', 'scaling', 'manual'])
  })),
  manualOverrides: z.array(z.strictObject({
    equipmentId: z.string(),
    overrideQuantity: z.number()
  })).optional()
})
