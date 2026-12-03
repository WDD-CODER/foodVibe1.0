import { z } from 'zod'
import { BUSINESS_KINDS, MODULE_KEYS } from './modules-pure'

export * from './modules-pure'

export const modulesFieldSchema = z
  .array(z.enum(MODULE_KEYS))
  .max(MODULE_KEYS.length)
  .refine(list => new Set(list).size === list.length, { message: 'modules must not repeat' })

/** Plan 798: one of the four business types. */
export const businessKindSchema = z.enum(BUSINESS_KINDS)

export const platformHistoryRowSchema = z.strictObject({
  at: z.number(),
  by: z.string().min(1),
  byName: z.string().max(80),
  reason: z.string().min(3).max(200),
  changed: z.array(z.string().max(40)).max(10),
  changes: z
    .array(z.strictObject({ field: z.string().max(40), from: z.string().max(200), to: z.string().max(200) }))
    .max(10)
    .optional()
})
export type PlatformHistoryRow = z.infer<typeof platformHistoryRowSchema>

/** Body of the platform admin's write (plan 616). */
export const platformUpdateSchema = z
  .strictObject({
    modules: modulesFieldSchema.optional(),
    aiMonthlyTokenCap: z.number().int().min(0).nullable().optional(),
    aiMonthlyCalls: z.number().int().min(0).max(100000).nullable().optional(),
    aiPrivate: z.boolean().optional(),
    /** Plan 764 (D15): leaves the "Powered by FoodVibe" line off the business's menus. */
    hidePoweredBy: z.boolean().optional(),
    /** Plan 798: the business type; stored only, never changes `modules`. */
    businessKind: businessKindSchema.optional(),
    reason: z.string().trim().min(3).max(200)
  })
  .refine(body => [body.modules, body.aiMonthlyTokenCap, body.aiMonthlyCalls, body.aiPrivate, body.hidePoweredBy, body.businessKind].some(value => value !== undefined), {
    message: 'at least one of modules, aiMonthlyTokenCap, aiMonthlyCalls, aiPrivate, hidePoweredBy, businessKind'
  })
export type PlatformUpdate = z.infer<typeof platformUpdateSchema>
