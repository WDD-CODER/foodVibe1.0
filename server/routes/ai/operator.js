'use strict';
// Plan 1006: POST /api/v1/ai/operator/turn — one turn of the operator assistant. It reads only and stores nothing.
// Plan 1008: POST /api/v1/ai/operator/confirm — writes what the member confirmed; it calls no model.
// Plan 1011: a turn answers a plan of 1 to 20 proposals, and /confirm runs it in order up to the first failure.
// Plan 1012: proposals and steps are rows of the action log, and /undo takes the last step back; it calls no model.
// ai.js requires this file before it sets its own module.exports, so respondFromGeminiFailure, usageOf and
// requestedModel are read with require('../ai') INSIDE the handler, never at the top of this file.
const { Router } = require('express');
const { verifyToken } = require('../../middleware/auth');
const { badRequest } = require('../../middleware/validate');
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit');
const { callGemini } = require('../../services/gemini-client');
const { createApiCaller, defaultBaseUrl } = require('../../services/operator-api');
const { createWriteCaller } = require('../../services/operator-write-api');
const { confirmPlan, logHooks } = require('../../services/operator-confirm');
const { confirmUndo, runUndoTool } = require('../../services/operator-undo');
const { decoratePlan, offLinks } = require('../../operator/proposal-view');
const actionLog = require('../../operator/action-log');
const { runOperatorTurn } = require('../../services/operator-turn');
const { operatorModelTimeoutMs } = require('../../services/operator-model-config');
const { newId } = require('../../utils/id');
const {
  operatorTurnRequestSchema, operatorConfirmRequestSchema, operatorUndoRequestSchema,
} = require('../../generated/schemas/ai-operator.schema');

const router = Router();

/** The HTTP status of each confirm and undo error. */
const CONFIRM_STATUS = Object.freeze({
  invalid: 400, missing_fields: 400, unknown_key: 400, unknown_link: 400,
  forbidden: 403, module_off: 403, action_off: 403, money_forbidden: 403,
  not_found: 404,
  changed_since: 409, already_exists: 409, already_used: 409, in_use: 409, not_restorable: 409, conflict: 409,
  nothing_to_undo: 404, cannot_undo: 409,
  unavailable: 502,
});

/** In production only with AI_OPERATOR=1; read on every request. */
function operatorEnabled() {
  return process.env.AI_OPERATOR === '1' || process.env.NODE_ENV !== 'production';
}

const gate = (req, res, next) => (operatorEnabled() ? next() : res.status(404).json({ error: 'Not found' }));

// Its own budget, not the shared aiLimiter: a chat sends many short turns.
const operatorLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  keyGenerator: userOrIpKey,
  message: 'Too many AI requests, please try again later',
});

/** The one place of the operator assistant that calls the model. No `fallback`: the user picks the next model. */
function askOperatorModel(req, body) {
  const { usageOf, requestedModel } = require('../ai');
  return callGemini({
    body,
    timeoutMs: operatorModelTimeoutMs(),
    log: req.log,
    eventPrefix: 'operator.turn',
    usage: { ...usageOf(req), feature: 'operator_turn' },
    model: requestedModel(req),
  });
}

/**
 * Plan 1014: the card that takes the last step of a confirm back, stored like the card of `undo_last`, so the button
 * next to that step can call /undo. Nothing when that step cannot be taken back.
 */
async function undoCardFor(req, last, api) {
  const { proposal, targetStepId } = await runUndoTool('undo_last', {}, { api, log: req.log, user: req.user });
  const isLast = proposal && proposal.type === last.type && proposal.targetId === last.targetId
    && proposal.undoOf.kind === last.kind;
  if (!isLast) return undefined;
  await actionLog.logProposals({ user: req.user, undo: { ...proposal, targetStepId }, requestId: req.id, log: req.log });
  return proposal;
}

router.post('/turn', gate, verifyToken, operatorLimiter, async (req, res) => {
  const { respondFromGeminiFailure } = require('../ai');
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI generation is not configured on this server' });
  }
  const parsed = operatorTurnRequestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, 'INVALID_REQUEST');

  const started = Date.now();
  let modelCalls = 0;
  /** What the last request to the model held: the tools' answers are read from it for the links. */
  let contents = [];
  try {
    const api = createApiCaller({ baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id });
    const turn = await runOperatorTurn({
      messages: parsed.data.messages,
      ask: body => {
        modelCalls += 1;
        contents = body.contents;
        return askOperatorModel(req, body);
      },
      api,
      log: req.log,
      user: req.user,
    });
    if (!turn.ok) {
      if (turn.failure.kind === 'empty_answer') return res.status(502).json({ error: 'EMPTY_ANSWER', code: 'ai_error' });
      return respondFromGeminiFailure(res, turn.failure);
    }
    req.log.info({ event: 'operator.turn.ok', steps: turn.steps.length, modelCalls, ms: Date.now() - started });
    const { reply, steps, model, plan, proposal, undo, undoTargetStepId } = turn;
    await actionLog.logProposals({
      user: req.user,
      plan,
      undo: undo && { ...undo, targetStepId: undoTargetStepId },
      model,
      requestId: req.id,
      log: req.log,
    });
    const shown = plan && await decoratePlan(plan, { api });
    const links = offLinks(contents);
    return res.json({
      reply,
      steps,
      model,
      ...(shown && { plan: shown }),
      ...(proposal && { proposal: shown.steps[0] }),
      ...(undo && { undo }),
      ...(links.length > 0 && { links }),
    });
  } catch (err) {
    req.log.error({ err, event: 'operator.turn.failed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

router.post('/confirm', gate, verifyToken, operatorLimiter, async (req, res) => {
  const parsed = operatorConfirmRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid' });

  const caller = { baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id };
  try {
    const { plan, proposal } = parsed.data;
    const confirmed = plan ?? { planId: newId(), steps: [proposal] };
    const api = createApiCaller(caller);
    const result = await confirmPlan({
      plan: confirmed,
      ...logHooks({ user: req.user, planId: confirmed.planId, requestId: req.id, log: req.log }),
      api,
      writeApi: createWriteCaller(caller),
      user: req.user,
      log: req.log,
    });
    const last = (result.ok ? result.steps : result.done).at(-1);
    // Asked for by a header, so the body of the confirm step stays the plan alone.
    const undo = last && req.get('X-Operator-Undo') === '1' ? await undoCardFor(req, last, api) : undefined;
    if (!result.ok) {
      const { error, failedStep, done } = result;
      return res.status(CONFIRM_STATUS[error]).json({ error, failedStep, done, ...(undo && { undo }) });
    }
    return res.json({ ...result, ...(undo && { undo }) });
  } catch (err) {
    req.log.error({ err, event: 'operator.write.crashed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

router.post('/undo', gate, verifyToken, operatorLimiter, async (req, res) => {
  const parsed = operatorUndoRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid' });

  const caller = { baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id };
  try {
    const result = await confirmUndo({
      proposal: parsed.data.proposal,
      api: createApiCaller(caller),
      writeApi: createWriteCaller(caller),
      user: req.user,
      log: req.log,
      requestId: req.id,
    });
    if (!result.ok) return res.status(CONFIRM_STATUS[result.error]).json({ error: result.error });
    return res.json(result);
  } catch (err) {
    req.log.error({ err, event: 'operator.undo.crashed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
