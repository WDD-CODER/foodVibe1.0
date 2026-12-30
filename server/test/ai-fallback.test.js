'use strict';
/**
 * Plan 1026: Claude is the main AI provider and Gemini the fallback. Both are faked by stubbing global fetch: a queue of
 * answers for each, and a record of every request. No real provider is called.
 */
const request = require('supertest');

const NAMES = [
  'AI_PROVIDER', 'AI_API_KEY', 'AI_MODELS', 'AI_FALLBACK_PROVIDER', 'AI_FALLBACK_API_KEY', 'AI_FALLBACK_MODELS',
  'GEMINI_API_KEY', 'GEMINI_MODELS',
];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));

const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { logger } = require('../logger');
const config = require('../services/ai/provider-config');
const { callAi, resetForTests, setChainSettingsForTests, modelTakes } = require('../services/ai/ai-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');

let app;
let server;
let claude;
let gemini;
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
  for (const [name, value] of Object.entries({ ...before, PORT: portBefore })) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await teardownTestApp();
});

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const claudeError = (status, type = 'api_error') => json(status, { error: { type, message: type } });
const claudeSays = content => json(200, { content, usage: { input_tokens: 5, output_tokens: 5 } });
const geminiSays = parts => json(200, {
  candidates: [{ content: { role: 'model', parts } }],
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
});
const timeout = () => { throw Object.assign(new Error('too slow'), { name: 'TimeoutError' }); };

/** The next answer of a queue; its last one repeats. */
const next = queue => {
  const answer = queue.length > 1 ? queue.shift() : queue[0];
  return typeof answer === 'function' ? answer() : answer;
};
const sentTo = name => sent.filter(one => one.to === name);

