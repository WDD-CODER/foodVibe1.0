/** Plan 838: guests' dietary needs on an event, shared by client and server. Server-owned (events router, PUT /:id/dietary). */

import { z } from 'zod'

export const DIETARY_KINDS = ['allergy', 'vegetarian', 'vegan', 'kosher', 'other'] as const
export const DIETARY_NEEDS_MAX = 30

export const dietaryNeedSchema = z
  .strictObject({
    _id: z.string().min(1).max(60),
    kind: z.enum(DIETARY_KINDS),
    /** An allergy: the registered allergen key. */
    allergenKey: z.string().min(1).max(80).optional(),
    /** The shown name: the allergen's Hebrew name, the typed name, or the fixed word of the diet. */
    label: z.string().min(1).max(60),
    guests: z.number().int().min(1).max(100000),
    note: z.string().max(200).optional()
  })
  .refine(n => n.kind !== 'allergy' || !!n.allergenKey, { message: 'an allergy needs allergenKey', path: ['allergenKey'] })

export const dietaryNeedsSchema = z.array(dietaryNeedSchema).max(DIETARY_NEEDS_MAX)

export type DietaryKind = (typeof DIETARY_KINDS)[number]
export type DietaryNeed = z.infer<typeof dietaryNeedSchema>
