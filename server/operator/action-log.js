'use strict';
/**
 * Plan 1012: the assistant's action log, collection `assistantActions`. One row per proposal, per executed step and per
 * undo; rows go by themselves after 30 days. Every query is scoped by the business and the member of the signed token.
 * No function throws: a log that cannot be written or read never stops the work of the member.
 * The app log carries ids and codes only, never a value of the member's data.
 */
const mongoose = require('mongoose');
const { isDeepStrictEqual } = require('node:util');
const { z } = require('zod');
const { assistantActionSchema } = require('../generated/schemas/entities/assistant-action.schema');
const { scopeFilter } = require('../utils/business-scope');
const { newId } = require('../utils/id');
const { isSend } = require('./special-actions');

const COLLECTION = 'assistantActions';
/** Plan 1013: a row also says which version of the prompt made the proposal; `skill` is the entity schema's own field. */
const rowSchema = assistantActionSchema.extend({ promptVersion: z.number().int().positive().optional() });
/** The key under which a proposal carries `{ promptVersion, skill? }` from the turn to its log row. */
const LOG_META = Symbol('operator.logMeta');
const KEPT_FOR_MS = 30 * 24 * 60 * 60 * 1000;
const UNDO_FOR_MS = 24 * 60 * 60 * 1000;
const TODAY_MAX = 30;
const RECENT_DAYS = 30;
const RECENT_MAX = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const UNDOABLE_KINDS = ['create', 'update', 'trash', 'restore'];
/** Plan 1055: the steps the chat can take back: those kinds, and a waste entry (D1). */
const UNDOABLE = Object.freeze([{ kind: { $in: UNDOABLE_KINDS } }, { kind: 'special', action: 'D1' }]);
/** Plan 1055: how many steps of the last job the model is told. */
const FACT_STEPS_MAX = 5;
const DUPLICATE_KEY = 11000;
/** Plan 1059: refusals of a value, after which nothing was written: the member may correct the card and confirm again. */
const CORRECTABLE = Object.freeze(['invalid', 'unit_not_convertible', 'unknown_key', 'missing_fields']);
const TIME_ZONE = 'Asia/Jerusalem';

const rows = () => mongoose.connection.db.collection(COLLECTION);
/** The rows of this member in this business. */
const mine = user => ({ ...scopeFilter({ user }), userId: String(user.userId) });
const toolOf = kind => (UNDOABLE_KINDS.includes(kind) ? 'propose_' + kind : 'undo_last');

/** A JSON copy without `undefined`, which the database would store as `null`. */
const plain = value => JSON.parse(JSON.stringify(value));
const filled = object => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));
const hasKeys = object => Boolean(object) && Object.keys(object).length > 0;

/** `values` when the row can hold them, else nothing: a row without its values is better than no row. */
const fitting = (key, values) => (hasKeys(values) && assistantActionSchema.shape[key].safeParse(plain(values)).success
  ? plain(values)
  : undefined);

function warn(log, op, error) {
  // Never the message: a database error names the values it refused.
  log?.warn({ event: 'operator.log.failed', kind: op, error: String(error?.code ?? error?.name ?? 'unknown') });
}

function baseRow({ user, requestId, now }) {
  return {
    _id: newId(),
    businessId: scopeFilter({ user }).businessId,
    userId: String(user.userId),
    requestId: requestId === undefined || requestId === null ? undefined : String(requestId).slice(0, 80),
    createdAt: now,
    expiresAt: new Date(now + KEPT_FOR_MS),
  };
}

/** Checks a row by its schema and inserts it. Throws; every caller catches. */
async function insert(row) {
  const doc = filled(row);
  rowSchema.parse(doc);
  await rows().insertOne(doc);
  return doc._id;
}

/** Checks the changed row by its schema and writes the change. Throws; every caller catches. */
async function change(filter, changes) {
  const current = await rows().findOne(filter);
  if (!current) return false;
  const set = filled(changes);
  rowSchema.parse({ ...current, ...set });
  const { matchedCount } = await rows().updateOne(filter, { $set: set });
  return matchedCount === 1;
}

