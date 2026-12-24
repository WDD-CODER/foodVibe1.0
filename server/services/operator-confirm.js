'use strict';
/**
 * Plan 1008: writes a proposal after the member confirmed it. No model. The page sends the proposal back, so it is
 * checked from scratch; the write is the app's own data API as the caller, whose rules decide it.
 * Logs carry ids, actions, types, statuses, error codes and durations only.
 */
const {
  OPERATOR_WRITE_TYPES, OPERATOR_CREATE_FIELDS, OPERATOR_UPDATE_FIELDS, operatorProposalSchema,
} = require('../generated/schemas/ai-operator.schema');
const { can } = require('../utils/permissions');
const { findDuplicate, readItem, labelOf } = require('./operator-write-tools');

/** What a new item needs beyond the member's values: fixed here, never from the model or the page. */
const CREATE_DEFAULTS = Object.freeze({
  suppliers: () => ({ deliveryDays: [], minOrderMov: 0, leadTimeDays: 0 }),
  clients: () => ({}),
});

/** The error of a write the data API did not accept. */
function writeError({ status, body }) {
  if (status === 400) return 'invalid';
  if (status === 403) return body?.error === 'MODULE_OFF' ? 'module_off' : 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 409) return 'already_exists';
  return 'unavailable';
}

/** The proposal when it is one this step may write, else null. */
function checkProposal(proposal) {
  const parsed = operatorProposalSchema.safeParse(proposal);
  if (!parsed.success) return null;
  const { action, type, id, fields, baseUpdatedAt } = parsed.data;
  if (!OPERATOR_WRITE_TYPES.includes(type)) return null;
  if (action === 'update' && typeof baseUpdatedAt !== 'number') return null;
  const values = (action === 'create' ? OPERATOR_CREATE_FIELDS : OPERATOR_UPDATE_FIELDS)[type].safeParse(fields);
  return values.success ? { action, type, id, baseUpdatedAt, fields: values.data } : null;
}

async function create({ type, fields }, { api, writeApi }) {
  const twin = await findDuplicate(api, type, fields);
  if (twin.failed) return { status: twin.status, error: twin.failed.error };
  if (twin.id !== undefined) return { status: twin.status, error: 'already_exists' };
  const answer = await writeApi.post('/data/' + type, { ...fields, ...CREATE_DEFAULTS[type]() });
  const { status, body } = answer;
  // The data API answers a new client's known phone with the existing client and writes nothing.
  if (type === 'clients' && status === 200) return { status, error: 'already_exists' };
  if (status !== 201 || !body?._id) return { status, error: writeError(answer) };
  return { status, id: body._id, label: labelOf(type, fields) };
}

async function update({ type, id, fields, baseUpdatedAt }, { api, writeApi, user }) {
  const read = await readItem(api, type, id);
  if (read.failed) return { status: read.status, error: read.failed.error };
  const { item } = read;
  const found = { status: read.status, id: item._id };
  if (!can(user, 'edit', { type, doc: item }).ok) return { ...found, error: 'forbidden' };
  if ((item.updatedAt ?? 0) !== baseUpdatedAt) return { ...found, error: 'changed_since' };
  const twin = await findDuplicate(api, type, fields, item);
  if (twin.failed) return { ...found, status: twin.status, error: twin.failed.error };
  if (twin.id !== undefined) return { ...found, status: twin.status, error: 'already_exists' };
  const answer = await writeApi.put('/data/' + type + '/' + encodeURIComponent(id), fields);
  if (answer.status !== 200) return { ...found, status: answer.status, error: writeError(answer) };
  return { ...found, status: answer.status, label: labelOf(type, { ...item, ...fields }) };
}

/** @returns `{ ok: true, action, type, id, label }` or `{ ok: false, error }`. */
async function confirmProposal({ proposal, api, writeApi, user, log }) {
  const started = Date.now();
  const checked = checkProposal(proposal);
  const done = ({ status = null, id = null, label, error }) => {
    const fields = {
      event: error ? 'operator.write.failed' : 'operator.write.ok',
      action: checked?.action ?? null,
      type: checked?.type ?? null,
      id,
      status,
      error: error ?? null,
      ms: Date.now() - started,
    };
    if (error) {
      log.warn(fields);
      return { ok: false, error };
    }
    log.info(fields);
    return { ok: true, action: checked.action, type: checked.type, id, label };
  };

  if (!checked) return done({ error: 'invalid' });
  const isCreate = checked.action === 'create';
  if (!can(user, isCreate ? 'create' : 'edit', { type: checked.type }).ok) return done({ error: 'forbidden' });
  return done(await (isCreate ? create : update)(checked, { api, writeApi, user }));
}

module.exports = { confirmProposal };
