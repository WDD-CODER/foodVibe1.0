# Plan 1019 — One neutral AI layer with a single key, and Gemini moved onto it

Status: done
Depends-on: 1018
Snapshot: a19b2d80e929c5264ed4a98c6f03c3df07bd6ad3

## Problem Statement
The app is tied to Google Gemini: every AI route builds Google's request shape, reads `GEMINI_API_KEY` itself and calls a client that only knows Google. Changing the AI provider means changing code in many places. The owner wants to plug in a provider's key and have the whole app use it.

## Goals & Success Criteria
**Primary:** provider, key and models are three settings (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODELS`); no route, service or script outside `server/services/ai/` knows a provider's request or response shape; with Gemini the app behaves as before, with no change to the server's environment.

- [auto] `pnpm run test:server` → exit 0.
- [auto] `pnpm run test:ci` → exit 0.
- [auto] `server/test/ai-provider-config.test.js`: with only `GEMINI_API_KEY` set, the provider is `gemini` and its key is that value; `AI_API_KEY` wins over `GEMINI_API_KEY`; `AI_MODELS` wins over `GEMINI_MODELS`; an unknown `AI_PROVIDER` makes `hasAiKey()` false and logs one `error` line with event `ai.provider.unknown` and no key.
- [auto] `server/test/ai-neutral-gemini.test.js`: a neutral request with system text, text, image, PDF, audio, a tool call, a tool result and JSON output turns into the Gemini request body; a Gemini answer (text, function call with `thoughtSignature`, picture, usage numbers) turns into the neutral answer, and the signature comes back on the next request.
- [auto] `node scripts/ai-provider-boundary.mjs` → exit 0: no file under `server/routes/`, `server/utils/` or `server/services/` outside `server/services/ai/` contains `generateContent`, `system_instruction`, `systemInstruction`, `inlineData`, `usageMetadata` or `GEMINI_API_KEY`.
- [human] create menu from AI · ask for an event tomorrow · the event gets tomorrow's real date
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] The app, owner account, recipe builder → create a recipe from a short Hebrew sentence with AI · a recipe draft appears as before.
- [human] The app, any voice-note field · record a short Hebrew sentence · its text appears as before.

## Execution Mode
- Parallel: no
- Concurrent plans: none — it touches every AI route
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/**
server/routes/ai.js
server/routes/ai/**
server/routes/admin.js
server/utils/**
server/constants/**
server/scripts/**
server/test/**
server/eval/**
server/.env.example
server/breadcrumbs.md
render.yaml
scripts/ai-provider-boundary.mjs
scripts/operator-sim/**
package.json
AGENTS.md
README.md
docs/brain/invariants.md
docs/brain/decisions/**
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
server/operator/proposal-view.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: changes — ADR docs/brain/decisions/0039-ai-calls-through-the-server-any-provider.md — Arch-approved: Human 2026-12-25
- INV-1: preserves — no stored data moves between businesses; keys and usage rows stay as they are.
- INV-2: preserves — no permission, role or business-scope check changes.
- INV-4: preserves — stored writes and their validation are unchanged.
- INV-7: preserves — the table engine is untouched; only the model call around the front desk changes shape.

## Reuse Check

- neutral AI layer (`server/services/ai/`) — family: none — rung: 4 — why: there is no provider-independent AI code today; `gemini-client.js` is Google-only — uses: none (server only)
- provider-config (`server/services/ai/provider-config.js`) — family: ai-neutral — rung: 4 — why: the settings were read in each route — uses: none (server only)
- gemini (`server/services/ai/adapters/gemini.js`) — family: ai-neutral — rung: 4 — why: Google's shape needs one home outside the neutral layer — uses: none (server only)
- gemini-probe (`server/services/ai/adapters/gemini-probe.js`) — family: ai-neutral — rung: 4 — why: the `--probe-models` code of `ai-eval-recipes.js`, moved because it speaks Google's shape — uses: gemini

## Adopt Check
- neutral multi-provider AI client — candidate: ai — considered: ai, @langchain/core — verdict: build — license: none — why: the app's own quota chain, caps, allowance and usage ledger wrap every call, and the three API styles are plain HTTP; a library would add a dependency without replacing those.

## Defaults

- ai-knows-now — applies — how: every request that carries the Israel date line today keeps it; the move to the neutral shape changes no prompt text.
- loading-and-error-states — exception — why: no screen changes.
- one-breakpoint-set — exception — why: no styles change.
- show-source-file — exception — why: no file handling changes.

## User Stories
- As the owner, I want to change the AI provider with a setting, so that I am not tied to one company.

## Functional Requirements

### Must Have (P0)
- [x] One place reads the provider, key and models.
- [x] Routes and services speak only the neutral shape.
- [x] Gemini keeps its model chain, daily quotas, fallback, caps, allowance and ledger.

## UI/UX Notes
- Page recipe: none — no screen: server-only plan.

## Atomic Sub-tasks

- [x] A1: One place holds which AI provider is used, its key and its models — new `provider-config.js` exporting `provider()`, `keyFor(businessId)`, `hasAiKey()`, `configuredModels()`; `AI_API_KEY` falls back to `GEMINI_API_KEY` and `AI_MODELS` to `GEMINI_MODELS` only when the provider is `gemini`; `services/ai-key.js` re-exports it — server/services/ai/provider-config.js, server/services/ai-key.js
- [x] A2: A neutral request and answer format replaces Google's shape, with a Google translator — request `{ system, messages: [{ role: 'user'|'assistant', parts: [{ type: 'text'|'image'|'pdf'|'audio'|'tool_call'|'tool_result', … }] }], json, temperature, maxOutputTokens, tools: [{ name, description, parameters }], toolChoice, imageOutput }`; answer `{ text, toolCalls: [{ id, name, args, providerData }], image, usage: { inputTokens, outputTokens, totalTokens } }`; `providerData` is opaque and sent back unchanged (Gemini `thoughtSignature`); adapter exports `buildRequest`, `parseResponse`, `classifyError`, `models`, `capabilities` — server/services/ai/adapters/gemini.js, server/services/ai/neutral.js
- [x] A3: The one AI caller works through the chosen adapter and keeps every limit it has — move the chain, quota, fallback, cap and allowance code of `gemini-client.js` to `ai-client.js` as `callAi`; keep the result kinds, rename `gemini_error` to `provider_error` in code (the HTTP error codes the browser sees stay the same); the `GEMINI_BASE_URL` development override of plan 1010 stays inside the Gemini adapter; `gemini-client.js` is removed — server/services/ai/ai-client.js
- [x] A4: Every AI feature asks for what it needs in the neutral shape, with no Google words — convert each call in routes and services (including the operator assistant's tool calls) and replace every `GEMINI_API_KEY` guard with `hasAiKey()`; prompt texts do not change — server/routes/ai.js, server/routes/ai/**, server/utils/**, server/services/**
- [x] A5: Usage and cost are recorded from the neutral numbers, and an unpriced model shows cost as unknown — ledger rows keep their field names; a model with no entry in `ai-prices.js` records tokens with no cost — server/services/ai-usage.js, server/constants/ai-prices.js
- [x] A6: The evaluation scripts use the same key and caller as the app — server/scripts/ai-eval-recipes.js, server/scripts/ai-eval-frontdesk.js, server/scripts/menu-background-trial.js, scripts/operator-sim/**
- [x] A7: Tests cover the settings, the translator and the boundary, and the old tests follow the new names — new `server/test/ai-provider-config.test.js` and `server/test/ai-neutral-gemini.test.js`; new script that fails on provider words outside `server/services/ai/` — server/test/**, scripts/ai-provider-boundary.mjs
- [x] A8: The written rules say any AI provider, and the settings are documented — ADR 0039 superseding the wording of INV-6; INV-6 rule becomes "every AI call, to any provider, goes through the server (`server/routes/ai.js` and `server/routes/ai/`); the browser never holds an AI key"; same wording in AGENTS.md; `AI_PROVIDER`, `AI_API_KEY`, `AI_MODELS` in the example env file and render.yaml (`sync: false` for the key); folder map — docs/brain/decisions/0039-ai-calls-through-the-server-any-provider.md, docs/brain/invariants.md, AGENTS.md, server/.env.example, render.yaml, server/breadcrumbs.md

## Technical Considerations
- Dependencies: every AI route; the operator assistant (plans 1006–1018) must be merged first.
- New files needed: `server/services/ai/**`, `scripts/ai-provider-boundary.mjs`, ADR 0039.
- Model changes: none stored.
- Backend / API: no endpoint changes.
- Auth and validation: unchanged.
- Security surface: the key is read from the environment only and never logged; `scripts/pre-commit-secret-scan.mjs` and CI security stay the gates.
- Data / migration: none; the `GEMINI_USAGE` collection keeps its name.
- Project checks: log-query item above; folder maps in scope.

## Out of Scope
The Claude and OpenAI-compatible adapters; any screen change; renaming stored collections or the browser's `gemini.service.ts`.

## Critical Questions
- none

## Execution Notes
- Human 2026-12-25: `approve neutral design, approve arch change INV-6`.
- Drift: `scope-check --drift` reports drift (plans 1007–1025 merged since the snapshot); the plan has no Step 0, so the code as it is now was converted.
- Tests, one file at a time: 59 server files that touch AI (`ai-*`, `frontdesk-*`, `operator-*`, `gemini-fallback`, `invariants` and others) → 0 failed; before them `menu-design-*`, `assistant-engine-settings` and `operator-*` turn tests; `ai-usage.test.js` 32 passed, `ai-provider-config.test.js` 6 passed, `ai-neutral-gemini.test.js` 9 passed.
- `node scripts/ai-provider-boundary.mjs` → exit 0, `ai-provider-boundary: ok (156 files)`.
- `test:server` and `test:ci` whole are left to the gate.
- `gemini-client.test.js` is now `ai-client.test.js`, `gemini-client-image-off.test.js` is `ai-client-image-off.test.js`.
- No live model was called: the `[human]` items are open.
- Kept on purpose: the `gemini_error` reason inside stored front desk runs (the run page reads it), the error texts and `geminiStatus` / `geminiMessage` of the HTTP answers, the `*.gemini_call` / `*.gemini_failed` log events.
- An unknown `AI_PROVIDER` answers 503 `not_configured` and calls nobody.
- `--probe-models` of `ai-eval-recipes.js` moved to `server/services/ai/adapters/gemini-probe.js`.
- A4 finished after ask 1019-1 (`approved: server/operator/proposal-view.js`): `linksOf` reads `tool_call` and `tool_result` parts.
  Rerun one file at a time: 36 server test files (`operator-*` turn, route and tool tests, `ai-client`, `ai-usage`, `frontdesk-turn`, `invariants`, `menu-design-from-*` and others) → 0 failed;
  `operator-proposal-view.test.js` 6 passed, `operator-photo.test.js` 10 passed.
- Fix round 1: every server test file this branch changed was run with vitest, one file at a time: 56 files, 0 failed. The branch changes no file under src/, so no browser spec changed. The whole suites test:server and test:ci were not run here (the shell hook refuses them; the gate runs them).

- Closed 2026-12-29: the Human answered the three cards with done; merged to main in #828 (9a7a4a34).
