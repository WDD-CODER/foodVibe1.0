import { z } from 'zod';

// Plan 1006: the operator assistant's request and the arguments of its reading tools.

export const OPERATOR_READ_TYPES = [
  'products', 'recipes', 'dishes', 'suppliers', 'equipment', 'venues', 'clients', 'menuEvents',
] as const;

export const OPERATOR_MAX_MESSAGES = 40;
export const OPERATOR_TEXT_MAX = 4000;
export const OPERATOR_TOOL_ROUNDS = 4;
export const OPERATOR_RESULT_MAX_CHARS = 6000;
export const OPERATOR_FIND_MAX = 20;

export const operatorTurnRequestSchema = z.strictObject({
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(OPERATOR_TEXT_MAX) }))
    .min(1)
    .max(OPERATOR_MAX_MESSAGES),
  model: z.string().max(80).optional(),
}).refine(request => request.messages[request.messages.length - 1]?.role === 'user', {
  message: 'the last message must be from the user',
  path: ['messages'],
});

export const findItemsArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_READ_TYPES),
  text: z.string().max(80).optional(),
  limit: z.number().int().min(1).max(OPERATOR_FIND_MAX).optional(),
});

export const getItemArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_READ_TYPES),
  id: z.string().min(1).max(64),
});

export const countItemsArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_READ_TYPES),
});

// Plan 1007: the proposal of a change, the turn answer and the confirm step (the server side is plan 1008).

export const OPERATOR_PROPOSAL_ACTIONS = ['create', 'update'] as const;
export const OPERATOR_PROPOSAL_MAX_FIELDS = 12;
export const OPERATOR_VALUE_MAX = 500;

const proposalValuesSchema = z.record(z.string().min(1).max(40), z.string().max(OPERATOR_VALUE_MAX));

export const operatorProposalSchema = z.strictObject({
  action: z.enum(OPERATOR_PROPOSAL_ACTIONS),
  type: z.enum(OPERATOR_READ_TYPES),
  id: z.string().min(1).max(64).optional(),
  label: z.string().max(200),
  fields: proposalValuesSchema,
  before: proposalValuesSchema.optional(),
  baseUpdatedAt: z.number().optional(),
}).refine(proposal => {
  const count = Object.keys(proposal.fields ?? {}).length;
  return count >= 1 && count <= OPERATOR_PROPOSAL_MAX_FIELDS;
}, {
  message: 'a proposal has 1 to 12 fields',
  path: ['fields'],
}).refine(proposal => (proposal.action === 'update') === (proposal.id !== undefined), {
  message: 'an update has an id and a create has none',
  path: ['id'],
});

export const operatorTurnResponseSchema = z.strictObject({
  reply: z.string(),
  steps: z.array(z.strictObject({ tool: z.string(), ok: z.boolean(), count: z.number() })),
  model: z.string(),
  proposal: operatorProposalSchema.optional(),
});

export const OPERATOR_CONFIRM_ERRORS = [
  'module_off', 'forbidden', 'not_found', 'changed_since', 'already_exists', 'invalid', 'unavailable',
] as const;

export const operatorConfirmRequestSchema = z.strictObject({
  proposal: operatorProposalSchema,
});

export const operatorConfirmResponseSchema = z.strictObject({
  ok: z.literal(true),
  action: z.enum(OPERATOR_PROPOSAL_ACTIONS),
  type: z.enum(OPERATOR_READ_TYPES),
  id: z.string(),
  label: z.string(),
});

export type OperatorProposal = z.infer<typeof operatorProposalSchema>;
export type OperatorTurnResponse = z.infer<typeof operatorTurnResponseSchema>;
export type OperatorConfirmResponse = z.infer<typeof operatorConfirmResponseSchema>;
export type OperatorConfirmError = (typeof OPERATOR_CONFIRM_ERRORS)[number];
