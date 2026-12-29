'use strict';
/**
 * USD per 1M tokens, Standard paid tier (text/image/video input; output includes thinking tokens).
 * The free tier is still estimated at these prices: that is the number pricing needs (plan 566).
 * A model with no entry here has an unknown cost: its ledger rows hold tokens and no `estCostUsd` (plan 1019).
 */
const PRICES_AS_OF = '2026-11-10';
const PRICES_SOURCE = 'https://ai.google.dev/gemini-api/docs/pricing';

const AI_PRICES = Object.freeze({
  'gemini-3.1-flash-lite': { inputPerMTok: 0.25, outputPerMTok: 1.5 },
  'gemini-3.5-flash-lite': { inputPerMTok: 0.3, outputPerMTok: 2.5 },
  'gemini-3.6-flash': { inputPerMTok: 1.5, outputPerMTok: 7.5 },
  'gemini-3.8-flash': { inputPerMTok: 0.375, outputPerMTok: 1.875 },
  'gemini-3-flash-preview': { inputPerMTok: 0.5, outputPerMTok: 3.0 },
  // Plan 773, read on 2026-11-28; paid only. A picture answer is billed as output tokens at $30 per 1M: one 1K picture
  // is 1,120 tokens = $0.0336. The model's text and thinking output costs less ($1.50), so the estimate errs high.
  'gemini-3.1-flash-lite-image': { inputPerMTok: 0.25, outputPerMTok: 30 },
  // Plan 1020, read on 2026-12-29 from https://platform.claude.com/docs/en/about-claude/pricing (base input / output).
  // claude-haiku-5-5: the price of a prompt up to 100,000 tokens; a longer one costs five times this.
  'claude-haiku-5-5': { inputPerMTok: 0.1, outputPerMTok: 0.5 },
  'claude-sonnet-5-6': { inputPerMTok: 2, outputPerMTok: 10 },
});

module.exports = { AI_PRICES, PRICES_AS_OF, PRICES_SOURCE };
