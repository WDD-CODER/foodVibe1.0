'use strict';
/** Plan 1010: the settings of the operator assistant's model call. */
const DEFAULT_TIMEOUT_MS = 20000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 600000;

/**
 * How long one model call of the assistant may take. OPERATOR_MODEL_TIMEOUT_MS (a whole number, 1000 to 600000)
 * raises it for a slow local stand-in; production always uses the default.
 */
function operatorModelTimeoutMs(env = process.env) {
  const value = String(env.OPERATOR_MODEL_TIMEOUT_MS ?? '');
  if (env.NODE_ENV === 'production' || !/^\d+$/.test(value)) return DEFAULT_TIMEOUT_MS;
  const ms = Number(value);
  return ms >= MIN_TIMEOUT_MS && ms <= MAX_TIMEOUT_MS ? ms : DEFAULT_TIMEOUT_MS;
}

module.exports = { operatorModelTimeoutMs };
