'use strict';
/**
 * Plan 1008: writes what the member confirmed. No model. Plan 1011: a plan of 1 to 20 steps, in order, stopping at the
 * first failure; the steps before it stay saved. The page sends the plan back, so each step is checked from scratch;
 * the write is the app's own data API as the caller, whose rules decide it.
 * Plan 1012: with `logHooks` a proposal id is taken in the action log and every step is a row of it.
 * Plan 1059: a refusal of one value names its field, so the card can mark it.
 * Logs carry ids, action ids, kinds, types, statuses, error codes and durations only.
 */
const { operatorPlanSchema, OPERATOR_JOB_IDLE_MS } = require('../generated/schemas/ai-operator.schema');
const { moneyFieldsChanged } = require('../utils/permissions');
const defaultPolicy = require('../operator/policy');
const actionLog = require('../operator/action-log');
const { checkFields, createDefaults } = require('../operator/registry');
const {
  SEND_ACTIONS, RECORD_ACTIONS, ID_SHAPE, isSend, isRecord, checkSpecialFields, verifySend, verifyRecord, mapAnswer,
} = require('../operator/special-actions');
const {
  findDuplicate, checkRefs, readItem, readTrash, labelOf, mayWrite, decideKind, isStored,
} = require('./operator-write-tools');

const SEND_TIMEOUT_MS = 20000;
/** Plan 1055: a card expires after the idle time of a job, with one minute of grace for the clocks. */
const CARD_FOR_MS = OPERATOR_JOB_IDLE_MS + 60 * 1000;
const USED_FOR_MS = 60 * 60 * 1000;
const USED_MAX = 5000;

/** `user:proposal` → when it was used, oldest first. The fallback for an action log that cannot be written. */
const used = new Map();

/** Takes a proposal id for this member; `{ ok: false }` when it was taken in the last hour. */
function reserveInMemory(user, proposal, now = Date.now()) {
  for (const [key, at] of used) {
    if (now - at < USED_FOR_MS && used.size < USED_MAX) break;
    used.delete(key);
  }
  const key = user.userId + ':' + proposal.id;
  if (used.has(key)) return { ok: false };
  used.set(key, now);
  return { ok: true };
}

const ALREADY_THERE = new Set(['PRODUCT_NAME_TAKEN', 'PHONE_TAKEN', 'TERM_KEY_TAKEN']);
const IN_USE = new Set(['CLIENT_IN_USE', 'Product is used in one or more recipes']);

/** Plan 1055: did the stored card wait too long? A card with no stored row, or a row that cannot be read, did not. */
const isExpiredCard = (row, now) => typeof row?.createdAt === 'number' && now - row.createdAt > CARD_FOR_MS;

/** The error of a write the data API did not accept. */
function writeError({ status, body }) {
  if (status === 400) return 'invalid';
  if (status === 403) return body?.error === 'MODULE_OFF' ? 'module_off' : 'forbidden';
  if (status === 404) return 'not_found';
  if (status !== 409) return 'unavailable';
  if (ALREADY_THERE.has(body?.error)) return 'already_exists';
  if (IN_USE.has(body?.error)) return 'in_use';
  return body?.error === 'CLIENT_MERGED' ? 'not_restorable' : 'conflict';
}

const itemPath = ({ type, targetId }) => '/data/' + type + '/' + encodeURIComponent(targetId);
const refusedBy = ({ status, failed }) => ({ status, error: failed.error, ...(failed.field && { field: failed.field }) });

/** Refusals about a value that name no field themselves. */
const FIELD_OF_ERROR = Object.freeze({ unit_not_convertible: 'unit' });

async function writeCreate({ type, fields }, { api, writeApi }) {
  const refs = await checkRefs(api, type, fields);
  if (refs.failed) return refusedBy(refs);
  const twin = await findDuplicate(api, type, fields);
  if (twin.failed) return refusedBy(twin);
  if (twin.id !== undefined) return { status: twin.status, error: 'already_exists' };
  // The member's values last: a default never replaces a value he gave.
  const answer = await writeApi.post('/data/' + type, { ...createDefaults(type), ...fields });
  const { status, body } = answer;
  // The data API answers a new client's known phone with the existing client and writes nothing.
  if (type === 'clients' && status === 200) return { status, error: 'already_exists' };
  if (status !== 201 || !body?._id) return { status, error: writeError(answer) };
  return { status, targetId: body._id, label: labelOf(type, fields), after: body, updatedAtAfter: body.updatedAt };
}

