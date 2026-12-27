'use strict';
/**
 * Plan 1014: what the card shows and the model never sees: the names of linked items, the Hebrew label of a special
 * action, and the page of an action that is switched off. It reads through a caller with `get` only, as the member, so a
 * card never holds a name the member may not read. The confirm step ignores all of it.
 */
const { OPERATOR_LABEL_MAX } = require('../generated/schemas/ai-operator.schema');
const { entityInfo } = require('./registry');
const defaultPolicy = require('./policy');

const LINKS_MAX = 3;

/** The linked items of a step: `[{ path, type, id }]`; the old value of an update has the path `before.<path>`. */
function linkedItems({ type, fields, before = {} }) {
  const linked = Object.entries(entityInfo(type)?.fields ?? {}).filter(([, field]) => field.kind === 'link');
  const inValues = (values, prefix) => linked
    .filter(([path]) => typeof values[path] === 'string' && values[path] !== '')
    .map(([path, field]) => ({ path: prefix + path, type: field.linkType, id: values[path] }));
  return [...inValues(fields, ''), ...inValues(before, 'before.')];
}

/**
 * The plan with `names` (path → the linked item's name) and `actionLabel` on the steps that have them. A read that fails
 * leaves its name out.
 */
async function decoratePlan(plan, { api, policy = defaultPolicy }) {
  const reads = new Map();
  const nameOf = ({ type, id }) => {
    const key = type + '/' + encodeURIComponent(id);
    if (!reads.has(key)) {
      reads.set(key, api.get('/data/' + key).then(({ status, body }) => {
        const name = status === 200 ? body?.[entityInfo(type)?.nameField] : undefined;
        return typeof name === 'string' ? name.slice(0, OPERATOR_LABEL_MAX) : undefined;
      }));
    }
    return reads.get(key);
  };
  const steps = await Promise.all(plan.steps.map(async step => {
    const found = await Promise.all(linkedItems(step).map(async link => [link.path, await nameOf(link)]));
    const names = Object.fromEntries(found.filter(([, name]) => name));
    const label = step.kind === 'special' ? policy.policyFor(step.action)?.label : undefined;
    return { ...step, ...(Object.keys(names).length > 0 && { names }), ...(label && { actionLabel: label }) };
  }));
  return { ...plan, steps };
}

/** The policy row a tool call of the model asked for. */
function rowOfCall({ name, args }, policy) {
  if (name === 'undo_last') return policy.policyFor('L1');
  const kind = /^propose_(\w+)$/.exec(name)?.[1];
  const rows = policy.actionsFor(kind ? { entity: args?.type ?? null, kind } : { entity: null, kind: 'read' });
  return rows.find(row => row.mode === 'off') ?? rows[0];
}

/**
 * One link per tool answer `action_off` of the turn, at most three, without repeats.
 * @param {object[]} contents what the model was last asked with; the tool answers follow the calls they answer.
 * @returns {{ label: string, page: string }[]}
 */
function linksOf(contents, { policy = defaultPolicy } = {}) {
  const links = new Map();
  contents.forEach((content, at) => {
    const answers = (content.parts ?? []).filter(part => part.functionResponse);
    if (answers.length === 0) return;
    const calls = (contents[at - 1]?.parts ?? []).filter(part => part.functionCall);
    answers.forEach(({ functionResponse: { response } }, index) => {
      if (response?.error !== 'action_off' || !response.page || !calls[index]) return;
      const label = rowOfCall(calls[index].functionCall, policy)?.label;
      if (label) links.set(label + response.page, { label, page: response.page });
    });
  });
  return [...links.values()].slice(0, LINKS_MAX);
}

module.exports = { decoratePlan, linksOf };
