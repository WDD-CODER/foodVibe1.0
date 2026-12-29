'use strict';
/** Plan 1019: the neutral request and answer, translated to Gemini and back; and the boundary script. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { buildRequest, parseResponse, classifyError } = require('../services/ai/adapters/gemini');
const { filePart, assistantMessage, toolResultPart, countParts } = require('../services/ai/neutral');

const bodyOf = request => buildRequest(request, { model: 'gemini-3.6-flash', apiKey: 'k' }).body;
const answerWith = (parts, extra = {}) => ({ candidates: [{ content: { role: 'model', parts } }], ...extra });
const TOOL = { name: 'count_items', description: 'Counts.', parameters: { type: 'object', properties: {} } };

describe('a neutral request as a Gemini body', () => {
  it('carries system, text, picture, PDF, audio, a tool call, its result, tools and the settings', () => {
    const request = {
      system: 'The rules.',
      messages: [
        {
          role: 'user',
          parts: [
            { type: 'text', text: 'Read these.' },
            filePart('image/png', 'aW1n'), filePart('application/pdf', 'cGRm'), filePart('audio/webm', 'YXVk'),
          ],
        },
        {
          role: 'assistant',
          parts: [{ type: 'tool_call', id: 'c1', name: 'count_items', args: { type: 'products' }, providerData: { thoughtSignature: 'sig' } }],
        },
        { role: 'user', parts: [{ type: 'tool_result', id: 'c1', name: 'count_items', result: { count: 3 } }] },
      ],
      tools: [TOOL],
      toolChoice: 'auto',
      json: true,
      temperature: 0,
      maxOutputTokens: 100,
    };
    expect(bodyOf(request)).toEqual({
      system_instruction: { parts: [{ text: 'The rules.' }] },
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Read these.' },
            { inlineData: { mimeType: 'image/png', data: 'aW1n' } },
            { inlineData: { mimeType: 'application/pdf', data: 'cGRm' } },
            { inlineData: { mimeType: 'audio/webm', data: 'YXVk' } },
          ],
        },
        {
          role: 'model',
          parts: [{ functionCall: { id: 'c1', name: 'count_items', args: { type: 'products' } }, thoughtSignature: 'sig' }],
        },
        { role: 'user', parts: [{ functionResponse: { id: 'c1', name: 'count_items', response: { count: 3 } } }] },
      ],
      tools: [{ functionDeclarations: [TOOL] }],
      toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
      generationConfig: { temperature: 0, maxOutputTokens: 100, responseMimeType: 'application/json' },
    });
    expect(countParts(request, ['image'])).toBe(1);
    expect(countParts(request, ['audio', 'pdf'])).toBe(2);
  });

  it('leaves out what the request does not say, and asks for a picture', () => {
    const messages = [{ role: 'user', parts: [{ type: 'text', text: 'x' }] }];
    const contents = [{ role: 'user', parts: [{ text: 'x' }] }];
    expect(bodyOf({ messages })).toEqual({ contents });
    expect(bodyOf({ messages, imageOutput: true })).toEqual({ contents, generationConfig: { responseModalities: ['IMAGE'] } });
    expect(bodyOf({ messages, toolChoice: 'none' }).toolConfig).toEqual({ functionCallingConfig: { mode: 'NONE' } });
  });
});

describe('a Gemini answer as the neutral answer', () => {
  it('reads the text without the thoughts, and the usage numbers', () => {
    const usageMetadata = { promptTokenCount: 12, candidatesTokenCount: 3, thoughtsTokenCount: 4, totalTokenCount: 19 };
    expect(parseResponse(answerWith([{ text: 'draft', thought: true }, { text: 'a' }, { text: 'b' }], { usageMetadata }))).toEqual({
      text: 'ab', toolCalls: [], image: null, usage: { inputTokens: 12, outputTokens: 7, totalTokens: 19 },
    });
  });

  it('reads a picture', () => {
    const picture = { inlineData: { mimeType: 'image/png', data: 'aW1n' } };
    expect(parseResponse(answerWith([picture])).image).toEqual({ mimeType: 'image/png', base64: 'aW1n' });
  });

  it('gives an empty answer for a body with none', () => {
    const empty = { text: '', toolCalls: [], image: null, usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } };
    for (const body of [null, {}, { candidates: [] }, { candidates: [{ finishReason: 'SAFETY' }] }]) {
      expect(parseResponse(body)).toEqual(empty);
    }
  });

  it('brings the thoughtSignature of a call back on the next request', () => {
    const called = [
      { functionCall: { id: 'c1', name: 'count_items', args: { type: 'products' } }, thoughtSignature: 'sig-1' },
      { functionCall: { name: 'my_actions_today' } },
    ];
    const answer = parseResponse(answerWith([{ text: 'one moment' }, ...called]));
    expect(answer.toolCalls).toEqual([
      { id: 'c1', name: 'count_items', args: { type: 'products' }, providerData: { thoughtSignature: 'sig-1' } },
      { name: 'my_actions_today', args: {} },
    ]);
    const results = answer.toolCalls.map(call => toolResultPart(call, { ok: true }));
    expect(bodyOf({ messages: [assistantMessage(answer), { role: 'user', parts: results }] }).contents).toEqual([
      { role: 'model', parts: [{ text: 'one moment' }, called[0], { functionCall: { name: 'my_actions_today', args: {} } }] },
      {
        role: 'user',
        parts: [
          { functionResponse: { id: 'c1', name: 'count_items', response: { ok: true } } },
          { functionResponse: { name: 'my_actions_today', response: { ok: true } } },
        ],
      },
    ]);
  });

  it('names a refusal', () => {
    expect(classifyError(503, { error: { message: 'overloaded' } })).toEqual({ message: 'overloaded', dailyQuota: false });
    expect(classifyError(500, {})).toEqual({ message: '', dailyQuota: false });
  });
});

describe('scripts/ai-provider-boundary.mjs', () => {
  const script = path.resolve(__dirname, '../../scripts/ai-provider-boundary.mjs');
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

  it('passes on this repository', () => {
    const done = run();
    expect(done.stderr).toBe('');
    expect(done.status).toBe(0);
  });

  it('fails on a provider word in a route and allows it in the AI folder', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-boundary-'));
    for (const folder of ['routes/ai', 'utils', 'services/ai/adapters']) fs.mkdirSync(path.join(root, 'server', folder), { recursive: true });
    fs.writeFileSync(path.join(root, 'server/services/ai/adapters/x.js'), 'inlineData');
    expect(run(`--root=${root}`).status).toBe(0);
    fs.writeFileSync(path.join(root, 'server/routes/ai/bad.js'), 'ok\nprocess.env.GEMINI_API_KEY');
    const done = run(`--root=${root}`);
    fs.rmSync(root, { recursive: true });
    expect(done.status).toBe(1);
    expect(done.stderr).toContain('server/routes/ai/bad.js:2: GEMINI_API_KEY');
  });
});