const proposalFields = (proposal, index) => ({
  proposalId: proposal.id,
  stepIndex: index,
  action: proposal.action,
  kind: proposal.kind,
  tool: toolOf(proposal.kind),
  type: proposal.type,
  targetId: proposal.targetId,
  label: proposal.label,
  // Plan 1017: the message of a send is never kept.
  args: isSend(proposal) ? undefined : fitting('args', proposal.fields),
});

/** A `proposal` row per step of a plan, or one row for an undo card (`undo.targetStepId` is its step). */
async function logProposals({ user, plan, undo, model, requestId, log, now = Date.now() }) {
  try {
    const list = undo ? [undo] : plan?.steps ?? [];
    for (const [index, { targetStepId, ...proposal }] of list.entries()) {
      await insert({
        ...baseRow({ user, requestId, now }),
        ...proposalFields(proposal, index),
        ...(undo ? { action: 'L1', tool: 'undo_last', targetStepId } : { planId: plan.planId }),
        row: 'proposal',
        model,
        ...proposal[LOG_META],
      });
    }
  } catch (err) {
    warn(log, 'proposal', err);
  }
}

/**
 * Takes the proposal id for good: the unique index allows one step row per business and proposal id.
 * @returns `{ ok: true, token }`, `{ ok: false, error: 'already_used' }`, or `degraded` when the log cannot be written.
 */
async function beginStep({ user, planId, proposal, index, requestId, log, now = Date.now() }) {
  try {
    const token = await insert({
      ...baseRow({ user, requestId, now }),
      ...proposalFields(proposal, index),
      row: 'step',
      planId,
      ok: null,
      startedAt: now,
    });
    return { ok: true, token };
  } catch (err) {
    if (err?.code === DUPLICATE_KEY) {
      const token = isSend(proposal) ? null : await retake({ user, proposalId: proposal.id, log, now });
      return token ? { ok: true, token } : { ok: false, error: 'already_used' };
    }
    warn(log, 'begin', err);
    return { ok: true, token: null, degraded: true };
  }
}

/** The step row of a refused value, taken again; `null` when the proposal's step is any other. */
async function retake({ user, proposalId, log, now }) {
  try {
    const filter = { ...mine(user), proposalId, row: 'step', ok: false, error: { $in: CORRECTABLE } };
    const row = await rows().findOne(filter);
    if (!row) return null;
    const { matchedCount } = await rows().updateOne(
      { ...filter, _id: row._id }, { $set: { ok: null, startedAt: now }, $unset: { error: '', status: '' } },
    );
    return matchedCount === 1 ? row._id : null;
  } catch (err) {
    warn(log, 'retake', err);
    return null;
  }
}

/**
 * Plan 1059: per step, the names of the fields whose value differs from the stored card. Names only. A step without a
 * stored card (a send, a log that cannot be read) is left out.
 */
async function editedFields({ user, steps, log }) {
  const edited = [];
  for (const step of steps) {
    const card = await proposalRow({ user, id: step.id, log });
    if (!card?.args || isSend(step)) continue;
    const sent = plain(step.fields);
    const names = [...new Set([...Object.keys(card.args), ...Object.keys(sent)])]
      .filter(name => !isDeepStrictEqual(card.args[name], sent[name]));
    if (names.length > 0) edited.push({ id: step.id, action: card.action, fields: names });
  }
  return edited;
}

