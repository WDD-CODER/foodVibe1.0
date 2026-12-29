'use strict';
/** Plan 1020: the neutral request and answer, translated to Claude's Messages API and back. No network. */
const fs = require('fs');
const path = require('path');
const { callAi, getChainSettings, resetForTests } = require('../services/ai/ai-client');
const { buildRequest, parseResponse, classifyError, models } = require('../services/ai/adapters/claude');
const { filePart, assistantMessage, toolResultPart } = require('../services/ai/neutral');
const { AI_PRICES } = require('../constants/ai-prices');

const KEY = 'sk-ant-test-secret';
const NAMES = ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODELS'];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));

const TOOL = { name: 'count_items', description: 'Counts.', parameters: { type: 'object', properties: {} } };
const USER = { role: 'user', parts: [{ type: 'text', text: 'How many?' }] };
const build = request => buildRequest(request, { model: 'claude-haiku-5-5', apiKey: KEY });
const bodyOf = request => build(request).body;

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const answer = (content, usage = { input_tokens: 5, output_tokens: 2 }) => jsonResponse(200, { content, usage });
const textAnswer = text => answer([{ type: 'text', text }]);

let fetchMock;
let lines;
const log = Object.fromEntries(['info', 'warn', 'error'].map(level => [level, fields => lines.push(fields)]));

const call = (request = { messages: [USER] }) =>
  callAi({ request, timeoutMs: 1000, log, eventPrefix: 'ai.test', usage: { businessId: '__platform__', feature: 'eval' } });

beforeEach(() => {
  process.env.AI_PROVIDER = 'claude';
  process.env.AI_API_KEY = KEY;
  delete process.env.AI_MODELS;
  resetForTests();
  lines = [];
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

afterAll(() => {
  for (const name of NAMES) {
    if (before[name] === undefined) delete process.env[name];
    else process.env[name] = before[name];
  }
  resetForTests();
});

describe('a neutral request as a Claude request', () => {
  it('goes to the Messages API with the key and the version in headers, max_tokens and no temperature', async () => {
    fetchMock.mockResolvedValue(textAnswer('ok'));
    await call({ system: 'The rules.', messages: [USER], temperature: 0.2 });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(options.headers['x-api-key']).toBe(KEY);
    expect(options.headers['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(options.body);
    expect(body).toEqual({
      model: 'claude-haiku-5-5',
      max_tokens: 8192,
      system: 'The rules.',
      messages: [{ role: 'user', content: [{ type: 'text', text: 'How many?' }] }],
    });
    expect(bodyOf({ messages: [USER], maxOutputTokens: 100 }).max_tokens).toBe(100);
  });

  it('sends pictures and PDFs as base64 blocks, and tools with input_schema', () => {
    const parts = [filePart('image/png', 'aW1n'), filePart('application/pdf', 'cGRm')];
    const body = bodyOf({ messages: [{ role: 'user', parts }], tools: [TOOL], toolChoice: 'none' });

    expect(body.messages[0].content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aW1n' } },
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'cGRm' } },
    ]);
    expect(body.tools).toEqual([{ name: 'count_items', description: 'Counts.', input_schema: TOOL.parameters }]);
    expect(body.tool_choice).toEqual({ type: 'none' });
    expect(body).not.toHaveProperty('temperature');
  });

  it('returns earlier assistant blocks unchanged and sends tool results as tool_result blocks', () => {
    const content = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text: 'Looking.' },
      { type: 'tool_use', id: 't1', name: 'count_items', input: { type: 'products' } },
    ];
    const reply = parseResponse({ content });
    expect(reply.toolCalls).toEqual([{ id: 't1', name: 'count_items', args: { type: 'products' }, providerData: { content } }]);

    const results = { role: 'user', parts: [toolResultPart(reply.toolCalls[0], { count: 3 })] };
    const { headers, body } = build({ messages: [USER, assistantMessage(reply), results], tools: [TOOL] });

    expect(body.messages[1]).toEqual({ role: 'assistant', content });
    expect(body.messages[2]).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"count":3}' }] });
    // The system text of a later round may differ: the API drops the old thinking instead of refusing.
    expect(headers['anthropic-beta']).toBe('thinking-binding-controls-2026-08-01');
    expect(body.thinking).toEqual({ type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } });
  });

  it('asks a JSON request for JSON only', () => {
    expect(bodyOf({ system: 'The rules.', messages: [USER], json: true }).system).toMatch(/^The rules\.\n\nAnswer with JSON only/);
  });
});

