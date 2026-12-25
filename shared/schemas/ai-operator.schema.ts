import { z } from 'zod';

// Plan 1006: the operator assistant's request and the arguments of its reading tools.

// Plan 1011: every type of the data API but the app's own bookkeeping, in the order of server/constants/collections.js.
export const OPERATOR_READ_TYPES = [
  'suppliers', 'products', 'recipes', 'dishes', 'equipment', 'venues', 'menuEvents', 'eventTemplates', 'menuDesigns',
  'productionUnits', 'taxonomyTerms', 'clients', 'frontDeskProfiles', 'knowledgeItems', 'requests', 'bookings',
  'invoices', 'diagnoses', 'stockCounts', 'menuDishes', 'dishSalesMonths', 'dishSalesAliases', 'purchaseOrders',
  'goodsReceipts', 'stockMovements', 'wasteEntries', 'floorPlans', 'waitlistEntries', 'stockAreas', 'menuImports',
] as const;

export const OPERATOR_MAX_MESSAGES = 40;
export const OPERATOR_TEXT_MAX = 4000;
export const OPERATOR_TOOL_ROUNDS = 6;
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

// Plan 1011: the types the assistant may propose to change. Which change each type has is `server/operator/actions.json`.
export const OPERATOR_WRITE_TYPES = [
  'products', 'recipes', 'dishes', 'suppliers', 'purchaseOrders', 'stockAreas', 'menuEvents', 'venues', 'equipment',
  'clients', 'eventTemplates', 'taxonomyTerms',
] as const;

export const OPERATOR_PROPOSAL_KINDS = ['create', 'update', 'trash', 'restore', 'special'] as const;
export const OPERATOR_PROPOSAL_MAX_FIELDS = 40;
export const OPERATOR_PLAN_MAX_STEPS = 20;
export const OPERATOR_LABEL_MAX = 200;
export const OPERATOR_ACTION_LABEL_MAX = 60;
export const OPERATOR_LINKS_MAX = 3;

// Plan 1014: how the card draws a field. The weekday list is kept equal to the registry by a server test.
export const OPERATOR_WEEKDAY_PATHS = ['deliveryDays'] as const;
export const OPERATOR_FIELD_UNITS = { leadTimeDays: 'days', minOrderMov: 'money', guestCount: 'guests' } as const;
/** A number whose unit is another field of the same step: the two make one row. */
export const OPERATOR_UNIT_PAIRS = { quantity: 'unit' } as const;

/** Limits of one value of a proposal: each string, the whole value as JSON, and the levels of lists and rows. */
export const OPERATOR_VALUE_MAX = 2000;
export const OPERATOR_VALUE_JSON_MAX = 8000;
export const OPERATOR_VALUE_DEPTH_MAX = 5;

function valueFits(value: unknown, depth = 0): boolean {
  if (typeof value === 'string') return value.length <= OPERATOR_VALUE_MAX;
  if (value === null || typeof value !== 'object') return true;
  return depth < OPERATOR_VALUE_DEPTH_MAX && Object.values(value).every(inner => valueFits(inner, depth + 1));
}

export const operatorValueSchema = z.json().refine(
  value => valueFits(value) && JSON.stringify(value).length <= OPERATOR_VALUE_JSON_MAX,
  { message: 'the value is too long or too deep' },
);

const proposalValuesSchema = z.record(z.string().min(1).max(40), operatorValueSchema);
const operatorIdSchema = z.string().min(8).max(64);
const targetIdSchema = z.string().min(1).max(64);

// Plan 1007: the proposal of a change, the turn answer and the confirm step. Plan 1011: values are JSON, and a turn may
// prepare several changes (a plan).

export const operatorProposalSchema = z.strictObject({
  id: operatorIdSchema,
  /** The id of the row of `server/operator/actions.json`. */
  action: z.string().min(1).max(40),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.enum(OPERATOR_READ_TYPES),
  targetId: targetIdSchema.optional(),
  label: z.string().max(OPERATOR_LABEL_MAX),
  fields: proposalValuesSchema,
  before: proposalValuesSchema.optional(),
  baseUpdatedAt: z.number().optional(),
  /** Plan 1012: what an undo card takes back. */
  undoOf: z.strictObject({
    kind: z.enum(OPERATOR_PROPOSAL_KINDS),
    type: z.enum(OPERATOR_READ_TYPES),
    label: z.string().max(OPERATOR_LABEL_MAX),
  }).optional(),
  /** Plan 1014, display only: path (`before.path` for the old value) → the linked item's name. */
  names: z.record(z.string().min(1).max(47), z.string().max(OPERATOR_LABEL_MAX)).optional(),
  /** Plan 1014, display only: the Hebrew label of a special action. */
  actionLabel: z.string().max(OPERATOR_ACTION_LABEL_MAX).optional(),
}).refine(({ kind, fields }) => {
  const count = Object.keys(fields ?? {}).length;
  if (kind === 'create' || kind === 'update') return count >= 1 && count <= OPERATOR_PROPOSAL_MAX_FIELDS;
  return kind === 'special' ? count <= OPERATOR_PROPOSAL_MAX_FIELDS : count === 0;
}, {
  message: 'a create or update has 1 to 40 fields, a trash or restore none, a special action at most 40',
  path: ['fields'],
}).refine(({ kind, targetId }) => kind === 'special' || (kind === 'create') === (targetId === undefined), {
  message: 'a create has no targetId; an update, trash or restore has one',
  path: ['targetId'],
});

