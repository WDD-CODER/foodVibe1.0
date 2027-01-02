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

describe('plan 1055: the facts about the job just finished', () => {
  const saved = [
    {
      action: 'D1', kind: 'special', type: 'wasteEntries', targetId: 'w1', label: 'עגבניות', createdAt: 0,
      after: { quantity: 2, unit: 'kg' },
    },
    { action: 'C5', kind: 'special', type: 'purchaseOrders', targetId: 'po1', label: 'ירקות', createdAt: 0, after: { sent: true } },
  ];
  const systemOf = async extra => {
    const ask = vi.fn(async () => reply([{ text: 'כן' }]));
    await runOperatorTurn({ messages: [{ role: 'user', text: 'לא, 3 קילו' }], ask, api, log, now, ...extra });
    return ask.mock.calls[0][0].system;
  };

  it('are one block of the system text, and a send shows no text', async () => {
    const system = await systemOf({ saved });
    expect(system.split('just finished a job')).toHaveLength(2);
    const facts = JSON.parse(system.split('\n').find(line => line.startsWith('[{')));
    expect(facts).toEqual([
      {
        action: 'D1', item: 'עגבניות', type: 'wasteEntries', targetId: 'w1', values: { quantity: 2, unit: 'kg' },
        savedAt: '1970-01-01T00:00:00.000Z',
      },
      { action: 'C5', item: 'ירקות', type: 'purchaseOrders', targetId: 'po1', savedAt: '1970-01-01T00:00:00.000Z' },
    ]);
    expect(await systemOf({ saved: [] })).not.toContain('just finished a job');
  });

  it('are at most 5 steps and 1,200 characters', () => {
    const { jobFacts } = require('../services/operator-prompt');
    const long = { ...saved[0], after: { note: 'א'.repeat(900) } };
    const block = jobFacts(Array.from({ length: 8 }, () => long));
    expect(block.length).toBeLessThanOrEqual(1200);
    expect(JSON.parse(block.split('\n')[1]).length).toBeLessThanOrEqual(5);
    expect(jobFacts([])).toBe('');
  });
});

describe('plan 1059: the working steps', () => {
  const callOf = (name, args = {}) => reply([{ functionCall: { name, args }, thoughtSignature: 's' }]);
  const script = () => vi.fn()
    .mockResolvedValueOnce(callOf('get_item', { type: 'products', id: 'p1' }))
    .mockResolvedValueOnce(callOf('count_items', { type: 'products' }))
    .mockResolvedValueOnce(callOf('find_items', { type: 'products' }))
    .mockResolvedValueOnce(callOf('propose_create', { type: 'products' }))
    .mockResolvedValueOnce(reply([{ text: 'כן' }]));

  it('are the codes of the offered tools in order; a tool without a row, or one not offered, tells nothing', async () => {
    const onStep = vi.fn();
    const turn = await runOperatorTurn({ messages, ask: script(), api, log, now, onStep });
    expect(turn.ok).toBe(true);
    // propose_create is not offered before a skill is loaded.
    expect(onStep.mock.calls).toEqual([['item'], ['item']]);
  });

  it('a listener that fails never stops the turn', async () => {
    const onStep = vi.fn(() => { throw new Error('down'); });
    const turn = await runOperatorTurn({ messages, ask: script(), api, log, now, onStep });
    expect(turn).toMatchObject({ ok: true, reply: 'כן' });
    expect(onStep).toHaveBeenCalled();
  });

  it('every step code is in the closed list of the schema', () => {
    const { TOOL_STEPS } = require('../services/operator-turn');
    const { OPERATOR_STEPS } = require('../generated/schemas/ai-operator.schema');
    expect([...new Set(Object.values(TOOL_STEPS))].sort()).toEqual([...OPERATOR_STEPS].sort());
  });
});
