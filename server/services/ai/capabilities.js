'use strict';
/**
 * Plan 1020: what the active AI provider can do, and the refusal of what it cannot. The route guard runs before the
 * handler, so a refused request calls no provider and takes nothing from any allowance.
 */
const config = require('./provider-config');
const { adapter } = require('./ai-client');

/** The flags of GET /api/v1/ai/capabilities. */
function aiCapabilities() {
  const { media, tools, imageOutput } = adapter().capabilities;
  return {
    provider: config.provider(),
    images: media.includes('image'),
    pdf: media.includes('pdf'),
    tools,
    audio: media.includes('audio'),
    imageOutput,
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
