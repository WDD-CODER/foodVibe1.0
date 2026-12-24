'use strict';
/**
 * Plan 1008: the two tools that PREPARE a change of a supplier or a client. They write nothing: they get a caller with
 * `get` only and answer a proposal the member confirms. The model's arguments are untrusted.
 * Logs carry tool names, types, statuses, counts and durations only.
 */
const {
  OPERATOR_WRITE_TYPES, OPERATOR_VALUE_MAX, OPERATOR_CREATE_FIELDS, OPERATOR_UPDATE_FIELDS,
  proposeCreateArgsSchema, proposeUpdateArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { normalizePhone, phoneKey } = require('../generated/schemas/phone');
const { can } = require('../utils/permissions');
const { readList, apiError } = require('./operator-tools');

const NAME_FIELD = Object.freeze({ suppliers: 'nameHebrew', clients: 'name' });
const LABEL_MAX = 200;

const sameName = value => String(value ?? '').trim().toLowerCase();
const matchPhone = value => phoneKey(normalizePhone(value ?? ''));

/** The stored or new name of an item, cut to what a proposal's label holds. */
const labelOf = (type, doc) => String(doc[NAME_FIELD[type]] ?? '').slice(0, LABEL_MAX);

/** The model's `fields` without the null and empty values. */
function cleanFields(fields) {
  return Object.fromEntries(Object.entries(fields)
    .filter(([, value]) => value !== null && !(typeof value === 'string' && value.trim() === '')));
}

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
 * Is the new supplier name or client phone in `fields` already another item's? `current` is the stored item of an
 * update: a value it already has is not checked. @returns `{ status, id? }` or `{ status, failed }`.
 */
async function findDuplicate(api, type, fields, current) {
  const [field, keyOf] = type === 'suppliers' ? ['nameHebrew', sameName] : ['phone', matchPhone];
  const wanted = fields[field] === undefined ? '' : keyOf(fields[field]);
  if (!wanted || (current && keyOf(current[field]) === wanted)) return { status: null };
  const { status, docs, failed } = await readList(api, type);
  if (failed) return { status, failed };
  const twin = docs.find(doc => doc._id !== current?._id && keyOf(doc[field]) === wanted);
  return { status, id: twin?._id };
}

async function proposeCreate({ type, fields }, { api, user }) {
  if (!can(user, 'create', { type }).ok) return { result: { error: 'forbidden' } };
  const { status, id, failed } = await findDuplicate(api, type, fields);
  if (failed) return { status, result: failed };
  if (id !== undefined) return { status, result: { error: 'already_exists', id } };
  return { status, result: { proposal: { action: 'create', type, label: labelOf(type, fields), fields } } };
}

async function proposeUpdate({ type, id, fields }, { api, user }) {
  if (!can(user, 'edit', { type }).ok) return { result: { error: 'forbidden' } };
  const { status, item, failed } = await readItem(api, type, id);
  if (failed) return { status, result: failed };
  if (!can(user, 'edit', { type, doc: item }).ok) return { status, result: { error: 'forbidden' } };

  const changed = Object.fromEntries(Object.entries(fields)
    .filter(([key, value]) => value !== String(item[key] ?? '').trim()));
  if (Object.keys(changed).length === 0) return { status, result: { error: 'no_change' } };
  const twin = await findDuplicate(api, type, changed, item);
  if (twin.failed) return { status: twin.status, result: twin.failed };
  if (twin.id !== undefined) return { status, result: { error: 'already_exists', id: twin.id } };

  const before = Object.fromEntries(Object.keys(changed)
    .filter(key => item[key] !== undefined && item[key] !== null)
    .map(key => [key, String(item[key]).slice(0, OPERATOR_VALUE_MAX)]));
  const proposal = {
    action: 'update', type, id, label: labelOf(type, item), fields: changed, before,
    baseUpdatedAt: item.updatedAt ?? 0,
  };
  return { status, result: { proposal } };
}

const typeParameter = {
  type: 'string',
  enum: [...OPERATOR_WRITE_TYPES],
  description: 'Which kind of item to change.',
};

const text = description => ({ type: 'string', description });

const fieldsParameter = {
  type: 'object',
  description: 'The values, as the member gave them. Leave out what the member did not give.',
  properties: {
    nameHebrew: text('Suppliers: the name of the supplier.'),
    name: text('Clients: the name of the client.'),
    contactPerson: text('Suppliers: the name of the contact person.'),
    phone: text('The phone number.'),
    phone2: text('Suppliers: a second phone number.'),
    email: text('The e-mail address.'),
    notes: text('Clients: a free note.'),
  },
};

const WRITE_TOOLS = Object.freeze([
  {
    name: 'propose_create_item',
    description: 'Prepares a new supplier or client and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to add one. A supplier needs nameHebrew; a client needs name and phone.',
    parameters: {
      type: 'object',
      properties: { type: typeParameter, fields: fieldsParameter },
      required: ['type', 'fields'],
    },
    argsSchema: proposeCreateArgsSchema,
    fieldSchemas: OPERATOR_CREATE_FIELDS,
    run: proposeCreate,
  },
  {
    name: 'propose_update_item',
    description: 'Prepares a change of an existing supplier or client and shows the member a card to confirm; it saves nothing. '
      + 'Use it when the member asks to change one, after find_items gave its id. Send only the fields that change.',
    parameters: {
      type: 'object',
      properties: {
        type: typeParameter,
        id: { type: 'string', description: 'The _id of the item, as find_items returned it.' },
        fields: fieldsParameter,
      },
      required: ['type', 'id', 'fields'],
    },
    argsSchema: proposeUpdateArgsSchema,
    fieldSchemas: OPERATOR_UPDATE_FIELDS,
    run: proposeUpdate,
  },
]);

/** Runs one propose call of the model. A bad call or a refusal does not throw: the answer says `error`. */
async function runWriteTool(name, args, { api, log, user, proposalMade }) {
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
      status,
      count: result.proposal ? 1 : 0,
      ms: Date.now() - started,
    };
    if (failed) log.warn(fields);
    else log.info(fields);
    return result;
  };

  if (!tool) return finish({ error: 'unknown_tool' });
  if (proposalMade) return finish({ error: 'one_change_at_a_time' });
  const parsed = tool.argsSchema.safeParse(args ?? {});
  if (!parsed.success) return finish({ error: 'bad_args' });
  const values = tool.fieldSchemas[parsed.data.type].safeParse(cleanFields(parsed.data.fields));
  if (!values.success) return finish({ error: 'bad_args' });
  const { status, result } = await tool.run({ ...parsed.data, fields: values.data }, { api, user });
  return finish(result, status);
}

/** The Gemini function declarations of the propose tools. */
function writeDeclarations() {
  return WRITE_TOOLS.map(({ name, description, parameters }) => ({ name, description, parameters }));
}

module.exports = { WRITE_TOOLS, runWriteTool, writeDeclarations, findDuplicate, readItem, labelOf };
