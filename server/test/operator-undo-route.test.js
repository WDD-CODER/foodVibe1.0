'use strict';
/**
 * Plan 1012: the log around turn and confirm, and POST /api/v1/ai/operator/undo, with the real app, listening, so the
 * undo writes through its own data API. The model is faked by stubbing global fetch.
 */
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/ai/ai-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { _resetUsedForTests } = require('../services/operator-confirm');
const { operatorTurnResponseSchema, operatorUndoResponseSchema } = require('../generated/schemas/ai-operator.schema');
const ACTIONS = require('../operator/actions.json');
const policy = require('../operator/policy');

let app;
let server;
let queue;
let fetchStub;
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

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const modelParts = parts => jsonResponse(200, { candidates: [{ content: { role: 'model', parts } }] });
const modelText = text => modelParts([{ text }]);
const modelCall = (name, args = {}) => modelParts([{ functionCall: { name, args, id: 'call-1' } }]);

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  queue = [];
  fetchStub = vi.fn(async () => queue.shift());
  vi.stubGlobal('fetch', fetchStub);
  await _waitForUsageWritesForTests();
  for (const c of ['assistantActions', 'aiUsage', 'GEMINI_USAGE', 'suppliers', 'products', 'purchaseOrders']) {
    await testDb().collection(c).deleteMany({});
  }
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  policy._resetForTests();
  vi.unstubAllGlobals();
});

const SUPPLIER = 'ירקות הגליל';
let userSeq = 0;
const memberOf = (businessId, payload = {}) => {
  const userId = `un${++userSeq}`;
  return { userId, businessId, token: signTestToken({ userId, businessId, ...payload }) };
};
const post = (url, member, body) => request(app).post('/api/v1/ai/operator' + url)
  .set('Authorization', `Bearer ${member.token}`)
  .send(body);
const data = (method, url, member) => request(app)[method]('/api/v1/data' + url).set('Authorization', `Bearer ${member.token}`);

/** A turn whose model makes one tool call and then answers; a propose tool needs its skill loaded first. */
async function turnCalling(member, name, args, skill) {
  const load = skill ? [modelCall('load_skill', { id: skill })] : [];
  queue = [...load, modelCall(name, args), modelText('בסדר')];
  const res = await post('/turn', member, { messages: [{ role: 'user', text: 'בקשה' }] });
  expect(res.status).toBe(200);
  return res.body;
}
/** What the model was told about the last tool call. */
const heard = () => JSON.parse(fetchStub.mock.calls.at(-1)[1].body).contents.at(-1).parts[0].functionResponse.response;
const declared = () => JSON.parse(fetchStub.mock.calls.at(-1)[1].body).tools[0].functionDeclarations.map(d => d.name);

let proposalSeq = 0;
const step = (action, kind, type, extra) => ({
  id: `undo-proposal-${++proposalSeq}`, action, kind, type, label: 'x', fields: {}, ...extra,
});
const confirmStep = (member, proposal) => post('/confirm', member, { proposal });
async function confirmed(member, proposal) {
  const res = await confirmStep(member, proposal);
  expect(res.status).toBe(200);
  return res.body.steps[0];
}
const supplierCreate = (nameHebrew = SUPPLIER) => step('C1', 'create', 'suppliers', { label: nameHebrew, fields: { nameHebrew } });
const supplierUpdate = (fields, baseUpdatedAt = 1, targetId = 'sup1') =>
  step('C2', 'update', 'suppliers', { targetId, label: SUPPLIER, fields, baseUpdatedAt });

const seedSupplier = (businessId, extra = {}) => testDb().collection('suppliers').insertOne({
  _id: 'sup1', businessId, userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2,
  nameHebrew: SUPPLIER, phone: '050', deliveryDays: [0], minOrderMov: 0, leadTimeDays: 0, ...extra,
});
const supplier = (filter = {}) => testDb().collection('suppliers').findOne(filter);
const actionRows = (filter = {}) => testDb().collection('assistantActions').find(filter).toArray();

/** The undo card of the member's last step. */
async function undoCard(member) {
  const body = await turnCalling(member, 'undo_last');
  expect(body.undo).toBeDefined();
  return body.undo;
}
const undo = (member, proposal) => post('/undo', member, { proposal });
async function undone(member) {
  const card = await undoCard(member);
  const res = await undo(member, card);
  expect(res.status).toBe(200);
  return { card, body: res.body };
}

