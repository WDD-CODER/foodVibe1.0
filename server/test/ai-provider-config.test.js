'use strict';
/** Plan 1019: the three AI settings, their older Gemini names, and what an unknown provider does. */
const { logger } = require('../logger');
const config = require('../services/ai/provider-config');
const { callAi, modelChain, resetForTests } = require('../services/ai/ai-client');

const NAMES = ['AI_PROVIDER', 'AI_API_KEY', 'AI_MODELS', 'GEMINI_API_KEY', 'GEMINI_MODELS'];
const before = Object.fromEntries(NAMES.map(name => [name, process.env[name]]));
const clear = () => { for (const name of NAMES) delete process.env[name]; };

let logged;

beforeEach(() => {
  clear();
  resetForTests();
  logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clear();
  for (const name of NAMES) if (before[name] !== undefined) process.env[name] = before[name];
});

describe('the AI settings', () => {
  it('with only GEMINI_API_KEY the provider is gemini with that key', () => {
    process.env.GEMINI_API_KEY = 'old-key';
    expect(config.provider()).toBe('gemini');
    expect(config.keyFor('b1')).toBe('old-key');
    expect(config.hasAiKey()).toBe(true);
    expect(logged).not.toHaveBeenCalled();
  });

  it('without any key there is no AI', () => {
    expect(config.keyFor()).toBe('');
    expect(config.hasAiKey()).toBe(false);
  });

  it('AI_API_KEY wins over GEMINI_API_KEY; an empty one does not', () => {
    process.env.GEMINI_API_KEY = 'old-key';
    process.env.AI_API_KEY = 'new-key';
    expect(config.keyFor()).toBe('new-key');
    process.env.AI_API_KEY = ' ';
    expect(config.keyFor()).toBe('old-key');
  });

  it('AI_MODELS wins over GEMINI_MODELS and orders the chain', () => {
    process.env.GEMINI_MODELS = 'gemini-3.8-flash';
    expect(modelChain()).toEqual(['gemini-3.8-flash']);
    process.env.AI_MODELS = ' gemini-3.6-flash , gemini-3.1-flash-lite,';
    expect(config.configuredModels()).toEqual(['gemini-3.6-flash', 'gemini-3.1-flash-lite']);
    expect(modelChain()).toEqual(['gemini-3.6-flash', 'gemini-3.1-flash-lite']);
  });

  it('an unknown provider has no key and logs one error line without any value of the settings', () => {
    process.env.AI_PROVIDER = 'sk-pasted-by-mistake';
    process.env.AI_API_KEY = 'new-key';
    process.env.GEMINI_API_KEY = 'old-key';
    expect(config.hasAiKey()).toBe(false);
    expect(config.hasAiKey()).toBe(false);
    expect(config.configuredModels()).toEqual([]);
    expect(logged).toHaveBeenCalledTimes(1);
    const [line] = logged.mock.calls[0];
    expect(line.event).toBe('ai.provider.unknown');
    expect(JSON.stringify(line)).not.toMatch(/new-key|old-key|sk-pasted/);
  });

  it('an unknown provider is never called', async () => {
    process.env.AI_PROVIDER = 'nobody';
    process.env.GEMINI_API_KEY = 'old-key';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const result = await callAi({
      request: { messages: [] }, timeoutMs: 1000, log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      eventPrefix: 'ai.test', usage: { businessId: 'b1', feature: 'parse_text' },
    });
    expect(result).toEqual({ kind: 'not_configured' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
