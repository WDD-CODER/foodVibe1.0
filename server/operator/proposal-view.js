'use strict';
/**
 * Plan 1014: what the card shows and the model never sees: the names of linked items, the Hebrew label of a special
 * action, and the page of an action that is switched off. It reads through a caller with `get` only, as the member, so a
 * card never holds a name the member may not read. The confirm step ignores all of it.
 * Plan 1059: it says which fields of a card can be changed and with which choices, and makes the answer buttons of a
 * question from the tool's own answer.
 * Plan 1058: it also shapes a row of the recent actions: what was done, on which item and its page, never a value.
 */
const { OPERATOR_LABEL_MAX, OPERATOR_CHOICES_MAX } = require('../generated/schemas/ai-operator.schema');
const { toBase, unitRatesFrom, SYSTEM_UNITS } = require('../generated/schemas/units/to-base');
const { WASTE_REASONS } = require('../generated/schemas/waste/waste-input.schema');
const { entityInfo, writableFields, takesNumber } = require('./registry');
const { WASTE_COLLECTION, WASTE_EDITABLE } = require('./special-actions');
const defaultPolicy = require('./policy');

const LINKS_MAX = 3;
const OPTIONS_MAX = 200;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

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

/** A number field: never below 0 (the registry refuses that), and above 0 when the schema refuses 0 too. */
const numberField = (takes, money) => ({
  kind: 'number',
  min: takes(0) ? 0 : Number.MIN_VALUE,
  ...(money && { money: true }),
});

const choiceField = (keys, current) => ({
  kind: 'choice', options: [...new Set([current, ...keys])].filter(key => typeof key === 'string' && key).slice(0, OPTIONS_MAX),
});

/**
 * The units a waste entry of this item may be given in: of a product those the app can convert it from, as the waste
 * route itself checks; of a preparation or a dish its own yield unit.
 */
function unitChoices(fields, item, terms) {
  if (!item) return [];
  if (fields.kind !== 'product') return [item.yieldUnit];
  const rates = unitRatesFrom(terms);
  const known = [
    item.baseUnit,
    ...(item.purchaseOptions ?? []).map(option => option.unitSymbol),
    ...Object.keys(SYSTEM_UNITS),
    ...terms.map(term => term.key),
  ];
  return known.filter(unit => unit && toBase(1, unit, item, rates) !== null);
}

/** What the card of a waste entry may change, by the list beside its schema. The day shows only when one was named. */
async function wasteEditable({ targetId, fields }, { read }) {
  const editable = {};
  for (const [name, kind] of Object.entries(WASTE_EDITABLE)) {
    if (fields[name] === undefined) continue;
    if (name === 'unit') {
      const [item, terms] = await Promise.all([
        read('/data/' + WASTE_COLLECTION[fields.kind] + '/' + encodeURIComponent(targetId)),
        read('/data/taxonomyTerms'),
      ]);
      const units = (Array.isArray(terms) ? terms : []).filter(term => term.kind === 'unit');
      editable.unit = choiceField(unitChoices(fields, item, units), fields.unit);
    } else if (name === 'reason') {
      editable.reason = choiceField(WASTE_REASONS, fields.reason);
    } else if (kind === 'number') {
      editable[name] = { kind, min: Number.MIN_VALUE };
    } else {
      editable[name] = { kind };
    }
  }
  return editable;
}

/** What the card of a create or a change may change, by the registry's field kinds and the member's write access. */
async function itemEditable({ type, fields }, { read, user }) {
  const writable = writableFields(type, user?.businessRole);
  const editable = {};
  for (const [name, value] of Object.entries(fields)) {
    const field = writable[name];
    if (!field) continue;
    if (field.kind === 'number') {
      editable[name] = numberField(number => takesNumber(type, name, number), field.money);
    } else if (field.day && ISO_DAY.test(value)) {
      editable[name] = { kind: 'date' };
    } else if (field.kind === 'enum') {
      editable[name] = choiceField(field.values, value);
    } else if (field.kind === 'key' && !field.of) {
      const terms = await read('/data/taxonomyTerms');
      // A unit with no rate cannot be converted to or from, so it is not offered.
      const keys = (Array.isArray(terms) ? terms : [])
        .filter(term => term.kind === field.keyFamily && (field.keyFamily !== 'unit' || term.gramRate > 0))
        .map(term => term.key);
      editable[name] = choiceField(keys, value);
    }
  }
  return editable;
}

/** `{}` for a send, an undo, a stage move, a cancelling, a trash and a restore: their cards stay text. */
async function editableOf(step, context) {
  if (step.action === 'D1') return wasteEditable(step, context);
  if (step.kind === 'create' || step.kind === 'update') return itemEditable(step, context);
  return {};
}

/**
 * The plan with `names` (path → the linked item's name) and `actionLabel` on the steps that have them. A read that fails
 * leaves its name out.
 */