/** Completes a step row with what happened. `result.proposal` narrows `after` to the keys the member changed. */
async function finishStep({ user, token, result, log }) {
  if (!token) return;
  try {
    const filter = { ...mine(user), _id: token, row: 'step' };
    const current = await rows().findOne(filter);
    if (!current) return;
    const card = await rows().findOne({ ...mine(user), proposalId: current.proposalId, row: 'proposal' });
    // A send has no changed values: its `after` is `{ sent: true }`, kept whole.
    const keys = result.proposal && !isSend(result.proposal) ? Object.keys(result.proposal.fields) : null;
    const after = keys && result.after
      ? Object.fromEntries(keys.filter(key => result.after[key] !== undefined).map(key => [key, result.after[key]]))
      : result.after;
    await change(filter, {
      ok: result.ok,
      status: result.status ?? null,
      error: result.error ?? undefined,
      action: result.action ?? undefined,
      targetId: result.targetId ?? undefined,
      label: result.label ?? undefined,
      before: fitting('before', result.before),
      after: fitting('after', after),
      beforeAbsent: result.beforeAbsent?.length ? result.beforeAbsent : undefined,
      updatedAtBefore: result.updatedAtBefore,
      updatedAtAfter: result.updatedAtAfter,
      ms: result.ms,
      model: card?.model,
    });
  } catch (err) {
    warn(log, 'finish', err);
  }
}

/** The member's newest step that can still be undone, `null` when there is none, `{ unavailable }` on a failed read. */
async function lastUndoable({ user, log, now = Date.now() }) {
  try {
    const [step] = await rows()
      .find({
        ...mine(user), row: 'step', ok: true, $or: UNDOABLE, undoneAt: { $exists: false },
        createdAt: { $gt: now - UNDO_FOR_MS },
      })
      .sort({ createdAt: -1, stepIndex: -1 })
      .limit(1)
      .toArray();
    return step ?? null;
  } catch (err) {
    warn(log, 'last', err);
    return { unavailable: true };
  }
}

/**
 * The member's newest step of any kind that succeeded, within the undo window; `null` when there is none,
 * `{ unavailable }` on a failed read.
 */
async function newestStep({ user, log, now = Date.now() }) {
  try {
    const [step] = await rows()
      .find({ ...mine(user), row: 'step', ok: true, createdAt: { $gt: now - UNDO_FOR_MS } })
      .sort({ createdAt: -1, stepIndex: -1 })
      .limit(1)
      .toArray();
    return step ?? null;
  } catch (err) {
    warn(log, 'newest', err);
    return { unavailable: true };
  }
}

/** One step row of this member by its id, `null` when there is none, `{ unavailable }` on a failed read. */
async function stepById({ user, id, log }) {
  try {
    return await rows().findOne({ ...mine(user), _id: String(id), row: 'step' });
  } catch (err) {
    warn(log, 'step', err);
    return { unavailable: true };
  }
}

/**
 * Plan 1055: the member's done steps of the plan a proposal belongs to, in plan order, from the last 24 hours and not
 * undone; at most 5. Empty for an unknown id, another member's id or a log that cannot be read.
 */
async function stepsOfPlan({ user, proposalId, log, now = Date.now() }) {
  try {
    const step = await rows().findOne({ ...mine(user), proposalId: String(proposalId), row: 'step' });
    if (!step?.planId) return [];
    return await rows()
      .find({
        ...mine(user), row: 'step', ok: true, planId: step.planId, undoneAt: { $exists: false },
        createdAt: { $gt: now - UNDO_FOR_MS },
      })
      .sort({ stepIndex: 1 })
      .limit(FACT_STEPS_MAX)
      .toArray();
  } catch (err) {
    warn(log, 'plan', err);
    return [];
  }
}

