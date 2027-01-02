'use strict';
// Plan 1006: POST /api/v1/ai/operator/turn — one turn of the operator assistant. It reads only and stores nothing.
// Plan 1008: POST /api/v1/ai/operator/confirm — writes what the member confirmed; it calls no model.
// Plan 1011: a turn answers a plan of 1 to 20 proposals, and /confirm runs it in order up to the first failure.
// Plan 1012: proposals and steps are rows of the action log, and /undo takes the last step back; it calls no model.
// Plan 1014: the steps of a plan carry their display fields, a turn links to the page of an action that is off, and
// /undo also takes the id of the step the button stands next to.
// Plan 1018: a turn may carry one photo, sent to a vision model in every round; it is never stored or logged.
// Plan 1026: a turn the fallback AI provider answered carries its name, `fallbackProvider`.
// Plan 1056: a turn may name the page's open item; it is read with the member's token and never stored.
// Plan 1058: GET /actions lists the member's recent actions from the log, without values; it calls no model.
// Plan 1059: a turn with an id tells the asking tab each working step over the live channel; it answers answer buttons
// when it asks which item is meant, and a confirm names the field it refused and logs which fields the member changed.
// ai.js requires this file before it sets its own module.exports, so respondFromAiFailure, usageOf and
// requestedModel are read with require('../ai') INSIDE the handler, never at the top of this file.
const { Router } = require('express');
const { verifyToken } = require('../../middleware/auth');
const { badRequest } = require('../../middleware/validate');
const { createRateLimiter, userOrIpKey } = require('../../middleware/rate-limit');
const { callAi } = require('../../services/ai/ai-client');
const { hasAiKey, fallbackProvider } = require('../../services/ai/provider-config');
const { createApiCaller, defaultBaseUrl } = require('../../services/operator-api');
const { createWriteCaller } = require('../../services/operator-write-api');
const { confirmPlan, logHooks } = require('../../services/operator-confirm');
const { confirmUndo, runUndoTool, undoableStepId, neverUndoable } = require('../../services/operator-undo');
const actionLog = require('../../operator/action-log');
const { decoratePlan, recentItem, choicesOf } = require('../../operator/proposal-view');
const { tellTab } = require('../../services/live-bus');
const { turnLinks } = require('../../services/operator-action-tools');
const { runOperatorTurn } = require('../../services/operator-turn');
const { readOpenPage } = require('../../services/operator-lookups');
const { operatorModelTimeoutMs } = require('../../services/operator-model-config');
const { newId } = require('../../utils/id');
const {
  operatorTurnRequestSchema, operatorConfirmRequestSchema, operatorUndoRequestSchema, operatorUndoStepRequestSchema,
} = require('../../generated/schemas/ai-operator.schema');

const router = Router();

