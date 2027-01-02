'use strict';
/** Plan 1010: the pieces of the Claude stand-in, with no app server, no database and no claude program. */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pathToFileURL } = require('node:url');

const { resetForTests } = require('../services/ai/ai-client');
const { geminiBaseUrl, modelUrl } = require('../services/ai/adapters/gemini');
const { operatorModelTimeoutMs } = require('../services/operator-model-config');
const { logger } = require('../logger');

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models';
const load = file => import(pathToFileURL(path.join(__dirname, '../../scripts/operator-sim', file)).href);

let standin;
let translate;
let cacheLib;
const dirs = [];
const servers = [];
const envBefore = { base: process.env.GEMINI_BASE_URL, node: process.env.NODE_ENV };

beforeAll(async () => {
  standin = await load('claude-standin.mjs');
  translate = await load('lib/gemini-translate.mjs');
  cacheLib = await load('lib/replay-cache.mjs');
});

beforeEach(() => {
  resetForTests();
  process.env.NODE_ENV = 'development';
  delete process.env.GEMINI_BASE_URL;
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

afterAll(() => {
  process.env.NODE_ENV = envBefore.node;
  if (envBefore.base === undefined) delete process.env.GEMINI_BASE_URL;
  else process.env.GEMINI_BASE_URL = envBefore.base;
});

const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standin-'));
  dirs.push(dir);
  return dir;
};

const SYSTEM = 'You are the assistant.\n\nToday is Friday.\nToday\'s date: 2026-12-25\n'
  + 'Tomorrow\'s date: 2026-12-26\nCurrent time: 10:00\nTime zone: Asia/Jerusalem';

const request = (extra = {}, mode = 'AUTO', allowedFunctionNames) => ({
  system_instruction: { parts: [{ text: SYSTEM }] },
  contents: [{ role: 'user', parts: [{ text: 'כמה ספקים יש לי?' }] }],
  tools: [{ functionDeclarations: [
    { name: 'count_items', description: 'Counts items.', parameters: { type: 'object' } },
    { name: 'find_items', description: 'Finds items.', parameters: { type: 'object' } },
  ] }],
  toolConfig: { functionCallingConfig: { mode, ...(allowedFunctionNames && { allowedFunctionNames }) } },
  ...extra,
});

const countCall = { calls: [{ name: 'count_items', args: { type: 'suppliers' } }] };
const read = (output, body = request()) =>
  translate.parseClaudeResult({ structured_output: output }, translate.translateRequest(body));
const codeOf = fn => {
  try {
    fn();
  } catch (err) {
    return err.code;
  }
  return null;
};

async function listen(options) {
  const server = standin.createStandinServer({ log: () => {}, cacheDir: tempDir(), ...options });
  servers.push(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

/** `node:http`, so a test may set the Host header. */
function call(port, { method = 'POST', url = '/v1beta/models/gemini-x:generateContent?key=k', body, host } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path: url, agent: false, headers: host ? { Host: host } : {} },
      res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
      },
    );
    req.on('error', reject);
    req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
  });
}

