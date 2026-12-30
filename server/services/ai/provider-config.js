'use strict';
/**
 * Plan 1019: the one place that reads which AI provider the server uses, its key and its models: `AI_PROVIDER`
 * (default `gemini`), `AI_API_KEY` and `AI_MODELS`. The older names `GEMINI_API_KEY` and `GEMINI_MODELS` still count,
 * for the `gemini` provider only. Plan 1026: a second provider, the fallback, has `AI_FALLBACK_PROVIDER`,
 * `AI_FALLBACK_API_KEY` and `AI_FALLBACK_MODELS`, with the same older names for `gemini`. Read at every call, so a changed setting needs no code change. No value of these
 * settings is ever logged.
 */
const { logger } = require('../../logger');

/** Every provider that has an adapter in `adapters/`. */
const PROVIDERS = Object.freeze(['gemini', 'claude', 'openai']);
/** Plan 1021: providers whose adapter is only a placeholder. They count as having no key and are never called. */
const PLACEHOLDERS = Object.freeze(['openai']);
const DEFAULT_PROVIDER = 'gemini';

/** The refused AI_PROVIDER value that was already logged, so one bad setting is one log line. */
let loggedUnknown = null;
/** True once a call to a placeholder provider was logged: one line, not one for each call. */
let loggedNotReady = false;
/** Why AI_FALLBACK_PROVIDER was ignored, when that was already logged. */
let loggedFallback = null;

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

/** The name of the provider in use when it is only a placeholder (logged once), else null. */
function notReadyProvider(name = provider()) {
  if (!PLACEHOLDERS.includes(name)) return null;
  if (!loggedNotReady) {
    loggedNotReady = true;
    logger.warn({ event: 'ai.provider.not_ready', provider: name });
  }
  return name;
}

/** A setting of the provider `owner`, else its older Gemini name when that provider is Gemini, else ''. */
function setting(name, geminiName, owner) {
  if (!owner) return '';
  const value = (process.env[name] ?? '').trim();
  if (value) return value;
  return owner === 'gemini' ? (process.env[geminiName] ?? '') : '';
}

const fallbackKey = name => setting('AI_FALLBACK_API_KEY', 'GEMINI_API_KEY', name);

/** Why the fallback setting cannot be used, or null. */
function fallbackProblem(name, main) {
  if (!PROVIDERS.includes(name)) return 'unknown';
  if (PLACEHOLDERS.includes(name)) return 'placeholder';
  if (name === main) return 'same_as_main';
  return fallbackKey(name) === '' ? 'no_key' : null;
}

/**
 * Plan 1026: the provider that answers when the main one cannot, or null: none is set, it cannot be used (logged once,
 * without the value), or the main setting itself is unknown, which turns AI off.
 */
function fallbackProvider() {
  const name = (process.env.AI_FALLBACK_PROVIDER ?? '').trim().toLowerCase();
  const main = name ? provider() : null;
  if (!main) return null;
  const reason = fallbackProblem(name, main);
  if (!reason) return name;
  if (loggedFallback !== reason) {
    loggedFallback = reason;
    logger.error({ event: 'ai.fallback.ignored', reason, known: [...PROVIDERS] });
  }
  return null;
}

/**
 * Plan 679 (C-AIKEY): the model key of a business. Every business uses the server's key; a key of its own would be
 * read here later. The argument is accepted and unused (D5). `name`: the main provider or the fallback.
 */
function keyFor(_businessId, name = provider()) {
  if (PLACEHOLDERS.includes(name)) return '';
  return name === provider() ? setting('AI_API_KEY', 'GEMINI_API_KEY', name) : fallbackKey(name);
}

/** True when the server can call an AI provider at all. */
function hasAiKey(businessId) {
  return keyFor(businessId) !== '' || fallbackProvider() !== null;
}

/** The providers a request may reach, the main one first. A main provider with no key is left out when there is a fallback. */
function providersInUse() {
  const main = provider() ?? DEFAULT_PROVIDER;
  const spare = fallbackProvider();
  if (!spare) return [main];
  return keyFor(undefined, main) === '' ? [spare] : [main, spare];
}

/** The model names of the provider's setting (comma list) in its order; empty when it is unset. */
function configuredModels(name = provider()) {
  const list = name === provider()
    ? setting('AI_MODELS', 'GEMINI_MODELS', name)
    : setting('AI_FALLBACK_MODELS', 'GEMINI_MODELS', name);
  return list.split(',').map(name => name.trim()).filter(Boolean);
}

/** Test-only: the next unknown provider is logged again. */
function resetForTests() {
  loggedUnknown = null;
  loggedNotReady = false;
  loggedFallback = null;
}

module.exports = {
  PROVIDERS, DEFAULT_PROVIDER, provider, notReadyProvider, fallbackProvider, providersInUse, keyFor, hasAiKey,
  configuredModels, resetForTests,
};
