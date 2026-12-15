/** Plan 850: a saved group of events bought and prepped together (`productionUnits`). Event ids and quantities only: no price. */
import { z } from 'zod'
import { baseDocShape } from '../base.schema'

const sentLineSchema = z.strictObject({
  key: z.string(),
  name: z.string(),
  unit: z.string(),
  qty: z.number()
})

/** What was sent to one supplier: the time and the card's lines at that time. */
export const productionUnitSentSchema = z.strictObject({
  at: z.number(),
  name: z.string(),
  lines: z.array(sentLineSchema).max(500)
})

export const productionUnitSchema = z.strictObject({
  ...baseDocShape,
  name: z.string().min(1).max(100),
  eventIds: z.array(z.string().min(1)).min(1).max(30),
  /** `yyyy-mm-dd`; only used to pick events and to label the unit. */
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  /** By supplier id (`none` for the no-supplier card). */
  sent: z.record(z.string(), productionUnitSentSchema).optional()
})

export type ProductionUnit = z.infer<typeof productionUnitSchema>
export type ProductionUnitSent = z.infer<typeof productionUnitSentSchema>
