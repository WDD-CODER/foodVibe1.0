'use strict';
/**
 * Plan 1012: taking the assistant's last step back, and what it did today. The tools only PREPARE: `undo_last` answers a
 * card and writes nothing. `confirmUndo` runs after the member pressed the button; it gets its write caller as an
 * argument, so no tool file reaches it. The item goes back through the app's own data API, never for good.
 * Logs carry ids, action ids, kinds, types, statuses, counts, error codes and durations only.
 */
const {
  operatorUndoRequestSchema, operatorValueSchema, OPERATOR_VALUE_MAX,
} = require('../generated/schemas/ai-operator.schema');
const { can, moneyFieldsChanged } = require('../utils/permissions');
const { newId } = require('../utils/id');
const defaultPolicy = require('../operator/policy');
const { entityInfo } = require('../operator/registry');
const actionLog = require('../operator/action-log');
const { isSend } = require('../operator/special-actions');
const { mayWrite } = require('./operator-write-tools');
const { writeError, readTarget, isExpiredCard } = require('./operator-confirm');

/** `row` is the policy row of each tool. */
const UNDO_TOOLS = Object.freeze([
  {
    name: 'undo_last',
    row: 'L1',
    description: "Prepares taking back the member's last change that you made and shows the member a card to confirm; "
      + 'it saves nothing. Use it when the member asks to undo.',
  },
  {
    name: 'my_actions_today',
    row: 'L2',
    description: 'What you changed for this member since midnight, newest first. Use it when the member asks what you did.',
  },
]);

const INVERSE = Object.freeze({ create: 'trash', update: 'update', trash: 'restore', restore: 'trash' });

const rowOn = ({ policy, user, id }) => policy.enabledActions(user?.businessRole).some(row => row.id === id);

/** The tool declarations of the tools this member may use. */
function undoDeclarations({ policy = defaultPolicy, user } = {}) {
  return UNDO_TOOLS
    .filter(tool => rowOn({ policy, user, id: tool.row }))
    .map(({ name, description }) => ({ name, description, parameters: { type: 'object', properties: {} } }));
}

const decideRow = (policy, user, kind) =>
  policy.decide({ entity: 'assistantActions', kind, role: user?.businessRole });

/** Plan 1055: a waste entry is the one special step the chat takes back. */
const isWasteStep = step => step?.kind === 'special' && step.action === 'D1';

/** Can this step be taken back at all? `{ inverse }` or `{ error, reason }`. */
function inverseOf(step) {
  if (isWasteStep(step)) return { inverse: 'void' };
  const inverse = INVERSE[step.kind];
  if (!inverse) return { error: 'cannot_undo', reason: 'not_supported' };
  if (inverse !== 'update' && !entityInfo(step.type)?.softDelete) return { error: 'cannot_undo', reason: 'no_trash' };
  if (step.kind === 'update') {
    if (step.beforeAbsent?.length > 0) return { error: 'cannot_undo', reason: 'field_was_absent' };
    if (!step.before) return { error: 'cannot_undo', reason: 'values_not_kept' };
  }
  return { inverse };
}

/**
 * The item as it is now, when it is still as the step left it and this member may take the step back.
 * @returns `{ status, item }` or `{ status, error }`.
 */
async function checkTarget({ api, user, step, inverse }) {
  // Only a restore reads the Trash: what was trashed is there now.
  const { status, item, failed } = await readTarget(api, {
    kind: inverse === 'restore' ? 'restore' : 'update', type: step.type, targetId: step.targetId,
  });
  if (failed) return { status, error: failed.error === 'not_found' ? 'changed_since' : failed.error };
  if ((item.updatedAt ?? 0) !== (step.updatedAtAfter ?? 0) || (inverse === 'void' && item.voidedAt !== undefined)) {
    return { status, error: 'changed_since' };
  }
  if (!mayWrite(user, inverse === 'update' ? 'edit' : 'delete', step.type, item)) return { status, error: 'forbidden' };
  if (inverse === 'update' && moneyFieldsChanged(step.type, item, { ...item, ...step.before })
    && !can(user, 'editMoney').ok) {
    return { status, error: 'money_forbidden' };
  }
  return { status, item };
}

