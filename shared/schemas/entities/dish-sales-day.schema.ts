import { z } from 'zod'
import { baseDocShape } from '../base.schema'
import { MONTH_KEY_PATTERN } from './dish-sales-month.schema'

/** Plan 864: one document per business and date: the dishes sold that day (typed or imported from a POS file). Server-only, money data. */
export const DATE_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
export const SALES_DAY_ROWS_MAX = 300

/** Two decimals at most: a half portion sells 0.5. */
const twoDecimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6

export const dishSalesDayRowSchema = z.strictObject({
  menuDishId: z.string().min(1),
  nameSnapshot: z.string().max(200),
  sold: z.number().min(0).max(1_000_000).refine(twoDecimals, 'at most 2 decimals'),
  netSales: z.number().min(0).max(1_000_000_000).optional(),
  source: z.enum(['typed', 'import'])
})

export const dishSalesDaySchema = z
  .strictObject({
    ...baseDocShape,
    date: z.string().regex(DATE_KEY_PATTERN),
    month: z.string().regex(MONTH_KEY_PATTERN),
    rows: z.array(dishSalesDayRowSchema).max(SALES_DAY_ROWS_MAX),
    /** Plan 885: the file the day's last import came from. */
    sourceFileId: z.string().max(64).optional()
  })
  .superRefine((day, ctx) => {
    if (day.date.slice(0, 7) !== day.month) ctx.addIssue({ code: 'custom', path: ['month'], message: 'month must match the date' })
    if (new Set(day.rows.map(r => r.menuDishId)).size !== day.rows.length) ctx.addIssue({ code: 'custom', path: ['rows'], message: 'a dish repeats' })
  })
export type DishSalesDay = z.infer<typeof dishSalesDaySchema>

/** The body of POST /api/v1/sales-days/import (input rows carry no name or source: the server stamps them). */
export const SALES_IMPORT_DAYS_MAX = 31
export const dishSalesImportInputSchema = z.strictObject({
  sourceFileId: z.string().max(64).optional(),
  days: z
    .array(
      z.strictObject({
        date: z.string().regex(DATE_KEY_PATTERN),
        rows: z
          .array(
            z.strictObject({
              menuDishId: z.string().min(1),
              sold: z.number().min(0).max(1_000_000).refine(twoDecimals, 'at most 2 decimals'),
              netSales: z.number().min(0).max(1_000_000_000).optional()
            })
          )
          .max(SALES_DAY_ROWS_MAX)
      })
    )
    .min(1)
    .max(SALES_IMPORT_DAYS_MAX)
})