describe('the address and the time of the model call', () => {
  it('the base URL is read outside production only', () => {
    expect(modelUrl('m')).toBe(`${GOOGLE}/m:generateContent`);
    process.env.GEMINI_BASE_URL = 'http://127.0.0.1:3999/v1beta/models';
    expect(modelUrl('m')).toBe('http://127.0.0.1:3999/v1beta/models/m:generateContent');
    process.env.NODE_ENV = 'production';
    expect(modelUrl('m')).toBe(`${GOOGLE}/m:generateContent`);
  });

  it('only a local address is accepted', () => {
    for (const refused of ['https://example.com/v1beta/models', 'http://192.168.1.5:3999/x', 'not a url']) {
      process.env.GEMINI_BASE_URL = refused;
      expect(geminiBaseUrl()).toBe(GOOGLE);
    }
    process.env.GEMINI_BASE_URL = 'http://localhost:3999/v1beta/models/';
    expect(geminiBaseUrl()).toBe('http://localhost:3999/v1beta/models');
    process.env.GEMINI_BASE_URL = 'http://[::1]:3999/v1beta/models';
    expect(geminiBaseUrl()).toBe('http://[::1]:3999/v1beta/models');
  });

  it('the override is logged once and never shows a key', () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});

    process.env.GEMINI_BASE_URL = 'http://127.0.0.1:3999/v1beta/models';
    geminiBaseUrl();
    geminiBaseUrl();
    expect(info.mock.calls).toEqual([[{ event: 'gemini.base_url.override', host: '127.0.0.1:3999' }]]);
    expect(warn).not.toHaveBeenCalled();

    for (const [env, url, reason] of [
      ['production', 'http://127.0.0.1:3999/v1beta/models', 'production'],
      ['development', 'https://example.com/v1beta/models?key=secret', 'not_local'],
    ]) {
      resetForTests();
      warn.mockClear();
      process.env.NODE_ENV = env;
      process.env.GEMINI_BASE_URL = url;
      geminiBaseUrl();
      geminiBaseUrl();
      expect(warn.mock.calls).toEqual([[{ event: 'gemini.base_url.ignored', reason }]]);
    }
    expect(JSON.stringify([...info.mock.calls, ...warn.mock.calls])).not.toContain('key=');
  });

  it('the operator model timeout comes from the environment', () => {
    expect(operatorModelTimeoutMs({})).toBe(20000);
    expect(operatorModelTimeoutMs({ OPERATOR_MODEL_TIMEOUT_MS: '60000' })).toBe(60000);
    for (const bad of ['abc', '5', '9999999']) {
      expect(operatorModelTimeoutMs({ OPERATOR_MODEL_TIMEOUT_MS: bad })).toBe(20000);
    }
    expect(operatorModelTimeoutMs({ NODE_ENV: 'production', OPERATOR_MODEL_TIMEOUT_MS: '60000' })).toBe(20000);
  });
});

