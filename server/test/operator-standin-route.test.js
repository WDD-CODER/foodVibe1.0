'use strict';
/**
 * Plan 1010: POST /api/v1/ai/operator/turn with the real app, listening, and GEMINI_BASE_URL pointing at a stand-in
 * server whose `run` is a fake. The global `fetch` is real here, except in the production test.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const request = require('supertest');

process.env.GEMINI_API_KEY = 'test-key';
const { buildTestApp, teardownTestApp, signTestToken, testDb } = require('./helpers/app');
const { resetForTests } = require('../services/gemini-client');
const { clearCapCache } = require('../services/ai-cap');
const { clearModuleCache } = require('../middleware/require-module');
const { _waitForUsageWritesForTests } = require('../services/ai-usage');

let app;
let server;
let createStandinServer;
const standins = [];
const dirs = [];
const before = {
  port: process.env.PORT,
  base: process.env.GEMINI_BASE_URL,
  timeout: process.env.OPERATOR_MODEL_TIMEOUT_MS,
  flag: process.env.AI_OPERATOR,
};
const restore = (name, value) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};

beforeAll(async () => {
  app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  process.env.PORT = String(server.address().port);
  const file = path.join(__dirname, '../../scripts/operator-sim/claude-standin.mjs');
  ({ createStandinServer } = await import(pathToFileURL(file).href));
}, 60000);

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
  restore('PORT', before.port);
  restore('GEMINI_BASE_URL', before.base);
  await teardownTestApp();
});

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  await _waitForUsageWritesForTests();
  const db = testDb();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers']) await db.collection(c).deleteMany({});
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  vi.unstubAllGlobals();
  restore('OPERATOR_MODEL_TIMEOUT_MS', before.timeout);
  restore('AI_OPERATOR', before.flag);
  for (const standin of standins.splice(0)) {
    standin.closeAllConnections();
    await new Promise(resolve => standin.close(resolve));
  }
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** Starts a stand-in with its own empty cache and points the app at it. */
async function useStandin(run) {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'standin-route-'));
  dirs.push(cacheDir);
  const standin = createStandinServer({ run, cacheDir, log: () => {} });
  standins.push(standin);
  await new Promise(resolve => standin.listen(0, '127.0.0.1', resolve));
  process.env.GEMINI_BASE_URL = `http://127.0.0.1:${standin.address().port}/v1beta/models`;
}

/** A claude that first counts the suppliers and then answers with a text. */
const countingRun = () => vi.fn(async ({ prompt }) => ({
  structured_output: prompt.includes('Result of the tool count_items')
    ? { text: 'יש לך שני ספקים' }
    : { calls: [{ name: 'count_items', args: { type: 'suppliers' } }] },
}));

const seedSuppliers = businessId => testDb().collection('suppliers').insertMany(
  ['one', 'two'].map(name => ({ _id: `${businessId}-${name}`, businessId, userId: 'seed', nameHebrew: name })),
);

let userSeq = 0;
const ask = businessId =>
  request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `sim${++userSeq}`, businessId })}`)
    .send({ messages: [{ role: 'user', text: 'כמה ספקים יש לי?' }] });

describe('POST /api/v1/ai/operator/turn through the stand-in', () => {
  it('a turn through the stand-in answers from a tool result', async () => {
    await seedSuppliers('bSim');
    const run = countingRun();
    await useStandin(run);
    const res = await ask('bSim');
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe('יש לך שני ספקים');
    expect(res.body.steps).toEqual([{ tool: 'count_items', ok: true, count: 2 }]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0].prompt).toMatch(/Result of the tool count_items[^\n]*\b2\b/);
    expect(run.mock.calls[0][0].schema.properties.calls.items.properties.name.enum)
      .toEqual(expect.arrayContaining(['find_items', 'get_item', 'count_items']));
  });

  it('the same turn again is answered from the cache', async () => {
    await seedSuppliers('bSim');
    const run = countingRun();
    await useStandin(run);
    const first = await ask('bSim');
    const second = await ask('bSim');
    expect(second.status).toBe(200);
    expect(second.body.reply).toBe(first.body.reply);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('a failing stand-in is one clean error, with no retry', async () => {
    const run = vi.fn(async () => { throw new Error('boom'); });
    await useStandin(run);
    const res = await ask('bFail');
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('ai_error');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('a slow stand-in needs OPERATOR_MODEL_TIMEOUT_MS', async () => {
    const slowRun = vi.fn(async () => {
      await new Promise(resolve => setTimeout(resolve, 1500));
      return { structured_output: { text: 'שלום' } };
    });
    process.env.OPERATOR_MODEL_TIMEOUT_MS = '1000';
    await useStandin(slowRun);
    const cut = await ask('bSlow');
    expect(cut.status).toBe(504);
    expect(cut.body.code).toBe('timeout');

    process.env.OPERATOR_MODEL_TIMEOUT_MS = '10000';
    await useStandin(slowRun);
    expect((await ask('bSlow')).status).toBe(200);
  });

  it('production ignores the override', async () => {
    const run = vi.fn(async () => ({ structured_output: { text: 'no' } }));
    await useStandin(run);
    const asked = [];
    vi.stubGlobal('fetch', vi.fn(async url => {
      asked.push(String(url));
      return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts: [{ text: 'כן' }] } }] }) };
    }));
    const nodeEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      process.env.AI_OPERATOR = '1';
      expect((await ask('bProd')).status).toBe(200);
    } finally {
      process.env.NODE_ENV = nodeEnv;
    }
    expect(run).not.toHaveBeenCalled();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\//);
  });
});
