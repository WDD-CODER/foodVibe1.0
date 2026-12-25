'use strict';
/**
 * Plan 1006: one turn of the operator assistant. The model call comes in as `ask`; this file does not call the model
 * itself. The content of the model goes back exactly as it came, so every `thoughtSignature` stays on its own part.
 */
const { OPERATOR_TOOL_ROUNDS } = require('../generated/schemas/ai-operator.schema');
const { buildOperatorBody } = require('./operator-prompt');
const { runTool } = require('./operator-tools');
const { runWriteTool, writeDeclarations } = require('./operator-write-tools');

const PENDING = Object.freeze({
  pending: true,
  note: 'A card with this change is shown to the member. Nothing is saved until the member confirms.',
});

const partsOf = data => data?.candidates?.[0]?.content?.parts ?? [];

const textOf = data => partsOf(data)
  .filter(p => typeof p.text === 'string' && !p.thought)
  .map(p => p.text)
  .join('')
  .trim();

/** @returns `{ ok: true, reply, steps, model, proposal? }` or `{ ok: false, failure }`. */
async function runOperatorTurn({ messages, ask, api, log, now = new Date(), user }) {
  const body = buildOperatorBody({ messages, now, toolsAllowed: true });
  const lastBody = buildOperatorBody({ messages, now, toolsAllowed: false });
  const contents = [...body.contents];
  const steps = [];
  const writeNames = new Set(writeDeclarations().map(d => d.name));
  let proposal = null;
  const answer = call => {
    const reply = textOf(call.data);
    if (!reply) return { ok: false, failure: { kind: 'empty_answer' } };
    return { ok: true, reply, steps, model: call.model, ...(proposal && { proposal }) };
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
      const result = writeNames.has(name)
        ? await runWriteTool(name, args, { api, log, user, proposalMade: proposal !== null })
        : await runTool(name, args, { api, log });
      // The proposal goes to the member; the model only hears that a card waits.
      if (result.proposal) proposal = result.proposal;
      const response = result.proposal ? PENDING : result;
      responses.push({ functionResponse: { name, ...(id !== undefined && { id }), response } });
      const count = result.proposal ? 1 : result.matched ?? result.count ?? (result.item ? 1 : 0);
      steps.push({ tool: name, ok: !result.error, count });
    }
    contents.push({ role: 'user', parts: responses });
  }

  const call = await ask({ ...lastBody, contents: [...contents] });
  if (call.kind !== 'ok') return { ok: false, failure: call };
  return answer(call);
}

module.exports = { runOperatorTurn };
