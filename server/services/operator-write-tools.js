'use strict';
/**
 * Plan 1008, generic since plan 1011: the four tools that PREPARE a change. They write nothing: they get a caller with
 * `get` only and answer a proposal the member confirms. The policy, then `can`, then the registry decide what may be
 * proposed; the model's arguments are untrusted.
 * Logs carry tool names, types, action ids, statuses, counts and durations only.
 */
const { isDeepStrictEqual } = require('node:util');
const {
  OPERATOR_WRITE_TYPES, OPERATOR_VALUE_MAX, OPERATOR_LABEL_MAX, OPERATOR_PLAN_MAX_STEPS, operatorValueSchema,
  proposeCreateArgsSchema, proposeUpdateArgsSchema, proposeTrashArgsSchema, proposeRestoreArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { normalizePhone, phoneKey } = require('../generated/schemas/phone');
const { can, moneyFieldsChanged } = require('../utils/permissions');
const { normalizeProductName } = require('../utils/price-list-import');
const { newId } = require('../utils/id');
const defaultPolicy = require('../operator/policy');
const { TRASH_STEPS_MAX, bulkDeleteRefusal } = defaultPolicy;
const { entityInfo, checkFields, weekdays, keyRefs, linkRefs } = require('../operator/registry');
const { readList, readTrash, apiError } = require('./operator-tools');

/** Two terms are one only within their kind. */
const termId = ({ kind, key }) => kind + ' ' + sameName(key);
const sameName = value => String(value ?? '').trim().toLowerCase();
const matchPhone = value => phoneKey(normalizePhone(value ?? ''));

/** The field that makes two items of a type the same one, and how it is compared. */
const DUPLICATE_BY = Object.freeze({
  suppliers: ['nameHebrew', sameName],
  clients: ['phone', matchPhone],
  products: ['nameHebrew', value => normalizeProductName(value ?? '')],
});

/** The stored or new name of an item, cut to what a proposal's label holds. */
function labelOf(type, doc) {
  const field = entityInfo(type).nameField;
  return String((field && doc[field]) ?? '').slice(0, OPERATOR_LABEL_MAX);
}

/** `can` for one change of an item; a taxonomy term has an action of its own in the data API. */
const mayWrite = (user, action, type, doc) =>
  can(user, type === 'taxonomyTerms' ? 'editTaxonomy' : action, { type, ...(doc && { doc }) }).ok;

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
 * Is the new name or phone in `fields` already another item's? `current` is the stored item of an update: a value it
 * already has is not checked. @returns `{ status, id? }` or `{ status, failed }`.
 */
async function findDuplicate(api, type, fields, current) {
  if (type === 'taxonomyTerms' && !current) {
    const { status, docs, failed } = await readList(api, type);
    return failed ? { status, failed } : { status, id: docs.find(term => termId(term) === termId(fields))?._id };
  }
  if (!DUPLICATE_BY[type]) return { status: null };
  const [field, keyOf] = DUPLICATE_BY[type];
  const wanted = fields[field] === undefined ? '' : keyOf(fields[field]);
  if (!wanted || (current && keyOf(current[field]) === wanted)) return { status: null };
  const { status, docs, failed } = await readList(api, type);
  if (failed) return { status, failed };
  const twin = docs.find(doc => doc._id !== current?._id && keyOf(doc[field]) === wanted);
  return { status, id: twin?._id };
}

/**
 * Does every taxonomy key and every linked item in `fields` exist? What `current` already holds is not checked again, and
 * a term that an earlier step of the same plan adds (`planned`) counts as there.
 * @returns `{ status }` or `{ status, failed }`.
 */
async function checkRefs(api, type, fields, current = {}, planned = []) {
  const heldKeys = keyRefs(type, current);
  const keys = keyRefs(type, fields).filter(ref => !heldKeys.some(held => held.kind === ref.kind && held.key === ref.key));
  if (keys.length > 0) {
    const { status, docs, failed } = await readList(api, 'taxonomyTerms');
    if (failed) return { status, failed };
    const terms = [...docs, ...planned];
    const unknown = keys.find(ref => !terms.some(term => term.kind === ref.kind && term.key === ref.key));
    if (unknown) return { status, failed: { error: 'unknown_key', field: unknown.path, kind: unknown.kind } };
  }
  const heldLinks = linkRefs(type, current);
  const links = linkRefs(type, fields).filter(ref => !heldLinks.some(held => held.type === ref.type && held.id === ref.id));
  for (const link of links) {
    const { status, failed } = await readItem(api, link.type, link.id);
    if (failed?.error === 'not_found') return { status, failed: { error: 'unknown_link', field: link.path } };
    if (failed) return { status, failed };
  }
  return { status: null };
}

/** A stored value of a card, cut to the limits of a proposal; `undefined` when no part of it fits. */
function cutValue(value) {
  const copy = JSON.parse(JSON.stringify(value));
  if (typeof copy === 'string') return copy.slice(0, OPERATOR_VALUE_MAX);
  while (!operatorValueSchema.safeParse(copy).success) {
    if (!Array.isArray(copy) || copy.length === 0) return undefined;
    copy.pop();
  }
  return copy;
}

const isStored = value => value !== undefined && value !== null;

/** Is the new value what the item already holds? The order of weekdays and spaces around a text do not count. */
function isSameValue(type, key, value, stored) {
  const isWeekdays = entityInfo(type).fields[key].kind === 'weekdays';
  if (isWeekdays) return isDeepStrictEqual(value, weekdays(stored) ?? stored);
  return isDeepStrictEqual(value, typeof stored === 'string' ? stored.trim() : stored);
}

const refused = ({ error, page }) => ({ result: { error, ...(page && { page }) } });

/** The taxonomy terms the turn's earlier steps add. */
const plannedTerms = proposals => proposals
  .filter(step => step.kind === 'create' && step.type === 'taxonomyTerms')
  .map(step => step.fields);

async function proposeCreate({ type, fields }, { api, user, policy, action, proposals }) {
  const checked = checkFields({ type, fields, mode: 'create', role: user.businessRole });
  if (!checked.ok) return { result: { error: checked.error } };
  const values = checked.fields;
  const touchesMoney = moneyFieldsChanged(type, {}, values);
  const allowed = policy.decide({ entity: type, kind: 'create', role: user.businessRole, touchesMoney });
  if (!allowed.ok) return refused(allowed);
  action(allowed.action.id);
  if (!mayWrite(user, 'create', type)) return { result: { error: 'forbidden' } };
  if (checked.missing.length > 0) return { result: { error: 'missing_fields', fields: checked.missing } };
  const refs = await checkRefs(api, type, values, {}, plannedTerms(proposals));
  if (refs.failed) return { status: refs.status, result: refs.failed };
  const { status, id, failed } = await findDuplicate(api, type, values);
  if (failed) return { status, result: failed };
  if (id !== undefined) return { status, result: { error: 'already_exists', id } };
  // The card shows what the member gave; the confirm adds the defaults.
  const given = Object.fromEntries(Object.entries(values).filter(([name]) => Object.hasOwn(fields, name)));
  const proposal = {
    id: newId(), action: allowed.action.id, kind: 'create', type, label: labelOf(type, values), fields: given,
  };
  return { status: status ?? refs.status, result: { proposal } };
}

async function proposeUpdate({ type, id, fields }, { api, user, policy, action, proposals }) {
  const checked = checkFields({ type, fields, mode: 'update', role: user.businessRole });
  if (!checked.ok) return { result: { error: checked.error } };
  const { status, item, failed } = await readItem(api, type, id);
  if (failed) return { status, result: failed };
  const touchesMoney = moneyFieldsChanged(type, item, { ...item, ...checked.fields });
  const allowed = policy.decide({ entity: type, kind: 'update', role: user.businessRole, touchesMoney });
  if (!allowed.ok) return { status, ...refused(allowed) };
  action(allowed.action.id);
  if (!mayWrite(user, 'edit', type, item)) return { status, result: { error: 'forbidden' } };

  const changed = Object.fromEntries(Object.entries(checked.fields)
    .filter(([key, value]) => !isSameValue(type, key, value, item[key])));
  if (Object.keys(changed).length === 0) return { status, result: { error: 'no_change' } };
  const refs = await checkRefs(api, type, changed, item, plannedTerms(proposals));
  if (refs.failed) return { status: refs.status, result: refs.failed };
  const twin = await findDuplicate(api, type, changed, item);
  if (twin.failed) return { status: twin.status, result: twin.failed };
  if (twin.id !== undefined) return { status, result: { error: 'already_exists', id: twin.id } };

  const before = Object.fromEntries(Object.keys(changed)
    .filter(key => isStored(item[key]))
    .map(key => [key, cutValue(item[key])])
    .filter(([, value]) => value !== undefined));
  const proposal = {
    id: newId(), action: allowed.action.id, kind: 'update', type, targetId: id, label: labelOf(type, item),
    fields: changed, before, baseUpdatedAt: item.updatedAt ?? 0,
  };
  return { status, result: { proposal } };
}

async function proposeTrash({ type, id }, { api, user, row }) {
  const { status, item, failed } = await readItem(api, type, id);
  if (failed) return { status, result: failed };
  if (!mayWrite(user, 'delete', type, item)) return { status, result: { error: 'forbidden' } };
  const proposal = {
    id: newId(), action: row.id, kind: 'trash', type, targetId: id, label: labelOf(type, item), fields: {},
    baseUpdatedAt: item.updatedAt ?? 0,
  };
  return { status, result: { proposal } };
}

/** The Trash is not in `find_items`, so `id` may be the item's name; of several with one name, the last one deleted. */
async function proposeRestore({ type, id }, { api, user, row }) {
  const { status, docs, failed } = await readTrash(api, type);
  if (failed) return { status, result: failed };
  const item = docs.find(doc => doc._id === id) ?? docs.find(doc => sameName(labelOf(type, doc)) === sameName(id));
  if (!item) return { status, result: { error: 'not_found' } };
  if (!mayWrite(user, 'delete', type, item)) return { status, result: { error: 'forbidden' } };
  const proposal = {
    id: newId(), action: row.id, kind: 'restore', type, targetId: item._id, label: labelOf(type, item), fields: {},
  };
  return { status, result: { proposal } };
}

const fieldsParameter = {
  type: 'string',
  description: 'The values the member gave, as the text of a JSON object, for example {"deliveryDays":[0,3],"minOrderMov":150}; '
    + 'weekdays are numbers, 0 = Sunday … 6 = Saturday. Leave out what the member did not give.',
};
const idParameter = description => ({ type: 'string', description });

const WRITE_TOOLS = Object.freeze([
  {
    name: 'propose_create',
    kind: 'create',
    description: 'Prepares a new item and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to add one.',
    parameters: { fields: fieldsParameter },
    argsSchema: proposeCreateArgsSchema,
    run: proposeCreate,
  },
  {
    name: 'propose_update',
    kind: 'update',
    description: 'Prepares a change of an existing item and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to change one, after find_items gave its id. Send only the fields that change; '
      + 'a list replaces the stored list, so send it whole.',
    parameters: { id: idParameter('The _id of the item, as find_items returned it.'), fields: fieldsParameter },
    argsSchema: proposeUpdateArgsSchema,
    run: proposeUpdate,
  },
  {
    name: 'propose_trash',
    kind: 'trash',
    description: 'Prepares moving an item to the Trash and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to delete one, after find_items gave its id.',
    parameters: { id: idParameter('The _id of the item, as find_items returned it.') },
    argsSchema: proposeTrashArgsSchema,
    run: proposeTrash,
  },
  {
    name: 'propose_restore',
    kind: 'restore',
    description: 'Prepares bringing an item back from the Trash and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to undo a delete; find_items does not show the Trash.',
    parameters: { id: idParameter('The _id of the item in the Trash, or its exact name when the _id is not known.') },
    argsSchema: proposeRestoreArgsSchema,
    run: proposeRestore,
  },
]);

/** The model's `fields`: an object, or the text of one. `null` when it is neither. */
function parseFields(fields) {
  if (typeof fields !== 'string') return fields;
  try {
    const parsed = JSON.parse(fields);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** May this role make this kind of change at all: by the row without money, else by the money row. */
function decideKind({ policy, type, kind, role }) {
  // The data API deletes an item of a type without a Trash for good.
  if ((kind === 'trash' || kind === 'restore') && !entityInfo(type)?.softDelete) {
    return { ok: false, error: 'action_off', page: policy.pageFor(type, kind) };
  }
  const plain = policy.decide({ entity: type, kind, role });
  if (plain.ok) return plain;
  const money = policy.decide({ entity: type, kind, role, touchesMoney: true });
  return money.ok ? money : plain;
}

/** The step of the plan that already makes this very change: a second one would fail at the confirm. */
const sameStep = (proposals, { kind, type, targetId, fields }) => proposals.findIndex(step =>
  step.kind === kind && step.type === type && step.targetId === targetId && isDeepStrictEqual(step.fields, fields)) + 1;

/**
 * Runs one propose call of the model. A bad call or a refusal does not throw: the answer says `error`.
 * `proposals` are the steps the turn already made, in order; `bulk` says the turn was refused as a bulk delete.
 */
async function runWriteTool(name, args, { api, log, user, policy = defaultPolicy, proposals = [], bulk = false }) {
  const started = Date.now();
  const tool = WRITE_TOOLS.find(t => t.name === name);
  // The name and the type come from the model: only known ones reach the log.
  const logged = {
    tool: tool ? tool.name : 'unknown',
    type: OPERATOR_WRITE_TYPES.includes(args?.type) ? args.type : null,
    action: null,
  };
  const finish = (result, status = null) => {
    const failed = Boolean(result.error);
    const fields = {
      event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
      ...logged,
      status,
      count: result.proposal ? 1 : 0,
      ms: Date.now() - started,
    };
    if (failed) log.warn(fields);
    else log.info(fields);
    return result;
  };

  if (!tool) return finish({ error: 'unknown_tool' });
  const trashSteps = proposals.filter(step => step.kind === 'trash').length;
  if (bulk || (tool.kind === 'trash' && trashSteps >= TRASH_STEPS_MAX)) return finish(bulkDeleteRefusal());
  if (proposals.length >= OPERATOR_PLAN_MAX_STEPS) return finish({ error: 'plan_full' });
  const parsed = tool.argsSchema.safeParse(args ?? {});
  if (!parsed.success) return finish({ error: 'bad_args' });
  if (!user) return finish({ error: 'forbidden' });
  // A type or a kind that is off or not for this role stops here, before any read.
  const allowed = decideKind({ policy, type: parsed.data.type, kind: tool.kind, role: user.businessRole });
  if (!allowed.ok) return finish(refused(allowed).result);
  logged.action = allowed.action.id;

  const call = { ...parsed.data };
  if ('fields' in call) {
    call.fields = parseFields(call.fields);
    if (!call.fields) return finish({ error: 'bad_args' });
  }
  const setAction = id => { logged.action = id; };
  const { status, result } = await tool.run(call, { api, user, policy, row: allowed.action, action: setAction, proposals });
  const step = result.proposal ? sameStep(proposals, result.proposal) : 0;
  return finish(step > 0 ? { error: 'already_proposed', step } : result, status);
}

/** The types of one kind of change that are on for this role, in the order of `OPERATOR_WRITE_TYPES`. */
function writeTypes({ kind, policy = defaultPolicy, user }) {
  const rows = policy.enabledActions(user?.businessRole).filter(row => row.kind === kind);
  return OPERATOR_WRITE_TYPES.filter(type => rows.some(row => row.entity === type));
}

/** The Gemini function declarations of the propose tools this member may use; a tool with no type is left out. */
function writeDeclarations({ policy = defaultPolicy, user } = {}) {
  return WRITE_TOOLS
    .map(tool => ({ tool, types: writeTypes({ kind: tool.kind, policy, user }) }))
    .filter(({ types }) => types.length > 0)
    .map(({ tool, types }) => ({
      name: tool.name,
      description: tool.description,
      parameters: {
        type: 'object',
        properties: { type: { type: 'string', enum: types, description: 'Which kind of item.' }, ...tool.parameters },
        required: ['type', ...Object.keys(tool.parameters)],
      },
    }));
}

module.exports = {
  WRITE_TOOLS, runWriteTool, writeDeclarations, writeTypes, findDuplicate, checkRefs, readItem, readTrash,
  labelOf, mayWrite, decideKind, isStored,
};
