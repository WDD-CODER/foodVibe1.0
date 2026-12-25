# Plan 1021 — Any OpenAI-style provider works as an AI provider

Status: draft
Depends-on: 1020
Snapshot: a19b2d80e929c5264ed4a98c6f03c3df07bd6ad3

## Problem Statement
Many providers (OpenAI, OpenRouter, Groq, Mistral, DeepSeek, a local Ollama) copy OpenAI's API. One adapter lets the owner use any of them by settings only.

## Goals & Success Criteria
**Primary:** `AI_PROVIDER=openai` with `AI_API_KEY`, `AI_MODELS` and an optional `AI_BASE_URL` makes the app call that service; what the chosen model cannot do is blurred with the reason.

- [auto] `pnpm run test:server` → exit 0.
- [auto] `server/test/ai-adapter-openai.test.js` (no network, `fetch` stubbed): the request goes to `<AI_BASE_URL or https://api.openai.com/v1>/chat/completions` with `Authorization: Bearer`, sends images as data URLs, tools as functions, tool results as `tool` messages; text, tool calls, fenced JSON, usage, 401, 429 and 5xx map to the neutral answer; `AI_MODELS` empty makes `hasAiKey()` false and logs `ai.models.missing`; no log line holds the key.
- [auto] `server/test/ai-adapter-openai.test.js`: capabilities are `images` and `tools` by default, and `AI_CAPABILITIES=images,pdf,tools` sets exactly those; a non-HTTPS `AI_BASE_URL` is refused unless its host is `localhost` or `127.0.0.1`.
- [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [human] create menu from AI · ask for an event tomorrow · the event gets tomorrow's real date
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] The slot's `server/.env` set by Dandan to any OpenAI-style service he has a key for · recipe builder, create a recipe from a Hebrew sentence · a recipe draft appears; with no such key, mark it `not yet`.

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
render.yaml
README.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the call is made by the server only, to an address set in the server's environment.
- INV-2: preserves — no business-scope or permission check changes.

## Reuse Check

- none — one more adapter file in the folder plan 1019 made.

## Defaults

- ai-knows-now — applies — how: prompts unchanged.

## User Stories
- As the owner, I want to paste a key from another AI service and use it, without code.

## Functional Requirements

### Must Have (P0)
- [ ] OpenAI-style adapter with a settable address and capabilities.

## UI/UX Notes
- Page recipe: none — no screen: server only; the blurred state of plan 1020 reads the new flags.

## Atomic Sub-tasks

- [ ] A1: Any OpenAI-style service can answer the app's AI requests — adapter over plain HTTP `chat/completions`; `AI_BASE_URL` (HTTPS, or localhost), `AI_CAPABILITIES`; audio and picture creation stay off in this plan — server/services/ai/adapters/openai.js, server/services/ai/provider-config.js
- [ ] A2: Tests and a short how-to for switching providers — adapter test; the three providers and their settings in the README and example env file — server/test/ai-adapter-openai.test.js, server/.env.example, render.yaml, README.md, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plans 1019, 1020.
- New files needed: the adapter and its test.
- Model changes: none.
- Backend / API: none new.
- Auth and validation: unchanged.
- Security surface: the key is sent to whatever address `AI_BASE_URL` names; only the server's environment can set it.
- Data / migration: none.
- Project checks: log-query item; folder maps in scope.

## Out of Scope
Audio transcription or picture creation through OpenAI's own endpoints; providers with their own API.

## Critical Questions
- none

## Execution Notes
