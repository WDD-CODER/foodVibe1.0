import { z } from 'zod';

// Plan 1006: the operator assistant's request and the arguments of its reading tools.

// Plan 1011: every type of the data API except the app's own bookkeeping.
export const OPERATOR_READ_TYPES = [
  'suppliers', 'products', 'recipes', 'dishes', 'equipment', 'venues', 'menuEvents', 'eventTemplates', 'menuDesigns',
  'productionUnits', 'taxonomyTerms', 'clients', 'frontDeskProfiles', 'knowledgeItems', 'requests', 'bookings',
  'invoices', 'diagnoses', 'stockCounts', 'menuDishes', 'dishSalesMonths', 'dishSalesAliases', 'purchaseOrders',
  'goodsReceipts', 'stockMovements', 'wasteEntries', 'floorPlans', 'waitlistEntries', 'stockAreas', 'menuImports',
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

// Plan 1007: the proposal of a change, the turn answer and the confirm step. Plan 1011: JSON values and plans.

export const OPERATOR_PROPOSAL_KINDS = ['create', 'update', 'trash', 'restore', 'special'] as const;
export const OPERATOR_PROPOSAL_MAX_FIELDS = 40;
export const OPERATOR_PLAN_MAX_STEPS = 20;
export const OPERATOR_STRING_MAX = 2000;
export const OPERATOR_VALUE_JSON_MAX = 8000;
export const OPERATOR_VALUE_DEPTH_MAX = 5;

function isWithinLimits(value: unknown, depth: number): boolean {
  if (typeof value === 'string') return value.length <= OPERATOR_STRING_MAX;
  if (value === null || typeof value !== 'object') return true;
  if (depth >= OPERATOR_VALUE_DEPTH_MAX) return false;
  return Object.values(value).every(child => isWithinLimits(child, depth + 1));
}

export const operatorValueSchema = z.json().refine(
  value => isWithinLimits(value, 0) && JSON.stringify(value).length <= OPERATOR_VALUE_JSON_MAX,
  { message: 'the value is too big' },
);

const proposalValuesSchema = z.record(z.string().min(1).max(40), operatorValueSchema);

export const operatorProposalSchema = z.strictObject({
  id: z.string().min(8).max(64),
  action: z.string().min(1).max(40),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.enum(OPERATOR_READ_TYPES),
  targetId: z.string().min(1).max(64).optional(),
  label: z.string().max(200),
  fields: proposalValuesSchema,
  before: proposalValuesSchema.optional(),
  baseUpdatedAt: z.number().optional(),
}).refine(proposal => {
  const count = Object.keys(proposal.fields ?? {}).length;
  if (proposal.kind === 'create' || proposal.kind === 'update') {
    return count >= 1 && count <= OPERATOR_PROPOSAL_MAX_FIELDS;
  }
  return proposal.kind === 'special' || count === 0;
}, {
  message: 'a create or update has 1 to 40 fields, a trash or restore has none',
  path: ['fields'],
}).refine(proposal => {
  if (proposal.kind === 'special') return true;
  return (proposal.kind === 'create') === (proposal.targetId === undefined);
}, {
  message: 'an update, trash or restore has a targetId and a create has none',
  path: ['targetId'],
});

export const operatorPlanSchema = z.strictObject({
  planId: z.string().min(8).max(64),
  steps: z.array(operatorProposalSchema).min(1).max(OPERATOR_PLAN_MAX_STEPS),
}).refine(plan => new Set((plan.steps ?? []).map(step => step.id)).size === (plan.steps ?? []).length, {
  message: 'step ids are unique',
  path: ['steps'],
});

export const operatorTurnResponseSchema = z.strictObject({
  reply: z.string(),
  steps: z.array(z.strictObject({ tool: z.string(), ok: z.boolean(), count: z.number() })),
  model: z.string(),
  plan: operatorPlanSchema.optional(),
  proposal: operatorProposalSchema.optional(),
});

export const OPERATOR_CONFIRM_ERRORS = [
  'module_off', 'forbidden', 'not_found', 'changed_since', 'already_exists', 'invalid', 'unavailable',
  'action_off', 'money_forbidden', 'missing_fields', 'unknown_key', 'unknown_link', 'already_used', 'in_use',
  'not_restorable', 'conflict',
] as const;

export const operatorConfirmRequestSchema = z.union([
  z.strictObject({ plan: operatorPlanSchema }),
  z.strictObject({ proposal: operatorProposalSchema }),
]);

const confirmedStepSchema = z.strictObject({
  id: z.string(),
  action: z.string(),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.enum(OPERATOR_READ_TYPES),
  targetId: z.string().optional(),
  label: z.string(),
});

export const operatorConfirmResponseSchema = z.strictObject({
  ok: z.literal(true),
  planId: z.string(),
  steps: z.array(confirmedStepSchema),
});

export const operatorConfirmFailureSchema = z.strictObject({
  error: z.enum(OPERATOR_CONFIRM_ERRORS),
  failedStep: z.number().int().min(0).optional(),
  done: z.array(confirmedStepSchema).optional(),
});

export type OperatorProposal = z.infer<typeof operatorProposalSchema>;
export type OperatorPlan = z.infer<typeof operatorPlanSchema>;
export type OperatorTurnResponse = z.infer<typeof operatorTurnResponseSchema>;
export type OperatorConfirmResponse = z.infer<typeof operatorConfirmResponseSchema>;
export type OperatorConfirmError = (typeof OPERATOR_CONFIRM_ERRORS)[number];

// Plan 1008 / 1011: what the assistant may propose to write, and the arguments of its propose tools.

export const OPERATOR_WRITE_TYPES = [
  'products', 'recipes', 'dishes', 'suppliers', 'purchaseOrders', 'stockAreas', 'menuEvents', 'venues', 'equipment',
  'clients', 'eventTemplates', 'taxonomyTerms',
] as const;

/** The model sends the values as a JSON text; an object is accepted too. */
const fieldsArgSchema = z.union([z.string().max(OPERATOR_VALUE_JSON_MAX), z.record(z.string(), z.unknown())]);

export const proposeCreateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  fields: fieldsArgSchema,
});

export const proposeUpdateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: z.string().min(1).max(64),
  fields: fieldsArgSchema,
});

export const proposeTrashArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: z.string().min(1).max(64),
});

export const proposeRestoreArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: z.string().min(1).max(64),
});
