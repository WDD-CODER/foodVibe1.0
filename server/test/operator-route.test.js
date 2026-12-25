'use strict';
/**
 * Plan 1006: POST /api/v1/ai/operator/turn with the real app, listening, so the tools read its own API. The model is
 * faked by stubbing global fetch: a queue of answers and a record of every request body.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { operatorProposalSchema } = require('../generated/schemas/ai-operator.schema');

let app;
let server;
let queue;
let sent;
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
const modelCall = (name, args, id = 'call-1') => modelParts([{ functionCall: { name, args, id }, thoughtSignature: 'sig-1' }]);

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  queue = [];
  sent = [];
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    sent.push(JSON.parse(options.body));
    return queue.shift();
  }));
  await _waitForUsageWritesForTests();
  const db = testDb();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'products', 'clients']) await db.collection(c).deleteMany({});
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  vi.unstubAllGlobals();
});

let userSeq = 0;
const ask = (businessId, payload = {}) =>
  request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `op${++userSeq}`, businessId, ...payload })}`)
    .send({ messages: [{ role: 'user', text: 'יש לי עגבניות?' }] });

const seedProduct = businessId => testDb().collection('products').insertOne({
  _id: 'prod1', businessId, userId: 'seed', nameHebrew: 'עגבנייה', baseUnit: 'kg', sources: [{ price: 12 }],
});
const seedBusiness = (_id, fields = {}) =>
  testDb().collection('businesses').insertOne({ _id, name: _id, ownerId: 'o', createdAt: 1, ...fields });

/** The functionResponse parts of the last request the fake model received. */
const toolResults = () => sent.at(-1).contents.at(-1).parts.map(p => p.functionResponse);

