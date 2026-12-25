'use strict';
/**
 * Plan 1008, generic since plan 1011: the tools that PREPARE a change (create, update, trash, restore) of any type the
 * action policy allows. They write nothing: they get a caller with `get` only and answer a proposal the member
 * confirms. The model's arguments are untrusted.
 * Logs carry tool names, types, action ids, statuses, counts and durations only.
 */
const { isDeepStrictEqual } = require('node:util');
const {
  OPERATOR_WRITE_TYPES, OPERATOR_PLAN_MAX_STEPS, OPERATOR_STRING_MAX, operatorValueSchema,
  proposeCreateArgsSchema, proposeUpdateArgsSchema, proposeTrashArgsSchema, proposeRestoreArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { normalizePhone, phoneKey } = require('../generated/schemas/phone');
const policyOfFile = require('../operator/policy');
const { entityInfo, checkFields, keyRefs, linkRefs } = require('../operator/registry');
const { can, moneyFieldsChanged } = require('../utils/permissions');
const { newId } = require('../utils/id');
const { readList, readTrash, apiError } = require('./operator-tools');

const LABEL_MAX = 200;

const sameName = value => String(value ?? '').trim().toLowerCase();
const matchPhone = value => phoneKey(normalizePhone(value ?? ''));

/** The value that may not be another item's, by type. */
const DUPLICATE_BY = Object.freeze({
  suppliers: ['nameHebrew', sameName],
  clients: ['phone', matchPhone],
  products: ['nameHebrew', sameName],
});

/** The stored or new name of an item, cut to what a proposal's label holds. */
const labelOf = (type, doc) => String(doc[entityInfo(type)?.nameField] ?? '').slice(0, LABEL_MAX);

/** The action `can` is asked about: every change of a taxonomy term is `editTaxonomy`, as in the data API. */
const permissionOf = (type, action) => (type === 'taxonomyTerms' ? 'editTaxonomy' : action);

/** One item as the API returns it to this caller: `{ status, item }`, or `{ status, failed }`. */
async function readItem(api, type, id) {
  const answer = await api.get('/data/' + type + '/' + encodeURIComponent(id));
  if (answer.status !== 200) return { status: answer.status, failed: apiError(answer) };
  // An id that spells another read route (count, search, trash) does not answer with a document.
  if (!answer.body || Array.isArray(answer.body) || answer.body._id === undefined) {
    return { status: answer.status, failed: { error: 'not_found' } };
  }
  return { status: answer.status, item: answer.body };
}

/**
 * Is the new name or client phone in `fields` already another item's? `current` is the stored item of an update: a
 * value it already has is not checked. @returns `{ status, id? }` or `{ status, failed }`.
 */
async function findDuplicate(api, type, fields, current) {
  if (!Object.hasOwn(DUPLICATE_BY, type)) return { status: null };
  const [field, keyOf] = DUPLICATE_BY[type];
  const wanted = fields[field] === undefined ? '' : keyOf(fields[field]);
  if (!wanted || (current && keyOf(current[field]) === wanted)) return { status: null };
  const { status, docs, failed } = await readList(api, type);
  if (failed) return { status, failed };
  const twin = docs.find(doc => doc._id !== current?._id && keyOf(doc[field]) === wanted);
  return { status, id: twin?._id };
}

/** Do the term keys and the linked items the values name exist? @returns null, or the tool error. */
async function checkReferences(api, type, fields) {
  const keys = keyRefs(type, fields);
  if (keys.length) {
    const { status, docs, failed } = await readList(api, 'taxonomyTerms');
    if (failed) return { status, result: failed };
    const known = new Set(docs.map(term => term.kind + '\n' + term.key));
    const unknown = keys.find(ref => !known.has(ref.kind + '\n' + ref.key));
    if (unknown) return { status, result: { error: 'unknown_key', field: unknown.path, kind: unknown.kind } };
  }
  for (const ref of linkRefs(type, fields)) {
    const { status, failed } = await readItem(api, ref.type, ref.id);
    if (!failed) continue;
    if (failed.error === 'not_found') return { status, result: { error: 'unknown_link', field: ref.path } };
    return { status, result: failed };
  }
  return null;
}

/** A refusal of the policy as a tool answer. */
const refusal = ({ error, page }) => ({ error, ...(page && { page }) });

const proposalOf = (action, kind, type, rest) => ({ proposal: { id: newId(), action: action.id, kind, type, ...rest } });

async function proposeCreate({ type, fields }, { api, user, policy }) {
  const checked = checkFields({ type, fields, mode: 'create', role: user.businessRole });
  if (!checked.ok) return { result: { error: checked.error } };
  const allowed = policy.decide({
    entity: type, kind: 'create', role: user.businessRole, touchesMoney: moneyFieldsChanged(type, {}, checked.fields),
  });
  if (!allowed.ok) return { result: refusal(allowed) };
  if (!can(user, permissionOf(type, 'create'), { type }).ok) return { result: { error: 'forbidden' } };
  if (checked.missing.length) return { result: { error: 'missing_fields', fields: checked.missing } };
  if (!Object.keys(checked.fields).length) return { result: { error: 'bad_args' } };
  const unknown = await checkReferences(api, type, checked.fields);
  if (unknown) return unknown;
  const { status, id, failed } = await findDuplicate(api, type, checked.fields);
  if (failed) return { status, result: failed };
  if (id !== undefined) return { status, result: { error: 'already_exists', id } };
  const rest = { label: labelOf(type, checked.fields), fields: checked.fields };
  return { status, result: proposalOf(allowed.action, 'create', type, rest) };
}

/** A stored value as a proposal shows it: a JSON copy, cut to the value limits. */
function shownValue(value) {
  const copy = JSON.parse(JSON.stringify(value));
  return operatorValueSchema.safeParse(copy).success ? copy : JSON.stringify(copy).slice(0, OPERATOR_STRING_MAX);
}

async function proposeUpdate({ type, id, fields }, { api, user, policy }) {
  const role = user.businessRole;
  const checked = checkFields({ type, fields, mode: 'update', role });
  if (!checked.ok) return { result: { error: checked.error } };
  if (!Object.keys(checked.fields).length) return { result: { error: 'bad_args' } };
  const { status, item, failed } = await readItem(api, type, id);
  if (failed) return { status, result: failed };

  const allowed = policy.decide({
    entity: type, kind: 'update', role, touchesMoney: moneyFieldsChanged(type, item, { ...item, ...checked.fields }),
  });
  if (!allowed.ok) return { status, result: refusal(allowed) };
  if (!can(user, permissionOf(type, 'edit'), { type, doc: item }).ok) return { status, result: { error: 'forbidden' } };

  const changed = Object.fromEntries(Object.entries(checked.fields)
    .filter(([key, value]) => !isDeepStrictEqual(value, item[key])));
  if (!Object.keys(changed).length) return { status, result: { error: 'no_change' } };
  const unknown = await checkReferences(api, type, changed);
  if (unknown) return unknown;
  const twin = await findDuplicate(api, type, changed, item);
  if (twin.failed) return { status: twin.status, result: twin.failed };
  if (twin.id !== undefined) return { status, result: { error: 'already_exists', id: twin.id } };

  const before = Object.fromEntries(Object.keys(changed)
    .filter(key => item[key] !== undefined && item[key] !== null)
    .map(key => [key, shownValue(item[key])]));
  const rest = {
    targetId: id, label: labelOf(type, item), fields: changed, before, baseUpdatedAt: item.updatedAt ?? 0,
  };
  return { status, result: proposalOf(allowed.action, 'update', type, rest) };
}

/** Trash and restore: the same checks; only where the item is read from differs. */
async function proposeMove(kind, { type, id }, { api, user, policy }) {
  const allowed = policy.decide({ entity: type, kind, role: user.businessRole });
  if (!allowed.ok) return { result: refusal(allowed) };
  let read;
  if (kind === 'trash') {
    read = await readItem(api, type, id);
  } else {
    const trash = await readTrash(api, type);
    const found = trash.docs?.find(doc => doc._id === id);
    read = { status: trash.status, item: found, failed: trash.failed ?? (found ? undefined : { error: 'not_found' }) };
  }
  const { status, item, failed } = read;
  if (failed) return { status, result: failed };
  if (!can(user, permissionOf(type, 'delete'), { type, doc: item }).ok) return { status, result: { error: 'forbidden' } };
  const rest = {
    targetId: id,
    label: labelOf(type, item),
    fields: {},
    ...(kind === 'trash' && { baseUpdatedAt: item.updatedAt ?? 0 }),
  };
  return { status, result: proposalOf(allowed.action, kind, type, rest) };
}

const FIELDS_PARAMETER = Object.freeze({
  type: 'string',
  description: 'The values as the member gave them, as a JSON object, for example '
    + '{"deliveryDays":[0,3],"minOrderMov":150}; weekdays are numbers 0 = Sunday … 6 = Saturday. '
    + 'Leave out what the member did not give.',
});

const ID_PARAMETER = Object.freeze({ type: 'string', description: 'The _id of the item, as find_items returned it.' });

const WRITE_TOOLS = Object.freeze([
  {
    name: 'propose_create',
    kind: 'create',
    description: 'Prepares a new item and shows the member a card to confirm; it saves nothing.',
    parameters: { fields: FIELDS_PARAMETER },
    argsSchema: proposeCreateArgsSchema,
    run: proposeCreate,
  },
  {
    name: 'propose_update',
    kind: 'update',
    description: 'Prepares a change of an existing item and shows the member a card to confirm; it saves nothing. '
      + 'Use it after find_items gave the id. Send only the fields that change.',
    parameters: { id: ID_PARAMETER, fields: FIELDS_PARAMETER },
    argsSchema: proposeUpdateArgsSchema,
    run: proposeUpdate,
  },
  {
    name: 'propose_trash',
    kind: 'trash',
    description: 'Prepares moving an item to the Trash and shows the member a card to confirm; it saves nothing.',
    parameters: { id: ID_PARAMETER },
    argsSchema: proposeTrashArgsSchema,
    run: (args, ctx) => proposeMove('trash', args, ctx),
  },
  {
    name: 'propose_restore',
    kind: 'restore',
    description: 'Prepares bringing an item back from the Trash and shows the member a card to confirm; it saves nothing.',
    parameters: { id: ID_PARAMETER },
    argsSchema: proposeRestoreArgsSchema,
    run: (args, ctx) => proposeMove('restore', args, ctx),
  },
]);

/** The model's `fields` as an object, or null when it is not one. */
function fieldsObject(fields) {
  if (typeof fields !== 'string') return fields;
  try {
    const parsed = JSON.parse(fields);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Runs one propose call of the model. A bad call or a refusal does not throw: the answer says `error`. */
async function runWriteTool(name, args, { api, log, user, policy = policyOfFile, stepsMade = 0 }) {
  const started = Date.now();
  const tool = WRITE_TOOLS.find(t => t.name === name);
  // The name and the type come from the model: only known ones reach the log.
  const logged = {
    tool: tool ? tool.name : 'unknown',
    type: OPERATOR_WRITE_TYPES.includes(args?.type) ? args.type : null,
  };
  const finish = (result, status = null) => {
    const failed = Boolean(result.error);
    const fields = {
      event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
      ...logged,
      action: result.proposal?.action ?? null,
      status,
      count: result.proposal ? 1 : 0,
      ms: Date.now() - started,
    };
    if (failed) log.warn(fields);
    else log.info(fields);
    return result;
  };

  if (!tool) return finish({ error: 'unknown_tool' });
  if (stepsMade >= OPERATOR_PLAN_MAX_STEPS) return finish({ error: 'plan_full' });
  const parsed = tool.argsSchema.safeParse(args ?? {});
  if (!parsed.success) return finish({ error: 'bad_args' });
  const data = { ...parsed.data };
  if (data.fields !== undefined) {
    data.fields = fieldsObject(data.fields);
    if (!data.fields) return finish({ error: 'bad_args' });
  }
  if (!user?.businessRole) return finish({ error: 'forbidden' });
  const { status, result } = await tool.run(data, { api, user, policy });
  return finish(result, status);
}

/** The Gemini function declarations of the propose tools for this member; a tool with no type to offer is left out. */
function writeDeclarations({ policy = policyOfFile, user } = {}) {
  const enabled = policy.enabledActions(user?.businessRole);
  return WRITE_TOOLS.flatMap(({ name, kind, description, parameters }) => {
    const types = OPERATOR_WRITE_TYPES.filter(type => enabled.some(row => row.entity === type && row.kind === kind)
      && (kind === 'create' || kind === 'update' || entityInfo(type)?.softDelete));
    if (!types.length) return [];
    const properties = {
      type: { type: 'string', enum: types, description: 'Which kind of item.' },
      ...parameters,
    };
    return [{ name, description, parameters: { type: 'object', properties, required: Object.keys(properties) } }];
  });
}

module.exports = { WRITE_TOOLS, runWriteTool, writeDeclarations, findDuplicate, checkReferences, readItem, labelOf };
