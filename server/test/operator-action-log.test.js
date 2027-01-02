'use strict';
/** Plan 1012: the assistant's action log, on the real test database, with a fake app log. */
const request = require('supertest');
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { COLLECTIONS } = require('../constants/collections');
const { SCHEMA_BY_COLLECTION, assistantActionSchema } = require('../generated/schemas/entities');
const actionLog = require('../operator/action-log');
const { confirmPlan, logHooks, _resetUsedForTests } = require('../services/operator-confirm');
const { runUndoTool } = require('../services/operator-undo');
const { deleteBusinessServerData } = require('../services/business');
const { runErase } = require('../scripts/erase-client');

let app;

beforeAll(async () => {
  app = await buildTestApp();
}, 60000);

afterAll(async () => {
  await teardownTestApp();
});

beforeEach(async () => {
  _resetUsedForTests();
  for (const c of ['assistantActions', 'clients', 'storedFiles', 'aiDrafts']) await testDb().collection(c).deleteMany({});
});

const HOUR = 60 * 60 * 1000;
const u1 = { userId: 'u1', businessId: 'b1', businessRole: 'owner' };
const u2 = { userId: 'u2', businessId: 'b1', businessRole: 'owner' };
const other = { userId: 'u1', businessId: 'b2', businessRole: 'owner' };

const logged = [];
const fakeLog = () => {
  const log = { info: vi.fn(fields => logged.push(fields)), warn: vi.fn(fields => logged.push(fields)) };
  return log;
};
const rows = (filter = {}) => testDb().collection('assistantActions').find(filter).toArray();
const parses = row => assistantActionSchema.safeParse(row).success;

const createStep = (id, fields = { nameHebrew: 'ספק' }) => ({
  id, action: 'C1', kind: 'create', type: 'suppliers', label: 'ספק', fields,
});
const updateStep = (id, fields = { phone: '052' }) => ({
  id, action: 'C2', kind: 'update', type: 'suppliers', targetId: 'sup1', label: 'ספק', fields, baseUpdatedAt: 1,
});

/** A step row written through the log itself: begun, then finished. */
async function done(user, id, { now = Date.now(), ok = true, proposal = createStep(id) } = {}) {
  const log = fakeLog();
  const { token } = await actionLog.beginStep({ user, planId: 'plan-0001', proposal, index: 0, log, now });
  await actionLog.finishStep({ user, token, log, result: { ok, status: ok ? 201 : 404, ms: 1 } });
  return token;
}

