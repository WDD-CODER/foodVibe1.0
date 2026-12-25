'use strict';
/**
 * Plan 1010: the pieces of the Claude stand-in and the two settings the app reads for it. No claude program is run:
 * the server gets a fake `run`, runClaude gets a fake `spawn`.
 */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { pathToFileURL } = require('node:url');

const { logger } = require('../logger');
const { geminiBaseUrl, modelUrl, resetForTests } = require('../services/gemini-client');
const { operatorModelTimeoutMs } = require('../services/operator-model-config');

const load = file => import(pathToFileURL(path.join(__dirname, '../../scripts/operator-sim', file)).href);

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/models';
const LOCAL = 'http://127.0.0.1:3999/v1beta/models';
const envBefore = { base: process.env.GEMINI_BASE_URL, env: process.env.NODE_ENV };

let standin;
let translate;
const folders = [];
const servers = [];

const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'standin-'));
  folders.push(dir);
  return dir;
};

beforeAll(async () => {
  standin = await load('claude-standin.mjs');
  translate = await load('lib/gemini-translate.mjs');
});

beforeEach(() => {
  resetForTests();
  delete process.env.GEMINI_BASE_URL;
  process.env.NODE_ENV = 'development';
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

afterAll(() => {
  if (envBefore.base === undefined) delete process.env.GEMINI_BASE_URL;
  else process.env.GEMINI_BASE_URL = envBefore.base;
  if (envBefore.env === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = envBefore.env;
  for (const dir of folders) fs.rmSync(dir, { recursive: true, force: true });
});

const body = ({ text = 'כמה ספקים יש לי?', today = '2026-12-25', mode = 'AUTO', allowed, tools, extra = [] } = {}) => ({
  system_instruction: {
    parts: [{
      text: `You are the assistant.\n\nToday is Friday.\nToday's date: ${today}\nTomorrow's date: 2026-12-26\n`
        + 'Current time: 10:00\nTime zone: Asia/Jerusalem',
    }],
  },
  contents: [{ role: 'user', parts: [{ text }] }, ...extra],
  tools: [{
    functionDeclarations: tools ?? [
      { name: 'count_items', description: 'Counts items', parameters: { type: 'object' } },
      { name: 'find_items', description: 'Finds items', parameters: { type: 'object' } },
    ],
  }],
  toolConfig: { functionCallingConfig: { mode, ...(allowed && { allowedFunctionNames: allowed }) } },
});

const claude = output => ({ is_error: false, structured_output: output });
const countCall = { name: 'count_items', args: { type: 'suppliers' } };
const code = expected => expect.objectContaining({ code: expected });

async function listen(options) {
  const server = standin.createStandinServer({ cacheDir: tempDir(), log: () => {}, ...options });
  servers.push(server);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

/** A raw request, so the Host header can be chosen. */
function send(port, { method = 'POST', route = '/v1beta/models/gemini-x:generateContent?key=k', payload, host } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, method, path: route,
      headers: { 'content-type': 'application/json', ...(host && { host }) },
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) }));
    });
    req.on('error', reject);
    req.end(payload === undefined || typeof payload === 'string' ? payload : JSON.stringify(payload));
  });
}

