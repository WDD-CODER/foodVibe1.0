'use strict';
/**
 * Plan 1020: what the active AI provider can do, and the refusal of what it cannot. Plan 1026: with a fallback provider,
 * what either of them can do. The route guard runs before the
 * handler, so a refused request calls no provider and takes nothing from any allowance.
 */
const config = require('./provider-config');
const { adapter } = require('./ai-client');

/** The flags of GET /api/v1/ai/capabilities. */
function aiCapabilities() {
  const all = config.providersInUse().map(name => adapter(name).capabilities);
  const takes = medium => all.some(({ media }) => media.includes(medium));
  return {
    provider: config.provider(),
    images: takes('image'),
    pdf: takes('pdf'),
    tools: all.some(({ tools }) => tools),
    audio: takes('audio'),
    imageOutput: all.some(({ imageOutput }) => imageOutput),
  };
}

/** Express middleware: 422 `AI_FEATURE_UNSUPPORTED` when the provider lacks the capability `name`. */
function requireAiCapability(name) {
  return (req, res, next) => {
    if (aiCapabilities()[name] === true) return next();
    req.log?.info({ event: 'ai.feature.unsupported', capability: name });
    return res.status(422).json({ error: 'AI_FEATURE_UNSUPPORTED', code: 'AI_FEATURE_UNSUPPORTED' });
  };
}

module.exports = { aiCapabilities, requireAiCapability };
