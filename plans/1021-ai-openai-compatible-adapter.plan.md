# Plan 1021 — An OpenAI-style provider is registered as a skeleton, ready to be filled in later

Status: done
Depends-on: 1020
Snapshot: a19b2d80e929c5264ed4a98c6f03c3df07bd6ad3

## Problem Statement
Many providers (OpenAI, OpenRouter, Groq, Mistral, DeepSeek, a local Ollama) copy OpenAI's API. One adapter would let the owner use any of them by settings only. The Human (2026-12-26): not needed now — build only the skeleton, so the slot exists in the provider layer and the full adapter is a small later plan.

## Goals & Success Criteria
**Primary:** `AI_PROVIDER=openai` selects a registered skeleton adapter that answers every call with an honest "not ready" failure, so the AI-unavailable buttons of plan 1020 show their reason and nothing breaks.

- [x] [auto] `pnpm run test:server` → exit 0.
- [x] [auto] `server/test/ai-adapter-openai.test.js` "the skeleton is registered and refuses honestly" (no network, `fetch` stubbed and never called): with `AI_PROVIDER=openai` the provider registry returns the openai adapter; every call answers the neutral failure `{ kind: 'provider_not_ready', provider: 'openai' }` and logs `ai.provider.not_ready` once; `hasAiKey()` is false; no log line holds a key.
- [x] [auto] `server/test/ai-adapter-openai.test.js` "declares what it will need": the adapter exports its future settings names (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODELS`, `AI_CAPABILITIES`) and capabilities `[]` for now, so every AI feature reads as unavailable for this provider.
- [x] [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] The slot's `server/.env` with `AI_PROVIDER=openai` · open the recipe builder and press the AI button · it shows as unavailable with its reason, and nothing breaks; switch back to the default provider afterwards. — accepted unchecked by the Human, 2026-12-31 ("skip 12 13")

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
server/test/**
server/.env.example
server/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — no call is made at all; the skeleton only refuses.
- INV-2: preserves — no business-scope or permission check changes.

## Reuse Check

- openai adapter (`server/services/ai/adapters/openai.js`) — family: ai-neutral — rung: 2 — why: a new provider is one adapter file in that family, with the exports every adapter has — uses: none (server)

## Defaults

- ai-knows-now — exception — why: the skeleton sends no prompt.

## User Stories
- As the owner, I want the place for another AI service to exist now, so that adding one later is a small, safe change.

## Functional Requirements

### Must Have (P0)
- [x] A registered OpenAI-style skeleton adapter that refuses every call with `provider_not_ready` and declares no capabilities.

## UI/UX Notes
- Page recipe: none — no screen: server only; the blurred state of plan 1020 reads the empty capabilities.

## Atomic Sub-tasks

- [x] A1: Register an OpenAI-style provider as a skeleton that refuses honestly — the adapter implements the neutral interface of plan 1019 and answers `{ kind: 'provider_not_ready', provider: 'openai' }` to every call with no HTTP; it exports its future settings names and `capabilities: []`; a comment block lists what the full adapter will need (chat/completions over HTTPS or localhost, images as data URLs, tools as functions, tool results as `tool` messages, error mapping for 401/429/5xx, `AI_CAPABILITIES`) — server/services/ai/adapters/openai.js, server/services/ai/provider-config.js
- [x] A2: Test the skeleton and note it — adapter test; one line in the example env file and in the server folder map saying the openai provider is a placeholder — server/test/ai-adapter-openai.test.js, server/.env.example, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1019, 1020.
- New files needed: the adapter and its test.
- Model changes: none.
- Backend / API: none new.
- Auth and validation: unchanged.
- Security surface: none — the skeleton sends nothing and reads no key.
- Data / migration: none.
- Project checks: log-query item; folder map in scope.

## Out of Scope
The working adapter (HTTP calls, mapping, capabilities) — a later plan when the owner wants another provider; audio and picture creation; providers with their own API.

## Critical Questions
- Q: Full adapter or skeleton? A: skeleton only (the Human, 2026-12-26: "dont need for now just build the skeleton").

## Execution Notes
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- built by hand 2026-12-30: `ai-adapter-openai.test.js` 3 cases, 65 tests in the 6 AI provider files, provider boundary ok; the whole server suite runs in the pull request's checks
- behaviour: with `openai` the server counts as having no AI key, so every AI route answers its existing "not configured" refusal before any call; `provider_not_ready` is what a direct call gets. Reverse: take `openai` out of `PLACEHOLDERS`
- open: the [human] line expects the recipe builder's AI button to look unavailable; plan 1020 blurs only the voice and menu-picture buttons, so the recipe window opens and says the AI is not configured. The card says what the app does
