'use strict';
/**
 * Plan 1058: GET /api/v1/ai/operator/actions, with the real app, listening, so `canUndo` reads the item through the
 * app's own data API. No model is called: the steps are confirmed cards and rows written through the log itself.
 */
const request = require('supertest');
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { _resetUsedForTests } = require('../services/operator-confirm');
const actionLog = require('../operator/action-log');
const { operatorRecentResponseSchema } = require('../generated/schemas/ai-operator.schema');

let app;
let server;
const portBefore = process.env.PORT;

beforeAll(async () => {
  app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  process.env.PORT = String(server.address().port);
}, 60000);

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
  if (portBefore === undefined) delete process.env.PORT;
  else process.env.PORT = portBefore;
  await teardownTestApp();
});

beforeEach(async () => {
  _resetUsedForTests();
  for (const c of ['assistantActions', 'suppliers']) await testDb().collection(c).deleteMany({});
});

afterEach(() => vi.restoreAllMocks());

const DAY = 24 * 60 * 60 * 1000;
let seq = 0;
const memberOf = (businessId, userId = `recent${++seq}`) => (
  { userId, businessId, token: signTestToken({ userId, businessId }) }
);
const userOf = ({ userId, businessId }) => ({ userId, businessId, businessRole: 'owner' });
const bearer = (req, member) => req.set('Authorization', `Bearer ${member.token}`);

async function listed(member) {
  const res = await bearer(request(app).get('/api/v1/ai/operator/actions'), member);
  expect(res.status).toBe(200);
  return operatorRecentResponseSchema.parse(res.body).items;
}

async function confirmed(member, proposal) {
  const res = await bearer(request(app).post('/api/v1/ai/operator/confirm'), member).send({ proposal });
  expect(res.status).toBe(200);
  return res.body.steps[0];
}

const supplierCreate = (nameHebrew = 'ירקות הגליל') => ({
  id: `recent-proposal-${++seq}`, action: 'C1', kind: 'create', type: 'suppliers', label: nameHebrew,
  fields: { nameHebrew, phone: '0501234567' },
});

const log = { info: () => {}, warn: () => {}, error: () => {} };

/** A done step row written through the log itself. */
async function done(member, proposal, { now = Date.now() } = {}) {
  const user = userOf(member);
  const { token } = await actionLog.beginStep({ user, planId: 'plan-0001', proposal, index: 0, log, now });
  await actionLog.finishStep({ user, token, log, result: { ok: true, status: 201, targetId: proposal.targetId, ms: 1 } });
}

describe('GET /ai/operator/actions (plan 1058)', () => {
  it('lists what was done, newest first, with its page and no value', async () => {
    const member = memberOf('rb1');
    await confirmed(member, supplierCreate('ספק ישן'));
    const newest = supplierCreate('ספק חדש');
    await confirmed(member, newest);

    const res = await bearer(request(app).get('/api/v1/ai/operator/actions'), member);
    const { items } = operatorRecentResponseSchema.parse(res.body);
    expect(items.map(item => item.label)).toEqual(['ספק חדש', 'ספק ישן']);
    expect(items[0]).toMatchObject({
      stepId: newest.id, kind: 'create', type: 'suppliers', undone: false, canUndo: true,
    });
    expect(items[0].page).toMatch(/^\/suppliers\/edit\/.+/);
    expect(items.map(item => item.canUndo)).toEqual([true, false]);
    expect(JSON.stringify(res.body)).not.toContain('0501234567');
  });

  it('never shows the rows of another member or another business', async () => {
    const member = memberOf('rb2');
    await confirmed(memberOf('rb2'), supplierCreate('של עמית'));
    await confirmed(memberOf('rb3', member.userId), supplierCreate('של עסק אחר'));
    expect(await listed(member)).toEqual([]);
  });

  it('leaves out a row that is 31 days old', async () => {
    const member = memberOf('rb4');
    await done(member, { ...supplierCreate('לפני 31 יום'), targetId: 's-old' }, { now: Date.now() - 31 * DAY });
    await done(member, { ...supplierCreate('לפני 29 יום'), targetId: 's-new' }, { now: Date.now() - 29 * DAY });
    expect((await listed(member)).map(item => item.label)).toEqual(['לפני 29 יום']);
  });

  it('gives no undo when the newest action cannot be taken back', async () => {
    const member = memberOf('rb5');
    await confirmed(member, supplierCreate());
    await done(member, {
      id: 'recent-send-1', action: 'F7', kind: 'special', type: 'conversations', targetId: 'c1', label: 'דנה כהן',
      fields: {},
    });
    const items = await listed(member);
    expect(items[0]).toMatchObject({ canUndo: false, noUndo: true, page: '/inbox/c1' });
    expect(items[0].actionLabel).toEqual(expect.any(String));
    expect(items[1]).toMatchObject({ canUndo: false });
    expect(items[1].noUndo).toBeUndefined();
  });

  it('marks a row that was taken back and gives it no undo', async () => {
    const member = memberOf('rb6');
    const created = supplierCreate();
    await confirmed(member, created);
    const undo = await bearer(request(app).post('/api/v1/ai/operator/undo'), member).send({ stepId: created.id });
    expect(undo.status).toBe(200);
    const [item] = await listed(member);
    expect(item).toMatchObject({ stepId: created.id, undone: true, canUndo: false, page: '/trash' });
  });

  it('answers 503 when the log cannot be read', async () => {
    vi.spyOn(actionLog, 'recentActions').mockResolvedValue({ unavailable: true });
    const res = await bearer(request(app).get('/api/v1/ai/operator/actions'), memberOf('rb7'));
    expect(res.status).toBe(503);
  });

  it('needs a signed-in member', async () => {
    const res = await request(app).get('/api/v1/ai/operator/actions');
    expect(res.status).toBe(401);
  });
});
