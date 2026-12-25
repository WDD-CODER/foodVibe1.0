'use strict';
/**
 * Plan 1010: POST /api/v1/ai/operator/turn with the real app, listening, and the model address pointing at a real
 * stand-in server whose `run` is a fake: no claude program and no Gemini call.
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

const QUESTION = 'כמה ספקים יש לי?';
const REPLY = 'יש לך 2 ספקים';
const envNames = ['PORT', 'GEMINI_BASE_URL', 'OPERATOR_MODEL_TIMEOUT_MS', 'NODE_ENV', 'AI_OPERATOR'];
const envBefore = Object.fromEntries(envNames.map(name => [name, process.env[name]]));

function restoreEnv(names) {
  for (const name of names) {
    if (envBefore[name] === undefined) delete process.env[name];
    else process.env[name] = envBefore[name];
  }
}

let app;
let server;
let sim;
let cacheDir;
/** What the stand-in's fake claude does; each test sets it. */
let claude;
const run = vi.fn(async options => claude(options));

beforeAll(async () => {
  app = await buildTestApp();
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  process.env.PORT = String(server.address().port);

  const file = path.join(__dirname, '../../scripts/operator-sim/claude-standin.mjs');
  const { createStandinServer } = await import(pathToFileURL(file).href);
  cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'standin-route-'));
  sim = createStandinServer({ run, cacheDir, log: () => {} });
  await new Promise(resolve => sim.listen(0, '127.0.0.1', resolve));
  process.env.GEMINI_BASE_URL = `http://127.0.0.1:${sim.address().port}/v1beta/models`;
}, 60000);

afterAll(async () => {
  sim.closeAllConnections();
  await new Promise(resolve => sim.close(resolve));
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(cacheDir, { recursive: true, force: true });
  restoreEnv(envNames.filter(name => name !== 'NODE_ENV'));
  await teardownTestApp();
});

beforeEach(async () => {
  resetForTests();
  clearCapCache();
  clearModuleCache();
  run.mockClear();
  await _waitForUsageWritesForTests();
  const db = testDb();
  for (const c of ['aiUsage', 'GEMINI_USAGE', 'businesses', 'suppliers']) await db.collection(c).deleteMany({});
  await db.collection('suppliers').insertMany(['s1', 's2'].map(id => (
    { _id: id, businessId: 'bSim', userId: 'seed', nameHebrew: `ספק ${id}` }
  )));
});

afterEach(async () => {
  await _waitForUsageWritesForTests();
  vi.unstubAllGlobals();
});

let userSeq = 0;
const ask = (text = QUESTION) =>
  request(app).post('/api/v1/ai/operator/turn')
    .set('Authorization', `Bearer ${signTestToken({ userId: `sim${++userSeq}`, businessId: 'bSim' })}`)
    .send({ messages: [{ role: 'user', text }] });

/** A count_items call first, then the text once the prompt holds the result. */
const counting = async ({ prompt }) => ({
  structured_output: prompt.includes('Result of count_items')
    ? { text: REPLY }
    : { calls: [{ name: 'count_items', args: { type: 'suppliers' } }] },
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const slow = async () => {
  await sleep(1500);
  return { structured_output: { text: REPLY } };
};

describe('the operator turn through the stand-in', () => {
  it('a turn through the stand-in answers from a tool result', async () => {
    claude = counting;
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe(REPLY);
    expect(res.body.steps).toEqual([{ tool: 'count_items', ok: true, count: 2 }]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[1][0].prompt).toContain('Result of count_items: {"count":2}');
    expect(run.mock.calls[0][0].schema.properties.calls.items.properties.name.enum)
      .toEqual(expect.arrayContaining(['find_items', 'get_item', 'count_items']));
  });

  it('the same turn again is answered from the cache', async () => {
    claude = counting;
    const res = await ask();
    expect(res.status).toBe(200);
    expect(res.body.reply).toBe(REPLY);
    expect(run).not.toHaveBeenCalled();
  });

  it('a failing stand-in is one clean error, with no retry', async () => {
    claude = async () => {
      throw new Error('boom');
    };
    const res = await ask('שאלה שנכשלת');
    expect(res.status).toBe(502);
    expect(res.body.code).toBe('ai_error');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('a slow stand-in needs OPERATOR_MODEL_TIMEOUT_MS', async () => {
    claude = slow;
    try {
      process.env.OPERATOR_MODEL_TIMEOUT_MS = '1000';
      const cut = await ask('שאלה איטית');
      expect(cut.status).toBe(504);
      expect(cut.body.code).toBe('timeout');
      process.env.OPERATOR_MODEL_TIMEOUT_MS = '10000';
      expect((await ask('שאלה איטית נוספת')).status).toBe(200);
    } finally {
      restoreEnv(['OPERATOR_MODEL_TIMEOUT_MS']);
    }
  });

  it('production ignores the override', async () => {
    const env = process.env.NODE_ENV;
    const google = vi.fn(async () => ({
      ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'שלום' }] } }] }),
    }));
    vi.stubGlobal('fetch', google);
    try {
      process.env.NODE_ENV = 'production';
      process.env.AI_OPERATOR = '1';
      expect((await ask('שאלה בייצור')).status).toBe(200);
      expect(run).not.toHaveBeenCalled();
      expect(google.mock.calls[0][0]).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\//);
    } finally {
      process.env.NODE_ENV = env;
      restoreEnv(['AI_OPERATOR']);
    }
  });
});
