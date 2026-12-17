import { z } from 'zod'
import { baseDocShape } from '../base.schema'

/**
 * Plan 662 (C-CONV, shape part): one chat with one guest. Server-only collection (no generic API). `liveKey` is
 * `'<channel>:<waId>'` while the status is not `closed` and is removed on close (unique, partial index).
 */
export const CONVERSATION_CHANNELS = ['sim', 'whatsapp', 'web_form'] as const
export const CONVERSATION_STATUSES = ['bot', 'human', 'closed'] as const
export const CONVERSATION_PENDING_KINDS = ['book', 'change', 'cancel'] as const
/** Plan 701: why the assistant did not answer a guest turn (shown to the staff, never to the guest). */
export const ASSISTANT_FAILURE_REASONS = ['busy', 'timeout', 'quota', 'other'] as const
export type AssistantFailureReason = (typeof ASSISTANT_FAILURE_REASONS)[number]
export type ConversationChannel = (typeof CONVERSATION_CHANNELS)[number]
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number]
export type ConversationPendingKind = (typeof CONVERSATION_PENDING_KINDS)[number]

export const conversationSchema = z.strictObject({
  ...baseDocShape,
  clientId: z.string().min(1),
  channel: z.enum(CONVERSATION_CHANNELS),
  waId: z.string().min(1).max(40),
  status: z.enum(CONVERSATION_STATUSES),
  assignedTo: z.string().min(1).optional(),
  heldAt: z.number().optional(), // when a member last took over or replied (plan 719)
  lastMessageAt: z.number(),
  lastInboundAt: z.number(),
  unread: z.number().int().min(0),
  requestId: z.string().min(1).optional(),
  bookingId: z.string().min(1).optional(),
  windowExpiresAt: z.number(),
  pending: z
    .strictObject({
      kind: z.enum(CONVERSATION_PENDING_KINDS),
      data: z.record(z.string(), z.unknown()),
      at: z.number()
    })
    .optional(),
  suggestion: z.string().max(4000).optional(),
  /** Plan 689: 1 when the last assistant turn had no content (a second one in a row hands over to a person). */
  lowTurns: z.literal(1).optional(),
  /** Plan 701: set when a guest turn failed and the chat went to a person; removed by the next completed turn. */
  assistantFailed: z.strictObject({ at: z.number(), reason: z.enum(ASSISTANT_FAILURE_REASONS) }).optional(),
  /** Plan 753 (R-26): the lease of the assistant run that works on this conversation now. `until` is
   *  when it stops counting; `waiting` are the guest messages that arrived meanwhile; `chain` counts follow-up runs. */
  run: z
    .strictObject({
      id: z.string().min(1),
      since: z.number(),
      until: z.number(),
      chain: z.number().int().min(0).max(10),
      waiting: z.array(z.string().min(1)).max(20)
    })
    .optional(),
  liveKey: z.string().min(1).optional(),
  test: z.literal(true).optional()
})
export type Conversation = z.infer<typeof conversationSchema>