describe('POST /api/v1/ai/operator/turn', () => {
  it('answers from a tool result', async () => {
    await seedProduct('bA');
    queue = [modelCall('find_items', { type: 'products', text: 'עגבני' }), modelText('כן, עגבנייה')];
    const res = await ask('bA');
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe('כן, עגבנייה');
    expect(res.body.steps).toEqual([{ tool: 'find_items', ok: true, count: 1 }]);
    expect(typeof res.body.model).toBe('string');
    const [response] = toolResults();
    expect(response.id).toBe('call-1');
    expect(response.response.items[0]._id).toBe('prod1');
  });

  it("keeps the model's part as it came", async () => {
    queue = [modelCall('count_items', { type: 'products' }), modelText('0')];
    await ask('bKeep');
    expect(sent[1].contents[1]).toEqual({
      role: 'model',
      parts: [{ functionCall: { name: 'count_items', args: { type: 'products' }, id: 'call-1' }, thoughtSignature: 'sig-1' }],
    });
  });

  it('another business sees nothing', async () => {
    await seedProduct('bA');
    queue = [modelCall('find_items', { type: 'products', text: 'עגבני' }), modelText('לא נמצא')];
    const res = await ask('bB');
    expect(res.status).toBe(200);
    expect(toolResults()[0].response).toEqual({ items: [], matched: 0 });
  });

  it('staff never get money', async () => {
    await seedProduct('bS');
    await testDb().collection('clients').insertOne({
      _id: 'cl1', businessId: 'bS', userId: 'seed', name: 'דנה', phone: '0500000000', email: 'd@t.test',
      tags: [], kinds: [], createdBy: 'seed', createdAt: 1, updatedAt: 1,
    });
    const both = () => [
      modelParts([
        { functionCall: { name: 'get_item', args: { type: 'products', id: 'prod1' }, id: 'a' }, thoughtSignature: 'sig-1' },
        { functionCall: { name: 'get_item', args: { type: 'clients', id: 'cl1' }, id: 'b' } },
      ]),
      modelText('בבקשה'),
    ];

    queue = both();
    expect((await ask('bS', { businessRole: 'staff' })).status).toBe(200);
    const [product, client] = toolResults();
    expect(product.response.item.sources[0]).not.toHaveProperty('price');
    const allowed = ['_id', 'name', 'phone', 'tags', 'kinds', 'createdBy', 'createdAt', 'updatedAt'];
    expect(client.response.item.name).toBe('דנה');
    expect(Object.keys(client.response.item).filter(k => !allowed.includes(k))).toEqual([]);

    queue = both();
    expect((await ask('bS')).status).toBe(200);
    expect(toolResults()[0].response.item.sources[0].price).toBe(12);
  });

  it('module off', async () => {
    await seedBusiness('bNoEvents', { modules: [] });
    queue = [modelCall('find_items', { type: 'menuEvents' }), modelText('החלק הזה כבוי')];
    const res = await ask('bNoEvents');
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe('החלק הזה כבוי');
    expect(toolResults()[0].response).toEqual({ error: 'module_off' });
  });

  it('one allowance count for a whole turn', async () => {
    await seedBusiness('bCount');
    queue = [
      modelCall('count_items', { type: 'products' }, 'a'),
      modelCall('count_items', { type: 'recipes' }, 'b'),
      modelText('אפס'),
    ];
    const res = await ask('bCount');
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(3);
    await _waitForUsageWritesForTests();
    expect((await testDb().collection('businesses').findOne({ _id: 'bCount' })).aiMonthUsed).toBe(1);
    const rows = await testDb().collection('aiUsage').find({}).toArray();
    expect(rows.map(r => r.feature)).toEqual(['operator_turn', 'operator_turn', 'operator_turn']);
  });

  it('off in production', async () => {
    const before = { env: process.env.NODE_ENV, flag: process.env.AI_OPERATOR };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.AI_OPERATOR;
      expect((await ask('bProd')).status).toBe(404);
      expect(sent).toHaveLength(0);
      process.env.AI_OPERATOR = '1';
      queue = [modelText('שלום')];
      expect((await ask('bProd')).status).toBe(200);
    } finally {
      process.env.NODE_ENV = before.env;
      if (before.flag === undefined) delete process.env.AI_OPERATOR;
      else process.env.AI_OPERATOR = before.flag;
    }
  });

  it("the model's limit reaches the caller", async () => {
    queue = [jsonResponse(429, {
      error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] },
    })];
    const res = await ask('bLimit');
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('model_exhausted');
    expect(typeof res.body.nextModel).toBe('string');
  });

  it("the AI account's own refusal reaches the caller", async () => {
    queue = [jsonResponse(402, { error: { message: 'Your prepayment credits are depleted.' } })];
    const depleted = await ask('bCredit');
    expect(depleted.status).toBe(502);
    expect(depleted.body).toMatchObject({ code: 'ai_error', geminiStatus: 402 });
    expect(sent).toHaveLength(1);

    // The client tries a 503 again: one stub answer per attempt.
    queue = Array.from({ length: 4 }, () => jsonResponse(503, { error: { message: 'overloaded' } }));
    const busy = await ask('bCredit');
    expect(busy.status).toBe(502);
    expect(busy.body).toMatchObject({ code: 'ai_error', geminiStatus: 503 });
  });

  it('the turn answer carries the names', async () => {
    await testDb().collection('clients').insertOne({
      _id: 'cl9', businessId: 'bName', userId: 'seed', name: 'דנה כהן', phone: '0500000009',
      tags: [], kinds: [], createdBy: 'seed', createdAt: 1, updatedAt: 1,
    });
    await testDb().collection('menuEvents').insertOne({
      _id: 'ev9', businessId: 'bName', userId: 'seed', name: 'חתונה', guestCount: 120, sections: [],
      createdAt: 1, updatedAt: 1,
    });
    queue = [
      modelCall('load_skill', { id: 'events-intake' }, 'a'),
      modelCall('propose_update', { type: 'menuEvents', id: 'ev9', fields: { clientId: 'cl9' } }, 'b'),
      modelText('הכנתי'),
    ];
    const res = await ask('bName');
    expect(res.status).toBe(200);
    expect(res.body.plan.steps[0].names).toEqual({ clientId: 'דנה כהן' });
    expect(res.body.proposal).toEqual(res.body.plan.steps[0]);
    expect(operatorProposalSchema.safeParse(res.body.plan.steps[0]).success).toBe(true);
    expect(res.body).not.toHaveProperty('links');
  });

  it('a spending cap reaches the caller', async () => {
    // The client tries a 429 again: one stub answer per attempt.
    const refused = message => Array.from({ length: 4 }, () => jsonResponse(429, { error: { message } }));
    queue = refused('Your project has exceeded its monthly spending cap.');
    const capped = await ask('bCap');
    expect(capped.status).toBe(502);
    expect(capped.body).toMatchObject({ code: 'ai_error', geminiStatus: 429, spendCap: true });

    resetForTests();
    queue = refused('Resource has been exhausted (e.g. check quota).');
    const busy = await ask('bCap');
    expect(busy.status).toBe(502);
    expect(busy.body).toMatchObject({ code: 'ai_error', geminiStatus: 429 });
    expect(busy.body).not.toHaveProperty('spendCap');
  }, 30000);

  it('refuses a body whose last message is not from the user', async () => {
    const res = await request(app).post('/api/v1/ai/operator/turn')
      .set('Authorization', `Bearer ${signTestToken({ userId: 'opBad', businessId: 'bBad' })}`)
      .send({ messages: [{ role: 'assistant', text: 'שלום' }] });
    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});
