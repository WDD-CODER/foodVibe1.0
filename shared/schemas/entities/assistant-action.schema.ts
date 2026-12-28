import { z } from 'zod'

/**
 * Plan 1012: the assistant's action log. Server-only collection, written only by `server/operator/action-log.js`,
 * deleted by a TTL index 30 days after the row was made. A row holds the arguments of a proposal and the changed
 * values of the member's own business data, and never a message of the conversation.
 */
export const ASSISTANT_ACTION_ROWS = ['proposal', 'step', 'undo'] as const
export const ASSISTANT_ACTION_KINDS = ['create', 'update', 'trash', 'restore', 'special'] as const
export const ASSISTANT_ACTION_VALUES_MAX_CHARS = 8000

const valuesSchema = z
  .record(z.string(), z.json())
  .refine(values => JSON.stringify(values).length <= ASSISTANT_ACTION_VALUES_MAX_CHARS, { message: 'too long' })

export const assistantActionSchema = z.strictObject({
  _id: z.string().min(1),
  businessId: z.string().min(1),
  userId: z.string().min(1),
  row: z.enum(ASSISTANT_ACTION_ROWS),
  planId: z.string().max(64).optional(),
  proposalId: z.string().max(64).optional(),
  stepIndex: z.number().int().min(0).optional(),
  action: z.string().min(1).max(40),
  kind: z.enum(ASSISTANT_ACTION_KINDS),
  tool: z.string().max(40).optional(),
  type: z.string().max(40),
  targetId: z.string().max(64).optional(),
  label: z.string().max(200),
  args: valuesSchema.optional(),
  before: valuesSchema.optional(),
  after: valuesSchema.optional(),
  beforeAbsent: z.array(z.string()).max(40).optional(),
  status: z.number().nullable().optional(),
  /** `null` while a step runs. */
  ok: z.boolean().nullable().optional(),
  error: z.string().max(40).optional(),
  model: z.string().max(80).optional(),
  /** Empty until plan 1013. */
  skill: z.strictObject({ id: z.string(), version: z.number() }).optional(),
  requestId: z.string().max(80).optional(),
  /** The item's `updatedAt` before and after a step. */
  updatedAtBefore: z.number().optional(),
  updatedAtAfter: z.number().optional(),
  /** The step an undo card or an undo is about. */
  targetStepId: z.string().max(64).optional(),
  usedAt: z.number().optional(),
  undoneAt: z.number().optional(),
  undoneBy: z.string().max(64).optional(),
  startedAt: z.number().optional(),
  ms: z.number().min(0).optional(),
  createdAt: z.number(),
  expiresAt: z.date()
})
export type AssistantAction = z.infer<typeof assistantActionSchema>
