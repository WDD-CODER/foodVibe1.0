'use strict';
/** Plan 1021: the OpenAI-style provider is a placeholder that refuses every call and can do nothing. */
const { logger } = require('../logger');
const config = require('../services/ai/provider-config');
const openai = require('../services/ai/adapters/openai');
const { adapter, callAi, modelChain, getChainSettings, resetForTests } = require('../services/ai/ai-client');
const { aiCapabilities } = require('../services/ai/capabilities');

const NAMES = ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODELS', 'GEMINI_API_KEY', 'GEMINI_MODELS'];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));

let fetchMock;
let lines;
let log;

beforeEach(() => {
  for (const name of NAMES) delete process.env[name];
  process.env.AI_PROVIDER = 'openai';
  process.env.AI_API_KEY = 'sk-secret-key';
  process.env.GEMINI_API_KEY = 'old-secret-key';
  process.env.AI_MODELS = 'gpt-any';
  resetForTests();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  lines = [];
  const keep = line => { lines.push(line); };
  log = { info: keep, warn: keep, error: keep };
  for (const level of ['info', 'warn', 'error']) vi.spyOn(logger, level).mockImplementation(keep);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const name of NAMES) {
    delete process.env[name];
    if (before[name] !== undefined) process.env[name] = before[name];
  }
  resetForTests();
});

const call = extra => callAi({
  request: { messages: [{ role: 'user', parts: [{ type: 'text', text: 'hello' }] }] },
  timeoutMs: 1000, log, eventPrefix: 'ai.test', usage: { businessId: 'b1', feature: 'parse_text' }, ...extra,
});

describe('the openai adapter', () => {
  it('the skeleton is registered and refuses honestly', async () => {
    expect(config.provider()).toBe('openai');
    expect(adapter()).toBe(openai);
    expect(config.hasAiKey()).toBe(false);

    const refused = { kind: 'provider_not_ready', provider: 'openai' };
    expect(await call()).toEqual(refused);
    expect(await call({ needsMedia: 'image' })).toEqual(refused);
    expect(await call({ model: 'gpt-any', fallback: true })).toEqual(refused);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(lines.filter(line => line.event === 'ai.provider.not_ready')).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toMatch(/secret-key/);
  });

  it('declares what it will need', async () => {
    expect(openai.SETTINGS).toEqual(['AI_BASE_URL', 'AI_API_KEY', 'AI_MODELS', 'AI_CAPABILITIES']);
    expect(openai.capabilities.media).toEqual([]);
    expect(aiCapabilities()).toEqual({
      provider: 'openai', images: false, pdf: false, tools: false, audio: false, imageOutput: false,
    });
    expect(modelChain()).toEqual([]);
  });

  it('the other providers are not touched by it', () => {
    process.env.AI_PROVIDER = 'gemini';
    expect(config.hasAiKey()).toBe(true);
    process.env.AI_PROVIDER = 'claude';
    expect(config.hasAiKey()).toBe(true);
  });
});
