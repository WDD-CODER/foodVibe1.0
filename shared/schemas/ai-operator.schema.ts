import { z } from 'zod';

import { RECEIPT_IMAGE_MIME_TYPES } from './ai-receipt-photo.schema';

// Plan 1006: the operator assistant's request and the arguments of its reading tools.

// Plan 1011: every type of the data API but the app's own bookkeeping, in the order of server/constants/collections.js.
export const OPERATOR_READ_TYPES = [
  'suppliers', 'products', 'recipes', 'dishes', 'equipment', 'venues', 'menuEvents', 'eventTemplates', 'menuDesigns',
  'productionUnits', 'taxonomyTerms', 'clients', 'frontDeskProfiles', 'knowledgeItems', 'requests', 'bookings',
  'invoices', 'diagnoses', 'stockCounts', 'menuDishes', 'dishSalesMonths', 'dishSalesAliases', 'purchaseOrders',
  'goodsReceipts', 'stockMovements', 'wasteEntries', 'floorPlans', 'waitlistEntries', 'stockAreas', 'menuImports',
] as const;

/** Plan 1017: a send may also be about a guest conversation, which the data API does not list. */
export const OPERATOR_PROPOSAL_TYPES = [...OPERATOR_READ_TYPES, 'conversations'] as const;

/** Plan 1055: a turn holds the open job only. */
export const OPERATOR_MAX_MESSAGES = 12;
/** Plan 1055: a job with no message or answer for this long is stale, and its card is too old to confirm. */
export const OPERATOR_JOB_IDLE_MS = 10 * 60 * 1000;
export const OPERATOR_TEXT_MAX = 4000;
export const OPERATOR_TOOL_ROUNDS = 6;
export const OPERATOR_RESULT_MAX_CHARS = 6000;
// Plan 1056: `event_facts` answers for every product of an event, and a catering event has dozens of them.
export const OPERATOR_FACTS_MAX_CHARS = 24000;
export const OPERATOR_FIND_MAX = 20;

// Plan 1018: one photo may ride with a turn. The cap leaves room for the text history under the 2 MB body limit.
export const OPERATOR_IMAGE_MAX_BASE64 = 1_500_000;
export const OPERATOR_IMAGE_MIME_TYPES = RECEIPT_IMAGE_MIME_TYPES;

const operatorImageSchema = z.strictObject({
  mimeType: z.enum(OPERATOR_IMAGE_MIME_TYPES),
  base64: z.string().min(1).max(OPERATOR_IMAGE_MAX_BASE64),
});

const operatorIdSchema = z.string().min(8).max(64);

/** Plan 1056: the pages whose open item a turn may name; any other page sends nothing. */
export const OPERATOR_PAGE_ROUTES = ['product', 'supplier', 'client', 'recipe', 'dish', 'event', 'order'] as const;

const operatorPageSchema = z.strictObject({
  route: z.enum(OPERATOR_PAGE_ROUTES),
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).optional(),
});

/** Plan 1056: a day, `YYYY-MM-DD`. */
const operatorDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const operatorTurnRequestSchema = z.strictObject({
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(OPERATOR_TEXT_MAX) }))
    .min(1)
    .max(OPERATOR_MAX_MESSAGES),
  model: z.string().max(80).optional(),
  image: operatorImageSchema.optional(),
  /** Plan 1055: the confirmed proposal of the job just finished; the server reads its steps from its own log. */
  lastStepId: operatorIdSchema.optional(),
  /** Plan 1056: the item open on the member's screen; the server reads it with his own access. */
  page: operatorPageSchema.optional(),
  /** Plan 1059: the browser's id of this turn; each working step is sent back with it. */
  turnId: operatorIdSchema.optional(),
}).refine(request => request.messages[request.messages.length - 1]?.role === 'user', {
  message: 'the last message must be from the user',
  path: ['messages'],
});

