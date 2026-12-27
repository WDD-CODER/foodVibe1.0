'use strict';
/**
 * Plan 1018: a photo in the assistant chat. The turn request and the model request with plain calls; the route with the
 * real app, listening, and a stubbed global fetch as the model.
 */
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { captureLogs } = require('./helpers/log-capture');
const { resetForTests, modelTakes } = require('../services/ai/ai-client');
const { MODEL_MEDIA, DEFAULT_MODELS } = require('../services/ai/adapters/gemini');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');
const { runOperatorTurn } = require('../services/operator-turn');
const { parseResponse } = require('../services/ai/adapters/gemini');
const { buildOperatorBody } = require('../services/operator-prompt');
const { runActionTool, turnLinks } = require('../services/operator-action-tools');
const { loadSkill } = require('../operator/skills');
const {
  operatorTurnRequestSchema, OPERATOR_IMAGE_MAX_BASE64, OPERATOR_MAX_MESSAGES, OPERATOR_TEXT_MAX,
} = require('../generated/schemas/ai-operator.schema');

let app;
let server;
let logs;
let queue;
let sent;
let urls;
const portBefore = process.env.PORT;

beforeAll(async () => {
  app = await buildTestApp();
  logs = captureLogs();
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
const modelCall = (name, args) => modelParts([{ functionCall: { name, args, id: 'call-1' } }]);

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  queue = [];
  sent = [];
  urls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    urls.push(String(url));
    sent.push(JSON.parse(options.body));
    return queue.shift();
  }));
  await _waitForUsageWritesForTests();
  const db = testDb();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'products', 'assistantActions', 'files', 'aiDrafts']) {
    await db.collection(c).deleteMany({});
  }
  logs.records.length = 0;
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const DATA = 'QUJD'.repeat(200);
const IMAGE = Object.freeze({ mimeType: 'image/png', base64: DATA });
const messages = [{ role: 'user', text: 'שלום' }, { role: 'assistant', text: 'היי' }, { role: 'user', text: 'תוסיף את המוצר הזה' }];
const owner = { userId: 'u1', businessId: 'b', businessRole: 'owner' };

