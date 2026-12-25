'use strict';
/**
 * Plan 1008: a turn with a proposal and POST /api/v1/ai/operator/confirm with the real app, listening, so the confirm
 * writes through its own data API. The model is faked by stubbing global fetch.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');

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
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers', 'clients']) await testDb().collection(c).deleteMany({});
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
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

const supplierCreate = (fields = { nameHebrew: SUPPLIER, phone: '0501234567' }) =>
  ({ action: 'create', type: 'suppliers', label: fields.nameHebrew, fields });
const clientCreate = phone => ({ action: 'create', type: 'clients', label: 'דנה', fields: { name: 'דנה', phone } });
const phoneUpdate = (baseUpdatedAt = 1) =>
  ({ action: 'update', type: 'suppliers', id: 'sup1', label: SUPPLIER, fields: { phone: '0527654321' }, baseUpdatedAt });
const seedSupplier = businessId => testDb().collection('suppliers').insertOne({
  _id: 'sup1', businessId, userId: 'seed', createdBy: 'seed', createdAt: 1, updatedAt: 1, schemaVersion: 2,
  nameHebrew: SUPPLIER, phone: '050', email: 'a@b.co', deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
});
const suppliersOf = businessId => testDb().collection('suppliers').find({ businessId }).toArray();
const clientCount = businessId => testDb().collection('clients').countDocuments({ businessId });

describe('POST /api/v1/ai/operator/confirm', () => {
  it('a turn with a proposal answers the card and writes nothing', async () => {
    queue = [
      modelCall('propose_create_item', { type: 'suppliers', fields: { nameHebrew: SUPPLIER } }),
      modelText('הכנתי כרטיס'),
    ];
    const res = await turn(tokenFor('bTurn'));
    expect(res.status).toBe(200);
    expect(res.body.proposal.action).toBe('create');
    expect(await suppliersOf('bTurn')).toEqual([]);
  });

  it('confirm creates a supplier through the data API', async () => {
    const res = await confirm(signTestToken({ userId: 'maker', businessId: 'bMake' }), supplierCreate());
    expect(res.status).toBe(200);
    const [doc] = await suppliersOf('bMake');
    expect(res.body).toEqual({ ok: true, action: 'create', type: 'suppliers', id: doc._id, label: SUPPLIER });
    expect(doc).toMatchObject({
      nameHebrew: SUPPLIER, businessId: 'bMake', createdBy: 'maker', schemaVersion: 2,
      deliveryDays: [], minOrderMov: 0, leadTimeDays: 0,
    });
  });

  it('confirm updates one field and keeps the rest', async () => {
    await seedSupplier('bUp');
    const res = await confirm(tokenFor('bUp'), phoneUpdate());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, action: 'update', type: 'suppliers', id: 'sup1', label: SUPPLIER });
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
    expect(res.body).toEqual({ error: 'changed_since' });
    expect(await suppliersOf('bOld')).toEqual(before);
  });

  it('confirm twice does not make two', async () => {
    const token = tokenFor('bTwice');
    expect((await confirm(token, supplierCreate())).status).toBe(200);
    const again = await confirm(token, supplierCreate());
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: 'already_exists' });
    expect(await suppliersOf('bTwice')).toHaveLength(1);

    expect((await confirm(token, clientCreate('0501234567'))).status).toBe(200);
    const twin = await confirm(token, clientCreate('050-123-4567'));
    expect(twin.status).toBe(409);
    expect(twin.body).toEqual({ error: 'already_exists' });
    expect(await clientCount('bTwice')).toBe(1);
  });

  it('staff may not', async () => {
    const staff = tokenFor('bStaff', { businessRole: 'staff' });
    const res = await confirm(staff, supplierCreate());
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'forbidden' });

    queue = [modelCall('propose_create_item', { type: 'suppliers', fields: { nameHebrew: SUPPLIER } }), modelText('אי אפשר')];
    const turned = await turn(staff);
    expect(turned.status).toBe(200);
    expect(turned.body).not.toHaveProperty('proposal');
    const sent = JSON.parse(fetchStub.mock.calls.at(-1)[1].body);
    expect(sent.contents.at(-1).parts[0].functionResponse.response).toEqual({ error: 'forbidden' });
    expect(await suppliersOf('bStaff')).toEqual([]);
  });

  it("another business's item is not found", async () => {
    await seedSupplier('bA');
    const before = await suppliersOf('bA');
    const res = await confirm(tokenFor('bB'), phoneUpdate());
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
    expect(await suppliersOf('bA')).toEqual(before);
  });

  it('a module that is off', async () => {
    await testDb().collection('businesses').insertOne({ _id: 'bOff', name: 'bOff', ownerId: 'o', createdAt: 1, modules: [] });
    const res = await confirm(tokenFor('bOff'), clientCreate('0501234567'));
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'module_off' });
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
    const { id: _id, ...noId } = phoneUpdate();
    const { baseUpdatedAt: _at, ...noBase } = phoneUpdate();
    const bodies = [
      { proposal: { ...supplierCreate(), type: 'products' } },
      { proposal: supplierCreate({ nameHebrew: 'חדש', price: '5' }) },
      { proposal: noId },
      { proposal: noBase },
      { proposal: { ...supplierCreate({ nameHebrew: 'חדש' }), id: 'sup1' } },
      { proposal: supplierCreate({ nameHebrew: 'חדש' }), extra: 1 },
      undefined,
    ];
    for (const body of bodies) {
      const res = await post('/confirm', token, body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'invalid' });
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