describe('POST /api/v1/ai/operator/undo', () => {
  it('records every proposal and every confirmed step', async () => {
    const member = memberOf('uLog');
    const args = { type: 'suppliers', fields: { nameHebrew: SUPPLIER } };
    const body = await turnCalling(member, 'propose_create', args, 'suppliers');
    const proposals = await actionRows({ row: 'proposal' });
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ businessId: 'uLog', userId: member.userId, model: body.model });

    expect((await post('/confirm', member, { plan: body.plan })).status).toBe(200);
    const [row, ...more] = await actionRows({ row: 'step' });
    expect(more).toEqual([]);
    const stored = await supplier({ businessId: 'uLog' });
    expect(row).toMatchObject({
      ok: true, status: 201, model: body.model, updatedAtAfter: stored.updatedAt, targetId: stored._id,
      after: { nameHebrew: SUPPLIER },
    });

    expect((await confirmStep(member, supplierUpdate({ phone: '052' }, 1, 'nobody'))).status).toBe(404);
    const [failed] = await actionRows({ row: 'step', ok: false });
    expect(failed).toMatchObject({ error: 'not_found' });
  });

  it('a proposal id stays used after a restart', async () => {
    const member = memberOf('uOnce');
    const proposal = supplierCreate();
    await confirmed(member, proposal);
    _resetUsedForTests();
    const again = await confirmStep(member, proposal);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'already_used', failedStep: 0, done: [] });
    expect(await actionRows({ row: 'step' })).toHaveLength(1);
  });

  it('undo of an add moves the item to the Trash', async () => {
    const member = memberOf('uAdd');
    const { targetId } = await confirmed(member, supplierCreate());
    const body = await turnCalling(member, 'undo_last');
    expect(body).not.toHaveProperty('plan');
    expect(operatorTurnResponseSchema.safeParse(body).success).toBe(true);
    expect(body.undo).toMatchObject({
      action: 'L1', kind: 'special', type: 'suppliers', targetId,
      undoOf: { kind: 'create', type: 'suppliers', label: SUPPLIER },
    });
    expect(heard()).toMatchObject({ pending: true });

    const res = await undo(member, body.undo);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, undone: { kind: 'trash', type: 'suppliers', targetId, label: SUPPLIER } });
    expect(operatorUndoResponseSchema.safeParse(res.body).success).toBe(true);
    expect((await supplier({ _id: targetId })).deletedAt).toEqual(expect.any(Number));
    expect((await actionRows({ row: 'step' }))[0].undoneAt).toEqual(expect.any(Number));
    expect(await actionRows({ row: 'undo', ok: true })).toHaveLength(1);
  });

  it('undo of an edit puts the old values back', async () => {
    await seedSupplier('uEdit');
    const member = memberOf('uEdit');
    await confirmed(member, supplierUpdate({ phone: '052', deliveryDays: [0, 3] }));
    const edited = await supplier({ _id: 'sup1' });
    const { card } = await undone(member);
    expect(card.fields).toEqual({ phone: '050', deliveryDays: [0] });
    expect(card.before).toEqual({ phone: '052', deliveryDays: [0, 3] });
    const stored = await supplier({ _id: 'sup1' });
    expect(stored).toMatchObject({ phone: '050', deliveryDays: [0] });
    expect(stored.updatedAt).toBeGreaterThan(edited.updatedAt);
  });

  it('undo of a trash restores and undo of a restore trashes', async () => {
    await seedSupplier('uBin');
    await testDb().collection('products').insertOne({
      _id: 'pr1', businessId: 'uBin', createdBy: 'seed', updatedAt: 1, nameHebrew: 'מלח', sources: [{ supplierId: 'sup1', price: 3 }],
    });
    const member = memberOf('uBin');
    const listed = async () => (await data('get', '/suppliers', member)).body.map(doc => doc._id);
    await confirmed(member, step('C3.trash', 'trash', 'suppliers', { targetId: 'sup1', baseUpdatedAt: 1 }));
    expect(await listed()).toEqual([]);
    expect((await undone(member)).body.undone.kind).toBe('restore');
    expect(await listed()).toEqual(['sup1']);
    expect((await testDb().collection('products').findOne({ _id: 'pr1' })).sources).toEqual([{ supplierId: 'sup1', price: 3 }]);

    await confirmed(member, step('C3.trash', 'trash', 'suppliers', { targetId: 'sup1', baseUpdatedAt: 1 }));
    await confirmed(member, step('C3.restore', 'restore', 'suppliers', { targetId: 'sup1' }));
    expect((await undone(member)).body.undone.kind).toBe('trash');
    expect(await listed()).toEqual([]);
  });

  it('undo is refused when the item changed since', async () => {
    await seedSupplier('uLate');
    const member = memberOf('uLate');
    await confirmed(member, supplierUpdate({ phone: '052' }));
    const card = await undoCard(member);
    expect((await data('put', '/suppliers/sup1', member).send({ phone: '053' })).status).toBe(200);

    const body = await turnCalling(member, 'undo_last');
    expect(body).not.toHaveProperty('undo');
    expect(heard()).toEqual({ error: 'changed_since' });
    const res = await undo(member, card);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'changed_since' });
    expect((await supplier({ _id: 'sup1' })).phone).toBe('053');
  });

  it('undo works once and walks back one step at a time', async () => {
    await seedSupplier('uWalk');
    const member = memberOf('uWalk');
    await confirmed(member, supplierUpdate({ phone: '052' }));
    const { updatedAt } = await supplier({ _id: 'sup1' });
    await confirmed(member, supplierUpdate({ phone: '053' }, updatedAt));

    const second = await undone(member);
    expect(second.card.fields).toEqual({ phone: '052' });
    const twice = await undo(member, second.card);
    expect(twice.status).toBe(409);
    expect(twice.body).toEqual({ error: 'already_used' });

    const first = await undone(member);
    expect(first.card.fields).toEqual({ phone: '050' });
    expect((await supplier({ _id: 'sup1' })).phone).toBe('050');
  });

  it('says plainly what cannot be undone', async () => {
    await seedSupplier('uNo');
    const member = memberOf('uNo');
    const refusal = async () => {
      const body = await turnCalling(member, 'undo_last');
      expect(body).not.toHaveProperty('undo');
      return heard();
    };
    expect(await refusal()).toEqual({ error: 'nothing_to_undo' });

    await confirmed(member, supplierUpdate({ email: 'a@b.co' }));
    expect(await refusal()).toEqual({ error: 'cannot_undo', reason: 'field_was_absent' });

    const fields = {
      supplierId: 'sup1', supplierName: SUPPLIER, eventIds: [], source: 'stock', status: 'draft', sendCount: 0,
      lines: [{ productId: 'p1', name: 'מלח', unit: 'kg', buyQty: 2 }],
    };
    await confirmed(member, step('C4', 'create', 'purchaseOrders', { label: SUPPLIER, fields }));
    const stored = await testDb().collection('suppliers').find({ businessId: 'uNo' }).toArray();
    expect(await refusal()).toEqual({ error: 'cannot_undo', reason: 'no_trash' });
    expect(await testDb().collection('suppliers').find({ businessId: 'uNo' }).toArray()).toEqual(stored);
    expect(await testDb().collection('purchaseOrders').countDocuments({ businessId: 'uNo' })).toBe(1);
    expect(await actionRows({ row: 'undo' })).toEqual([]);
  });

  it('undo only my own actions', async () => {
    const maker = memberOf('uOwn');
    await confirmed(maker, supplierCreate());
    const card = await undoCard(maker);
    for (const stranger of [memberOf('uOwn'), memberOf('uElse')]) {
      await turnCalling(stranger, 'undo_last');
      expect(heard()).toEqual({ error: 'nothing_to_undo' });
      const res = await undo(stranger, card);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'not_found' });
    }
    expect(await supplier({ businessId: 'uOwn' })).not.toHaveProperty('deletedAt');

    const staff = memberOf('uStaff', { businessRole: 'staff' });
    const product = {
      nameHebrew: 'מלח', baseUnit: 'kg', sources: [], purchaseOptions: [], categories: [], yieldFactor: 1, allergens: [],
      minStockLevel: 0, expiryDaysDefault: 30,
    };
    await testDb().collection('taxonomyTerms').insertOne({ _id: 'staff-kg', businessId: 'uStaff', kind: 'unit', key: 'kg' });
    const { targetId } = await confirmed(staff, step('A1', 'create', 'products', { label: 'מלח', fields: product }));
    expect((await undone(staff)).body.undone).toMatchObject({ kind: 'trash', targetId });

    const again = await confirmed(staff, step('A1', 'create', 'products', { label: 'סוכר', fields: { ...product, nameHebrew: 'סוכר' } }));
    // The product is another member's now: `can` lets staff change only what they made.
    await testDb().collection('products').updateOne({ _id: again.targetId }, { $set: { createdBy: 'another' } });
    await turnCalling(staff, 'undo_last');
    expect(heard()).toEqual({ error: 'forbidden' });
  });

  it('my_actions_today answers what was done', async () => {
    await seedSupplier('uDay');
    const member = memberOf('uDay');
    await confirmed(member, supplierUpdate({ phone: '052' }));
    await confirmed(member, supplierCreate('ספק ב'));
    await undone(member);
    await turnCalling(member, 'my_actions_today');
    const { items, count } = heard();
    expect(count).toBe(3);
    expect(items.map(item => [item.action, item.kind, item.undone])).toEqual([
      ['L1', 'trash', false], ['C1', 'create', true], ['C2', 'update', false],
    ]);
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(['action', 'at', 'kind', 'label', 'ok', 'type', 'undone']);
    }
    await turnCalling(memberOf('uDay'), 'my_actions_today');
    expect(heard()).toEqual({ items: [], count: 0 });
  });

  it('an undo that is switched off is refused', async () => {
    const member = memberOf('uOff');
    await confirmed(member, supplierCreate());
    const card = await undoCard(member);
    policy._useRowsForTests(ACTIONS.map(row => (row.id === 'L1' ? { ...row, mode: 'off' } : row)));
    await turnCalling(member, 'undo_last');
    expect(heard()).toEqual({ error: 'action_off', page: '/trash' });
    expect(declared()).not.toContain('undo_last');
    const off = await undo(member, card);
    expect(off.status).toBe(403);
    expect(off.body).toEqual({ error: 'action_off' });

    policy._useRowsForTests(ACTIONS.map(row => (row.id === 'L2' ? { ...row, mode: 'off' } : row)));
    await turnCalling(member, 'my_actions_today');
    expect(heard()).toEqual({ error: 'action_off' });

    policy._resetForTests();
    await turnCalling(member, 'my_actions_today');
    expect(heard().count).toBe(1);
    expect(declared()).toContain('undo_last');
    expect((await undo(member, card)).status).toBe(200);
  });

  it('undo calls no model and is off in production', async () => {
    const member = memberOf('uProd');
    await confirmed(member, supplierCreate());
    const card = await undoCard(member);
    await _waitForUsageWritesForTests();
    await testDb().collection('aiUsage').deleteMany({});
    fetchStub.mockClear();

    for (const body of [{ type: 'suppliers' }, { proposal: card, extra: 1 }, undefined, { proposal: supplierCreate() }]) {
      const res = await post('/undo', member, body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'invalid' });
    }

    const before = { env: process.env.NODE_ENV, flag: process.env.AI_OPERATOR };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.AI_OPERATOR;
      expect((await undo(member, card)).status).toBe(404);
      process.env.AI_OPERATOR = '1';
      expect((await undo(member, card)).status).toBe(200);
    } finally {
      process.env.NODE_ENV = before.env;
      if (before.flag === undefined) delete process.env.AI_OPERATOR;
      else process.env.AI_OPERATOR = before.flag;
    }
    expect(fetchStub).not.toHaveBeenCalled();
    await _waitForUsageWritesForTests();
    expect(await testDb().collection('aiUsage').countDocuments({})).toBe(0);
  });

  it('the model has no way to write an undo', async () => {
    const files = [
      'services/operator-undo.js', 'services/operator-tools.js', 'services/operator-write-tools.js',
      'services/operator-turn.js', 'services/operator-prompt.js', 'operator/action-log.js',
    ];
    for (const file of files) {
      expect(fs.readFileSync(path.join(__dirname, '..', file), 'utf8')).not.toContain('operator-write-api');
    }
    await turnCalling(memberOf('uTools'), 'undo_last');
    const reading = ['load_skill', 'find_items', 'get_item', 'count_items', 'find_event', 'my_actions_today'];
    const others = declared().filter(name => !reading.includes(name) && !name.startsWith('propose_'));
    expect(others).toEqual(['undo_last']);
  });
});