async function writeUpdate({ type, targetId, fields, item }, { api, writeApi }) {
  const refs = await checkRefs(api, type, fields, item);
  if (refs.failed) return refusedBy(refs);
  const twin = await findDuplicate(api, type, fields, item);
  if (twin.failed) return refusedBy(twin);
  if (twin.id !== undefined) return { status: twin.status, error: 'already_exists' };
  const answer = await writeApi.put(itemPath({ type, targetId }), fields);
  if (answer.status !== 200) return { status: answer.status, error: writeError(answer) };
  const keys = Object.keys(fields);
  return {
    status: answer.status,
    label: labelOf(type, { ...item, ...fields }),
    before: Object.fromEntries(keys.filter(key => isStored(item[key])).map(key => [key, item[key]])),
    beforeAbsent: keys.filter(key => !isStored(item[key])),
    after: answer.body,
    updatedAtAfter: answer.body?.updatedAt,
  };
}

async function writeTrash({ type, targetId, item }, { writeApi }) {
  const answer = await writeApi.delete(itemPath({ type, targetId }));
  if (answer.status !== 200) return { status: answer.status, error: writeError(answer) };
  return { status: answer.status, label: labelOf(type, item), updatedAtAfter: item.updatedAt };
}

async function writeRestore({ type, targetId, item }, { writeApi }) {
  const answer = await writeApi.put(itemPath({ type, targetId }) + '/restore', {});
  if (answer.status !== 200) return { status: answer.status, error: writeError(answer) };
  return { status: answer.status, label: labelOf(type, item), after: answer.body, updatedAtAfter: item.updatedAt };
}

const WRITERS = Object.freeze({ create: writeCreate, update: writeUpdate, trash: writeTrash, restore: writeRestore });
const CAN_ACTION = Object.freeze({ create: 'create', update: 'edit', trash: 'delete', restore: 'delete' });

/** The stored item a step is about: live, or in the Trash for a restore. */
async function readTarget(api, { kind, type, targetId }) {
  if (kind !== 'restore') return readItem(api, type, targetId);
  const { status, docs, failed } = await readTrash(api, type);
  if (failed) return { status, failed };
  const item = docs.find(doc => doc._id === targetId);
  return item ? { status, item } : { status, failed: { error: 'not_found' } };
}

/**
 * The checks every special action passes again before its route is called: its fields, the policy, the proposal id (used
 * once from here on) and `verify`, which prepares it anew. @returns `{ refused }` or `{ action, token, fresh }`.
 */
async function checkAgain(proposal, index, { api, user, policy, reserve, row, verify }) {
  const { action, targetId } = proposal;
  if (!user) return { refused: { error: 'forbidden' } };
  const checked = checkSpecialFields(action, proposal.fields);
  if (!checked.ok || proposal.type !== row.type || !ID_SHAPE.test(targetId ?? '')) {
    const field = checked.field ?? checked.fields?.[0];
    return { refused: { error: 'invalid', ...(!checked.ok && typeof field === 'string' && { field }) } };
  }
  const allowed = policy.decideAction(action, user.businessRole);
  if (!allowed.ok) return { refused: { action, error: allowed.error } };
  const { ok, token } = await reserve(proposal, index);
  if (!ok) return { refused: { action, error: 'already_used' } };
  const verified = await verify({ api, proposal: { ...proposal, fields: checked.fields }, user });
  if (!verified.ok) {
    const field = verified.error === 'invalid' && proposal.fields.wastedOn ? 'wastedOn' : undefined;
    return { refused: { action, token, targetId, error: verified.error, ...(field && { field }) } };
  }
  return { action, token, fresh: verified.fresh };
}

/**
 * Plan 1017: one send, checked again from scratch, then the one call of the app's own route. The card's `preview` is
 * only compared with a fresh one. @returns `{ error }` or `{ targetId, label, … }`, with `action`.
 */