/** Plan 1059: the working steps of a turn, as codes. A notice holds a code, never a name, a value or a text. */
export const OPERATOR_STEPS = ['event', 'ordered', 'item', 'stock', 'price', 'card'] as const;

export const operatorStepNoticeSchema = z.strictObject({
  type: z.literal('operator-step'),
  turnId: operatorIdSchema,
  step: z.enum(OPERATOR_STEPS),
});

export const findItemsArgsSchema = z.strictObject({
  type: z.enum(OPERATOR_READ_TYPES),
  text: z.string().max(80).optional(),
  limit: z.number().int().min(1).max(OPERATOR_FIND_MAX).optional(),
  from: operatorDaySchema.optional(),
  to: operatorDaySchema.optional(),
  order: z.enum(['newest', 'oldest']).optional(),
  status: z.string().min(1).max(40).optional(),
  trash: z.boolean().optional(),
});

// Plan 1056: the arguments of the lookups. The server chooses, sums and compares; the model only picks the question.

/** Where a long list of a lookup goes on: how many of its first rows to skip. */
const offsetSchema = z.number().int().min(0).optional();

export const findEventArgsSchema = z.strictObject({
  offset: offsetSchema,
  when: z.enum(['last', 'next', 'today']).optional(),
  date: operatorDaySchema.optional(),
  client: z.string().trim().min(1).max(80).optional(),
}).refine(args => [args.when, args.date, args.client].filter(value => value !== undefined).length === 1, {
  message: 'exactly one of when, date and client',
});

export const eventFactsArgsSchema = z.strictObject({ eventId: z.string().min(1).max(64), offset: offsetSchema });

export const stockStatusArgsSchema = z.strictObject({
  productId: z.string().min(1).max(64).optional(), offset: offsetSchema,
});

export const priceInfoArgsSchema = z.strictObject({ productId: z.string().min(1).max(64) });

export const businessNumbersArgsSchema = z.strictObject({ period: z.enum(['month', '30', '90', 'all']).optional() });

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

// Plan 1014: how the card shows a value; any other field is shown as plain text or a plain number.
/** Fields that are lists of weekdays, 0 = Sunday to 6 = Saturday; a server test holds them equal to the registry. */
export const OPERATOR_WEEKDAY_PATHS: readonly string[] = ['deliveryDays'];
/** Numbers shown with a unit of their own. */
export const OPERATOR_FIELD_UNITS: Readonly<Record<string, 'days' | 'money' | 'guests'>> = {
  leadTimeDays: 'days', minOrderMov: 'money', guestCount: 'guests',
};
/** Numbers whose unit is the value of another field, shown as one row. */
export const OPERATOR_UNIT_PAIRS: Readonly<Record<string, string>> = { quantity: 'unit' };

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
/** Plan 1017: a special action may hold one message text, as long as a WhatsApp reply may be. */
const specialValueSchema = z.json().refine(
  value => (typeof value === 'string' ? value.length <= OPERATOR_TEXT_MAX : operatorValueSchema.safeParse(value).success),
  { message: 'the value is too long or too deep' },
);
const proposalFieldsSchema = z.record(z.string().min(1).max(40), specialValueSchema);

/** Plan 1017, for the card of a send: the recipient and the exact message. The confirm only compares it. */
const operatorPreviewSchema = z.strictObject({
  channel: z.enum(['email', 'whatsapp', 'request']),
  to: z.string().max(200),
  subject: z.string().max(200).optional(),
  text: z.string().max(OPERATOR_TEXT_MAX),
  note: z.string().max(300).optional(),
});

const targetIdSchema = z.string().min(1).max(64);

// Plan 1007: the proposal of a change, the turn answer and the confirm step. Plan 1011: values are JSON, and a turn may
// prepare several changes (a plan).

/** Plan 1057: how the amount of a waste entry was reached, from what one event received or ordered. */
const operatorShareSchema = z.strictObject({
  percent: z.number().gt(0).max(100),
  base: z.number().gt(0),
  unit: z.string().min(1).max(80),
  source: z.enum(['received', 'ordered']),
});