/** The HTTP status of each confirm and undo error. */
const CONFIRM_STATUS = Object.freeze({
  invalid: 400, missing_fields: 400, unknown_key: 400, unknown_link: 400, unit_not_convertible: 400,
  forbidden: 403, module_off: 403, action_off: 403, money_forbidden: 403,
  not_found: 404,
  changed_since: 409, already_exists: 409, already_used: 409, in_use: 409, not_restorable: 409, conflict: 409,
  nothing_to_undo: 404, cannot_undo: 409,
  unavailable: 502,
  // Plan 1017: why a send did not happen.
  not_sent: 502, send_failed: 502, no_recipient: 422, too_soon: 429,
  window_closed: 409, do_not_contact: 409, not_live: 409,
  // Plan 1055: the card waited too long.
  expired: 409,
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

/**
 * The one place of the operator assistant that calls the model. No `fallback`: the user picks the next model. `pinned`:
 * the one provider of this turn, so two providers never answer inside one turn (plan 1026).
 */
function askOperatorModel(req, request, { image, pinned } = {}) {
  const { usageOf, requestedModel } = require('../ai');
  return callAi({
    request,
    timeoutMs: operatorModelTimeoutMs(),
    log: req.log,
    eventPrefix: 'operator.turn',
    usage: { ...usageOf(req), feature: 'operator_turn' },
    model: requestedModel(req),
    pinned,
    ...(image && { needsMedia: 'image' }),
  });
}

router.post('/turn', gate, verifyToken, operatorLimiter, async (req, res) => {
  const { respondFromAiFailure } = require('../ai');
  if (!hasAiKey()) {
    return res.status(503).json({ error: 'AI generation is not configured on this server' });
  }
  const parsed = operatorTurnRequestSchema.safeParse(req.body);
  if (!parsed.success) return badRequest(res, 'INVALID_REQUEST');

  const started = Date.now();
  let modelCalls = 0;
  let asked = [];
  const spare = fallbackProvider();
  const askPinned = pinned => request => {
    modelCalls += 1;
    asked = request.messages;
    return askOperatorModel(req, request, { image, pinned });
  };
  const api = createApiCaller({ baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id });
  const { image, lastStepId, page, turnId } = parsed.data;
  // Plan 1059: the tab that asked, and nobody else, hears the working steps of this turn.
  const tabId = typeof req.headers['x-tab-id'] === 'string' ? req.headers['x-tab-id'].slice(0, 64) : '';
  const onStep = turnId && tabId
    ? step => tellTab({
      userId: req.user.userId, businessId: req.user.businessId, tabId, notice: { type: 'operator-step', turnId, step },
    })
    : undefined;
  try {
    // Plan 1055: what the member just saved, from the server's own log; an unknown id adds nothing.
    const saved = lastStepId
      ? await actionLog.stepsOfPlan({ user: req.user, proposalId: lastStepId, log: req.log })
      : [];
    // Plan 1056: the item open on the member's screen, as far as he may read it.
    const openItem = await readOpenPage(page, api);
    const turn = await runOperatorTurn({
      messages: parsed.data.messages,
      image,
      ask: askPinned('main'),
      ...(spare && { askFallback: askPinned('fallback') }),
      api,
      log: req.log,
      user: req.user,
      saved,
      openItem,
      onStep,
    });
    if (!turn.ok) {
      if (turn.failure.kind === 'empty_answer') return res.status(502).json({ error: 'EMPTY_ANSWER', code: 'ai_error' });
      return respondFromAiFailure(res, turn.failure);
    }
    req.log.info({
      event: 'operator.turn.ok', steps: turn.steps.length, modelCalls, hasImage: Boolean(image),
      ms: Date.now() - started,
    });
    const { reply, steps, model, plan, proposal, undo, undoTargetStepId, byFallback } = turn;
    await actionLog.logProposals({
      user: req.user,
      plan,
      undo: undo && { ...undo, targetStepId: undoTargetStepId },
      model,
      requestId: req.id,
      log: req.log,
    });
    const shown = plan && await decoratePlan(plan, { api, user: req.user });
    const links = turnLinks(asked);
    const choices = plan || undo ? [] : choicesOf(asked);
    return res.json({
      reply,
      steps,
      model,
      ...(shown && { plan: shown }),
      ...(proposal && { proposal: shown.steps[0] }),
      ...(undo && { undo }),
      ...(links.length > 0 && { links }),
      ...(choices.length > 0 && { choices }),
      ...(byFallback && { fallbackProvider: spare }),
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
    // Plan 1059: which fields were changed on the card, read before the confirm marks anything.
    const edited = await actionLog.editedFields({ user: req.user, steps: confirmed.steps, log: req.log });
    const result = await confirmPlan({
      plan: confirmed,
      ...logHooks({ user: req.user, planId: confirmed.planId, requestId: req.id, log: req.log }),
      api: createApiCaller(caller),
      writeApi: createWriteCaller(caller),
      user: req.user,
      log: req.log,
    });
    // Names only, never a value: how often a card was wrong.
    const savedIds = new Set((result.ok ? result.steps : result.done).map(step => step.id));
    for (const { id, action, fields } of edited.filter(one => savedIds.has(one.id))) {
      req.log.info({ event: 'operator.card.edited', id, action, fields });
    }
    if (!result.ok) {
      const { error, failedStep, done, field } = result;
      return res.status(CONFIRM_STATUS[error]).json({ error, failedStep, done, ...(field && { field }) });
    }
    return res.json(result);
  } catch (err) {
    req.log.error({ err, event: 'operator.write.crashed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

/**
 * The undo card of the step the button stands next to, made and stored now, as `undo_last` makes it: the press is the
 * confirm. Only the member's newest step can be taken back, so any other step answers `nothing_to_undo`.
 * @returns `{ proposal }` or `{ error }`.
 */
async function cardOfStep(stepId, { api, user, log, requestId }) {
  const { proposal, targetStepId, error } = await runUndoTool('undo_last', {}, { api, user, log });
  if (error) return { error };
  const step = await actionLog.stepById({ user, id: targetStepId, log });
  if (step?.unavailable) return { error: 'unavailable' };
  if (step?.proposalId !== stepId) return { error: 'nothing_to_undo' };
  await actionLog.logProposals({ user, undo: { ...proposal, targetStepId }, requestId, log });
  return { proposal };
}

router.post('/undo', gate, verifyToken, operatorLimiter, async (req, res) => {
  const byStep = operatorUndoStepRequestSchema.safeParse(req.body);
  const parsed = byStep.success ? byStep : operatorUndoRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid' });

  const caller = { baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id };
  try {
    const api = createApiCaller(caller);
    const card = byStep.success
      ? await cardOfStep(byStep.data.stepId, { api, user: req.user, log: req.log, requestId: req.id })
      : { proposal: parsed.data.proposal };
    if (card.error) return res.status(CONFIRM_STATUS[card.error]).json({ error: card.error });
    const result = await confirmUndo({
      proposal: card.proposal,
      api,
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

router.get('/actions', gate, verifyToken, operatorLimiter, async (req, res) => {
  try {
    const steps = await actionLog.recentActions({ user: req.user, log: req.log });
    if (steps.unavailable) return res.status(503).json({ error: 'unavailable' });
    const [newest] = steps;
    // Only the newest row carries the undo, and only when `/undo` would take that very step back.
    const api = createApiCaller({ baseUrl: defaultBaseUrl(), authorization: req.headers.authorization, requestId: req.id });
    const undoable = newest && newest.undoneAt === undefined
      ? await undoableStepId({ api, user: req.user, log: req.log })
      : null;
    const items = steps.map((step, index) => recentItem(step, {
      canUndo: index === 0 && step._id === undoable,
      noUndo: neverUndoable(step),
    }));
    return res.json({ items });
  } catch (err) {
    req.log.error({ err, event: 'operator.recent.crashed' });
    return res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
