'use strict';
/**
 * Plan 1006: the operator assistant's tool registry. Reading tools only (plan 1056 adds `operator-lookups.js`), each through the app's own API
 * (`ctx.api.get`). The model's arguments are untrusted: each is checked by its schema before any call.
 * Plan 1011: the types, name fields and row fields come from the registry, and the policy says if reading is on (R1).
 * Logs carry tool names, types, statuses, counts and durations only.
 */
const {
  OPERATOR_READ_TYPES, OPERATOR_FIND_MAX, OPERATOR_RESULT_MAX_CHARS, OPERATOR_FACTS_MAX_CHARS,
  findItemsArgsSchema, getItemArgsSchema, countItemsArgsSchema,
} = require('../generated/schemas/ai-operator.schema');
const { entityInfo, summaryFields, searchFields } = require('../operator/registry');
const defaultPolicy = require('../operator/policy');
const { dayOf, valueAt } = require('./operator-days');
const { lookupTools, withClientNames } = require('./operator-lookups');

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

async function findItems(args, api, ctx) {
  const { type, text, limit = FIND_DEFAULT, from, to, order, status: wantedStatus, trash } = args;
  const info = entityInfo(type);
  const dated = from !== undefined || to !== undefined || order !== undefined;
  if (dated && !info.dateField) return { status: null, result: { error: 'no_date' } };
  if (wantedStatus !== undefined && !info.statusField) return { status: null, result: { error: 'no_status' } };
  if (trash) {
    const allowed = ctx.policy.decideAction('R6', ctx.role);
    if (!allowed.ok) return { status: null, result: { error: allowed.error, ...(allowed.page && { page: allowed.page }) } };
    if (!info.softDelete) return { status: null, result: { error: 'no_trash' } };
  }
  const { status, docs, failed } = await (trash ? readTrash : readList)(api, type);
  if (failed) return { status, result: failed };
  const field = info.nameField;
  const nameOf = doc => String((field && doc[field]) ?? '');
  const wanted = (text ?? '').toLowerCase();
  // An event may hold only its client's id, and is still found by his name.
  const known = type === 'menuEvents' && wanted ? await withClientNames(api, docs, readList) : docs;
  let matched = known
    .filter(doc => !wanted || searchFields(type).some(one => String(doc[one] ?? '').toLowerCase().includes(wanted)))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'he'));
  // A cancelled waste entry did not happen.
  if (dated || wantedStatus !== undefined) matched = matched.filter(doc => doc.voidedAt === undefined);
  if (wantedStatus !== undefined) matched = matched.filter(doc => doc[info.statusField] === wantedStatus);

  const dayOfDoc = doc => dayOf(valueAt(doc, info.dateField));
  let withoutDate = 0;
  if (dated) {
    const found = matched.filter(doc => dayOfDoc(doc) !== null);
    withoutDate = matched.length - found.length;
    matched = found.filter(doc => (from === undefined || dayOfDoc(doc) >= from) && (to === undefined || dayOfDoc(doc) <= to));
    const turn = order === 'newest' ? -1 : 1;
    // A stable sort: items of one day stay in the order of their names.
    if (order) matched = matched.sort((a, b) => turn * dayOfDoc(a).localeCompare(dayOfDoc(b)));
  }

  const row = doc => ({
    ...rowOf(type, doc),
    ...(dated && { date: dayOfDoc(doc) }),
    ...((dated || wantedStatus !== undefined) && info.statusField && doc[info.statusField] !== undefined
      && { status: doc[info.statusField] }),
  });
  return {
    status,
    result: { items: matched.slice(0, limit).map(row), matched: matched.length, ...(dated && { withoutDate }) },
  };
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
    description: 'Returns short rows (id, name and a few fields) of the items of one type whose name contains the text, and how many matched; an event is found by the name of its client too. '
      + 'Use it to find out whether an item exists or to get its id. It can search by dates, by status and in the Trash.',
    parameters: {
      type: 'object',
      properties: {
        type: typeParameter,
        text: { type: 'string', description: 'Part of the name of the item, as it would be stored; for an event, or of its client. Leave out to list all.' },
        limit: { type: 'integer', description: 'How many rows to return, 1 to ' + OPERATOR_FIND_MAX + '. ' + FIND_DEFAULT + ' when left out.' },
        from: { type: 'string', description: 'First day, YYYY-MM-DD, for types that have a date.' },
        to: { type: 'string', description: 'Last day, YYYY-MM-DD.' },
        order: { type: 'string', enum: ['newest', 'oldest'], description: 'Sort by date.' },
        status: { type: 'string', description: 'Only this status (for events: the stage), as it is stored.' },
        trash: { type: 'boolean', description: 'true to look in the Trash instead of the live items.' },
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
  ...lookupTools({ readList, apiError, factsMaxChars: OPERATOR_FACTS_MAX_CHARS }),
]);

/**
 * Skips the first `offset` rows of `items`, then drops whole rows from the end until the JSON of the result fits.
 * `leftOut` counts what comes after the rows shown.
 */
function capResult(result, max = OPERATOR_RESULT_MAX_CHARS, offset = 0) {
  if (!Array.isArray(result.items)) return result;
  const items = result.items.slice(offset);
  if (JSON.stringify({ ...result, items }).length <= max) return { ...result, items };
  let leftOut = 0;
  while (items.length > 0 && JSON.stringify({ ...result, items, leftOut }).length > max) {
    items.pop();
    leftOut += 1;
  }
  return { ...result, items, leftOut };
}

/** Runs one tool call of the model. A bad call or a refused read does not throw: the answer says `error`. */
async function runTool(name, args, { api, log, user, policy = defaultPolicy, now = new Date() }) {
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
  const role = user?.businessRole ?? 'staff';
  const allowed = policy.decide({ entity: null, kind: 'read', role });
  if (!allowed.ok) return finish({ error: allowed.error, ...(allowed.page && { page: allowed.page }) });
  // Plan 1056: a lookup also has a policy row of its own.
  if (tool.action) {
    const own = policy.decideAction(tool.action, role);
    if (!own.ok) {
      const money = own.error === 'forbidden' && policy.policyFor(tool.action)?.money;
      return finish({ error: money ? 'money_forbidden' : own.error, ...(own.page && { page: own.page }) });
    }
  }
  const parsed = tool.argsSchema.safeParse(args ?? {});
  if (!parsed.success) return finish({ error: 'bad_args' });
  const { status, result } = await tool.run(parsed.data, api, { policy, role, now });
  return finish(capResult(result, tool.maxChars, parsed.data.offset), status);
}

/** The tool declarations of the registry. */
function declarations() {
  return TOOLS.map(({ name, description, parameters }) => ({ name, description, parameters }));
}

module.exports = { TOOLS, runTool, declarations, readList, readTrash, apiError };
