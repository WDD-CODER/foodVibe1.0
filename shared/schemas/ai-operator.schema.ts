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

// Plan 1008: what the assistant may propose to write, and the arguments of its two propose tools.

export const OPERATOR_WRITE_TYPES = ['suppliers', 'clients'] as const;

const textValue = (max: number) => z.string().trim().min(1).max(max);
const supplierEmailValue = textValue(200).regex(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/);
const clientPhoneValue = z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/);

const supplierWriteShape = {
  nameHebrew: textValue(200),
  contactPerson: textValue(100).optional(),
  phone: textValue(30).optional(),
  phone2: textValue(30).optional(),
  email: supplierEmailValue.optional(),
};

const clientWriteShape = {
  name: textValue(200),
  phone: clientPhoneValue,
  email: textValue(200).optional(),
  notes: textValue(500).optional(),
};

export const OPERATOR_CREATE_FIELDS = {
  suppliers: z.strictObject(supplierWriteShape),
  clients: z.strictObject(clientWriteShape),
};

const hasAField = (fields: object) => Object.keys(fields).length > 0;

export const OPERATOR_UPDATE_FIELDS = {
  suppliers: z.strictObject(supplierWriteShape).partial().refine(hasAField, { message: 'at least one field' }),
  clients: z.strictObject(clientWriteShape).partial().refine(hasAField, { message: 'at least one field' }),
};

export const proposeCreateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  fields: z.record(z.string(), z.unknown()),
});

export const proposeUpdateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: z.string().min(1).max(64),
  fields: z.record(z.string(), z.unknown()),
});