beforeEach(async () => {
  for (const name of NAMES) delete process.env[name];
  Object.assign(process.env, { AI_PROVIDER: 'claude', AI_API_KEY: 'main-key', AI_FALLBACK_PROVIDER: 'gemini', GEMINI_API_KEY: 'spare-key' });
  resetForTests();
  clearCapCache();
  clearModuleCache();
  claude = [claudeSays([{ type: 'text', text: 'from claude' }])];
  gemini = [geminiSays([{ text: 'from gemini' }])];
  sent = [];
  vi.stubGlobal('fetch', vi.fn(async (url, { body, headers }) => {
    const to = String(url).startsWith('https://api.anthropic.com/') ? 'claude' : 'gemini';
    sent.push({ to, url: String(url), headers, body: JSON.parse(body) });
    return next(to === 'claude' ? claude : gemini);
  }));
  await _waitForUsageWritesForTests();
  for (const name of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers', 'assistantActions']) {
    await testDb().collection(name).deleteMany({});
  }
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const log = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const call = extra => callAi({
  request: { messages: [{ role: 'user', parts: [{ type: 'text', text: 'hello' }] }] },
  timeoutMs: 1000, log: log(), eventPrefix: 'ai.test', usage: { businessId: 'b1', feature: 'parse_text' }, ...extra,
});
const VOICE = {
  request: { messages: [{ role: 'user', parts: [{ type: 'audio', mimeType: 'audio/webm', data: 'eA==' }] }] },
  needsMedia: 'audio',
};
const rows = async () => {
  await _waitForUsageWritesForTests();
  return testDb().collection('aiUsage').find({}).sort({ at: 1 }).toArray();
};
let userSeq = 0;
const bearer = businessId => ({ Authorization: `Bearer ${signTestToken({ userId: `fb${++userSeq}`, businessId })}` });

describe('the fallback setting', () => {
  it('a Gemini fallback takes GEMINI_API_KEY when it has no key of its own', () => {
    expect(config.fallbackProvider()).toBe('gemini');
    expect(config.keyFor('b1', 'gemini')).toBe('spare-key');
    process.env.AI_FALLBACK_API_KEY = 'own-key';
    expect(config.keyFor('b1', 'gemini')).toBe('own-key');
    expect(config.keyFor('b1')).toBe('main-key');
  });

  it.each([
    ['unknown', { AI_FALLBACK_PROVIDER: 'sk-pasted' }],
    ['placeholder', { AI_FALLBACK_PROVIDER: 'openai', AI_FALLBACK_API_KEY: 'x-key' }],
    ['same_as_main', { AI_FALLBACK_PROVIDER: 'claude', AI_FALLBACK_API_KEY: 'x-key' }],
    ['no_key', { GEMINI_API_KEY: '' }],
  ])('%s: there is no fallback, and one log line without a value says why', (reason, settings) => {
    Object.assign(process.env, settings);
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    expect(config.fallbackProvider()).toBe(null);
    expect(config.fallbackProvider()).toBe(null);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toMatchObject({ event: 'ai.fallback.ignored', reason });
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/sk-pasted|-key"/);
  });

  it('a main provider without a key is not asked: the fallback serves everything', async () => {
    delete process.env.AI_API_KEY;
    expect(config.hasAiKey()).toBe(true);
    expect(await call()).toMatchObject({ kind: 'ok', provider: 'gemini' });
    expect(sentTo('claude')).toHaveLength(0);
  });
});

describe('the fallback provider', () => {
  it('a missing feature goes to the fallback', async () => {
    const result = await call(VOICE);
    expect(result).toMatchObject({ kind: 'ok', provider: 'gemini', answer: { text: 'from gemini' } });
    expect(sentTo('claude')).toHaveLength(0);
    expect(sentTo('gemini')).toHaveLength(1);
    expect(modelTakes(result.model, 'audio')).toBe(true);
  });

  it('a model the member chose at one provider does not stop the other one', async () => {
    expect(await call({ ...VOICE, model: 'claude-sonnet-5-6' })).toMatchObject({ kind: 'ok', provider: 'gemini' });
    expect(await call({ model: 'gemini-3.1-flash-lite' })).toMatchObject({ kind: 'ok', provider: 'claude' });
    expect(await call({ model: 'gemini-1.0-gone' })).toMatchObject({ kind: 'model_removed' });
  });

  it('a failing main provider is answered by the fallback', async () => {
    const failures = [
      [claudeError(500), 4], [timeout, 1], [claudeError(429, 'rate_limit_error'), 4], [claudeError(401, 'authentication_error'), 1],
    ];
    for (const [failure, tries] of failures) {
      claude = [failure];
      sent = [];
      expect(await call()).toMatchObject({ kind: 'ok', provider: 'gemini', answer: { text: 'from gemini' } });
      expect(sentTo('claude')).toHaveLength(tries);
      expect(sentTo('gemini')).toHaveLength(1);
    }
  });

  it('when the fallback fails too, it was asked once and the main failure is the answer', async () => {
    claude = [claudeError(500)];
    gemini = [json(503, { error: { message: 'busy' } })];
    expect(await call()).toMatchObject({ kind: 'provider_error', status: 500, model: 'claude-haiku-5-5' });
    expect(sentTo('gemini')).toHaveLength(1);
  });

  it('the front desk keeps its deadline: no fallback call when no time is left', async () => {
    claude = [timeout];
    expect(await call({ fallback: true, deadlineMs: 1500 })).toMatchObject({ kind: 'timeout' });
    expect(sentTo('gemini')).toHaveLength(0);
    expect(await call({ fallback: true, deadlineMs: 10000 })).toMatchObject({ kind: 'ok', provider: 'gemini' });
  });

  it('what is never retried elsewhere', async () => {
    claude = [claudeError(400, 'invalid_request_error')];
    expect(await call()).toMatchObject({ kind: 'provider_error', status: 400 });

    claude = [json(200, { content: [], stop_reason: 'refusal' })];
    expect(await call()).toMatchObject({ kind: 'ok', provider: 'claude', answer: { text: '' } });

    await testDb().collection('businesses').insertOne({ _id: 'b1', name: 'b1', aiMonthlyTokenCap: 0 });
    clearCapCache();
    expect(await call()).toMatchObject({ kind: 'business_cap' });
    expect(sentTo('gemini')).toHaveLength(0);
  });

  it('no fallback set changes nothing', async () => {
    delete process.env.AI_FALLBACK_PROVIDER;
    const ok = await call();
    expect(ok).toMatchObject({ kind: 'ok', model: 'claude-haiku-5-5' });
    expect(Object.keys(ok).sort()).toEqual(['answer', 'kind', 'model']);
    expect(await call(VOICE)).toEqual({ kind: 'unsupported' });
    claude = [claudeError(500)];
    expect(await call()).toEqual({ kind: 'provider_error', model: 'claude-haiku-5-5', status: 500, message: 'api_error' });
    claude = [timeout];
    expect(await call()).toEqual({ kind: 'timeout', model: 'claude-haiku-5-5' });
    expect(sentTo('gemini')).toHaveLength(0);
    expect((await rows()).every(row => !('provider' in row))).toBe(true);
  });

  it('the capabilities are the union', async () => {
    const read = async () => (await request(app).get('/api/v1/ai/capabilities').set(bearer('b1'))).body;
    expect(await read()).toEqual({ provider: 'claude', images: true, pdf: true, tools: true, audio: true, imageOutput: true });

    Object.assign(process.env, { AI_PROVIDER: 'openai', AI_FALLBACK_PROVIDER: 'claude', AI_FALLBACK_API_KEY: 'spare' });
    expect(await read()).toMatchObject({ provider: 'openai', images: true, audio: false, imageOutput: false });
  });

  it('each call is counted once, under the provider that answered', async () => {
    await call();
    await call(VOICE);
    claude = [claudeError(500)];
    await call();
    const all = await rows();
    expect(all.filter(row => row.ok).map(row => row.provider)).toEqual(['claude', 'gemini', 'gemini']);
    expect(all.filter(row => !row.ok).map(row => row.provider)).toEqual(['claude', 'claude', 'claude', 'claude']);

    // 10 tokens at Claude and 30 at Gemini: only together do they reach a cap of 40.
    await testDb().collection('businesses').insertOne({ _id: 'b1', name: 'b1', aiMonthlyTokenCap: 40 });
    clearCapCache();
    expect(await call()).toMatchObject({ kind: 'business_cap', used: 40 });
  });

  it('a Gemini model out of its daily quota is skipped by the next fallback call', async () => {
    setChainSettingsForTests(null);
    claude = [claudeError(500)];
    gemini = [
      json(429, { error: { message: 'quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }),
      geminiSays([{ text: 'from gemini' }]),
    ];
    expect(await call()).toMatchObject({ kind: 'provider_error', status: 500 });
    expect(await call()).toMatchObject({ kind: 'ok', provider: 'gemini' });
    const [first, second] = sentTo('gemini').map(({ url }) => url);
    expect(first).not.toBe(second);
  });
});

describe('an assistant turn', () => {
  const ask = () => request(app).post('/api/v1/ai/operator/turn').set(bearer('b1'))
    .send({ messages: [{ role: 'user', text: 'כמה ספקים יש לי?' }] });

  it('an assistant turn moves whole', async () => {
    await testDb().collection('suppliers').insertOne({ _id: 's1', businessId: 'b1', userId: 'seed', nameHebrew: 'ירקות הגליל' });
    claude = [
      claudeSays([{ type: 'tool_use', id: 'claude-call', name: 'count_items', input: { type: 'suppliers' } }]),
      claudeError(500),
    ];
    gemini = [
      geminiSays([{ functionCall: { name: 'count_items', args: { type: 'suppliers' }, id: 'gemini-call' } }]),
      geminiSays([{ text: 'ספק אחד' }]),
    ];
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ reply: 'ספק אחד', fallbackProvider: 'gemini' });
    // The steps are those of the turn that answered, not of both.
    expect(res.body.steps).toEqual([{ tool: 'count_items', ok: true, count: 1 }]);

    const [first] = sentTo('gemini');
    expect(first.body.contents).toHaveLength(1);
    expect(JSON.stringify(sentTo('gemini'))).not.toMatch(/claude-call/);
    expect(await testDb().collection('assistantActions').countDocuments({})).toBe(0);
    expect(await testDb().collection('suppliers').countDocuments({})).toBe(1);
  });

  it('a turn the main provider answers names no fallback', async () => {
    const res = await ask();
    expect(res.body.reply).toBe('from claude');
    expect(res.body).not.toHaveProperty('fallbackProvider');
  });

  it('when both fail, the member hears of the main provider', async () => {
    claude = [claudeError(500)];
    gemini = [json(503, { error: { message: 'busy' } })];
    const res = await ask();
    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({ code: 'ai_error', geminiStatus: 500 });
  });
});
