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

const DICTIONARY = (() => {
  try {
    return require('../../public/assets/data/dictionary.json');
  } catch {
    return {};
  }
})();

const word = key => DICTIONARY.general?.[key] ?? DICTIONARY.units?.[key];

/** Plan 1057: "40% מתוך 30 ק״ג שהתקבלו = 12 ק״ג", from the same numbers the amount was made of. */
function shareSentence({ share, fields }) {
  const template = word(`op_share_${share.source}`);
  if (!template) return undefined;
  const unit = DICTIONARY.units?.[share.unit] ?? word(share.unit) ?? share.unit;
  const marks = { percent: share.percent, base: share.base, amount: fields.quantity, unit };
  return template.replace(/\{(percent|base|amount|unit)\}/g, (_, mark) => String(marks[mark]));
}

/** The linked items of a step: `[{ path, type, id }]`; the old value of an update has the path `before.<path>`. */
function linkedItems({ type, fields, before = {} }) {
  const linked = Object.entries(entityInfo(type)?.fields ?? {}).filter(([, field]) => field.kind === 'link');
  const inValues = (values, prefix) => linked
    .filter(([path]) => typeof values[path] === 'string' && values[path] !== '')
    .map(([path, field]) => ({ path: prefix + path, type: field.linkType, id: values[path] }));
  // Plan 1057: a waste entry is no type of the registry's links; its event is named here.
  const event = type === 'wasteEntries' && typeof fields.eventId === 'string'
    ? [{ path: 'eventId', type: 'menuEvents', id: fields.eventId }] : [];
  return [...inValues(fields, ''), ...inValues(before, 'before.'), ...event];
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
    const shareNote = step.share && shareSentence(step);
    return {
      ...step,
      ...(Object.keys(names).length > 0 && { names }),
      ...(label && { actionLabel: label }),
      ...(shareNote && { shareNote }),
    };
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
 * @param {object[]} messages what the model was last asked with; the tool answers follow the calls they answer.
 * @returns {{ label: string, page: string }[]}
 */
function linksOf(messages, { policy = defaultPolicy } = {}) {
  const links = new Map();
  messages.forEach((message, at) => {
    const answers = (message.parts ?? []).filter(part => part.type === 'tool_result');
    if (answers.length === 0) return;
    const calls = (messages[at - 1]?.parts ?? []).filter(part => part.type === 'tool_call');
    answers.forEach(({ result }, index) => {
      if (result?.error !== 'action_off' || !result.page || !calls[index]) return;
      const label = rowOfCall(calls[index], policy)?.label;
      if (label) links.set(label + result.page, { label, page: result.page });
    });
  });
  return [...links.values()].slice(0, LINKS_MAX);
}

module.exports = { decoratePlan, linksOf };