export const operatorPlanSchema = z.strictObject({
  planId: operatorIdSchema,
  steps: z.array(operatorProposalSchema).min(1).max(OPERATOR_PLAN_MAX_STEPS),
}).refine(({ steps }) => new Set(steps.map(step => step.id)).size === steps.length, {
  message: 'each step has its own id',
  path: ['steps'],
});

export const operatorTurnResponseSchema = z.strictObject({
  reply: z.string(),
  steps: z.array(z.strictObject({ tool: z.string(), ok: z.boolean(), count: z.number() })),
  model: z.string(),
  plan: operatorPlanSchema.optional(),
  /** Only when the plan has one step. */
  proposal: operatorProposalSchema.optional(),
  /** Plan 1012: the card that takes the member's last change back; never together with a plan. */
  undo: operatorProposalSchema.optional(),
  /** Plan 1014: where the member does by hand what an action that is off may not. */
  links: z.array(z.strictObject({
    label: z.string().min(1).max(OPERATOR_ACTION_LABEL_MAX),
    page: z.string().regex(/^\/[a-z0-9/-]*$/).max(100),
  })).max(OPERATOR_LINKS_MAX).optional(),
});

export const operatorUndoRequestSchema = z.strictObject({ proposal: operatorProposalSchema });

export const operatorUndoResponseSchema = z.strictObject({
  ok: z.literal(true),
  undone: z.strictObject({
    kind: z.enum(OPERATOR_PROPOSAL_KINDS),
    type: z.enum(OPERATOR_READ_TYPES),
    targetId: z.string(),
    label: z.string(),
  }),
});

export const OPERATOR_CONFIRM_ERRORS = [
  'module_off', 'forbidden', 'not_found', 'changed_since', 'already_exists', 'invalid', 'unavailable',
  'action_off', 'money_forbidden', 'missing_fields', 'unknown_key', 'unknown_link', 'already_used', 'in_use',
  'not_restorable', 'conflict',
] as const;

/** Plan 1012: what `/undo` may answer. The two codes of its own never come from `/confirm`. */
export const OPERATOR_UNDO_ERRORS = [...OPERATOR_CONFIRM_ERRORS, 'nothing_to_undo', 'cannot_undo'] as const;

export const operatorConfirmRequestSchema = z.union([
  z.strictObject({ plan: operatorPlanSchema }),
  z.strictObject({ proposal: operatorProposalSchema }),
]);

/** What the confirm step did for one step of the plan. */
const operatorDoneStepSchema = z.strictObject({
  id: operatorIdSchema,
  action: z.string(),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.enum(OPERATOR_READ_TYPES),
  targetId: z.string().optional(),
  label: z.string(),
});

export const operatorConfirmResponseSchema = z.strictObject({
  ok: z.literal(true),
  planId: operatorIdSchema,
  steps: z.array(operatorDoneStepSchema),
  /** Plan 1014: the card that takes the last step back; only when the page asked for it. */
  undo: operatorProposalSchema.optional(),
});

export const operatorConfirmFailureSchema = z.strictObject({
  error: z.enum(OPERATOR_CONFIRM_ERRORS),
  failedStep: z.number().int().min(0).optional(),
  /** The steps before the failed one: they stay saved. */
  done: z.array(operatorDoneStepSchema).optional(),
  undo: operatorProposalSchema.optional(),
});

export type OperatorProposal = z.infer<typeof operatorProposalSchema>;
export type OperatorPlan = z.infer<typeof operatorPlanSchema>;
export type OperatorTurnResponse = z.infer<typeof operatorTurnResponseSchema>;
export type OperatorConfirmResponse = z.infer<typeof operatorConfirmResponseSchema>;
export type OperatorUndoResponse = z.infer<typeof operatorUndoResponseSchema>;
export type OperatorConfirmError = (typeof OPERATOR_CONFIRM_ERRORS)[number];

// Plan 1011: the arguments of the four propose tools. `fields` is a JSON text (Gemini has no free-form object type) or
// an object.

const proposedFieldsSchema = z.union([z.string().max(OPERATOR_VALUE_JSON_MAX), z.record(z.string(), z.unknown())]);

export const proposeCreateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  fields: proposedFieldsSchema,
});

export const proposeUpdateArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: targetIdSchema,
  fields: proposedFieldsSchema,
});

export const proposeTrashArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_WRITE_TYPES),
  id: targetIdSchema,
});

export const proposeRestoreArgsSchema = proposeTrashArgsSchema;
