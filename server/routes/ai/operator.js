'use strict';
// Plan 1006: POST /api/v1/ai/operator/turn — one turn of the operator assistant. It reads only and stores nothing.
// ai.js requires this file before it sets its own module.exports, so respondFromGeminiFailure, usageOf and
// requestedModel are read with require('../ai') INSIDE the handler, never at the top of this file.
const { Router } = require('express');
const { verifyToken } = require('../../middleware/auth');
const { badRequest } = require('../../middleware/validate');
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit');
const { callGemini } = require('../../services/gemini-client');
const { createApiCaller, defaultBaseUrl } = require('../../services/operator-api');
const { runOperatorTurn } = require('../../services/operator-turn');
const { operatorTurnRequestSchema } = require('../../generated/schemas/ai-operator.schema');

const router = Router();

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
    timeoutMs: 20000,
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
    });
    if (!turn.ok) {
      if (turn.failure.kind === 'empty_answer') return res.status(502).json({ error: 'EMPTY_ANSWER', code: 'ai_error' });
      return respondFromGeminiFailure(res, turn.failure);
    }
    req.log.info({ event: 'operator.turn.ok', steps: turn.steps.length, modelCalls, ms: Date.now() - started });
    return res.json({ reply: turn.reply, steps: turn.steps, model: turn.model });
  } catch (err) {
    req.log.error({ err, event: 'operator.turn.failed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