describe('plan 1055: old cards, waste and the job just finished', () => {
  const PRODUCT = 'prodWaste';
  const seedProduct = businessId => testDb().collection('products').insertOne({
    _id: PRODUCT, businessId, userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2,
    nameHebrew: 'מלח', baseUnit: 'kg', sources: [], purchaseOptions: [], categories: [], allergens: [], yieldFactor: 1,
    minStockLevel: 0, expiryDaysDefault: 0,
  });
  const wasteStep = () => step('D1', 'special', 'wasteEntries', {
    targetId: PRODUCT, fields: { kind: 'product', quantity: 2, unit: 'kg', reason: 'spoiled' },
  });
  const entries = businessId => testDb().collection('wasteEntries').find({ businessId }).toArray();
  /** What the stock ledger says was taken and given back. */
  const moved = async businessId => (await testDb().collection('stockMovements').find({ businessId }).toArray())
    .reduce((sum, movement) => sum + movement.quantity, 0);

  beforeEach(async () => {
    for (const c of ['wasteEntries', 'stockMovements', 'taxonomyTerms']) await testDb().collection(c).deleteMany({});
  });

  it('an old undo card is refused and writes nothing', async () => {
    const member = memberOf('uOld');
    await confirmed(member, supplierCreate());
    const card = await undoCard(member);
    await testDb().collection('assistantActions').updateOne(
      { proposalId: card.id, row: 'proposal' }, { $set: { createdAt: Date.now() - 12 * 60 * 1000 } });
    const res = await undo(member, card);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'expired' });
    expect(await supplier({ businessId: 'uOld' })).not.toHaveProperty('deletedAt');
  });

  it('undo of a waste entry cancels it and gives the stock back', async () => {
    await seedProduct('uWaste');
    const member = memberOf('uWaste');
    await confirmed(member, wasteStep());
    expect(await moved('uWaste')).toBe(-2);
    const { card, body } = await undone(member);
    expect(card).toMatchObject({ action: 'L1', type: 'wasteEntries', undoOf: { kind: 'special' }, fields: {} });
    expect(body.undone).toMatchObject({ kind: 'special', type: 'wasteEntries' });
    expect(operatorUndoResponseSchema.safeParse(body).success).toBe(true);
    expect((await entries('uWaste'))[0].voidedAt).toBeDefined();
    expect(await moved('uWaste')).toBe(0);
    expect((await actionRows({ row: 'undo' }))[0]).toMatchObject({ kind: 'special' });
    await turnCalling(member, 'undo_last');
    expect(heard()).toEqual({ error: 'nothing_to_undo' });
  });

  it('the button of a result line takes a waste entry back', async () => {
    await seedProduct('uButton');
    const member = memberOf('uButton');
    const proposal = wasteStep();
    await confirmed(member, proposal);
    expect((await post('/undo', member, { stepId: proposal.id })).status).toBe(200);
    expect(await moved('uButton')).toBe(0);
  });

  it('a waste entry cancelled meanwhile answers changed_since', async () => {
    await seedProduct('uGone');
    const member = memberOf('uGone');
    await confirmed(member, wasteStep());
    const [entry] = await entries('uGone');
    await request(app).post(`/api/v1/waste/${entry._id}/void`).set('Authorization', `Bearer ${member.token}`).send({});
    await turnCalling(member, 'undo_last');
    expect(heard()).toEqual({ error: 'changed_since' });
  });

  it("a staff member cannot cancel another member's entry", async () => {
    await seedProduct('uCrew');
    const staff = memberOf('uCrew', { businessRole: 'staff' });
    await confirmed(staff, wasteStep());
    await testDb().collection('wasteEntries').updateOne({ businessId: 'uCrew' }, { $set: { createdBy: 'another' } });
    await turnCalling(staff, 'undo_last');
    expect(heard()).toEqual({ error: 'forbidden' });
    expect((await entries('uCrew'))[0]).not.toHaveProperty('voidedAt');
  });

  it('a turn after a finished job holds no message of it and one block of facts about it', async () => {
    await seedProduct('uFacts');
    const member = memberOf('uFacts');
    const proposal = wasteStep();
    await confirmed(member, proposal);
    queue = [modelText('בסדר')];
    const res = await post('/turn', member, {
      messages: [{ role: 'user', text: 'לא, 3 קילו' }], lastStepId: proposal.id,
    });
    expect(res.status).toBe(200);
    const body = JSON.parse(fetchStub.mock.calls.at(-1)[1].body);
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'לא, 3 קילו' }] }]);
    const system = body.system_instruction.parts[0].text;
    expect(system.split('just finished a job')).toHaveLength(2);
    expect(system).toContain('"item":"מלח"');
    expect(system).toContain((await entries('uFacts'))[0]._id);
  });
});
