'use strict';
/**
 * Plan 1008, plans since plan 1011: writes the steps of a plan after the member confirmed it. No model. The page sends
 * the plan back, so every step is checked from scratch; each write is the app's own data API as the caller, whose rules
 * decide it. Steps run in order and stop at the first failure; nothing is rolled back.
 * Logs carry ids, action ids, kinds, types, statuses, error codes and durations only.
 */
const { operatorPlanSchema } = require('../generated/schemas/ai-operator.schema');
const policyOfFile = require('../operator/policy');
const { checkFields, createDefaults } = require('../operator/registry');
const { can, moneyFieldsChanged } = require('../utils/permissions');
const { newId } = require('../utils/id');
const { readTrash } = require('./operator-tools');
const { findDuplicate, checkReferences, readItem, labelOf } = require('./operator-write-tools');

const RESERVE_MS = 60 * 60 * 1000;
const RESERVE_MAX = 5000;
/** The proposal ids used in this process, oldest first: `business:user:id` -> expiry. */
const used = new Map();

/** A proposal id works once for one member. */
function reserveInMemory(user) {
  return proposal => {
    const now = Date.now();
    for (const [key, until] of used) {
      if (until > now && used.size < RESERVE_MAX) break;
      used.delete(key);
    }
    const key = `${user?.businessId}:${user?.userId}:${proposal.id}`;
    if (used.has(key)) return { ok: false };
    used.set(key, now + RESERVE_MS);
    return { ok: true };
  };
}

const PERMISSION = Object.freeze({ create: 'create', update: 'edit', trash: 'delete', restore: 'delete' });
const TAKEN = ['PRODUCT_NAME_TAKEN', 'PHONE_TAKEN', 'TERM_KEY_TAKEN'];
const IN_USE = ['CLIENT_IN_USE', 'Product is used in one or more recipes'];

/** The error of a write the data API did not accept. */
function writeError({ status, body }) {
  if (status === 400) return 'invalid';
  if (status === 403) return body?.error === 'MODULE_OFF' ? 'module_off' : 'forbidden';
  if (status === 404) return 'not_found';
  if (status !== 409) return 'unavailable';
  if (TAKEN.includes(body?.error)) return 'already_exists';
  if (IN_USE.includes(body?.error)) return 'in_use';
  return body?.error === 'CLIENT_MERGED' ? 'not_restorable' : 'conflict';
}

const pathOf = (type, id) => '/data/' + type + (id === undefined ? '' : '/' + encodeURIComponent(id));

const mayDo = (user, kind, type, doc) =>
  can(user, type === 'taxonomyTerms' ? 'editTaxonomy' : PERMISSION[kind], { type, doc }).ok;

/** The checks of one step, the same as the tool's. @returns `{ error, status? }` or `{ action, fields, item? }`. */
async function checkStep(step, { api, user, policy }) {
  const { kind, type, targetId } = step;
  if (kind === 'special') return { error: 'invalid' };
  if ((kind === 'update' || kind === 'trash') && step.baseUpdatedAt === undefined) return { error: 'invalid' };
  let item;
  if (kind === 'update' || kind === 'trash') {
    const read = await readItem(api, type, targetId);
    if (read.failed) return { error: read.failed.error, status: read.status };
    item = read.item;
  }
  const writes = kind === 'create' || kind === 'update';
  const touchesMoney = writes && moneyFieldsChanged(type, item ?? {}, { ...item, ...step.fields });
  const allowed = policy.decide({ entity: type, kind, role: user?.businessRole, touchesMoney });
  if (!allowed.ok) return { error: allowed.error };
  const action = allowed.action.id;

  let fields = {};
  if (writes) {
    const checked = checkFields({ type, fields: step.fields, mode: kind, role: user.businessRole });
    if (!checked.ok) return { action, error: checked.error === 'bad_args' ? 'invalid' : checked.error };
    if (checked.missing.length) return { action, error: 'missing_fields' };
    if (!Object.keys(checked.fields).length) return { action, error: 'invalid' };
    fields = checked.fields;
  }
  if (kind !== 'restore' && !mayDo(user, kind, type, item)) return { action, error: 'forbidden' };
  return { action, fields, item };
}

async function create({ type }, { fields }, { api, writeApi }) {
  const unknown = await checkReferences(api, type, fields);
  if (unknown) return { error: unknown.result.error, status: unknown.status };
  const twin = await findDuplicate(api, type, fields);
  if (twin.failed) return { error: twin.failed.error, status: twin.status };
  if (twin.id !== undefined) return { error: 'already_exists', status: twin.status };
  // The member's values come last: a fixed default only fills what was not given.
  const answer = await writeApi.post(pathOf(type), { ...createDefaults(type), ...fields });
  const { status, body } = answer;
  // The data API answers a new client's known phone with the existing client and writes nothing.
  if (type === 'clients' && status === 200) return { error: 'already_exists', status };
  if (status !== 201 || !body?._id) return { error: writeError(answer), status };
  return { status, targetId: body._id, label: labelOf(type, fields), after: body, updatedAtAfter: body.updatedAt };
}

