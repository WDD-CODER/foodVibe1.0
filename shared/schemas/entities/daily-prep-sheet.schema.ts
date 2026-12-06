import { z } from 'zod'
import { baseDocShape } from '../base.schema'
import { isPrepDay, prepSheetDoneSchema } from './prep-sheet.schema'

/**
 * Plan 859 (R-02): the daily prep sheet of a restaurant — one per business and day, made from the par levels, ticked
 * by members with who and when. Server-only collection `dailyPrepSheets`, written only by `server/routes/daily-prep.js`.
 * No money field.
 */
export const DAILY_PREP_LINES_MAX = 300
export const DAILY_PREP_DAYS_AHEAD_MAX = 7
export const DAILY_PREP_CARRY_DAYS = 7

const daySchema = z.string().refine(isPrepDay, { message: 'a real day YYYY-MM-DD' })
const uniqueKeys = (lines: { key: string }[]): boolean => new Set(lines.map((l) => l.key)).size === lines.length

/** The make formula: par minus the shelf amount, rounded UP to whole batches (no batch = not rounded); 3 decimals. */
export function dailyPrepMake(par: number, onHand: number | undefined, batch: number | undefined): number {
  const need = Math.max(0, par - (onHand ?? 0))
  if (need <= 0) return 0
  const made = typeof batch === 'number' && batch > 0 ? Math.ceil(Math.round((need / batch) * 1e9) / 1e9) * batch : need
  return Math.round(made * 1000) / 1000
}

/** A line as the app sends it: the server owns `onHand`, `make`, `done`, `carriedFrom`, `changedFrom`. */
export const dailyPrepLineInputSchema = z.strictObject({
  recipeId: z.string().min(1).max(80),
  name: z.string().max(120),
  /** '' = general. */
  station: z.string().max(60),
  unit: z.string().max(20),
  par: z.number().min(0).max(1_000_000),
  batch: z.number().gt(0).max(1_000_000).optional()
})

export const dailyPrepLineSchema = z.strictObject({
  /** `<recipeId>|<unit>|<station>`: the merge key on update. */
  key: z.string().min(1).max(160),
  recipeId: z.string().min(1).max(80),
  name: z.string().max(120),
  station: z.string().max(60),
  unit: z.string().max(20),
  par: z.number().min(0).max(1_000_000),
  batch: z.number().gt(0).max(1_000_000).optional(),
  onHand: z.number().min(0).max(1_000_000).optional(),
  make: z.number().min(0).max(100_000_000),
  carriedFrom: daySchema.optional(),
  changedFrom: z.number().optional(),
  done: prepSheetDoneSchema.optional()
})

export const dailyPrepSheetSchema = z.strictObject({
  ...baseDocShape,
  sheetDate: daySchema,
  savedAt: z.number(),
  savedBy: z.string().min(1).max(80),
  savedByName: z.string().max(120),
  lines: z.array(dailyPrepLineSchema).max(DAILY_PREP_LINES_MAX).refine(uniqueKeys, { message: 'line keys must be unique' })
})
export type DailyPrepSheet = z.infer<typeof dailyPrepSheetSchema>
export type DailyPrepLine = z.infer<typeof dailyPrepLineSchema>
export type DailyPrepLineInput = z.infer<typeof dailyPrepLineInputSchema>

/** Body of `PUT /api/v1/daily-prep/:date`. */
export const dailyPrepSaveInputSchema = z.strictObject({
  lines: z.array(dailyPrepLineInputSchema).max(DAILY_PREP_LINES_MAX)
})
export type DailyPrepSaveInput = z.infer<typeof dailyPrepSaveInputSchema>

/** Body of `PUT /api/v1/daily-prep/:id/lines/on-hand`. */
export const dailyPrepOnHandInputSchema = z.strictObject({
  key: z.string().min(1).max(160),
  onHand: z.number().min(0).max(1_000_000).nullable()
})
export type DailyPrepOnHandInput = z.infer<typeof dailyPrepOnHandInputSchema>

/** Body of `PUT /api/v1/daily-prep/:id/lines/done`. */
export const dailyPrepTickInputSchema = z.strictObject({
  key: z.string().min(1).max(160),
  done: z.boolean()
})
export type DailyPrepTickInput = z.infer<typeof dailyPrepTickInputSchema>

/** The answer of a save: the sheet plus what the merge did. */
export type DailyPrepSaveResult = DailyPrepSheet & { changed: number; removed: number; added: number }
