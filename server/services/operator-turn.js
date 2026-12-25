'use strict';
/**
 * Plan 1006: one turn of the operator assistant. The model call comes in as `ask`; this file does not call the model
 * itself. The content of the model goes back exactly as it came, so every `thoughtSignature` stays on its own part.
 * Plan 1011: the proposals of a turn become one plan, in call order.
 * Plan 1012: a turn holds either a plan or one undo card, never both.
 */
const { OPERATOR_TOOL_ROUNDS } = require('../generated/schemas/ai-operator.schema');
const { newId } = require('../utils/id');
const defaultPolicy = require('../operator/policy');
const { buildOperatorBody } = require('./operator-prompt');
const { runTool } = require('./operator-tools');
const { WRITE_TOOLS, runWriteTool } = require('./operator-write-tools');
const { UNDO_TOOLS, runUndoTool } = require('./operator-undo');

const WRITE_NAMES = new Set(WRITE_TOOLS.map(tool => tool.name));
const UNDO_NAMES = new Set(UNDO_TOOLS.map(tool => tool.name));

const PENDING_UNDO = Object.freeze({
  pending: true,
  note: 'A card to undo this is shown to the member. Nothing is undone until the member confirms.',
});

const pendingStep = step => ({
  pending: true,
  step,
  note: 'A card with this change is shown to the member. Nothing is saved until the member confirms.',
});

const partsOf = data => data?.candidates?.[0]?.content?.parts ?? [];

const textOf = data => partsOf(data)
  .filter(p => typeof p.text === 'string' && !p.thought)
  .map(p => p.text)
  .join('')
  .trim();

/** The turn's plan, and its only proposal when there is one (what the one-change card reads). */
function planOf(proposals) {
  if (proposals.length === 0) return {};
  return {
    plan: { planId: newId(), steps: proposals },
    ...(proposals.length === 1 && { proposal: proposals[0] }),
  };
}

/** @returns `{ ok: true, reply, steps, model, plan?, proposal?, undo?, undoTargetStepId? }` or `{ ok: false, failure }`. */
async function runOperatorTurn({ messages, ask, api, log, now = new Date(), user, policy = defaultPolicy }) {
  const body = buildOperatorBody({ messages, now, toolsAllowed: true, user, policy });
  const lastBody = buildOperatorBody({ messages, now, toolsAllowed: false, user, policy });
  const contents = [...body.contents];
  const steps = [];
  const proposals = [];
  let held = null;
  const run = async (name, args) => {
    if (UNDO_NAMES.has(name)) {
      if (held && name === 'undo_last') return { error: 'undo_pending' };
      return runUndoTool(name, args, { api, log, user, policy, now, planMade: proposals.length > 0 });
    }
    if (!WRITE_NAMES.has(name)) return runTool(name, args, { api, log, user, policy });
    if (held) return { error: 'undo_pending' };
    return runWriteTool(name, args, { api, log, user, policy, stepsMade: proposals.length });
  };
  const answer = call => {
    const reply = textOf(call.data);
    if (!reply) return { ok: false, failure: { kind: 'empty_answer' } };
    const undo = held && { undo: held.proposal, undoTargetStepId: held.targetStepId };
    return { ok: true, reply, steps, model: call.model, ...planOf(proposals), ...undo };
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
      const result = await run(name, args);
      // The proposal goes to the member; the model only hears that a card waits.
      let response = result;
      if (result.proposal && UNDO_NAMES.has(name)) {
        held = result;
        response = PENDING_UNDO;
      } else if (result.proposal) {
        proposals.push(result.proposal);
        response = pendingStep(proposals.length);
      }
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
