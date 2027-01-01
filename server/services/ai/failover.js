'use strict';
/** Plan 1026: which results of `callAi` send the request on to the fallback provider. Pure. */

/** The provider refused the server's own account: a wrong key, no credit, no access. */
const ACCOUNT_STATUSES = new Set([401, 402, 403]);

/** The main provider cannot serve this at all (no such feature, no key): no request was sent to it. */
const isUnserved = ({ kind }) => kind === 'unsupported' || kind === 'provider_not_ready';

/** The main provider is down for us: unreachable, too slow, its own limit or quota, a server error, our account refused. */
function isDown({ kind, status }) {
  if (kind === 'network' || kind === 'timeout' || kind === 'all_exhausted') return true;
  return kind === 'provider_error' && (status === 429 || status >= 500 || ACCOUNT_STATUSES.has(status));
}

/**
 * Never on a bad request, a refusal of the content, a removed model, the business's monthly cap or a member's allowance.
 * `model_exhausted` names another model of the main provider, so its chain is not used up yet.
 */
const mayFallBack = result => isUnserved(result) || isDown(result);

module.exports = { isUnserved, mayFallBack };
