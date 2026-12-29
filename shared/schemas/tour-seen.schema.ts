import { z } from 'zod'

/** Plan 1031 — body of `POST /api/v1/auth/tours-seen`: the ids of the guided page tours the signed-in user has seen. */
export const tourSeenBodySchema = z.object({
  ids: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).min(1).max(20)
}).strict()

export type TourSeenBody = z.infer<typeof tourSeenBodySchema>
