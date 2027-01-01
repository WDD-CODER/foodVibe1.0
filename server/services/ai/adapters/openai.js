'use strict';
/**
 * Plan 1021: the place of a provider that speaks OpenAI's API (OpenAI, OpenRouter, Groq, Mistral, DeepSeek, a local
 * Ollama). A placeholder: it has no models and no capabilities, and `ai-client.js` answers `provider_not_ready` before
 * any of its functions is reached (`provider-config.js` PLACEHOLDERS). It sends nothing and reads no key.
 *
 * What the full adapter needs:
 * - Address: `POST <AI_BASE_URL>/chat/completions`; only https, or http to localhost (a local model).
 * - Models: `AI_MODELS` is the whole list (there is no fixed catalog), and `AI_CAPABILITIES` says what they can do
 *   (`image`, `pdf`, `audio`, `tools`, `json`, `imageOutput`), because one address may serve any model.
 * - Request: the system text as a `system` message; pictures as `image_url` parts with a data URL; tools as
 *   `{ type: 'function', function: { name, description, parameters } }`; a tool's answer as a `tool` message with the
 *   `tool_call_id` it answers, one message for each; JSON answers with `response_format`.
 * - Answer: `choices[0].message` (`content`, `tool_calls`, whose arguments are a JSON text) and `usage`.
 * - Errors: 401 is a wrong key, 429 a rate limit or no credit left (`insufficient_quota`), 5xx the provider is down.
 */

/** The settings the full adapter will read. */
const SETTINGS = Object.freeze(['AI_BASE_URL', 'AI_API_KEY', 'AI_MODELS', 'AI_CAPABILITIES']);

const NONE = Object.freeze([]);

const models = Object.freeze({
  /** No model name is known to be this provider's. */
  namePattern: /(?!)/,
  catalog: NONE,
  dailyBudgets: Object.freeze({}),
  imageOutput: NONE,
  takes: () => false,
});

const capabilities = Object.freeze({
  media: NONE,
  tools: false,
  json: false,
  imageOutput: false,
  quotaTimeZone: 'UTC',
});

function notReady() {
  throw new Error('the openai adapter is a placeholder');
}

/** Test-only: the adapter holds no state. */
function resetForTests() {}

module.exports = {
  SETTINGS,
  buildRequest: notReady,
  parseResponse: notReady,
  classifyError: notReady,
  models,
  capabilities,
  scriptedResponse: notReady,
  resetForTests,
};
