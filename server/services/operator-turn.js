'use strict';
/**
 * Plan 1006: one turn of the operator assistant. The model call comes in as `ask`; this file does not call the model
 * itself. The content of the model goes back exactly as it came, so every `thoughtSignature` stays on its own part.
 */
const { OPERATOR_TOOL_ROUNDS } = require('../generated/schemas/ai-operator.schema');
const { buildOperatorBody } = require('./operator-prompt');
const { runTool } = require('./operator-tools');

const partsOf = data => data?.candidates?.[0]?.content?.parts ?? [];

const textOf = data => partsOf(data)
  .filter(p => typeof p.text === 'string' && !p.thought)
  .map(p => p.text)
  .join('')
  .trim();

/** @returns `{ ok: true, reply, steps, model }` or `{ ok: false, failure }`. */
async function runOperatorTurn({ messages, ask, api, log, now = new Date() }) {
  const body = buildOperatorBody({ messages, now, toolsAllowed: true });
  const lastBody = buildOperatorBody({ messages, now, toolsAllowed: false });
  const contents = [...body.contents];
  const steps = [];
  const answer = call => {
    const reply = textOf(call.data);
    if (!reply) return { ok: false, failure: { kind: 'empty_answer' } };
    return { ok: true, reply, steps, model: call.model };
  };

  for (let round = 1; round <= OPERATOR_TOOL_ROUNDS; round++) {
    const call = await ask({ ...body, contents: [...contents] });
    if (call.kind !== 'ok') return { ok: false, failure: call };
    const calls = partsOf(call.data).filter(p => p.functionCall);
    if (calls.length === 0) return answer(call);

    contents.push(call.data.candidates[0].content);
    const responses = [];
    for (const { functionCall } of calls) {
      const { name, args, id } = functionCall;
      const result = await runTool(name, args, { api, log });
      responses.push({ functionResponse: { name, ...(id !== undefined && { id }), response: result } });
      steps.push({ tool: name, ok: !result.error, count: result.matched ?? result.count ?? (result.item ? 1 : 0) });
    }
    contents.push({ role: 'user', parts: responses });
  }

  const call = await ask({ ...lastBody, contents: [...contents] });
  if (call.kind !== 'ok') return { ok: false, failure: call };
  return answer(call);
}

module.exports = { runOperatorTurn };
