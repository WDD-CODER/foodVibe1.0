'use strict';
/** Plan 1006: the operator assistant's turn, with a scripted model and a fake api object. */
const { runOperatorTurn } = require('../services/operator-turn');
const { todayBlock } = require('../services/frontdesk-prompt');

const api = { get: async () => ({ status: 200, body: [{ _id: 'p1', nameHebrew: 'מלח' }] }) };
const log = { info: () => {}, warn: () => {} };
const messages = [{ role: 'user', text: 'שלום' }, { role: 'assistant', text: 'היי' }, { role: 'user', text: 'יש מלח?' }];
const now = new Date('2026-03-10T09:30:00Z');

const reply = parts => ({ kind: 'ok', model: 'm1', data: { candidates: [{ content: { role: 'model', parts } }] } });
const toolCall = reply([{ functionCall: { name: 'count_items', args: { type: 'products' } }, thoughtSignature: 's' }]);
const user = { userId: 'u1', businessId: 'b', businessRole: 'owner' };
const run = ask => runOperatorTurn({ messages, ask, api, log, now, user });

describe('operator turn', () => {
  it('stops after four tool rounds', async () => {
    const ask = vi.fn(async () => toolCall);
    const turn = await run(ask);
    expect(ask).toHaveBeenCalledTimes(5);
    const modes = ask.mock.calls.map(([body]) => body.toolConfig.functionCallingConfig.mode);
    expect(modes).toEqual(['AUTO', 'AUTO', 'AUTO', 'AUTO', 'NONE']);
    expect(turn).toEqual({ ok: false, failure: { kind: 'empty_answer' } });
  });

  it('tells the model the date', async () => {
    const ask = vi.fn(async () => reply([{ text: 'כן' }]));
    await run(ask);
    const [body] = ask.mock.calls[0];
    const lines = todayBlock(now).split('\n');
    expect(lines).toHaveLength(5);
    for (const line of lines) expect(body.system_instruction.parts[0].text).toContain(line);
    expect(body.contents.map(c => c.role)).toEqual(['user', 'model', 'user']);
  });

  it('answers the text after a tool round and keeps the parts of the model', async () => {
    const ask = vi.fn()
      .mockResolvedValueOnce(toolCall)
      .mockResolvedValueOnce(reply([{ text: ' יש ' }, { text: 'מלח ' }]));
    const turn = await run(ask);
    expect(turn).toEqual({ ok: true, reply: 'יש מלח', steps: [{ tool: 'count_items', ok: true, count: 1 }], model: 'm1' });
    const [second] = ask.mock.calls[1];
    expect(second.contents[3]).toBe(toolCall.data.candidates[0].content);
    expect(second.contents[4]).toEqual({
      role: 'user',
      parts: [{ functionResponse: { name: 'count_items', response: { count: 1 } } }],
    });
  });

  it('gives back the failure of the model call', async () => {
    const failure = { kind: 'timeout', model: 'm1' };
    expect(await run(async () => failure)).toEqual({ ok: false, failure });
  });
});
