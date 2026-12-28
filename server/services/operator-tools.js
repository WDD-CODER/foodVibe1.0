'use strict';
/**
 * Plan 1006: the operator assistant's tool registry. Three tools, all reading, each through the app's own API
 * (`ctx.api.get`). The model's arguments are untrusted: each is checked by its schema before any call.
 * Plan 1011: the types, name fields and row fields come from the registry, and the policy says if reading is on (R1).
 * Logs carry tool names, types, statuses, counts and durations only.
 */
const {
  OPERATOR_READ_TYPES, OPERATOR_FIND_MAX, OPERATOR_RESULT_MAX_CHARS,
  findItemsArgsSchema, getItemArgsSchema, countItemsArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { entityInfo, summaryFields } = require('../operator/registry');
const defaultPolicy = require('../operator/policy');

const FIND_DEFAULT = 10;

const HIDDEN_ITEM_FIELDS = ['businessId', 'userId', 'schemaVersion'];

/** The tool error of an API answer that is not a 200. */
function apiError({ status, body }) {
  if (status === 403 && body?.error === 'MODULE_OFF') return { error: 'module_off' };
  if (status === 404) return { error: 'not_found' };
  return { error: 'unavailable' };
}

/** The whole list of one type as the API returns it to this caller. */
async function readList(api, type) {
  const answer = await api.get('/data/' + type);
  if (answer.status !== 200 || !Array.isArray(answer.body)) return { status: answer.status, failed: apiError(answer) };
  return { status: answer.status, docs: answer.body };
}

/** What this caller may see in the Trash of one type: `{ status, docs }` or `{ status, failed }`. */
const readTrash = (api, type) => readList(api, type + '/trash');

function rowOf(type, doc) {
  const row = {};
  for (const field of summaryFields(type)) {
    if (doc[field] !== undefined) row[field] = doc[field];
  }
  return row;
}

async function findItems({ type, text, limit = FIND_DEFAULT }, api) {
  const { status, docs, failed } = await readList(api, type);
  if (failed) return { status, result: failed };
  const field = entityInfo(type).nameField;
  const nameOf = doc => String((field && doc[field]) ?? '');
  const wanted = (text ?? '').toLowerCase();
  const matched = docs
    .filter(doc => !wanted || nameOf(doc).toLowerCase().includes(wanted))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'he'));
  return { status, result: { items: matched.slice(0, limit).map(doc => rowOf(type, doc)), matched: matched.length } };
}

async function getItem({ type, id }, api) {
  const answer = await api.get('/data/' + type + '/' + encodeURIComponent(id));
  if (answer.status !== 200) return { status: answer.status, result: apiError(answer) };
  // An id that spells another read route (count, search, trash) does not answer with a document.
  if (!answer.body || Array.isArray(answer.body) || answer.body._id === undefined) {
    return { status: answer.status, result: { error: 'not_found' } };
  }
  const item = { ...answer.body };
  for (const field of HIDDEN_ITEM_FIELDS) delete item[field];
  // ADR 0041: an empty list that nobody checked must not read as "no allergens".
  if (item.allergensUnchecked === true) {
    if (!item.allergens?.length) delete item.allergens;
    item.allergensNote = 'Not checked yet: allergens are unknown. Never say that it has none.';
  }
  return { status: answer.status, result: { item } };
}

async function countItems({ type }, api) {
  const { status, docs, failed } = await readList(api, type);
  if (failed) return { status, result: failed };
  return { status, result: { count: docs.length } };
}

const typeParameter = {
  type: 'string',
  enum: [...OPERATOR_READ_TYPES],
  description: 'Which kind of item to read. menuEvents are the events of the business.',
};

const TOOLS = Object.freeze([
  {
    name: 'find_items',
    description: 'Returns short rows (id, name and a few fields) of the items of one type whose name contains the text, and how many matched. '
      + 'Use it to find out whether an item exists or to get its id.',
    parameters: {
      type: 'object',
      properties: {
        type: typeParameter,
        text: { type: 'string', description: 'Part of the name of the item, as it would be stored. Leave out to list all.' },
        limit: { type: 'integer', description: 'How many rows to return, 1 to ' + OPERATOR_FIND_MAX + '. ' + FIND_DEFAULT + ' when left out.' },
      },
      required: ['type'],
    },
    argsSchema: findItemsArgsSchema,
    run: findItems,
  },
  {
    name: 'get_item',
    description: 'Returns every field the member may see of one item. '
      + 'Use it after find_items, when the question is about what an item holds.',
    parameters: {
      type: 'object',
      properties: {
        type: typeParameter,
        id: { type: 'string', description: 'The _id of the item, as find_items returned it.' },
      },
      required: ['type', 'id'],
    },
    argsSchema: getItemArgsSchema,
    run: getItem,
  },
  {
    name: 'count_items',
    description: 'Returns how many items of one type the business has. Use it for questions about how many there are.',
    parameters: {
      type: 'object',
      properties: { type: typeParameter },
      required: ['type'],
    },
    argsSchema: countItemsArgsSchema,
    run: countItems,
  },
]);

/** Drops whole rows from the end of `items` until the JSON of the result fits. */
function capResult(result) {
  if (!Array.isArray(result.items) || JSON.stringify(result).length <= OPERATOR_RESULT_MAX_CHARS) return result;
  const items = [...result.items];
  let leftOut = 0;
  while (items.length > 0 && JSON.stringify({ ...result, items, leftOut }).length > OPERATOR_RESULT_MAX_CHARS) {
    items.pop();
    leftOut += 1;
  }
  return { ...result, items, leftOut };
}

/** Runs one tool call of the model. A bad call or a refused read does not throw: the answer says `error`. */
async function runTool(name, args, { api, log, user, policy = defaultPolicy }) {
  const started = Date.now();
  const tool = TOOLS.find(t => t.name === name);
  // The name and the type come from the model: only known ones reach the log.
  const logged = {
    tool: tool ? tool.name : 'unknown',
    type: OPERATOR_READ_TYPES.includes(args?.type) ? args.type : null,
  };
  const finish = (result, status = null) => {
    const failed = Boolean(result.error);
    const fields = {
      event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
      ...logged,
      status,
      count: result.matched ?? result.count ?? (result.item ? 1 : 0),
      ms: Date.now() - started,
    };
    if (failed) log.warn(fields);
    else log.info(fields);
    return result;
  };

  if (!tool) return finish({ error: 'unknown_tool' });
  // A caller with no role reads as the narrowest one; the API decides what he may see.
  const allowed = policy.decide({ entity: null, kind: 'read', role: user?.businessRole ?? 'staff' });
  if (!allowed.ok) return finish({ error: allowed.error, ...(allowed.page && { page: allowed.page }) });
  const parsed = tool.argsSchema.safeParse(args ?? {});
  if (!parsed.success) return finish({ error: 'bad_args' });
  const { status, result } = await tool.run(parsed.data, api);
  return finish(capResult(result), status);
}

/** The Gemini function declarations of the registry. */
function declarations() {
  return TOOLS.map(({ name, description, parameters }) => ({ name, description, parameters }));
}

module.exports = { TOOLS, runTool, declarations, readList, readTrash, apiError };