describe('the translation', () => {
  it('turns a Gemini request into one prompt', () => {
    const body = request();
    body.contents.push(
      { role: 'model', parts: [{ functionCall: { name: 'count_items', args: { type: 'suppliers' }, id: 'a' }, thoughtSignature: 'sig-secret' }] },
      { role: 'user', parts: [{ functionResponse: { name: 'count_items', id: 'a', response: { count: 2 } } }] },
    );
    const { prompt } = translate.translateRequest(body);
    const inOrder = [
      'You are the assistant.', 'count_items: Counts items.', 'find_items: Finds items.', 'כמה ספקים יש לי?',
      '{"type":"suppliers"}', '{"count":2}',
    ];
    const places = inOrder.map(text => prompt.indexOf(text));
    expect(places.every(at => at >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(prompt).not.toContain('sig-secret');
    expect(prompt).not.toContain('thoughtSignature');
  });

  it('the answer shape follows the calling mode', () => {
    const auto = translate.translateRequest(request()).schema;
    expect(auto.properties.calls.items.properties.name.enum).toEqual(['count_items', 'find_items']);
    expect(auto.required ?? []).not.toContain('calls');

    const any = translate.translateRequest(request({}, 'ANY')).schema;
    expect(any.required).toContain('calls');
    expect(any.properties.calls.minItems).toBe(1);
    const only = translate.translateRequest(request({}, 'ANY', ['find_items'])).schema;
    expect(only.properties.calls.items.properties.name.enum).toEqual(['find_items']);

    const none = translate.translateRequest(request({}, 'NONE')).schema;
    expect(none.properties).not.toHaveProperty('calls');
    expect(none.required).toEqual(['text']);
  });

  it('answers a function call in the Gemini shape', () => {
    const key = translate.requestKey(request());
    const answer = read(countCall);
    const data = translate.toGeminiResponse(answer, { key, model: 'm', promptChars: 100 });
    const [candidate] = data.candidates;
    expect(candidate.finishReason).toBe('STOP');
    expect(candidate.content).toEqual({
      role: 'model',
      parts: [{ functionCall: { name: 'count_items', args: { type: 'suppliers' }, id: `standin-${key.slice(0, 8)}-0` } }],
    });
    expect(candidate.content.parts[0].functionCall.id).toMatch(/^standin-[0-9a-f]{8}-0$/);
    const { promptTokenCount, candidatesTokenCount, totalTokenCount } = data.usageMetadata;
    expect([promptTokenCount, candidatesTokenCount, totalTokenCount].every(Number.isInteger)).toBe(true);

    const two = read({ calls: [...countCall.calls, ...countCall.calls] });
    const ids = translate.toGeminiResponse(two, { key, model: 'm' }).candidates[0].content.parts.map(p => p.functionCall.id);
    expect(ids).toEqual([`standin-${key.slice(0, 8)}-0`, `standin-${key.slice(0, 8)}-1`]);
    expect(translate.toGeminiResponse(answer, { key, model: 'm', promptChars: 100 })).toEqual(data);
  });

  it('answers a text', () => {
    for (const output of [{ text: 'שלום' }, { calls: [], text: 'שלום' }]) {
      const data = translate.toGeminiResponse(read(output), { key: 'a'.repeat(16), model: 'm' });
      expect(data.candidates[0].content.parts).toEqual([{ text: 'שלום' }]);
    }
    expect(codeOf(() => read({ calls: [], text: '' }))).toBe('empty_answer');
  });

  it('refuses what the request did not allow', () => {
    expect(codeOf(() => read({ calls: [{ name: 'drop_all', args: {} }] }))).toBe('unknown_function');
    expect(codeOf(() => read(countCall, request({}, 'NONE')))).toBe('calls_not_allowed');
    expect(codeOf(() => read(countCall, request({}, 'ANY', ['find_items'])))).toBe('calls_not_allowed');
    expect(codeOf(() => read({ text: 'hello' }, request({}, 'ANY')))).toBe('call_required');
  });

  it('reads the output of the claude program', () => {
    const allowed = translate.translateRequest(request());
    const parse = doc => translate.parseClaudeResult(doc, allowed);
    const output = { ...countCall, text: 'x' };
    expect(parse({ structured_output: output })).toMatchObject(output);
    expect(parse({ result: JSON.stringify(output) })).toMatchObject(output);
    expect(parse({ structured_output: { call: countCall.calls[0] } }).calls).toEqual(countCall.calls);
    expect(codeOf(() => parse({ is_error: true, result: 'x' }))).toBe('claude_failed');
    expect(codeOf(() => parse({ result: 'not json' }))).toBe('bad_output');

    const { usage } = parse({ structured_output: output, usage: { input_tokens: 11, output_tokens: 7 } });
    const data = translate.toGeminiResponse(output, { key: 'a'.repeat(16), model: 'm', usage });
    expect(data.usageMetadata).toEqual({ promptTokenCount: 11, candidatesTokenCount: 7, totalTokenCount: 18 });
  });

  it('the cache key ignores the date and the key order', () => {
    const key = translate.requestKey(request());
    expect(key).toMatch(/^[0-9a-f]{16}$/);

    const later = request();
    later.system_instruction.parts[0].text = SYSTEM
      .replace('Friday', 'Saturday').replace('2026-12-25', '2027-01-02').replace('2026-12-26', '2027-01-03').replace('10:00', '23:59');
    expect(translate.requestKey(later)).toBe(key);
    const reordered = Object.fromEntries(Object.entries(request()).reverse());
    expect(translate.requestKey(reordered)).toBe(key);

    const otherText = request();
    otherText.contents[0].parts[0].text = 'אחר';
    const otherTools = request();
    otherTools.tools[0].functionDeclarations.pop();
    const result = count => request({
      contents: [{ role: 'user', parts: [{ functionResponse: { name: 'count_items', response: { count } } }] }],
    });
    expect(translate.requestKey(otherText)).not.toBe(key);
    expect(translate.requestKey(otherTools)).not.toBe(key);
    expect(translate.requestKey(result(1))).not.toBe(translate.requestKey(result(2)));
  });
});

describe('the cache', () => {
  const answer = { structured_output: countCall };

  it('cache modes', async () => {
    expect(() => cacheLib.createReplayCache({ dir: tempDir(), mode: 'other' })).toThrow();

    const dir = tempDir();
    const run = vi.fn(async () => answer);
    const recording = await listen({ run, cacheDir: dir });
    expect((await call(recording, { body: request() })).status).toBe(200);
    expect((await call(recording, { body: request() })).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);

    const key = translate.requestKey(request());
    expect(fs.readdirSync(dir)).toEqual([`${key}.json`]);
    const stored = fs.readFileSync(path.join(dir, `${key}.json`), 'utf8');
    expect(Object.keys(JSON.parse(stored)).sort()).toEqual(['answer', 'claudeModel', 'key', 'recordedAt']);
    for (const word of ['assistant', 'ספקים', 'Counts items']) expect(stored).not.toContain(word);

    const replayRun = vi.fn(async () => answer);
    const replaying = await listen({ run: replayRun, cacheMode: 'replay' });
    const missed = await call(replaying, { body: request() });
    expect(missed.status).toBe(400);
    expect(missed.body.error.message).toContain('replay_miss');
    expect(missed.body.error.message).toContain(key);
    expect(replayRun).not.toHaveBeenCalled();

    const offRun = vi.fn(async () => answer);
    const offDir = tempDir();
    const off = await listen({ run: offRun, cacheMode: 'off', cacheDir: offDir });
    await call(off, { body: request() });
    await call(off, { body: request() });
    expect(offRun).toHaveBeenCalledTimes(2);
    expect(fs.readdirSync(offDir)).toEqual([]);
  });
});

describe('the server', () => {
  it('the server answers a generateContent request', async () => {
    const run = vi.fn(async () => ({ structured_output: countCall }));
    const port = await listen({ run });
    const res = await call(port, { body: request() });
    expect(res.status).toBe(200);
    expect(res.body.candidates[0].content.parts[0].functionCall.name).toBe('count_items');
    expect(run).toHaveBeenCalledTimes(1);
    expect(typeof run.mock.calls[0][0].prompt).toBe('string');
    expect(run.mock.calls[0][0].schema.type).toBe('object');
    await call(port, { body: request() });
    expect(run).toHaveBeenCalledTimes(1);
    expect(await call(port, { method: 'GET', url: '/health' })).toEqual({ status: 200, body: { ok: true, cache: 'record' } });
  });

  it("the server's failures are 400, never 5xx", async () => {
    const failing = await listen({ run: async () => { throw new Error('boom'); } });
    const replaying = await listen({ run: async () => ({}), cacheMode: 'replay' });
    const cases = [
      [failing, request(), 'claude_failed', 'FAILED_PRECONDITION'],
      [replaying, request(), 'replay_miss', 'FAILED_PRECONDITION'],
      [failing, '{not json', 'bad_json', 'INVALID_ARGUMENT'],
      [failing, { tools: [] }, 'bad_request', 'INVALID_ARGUMENT'],
    ];
    for (const [port, body, code, status] of cases) {
      const res = await call(port, { body });
      expect(res.status).toBe(400);
      expect(res.body.error.status).toBe(status);
      expect(res.body.error.message).toContain(code);
    }
    expect((await call(failing, { url: '/v1beta/models/x:countTokens', body: request() })).status).toBe(404);
    expect((await call(failing, { body: request(), host: 'evil.example:3999' })).status).toBe(403);
    expect((await call(failing, { body: 'x'.repeat(5 * 1024 * 1024 + 1) })).status).toBe(413);
  });

  it('one request at a time reaches claude', async () => {
    let running = 0;
    let most = 0;
    const run = vi.fn(async () => {
      most = Math.max(most, ++running);
      await new Promise(resolve => setTimeout(resolve, 50));
      running -= 1;
      return { structured_output: { text: 'ok' } };
    });
    const port = await listen({ run, cacheMode: 'off' });
    const results = await Promise.all([call(port, { body: request() }), call(port, { body: request({}, 'NONE') })]);
    expect(results.map(r => r.status)).toEqual([200, 200]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });
});

describe('the claude program', () => {
  /** A child process that records its input; `end` decides what it does once the input is closed. */
  const fakeSpawn = end => {
    const seen = { input: '', killed: false };
    const spawn = (bin, args, options) => {
      Object.assign(seen, { bin, args, options });
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.stdin = Object.assign(new EventEmitter(), {
        end: text => {
          seen.input = text;
          setImmediate(() => end?.(child));
        },
      });
      child.kill = () => { seen.killed = true; };
      return child;
    };
    return { seen, spawn };
  };
  const schema = { type: 'object' };
  const exit = (code, stdout = '') => child => {
    child.stdout.emit('data', Buffer.from(stdout));
    child.emit('close', code);
  };

  it('builds the claude command and never calls it in a test', async () => {
    expect(standin.buildClaudeArgs({ model: 'haiku', schema })).toEqual([
      '-p', '--model', 'haiku', '--output-format', 'json', '--no-session-persistence', '--setting-sources', 'local', '--json-schema',
      JSON.stringify(schema), '--tools', '', '--disable-slash-commands', '--system-prompt', standin.STANDIN_SYSTEM_PROMPT,
    ]);

    const env = { ANTHROPIC_API_KEY: 'secret', PATH: 'p' };
    const good = fakeSpawn(exit(0, '{"structured_output":{"text":"ok"}}'));
    await expect(standin.runClaude({ prompt: 'שלום', schema, spawn: good.spawn, env }))
      .resolves.toEqual({ structured_output: { text: 'ok' } });
    expect(good.seen.input).toBe('שלום');
    expect(good.seen.bin).toBe('claude');
    expect(good.seen.options.cwd).toBe(os.tmpdir());
    expect(good.seen.options.shell).toBe(false);
    expect(good.seen.options.env).toEqual({ PATH: 'p' });

    const kept = fakeSpawn(exit(0, '{}'));
    await standin.runClaude({ prompt: 'p', schema, spawn: kept.spawn, env: { ...env, OPERATOR_SIM_KEEP_API_KEY: '1' } });
    expect(kept.seen.options.env.ANTHROPIC_API_KEY).toBe('secret');

    const slow = fakeSpawn();
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: slow.spawn, env, timeoutMs: 20 }))
      .rejects.toMatchObject({ code: 'claude_timeout' });
    expect(slow.seen.killed).toBe(true);

    const missing = fakeSpawn(child => child.emit('error', Object.assign(new Error('x'), { code: 'ENOENT' })));
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: missing.spawn, env }))
      .rejects.toMatchObject({ code: 'claude_missing' });
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: fakeSpawn(exit(1)).spawn, env }))
      .rejects.toMatchObject({ code: 'claude_failed' });
  });

  it('never starts in production', () => {
    expect(() => standin.assertNotProduction({ NODE_ENV: 'production' })).toThrow(/stand-in/);
    expect(() => standin.assertNotProduction({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => standin.assertNotProduction({})).not.toThrow();
  });
});

describe('plan 1054: the input tokens of Claude', () => {
  it('counts the cached input too', () => {
    const usage = { input_tokens: 11, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 7 };
    const data = translate.toGeminiResponse({ text: 'x' }, { key: 'a'.repeat(16), model: 'm', usage });
    expect(data.usageMetadata).toEqual({ promptTokenCount: 1111, candidatesTokenCount: 7, totalTokenCount: 1118 });
  });
});
