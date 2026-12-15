import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/**
 * Plan 848 (C-07): a live prep sheet — one saved snapshot of an event's prep lines (station grouping) that members
 * tick off with who and when. Server-only collection `prepSheets`, written only by `server/routes/prep-sheets.js`.
 * No money field.
 */
export const PREP_SHEET_LINES_MAX = 400
export const PREP_SHEET_RANGE_DAYS_MAX = 62
export const PREP_SHEET_LIST_MAX = 100
export const PREP_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** True for a real calendar day written `YYYY-MM-DD` (not 2026-02-30). */
export function isPrepDay(value: unknown): value is string {
  if (typeof value !== 'string' || !PREP_DAY_PATTERN.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** The calendar day in Asia/Jerusalem as `YYYY-MM-DD`. */
export function israelDayOf(nowMs: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs))
}

/** The day `n` days after (before, when negative) `day`. */
export function shiftPrepDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Whole days from `from` to `to` (0 when equal, negative when `to` is earlier). */
export function prepDaysBetween(from: string, to: string): number {
  const ms = (day: string): number => {
    const [y, m, d] = day.split('-').map(Number)
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((ms(to) - ms(from)) / 86_400_000)
}

const daySchema = z.string().refine(isPrepDay, { message: 'a real day YYYY-MM-DD' })

/** Who ticked a line and when; absent = not done. */
export const prepSheetDoneSchema = z.strictObject({
  by: z.string().min(1).max(80),
  byName: z.string().max(120),
  at: z.number()
})

/** A line as the app sends it: the server owns `done` and `changedFrom`. */
export const prepSheetLineInputSchema = z.strictObject({
  /** `<prepId>|<unit>|<station>`: the merge key on update. */
  key: z.string().min(1).max(160),
  name: z.string().max(120),
  qty: z.number().min(0).max(1_000_000),
  unit: z.string().max(20),
  /** '' = general. */
  station: z.string().max(60),
  category: z.string().max(60),
  forDishes: z.array(z.string().max(60)).max(8),
  /** Only for a linked sub-recipe line (opens in Cook View). */
  recipeId: z.string().min(1).max(80).optional(),
  note: z.string().max(200).optional()
})

export const prepSheetLineSchema = z.strictObject({
  ...prepSheetLineInputSchema.shape,
  /** The older quantity, when a later update changed it. */
  changedFrom: z.number().optional(),
  done: prepSheetDoneSchema.optional()
})

const uniqueKeys = (lines: { key: string }[]): boolean => new Set(lines.map((l) => l.key)).size === lines.length

export const prepSheetSchema = z.strictObject({
  ...baseDocShape,
  eventId: z.string().min(1).max(80),
  eventName: z.string().max(120),
  eventDate: daySchema,
  /** The event's `updatedAt` when the sheet was saved. */
  eventUpdatedAt: z.number(),
  guests: z.number().int().min(0).max(100_000).optional(),
  savedAt: z.number(),
  savedBy: z.string().min(1).max(80),
  savedByName: z.string().max(120),
  lines: z
    .array(prepSheetLineSchema)
    .max(PREP_SHEET_LINES_MAX)
    .refine(uniqueKeys, { message: 'line keys must be unique' })
})
export type PrepSheet = z.infer<typeof prepSheetSchema>
export type PrepSheetLine = z.infer<typeof prepSheetLineSchema>
export type PrepSheetDone = z.infer<typeof prepSheetDoneSchema>

/** Body of `PUT /api/v1/prep-sheets/event/:eventId`. */
export const prepSheetSaveInputSchema = z.strictObject({
  eventName: z.string().max(120),
  eventDate: daySchema,
  eventUpdatedAt: z.number(),
  guests: z.number().int().min(0).max(100_000).optional(),
  lines: z
    .array(prepSheetLineInputSchema)
    .max(PREP_SHEET_LINES_MAX)
    .refine(uniqueKeys, { message: 'line keys must be unique' })
})
export type PrepSheetSaveInput = z.infer<typeof prepSheetSaveInputSchema>
export type PrepSheetLineInput = z.infer<typeof prepSheetLineInputSchema>

/** Body of `PUT /api/v1/prep-sheets/:id/lines/done`. */
export const prepSheetTickInputSchema = z.strictObject({
  key: z.string().min(1).max(160),
  done: z.boolean()
})
export type PrepSheetTickInput = z.infer<typeof prepSheetTickInputSchema>

/** The answer of a save: the sheet plus what the merge did. */
export type PrepSheetSaveResult = PrepSheet & { changed: number; removed: number; added: number }