/** The values a card can show: long texts are cut, what still does not fit is left out. */
function cardValues(values) {
  return Object.fromEntries(Object.entries(values)
    .map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, OPERATOR_VALUE_MAX) : value])
    .filter(([, value]) => value !== undefined && operatorValueSchema.safeParse(value).success));
}

async function prepareUndo({ api, log, user, policy, now }) {
  const allowed = decideRow(policy, user, 'special');
  if (!allowed.ok) {
    return { result: { error: allowed.error, ...(allowed.error === 'action_off' && { page: '/trash' }) } };
  }
  // Plan 1017: "undo that" right after a send must not reach past it to an older change.
  const newest = await actionLog.newestStep({ user, log, now });
  if (newest?.unavailable) return { result: { error: 'unavailable' } };
  if (newest && isSend(newest)) return { step: newest, result: { error: 'cannot_undo', reason: 'sent' } };
  // Plan 1027: nor past a stage move or the cancelling of a waste entry, which the chat cannot take back.
  if (newest?.kind === 'special' && !isWasteStep(newest)) return { step: newest, result: { error: 'cannot_undo', reason: 'not_supported' } };
  const step = await actionLog.lastUndoable({ user, log, now });
  if (!step) return { result: { error: 'nothing_to_undo' } };
  if (step.unavailable) return { result: { error: 'unavailable' } };
  const { inverse, error, reason } = inverseOf(step);
  if (error) return { step, result: { error, reason } };
  const target = await checkTarget({ api, user, step, inverse });
  if (target.error) return { step, status: target.status, result: { error: target.error } };

  const fields = inverse === 'update' ? cardValues(step.before) : {};
  const stored = Object.fromEntries(Object.keys(fields).map(key => [key, target.item[key]]));
  const proposal = {
    id: newId(),
    action: 'L1',
    kind: 'special',
    type: step.type,
    targetId: step.targetId,
    label: step.label,
    fields,
    before: cardValues(stored),
    baseUpdatedAt: step.updatedAtAfter ?? 0,
    undoOf: { kind: step.kind, type: step.type, label: step.label },
  };
  return { step, status: target.status, result: { proposal, targetStepId: step._id } };
}

/** Plan 1058: can the chat never take this step back? A sent message, another special action, values not kept. */
const neverUndoable = step => isSend(step) || Boolean(inverseOf(step).error);

/** Plan 1058: the row id of the step `undo_last` would take back now, `null` when there is none. Nothing is written. */
async function undoableStepId({ api, log, user, policy = defaultPolicy, now = Date.now() }) {
  const { result } = await prepareUndo({ api, log, user, policy, now });
  return result.targetStepId ?? null;
}

async function listToday({ log, user, policy, now }) {
  const allowed = decideRow(policy, user, 'read');
  if (!allowed.ok) return { result: { error: allowed.error } };
  const items = await actionLog.actionsToday({ user, log, now });
  if (items.unavailable) return { result: { error: 'unavailable' } };
  return { result: { items, count: items.length } };
}

/** Runs one call of the model. `planMade`: the turn already holds proposals. A refusal does not throw. */
async function runUndoTool(name, args, { api, log, user, policy = defaultPolicy, now = new Date(), planMade = false }) {
  const started = Date.now();
  const tool = UNDO_TOOLS.find(t => t.name === name);
  let outcome;
  if (!tool) outcome = { result: { error: 'unknown_tool' } };
  else if (args && Object.keys(args).length > 0) outcome = { result: { error: 'bad_args' } };
  else if (!user) outcome = { result: { error: 'forbidden' } };
  else if (tool.row === 'L2') outcome = await listToday({ log, user, policy, now: now.getTime() });
  else if (planMade) outcome = { result: { error: 'not_with_changes' } };
  else outcome = await prepareUndo({ api, log, user, policy, now: now.getTime() });

  const { result, step, status = null } = outcome;
  const failed = Boolean(result.error);
  const fields = {
    event: failed ? 'operator.tool.failed' : 'operator.tool.ok',
    action: tool?.row ?? null,
    kind: step?.kind ?? null,
    type: step?.type ?? null,
    status,
    count: result.proposal ? 1 : result.count ?? 0,
    ...(failed && { error: result.error }),
    ms: Date.now() - started,
  };
  if (failed) log.warn(fields);
  else log.info(fields);
  return result;
}

