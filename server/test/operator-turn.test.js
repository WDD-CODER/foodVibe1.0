'use strict';
/** Plan 1006: the operator assistant's turn, with a scripted model and a fake api object. */
const { runOperatorTurn } = require('../services/operator-turn');
const { parseResponse } = require('../services/ai/adapters/gemini');
const { todayBlock } = require('../services/frontdesk-prompt');

const api = { get: async () => ({ status: 200, body: [{ _id: 'p1', nameHebrew: 'מלח' }] }) };
const log = { info: () => {}, warn: () => {} };
const messages = [{ role: 'user', text: 'שלום' }, { role: 'assistant', text: 'היי' }, { role: 'user', text: 'יש מלח?' }];
const now = new Date('2026-03-10T09:30:00Z');

const reply = parts => ({ kind: 'ok', model: 'm1', answer: parseResponse({ candidates: [{ content: { parts } }] }) });
const toolCall = reply([{ functionCall: { name: 'count_items', args: { type: 'products' } }, thoughtSignature: 's' }]);
const run = ask => runOperatorTurn({ messages, ask, api, log, now });

describe('operator turn', () => {
  it('stops after six tool rounds', async () => {
    const ask = vi.fn(async () => toolCall);
    const turn = await run(ask);
    expect(ask).toHaveBeenCalledTimes(7);
    const modes = ask.mock.calls.map(([body]) => body.toolChoice);
    expect(modes).toEqual(['auto', 'auto', 'auto', 'auto', 'auto', 'auto', 'none']);
    expect(turn).toEqual({ ok: false, failure: { kind: 'empty_answer' } });
  });

  it('tells the model the date', async () => {
    const ask = vi.fn(async () => reply([{ text: 'כן' }]));
    await run(ask);
    const [body] = ask.mock.calls[0];
    const lines = todayBlock(now).split('\n');
    expect(lines).toHaveLength(5);
    for (const line of lines) expect(body.system).toContain(line);
    expect(body.messages.map(m => m.role)).toEqual(['user', 'assistant', 'user']);
  });

  it('answers the text after a tool round and sends the call of the model back with its provider data', async () => {
    const ask = vi.fn()
      .mockResolvedValueOnce(toolCall)
      .mockResolvedValueOnce(reply([{ text: ' יש ' }, { text: 'מלח ' }]));
    const turn = await run(ask);
    expect(turn).toEqual({ ok: true, reply: 'יש מלח', steps: [{ tool: 'count_items', ok: true, count: 1 }], model: 'm1' });
    const [second] = ask.mock.calls[1];
    expect(second.messages[3]).toEqual({
      role: 'assistant',
      parts: [{
        type: 'tool_call', name: 'count_items', args: { type: 'products' }, providerData: { thoughtSignature: 's' },
      }],
    });
    expect(second.messages[4]).toEqual({
      role: 'user',
      parts: [{ type: 'tool_result', name: 'count_items', result: { count: 1 } }],
    });
  });

  it('gives back the failure of the model call', async () => {
    const failure = { kind: 'timeout', model: 'm1' };
    expect(await run(async () => failure)).toEqual({ ok: false, failure });
  });
});
