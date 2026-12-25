'use strict';
/** Plan 1010: the operator assistant's model settings that a developer may change outside production. */

const DEFAULT_TIMEOUT_MS = 20000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 600000;

/** 20000, or OPERATOR_MODEL_TIMEOUT_MS (a whole number from 1000 to 600000) when not in production. */
function operatorModelTimeoutMs(env = process.env) {
  if (env.NODE_ENV === 'production') return DEFAULT_TIMEOUT_MS;
  const raw = String(env.OPERATOR_MODEL_TIMEOUT_MS ?? '').trim();
  if (!/^\d+$/.test(raw)) return DEFAULT_TIMEOUT_MS;
  const value = Number(raw);
  return value >= MIN_TIMEOUT_MS && value <= MAX_TIMEOUT_MS ? value : DEFAULT_TIMEOUT_MS;
}

module.exports = { operatorModelTimeoutMs };