async function update({ type, targetId, baseUpdatedAt }, { fields, item }, { api, writeApi }) {
  if ((item.updatedAt ?? 0) !== baseUpdatedAt) return { error: 'changed_since' };
  const unknown = await checkReferences(api, type, fields);
  if (unknown) return { error: unknown.result.error, status: unknown.status };
  const twin = await findDuplicate(api, type, fields, item);
  if (twin.failed) return { error: twin.failed.error, status: twin.status };
  if (twin.id !== undefined) return { error: 'already_exists', status: twin.status };
  const answer = await writeApi.put(pathOf(type, targetId), fields);
  const { status, body } = answer;
  if (status !== 200) return { error: writeError(answer), status };
  const keys = Object.keys(fields);
  return {
    status,
    targetId,
    label: labelOf(type, { ...item, ...fields }),
    before: Object.fromEntries(keys.filter(key => Object.hasOwn(item, key)).map(key => [key, item[key]])),
    beforeAbsent: keys.filter(key => !Object.hasOwn(item, key)),
    after: body,
    updatedAtAfter: body?.updatedAt,
  };
}

async function trash({ type, targetId, baseUpdatedAt }, { item }, { writeApi }) {
  if ((item.updatedAt ?? 0) !== baseUpdatedAt) return { error: 'changed_since' };
  const answer = await writeApi.delete(pathOf(type, targetId));
  if (answer.status !== 200) return { error: writeError(answer), status: answer.status };
  return { status: answer.status, targetId, label: labelOf(type, item), updatedAtAfter: item.updatedAt };
}

async function restore({ type, targetId }, _checked, { api, writeApi, user }) {
  const { status, docs, failed } = await readTrash(api, type);
  if (failed) return { error: failed.error, status };
  const item = docs.find(doc => doc._id === targetId);
  if (!item) return { error: 'not_found', status };
  if (!mayDo(user, 'restore', type, item)) return { error: 'forbidden' };
  const answer = await writeApi.put(pathOf(type, targetId) + '/restore', {});
  if (answer.status !== 200) return { error: writeError(answer), status: answer.status };
  return {
    status: answer.status, targetId, label: labelOf(type, item), after: answer.body, updatedAtAfter: item.updatedAt,
  };
}

const WRITE_OF = Object.freeze({ create, update, trash, restore });

/** One step: the checks, the single-use id, then the write. */
async function runStep(step, index, ctx) {
  const checked = await checkStep(step, ctx);
  if (checked.error) return checked;
  const reserved = await ctx.reserve(step, index);
  if (!reserved.ok) return { action: checked.action, error: 'already_used' };
  const written = await WRITE_OF[step.kind](step, checked, ctx);
  return { ...written, action: checked.action, token: reserved.token };
}

/**
 * Takes `plan`, or one `proposal` that is wrapped in a plan of its own.
 * @returns `{ ok: true, planId, steps }` or `{ ok: false, error, failedStep?, done? }`.
 */
async function confirmPlan({
  plan, proposal, api, writeApi, user, log, policy = policyOfFile, reserve = reserveInMemory(user), onStep = () => {},
}) {
  const parsed = operatorPlanSchema.safeParse(plan ?? (proposal && { planId: newId(), steps: [proposal] }));
  if (!parsed.success) {
    log.warn({ event: 'operator.write.failed', action: null, kind: null, type: null, id: null, status: null, error: 'invalid', ms: 0 });
    return { ok: false, error: 'invalid' };
  }
  const { planId, steps } = parsed.data;
  const ctx = { api, writeApi, user, policy, reserve };
  const done = [];
  for (const [index, step] of steps.entries()) {
    const started = Date.now();
    const result = await runStep(step, index, ctx);
    const ms = Date.now() - started;
    const { action = null, token, error, status = null, before, beforeAbsent, after = null, updatedAtAfter } = result;
    const targetId = result.targetId ?? step.targetId;
    const logged = {
      event: error ? 'operator.write.failed' : 'operator.write.ok',
      action, kind: step.kind, type: step.type, id: targetId ?? null, status, error: error ?? null, ms,
    };
    if (error) log.warn(logged);
    else log.info(logged);
    await onStep({
      index, proposal: step, token, ok: !error, error, status, before, beforeAbsent, after, updatedAtAfter, ms,
    });
    if (error) return { ok: false, error, failedStep: index, done };
    done.push({ id: step.id, action, kind: step.kind, type: step.type, targetId, label: result.label });
  }
  return { ok: true, planId, steps: done };
}

module.exports = { confirmPlan };