let userSeq = 0;
const post = (businessId, body) =>
  request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `photo${++userSeq}`, businessId })}`)
    .send(body);
const turnBody = (extra = {}) => ({ messages: [{ role: 'user', text: 'מה זה?' }], ...extra });

const fakeLog = () => ({ info: vi.fn(), warn: vi.fn() });
const api = () => ({ get: vi.fn(async url => ({ status: 200, body: url.endsWith('taxonomyTerms') ? [{ _id: 't1', kind: 'unit', key: 'kg' }] : [] })) });
const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
const call = (name, args) => reply([{ functionCall: { name, args } }]);
const text = words => reply([{ text: words }]);
const scripted = (...answers) => {
  const ask = vi.fn();
  for (const answer of answers) ask.mockResolvedValueOnce(answer);
  return ask;
};
const run = (ask, extra = {}) =>
  runOperatorTurn({ messages, ask, api: api(), log: fakeLog(), user: owner, ...extra });
const imageParts = body => body.messages.flatMap(message => message.parts).filter(part => part.type === 'image');

/** Every string of a log record, at any depth. */
const strings = value => {
  if (typeof value === 'string') return [value];
  return value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
};

describe('plan 1018: a photo in the turn', () => {
  it('the turn request takes one image of the allowed kinds', () => {
    const parse = extra => operatorTurnRequestSchema.safeParse(turnBody(extra)).success;
    expect(parse({})).toBe(true);
    for (const mimeType of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(parse({ image: { mimeType, base64: 'AAAA' } }), mimeType).toBe(true);
    }
    expect(OPERATOR_IMAGE_MAX_BASE64).toBe(1_500_000);
    for (const image of [
      { mimeType: 'image/gif', base64: 'AAAA' },
      { mimeType: 'image/svg+xml', base64: 'AAAA' },
      { mimeType: 'image/png', base64: '' },
      { mimeType: 'image/png', base64: 'A'.repeat(OPERATOR_IMAGE_MAX_BASE64 + 1) },
      { mimeType: 'image/png', base64: 'AAAA', name: 'a.png' },
    ]) expect(parse({ image })).toBe(false);
    expect(parse({ images: [{ mimeType: 'image/png', base64: 'AAAA' }] })).toBe(false);
    expect(OPERATOR_IMAGE_MAX_BASE64 + OPERATOR_MAX_MESSAGES * OPERATOR_TEXT_MAX * 2).toBeLessThan(2_097_152);
  });

  it('the model request carries the photo on the last user message', () => {
    const now = new Date('2026-03-10T09:30:00Z');
    const body = buildOperatorBody({ messages, now, toolsAllowed: true, user: owner, image: IMAGE });
    const last = body.messages.at(-1);
    expect(last.role).toBe('user');
    expect(last.parts).toEqual([{ type: 'image', mimeType: 'image/png', data: DATA }, { type: 'text', text: 'תוסיף את המוצר הזה' }]);
    expect(imageParts(body)).toHaveLength(1);
    expect(body.system).toContain('The member attached a photo to the last message.');

    const plain = buildOperatorBody({ messages, now, toolsAllowed: true, user: owner });
    expect(imageParts(plain)).toEqual([]);
    expect(plain.system).not.toContain('attached a photo');
  });

  it('the photo rides in every round of the turn', async () => {
    const script = () => [call('find_items', { type: 'products' }), text('מלח')];
    const ask = scripted(...script());
    await run(ask, { image: IMAGE });
    for (const [body] of ask.mock.calls) expect(imageParts(body)).toHaveLength(1);

    const plain = scripted(...script());
    await run(plain);
    expect(ask).toHaveBeenCalledTimes(plain.mock.calls.length);

    const long = vi.fn(async () => call('count_items', { type: 'products' }));
    await run(long, { image: IMAGE });
    const [closing] = long.mock.calls.at(-1);
    expect(closing.toolChoice).toBe('none');
    expect(imageParts(closing)).toHaveLength(1);
  });

  it('the route asks for a vision model, counts like any turn and keeps no picture', async () => {
    await testDb().collection('businesses').insertOne({ _id: 'bPhoto', name: 'bPhoto', ownerId: 'o', createdAt: 1, aiMonthlyScans: 7 });
    queue = [modelCall('count_items', { type: 'products' }), modelText('זה קמח')];
    const res = await post('bPhoto', turnBody({ image: IMAGE }));
    await _waitForUsageWritesForTests();
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe('זה קמח');

    expect(sent).toHaveLength(2);
    const pictures = body => body.contents.flatMap(content => content.parts).filter(part => part.inlineData);
    for (const body of sent) expect(pictures(body)).toEqual([{ inlineData: { mimeType: 'image/png', data: DATA } }]);
    for (const url of urls) expect(modelTakes(/models\/([^:]+):/.exec(url)[1], 'image'), url).toBe(true);

    const usage = await testDb().collection('aiUsage').find({}).toArray();
    expect(usage.map(row => row.feature)).toEqual(['operator_turn', 'operator_turn']);
    expect((await testDb().collection('businesses').findOne({ _id: 'bPhoto' })).aiMonthlyScans).toBe(7);

    const values = logs.records.flatMap(strings);
    expect(values.filter(value => value.length > 300 || value === DATA)).toEqual([]);
    expect(logs.byEvent('operator.turn.ok')).toHaveLength(1);
    expect(logs.byEvent('operator.turn.ok')[0].hasImage).toBe(true);
    expect(await testDb().collection('files').countDocuments()).toBe(0);
    expect(await testDb().collection('aiDrafts').countDocuments()).toBe(0);
  });

  it('a wrong or too large photo is refused before any model call', async () => {
    for (const body of [
      turnBody({ image: { mimeType: 'image/gif', base64: 'AAAA' } }),
      turnBody({ image: { mimeType: 'image/png', base64: 'A'.repeat(OPERATOR_IMAGE_MAX_BASE64 + 1) } }),
      { messages: [{ role: 'user', text: '' }], image: IMAGE },
    ]) {
      const res = await post('bBad', body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'INVALID_REQUEST' });
    }
    expect(sent).toEqual([]);
  });

  it('a chain with no vision model makes no call', async () => {
    // Every catalog model takes pictures, so none can be named: the client's own media list says no instead. Its first
    // question is whether 'image' is a known medium, the later ones whether a model takes it.
    const media = MODEL_MEDIA[DEFAULT_MODELS[0]];
    const spy = vi.spyOn(media, 'includes').mockReturnValueOnce(true).mockReturnValue(false);
    const res = await post('bBlind', turnBody({ image: IMAGE }));
    spy.mockRestore();
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('daily_limit_reached');
    expect(sent).toEqual([]);
    expect(logs.byEvent('ai.media.no_model')).toHaveLength(1);

    queue = [modelText('כן')];
    expect((await post('bBlind', turnBody())).status).toBe(200);
  });

  it('a link from show_link reaches the answer', async () => {
    const menu = { label: 'ייבוא תפריט מתמונה', page: '/recipe-book/import' };
    queue = [
      modelCall('load_skill', { id: 'products' }),
      modelCall('show_link', { page: 'menu_import' }),
      modelCall('show_link', { page: 'menu_import' }),
      modelText('זה תפריט'),
    ];
    const res = await post('bLink', turnBody({ image: IMAGE }));
    expect(res.status).toBe(200);
    expect(res.body.links).toEqual([menu]);
    expect(res.body.plan).toBeUndefined();

    const answers = (...rows) => [
      { role: 'assistant', parts: rows.map(([name, args]) => ({ type: 'tool_call', name, args })) },
      { role: 'user', parts: rows.map(([name, , response]) => ({ type: 'tool_result', name, result: response })) },
    ];
    const off = page => ({ error: 'action_off', page });
    const both = turnLinks(answers(
      ['propose_update', { type: 'products' }, off('/a')],
      ['show_link', { page: 'menu_import' }, { link: menu }],
    ));
    expect(both).toHaveLength(2);
    expect(both).toContainEqual(menu);
    expect(both.map(link => link.page)).toContain('/a');
    const many = turnLinks(answers(
      ['propose_update', { type: 'products' }, off('/a')],
      ['propose_update', { type: 'products' }, off('/b')],
      ['show_link', { page: 'menu_import' }, { link: menu }],
      ['show_link', { page: 'price_import' }, { link: { label: 'x', page: '/inventory/import' } }],
    ));
    expect(many).toHaveLength(3);
  });

  it('a photo of a product reaches a card with what was read', async () => {
    const callerApi = api();
    // What was read, with the empty values rule 7 of the products skill sends for the rest.
    const read = {
      nameHebrew: 'חומוס', baseUnit: 'kg', categories: [], allergens: [], sources: [], purchaseOptions: [],
      yieldFactor: 1, minStockLevel: 0, expiryDaysDefault: 0,
    };
    const ask = scripted(
      call('load_skill', { id: 'products' }),
      call('propose_create', { type: 'products', fields: read }),
      text('קראתי חומוס, ממתין לאישור'),
    );
    const turn = await run(ask, { image: IMAGE, api: callerApi });
    expect(turn.plan.steps).toHaveLength(1);
    expect(turn.plan.steps[0]).toMatchObject({ kind: 'create', type: 'products', fields: { nameHebrew: 'חומוס', baseUnit: 'kg' } });
    expect(Object.keys(callerApi)).toEqual(['get']);

    const asking = scripted(
      call('load_skill', { id: 'products' }),
      call('propose_create', { type: 'products', fields: { nameHebrew: 'חומוס' } }),
      text('באיזו יחידה וכמות, ומה הספק והמחיר?'),
    );
    const question = await run(asking, { image: IMAGE });
    expect(asking.mock.calls[2][0].messages.at(-1).parts[0].result.error).toBe('missing_fields');
    expect(question.reply).toBe('באיזו יחידה וכמות, ומה הספק והמחיר?');
    expect(question.plan).toBeUndefined();
    expect(asking).toHaveBeenCalledTimes(3);
  });

  it('show_link names the two import pages', async () => {
    const callerApi = api();
    const show = page => runActionTool('show_link', { page }, { api: callerApi, log: fakeLog(), user: owner });
    expect(await show('price_import')).toEqual({ link: { label: 'ייבוא מחירון או חשבונית', page: '/inventory/import' } });
    expect(await show('menu_import')).toEqual({ link: { label: 'ייבוא תפריט מתמונה', page: '/recipe-book/import' } });
    for (const page of ['dashboard', '/inventory/import', undefined]) {
      expect(await show(page)).toEqual({ error: 'bad_args' });
    }
    expect(callerApi.get).not.toHaveBeenCalled();
  });

  it('the products skill reads a photo', () => {
    const skill = loadSkill('products', { role: 'staff' });
    const lines = skill.instructions.split('\n');
    expect(lines.length).toBeLessThanOrEqual(40);
    expect(lines).toContain('## from-photo');
    const section = skill.instructions.slice(skill.instructions.indexOf('## from-photo'));
    expect(section).toContain('ask ONCE');
    expect(section).toContain('For staff leave them out and say so.');
    expect(skill.tools).toContain('show_link');
  });
});
