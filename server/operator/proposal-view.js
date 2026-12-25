'use strict';
/**
 * Plan 1014: what the card and the thread need in words and a proposal does not carry: the name of a linked item, the
 * Hebrew label of a special action, and where to go when an action is off. It only reads, through the caller's own API,
 * so a name the member may not read is never added. Nothing here is ever written.
 */
const { entityInfo } = require('./registry');
const policy = require('./policy');
const {
  OPERATOR_LABEL_MAX, OPERATOR_ACTION_LABEL_MAX, OPERATOR_LINKS_MAX,
} = require('../generated/schemas/ai-operator.schema');

/** The kind of change each propose tool asks for. */
const KIND_OF_TOOL = Object.freeze({
  propose_create: 'create', propose_update: 'update', propose_trash: 'trash', propose_restore: 'restore',
});

async function readName(api, type, id) {
  const { status, body } = await api.get('/data/' + type + '/' + encodeURIComponent(id));
  const name = status === 200 ? body?.[entityInfo(type)?.nameField] : undefined;
  return typeof name === 'string' && name ? name.slice(0, OPERATOR_LABEL_MAX) : undefined;
}

/** `path` for a new value and `before.path` for the old one, of every link field. */
async function namesOf(step, nameOf) {
  const fields = entityInfo(step.type)?.fields ?? {};
  const links = [['', step.fields], ['before.', step.before ?? {}]].flatMap(([prefix, values]) => Object.entries(values)
    .filter(([path, id]) => fields[path]?.kind === 'link' && typeof id === 'string' && id)
    .map(([path, id]) => ({ key: prefix + path, type: fields[path].linkType, id })));
  const found = await Promise.all(links.map(async ({ key, type, id }) => [key, await nameOf(type, id)]));
  return Object.fromEntries(found.filter(([, name]) => name !== undefined));
}

async function decorateStep(step, nameOf) {
  const names = await namesOf(step, nameOf);
  const label = step.kind === 'special' ? policy.policyFor(step.action)?.label : undefined;
  if (Object.keys(names).length === 0 && !label) return step;
  return {
    ...step,
    ...(Object.keys(names).length > 0 && { names }),
    ...(label && { actionLabel: label.slice(0, OPERATOR_ACTION_LABEL_MAX) }),
  };
}

/** The plan with `names` and `actionLabel` on the steps that have them. One read per linked item. */
async function decoratePlan(plan, { api }) {
  const reads = new Map();
  const nameOf = (type, id) => {
    const key = type + '/' + id;
    if (!reads.has(key)) reads.set(key, readName(api, type, id));
    return reads.get(key);
  };
  return { ...plan, steps: await Promise.all(plan.steps.map(step => decorateStep(step, nameOf))) };
}

/** The Hebrew label of the action a refused tool call asked for, or `undefined`. */
function labelOfCall({ name, args }) {
  if (name === 'undo_last') return policy.policyFor('L1')?.label;
  const kind = KIND_OF_TOOL[name];
  if (!kind) return undefined;
  const rows = policy.actionsFor({ entity: args?.type, kind });
  return (rows.find(row => row.mode === 'off') ?? rows[0])?.label;
}

/**
 * One link per tool call of the turn that was answered `action_off` with a page, at most 3 and none twice. `contents`
 * are those of the last request to the model: each answer of tools follows the content that called them, in order.
 */
function offLinks(contents) {
  const links = new Map();
  contents.forEach((content, index) => {
    const calls = (contents[index - 1]?.parts ?? []).filter(part => part.functionCall);
    (content.parts ?? []).filter(part => part.functionResponse).forEach((part, position) => {
      const { response } = part.functionResponse;
      if (response?.error !== 'action_off' || !response.page || !calls[position]) return;
      const label = labelOfCall(calls[position].functionCall)?.slice(0, OPERATOR_ACTION_LABEL_MAX);
      if (label) links.set(label + ' ' + response.page, { label, page: response.page });
    });
  });
  return [...links.values()].slice(0, OPERATOR_LINKS_MAX);
}

module.exports = { decoratePlan, offLinks };
