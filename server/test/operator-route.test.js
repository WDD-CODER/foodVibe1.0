'use strict';
/**
 * Plan 1006: POST /api/v1/ai/operator/turn with the real app, listening, so the tools read its own API. The model is
 * faked by stubbing global fetch: a queue of answers and a record of every request body.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/ai/ai-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { _resetUsedForTests } = require('../services/operator-confirm');
const policy = require('../operator/policy');
const ACTIONS = require('../operator/actions.json');
const { operatorProposalSchema, operatorTurnResponseSchema } = require('../generated/schemas/ai-operator.schema');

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
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'products', 'clients', 'suppliers', 'assistantActions']) await db.collection(c).deleteMany({});
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  policy._resetForTests();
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
      _id: 'clDana', businessId: 'bNames', userId: 'seed', name: 'דנה כהן', phone: '0500000001',
      tags: [], kinds: [], createdBy: 'seed', createdAt: 1, updatedAt: 1,
    });
    await testDb().collection('menuEvents').insertOne({
      _id: 'evNames', businessId: 'bNames', userId: 'seed', name: 'חתונה', createdAt: 1, updatedAt: 1,
    });
    queue = [
      modelCall('load_skill', { id: 'events-intake' }),
      modelCall('propose_update', { type: 'menuEvents', id: 'evNames', fields: { clientId: 'clDana' } }),
      modelText('לאשר?'),
    ];
    const res = await ask('bNames');
    expect(res.status).toBe(200);
    expect(res.body.plan.steps[0].names).toEqual({ clientId: 'דנה כהן' });
    expect(res.body.proposal).toEqual(res.body.plan.steps[0]);
    expect(operatorProposalSchema.safeParse(res.body.proposal).success).toBe(true);
    await testDb().collection('menuEvents').deleteMany({});
  });

  it('an action that is off answers with a link to its page', async () => {
    policy._useRowsForTests(ACTIONS.map(row => (row.id === 'E9.equipment.create' ? { ...row, mode: 'off' } : row)));
    queue = [
      modelCall('load_skill', { id: 'suppliers' }),
      modelCall('propose_create', { type: 'equipment', fields: { nameHebrew: 'א' } }),
      modelText('זה כבוי אצלי'),
    ];
    const res = await ask('bOff');
    expect(res.status).toBe(200);
    expect(res.body.links).toEqual([{ label: 'הוספת ציוד', page: '/inventory/equipment' }]);
    expect(operatorTurnResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('a spending cap reaches the caller', async () => {
    const refused = message => Array.from({ length: 4 }, () => jsonResponse(429, { error: { message } }));
    queue = refused('Your project has exceeded its monthly spending cap.');
    const capped = await ask('bCap');
    expect(capped.status).toBe(502);
    expect(capped.body).toMatchObject({ code: 'ai_error', geminiStatus: 429, spendCap: true });

    queue = refused('Resource has been exhausted (e.g. check quota).');
    const busy = await ask('bCap');
    expect(busy.status).toBe(502);
    expect(busy.body).toMatchObject({ code: 'ai_error', geminiStatus: 429 });
    expect(busy.body).not.toHaveProperty('spendCap');
  });

  it('the undo button takes back the step it stands next to, once', async () => {
    _resetUsedForTests();
    const token = signTestToken({ userId: 'opUndo', businessId: 'bUndo' });
    const post = (url, body) => request(app).post('/api/v1/ai/operator' + url).set('Authorization', `Bearer ${token}`).send(body);
    const create = (id, name) => ({
      id, action: 'C1', kind: 'create', type: 'suppliers', label: name, fields: { nameHebrew: name },
      // The display fields come back with the plan and are not written.
      names: { x: 'y' },
    });
    const confirmed = await post('/confirm', {
      plan: { planId: 'plan-undo-1', steps: [create('step-undo-1', 'ירקות'), create('step-undo-2', 'דגים')] },
    });
    expect(confirmed.status).toBe(200);
    const names = async () => (await testDb().collection('suppliers').find({ businessId: 'bUndo', deletedAt: null }).toArray()).map(d => d.nameHebrew).sort();
    expect(await names()).toEqual(['דגים', 'ירקות']);
    expect((await testDb().collection('suppliers').findOne({ nameHebrew: 'דגים' }))).not.toHaveProperty('names');

    const early = await post('/undo', { stepId: 'step-undo-1' });
    expect([early.status, early.body]).toEqual([404, { error: 'nothing_to_undo' }]);
    const undone = await post('/undo', { stepId: 'step-undo-2' });
    expect(undone.status).toBe(200);
    expect(undone.body.undone).toMatchObject({ kind: 'trash', type: 'suppliers', label: 'דגים' });
    expect(await names()).toEqual(['ירקות']);
    expect((await post('/undo', { stepId: 'step-undo-2' })).body).toEqual({ error: 'nothing_to_undo' });

    // Refused because the item changed; when it is as it was again, the same button works.
    const suppliers = testDb().collection('suppliers');
    const { _id, updatedAt } = await suppliers.findOne({ nameHebrew: 'ירקות' });
    await suppliers.updateOne({ _id }, { $set: { updatedAt: updatedAt + 1 } });
    const changed = await post('/undo', { stepId: 'step-undo-1' });
    expect([changed.status, changed.body]).toEqual([409, { error: 'changed_since' }]);
    await suppliers.updateOne({ _id }, { $set: { updatedAt } });
    expect((await post('/undo', { stepId: 'step-undo-1' })).status).toBe(200);
    expect(sent).toHaveLength(0);
  });

  it('refuses a body whose last message is not from the user', async () => {
    const res = await request(app).post('/api/v1/ai/operator/turn')
      .set('Authorization', `Bearer ${signTestToken({ userId: 'opBad', businessId: 'bBad' })}`)
      .send({ messages: [{ role: 'assistant', text: 'שלום' }] });
    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe('plan 1055: a turn holds one job', () => {
  const send = (count, extra = {}) => request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `op${++userSeq}`, businessId: 'bJob' })}`)
    .send({
      messages: Array.from({ length: count }, (_, at) => ({ role: (count - at) % 2 ? 'user' : 'assistant', text: 'א' })),
      ...extra,
    });

  it('12 messages pass and 13 answer 400', async () => {
    queue = [modelText('כן')];
    expect((await send(12)).status).toBe(200);
    const over = await send(13);
    expect(over.status).toBe(400);
    expect(sent).toHaveLength(1);
  });

  it('an unknown lastStepId adds nothing and is no error, a malformed one is refused', async () => {
    queue = [modelText('כן')];
    expect((await send(1, { lastStepId: 'nothing-of-mine' })).status).toBe(200);
    expect(sent[0].system_instruction.parts[0].text).not.toContain('just finished a job');
    expect((await send(1, { lastStepId: 'x' })).status).toBe(400);
  });
});

describe('plan 1056: the open page', () => {
  const send = (businessId, page) => request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `op${++userSeq}`, businessId, businessRole: 'owner' })}`)
    .send({ messages: [{ role: 'user', text: 'כמה יש ממנו?' }], page });
  const system = () => sent.at(-1).system_instruction.parts[0].text;

  it('tells the model which product is open', async () => {
    await seedProduct('bPage');
    queue = [modelText('כן')];
    expect((await send('bPage', { route: 'product', id: 'prod1' })).status).toBe(200);
    expect(system()).toContain('looking at this item now');
    expect(system()).toContain('{"type":"products","id":"prod1","name":"עגבנייה"}');
  });

  it('an item of another business adds nothing', async () => {
    await seedProduct('bOther');
    queue = [modelText('כן')];
    expect((await send('bPage', { route: 'product', id: 'prod1' })).status).toBe(200);
    expect(system()).not.toContain('looking at this item now');
    expect(system()).not.toContain('עגבנייה');
  });

  it('a page outside the list, or anything more than a route and an id, is refused', async () => {
    const bad = [{ route: 'settings' }, { route: 'product', id: 'a?b=1' }, { route: 'product', id: 'prod1', query: 'x' }];
    for (const page of bad) expect((await send('bPage', page)).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe('plan 1059: working steps and answer buttons', () => {
  const bus = require('../services/live-bus');
  afterEach(() => bus.resetLive());

  const listener = (userId, businessId, tabId) => {
    const res = { data: [], status: () => res, set: () => res, flushHeaders: () => {}, on: () => {}, end: () => {} };
    res.write = text => { res.data.push(text); };
    bus.openStream(res, { userId, businessId, tabId, iat: 1 });
    return () => res.data.filter(text => text.startsWith('data: ')).map(text => JSON.parse(text.slice(6)));
  };
  const turnOf = (userId, businessId, body, tab) => request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId, businessId })}`)
    .set(tab ? { 'X-Tab-Id': tab } : {})
    .send({ messages: [{ role: 'user', text: 'יש לי עגבניות?' }], ...body });
  const answers = () => [modelCall('find_items', { type: 'products', text: 'עגבני' }), modelText('כן')];

  it('tells the asking tab a code only, and nobody else', async () => {
    await seedProduct('bStep');
    const asked = listener('stepper', 'bStep', 'tab-a');
    const otherTab = listener('stepper', 'bStep', 'tab-b');
    queue = answers();
    const res = await turnOf('stepper', 'bStep', { turnId: 'turn-0001' }, 'tab-a');
    expect(res.status).toBe(200);
    expect(asked()).toEqual([{ type: 'operator-step', turnId: 'turn-0001', step: 'item' }]);
    expect(otherTab()).toEqual([]);

    queue = answers();
    await turnOf('stepper', 'bStep', {}, 'tab-a');
    expect(asked()).toHaveLength(1);
  });

  it('a question about two found items answers their buttons', async () => {
    await testDb().collection('products').insertMany(['מלוח', 'מלול'].map((word, i) => ({
      _id: 'near' + i, businessId: 'bNear', userId: 'seed', nameHebrew: 'דג ' + word, baseUnit: 'kg', sources: [],
    })));
    queue = [
      modelCall('load_skill', { id: 'reads' }),
      modelCall('resolve_item', { type: 'products', name: 'דג מלוך' }),
      modelText('איזה מהם?'),
    ];
    const res = await turnOf('asker', 'bNear', {});
    expect(res.status).toBe(200);
    expect(res.body.choices).toEqual([{ label: 'דג מלוח', text: 'דג מלוח' }, { label: 'דג מלול', text: 'דג מלול' }]);
    expect(operatorTurnResponseSchema.safeParse(res.body).success).toBe(true);
  });
});