async function runSend(proposal, index, ctx) {
  const { targetId } = proposal;
  const send = SEND_ACTIONS[proposal.action];
  const { refused, action, token, fresh } = await checkAgain(proposal, index, { ...ctx, row: send, verify: verifySend });
  if (refused) return refused;
  const { writeApi } = ctx;
  const { method, path, body } = send.request({ targetId, fields: fresh.fields, preview: fresh.preview });
  const answer = method === 'put'
    ? await writeApi.put(path, body)
    : await writeApi.post(path, body, { timeoutMs: SEND_TIMEOUT_MS });
  const error = mapAnswer(answer.status, answer.body);
  const done = { action, token, targetId, label: fresh.label, status: answer.status };
  return error ? { ...done, error } : { ...done, before: {}, after: { sent: true } };
}

/**
 * Plan 1027: a waste entry or a stage move, checked again from scratch, then the one call of the app's own route. The log
 * gets the id and the `updatedAt` of what the route wrote. @returns `{ error }` or `{ targetId, label, … }`, with `action`.
 */
async function runRecord(proposal, index, ctx) {
  const { targetId } = proposal;
  const record = RECORD_ACTIONS[proposal.action];
  const { refused, action, token, fresh } = await checkAgain(proposal, index, { ...ctx, row: record, verify: verifyRecord });
  if (refused) return refused;
  const { method, path, body } = record.request({ targetId, fields: fresh.fields });
  const answer = await ctx.writeApi[method](path, body);
  const done = { action, token, targetId, label: fresh.label, status: answer.status };
  const mapped = mapAnswer(answer.status, answer.body);
  // The words of these two are about a message.
  const error = ['too_soon', 'send_failed'].includes(mapped) ? 'unavailable' : mapped;
  if (error) return { ...done, error };
  return {
    ...done,
    targetId: answer.body?._id ?? targetId,
    before: fresh.before ?? {},
    // Plan 1057: the entry stores a time; the day the member named stays a fact of the job, so a correction keeps it.
    after: fresh.fields.wastedOn ? { ...answer.body, wastedOn: fresh.fields.wastedOn } : answer.body,
    updatedAtBefore: fresh.baseUpdatedAt,
    updatedAtAfter: answer.body?.updatedAt,
  };
}

/** One step, checked again from scratch and written. @returns `{ error }` or `{ targetId, label, … }`, with `action`. */
async function runStep(proposal, index, ctx) {
  const { api, user, policy, reserve } = ctx;
  const { kind, type, targetId, baseUpdatedAt } = proposal;
  const role = user?.businessRole;
  if (isSend(proposal)) return runSend(proposal, index, ctx);
  if (isRecord(proposal)) return runRecord(proposal, index, ctx);
  if (!WRITERS[kind]) return { error: 'invalid' };
  if (!user) return { error: 'forbidden' };
  const mayAtAll = decideKind({ policy, type, kind, role });
  if (!mayAtAll.ok) return { error: mayAtAll.error };

  let step = { type, targetId, fields: {} };
  if (kind === 'create' || kind === 'update') {
    const checked = checkFields({ type, fields: proposal.fields, mode: kind, role });
    if (!checked.ok) return { error: checked.error === 'bad_args' ? 'invalid' : checked.error, field: checked.field };
    if (checked.missing?.length > 0) return { error: 'missing_fields', field: checked.missing[0] };
    if (Object.keys(checked.fields).length === 0) return { error: 'invalid' };
    step.fields = checked.fields;
  }
  if ((kind === 'update' || kind === 'trash') && typeof baseUpdatedAt !== 'number') return { error: 'invalid' };

  if (kind !== 'create') {
    const read = await readTarget(api, proposal);
    if (read.failed?.error === 'not_found') {
      // A step on an item that is not there was tried: it takes its id and gets a row.
      const held = await reserve(proposal, index);
      const answer = held.ok ? refusedBy(read) : { error: 'already_used' };
      return { action: mayAtAll.action.id, token: held.token, ...answer };
    }
    if (read.failed) return refusedBy(read);
    step = { ...step, item: read.item };
  }
  const { item } = step;
  const touchesMoney = moneyFieldsChanged(type, item ?? {}, { ...item, ...step.fields });
  const allowed = kind === 'trash' || kind === 'restore'
    ? mayAtAll
    : policy.decide({ entity: type, kind, role, touchesMoney });
  if (!allowed.ok) return { error: allowed.error };
  const action = allowed.action.id;
  if (!mayWrite(user, CAN_ACTION[kind], type, item)) return { action, error: 'forbidden' };

  const { ok, token } = await reserve(proposal, index);
  if (!ok) return { action, error: 'already_used' };
  if ((kind === 'update' || kind === 'trash') && (item.updatedAt ?? 0) !== baseUpdatedAt) {
    return { action, token, error: 'changed_since' };
  }
  return { targetId, updatedAtBefore: item?.updatedAt, ...await WRITERS[kind](step, ctx), action, token };
}