/** Plan 1059, for the card only: what can be changed right there. The confirm ignores it and checks every field itself. */
const operatorEditableSchema = z.strictObject({
  kind: z.enum(['number', 'date', 'choice']),
  /** The keys a choice may take. */
  options: z.array(z.string().max(80)).max(200).optional(),
  /** The smallest number the field takes. */
  min: z.number().optional(),
  /** A price: the card shows how far the new one is from the old one. */
  money: z.literal(true).optional(),
});

export const operatorProposalSchema = z.strictObject({
  id: operatorIdSchema,
  /** The id of the row of `server/operator/actions.json`. */
  action: z.string().min(1).max(40),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.enum(OPERATOR_PROPOSAL_TYPES),
  targetId: targetIdSchema.optional(),
  label: z.string().max(OPERATOR_LABEL_MAX),
  fields: proposalFieldsSchema,
  preview: operatorPreviewSchema.optional(),
  before: proposalValuesSchema.optional(),
  baseUpdatedAt: z.number().optional(),
  /** Plan 1014, for the card only, never written: the name of each linked item by its path (an old one: `before.<path>`). */
  names: z.record(z.string().min(1).max(60), z.string().max(OPERATOR_LABEL_MAX)).optional(),
  /** Plan 1014, for the card only: the Hebrew label of a special action. */
  actionLabel: z.string().max(60).optional(),
  /** Plan 1057: the confirm calculates the amount again from it; only the amount is stored. */
  share: operatorShareSchema.optional(),
  /** Plan 1057, for the card only: the server's sentence of that calculation. */
  shareNote: z.string().max(200).optional(),
  /** Plan 1059, for the card only: the fields the member may change before the confirm. */
  editable: z.record(z.string().min(1).max(40), operatorEditableSchema).optional(),
  /** Plan 1012: what an undo card takes back. */
  undoOf: z.strictObject({
    kind: z.enum(OPERATOR_PROPOSAL_KINDS),
    type: z.enum(OPERATOR_READ_TYPES),
    label: z.string().max(OPERATOR_LABEL_MAX),
  }).optional(),
}).refine(({ kind, fields }) => kind === 'special'
  || Object.values(fields ?? {}).every(value => operatorValueSchema.safeParse(value).success), {
  message: 'the value is too long or too deep',
  path: ['fields'],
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

/** Plan 1059: one answer button, made from a tool's answer. `text` is sent as the member's next message. */
const operatorChoiceSchema = z.strictObject({
  label: z.string().min(1).max(OPERATOR_LABEL_MAX),
  detail: z.string().max(OPERATOR_LABEL_MAX).optional(),
  text: z.string().min(1).max(OPERATOR_LABEL_MAX * 2 + 3),
});
export const OPERATOR_CHOICES_MAX = 6;

export const operatorTurnResponseSchema = z.strictObject({
  reply: z.string(),
  steps: z.array(z.strictObject({ tool: z.string(), ok: z.boolean(), count: z.number() })),
  model: z.string(),
  plan: operatorPlanSchema.optional(),
  /** Only when the plan has one step. */
  proposal: operatorProposalSchema.optional(),
  /** Plan 1012: the card that takes the member's last change back; never together with a plan. */
  undo: operatorProposalSchema.optional(),
  /** Plan 1014: the pages where the member does by hand what is switched off for the assistant. */
  links: z.array(z.strictObject({ label: z.string().min(1).max(60), page: z.string().regex(/^\/(?!\/)/).max(200) }))
    .max(3)
    .optional(),
  /** Plan 1059: the found items when the assistant asks which one is meant. */
  choices: z.array(operatorChoiceSchema).max(OPERATOR_CHOICES_MAX).optional(),
  /** Plan 1026: the fallback AI provider, only when it answered in place of the main one. */
  fallbackProvider: z.string().max(40).optional(),
});

export const operatorUndoRequestSchema = z.strictObject({ proposal: operatorProposalSchema });

/** Plan 1014: the undo button of a result line; `stepId` is the id of the confirmed proposal it stands next to. */
export const operatorUndoStepRequestSchema = z.strictObject({ stepId: operatorIdSchema });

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
  // Plan 1017: why a send did not happen.
  'not_sent', 'no_recipient', 'too_soon', 'send_failed', 'window_closed', 'do_not_contact', 'not_live',
  // Plan 1027: the item of a waste entry cannot be measured in that unit.
  'unit_not_convertible',
  // Plan 1055: the card waited too long.
  'expired',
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
  type: z.enum(OPERATOR_PROPOSAL_TYPES),
  targetId: z.string().optional(),
  label: z.string(),
});

