'use strict';
/**
 * Plan 1019: the one place that reads which AI provider the server uses, its key and its models: `AI_PROVIDER`
 * (default `gemini`), `AI_API_KEY` and `AI_MODELS`. The older names `GEMINI_API_KEY` and `GEMINI_MODELS` still count,
 * for the `gemini` provider only. Read at every call, so a changed setting needs no code change. No value of these
 * settings is ever logged.
 */
const { logger } = require('../../logger');

/** Every provider that has an adapter in `adapters/`. */
const PROVIDERS = Object.freeze(['gemini', 'claude']);
const DEFAULT_PROVIDER = 'gemini';

/** The refused AI_PROVIDER value that was already logged, so one bad setting is one log line. */
let loggedUnknown = null;

/** The provider's name, or null when AI_PROVIDER names one the server does not know. */
function provider() {
  const name = (process.env.AI_PROVIDER ?? '').trim().toLowerCase() || DEFAULT_PROVIDER;
  if (PROVIDERS.includes(name)) return name;
  if (loggedUnknown !== name) {
    loggedUnknown = name;
    // The value itself stays out of the log: a key pasted into the wrong setting would land there.
    logger.error({ event: 'ai.provider.unknown', known: [...PROVIDERS] });
  }
  return null;
}

/** A neutral setting, else its older Gemini name when the provider is Gemini, else ''. */
function setting(name, geminiName) {
  const active = provider();
  if (!active) return '';
  const value = (process.env[name] ?? '').trim();
  if (value) return value;
  return active === 'gemini' ? (process.env[geminiName] ?? '') : '';
}

/**
 * Plan 679 (C-AIKEY): the model key of a business. Every business uses the server's key; a key of its own would be
 * read here later. The argument is accepted and unused (D5).
 */
function keyFor(_businessId) {
  return setting('AI_API_KEY', 'GEMINI_API_KEY');
}

/** True when the server can call an AI provider at all. */
function hasAiKey(businessId) {
  return keyFor(businessId) !== '';
}

/** The model names of the setting (comma list) in its order; empty when it is unset. */
function configuredModels() {
  return setting('AI_MODELS', 'GEMINI_MODELS').split(',').map(name => name.trim()).filter(Boolean);
}

/** Test-only: the next unknown provider is logged again. */
function resetForTests() {
  loggedUnknown = null;
}

module.exports = { PROVIDERS, DEFAULT_PROVIDER, provider, keyFor, hasAiKey, configuredModels, resetForTests };
