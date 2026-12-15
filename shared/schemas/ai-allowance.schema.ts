import { z } from 'zod'

/**
 * Plan 736 — every user's lifetime AI allowance. A user with no `aiAllowance` field has this many AI requests;
 * a user with no `aiCallsUsed` has used none. The server and the browser both read these numbers.
 */
export const AI_DEFAULT_ALLOWANCE = 100
/** The highest allowance a platform admin can give one user. */
export const AI_ALLOWANCE_MAX = 100000

/** Plan 796: calls per Israel calendar month for a business with no `aiMonthlyCalls` of its own. */
export const AI_BUSINESS_DEFAULT_MONTHLY_CALLS = 300

/** Plan 803: the highest monthly invoice-scan number a platform admin can give one business (no number = unlimited). */
export const AI_SCAN_ALLOWANCE_MAX = 1000000

/** Body of `PUT /api/v1/admin/users/:userId/ai-allowance` (platform admin only). */
export const aiAllowanceUpdateSchema = z.object({
  aiAllowance: z.number().int().min(0).max(AI_ALLOWANCE_MAX)
}).strict()

export type AiAllowanceUpdate = z.infer<typeof aiAllowanceUpdateSchema>

/** Plan 808: body of `PUT /api/v1/admin/users/:userId/image-ai` (platform admin only): paid AI pictures on or off for one user. */
export const imageAiUpdateSchema = z.object({
  imageAiEnabled: z.boolean()
}).strict()

export type ImageAiUpdate = z.infer<typeof imageAiUpdateSchema>
