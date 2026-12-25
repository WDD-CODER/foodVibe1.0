'use strict';
/**
 * Plan 1008 / 1011: a turn with a proposal and POST /api/v1/ai/operator/confirm with the real app, listening, so the
 * confirm writes through its own data API. The model is faked by stubbing global fetch.
 */
const { randomUUID } = require('node:crypto');
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const policy = require('../operator/policy');
const rows = require('../operator/actions.json');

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
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers', 'clients', 'products', 'recipes']) {
    await testDb().collection(c).deleteMany({});
  }
});

afterEach(async () => {
  policy._resetForTests();
  await _waitForUsageWritesForTests();
  vi.unstubAllGlobals();
});

const SUPPLIER = 'ירקות הגליל';
let userSeq = 0;
const tokenFor = (businessId, payload = {}) => signTestToken({ userId: `wr${++userSeq}`, businessId, ...payload });
const post = (url, token, body) => request(app).post('/api/v1/ai/operator' + url)
  .set('Authorization', `Bearer ${token}`)
  .send(body);
const get = (url, token) => request(app).get('/api/v1' + url).set('Authorization', `Bearer ${token}`);
const turn = token => post('/turn', token, { messages: [{ role: 'user', text: 'תוסיף ספק' }] });

const step = (kind, type, extra = {}) => ({
  id: randomUUID(), action: 'C1', kind, type, label: 'x', fields: {}, ...extra,
});
const createStep = (fields, type = 'suppliers') => step('create', type, { fields });
const supplierCreate = (fields = { nameHebrew: SUPPLIER, phone: '0501234567' }) => createStep(fields);
const phoneUpdate = (baseUpdatedAt = 1) =>
  step('update', 'suppliers', { targetId: 'sup1', fields: { phone: '0527654321' }, baseUpdatedAt });
const confirm = (token, ...steps) => post('/confirm', token, { plan: { planId: randomUUID(), steps } });

const seedSupplier = businessId => testDb().collection('suppliers').insertOne({
  _id: 'sup1', businessId, userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2,
  nameHebrew: SUPPLIER, phone: '050', email: 'a@b.co', deliveryDays: [1], minOrderMov: 0, leadTimeDays: 0,
});
const suppliersOf = businessId => testDb().collection('suppliers').find({ businessId }).toArray();
const clientCount = businessId => testDb().collection('clients').countDocuments({ businessId });