const itemPath = ({ type, targetId }) => '/data/' + type + '/' + encodeURIComponent(targetId);

const WRITERS = Object.freeze({
  trash: (writeApi, step) => writeApi.delete(itemPath(step)),
  restore: (writeApi, step) => writeApi.put(itemPath(step) + '/restore', {}),
  update: (writeApi, step) => writeApi.put(itemPath(step), step.before),
  void: (writeApi, step) => writeApi.post('/waste/' + encodeURIComponent(step.targetId) + '/void', {}),
});

/** Every check again, then the write. `facts` collects what the log line may say. */
async function runUndo({ proposal, api, writeApi, user, log, policy, now, requestId }, facts) {
  const parsed = operatorUndoRequestSchema.safeParse({ proposal });
  if (!parsed.success || parsed.data.proposal.action !== 'L1' || parsed.data.proposal.kind !== 'special') {
    return { error: 'invalid' };
  }
  const { id } = parsed.data.proposal;
  if (!user) return { error: 'forbidden' };
  const allowed = decideRow(policy, user, 'special');
  if (!allowed.ok) return { error: allowed.error };

  // Only the server's own stored card says which step is meant.
  const card = await actionLog.proposalRow({ user, id, log });
  if (card?.unavailable) return { error: 'unavailable' };
  if (!card || card.action !== 'L1') return { error: 'not_found' };
  // Plan 1055: a card that waited too long writes nothing. The undo button makes its own card.
  if (isExpiredCard(card, now)) return { error: 'expired' };
  const used = await actionLog.markProposalUsed({ user, id, log, now });
  if (!used.ok) return { error: used.error };

  const step = await actionLog.stepById({ user, id: card.targetStepId, log });
  if (step?.unavailable) return { error: 'unavailable' };
  if (!step || step.undoneAt !== undefined) return { error: 'nothing_to_undo' };
  Object.assign(facts, { type: step.type, id: step.targetId });
  const last = await actionLog.lastUndoable({ user, log, now });
  if (!last) return { error: 'nothing_to_undo' };
  if (last.unavailable) return { error: 'unavailable' };
  // Only the newest step: a card made before a later change is stale.
  if (last._id !== step._id) return { error: 'conflict' };

  const { inverse, error } = inverseOf(step);
  if (error) return { error };
  facts.kind = inverse;
  const target = await checkTarget({ api, user, step, inverse });
  if (target.error) return { error: target.error };

  const started = Date.now();
  const answer = await WRITERS[inverse](writeApi, step);
  facts.status = answer.status;
  if (answer.status !== 200) return { error: writeError(answer) };
  const updatedAtAfter = inverse === 'update' || inverse === 'void' ? answer.body?.updatedAt : target.item.updatedAt;
  // Plan 1055: "void" is no kind of the log or of the answer: the undo of a waste entry stays `special`.
  const kind = inverse === 'void' ? 'special' : inverse;
  const undoRowId = await actionLog.logUndo({
    user,
    step,
    result: { proposalId: id, kind, status: answer.status, updatedAtAfter, ms: Date.now() - started },
    requestId,
    log,
  });
  await actionLog.markUndone({ step, undoRowId, updatedAtAfter, log });
  return { ok: true, undone: { kind, type: step.type, targetId: step.targetId, label: step.label } };
}

/** @returns `{ ok: true, undone }` or `{ ok: false, error }`. */
async function confirmUndo({
  proposal, api, writeApi, user, log, policy = defaultPolicy, now = Date.now(), requestId,
}) {
  const started = Date.now();
  const facts = { kind: null, type: null, id: null, status: null };
  const result = await runUndo({ proposal, api, writeApi, user, log, policy, now, requestId }, facts);
  const fields = {
    event: result.ok ? 'operator.undo.ok' : 'operator.undo.failed',
    action: 'L1',
    ...facts,
    error: result.error ?? null,
    ms: Date.now() - started,
  };
  if (result.ok) log.info(fields);
  else log.warn(fields);
  return result.ok ? result : { ok: false, error: result.error };
}

module.exports = { UNDO_TOOLS, undoDeclarations, runUndoTool, confirmUndo, undoableStepId, neverUndoable };