/** The epoch of the last midnight in Israel. */
function startOfDay(now) {
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  /** The wall clock of Israel at `at`, read as if it were UTC. */
  const wall = at => {
    const p = Object.fromEntries(clock.formatToParts(at).map(part => [part.type, Number(part.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  };
  const midnight = new Date(wall(now)).setUTCHours(0, 0, 0, 0);
  const offset = at => wall(at) - Math.floor(at / 1000) * 1000;
  // Read again at the result: on the two days a year the clock moves, the offset at midnight is not the one of now.
  return midnight - offset(midnight - offset(now));
}

/** The member's rows that match `filter` from `since` on, newest first. Throws; every caller catches. */
const rowsSince = ({ user, filter, since, limit }) => rows()
  .find({ ...mine(user), ...filter, createdAt: { $gte: since } })
  .sort({ createdAt: -1, stepIndex: -1 })
  .limit(limit)
  .toArray();

/**
 * Plan 1058: the member's done steps of the last `days` days, newest first, at most `limit`. The rows come whole: the
 * caller decides what of them may leave the server. `{ unavailable }` on a failed read.
 */
async function recentActions({ user, days = RECENT_DAYS, limit = RECENT_MAX, log, now = Date.now() }) {
  try {
    return await rowsSince({ user, filter: { row: 'step', ok: true }, since: now - days * DAY_MS, limit });
  } catch (err) {
    warn(log, 'recent', err);
    return { unavailable: true };
  }
}

/** The member's steps and undos since midnight in Israel, newest first, without any value. */
async function actionsToday({ user, log, now = Date.now() }) {
  try {
    const found = await rowsSince({
      user, filter: { row: { $in: ['step', 'undo'] } }, since: startOfDay(now), limit: TODAY_MAX,
    });
    return found.map(row => ({
      at: new Date(row.createdAt).toLocaleTimeString('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }),
      action: row.action,
      kind: row.kind,
      type: row.type,
      label: row.label,
      ok: row.ok ?? null,
      ...(row.error && { error: row.error }),
      undone: row.undoneAt !== undefined,
    }));
  } catch (err) {
    warn(log, 'today', err);
    return { unavailable: true };
  }
}

/** The stored card of a proposal of this member, `null` when there is none. */
async function proposalRow({ user, id, log }) {
  try {
    return await rows().findOne({ ...mine(user), proposalId: String(id), row: 'proposal' });
  } catch (err) {
    warn(log, 'card', err);
    return { unavailable: true };
  }
}

/** Uses a stored card once: `{ ok: true }`, else `already_used`, or `unavailable` when it cannot be marked. */
async function markProposalUsed({ user, id, log, now = Date.now() }) {
  try {
    const filter = { ...mine(user), proposalId: String(id), row: 'proposal', usedAt: { $exists: false } };
    return await change(filter, { usedAt: now }) ? { ok: true } : { ok: false, error: 'already_used' };
  } catch (err) {
    warn(log, 'use', err);
    return { ok: false, error: 'unavailable' };
  }
}

/** The `undo` row. @returns its id, or `null` when it could not be written. */
async function logUndo({ user, step, result, requestId, log, now = Date.now() }) {
  try {
    return await insert({
      ...baseRow({ user, requestId, now }),
      row: 'undo',
      proposalId: result.proposalId,
      action: 'L1',
      kind: result.kind,
      tool: 'undo_last',
      type: step.type,
      targetId: step.targetId,
      label: step.label,
      before: step.after,
      after: step.before,
      status: result.status,
      ok: true,
      targetStepId: step._id,
      updatedAtAfter: result.updatedAtAfter,
      ms: result.ms,
    });
  } catch (err) {
    warn(log, 'undo', err);
    return null;
  }
}

/**
 * Marks a step undone. The member's earlier steps on the same item whose result the undone step started from now take
 * the item's new `updatedAt`, so the next undo can walk back to them.
 */
async function markUndone({ step, undoRowId, updatedAtAfter, log, now = Date.now() }) {
  try {
    const owner = { businessId: step.businessId, userId: step.userId };
    await change({ ...owner, _id: step._id }, { undoneAt: now, undoneBy: undoRowId ?? undefined });
    if (step.updatedAtBefore === undefined || typeof updatedAtAfter !== 'number') return;
    await rows().updateMany(
      {
        ...owner, row: 'step', ok: true, type: step.type, targetId: step.targetId, undoneAt: { $exists: false },
        updatedAtAfter: step.updatedAtBefore,
      },
      { $set: { updatedAtAfter } }
    );
  } catch (err) {
    warn(log, 'undone', err);
  }
}

module.exports = {
  LOG_META, logProposals, beginStep, finishStep, lastUndoable, newestStep, stepById, actionsToday, recentActions, proposalRow,
  markProposalUsed,
  logUndo, markUndone, stepsOfPlan, editedFields,
};
