'use strict';
/**
 * Plans 1008 and 1011: a turn with a plan and POST /api/v1/ai/operator/confirm with the real app, listening, so the confirm
 * writes through its own data API. The model is faked by stubbing global fetch.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/ai/ai-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const {
  operatorTurnResponseSchema, operatorConfirmResponseSchema, operatorConfirmFailureSchema,
} = require('../generated/schemas/ai-operator.schema');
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
const modelCall = (name, args) => modelParts([{ functionCall: { name, args, id: 'call-1' }, thoughtSignature: 'sig-1' }]);

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  queue = [];
  fetchStub = vi.fn(async () => queue.shift());
  vi.stubGlobal('fetch', fetchStub);
  await _waitForUsageWritesForTests();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers', 'clients', 'products', 'recipes', 'taxonomyTerms']) await testDb().collection(c).deleteMany({});
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  policy._resetForTests();
  vi.unstubAllGlobals();
});

const SUPPLIER = 'ירקות הגליל';
let userSeq = 0;
const tokenFor = (businessId, payload = {}) => signTestToken({ userId: `wr${++userSeq}`, businessId, ...payload });
const post = (url, token, body) => request(app).post('/api/v1/ai/operator' + url)
  .set('Authorization', `Bearer ${token}`)
  .send(body);
const confirm = (token, proposal) => post('/confirm', token, { proposal });
const turn = token => post('/turn', token, { messages: [{ role: 'user', text: 'תוסיף ספק' }] });

let proposalSeq = 0;
const step = (action, kind, type, extra) => ({ id: `proposal-${++proposalSeq}`, action, kind, type, label: 'x', fields: {}, ...extra });
const confirmPlan = (token, ...steps) => post('/confirm', token, { plan: { planId: 'plan-0001', steps } });
const supplierCreate = (fields = { nameHebrew: SUPPLIER, phone: '0501234567' }) =>
  step('C1', 'create', 'suppliers', { label: fields.nameHebrew, fields });
const clientCreate = phone => step('F1', 'create', 'clients', { label: 'דנה', fields: { name: 'דנה', phone } });
const phoneUpdate = (baseUpdatedAt = 1, targetId = 'sup1') =>
  step('C2', 'update', 'suppliers', { targetId, label: SUPPLIER, fields: { phone: '0527654321' }, baseUpdatedAt });
const doneStep = ({ id, action, kind, type, label }, targetId) => ({ id, action, kind, type, targetId, label });
const failed = (error, extra = {}) => ({ error, failedStep: 0, done: [], ...extra });
const seedSupplier = businessId => testDb().collection('suppliers').insertOne({
  _id: 'sup1', businessId, userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2,
  nameHebrew: SUPPLIER, phone: '050', email: 'a@b.co', deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
});
const suppliersOf = businessId => testDb().collection('suppliers').find({ businessId }).toArray();
const clientCount = businessId => testDb().collection('clients').countDocuments({ businessId });

describe('POST /api/v1/ai/operator/confirm', () => {
  it('a turn with a proposal answers the card and writes nothing', async () => {
    queue = [
      modelCall('load_skill', { id: 'suppliers' }),
      modelCall('propose_create', { type: 'suppliers', fields: JSON.stringify({ nameHebrew: SUPPLIER }) }),
      modelText('הכנתי כרטיס'),
    ];
    const res = await turn(tokenFor('bTurn'));
    expect(res.status).toBe(200);
    expect(res.body.plan.steps[0].kind).toBe('create');
    expect(res.body.proposal).toEqual(res.body.plan.steps[0]);
    expect(operatorTurnResponseSchema.safeParse(res.body).success).toBe(true);
    expect(await suppliersOf('bTurn')).toEqual([]);
  });

  it('confirm creates a supplier through the data API', async () => {
    const proposal = supplierCreate();
    const res = await confirm(signTestToken({ userId: 'maker', businessId: 'bMake' }), proposal);
    expect(res.status).toBe(200);
    const [doc] = await suppliersOf('bMake');
    expect(res.body).toEqual({ ok: true, planId: expect.any(String), steps: [doneStep(proposal, doc._id)] });
    expect(operatorConfirmResponseSchema.safeParse(res.body).success).toBe(true);
    expect(doc).toMatchObject({
      nameHebrew: SUPPLIER, businessId: 'bMake', createdBy: 'maker', schemaVersion: 2,
      deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
    });
  });

  it('delivery days are saved for a supplier', async () => {
    const proposal = supplierCreate({ nameHebrew: SUPPLIER, deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2 });
    const res = await confirmPlan(signTestToken({ userId: 'maker', businessId: 'bDays' }), proposal);
    expect(res.status).toBe(200);
    const [doc] = await suppliersOf('bDays');
    expect(res.body).toEqual({ ok: true, planId: 'plan-0001', steps: [doneStep(proposal, doc._id)] });
    expect(doc).toMatchObject({
      deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2, businessId: 'bDays', createdBy: 'maker',
    });
  });

  it('a plan of three steps stops at the failed second step', async () => {
    const steps = [supplierCreate({ nameHebrew: 'א' }), phoneUpdate(1, 'nobody'), supplierCreate({ nameHebrew: 'ב' })];
    const res = await confirmPlan(tokenFor('bThree'), ...steps);
    expect(res.status).toBe(404);
    const docs = await suppliersOf('bThree');
    expect(docs.map(doc => doc.nameHebrew)).toEqual(['א']);
    expect(res.body).toEqual({ error: 'not_found', failedStep: 1, done: [doneStep(steps[0], docs[0]._id)] });
    expect(operatorConfirmFailureSchema.safeParse(res.body).success).toBe(true);
  });

  it('trash then restore a supplier', async () => {
    await seedSupplier('bTrash');
    const token = tokenFor('bTrash');
    const listed = async () => (await request(app).get('/api/v1/data/suppliers').set('Authorization', `Bearer ${token}`)).body;
    const gone = await confirmPlan(token, step('C3.trash', 'trash', 'suppliers', { targetId: 'sup1', baseUpdatedAt: 1 }));
    expect(gone.status).toBe(200);
    expect(gone.body.steps[0]).toMatchObject({ kind: 'trash', targetId: 'sup1', label: SUPPLIER });
    expect((await suppliersOf('bTrash'))[0].deletedAt).toEqual(expect.any(Number));
    expect(await listed()).toEqual([]);

    const back = await confirmPlan(token, step('C3.restore', 'restore', 'suppliers', { targetId: 'sup1' }));
    expect(back.status).toBe(200);
    const [supplier] = await listed();
    expect(supplier._id).toBe('sup1');
    expect(supplier).not.toHaveProperty('deletedAt');

    await testDb().collection('products').insertOne({ _id: 'p1', businessId: 'bTrash', createdBy: 'seed', updatedAt: 1, nameHebrew: 'מלח' });
    await testDb().collection('recipes').insertOne({
      _id: 'r1', businessId: 'bTrash', createdBy: 'seed', nameHebrew: 'רוטב', ingredients: [{ _id: 'i1', referenceId: 'p1' }],
    });
    const used = await confirmPlan(token, step('A5.trash', 'trash', 'products', { targetId: 'p1', baseUpdatedAt: 1 }));
    expect(used.status).toBe(409);
    expect(used.body).toEqual(failed('in_use'));
    expect(await testDb().collection('products').findOne({ _id: 'p1' })).not.toHaveProperty('deletedAt');
  });

  it('a staff member is refused money and suppliers', async () => {
    const token = tokenFor('bPoor', { businessRole: 'staff' });
    const supplier = await confirmPlan(token, supplierCreate());
    expect(supplier.status).toBe(403);
    expect(supplier.body).toEqual(failed('forbidden'));
    const priced = {
      nameHebrew: 'מלח', baseUnit: 'kg', sources: [{ supplierId: 's1', price: 5 }], purchaseOptions: [], categories: [],
      yieldFactor: 1, allergens: [], minStockLevel: 0, expiryDaysDefault: 30,
    };
    const product = await confirmPlan(token, step('A1', 'create', 'products', { fields: priced }));
    expect(product.status).toBe(403);
    expect(product.body).toEqual(failed('money_forbidden'));
    expect(await suppliersOf('bPoor')).toEqual([]);
    expect(await testDb().collection('products').countDocuments({})).toBe(0);
  });

  it('a draft purchase order is saved', async () => {
    await seedSupplier('bOrder');
    const fields = {
      supplierId: 'sup1', supplierName: SUPPLIER, eventIds: [], source: 'stock', status: 'draft', sendCount: 0,
      lines: [{ productId: 'p1', name: 'מלח', unit: 'kg', buyQty: 2 }],
    };
    const res = await confirmPlan(tokenFor('bOrder'), step('C4', 'create', 'purchaseOrders', { label: SUPPLIER, fields }));
    expect(res.status).toBe(200);
    expect(await testDb().collection('purchaseOrders').findOne({ businessId: 'bOrder' })).toMatchObject(fields);
  });

  it('an action that is off is refused at confirm', async () => {
    const proposal = supplierCreate();
    policy._useRowsForTests(ACTIONS.map(row => (row.id === 'C1' ? { ...row, mode: 'off' } : row)));
    const off = await confirm(tokenFor('bSwitch'), proposal);
    expect(off.status).toBe(403);
    expect(off.body).toEqual(failed('action_off'));
    expect(await suppliersOf('bSwitch')).toEqual([]);
    policy._resetForTests();
    expect((await confirm(tokenFor('bSwitch'), proposal)).status).toBe(200);
  });

  it('confirm updates one field and keeps the rest', async () => {
    await seedSupplier('bUp');
    const proposal = phoneUpdate();
    const res = await confirm(tokenFor('bUp'), proposal);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, planId: expect.any(String), steps: [doneStep(proposal, 'sup1')] });
    const [doc] = await suppliersOf('bUp');
    expect(doc.phone).toBe('0527654321');
    expect(doc.email).toBe('a@b.co');
    expect(doc.updatedAt).toBeGreaterThan(1);
  });

  it('confirm refuses an item that changed since the card', async () => {
    await seedSupplier('bOld');
    const before = await suppliersOf('bOld');
    const res = await confirm(tokenFor('bOld'), phoneUpdate(99));
    expect(res.status).toBe(409);
    expect(res.body).toEqual(failed('changed_since'));
    expect(await suppliersOf('bOld')).toEqual(before);
  });

  it('confirm twice does not make two', async () => {
    const token = tokenFor('bTwice');
    const proposal = supplierCreate();
    expect((await confirm(token, proposal)).status).toBe(200);
    const again = await confirm(token, proposal);
    expect(again.status).toBe(409);
    expect(again.body).toEqual(failed('already_used'));
    expect(await suppliersOf('bTwice')).toHaveLength(1);
    // The same change under a new proposal id is still one item.
    const sameName = await confirm(token, supplierCreate());
    expect(sameName.status).toBe(409);
    expect(sameName.body).toEqual(failed('already_exists'));
    expect(await suppliersOf('bTwice')).toHaveLength(1);

    expect((await confirm(token, clientCreate('0501234567'))).status).toBe(200);
    const twin = await confirm(token, clientCreate('050-123-4567'));
    expect(twin.status).toBe(409);
    expect(twin.body).toEqual(failed('already_exists'));
    expect(await clientCount('bTwice')).toBe(1);
  });

  it('staff may not', async () => {
    const staff = tokenFor('bStaff', { businessRole: 'staff' });
    const res = await confirm(staff, supplierCreate());
    expect(res.status).toBe(403);
    expect(res.body).toEqual(failed('forbidden'));

    // Staff may not load the suppliers skill; with another one loaded the supplier is still refused.
    queue = [
      modelCall('load_skill', { id: 'products' }),
      modelCall('propose_create', { type: 'suppliers', fields: { nameHebrew: SUPPLIER } }),
      modelText('אי אפשר'),
    ];
    const turned = await turn(staff);
    expect(turned.status).toBe(200);
    expect(turned.body).not.toHaveProperty('proposal');
    expect(turned.body).not.toHaveProperty('plan');
    const sent = JSON.parse(fetchStub.mock.calls.at(-1)[1].body);
    expect(sent.contents.at(-1).parts[0].functionResponse.response).toEqual({ error: 'forbidden' });
    expect(await suppliersOf('bStaff')).toEqual([]);
  });

  it("another business's item is not found", async () => {
    await seedSupplier('bA');
    const before = await suppliersOf('bA');
    const res = await confirm(tokenFor('bB'), phoneUpdate());
    expect(res.status).toBe(404);
    expect(res.body).toEqual(failed('not_found'));
    expect(await suppliersOf('bA')).toEqual(before);
  });

  it('a module that is off', async () => {
    await testDb().collection('businesses').insertOne({ _id: 'bOff', name: 'bOff', ownerId: 'o', createdAt: 1, modules: [] });
    const res = await confirm(tokenFor('bOff'), clientCreate('0501234567'));
    expect(res.status).toBe(403);
    expect(res.body).toEqual(failed('module_off'));
    expect(await clientCount('bOff')).toBe(0);
  });

  it('confirm calls no model', async () => {
    expect((await confirm(tokenFor('bQuiet'), supplierCreate())).status).toBe(200);
    expect(fetchStub).not.toHaveBeenCalled();
    await _waitForUsageWritesForTests();
    expect(await testDb().collection('aiUsage').countDocuments({})).toBe(0);
  });

  it('bad confirm bodies are refused', async () => {
    await seedSupplier('bBad');
    const before = await suppliersOf('bBad');
    const token = tokenFor('bBad');
    const { targetId: _target, ...noTarget } = phoneUpdate();
    const { id: _id, ...noId } = phoneUpdate();
    const { baseUpdatedAt: _at, ...noBase } = phoneUpdate();
    const twice = supplierCreate({ nameHebrew: 'חדש' });
    const badShapes = [
      { proposal: noId },
      { proposal: noTarget },
      { proposal: { ...supplierCreate({ nameHebrew: 'חדש' }), targetId: 'sup1' } },
      { proposal: supplierCreate({ nameHebrew: 'חדש' }), extra: 1 },
      { plan: { planId: 'plan-0001', steps: [] } },
      { plan: { planId: 'plan-0001', steps: [twice, twice] } },
      { plan: { planId: 'plan-0001', steps: Array.from({ length: 21 }, () => supplierCreate({ nameHebrew: 'חדש' })) } },
      undefined,
    ];
    for (const body of badShapes) {
      const res = await post('/confirm', token, body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'invalid' });
    }
    const badSteps = [
      { ...supplierCreate(), type: 'products' },
      supplierCreate({ nameHebrew: 'חדש', price: '5' }),
      noBase,
    ];
    for (const proposal of badSteps) {
      const res = await confirm(token, proposal);
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject(failed('invalid'));
    }
    expect(await suppliersOf('bBad')).toEqual(before);
  });

  it('off in production', async () => {
    const before = { env: process.env.NODE_ENV, flag: process.env.AI_OPERATOR };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.AI_OPERATOR;
      expect((await confirm(tokenFor('bProd'), supplierCreate())).status).toBe(404);
      process.env.AI_OPERATOR = '1';
      expect((await confirm(tokenFor('bProd'), supplierCreate())).status).toBe(200);
    } finally {
      process.env.NODE_ENV = before.env;
      if (before.flag === undefined) delete process.env.AI_OPERATOR;
      else process.env.AI_OPERATOR = before.flag;
    }
  });
});

describe('plan 1055: a card that waited too long', () => {
  const storeCard = (businessId, userId, proposal, createdAt) => testDb().collection('assistantActions').insertOne({
    _id: `card-${proposal.id}`, businessId, userId, row: 'proposal', proposalId: proposal.id, createdAt,
  });
  const member = businessId => {
    const userId = `old${++userSeq}`;
    return { userId, token: signTestToken({ userId, businessId }) };
  };

  it('an old plan writes nothing, not even its newer steps', async () => {
    const { userId, token } = member('bOld');
    const first = supplierCreate({ nameHebrew: 'ראשון' });
    const second = supplierCreate({ nameHebrew: 'שני' });
    await storeCard('bOld', userId, first, Date.now());
    await storeCard('bOld', userId, second, Date.now() - 12 * 60 * 1000);
    const res = await confirmPlan(token, first, second);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'expired', done: [] });
    expect(operatorConfirmFailureSchema.safeParse(res.body).success).toBe(true);
    expect(await suppliersOf('bOld')).toEqual([]);
  });

  it('a card inside the grace minute and one with no stored row pass', async () => {
    const { userId, token } = member('bGrace');
    const late = supplierCreate({ nameHebrew: 'בזמן' });
    await storeCard('bGrace', userId, late, Date.now() - 10.5 * 60 * 1000);
    expect((await confirm(token, late)).status).toBe(200);
    expect((await confirm(token, supplierCreate({ nameHebrew: 'בלי שורה' }))).status).toBe(200);
  });
});

describe('plan 1059: a value changed on the card', () => {
  const { captureLogs } = require('./helpers/log-capture');
  let logs;
  beforeAll(() => { logs = captureLogs(); });
  beforeEach(async () => {
    logs.records.length = 0;
    await testDb().collection('assistantActions').deleteMany({});
  });

  const cardFor = async (token, fields) => {
    queue = [
      modelCall('load_skill', { id: 'suppliers' }),
      modelCall('propose_update', { type: 'suppliers', id: 'sup1', fields: JSON.stringify(fields) }),
      modelText('הכנתי כרטיס'),
    ];
    const res = await turn(token);
    expect(res.status).toBe(200);
    return res.body.plan.steps[0];
  };

  it('saves what the member typed, logs the field names only, and the undo puts the old value back', async () => {
    await seedSupplier('bCard');
    const token = tokenFor('bCard');
    const card = await cardFor(token, { leadTimeDays: 2 });
    expect(card.editable).toEqual({ leadTimeDays: expect.objectContaining({ kind: 'number' }) });

    const res = await confirm(token, { ...card, fields: { leadTimeDays: 5 } });
    expect(res.status).toBe(200);
    expect((await suppliersOf('bCard'))[0].leadTimeDays).toBe(5);
    const [edited] = logs.records.filter(record => record.event === 'operator.card.edited');
    expect(edited.fields).toEqual(['leadTimeDays']);
    expect(JSON.stringify(edited)).not.toContain(SUPPLIER);

    const undone = await post('/undo', token, { stepId: card.id });
    expect(undone.status).toBe(200);
    expect((await suppliersOf('bCard'))[0].leadTimeDays).toBe(0);
  });

  it('a field the card did not offer is still checked by the confirm', async () => {
    await seedSupplier('bForge');
    const token = tokenFor('bForge');
    const card = await cardFor(token, { leadTimeDays: 2 });
    const res = await confirm(token, { ...card, fields: { leadTimeDays: 2, createdBy: 'someone' } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual(failed('invalid', { field: 'createdBy' }));
    expect((await suppliersOf('bForge'))[0].createdBy).toBe('seed');
  });

  it('a refused value names its field, and the corrected card is saved under the same id', async () => {
    await seedSupplier('bFix');
    const token = tokenFor('bFix');
    const card = await cardFor(token, { leadTimeDays: 2 });
    const refused = await confirm(token, { ...card, fields: { leadTimeDays: 'soon' } });
    expect(refused.body).toEqual(failed('invalid', { field: 'leadTimeDays' }));
    expect(operatorConfirmFailureSchema.safeParse(refused.body).success).toBe(true);
    expect((await confirm(token, { ...card, fields: { leadTimeDays: 3 } })).status).toBe(200);
    expect((await suppliersOf('bFix'))[0].leadTimeDays).toBe(3);
    expect((await confirm(token, card)).body).toEqual(failed('already_used'));
  });
});