/**
 * @param {object} ctx `reserve(proposal, index)` answers `{ ok, token? }` (default: once per member and hour, in memory);
 *   `onStep(result)` is called after each step that was tried.
 * @returns `{ ok: true, planId, steps }` or `{ ok: false, error, failedStep?, done }`.
 */
async function confirmPlan({
  plan, api, writeApi, user, log, policy = defaultPolicy,
  reserve = proposal => reserveInMemory(user, proposal), onStep = () => {}, isExpired = async () => false,
}) {
  const parsed = operatorPlanSchema.safeParse(plan);
  if (!parsed.success) {
    log.warn({ event: 'operator.write.failed', action: null, kind: null, type: null, id: null, status: null, error: 'invalid', ms: 0 });
    return { ok: false, error: 'invalid', done: [] };
  }
  // Before the first write, so an old plan is never half done.
  if (await isExpired(parsed.data.steps)) {
    log.warn({ event: 'operator.write.failed', action: null, kind: null, type: null, id: null, status: null, error: 'expired', ms: 0 });
    return { ok: false, error: 'expired', done: [] };
  }
  const done = [];
  for (const [index, proposal] of parsed.data.steps.entries()) {
    const { kind, type } = proposal;
    const started = Date.now();
    const result = await runStep(proposal, index, { api, writeApi, user, policy, reserve });
    const { action = null, status = null, error = null, targetId, token } = result;
    const field = error ? result.field ?? FIELD_OF_ERROR[error] : undefined;
    const ms = Date.now() - started;
    const fields = {
      event: error ? 'operator.write.failed' : 'operator.write.ok', action, kind, type, id: targetId ?? null, status, error, ms,
    };
    if (error) log.warn(fields);
    else log.info(fields);
    // What a send said, and to whom, never reaches the log.
    const logged = isSend(proposal) ? { ...proposal, fields: {}, preview: undefined } : proposal;
    await onStep({
      index, proposal: logged, token, ok: !error, error, status, action: action ?? undefined,
      targetId, label: result.label, updatedAtBefore: result.updatedAtBefore,
      before: result.before, beforeAbsent: result.beforeAbsent, after: result.after ?? null,
      updatedAtAfter: result.updatedAtAfter, ms,
    });
    if (error) return { ok: false, error, failedStep: index, done, ...(field && { field }) };
    done.push({ id: proposal.id, action, kind, type, targetId, label: result.label });
  }
  return { ok: true, planId: parsed.data.planId, steps: done };
}

/** The `reserve` and `onStep` of `confirmPlan` that keep the action log (plan 1012). */
function logHooks({ user, planId, requestId, log, now = Date.now() }) {
  return {
    isExpired: async steps => {
      for (const { id } of steps) {
        if (isExpiredCard(await actionLog.proposalRow({ user, id, log }), now)) return true;
      }
      return false;
    },
    reserve: async (proposal, index) => {
      const held = await actionLog.beginStep({ user, planId, proposal, index, requestId, log });
      return held.degraded ? reserveInMemory(user, proposal) : held;
    },
    onStep: result => actionLog.finishStep({ user, token: result.token, result, log }),
  };
}

module.exports = {
  confirmPlan, logHooks, writeError, readTarget, isExpiredCard, _resetUsedForTests: () => used.clear(),
};