describe('POST /api/v1/ai/operator/confirm', () => {
  it('a turn with a proposal answers the card and writes nothing', async () => {
    queue = [
      modelCall('propose_create', { type: 'suppliers', fields: JSON.stringify({ nameHebrew: SUPPLIER }) }),
      modelText('הכנתי כרטיס'),
    ];
    const res = await turn(tokenFor('bTurn'));
    expect(res.status).toBe(200);
    expect(res.body.plan.steps[0].kind).toBe('create');
    expect(res.body.proposal).toEqual(res.body.plan.steps[0]);
    expect(await suppliersOf('bTurn')).toEqual([]);
  });

  it('delivery days are saved for a supplier', async () => {
    const one = createStep({ nameHebrew: SUPPLIER, deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2 });
    const res = await confirm(signTestToken({ userId: 'maker', businessId: 'bMake' }), one);
    expect(res.status).toBe(200);
    const [doc] = await suppliersOf('bMake');
    expect(res.body).toEqual({
      ok: true,
      planId: expect.any(String),
      steps: [{ id: one.id, action: 'C1', kind: 'create', type: 'suppliers', targetId: doc._id, label: SUPPLIER }],
    });
    expect(doc).toMatchObject({
      nameHebrew: SUPPLIER, businessId: 'bMake', createdBy: 'maker', schemaVersion: 2,
      deliveryDays: [0, 3], minOrderMov: 150, leadTimeDays: 2,
    });
  });

  it('confirm updates one field and keeps the rest', async () => {
    await seedSupplier('bUp');
    const res = await confirm(tokenFor('bUp'), phoneUpdate());
    expect(res.status).toBe(200);
    expect(res.body.steps[0]).toMatchObject({ kind: 'update', action: 'C2', targetId: 'sup1', label: SUPPLIER });
    const [doc] = await suppliersOf('bUp');
    expect(doc.phone).toBe('0527654321');
    expect(doc.email).toBe('a@b.co');
    expect(doc.deliveryDays).toEqual([1]);
    expect(doc.updatedAt).toBeGreaterThan(1);
  });

  it('confirm refuses an item that changed since the card', async () => {
    await seedSupplier('bOld');
    const before = await suppliersOf('bOld');
    const res = await confirm(tokenFor('bOld'), phoneUpdate(99));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'changed_since', failedStep: 0, done: [] });
    expect(await suppliersOf('bOld')).toEqual(before);
  });

  it('a plan of three steps stops at the failed second step', async () => {
    const missing = step('update', 'suppliers', { targetId: 'nope', fields: { phone: '1' }, baseUpdatedAt: 1 });
    const first = createStep({ nameHebrew: 'ספק א' });
    const res = await confirm(tokenFor('bThree'), first, missing, createStep({ nameHebrew: 'ספק ב' }));
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: 'not_found', failedStep: 1 });
    expect(res.body.done.map(d => d.id)).toEqual([first.id]);
    expect((await suppliersOf('bThree')).map(s => s.nameHebrew)).toEqual(['ספק א']);
  });

  it('trash then restore a supplier', async () => {
    await seedSupplier('bBin');
    const token = tokenFor('bBin');
    const trashed = await confirm(token, step('trash', 'suppliers', { targetId: 'sup1', baseUpdatedAt: 1 }));
    expect(trashed.status).toBe(200);
    expect((await suppliersOf('bBin'))[0].deletedAt).toEqual(expect.any(Number));
    expect((await get('/data/suppliers', token)).body).toEqual([]);
    expect((await confirm(token, step('restore', 'suppliers', { targetId: 'sup1' }))).status).toBe(200);
    expect((await get('/data/suppliers', token)).body.map(s => s._id)).toEqual(['sup1']);
    expect((await suppliersOf('bBin'))[0]).not.toHaveProperty('deletedAt');

    const base = { businessId: 'bBin', userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2 };
    await testDb().collection('products').insertOne({ ...base, _id: 'prod1', nameHebrew: 'קמח', baseUnit: 'kg' });
    await testDb().collection('recipes').insertOne({
      ...base, _id: 'rec1', nameHebrew: 'בצק', ingredients: [{ _id: 'i1', referenceId: 'prod1', amount: 1, unit: 'kg' }],
    });
    const used = await confirm(token, step('trash', 'products', { targetId: 'prod1', baseUpdatedAt: 1 }));
    expect(used.status).toBe(409);
    expect(used.body).toMatchObject({ error: 'in_use', failedStep: 0 });
    expect(await testDb().collection('products').findOne({ _id: 'prod1' })).not.toHaveProperty('deletedAt');
  });

  it('a staff member is refused money and suppliers', async () => {
    const staff = tokenFor('bStaff', { businessRole: 'staff' });
    const supplier = await confirm(staff, supplierCreate());
    expect(supplier.status).toBe(403);
    expect(supplier.body).toMatchObject({ error: 'forbidden' });
    const priced = createStep({
      nameHebrew: 'קמח', baseUnit: 'kg', sources: [{ supplierId: 'sup1', price: 5 }], purchaseOptions: [],
      categories: [], yieldFactor: 1, allergens: [], minStockLevel: 0, expiryDaysDefault: 0,
    }, 'products');
    const product = await confirm(staff, priced);
    expect(product.status).toBe(403);
    expect(product.body).toMatchObject({ error: 'money_forbidden' });
    expect(await suppliersOf('bStaff')).toEqual([]);
    expect(await testDb().collection('products').countDocuments({ businessId: 'bStaff' })).toBe(0);

    queue = [modelCall('propose_create', { type: 'suppliers', fields: { nameHebrew: SUPPLIER } }), modelText('אי אפשר')];
    const turned = await turn(staff);
    expect(turned.status).toBe(200);
    expect(turned.body).not.toHaveProperty('proposal');
    expect(turned.body).not.toHaveProperty('plan');
    const sent = JSON.parse(fetchStub.mock.calls.at(-1)[1].body);
    expect(sent.contents.at(-1).parts[0].functionResponse.response).toEqual({ error: 'forbidden' });
  });

  it('an action that is off is refused at confirm', async () => {
    policy._useRowsForTests(rows.map(r => (r.id === 'C1' ? { ...r, mode: 'off' } : r)));
    const token = tokenFor('bSwitch');
    const one = supplierCreate();
    const res = await confirm(token, one);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: 'action_off' });
    expect(await suppliersOf('bSwitch')).toEqual([]);
    policy._resetForTests();
    expect((await confirm(token, one)).status).toBe(200);
  });

  it('confirm twice does not make two', async () => {
    const token = tokenFor('bTwice');
    const body = { plan: { planId: randomUUID(), steps: [supplierCreate()] } };
    expect((await post('/confirm', token, body)).status).toBe(200);
    const again = await post('/confirm', token, body);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'already_used', failedStep: 0, done: [] });
    expect(await suppliersOf('bTwice')).toHaveLength(1);
  });

  it("another business's item is not found", async () => {
    await seedSupplier('bA');
    const before = await suppliersOf('bA');
    const res = await confirm(tokenFor('bB'), phoneUpdate());
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: 'not_found' });
    expect(await suppliersOf('bA')).toEqual(before);
  });

  it('a module that is off', async () => {
    await testDb().collection('businesses').insertOne({ _id: 'bOff', name: 'bOff', ownerId: 'o', createdAt: 1, modules: [] });
    const res = await confirm(tokenFor('bOff'), createStep({ name: 'דנה', phone: '0501234567' }, 'clients'));
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: 'module_off' });
    expect(await clientCount('bOff')).toBe(0);
  });

  it('confirm calls no model', async () => {
    const res = await post('/confirm', tokenFor('bQuiet'), { proposal: supplierCreate() });
    expect(res.status).toBe(200);
    expect(fetchStub).not.toHaveBeenCalled();
    await _waitForUsageWritesForTests();
    expect(await testDb().collection('aiUsage').countDocuments({})).toBe(0);
  });

  it('bad confirm bodies are refused', async () => {
    await seedSupplier('bBad');
    const before = await suppliersOf('bBad');
    const token = tokenFor('bBad');
    const { targetId: _id, ...noTarget } = phoneUpdate();
    const { baseUpdatedAt: _at, ...noBase } = phoneUpdate();
    const bodies = [
      { proposal: { ...supplierCreate(), type: 'users' } },
      { proposal: supplierCreate({ nameHebrew: 'חדש', price: '5' }) },
      { proposal: noTarget },
      { proposal: noBase },
      { proposal: { ...supplierCreate({ nameHebrew: 'חדש' }), targetId: 'sup1' } },
      { proposal: supplierCreate({ nameHebrew: 'חדש' }), extra: 1 },
      { plan: { planId: randomUUID(), steps: [] } },
      undefined,
    ];
    for (const body of bodies) {
      const res = await post('/confirm', token, body);
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('invalid');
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