describe('a Claude answer as the neutral answer and result kinds', () => {
  it('reads text and tool_use, and counts cached input', async () => {
    fetchMock.mockResolvedValue(answer(
      [{ type: 'text', text: 'a' }, { type: 'tool_use', id: 't1', name: 'count_items', input: {} }],
      { input_tokens: 10, cache_read_input_tokens: 2, output_tokens: 4 },
    ));
    const result = await call();
    expect(result.kind).toBe('ok');
    expect(result.answer.text).toBe('a');
    expect(result.answer.toolCalls[0]).toMatchObject({ id: 't1', name: 'count_items', args: {} });
    expect(result.answer.usage).toEqual({ inputTokens: 12, outputTokens: 4, totalTokens: 16 });
  });

  it('strips the code fences of a JSON answer only', async () => {
    fetchMock.mockImplementation(async () => textAnswer('```json\n{"a":1}\n```'));
    expect((await call({ messages: [USER], json: true })).answer.text).toBe('{"a":1}');
    expect((await call()).answer.text).toBe('```json\n{"a":1}\n```');
  });

  it.each([
    [429, 'rate_limit_error', 4],
    [529, 'overloaded_error', 4],
    [401, 'authentication_error', 1],
  ])('a %i is a provider_error, tried %s times in all', async (status, type, calls) => {
    fetchMock.mockResolvedValue(jsonResponse(status, { type: 'error', error: { type, message: `refused ${type}` } }));
    const result = await call();
    expect(result).toEqual({ kind: 'provider_error', model: 'claude-haiku-5-5', status, message: `refused ${type}` });
    expect(fetchMock).toHaveBeenCalledTimes(calls);
    expect(classifyError(status, {}).dailyQuota).toBe(false);
  });

  it('writes no log line that holds the key', async () => {
    fetchMock.mockResolvedValueOnce(textAnswer('ok'))
      .mockResolvedValue(jsonResponse(401, { error: { message: 'invalid x-api-key' } }));
    await call();
    await call();
    expect(lines.length).toBeGreaterThan(0);
    expect(JSON.stringify(lines)).not.toContain(KEY);
  });

  it('refuses audio and picture output without a call', async () => {
    const audio = { messages: [{ role: 'user', parts: [filePart('audio/webm', 'YXVk')] }] };
    const base = { log, timeoutMs: 1000, eventPrefix: 'ai.test', usage: { businessId: '__platform__', feature: 'eval' } };
    expect(await callAi({ ...base, request: audio, needsMedia: 'audio' })).toEqual({ kind: 'unsupported' });
    expect(await callAi({ ...base, request: { ...audio, imageOutput: true }, imageAllowed: true })).toEqual({ kind: 'unsupported' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('every model has a price', () => {
    for (const model of models.catalog) expect(AI_PRICES[model]).toBeDefined();
  });
});

describe('texts and lists after a change of provider', () => {
  it('lists a saved Gemini model neither as a Claude model nor as removed; a retired Claude one as removed', async () => {
    process.env.AI_MODELS = 'gemini-3.6-flash,gemini-2.5-flash,claude-old-1';
    const names = (await getChainSettings()).map(m => [m.name, m.removed]);
    expect(names.filter(([name]) => name.startsWith('gemini-'))).toEqual([]);
    expect(names).toContainEqual(['claude-old-1', true]);
  });

  it('no AI message of the app names one provider', () => {
    const file = path.join(__dirname, '../../public/assets/data/dictionary.json');
    const texts = [];
    const walk = (node) => {
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === 'object' && value !== null) walk(value);
        else if (key.startsWith('ai_')) texts.push(value);
      }
    };
    walk(JSON.parse(fs.readFileSync(file, 'utf8')));
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.filter(text => /gemini|google/i.test(text))).toEqual([]);
  });
});
