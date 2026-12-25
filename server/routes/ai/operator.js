'use strict';
// Plan 1006: POST /api/v1/ai/operator/turn — one turn of the operator assistant. It reads only and stores nothing.
// Plan 1008: POST /api/v1/ai/operator/confirm — writes what the member confirmed; it calls no model.
// Plan 1011: a turn answers a plan of 1 to 20 proposals, and /confirm runs it in order up to the first failure.
// ai.js requires this file before it sets its own module.exports, so respondFromGeminiFailure, usageOf and
// requestedModel are read with require('../ai') INSIDE the handler, never at the top of this file.
const { Router } = require('express');
const { verifyToken } = require('../../middleware/auth');
const { badRequest } = require('../../middleware/validate');
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit');
const { callGemini } = require('../../services/gemini-client');
const { createApiCaller, defaultBaseUrl } = require('../../services/operator-api');
const { createWriteCaller } = require('../../services/operator-write-api');
const { confirmPlan } = require('../../services/operator-confirm');
const { runOperatorTurn } = require('../../services/operator-turn');
const { operatorModelTimeoutMs } = require('../../services/operator-model-config');
const { newId } = require('../../utils/id');
const { operatorTurnRequestSchema, operatorConfirmRequestSchema } = require('../../generated/schemas/ai-operator.schema');

const router = Router();

/** The HTTP status of each confirm error. */
const CONFIRM_STATUS = Object.freeze({
  invalid: 400, missing_fields: 400, unknown_key: 400, unknown_link: 400,
  forbidden: 403, module_off: 403, action_off: 403, money_forbidden: 403,
  not_found: 404,
  changed_since: 409, already_exists: 409, already_used: 409, in_use: 409, not_restorable: 409, conflict: 409,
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

router.post('/turn', gate, verifyToken, operatorLimiter, async (req, res) => {
  const { respondFromGeminiFailure } = require('../ai');
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI generation is not configured on this server' });
  }
  const parsed = operatorTurnRequestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, 'INVALID_REQUEST');

  const started = Date.now();
  let modelCalls = 0;
  try {
    const turn = await runOperatorTurn({
      messages: parsed.data.messages,
      ask: body => {
        modelCalls += 1;
        return askOperatorModel(req, body);
      },
      api: createApiCaller({ baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id }),
      log: req.log,
      user: req.user,
    });
    if (!turn.ok) {
      if (turn.failure.kind === 'empty_answer') return res.status(502).json({ error: 'EMPTY_ANSWER', code: 'ai_error' });
      return respondFromGeminiFailure(res, turn.failure);
    }
    req.log.info({ event: 'operator.turn.ok', steps: turn.steps.length, modelCalls, ms: Date.now() - started });
    const { reply, steps, model, plan, proposal } = turn;
    return res.json({ reply, steps, model, ...(plan && { plan }), ...(proposal && { proposal }) });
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
    const result = await confirmPlan({
      plan: plan ?? { planId: newId(), steps: [proposal] },
      api: createApiCaller(caller),
      writeApi: createWriteCaller(caller),
      user: req.user,
      log: req.log,
    });
    if (!result.ok) {
      const { error, failedStep, done } = result;
      return res.status(CONFIRM_STATUS[error]).json({ error, failedStep, done });
    }
    return res.json(result);
  } catch (err) {
    req.log.error({ err, event: 'operator.write.crashed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