describe('the model address and timeout', () => {
  it('the base URL is read outside production only', () => {
    expect(modelUrl('m')).toBe(`${GOOGLE}/m:generateContent`);
    process.env.GEMINI_BASE_URL = LOCAL;
    expect(modelUrl('m')).toBe(`${LOCAL}/m:generateContent`);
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
    process.env.GEMINI_BASE_URL = `${LOCAL}?key=secret`;
    geminiBaseUrl();
    geminiBaseUrl();
    expect(info.mock.calls).toEqual([[{ event: 'gemini.base_url.override', host: '127.0.0.1:3999' }]]);

    resetForTests();
    process.env.NODE_ENV = 'production';
    geminiBaseUrl();
    geminiBaseUrl();
    resetForTests();
    process.env.NODE_ENV = 'development';
    process.env.GEMINI_BASE_URL = 'http://example.com/x?key=secret';
    geminiBaseUrl();
    expect(warn.mock.calls).toEqual([
      [{ event: 'gemini.base_url.ignored', reason: 'production' }],
      [{ event: 'gemini.base_url.ignored', reason: 'not_local' }],
    ]);
    expect(JSON.stringify([info.mock.calls, warn.mock.calls])).not.toContain('key=');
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

describe('the Gemini shapes', () => {
  it('turns a Gemini request into one prompt', () => {
    const request = body({
      extra: [
        { role: 'model', parts: [{ functionCall: { ...countCall, id: 'a' }, thoughtSignature: 'sig-secret' }] },
        { role: 'user', parts: [{ functionResponse: { name: 'count_items', id: 'a', response: { count: 2 } } }] },
      ],
    });
    const { prompt } = translate.translateRequest(request);
    const inOrder = [
      'You are the assistant.', 'count_items: Counts items', 'find_items: Finds items', 'כמה ספקים יש לי?',
      'Assistant called count_items with {"type":"suppliers"}', 'Result of count_items: {"count":2}',
    ];
    const positions = inOrder.map(piece => prompt.indexOf(piece));
    expect(positions.every(at => at >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(prompt).not.toContain('thoughtSignature');
    expect(prompt).not.toContain('sig-secret');
  });

  it('the answer shape follows the calling mode', () => {
    const auto = translate.translateRequest(body()).schema;
    expect(auto.properties.calls.items.properties.name.enum).toEqual(['count_items', 'find_items']);
    expect(auto.required ?? []).not.toContain('calls');

    const any = translate.translateRequest(body({ mode: 'ANY' })).schema;
    expect(any.required).toContain('calls');
    expect(any.properties.calls.minItems).toBe(1);
    const only = translate.translateRequest(body({ mode: 'ANY', allowed: ['find_items'] })).schema;
    expect(only.properties.calls.items.properties.name.enum).toEqual(['find_items']);

    const none = translate.translateRequest(body({ mode: 'NONE' })).schema;
    expect(none.properties).not.toHaveProperty('calls');
    expect(none.required).toEqual(['text']);
  });

  it('answers a function call in the Gemini shape', () => {
    const request = body();
    const gemini = calls => translate.toGeminiResponse(
      translate.parseClaudeResult(claude({ calls }), translate.translateRequest(request)),
      { key: translate.requestKey(request), model: 'gemini-x', promptChars: 401 },
    );
    const one = gemini([countCall]);
    const [candidate] = one.candidates;
    const { id } = candidate.content.parts[0].functionCall;
    expect(id).toMatch(/^standin-[0-9a-f]{8}-0$/);
    expect(candidate.content).toEqual({ role: 'model', parts: [{ functionCall: { ...countCall, id } }] });
    expect(candidate.finishReason).toBe('STOP');
    const { promptTokenCount, candidatesTokenCount, totalTokenCount } = one.usageMetadata;
    expect([promptTokenCount, candidatesTokenCount, totalTokenCount].every(Number.isInteger)).toBe(true);
    expect(promptTokenCount).toBe(101);

    const two = gemini([countCall, countCall]).candidates[0].content.parts;
    expect(two.map(p => p.functionCall.id.slice(-2))).toEqual(['-0', '-1']);
    expect(gemini([countCall])).toEqual(one);
  });

  it('answers a text', () => {
    const parts = output => translate.toGeminiResponse(
      translate.parseClaudeResult(claude(output)), { key: 'a'.repeat(16), model: 'm' },
    ).candidates[0].content.parts;
    expect(parts({ text: 'שלום' })).toEqual([{ text: 'שלום' }]);
    expect(parts({ calls: [], text: 'שלום' })).toEqual([{ text: 'שלום' }]);
    expect(() => translate.parseClaudeResult(claude({ calls: [], text: '' }))).toThrow(code('empty_answer'));
  });

  it('refuses what the request did not allow', () => {
    const read = (output, options) =>
      () => translate.parseClaudeResult(claude(output), translate.translateRequest(body(options)));
    expect(read({ calls: [{ name: 'delete_all', args: {} }] })).toThrow(code('unknown_function'));
    expect(read({ calls: [countCall] }, { mode: 'NONE' })).toThrow(code('calls_not_allowed'));
    expect(read({ calls: [countCall] }, { mode: 'ANY', allowed: ['find_items'] })).toThrow(code('calls_not_allowed'));
    expect(read({ text: 'שלום' }, { mode: 'ANY' })).toThrow(code('call_required'));
  });

  it('reads the output of the claude program', () => {
    const output = { calls: [countCall], text: 'x' };
    expect(translate.parseClaudeResult({ structured_output: output })).toEqual(output);
    expect(translate.parseClaudeResult({ result: JSON.stringify(output) })).toEqual(output);
    expect(translate.parseClaudeResult({ structured_output: { call: countCall } }).calls).toEqual([countCall]);
    expect(() => translate.parseClaudeResult({ is_error: true })).toThrow(code('claude_failed'));
    expect(() => translate.parseClaudeResult({ result: 'not json' })).toThrow(code('bad_output'));
    const used = translate.parseClaudeResult({ structured_output: output, usage: { input_tokens: 11, output_tokens: 7 } });
    const { usageMetadata } = translate.toGeminiResponse(used, { key: 'a'.repeat(16), model: 'm', usage: used.usage });
    expect(usageMetadata).toEqual({ promptTokenCount: 11, candidatesTokenCount: 7, totalTokenCount: 18 });
  });

  it('the cache key ignores the date and the key order', () => {
    const key = translate.requestKey(body());
    expect(key).toMatch(/^[0-9a-f]{16}$/);
    const later = body({ today: '2027-01-01' });
    later.system_instruction.parts[0].text = later.system_instruction.parts[0].text
      .replace('Friday', 'Monday').replace('10:00', '23:59').replace('2026-12-26', '2027-01-02');
    expect(translate.requestKey(later)).toBe(key);
    const reordered = Object.fromEntries(Object.entries(body()).reverse());
    expect(translate.requestKey(reordered)).toBe(key);

    const result = count => ({ role: 'user', parts: [{ functionResponse: { name: 'count_items', response: { count } } }] });
    expect(translate.requestKey(body({ text: 'אחר' }))).not.toBe(key);
    expect(translate.requestKey(body({ tools: [{ name: 'count_items' }] }))).not.toBe(key);
    expect(translate.requestKey(body({ extra: [result(1)] }))).not.toBe(translate.requestKey(body({ extra: [result(2)] })));
  });
});

describe('the stand-in server', () => {
  const answer = () => vi.fn(async () => claude({ calls: [countCall] }));

  it('cache modes', async () => {
    const dir = tempDir();
    const run = answer();
    const record = await listen({ run, cacheDir: dir });
    const request = body();
    await send(record, { payload: request });
    const again = await send(record, { payload: request });
    expect(again.status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);

    const key = translate.requestKey(request);
    expect(fs.readdirSync(dir)).toEqual([`${key}.json`]);
    const stored = fs.readFileSync(path.join(dir, `${key}.json`), 'utf8');
    expect(Object.keys(JSON.parse(stored)).sort()).toEqual(['answer', 'claudeModel', 'key', 'recordedAt']);
    for (const word of ['ספקים', 'assistant', 'Counts']) expect(stored).not.toContain(word);

    const replayRun = answer();
    const replay = await listen({ run: replayRun, cacheDir: tempDir(), cacheMode: 'replay' });
    const miss = await send(replay, { payload: request });
    expect(miss.status).toBe(400);
    expect(miss.body.error.message).toContain('replay_miss');
    expect(miss.body.error.message).toContain(key);
    expect(replayRun).not.toHaveBeenCalled();

    const offDir = tempDir();
    const offRun = answer();
    const off = await listen({ run: offRun, cacheDir: offDir, cacheMode: 'off' });
    await send(off, { payload: request });
    await send(off, { payload: request });
    expect(offRun).toHaveBeenCalledTimes(2);
    expect(fs.readdirSync(offDir)).toEqual([]);
  });

  it('the server answers a generateContent request', async () => {
    const run = answer();
    const port = await listen({ run });
    const first = await send(port, { payload: body() });
    expect(first.status).toBe(200);
    expect(first.body.candidates[0].content.parts[0].functionCall.name).toBe('count_items');
    expect(first.body.modelVersion).toBe('gemini-x');
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][0]).toMatchObject({ prompt: expect.any(String), schema: expect.any(Object) });
    await send(port, { payload: body() });
    expect(run).toHaveBeenCalledTimes(1);
    const health = await send(port, { method: 'GET', route: '/health' });
    expect(health).toEqual({ status: 200, body: { ok: true, cache: 'record' } });
  });

  it("the server's failures are 400, never 5xx", async () => {
    const run = vi.fn(async () => {
      throw new Error('boom');
    });
    const port = await listen({ run });
    const replay = await listen({ run, cacheMode: 'replay' });
    const cases = [
      [await send(port, { payload: body() }), 'FAILED_PRECONDITION', 'claude_failed'],
      [await send(replay, { payload: body() }), 'FAILED_PRECONDITION', 'replay_miss'],
      [await send(port, { payload: 'not json' }), 'INVALID_ARGUMENT', 'bad_request'],
      [await send(port, { payload: {} }), 'INVALID_ARGUMENT', 'bad_request'],
    ];
    for (const [response, status, named] of cases) {
      expect(response.status).toBe(400);
      expect(response.body.error.status).toBe(status);
      expect(response.body.error.message).toContain(named);
    }
    expect((await send(port, { route: '/v1beta/models/x:countTokens', payload: body() })).status).toBe(404);
    expect((await send(port, { payload: body(), host: 'evil.example' })).status).toBe(403);
    expect((await send(port, { payload: 'x'.repeat(5 * 1024 * 1024 + 1) })).status).toBe(413);
  });

  it('one request at a time reaches claude', async () => {
    let running = 0;
    let most = 0;
    const run = vi.fn(async () => {
      most = Math.max(most, ++running);
      await new Promise(resolve => setTimeout(resolve, 50));
      running -= 1;
      return claude({ text: 'ok' });
    });
    const port = await listen({ run });
    await Promise.all([send(port, { payload: body({ text: 'a' }) }), send(port, { payload: body({ text: 'b' }) })]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });
});

describe('the claude program', () => {
  function fakeSpawn(behave) {
    const seen = { input: '' };
    const spawn = vi.fn((bin, args, options) => {
      Object.assign(seen, { bin, args, options });
      const child = new EventEmitter();
      child.stdin = new PassThrough();
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.kill = vi.fn();
      child.stdin.on('data', chunk => {
        seen.input += chunk;
      });
      child.stdin.on('end', () => behave(child));
      seen.child = child;
      return child;
    });
    return { spawn, seen };
  }
  const finish = (text, exitCode = 0) => child => {
    child.stdout.end(text);
    child.stdout.on('end', () => child.emit('close', exitCode));
  };
  const schema = { type: 'object' };

  it('builds the claude command and never calls it in a test', async () => {
    expect(standin.buildClaudeArgs({ model: 'haiku', schema })).toEqual([
      '-p', '--model', 'haiku', '--output-format', 'json', '--no-session-persistence', '--json-schema',
      JSON.stringify(schema), '--tools', '', '--disable-slash-commands', '--system-prompt', standin.STANDIN_SYSTEM_PROMPT,
    ]);
    const env = { ANTHROPIC_API_KEY: 'k', OTHER: '1' };
    const ok = fakeSpawn(finish('{"structured_output":{"text":"hi"}}'));
    await expect(standin.runClaude({ prompt: 'the prompt', schema, spawn: ok.spawn, env }))
      .resolves.toEqual({ structured_output: { text: 'hi' } });
    expect(ok.seen.input).toBe('the prompt');
    expect(ok.seen.options.env).toEqual({ OTHER: '1' });
    expect(ok.seen.options.shell).toBe(false);
    expect(ok.seen.options.cwd).toBe(os.tmpdir());

    const kept = fakeSpawn(finish('{}'));
    await standin.runClaude({ prompt: 'p', schema, spawn: kept.spawn, env: { ...env, OPERATOR_SIM_KEEP_API_KEY: '1' } });
    expect(kept.seen.options.env.ANTHROPIC_API_KEY).toBe('k');

    const silent = fakeSpawn(() => {});
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: silent.spawn, env, timeoutMs: 20 }))
      .rejects.toEqual(code('claude_timeout'));
    expect(silent.seen.child.kill).toHaveBeenCalled();

    const missing = fakeSpawn(child => child.emit('error', Object.assign(new Error('no'), { code: 'ENOENT' })));
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: missing.spawn, env }))
      .rejects.toEqual(code('claude_missing'));
    const failed = fakeSpawn(finish('', 1));
    await expect(standin.runClaude({ prompt: 'p', schema, spawn: failed.spawn, env }))
      .rejects.toEqual(code('claude_failed'));
  });

  it('never starts in production', () => {
    expect(() => standin.assertNotProduction({ NODE_ENV: 'production' })).toThrow(/stand-in/);
    expect(() => standin.assertNotProduction({ NODE_ENV: 'development' })).not.toThrow();
    expect(() => standin.assertNotProduction({})).not.toThrow();
  });
});