export const operatorConfirmResponseSchema = z.strictObject({
  ok: z.literal(true),
  planId: operatorIdSchema,
  steps: z.array(operatorDoneStepSchema),
});

export const operatorConfirmFailureSchema = z.strictObject({
  error: z.enum(OPERATOR_CONFIRM_ERRORS),
  failedStep: z.number().int().min(0).optional(),
  /** The steps before the failed one: they stay saved. */
  done: z.array(operatorDoneStepSchema).optional(),
  /** Plan 1059: the field of the failed step that was refused. */
  field: z.string().max(60).optional(),
});

/**
 * Plan 1058: GET /api/v1/ai/operator/actions — the member's recent actions, newest first. No field value of any item
 * leaves the server. `stepId` is the id `/undo` takes; `canUndo` is true for the first row at most; `noUndo` marks an
 * action the chat can never take back.
 */
export const operatorRecentItemSchema = z.strictObject({
  stepId: operatorIdSchema,
  at: z.number().int(),
  kind: z.enum(OPERATOR_PROPOSAL_KINDS),
  type: z.string().min(1),
  label: z.string(),
  actionLabel: z.string().optional(),
  page: z.string().optional(),
  undone: z.boolean(),
  canUndo: z.boolean(),
  noUndo: z.literal(true).optional(),
});

export const operatorRecentResponseSchema = z.strictObject({
  items: z.array(operatorRecentItemSchema).max(30),
});

export type OperatorRecentItem = z.infer<typeof operatorRecentItemSchema>;
export type OperatorRecentResponse = z.infer<typeof operatorRecentResponseSchema>;
export type OperatorPage = z.infer<typeof operatorPageSchema>;
export type OperatorImage = z.infer<typeof operatorImageSchema>;
export type OperatorProposal = z.infer<typeof operatorProposalSchema>;
export type OperatorPlan = z.infer<typeof operatorPlanSchema>;
export type OperatorTurnResponse = z.infer<typeof operatorTurnResponseSchema>;
export type OperatorTurnLink = NonNullable<OperatorTurnResponse['links']>[number];
export type OperatorStep = (typeof OPERATOR_STEPS)[number];
export type OperatorStepNotice = z.infer<typeof operatorStepNoticeSchema>;
export type OperatorEditable = z.infer<typeof operatorEditableSchema>;
export type OperatorChoice = z.infer<typeof operatorChoiceSchema>;
export type OperatorConfirmResponse = z.infer<typeof operatorConfirmResponseSchema>;
export type OperatorConfirmFailure = z.infer<typeof operatorConfirmFailureSchema>;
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

// Plan 1017: the arguments of the send tools.

export const proposeActionArgsSchema = z.strictObject({
  action: z.string().min(1).max(40),
  targetId: targetIdSchema,
  fields: proposedFieldsSchema.optional(),
});

export const findConversationsArgsSchema = z.strictObject({});

// Plan 1018: the import pages a photo of more than one item is sent to.
export const showLinkArgsSchema = z.strictObject({
  page: z.enum(['price_import', 'menu_import']),
});