async function decoratePlan(plan, { api, user, policy = defaultPolicy }) {
  const bodies = new Map();
  /** One read of the data API, once per path; `undefined` when it does not answer. */
  const read = path => {
    if (!bodies.has(path)) {
      bodies.set(path, api.get(path).then(({ status, body }) => (status === 200 ? body : undefined)));
    }
    return bodies.get(path);
  };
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
    const editable = await editableOf(step, { read, user });
    return {
      ...step,
      ...(Object.keys(names).length > 0 && { names }),
      ...(label && { actionLabel: label }),
      ...(shareNote && { shareNote }),
      ...(Object.keys(editable).length > 0 && { editable }),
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

/**
 * The found items of a tool answer the member is asked to choose from, as `{ id, name, facts }`; `null` for any other
 * answer. An answer of find_event with `alsoToday` is such a question too: the past event or one of today's.
 */
function candidatesOf(result) {
  const today = Array.isArray(result?.alsoToday) ? result.alsoToday : [];
  if (Array.isArray(result?.items) && (result.answer === 'ambiguous' || today.length > 0)) {
    const events = [...result.items, ...today];
    const manyDays = new Set(events.map(item => item.date)).size > 1;
    return events.map(({ _id, name, clientName, date, time }) => {
      const day = manyDays && ISO_DAY.test(date ?? '') ? date.split('-').reverse().join('.') : undefined;
      return { id: _id, name, facts: [clientName === name ? undefined : clientName, day, time] };
    });
  }
  if (result?.error === 'ambiguous' && Array.isArray(result.candidates)) {
    return result.candidates.map(({ id, key, name, text }) => ({ id: id ?? key, name: name ?? text, facts: [] }));
  }
  return null;
}

/** Every text inside a value, however deep. */
function textsOf(value) {
  if (typeof value === 'string') return [value];
  return value !== null && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : [];
}

/**
 * A question is settled when the model went on with exactly one of the found items: it named it in a later call, or the
 * same tool later answered with it.
 */
function isSettled(found, tool, later) {
  const used = new Set(later.flatMap(message => message.parts ?? []).flatMap(part => {
    if (part.type === 'tool_call') return textsOf(part.args);
    return part.type === 'tool_result' && part.name === tool ? textsOf(part.result) : [];
  }));
  return found.filter(one => used.has(one.id)).length === 1;
}

/**
 * The items of the turn's open question: every tool answer counts, not only the last one, since the model may look up
 * something else beside it. Of two open questions the later round wins, and in one round the first.
 */
function openQuestion(messages) {
  for (let at = messages.length - 1; at >= 0; at--) {
    for (const part of messages[at].parts ?? []) {
      if (part.type !== 'tool_result') continue;
      const found = candidatesOf(part.result);
      if (found?.length && !isSettled(found, part.name, messages.slice(at + 1))) return found;
    }
  }
  return [];
}

/**
 * Plan 1059: the answer buttons of a turn that asks which item is meant, at most six. They come from the tool's answer
 * only. Two with the same name get their detail into the text that is sent.
 * @param {object[]} messages as for `linksOf`.
 * @returns {{ label: string, detail?: string, text: string }[]}
 */
function choicesOf(messages) {
  const found = openQuestion(messages)
    .filter(one => typeof one.name === 'string' && one.name !== '')
    .slice(0, OPERATOR_CHOICES_MAX);
  const twins = name => found.filter(one => one.name === name).length > 1;
  return found.map(({ name, facts }) => {
    const label = name.slice(0, OPERATOR_LABEL_MAX);
    const detail = facts.filter(Boolean).join(' · ').slice(0, OPERATOR_LABEL_MAX);
    return { label, ...(detail && { detail }), text: detail && twins(name) ? `${label}, ${detail}` : label };
  });
}

/** The page of one item by its type; a type without a page of its own has none. */
const ITEM_PAGES = Object.freeze({
  products: id => '/inventory/edit/' + id,
  suppliers: id => '/suppliers/edit/' + id,
  equipment: id => '/inventory/equipment/edit/' + id,
  venues: id => '/venues/edit/' + id,
  clients: id => '/clients/' + id,
  recipes: id => '/recipe-builder/' + id,
  dishes: id => '/recipe-builder/' + id,
  menuEvents: id => '/menu-intelligence/' + id,
  purchaseOrders: id => '/receiving/' + id,
  conversations: id => '/inbox/' + id,
  wasteEntries: () => '/inventory/waste',
});

/** Where the item of a step is now: an item the step moved to the Trash, and did not get back, is in the Trash. */
function pageOfStep({ kind, type, targetId, undoneAt }) {
  const undone = undoneAt !== undefined;
  // A trash that was not taken back, a create or a restore that was: the item is in the Trash.
  if ((kind === 'trash' && !undone) || (['create', 'restore'].includes(kind) && undone)) return '/trash';
  if (!Object.hasOwn(ITEM_PAGES, type)) return undefined;
  if (type !== 'wasteEntries' && !targetId) return undefined;
  return ITEM_PAGES[type](encodeURIComponent(targetId ?? ''));
}

/** A step row of the log as the recent list shows it: no field value. */
function recentItem(step, { canUndo, noUndo, policy = defaultPolicy }) {
  const actionLabel = step.kind === 'special' ? policy.policyFor(step.action)?.label : undefined;
  const page = pageOfStep(step);
  return {
    stepId: step.proposalId,
    at: step.createdAt,
    kind: step.kind,
    type: step.type,
    label: step.label,
    ...(actionLabel && { actionLabel }),
    ...(page && { page }),
    undone: step.undoneAt !== undefined,
    canUndo,
    ...(noUndo && { noUndo: true }),
  };
}

module.exports = { decoratePlan, linksOf, choicesOf, recentItem };