describe('assistant action log', () => {
  it('the collection is server-only with a schema and indexes', async () => {
    expect(COLLECTIONS.find(c => c.name === 'assistantActions')).toEqual({
      name: 'assistantActions', userData: false, cloneable: false, backup: false, searchable: false, softDelete: false,
    });
    expect(SCHEMA_BY_COLLECTION.assistantActions).toBeDefined();
    const indexes = await testDb().collection('assistantActions').indexes();
    const byName = Object.fromEntries(indexes.map(index => [index.name, index]));
    expect(byName.assistant_actions_user_created.key).toEqual({ businessId: 1, userId: 1, createdAt: -1 });
    expect(byName.assistant_actions_step_unique).toMatchObject({
      key: { businessId: 1, proposalId: 1 }, unique: true, partialFilterExpression: { row: 'step' },
    });
    expect(byName.assistant_actions_proposal.key).toEqual({ businessId: 1, proposalId: 1, row: 1 });
    expect(byName.assistant_actions_ttl).toMatchObject({ key: { expiresAt: 1 }, expireAfterSeconds: 0 });
    const res = await request(app).get('/api/v1/data/assistantActions')
      .set('Authorization', `Bearer ${signTestToken({ userId: 'u1', businessId: 'b1' })}`);
    expect(res.status).toBe(403);
  });

  it('logs a row per proposal with ids, tool, model and plan', async () => {
    const steps = [createStep('proposal-1'), updateStep('proposal-2')];
    await actionLog.logProposals({
      user: u1, plan: { planId: 'plan-0001', steps }, model: 'm1', requestId: 'r1', log: fakeLog(),
    });
    const stored = (await rows()).sort((a, b) => a.stepIndex - b.stepIndex);
    expect(stored).toHaveLength(2);
    expect(stored.map(row => [row.stepIndex, row.proposalId, row.action, row.kind, row.tool])).toEqual([
      [0, 'proposal-1', 'C1', 'create', 'propose_create'],
      [1, 'proposal-2', 'C2', 'update', 'propose_update'],
    ]);
    for (const [index, row] of stored.entries()) {
      expect(row).toMatchObject({
        row: 'proposal', planId: 'plan-0001', type: 'suppliers', args: steps[index].fields, model: 'm1',
        requestId: 'r1', userId: 'u1', businessId: 'b1',
      });
      expect(row.expiresAt.getTime() - row.createdAt).toBe(30 * 24 * HOUR);
      expect(parses(row)).toBe(true);
      for (const key of ['text', 'reply', 'messages']) expect(row).not.toHaveProperty(key);
    }
  });

  it('a step row is reserved once per proposal', async () => {
    const begin = user => actionLog.beginStep({
      user, planId: 'plan-0001', proposal: createStep('proposal-1'), index: 0, log: fakeLog(),
    });
    expect(await begin(u1)).toEqual({ ok: true, token: expect.any(String) });
    expect(await begin(u1)).toEqual({ ok: false, error: 'already_used' });
    expect(await begin(other)).toEqual({ ok: true, token: expect.any(String) });
    expect(await rows({ businessId: 'b1' })).toHaveLength(1);
    expect(await rows({ businessId: 'b2' })).toHaveLength(1);
  });

  it("finishing a step records before, after, status and the item's version", async () => {
    const log = fakeLog();
    const { token } = await actionLog.beginStep({
      user: u1, planId: 'plan-0001', proposal: updateStep('proposal-1'), index: 0, log,
    });
    await actionLog.finishStep({
      user: u1, token, log,
      result: { ok: true, status: 200, before: { phone: '050' }, after: { phone: '052' }, updatedAtAfter: 9, ms: 4 },
    });
    const [row] = await rows();
    expect(row).toMatchObject({
      ok: true, status: 200, before: { phone: '050' }, after: { phone: '052' }, updatedAtAfter: 9, ms: 4,
    });
    expect(parses(row)).toBe(true);

    const next = await actionLog.beginStep({
      user: u1, planId: 'plan-0001', proposal: updateStep('proposal-2'), index: 0, log,
    });
    await actionLog.finishStep({ user: u1, token: next.token, log, result: { ok: false, error: 'changed_since' } });
    const [failed] = await rows({ proposalId: 'proposal-2' });
    expect(failed).toMatchObject({ ok: false, error: 'changed_since' });
    expect(failed).not.toHaveProperty('before');
    expect(failed).not.toHaveProperty('after');
    expect(parses(failed)).toBe(true);
  });

  it("the last undoable action is the member's own, newest, whole and recent", async () => {
    const now = Date.now();
    const last = () => actionLog.lastUndoable({ user: u1, log: fakeLog(), now });
    expect(await last()).toBeNull();
    await done(u1, 'proposal-old-day', { now: now - 25 * HOUR });
    await done(u2, 'proposal-member', { now: now - 1000 });
    await done(other, 'proposal-business', { now: now - 900 });
    await done(u1, 'proposal-failed', { now: now - 800, ok: false });
    expect(await last()).toBeNull();
    const older = await done(u1, 'proposal-older', { now: now - 3000 });
    const newest = await done(u1, 'proposal-newest', { now: now - 2000 });
    const undone = await done(u1, 'proposal-undone', { now: now - 700 });
    await actionLog.markUndone({ step: (await rows({ _id: undone }))[0], undoRowId: 'x', log: fakeLog() });
    await actionLog.logUndo({
      user: u1, step: (await rows({ _id: undone }))[0], log: fakeLog(), now: now - 500,
      result: { proposalId: 'proposal-undo', kind: 'trash', status: 200, ms: 1 },
    });
    expect((await last())._id).toBe(newest);
    expect((await last())._id).not.toBe(older);
  });

  it("my actions today lists the member's rows since midnight in Israel", async () => {
    const now = Date.parse('2026-12-25T10:00:00Z');
    await done(u1, 'proposal-yesterday', { now: Date.parse('2026-12-24T21:59:00Z') });
    await done(u1, 'proposal-first', { now: Date.parse('2026-12-24T22:00:00Z') });
    await done(u1, 'proposal-last', { now: now - 1000, ok: false });
    await done(u2, 'proposal-theirs', { now: now - 500 });
    const items = await actionLog.actionsToday({ user: u1, log: fakeLog(), now });
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      at: '11:59', action: 'C1', kind: 'create', type: 'suppliers', label: 'ספק', ok: false, undone: false,
    });
    expect(items[1]).toMatchObject({ at: '00:00', ok: true });
    for (const item of items) {
      for (const key of ['before', 'after', 'args']) expect(item).not.toHaveProperty(key);
    }
    for (let i = 0; i < 31; i += 1) await done(u1, `proposal-many-${i}`, { now: now - 100 });
    expect(await actionLog.actionsToday({ user: u1, log: fakeLog(), now })).toHaveLength(30);
  });

  it('recent actions are the done steps of this member from the last 30 days (plan 1058)', async () => {
    const now = Date.now();
    const DAY = 24 * HOUR;
    await done(u1, 'proposal-31-days', { now: now - 31 * DAY });
    await done(u1, 'proposal-29-days', { now: now - 29 * DAY });
    await done(u1, 'proposal-failed', { now: now - 2000, ok: false });
    await done(u1, 'proposal-new', { now: now - 1000 });
    await done(u2, 'proposal-theirs', { now: now - 500 });
    await done(other, 'proposal-elsewhere', { now: now - 400 });
    const found = await actionLog.recentActions({ user: u1, log: fakeLog(), now });
    expect(found.map(row => row.proposalId)).toEqual(['proposal-new', 'proposal-29-days']);
    for (let i = 0; i < 31; i += 1) await done(u1, 'proposal-lots-' + i, { now: now - 100 });
    expect(await actionLog.recentActions({ user: u1, log: fakeLog(), now })).toHaveLength(30);
  });

  it('a log that cannot be read answers unavailable (plan 1058)', async () => {
    const broken = vi.spyOn(testDb(), 'collection').mockImplementation(() => { throw new Error('down'); });
    try {
      expect(await actionLog.recentActions({ user: u1, log: fakeLog() })).toEqual({ unavailable: true });
    } finally {
      broken.mockRestore();
    }
  });

  it('a log that cannot be written does not stop the work', async () => {
    const collection = testDb().collection.bind(testDb());
    const broken = vi.spyOn(testDb(), 'collection').mockImplementation(name => {
      const real = collection(name);
      if (name === 'assistantActions') real.insertOne = async () => { throw new Error('refused'); };
      return real;
    });
    try {
      const log = fakeLog();
      await expect(actionLog.logProposals({
        user: u1, plan: { planId: 'plan-0001', steps: [createStep('proposal-1')] }, model: 'm1', log,
      })).resolves.toBeUndefined();
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(log.warn.mock.calls[0][0])).not.toContain('ספק');

      const writeApi = { post: vi.fn(async (_url, body) => ({ status: 201, body: { ...body, _id: 'n1', updatedAt: 9 } })) };
      const api = { get: vi.fn(async () => ({ status: 200, body: [] })) };
      const hooks = () => logHooks({ user: u1, planId: 'plan-0001', log });
      const plan = { planId: 'plan-0001', steps: [createStep('proposal-1')] };
      const first = await confirmPlan({ plan, api, writeApi, user: u1, log, ...hooks() });
      expect(first.ok).toBe(true);
      const again = await confirmPlan({ plan, api, writeApi, user: u1, log, ...hooks() });
      expect(again).toMatchObject({ ok: false, error: 'already_used' });
      expect(writeApi.post).toHaveBeenCalledTimes(1);
    } finally {
      broken.mockRestore();
    }
  });

  it('the app log carries ids only', async () => {
    const secrets = ['ספק סודי', '0527654321', '987654'];
    logged.length = 0;
    const log = fakeLog();
    const proposal = { ...createStep('proposal-1', { nameHebrew: secrets[0], phone: secrets[1], minOrderMov: 987654 }), label: secrets[0] };
    await actionLog.logProposals({ user: u1, plan: { planId: 'plan-0001', steps: [proposal] }, model: 'm1', log });
    const { token } = await actionLog.beginStep({ user: u1, planId: 'plan-0001', proposal, index: 0, log });
    await actionLog.finishStep({
      user: u1, token, log, result: { ok: true, status: 201, after: proposal.fields, targetId: 'sup1', updatedAtAfter: 9 },
    });
    await actionLog.lastUndoable({ user: u1, log });
    const api = { get: vi.fn(async () => ({ status: 200, body: { _id: 'sup1', businessId: 'b1', updatedAt: 9, ...proposal.fields } })) };
    expect((await runUndoTool('undo_last', {}, { api, log, user: u1 })).proposal).toBeDefined();
    await runUndoTool('my_actions_today', {}, { api, log, user: u1 });
    expect(logged.length).toBeGreaterThan(0);
    const allowed = ['event', 'action', 'kind', 'type', 'status', 'count', 'error', 'id', 'planId', 'ms'];
    for (const fields of logged) {
      for (const key of Object.keys(fields)) expect(allowed).toContain(key);
      for (const secret of secrets) expect(JSON.stringify(fields)).not.toContain(secret);
    }
  });

  it('deleting a business deletes its action rows', async () => {
    await done(u1, 'proposal-1');
    await done(u2, 'proposal-2');
    await done(other, 'proposal-3');
    const counts = await deleteBusinessServerData(testDb(), { _id: 'b1' }, fakeLog());
    expect(counts.assistantActions).toBe(2);
    expect((await rows()).map(row => row.businessId)).toEqual(['b2']);
  });

  it('erasing a client removes the rows about that client', async () => {
    const phone = '0521234567';
    await testDb().collection('clients').insertOne({ _id: 'c1', businessId: 'b1', name: 'דנה', phone, phoneKey: '521234567' });
    const clientStep = (id, extra) => ({ ...createStep(id, { name: 'דנה' }), type: 'clients', action: 'F1', ...extra });
    await done(u1, 'proposal-target', { proposal: clientStep('proposal-target', { kind: 'trash', targetId: 'c1', fields: {} }) });
    await done(u1, 'proposal-args', { proposal: createStep('proposal-args', { phone: '052-123-4567' }) });
    const before = await done(u1, 'proposal-before', { proposal: updateStep('proposal-before') });
    await testDb().collection('assistantActions').updateOne({ _id: before }, { $set: { before: { phone: '+972521234567' } } });
    await done(u1, 'proposal-keep', { proposal: createStep('proposal-keep', { phone: '0509999999' }) });
    await done(u1, 'proposal-keep-client', { proposal: clientStep('proposal-keep-client', { kind: 'trash', targetId: 'c9', fields: {} }) });
    await done(other, 'proposal-elsewhere', { proposal: createStep('proposal-elsewhere', { phone }) });

    const dry = await runErase(testDb(), { businessId: 'b1', phone, write: false });
    expect(dry.counts.actions).toBe(3);
    expect(await rows()).toHaveLength(6);
    const written = await runErase(testDb(), { businessId: 'b1', phone, write: true });
    expect(written.counts.actions).toBe(3);
    expect((await rows()).map(row => row.proposalId).sort())
      .toEqual(['proposal-elsewhere', 'proposal-keep', 'proposal-keep-client']);
  });
});

describe('plan 1055: the steps of the last job', () => {
  const ids = async (user, proposalId = 'proposal-1') =>
    (await actionLog.stepsOfPlan({ user, proposalId, log: fakeLog() })).map(row => row.proposalId);

  it("are the member's own done steps of that plan", async () => {
    await done(u1, 'proposal-1');
    await done(u1, 'proposal-2');
    await done(u1, 'proposal-3', { ok: false });
    expect((await ids(u1)).sort()).toEqual(['proposal-1', 'proposal-2']);
    for (const stranger of [u2, other]) expect(await ids(stranger)).toEqual([]);
    expect(await ids(u1, 'unknown-proposal')).toEqual([]);
  });

  it('leave out an undone step and one of 25 hours ago', async () => {
    await done(u1, 'proposal-1');
    await done(u1, 'proposal-2', { now: Date.now() - 25 * HOUR });
    await done(u1, 'proposal-3');
    await testDb().collection('assistantActions').updateOne({ proposalId: 'proposal-3' }, { $set: { undoneAt: 1 } });
    expect(await ids(u1)).toEqual(['proposal-1']);
  });
});
