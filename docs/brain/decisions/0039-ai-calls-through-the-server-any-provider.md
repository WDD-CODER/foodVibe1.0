---
status: accepted
date: 2026-12-27
review-by: 2027-06-27
supersedes: the wording of INV-6 ("every Gemini call goes through `server/routes/ai.js`")
---

# 0039. AI calls go through the server, to any provider

## Context

INV-6 named one company: every Gemini call goes through the server. The code followed it: each AI route built Google's
request body, read `GEMINI_API_KEY` itself and called a client that only knew Google. Changing the provider meant
changing every AI feature. The owner wants to plug in a provider's key and have the whole app use it.

Source: Dandan's `approve neutral design, approve arch change INV-6`, 2026-12-25 (plan 1019).

## Decision

Every AI call, to any provider, goes through the server (`server/routes/ai.js` and `server/routes/ai/`). The browser
never holds an AI key.

- Three settings choose the provider: `AI_PROVIDER` (default `gemini`), `AI_API_KEY`, `AI_MODELS`. Only
  `server/services/ai/provider-config.js` reads them. For `gemini` the older `GEMINI_API_KEY` and `GEMINI_MODELS` still
  count, so the live server needs no change. An unknown provider turns AI off: no call is made.
- A second provider is optional: `AI_FALLBACK_PROVIDER`, `AI_FALLBACK_API_KEY`, `AI_FALLBACK_MODELS` (plan 1026). It answers
  what the main provider cannot do, and answers once when the main one is unreachable, too slow, over its own limit,
  failing (5xx) or refusing the server's key or credit. Never after a bad request, a refusal of the content or the
  business's own cap. An operator turn moves whole: two providers never answer inside one turn. The capabilities the
  browser gets are what either of them can do.
- Routes and services speak the neutral request and answer of `server/services/ai/neutral.js`.
- One caller, `callAi` in `server/services/ai/ai-client.js`, keeps the model chain, quotas, retries, fallback, caps,
  allowance and ledger for every provider.
- An adapter in `server/services/ai/adapters/` is the only place that knows a provider's request, answer, errors and
  models. What a provider needs back with a tool call travels as opaque `providerData`.
- `scripts/ai-provider-boundary.mjs` fails when a Gemini word appears in a route, util or service outside
  `server/services/ai/`.

Rejected: a multi-provider library (`ai`, `@langchain/core`). The app's own quota chain, caps, allowance and ledger wrap
every call, and each provider's API is plain HTTP; a library would add a dependency and replace none of that.

## Consequences

- A new provider is one adapter file, one line in `PROVIDERS` and `ADAPTERS`, its prices in `ai-prices.js`, and its own
  words in the boundary script.
- A model with no price is recorded with its tokens and no cost: unknown, not free.
- Stored names stay: the `GEMINI_USAGE` and `GEMINI_SHOTS` collections, the `gemini_error` reason inside stored
  assistant runs, and the error bodies the browser reads.

## Review

When the second adapter is built, check that no feature had to change for it.
