'use strict';
/**
 * Plan 1013: the tools of the two-stage turn: `load_skill` (answered by the turn itself) and the three resolvers, which
 * read through a caller with `get` only. Logs carry the tool name, the status and the duration only: never the member's
 * words or a name.
 */
const {
  OPERATOR_KEY_FAMILIES, resolveWeekdaysArgsSchema,
} = require('../generated/schemas/ai-operator-skill.schema');
const { OPERATOR_READ_TYPES } = require('../generated/schemas/ai-operator.schema');
const { resolveWeekdays, resolveKey, resolveItem } = require('./resolvers');

/** What the model may call before it has loaded a skill: none of them changes anything without a card. */
const STAGE_ONE_TOOLS = Object.freeze([
  'load_skill', 'find_items', 'get_item', 'count_items', 'find_event', 'my_actions_today', 'undo_last',
]);

const textParameter = description => ({ type: 'string', description });

const DECLARATIONS = Object.freeze([
  {
    name: 'load_skill',
    description: 'Gives the steps, the questions to ask and the tools of one task. '
      + 'Call it first, before you add, change, move to the Trash, restore or do anything else than reading.',
    parameters: {
      type: 'object',
      properties: { id: textParameter('An id from the skill list.') },
      required: ['id'],
    },
  },
  {
    name: 'resolve_key',
    description: 'Turns a word of the member (a unit, category, allergen, event type, serving type, label or waste reason) '
      + 'into the key the app stores. Use it for every such value; when it answers unknown or ambiguous, ask the member.',
    parameters: {
      type: 'object',
      properties: {
        family: { type: 'string', enum: [...OPERATOR_KEY_FAMILIES], description: 'Which list the word belongs to.' },
        text: textParameter('The word as the member wrote it.'),
      },
      required: ['family', 'text'],
    },
  },
  {
    name: 'resolve_weekdays',
    description: 'Turns the words of the member about days of the week into numbers, 0 = Sunday to 6 = Saturday. '
      + 'Use it for every phrase about days; when it answers unclear, ask the member which days.',
    parameters: {
      type: 'object',
      properties: { text: textParameter('Only the words about the days, as the member wrote them.') },
      required: ['text'],
    },
  },
  {
    name: 'resolve_item',
    description: 'Gives the id and the full stored name of the item of one type with this name; match says exact or near. '
      + 'Use it to link an item to another; when it answers not_found or ambiguous, ask the member.',
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: [...OPERATOR_READ_TYPES], description: 'Which kind of item.' },
        name: textParameter('The whole name of the item.'),
      },
      required: ['type', 'name'],
    },
  },
]);

const RUNNERS = Object.freeze({
  resolve_weekdays: args => {
    const parsed = resolveWeekdaysArgsSchema.safeParse(args ?? {});
    return parsed.success ? resolveWeekdays(parsed.data.text) : { error: 'bad_args' };
  },
  resolve_key: resolveKey,
  resolve_item: resolveItem,
});

const RESOLVER_NAMES = new Set(Object.keys(RUNNERS));

/** The Gemini function declarations of the skill tools. */
const skillDeclarations = () => DECLARATIONS.map(declaration => ({ ...declaration }));

/** Runs one resolver call of the model. A bad call or a refused read does not throw: the answer says `error`. */
async function runSkillTool(name, args, { api, user, log }) {
  const started = Date.now();
  const known = RESOLVER_NAMES.has(name);
  const result = known ? await RUNNERS[name](args, { api, user }) : { error: 'unknown_tool' };
  const failed = Boolean(result.error);
  const fields = {
    event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
    tool: known ? name : 'unknown',
    status: result.error ?? null,
    ms: Date.now() - started,
  };
  if (failed) log.warn(fields);
  else log.info(fields);
  return result;
}

module.exports = { STAGE_ONE_TOOLS, RESOLVER_NAMES, skillDeclarations, runSkillTool };
