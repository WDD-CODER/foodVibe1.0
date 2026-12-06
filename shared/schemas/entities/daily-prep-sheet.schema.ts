import { z } from 'zod'
import { baseDocShape } from '../base.schema'
import { isPrepDay } from './prep-sheet.schema'

/**
 * Plan 859 (R-02): the daily prep sheet of a restaurant — one per business and day, built from the par levels
 * (plan 858) minus what is on the shelf, grouped by station, ticked with who and when. Server-only collection
 * `dailyPrepSheets`, written only by `server/routes/daily-prep.js`. No money field.
 */
export const DAILY_PREP_LINES_MAX = 300
/** A day can be created for today and up to this many days ahead (Israel calendar). */
export const DAILY_PREP_DAYS_AHEAD_MAX = 7
/** Carry-over looks this many days back for the newest earlier sheet. */
export const DAILY_PREP_CARRY_DAYS = 7

const daySchema = z.string().refine(isPrepDay, { message: 'a real day YYYY-MM-DD' })
const qtySchema = z.number().min(0).max(1_000_000)

/** Who ticked a line and when; absent = not done. Same shape as plan 848's tick. */
export const dailyPrepDoneSchema = z.strictObject({
  by: z.string().min(1).max(80),
  byName: z.string().max(120),
  at: z.number()
})

/** A line as the app sends it: the pars of the day. The server owns onHand, make, done and carriedFrom. */
export const dailyPrepLineInputSchema = z.strictObject({
  recipeId: z.string().min(1).max(80),
  name: z.string().max(120),
  /** '' = general. */
  station: z.string().max(60),
  unit: z.string().max(20),
  par: qtySchema,
  /** One batch of the prep (its yield), when set. */
  batch: z.number().gt(0).max(1_000_000).optional(),
  note: z.string().max(200).optional()
})

export const dailyPrepLineSchema = z.strictObject({
  ...dailyPrepLineInputSchema.shape,
  /** `<recipeId>|<unit>|<station>`: the merge key on update. */
  key: z.string().min(1).max(160),
  onHand: qtySchema.optional(),
  /** Set by the server: par minus on hand, rounded up to a whole batch. */
  make: qtySchema,
  /** The day of the sheet this unfinished line came from. */
  carriedFrom: daySchema.optional(),
  /** The older `make`, when a later refresh changed it. */
  changedFrom: z.number().optional(),
  done: dailyPrepDoneSchema.optional()
})

const uniqueKeys = (lines: { key: string }[]): boolean => new Set(lines.map((l) => l.key)).size === lines.length

export const dailyPrepSheetSchema = z.strictObject({
  ...baseDocShape,
  sheetDate: daySchema,
  savedAt: z.number(),
  savedBy: z.string().min(1).max(80),
  savedByName: z.string().max(120),
  lines: z
    .array(dailyPrepLineSchema)
    .max(DAILY_PREP_LINES_MAX)
    .refine(uniqueKeys, { message: 'line keys must be unique' })
})
export type DailyPrepSheet = z.infer<typeof dailyPrepSheetSchema>
export type DailyPrepLine = z.infer<typeof dailyPrepLineSchema>
export type DailyPrepDone = z.infer<typeof dailyPrepDoneSchema>
export type DailyPrepLineInput = z.infer<typeof dailyPrepLineInputSchema>

/** Body of `PUT /api/v1/daily-prep/:date`. */
export const dailyPrepSaveInputSchema = z.strictObject({
  lines: z.array(dailyPrepLineInputSchema).max(DAILY_PREP_LINES_MAX)
})
export type DailyPrepSaveInput = z.infer<typeof dailyPrepSaveInputSchema>

/** Body of `PUT /api/v1/daily-prep/:id/lines/on-hand`; null clears the shelf amount. */
export const dailyPrepOnHandInputSchema = z.strictObject({
  key: z.string().min(1).max(160),
  onHand: qtySchema.nullable()
})
export type DailyPrepOnHandInput = z.infer<typeof dailyPrepOnHandInputSchema>

/** Body of `PUT /api/v1/daily-prep/:id/lines/done`. */
export const dailyPrepTickInputSchema = z.strictObject({
  key: z.string().min(1).max(160),
  done: z.boolean()
})
export type DailyPrepTickInput = z.infer<typeof dailyPrepTickInputSchema>

/** The line key: one line per prep, unit and station. */
export function dailyPrepKey(line: { recipeId: string; unit: string; station: string }): string {
  return `${line.recipeId}|${line.unit}|${line.station}`.slice(0, 160)
}

/**
 * The make formula (one rule, server and app): need = max(0, par − onHand); with a batch, rounded UP to whole
 * batches; rounded to 3 decimals. par 0 or need 0 gives 0.
 */
export function dailyPrepMake(par: number, onHand?: number | null, batch?: number | null): number {
  const need = Math.max(0, par - (onHand ?? 0))
  if (!(need > 0)) return 0
  let make = need
  if (typeof batch === 'number' && batch > 0) {
    const batches = Math.ceil(Math.round((need / batch) * 1e9) / 1e9)
    make = batches * batch
  }
  return Math.round(make * 1000) / 1000
}

/** The answer of a save: the sheet plus what the merge did. */
export type DailyPrepSaveResult = DailyPrepSheet & { changed: number; removed: number; added: number }
