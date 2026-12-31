# Plan 1026 — A second AI provider answers when the main one cannot do a feature or is down

Status: done
Depends-on: 1020
Snapshot: 51c5a4925630eada6717f6e971c8c7314f839d52

## Problem Statement
Plans 1019–1020 make the AI provider a setting (`AI_PROVIDER`, `AI_API_KEY`, `AI_MODELS`) and blur a button the provider cannot serve (for example voice notes with Claude). The Human (2026-12-27) wants a business to set two providers — for example Claude as the main one and Gemini as the fallback — so that:
1. A feature the main provider cannot do goes to the fallback instead of being blurred.
2. When the main provider is down (an error, a timeout, its own rate limit or quota), the fallback answers instead of "busy".

The Human chose `fallback on both`. Plan 1020 lists "using a second provider for the missing features" as out of scope; this plan adds it.

## Goals & Success Criteria
**Primary:** with a fallback set, no button is blurred for a feature either provider can do, and a failing main provider is answered by the fallback; with no fallback set, nothing changes.

- [x] [auto] `server/test/ai-fallback.test.js` "a missing feature goes to the fallback": main adapter without `audio`, fallback with it · a call that needs audio is sent to the fallback only and the answer carries `provider: 'gemini'`.
- [x] [auto] `server/test/ai-fallback.test.js` "a failing main provider is answered by the fallback": the main fake answers 500, then a timeout, then its own 429 · each call is answered by the fallback, once, with no second retry loop.
- [x] [auto] `server/test/ai-fallback.test.js` "what is never retried elsewhere": a bad request (400), a content refusal, and the business's own monthly AI cap are answered as today and the fallback is not called.
- [x] [auto] `server/test/ai-fallback.test.js` "no fallback set changes nothing": with no fallback setting every existing result kind is the same as before.
- [x] [auto] `server/test/ai-fallback.test.js` "the capabilities are the union": `GET /api/v1/ai/capabilities` with Claude main and Gemini fallback answers `audio: true`; a feature neither can do stays false.
- [x] [auto] `server/test/ai-fallback.test.js` "an assistant turn moves whole": the main provider fails after one tool round of an operator turn · the turn starts again from the member's message on the fallback, no tool answer of the first provider is sent to the second, and nothing is written.
- [x] [auto] `server/test/ai-fallback.test.js` "each call is counted once, under the provider that answered": the usage ledger holds one row per answered call with its `provider`, and the monthly cap counts both providers together.
- [x] [auto] `pnpm run test:server` → exit 0.
- [x] [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [x] [auto] `pnpm run build` → exit 0.
- [x] [human] Slot with `AI_PROVIDER=claude`, `AI_API_KEY` and `AI_FALLBACK_PROVIDER=gemini` set by Dandan · a page with the voice-note button · the button is not blurred and a short Hebrew voice note is understood. — accepted unchecked by the Human, 2026-12-31 ("skip 12 13")
- [x] [human] Same slot, the assistant widget, with a wrong `AI_API_KEY` set on purpose · ask "כמה ספקים יש לי?" · it answers, with a small note under the answer that Gemini answered. — accepted unchecked by the Human, 2026-12-31 ("skip 12 13")

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/ai/**
server/services/ai-key.js
server/services/ai-usage.js
server/services/operator-turn.js
server/routes/ai.js
server/routes/ai/**
server/test/ai-fallback.test.js
server/test/ai-provider-config.test.js
server/test/ai-capabilities.test.js
server/test/operator-turn.test.js
server/.env.example
server/breadcrumbs.md
render.yaml
src/app/core/components/operator-widget/**
src/app/core/services/operator-chat.service.ts
src/app/core/services/operator-chat.service.spec.ts
public/assets/data/dictionary.json
docs/brain/decisions/0039-ai-calls-through-the-server-any-provider.md
docs/workflow-kit/manifest.json
src/app/core/components/hero-fab/hero-fab.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

If a Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — both providers are called by the server only, through the one caller of plan 1019; the browser gets capability flags and the answering provider's name, never a key.
- INV-2: preserves — no scoped query is added or changed; the ledger row gains one field.

## Reuse Check

- fallback provider choice (`failover`, `server/services/ai/failover.js`) — family: ai-neutral — rung: 2 — why: the family's one caller, set up with a second provider by its settings; no second caller — uses: none (server)
- "answered by" note in the widget — family: operator-assistant — rung: 2 — why: one text line in the widget's existing small-text class — uses: .op-step__note

## Adopt Check

- none — why: no new dependency.

## Defaults

- ai-knows-now — applies — how: prompts are unchanged; both providers get the same date block.
- disabled-explains-why — applies — how: a button is blurred with its reason only when neither provider can serve it.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Symbols from plans 1019–1020: `provider-config.js` (`provider()`, `keyFor()`, `hasAiKey()`), `callAi` in `server/services/ai/ai-client.js`, the adapters' capability flags, `GET /api/v1/ai/capabilities`, `requireAiCapability`.

## User Stories
- As an owner with Claude as my AI and Gemini as a backup, I want voice notes to work and the assistant to keep answering when Claude is down.

## Functional Requirements

### Must Have (P0)
- [x] Settings: `AI_FALLBACK_PROVIDER` and `AI_FALLBACK_API_KEY`; when the fallback is `gemini` and `AI_FALLBACK_API_KEY` is empty, `GEMINI_API_KEY` counts; optional `AI_FALLBACK_MODELS`. No fallback setting → behaviour exactly as plans 1019–1020.
- [x] A call that needs a feature the main provider lacks goes to the fallback when the fallback has it; when neither has it, the server refuses as plan 1020 does and the button stays blurred.
- [x] When the main provider fails with a server error, a timeout, its own rate limit or its own quota, the same call is sent once to the fallback. Never on a bad request, a content refusal or the business's own monthly AI cap.
- [x] Each provider keeps its own model chain; the fallback is tried only after the main provider's chain is used up.
- [x] An operator-assistant turn never mixes providers: on failure the whole turn starts again from the member's message on the fallback (proposals write nothing before the confirm, so nothing is lost or doubled).
- [x] Every answer carries `provider`; the ledger row records it; the monthly cap counts both providers together.
- [x] The assistant widget shows a small line under an answer that came from the fallback (`ai_answered_by_fallback` = `ענה ספק הגיבוי ({{provider}})`).

## UI/UX Notes
- Page recipe: recipe-board — the assistant widget (as in plans 1009, 1014, 1018); only one small grey text line under a fallback answer is added.
- Hebrew RTL; new key in `dictionary.json`: `ai_answered_by_fallback`.

## Mockups
- none — the only visible change is one small grey line of text under an answer, in the widget's existing small-text style.

## Atomic Sub-tasks

- [x] A1: Let a business name a second AI provider and its key — AI_FALLBACK_PROVIDER, AI_FALLBACK_API_KEY, AI_FALLBACK_MODELS; GEMINI_API_KEY counts for a Gemini fallback — server/services/ai/provider-config.js, server/.env.example, render.yaml
- [x] A2: Send a feature the main provider cannot do to the fallback, and report the union of what both can do — callAi needs-routing; capabilities union — server/services/ai/**, server/routes/ai/**
- [x] A3: Answer from the fallback once when the main provider errors, times out or hits its own limit — never on bad requests, refusals or the business cap — server/services/ai/ai-client.js
- [x] A4: Restart a whole assistant turn on the fallback so providers never mix inside one turn — server/services/operator-turn.js
- [x] A5: Record which provider answered, count both under one monthly cap, and show a small note in the widget — ledger provider field; widget line; dictionary key — server/services/ai-usage.js, src/app/core/components/operator-widget/**, public/assets/data/dictionary.json
- [x] A6: Tests with fake providers for every rule above, and the written settings — server/test/ai-fallback.test.js, ADR 0039 wording, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1019 (neutral layer and one caller) and 1020 (Claude adapter, capability flags).
- Tests use fake adapters only; nothing calls a real provider.
- Security surface: a second key read from the environment only, never logged or sent to the browser (`sync: false` in render.yaml).

## Out of Scope
More than one fallback; choosing the fallback per feature by hand; a settings screen for providers.

## Critical Questions
- Q: Does the fallback also answer when the main provider is down? A: yes — the Human chose `fallback on both` (2026-12-27).

## Execution Notes
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- built by hand 2026-12-30: `ai-fallback.test.js` 19 cases, 738 AI and assistant server tests, 68 widget and chat specs, build, lint, boundary ok; the whole server suite runs in the pull request's checks
- behaviour: a main provider that refuses the server's key or credit (401, 402, 403) also goes to the fallback; the second [human] card (a wrong key on purpose) needs it. Reverse: empty `ACCOUNT_STATUSES` in `server/services/ai/failover.js`
- behaviour: a main provider with no key, or the placeholder `openai`, is not asked at all when a fallback is set. Reverse: `provider_not_ready` in `isUnserved`
- behaviour: when one model of the main provider is out of its daily quota but another is free, the member is asked to switch model as today; the fallback comes only when the whole chain is used up
- behaviour: `provider` is written on ledger rows and answers only while a fallback is set, so nothing changes without one. Reverse: `ledgerProvider` in `ai-client.js`
- behaviour: a Gemini fallback without its own model list reads `GEMINI_MODELS`, as the key does
- open: `fallbackProvider` of the turn's answer is not in `operatorTurnResponseSchema` (`shared/schemas/ai-operator.schema.ts` is outside this scope); the browser reads it through a local type. Plan 1027 has that file in scope and adds it, with the `ai-neutral` entry of `docs/brain/component-families.md`
- seen: some providers answer a credit balance that is too low with 400; by this plan's rule a 400 never goes to the fallback
- approved: `src/app/core/components/hero-fab/hero-fab.component.spec.ts` (the Human, 2026-12-31). Its fake chat lacked `fallbackProvider`, so 4 tests failed in CI.
