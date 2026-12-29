# Plan 1020 — Claude works as an AI provider, and buttons it cannot serve are blurred with the reason

Status: done
Depends-on: 1019
Snapshot: a19b2d80e929c5264ed4a98c6f03c3df07bd6ad3

## Problem Statement
After plan 1019 only Gemini has an adapter. The owner wants to set Claude's key and use the app. Claude takes no audio and creates no pictures, so the buttons that need those must say so where they are.

## Goals & Success Criteria
**Primary:** with `AI_PROVIDER=claude` and a Claude key, every text, image, PDF and assistant-tool feature calls Claude; each button for a feature the provider cannot do stays in place, blurred, does nothing, and its tooltip says why.

- [auto] `pnpm run test:server` → exit 0.
- [auto] `pnpm run test:ci` → exit 0.
- [auto] `server/test/ai-adapter-claude.test.js` (no network, `fetch` stubbed): the request goes to `https://api.anthropic.com/v1/messages` with headers `x-api-key` and `anthropic-version: 2023-06-01`, has `max_tokens`, sends images and PDFs as base64 blocks, tools with `input_schema`, tool results as `tool_result` blocks, returns earlier assistant blocks unchanged, and sends no `temperature`; answers with text, `tool_use`, fenced JSON, 429, 529 and 401 map to the neutral answer and result kinds; no log line holds the key.
- [auto] `server/test/ai-capabilities.test.js`: `GET /api/v1/ai/capabilities` with a signed-in user answers `{ provider: 'claude', images: true, pdf: true, tools: true, audio: false, imageOutput: false }`; without a token 401; a voice-transcribe request then answers 422 `code: 'AI_FEATURE_UNSUPPORTED'` with no call to the provider and nothing counted against the allowance.
- [auto] `node scripts/ai-provider-boundary.mjs` → exit 0.
- [ui] A voice-note field with the capabilities answer stubbed to `audio: false` · hover the record button · the tooltip reads `ספק ה-AI הנוכחי לא תומך בפעולה הזו`.
- [human] The same page · look at the record button, tap it on a phone width · it is visibly blurred, the tap does nothing but show the reason, and the other buttons look as before.
- [human] Dandan's PC, the slot's `server/.env` with `AI_PROVIDER=claude` and `AI_API_KEY` set by Dandan · recipe builder, create a recipe from a Hebrew sentence · a usable Hebrew recipe draft appears (this call is billed to Dandan's API account).
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it
- [human] create menu from AI · ask for an event tomorrow · the event gets tomorrow's real date
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/**
server/routes/ai.js
server/routes/ai/**
server/constants/**
server/test/**
server/.env.example
server/breadcrumbs.md
src/app/core/services/**
src/app/core/models/**
src/app/appRoot/**
src/app/shared/**
src/app/pages/inventory/**
src/app/pages/menu-design/**
src/app/pages/menu-intelligence/**
src/app/pages/menu-library/**
src/app/pages/recipe-book/**
src/app/pages/recipe-builder/**
src/app/pages/inbox/**
src/app/pages/diagnosis/**
src/app/pages/metadata-manager/**
src/app/core/components/header/header.component.spec.ts
src/app/core/components/must-change-password-gate/must-change-password-gate.component.spec.ts
src/app/core/components/terms-gate/terms-gate.component.spec.ts
src/app/core/components/terms-modal/terms-modal.component.spec.ts
src/app/core/pipes/activity-value.pipe.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/utils/data-quality.util.spec.ts
src/app/core/utils/logistics-summary.util.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
public/assets/data/dictionary.json
e2e/ui/1020-*.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the Claude call is made by the server only; the browser gets capability flags, never a key.
- INV-1: preserves — no business data moves.
- INV-2: preserves — the new read endpoint needs a signed-in user and returns no business data.
- INV-3: preserves — no cross-document write changes.
- INV-5: preserves — no taxonomy or registry changes.
- INV-7: preserves — the table engine is untouched.

## Reuse Check

- `AiCapabilitiesService` (client signal of what the provider can do) — family: none — rung: 4 — why: nothing holds this today — uses: none (service)
- `ai-capabilities` (the file of that service) — family: none — rung: 4 — why: the row above — uses: none (service)
- `claude` (the adapter) — family: ai-neutral — rung: 3 — why: a second adapter of the neutral layer — uses: callAi
- `capabilities` (server flags and the route guard) — family: ai-neutral — rung: 3 — why: the routes and the endpoint read the same flags — uses: provider
- `.c-unavailable` (the blurred look) — family: tooltip — rung: 3 — why: named by the plan's sub-task A4 — uses: none
- blurred unavailable state — family: tooltip — rung: 3 — why: `appDisabledWhy` already blocks and explains; this adds only the blurred look as `.c-unavailable` — uses: .c-unavailable

## Adopt Check
- Claude API client — candidate: @anthropic-ai/sdk — considered: @anthropic-ai/sdk, ai — verdict: build — license: none — why: one HTTP endpoint through the neutral layer of plan 1019; no SDK needed.

## Defaults

- disabled-explains-why — applies — how: `appDisabledWhy` on every unavailable button.
- tooltip-tap-dismiss — applies — how: the same directive.
- house-tooltip — applies — how: the same directive; no `title` attribute.
- ai-knows-now — applies — how: the prompts and their date lines are unchanged.
- hints-in-tooltips — applies — how: the reason shows only in the shared tooltip.
- anchored-popup — applies — how: the shared tooltip already places itself.
- empty-state-on-list — exception — why: no list changes.
- loading-and-error-states — exception — why: no screen gains a load; an unknown capability answer counts as available.
- app-list-container — exception — why: no list changes.
- one-breakpoint-set — exception — why: the new class needs no media query.
- row-action-icons — exception — why: no list row actions change.

## User Stories
- As the owner, I want to see why a button cannot be used with my current provider, so that I do not think the app is broken.

## Functional Requirements

### Must Have (P0)
- [x] Claude adapter.
- [x] Capabilities endpoint and server-side refusal.
- [x] Blurred button with tooltip at every unsupported action.

## UI/UX Notes
- Page recipe: none — no screen: no page or panel frame changes; existing buttons get a state.
- Hebrew RTL; new keys in `dictionary.json`: `ai_unavailable_provider` = `ספק ה-AI הנוכחי לא תומך בפעולה הזו`.
- Design in this run: never stop or ask for a design. Build the approved mockups as drawn, from the app's own pieces. For anything visible they do not cover, use the closest existing piece, go on, and log it as `behaviour: [design] <what> — why: <why>`.

## Mockups
- none — no new page or piece: a button the AI provider cannot serve keeps its place, size and icon, and only looks faded and slightly blurred; hover, or a tap on a phone, shows the usual tooltip with the reason, and pressing it does nothing else.

## Atomic Sub-tasks

- [x] A1: Claude can answer every text, picture, PDF and assistant request — new adapter over plain HTTP; `max_tokens` from `maxOutputTokens` or 8192; no `temperature`; JSON requests add "answer with JSON only" to the system text and strip code fences; default models `claude-haiku-5-5`, `claude-sonnet-5-6`, overridable by `AI_MODELS`; no free daily budgets; check the request shape against the current Anthropic documentation — server/services/ai/adapters/claude.js, server/services/ai/provider-config.js, server/constants/ai-prices.js (prices read from Anthropic's pricing page, with source and date)
- [x] A2: The server says what the provider can do and refuses the rest clearly — capability flags per adapter; `GET /api/v1/ai/capabilities`; a `requireAiCapability('audio'|'imageOutput'|…)` middleware answering 422 `AI_FEATURE_UNSUPPORTED` before any allowance is taken; the admin model list shows the active provider's models — server/routes/ai.js, server/routes/ai/**, server/services/ai/**
- [x] A3: The app knows what the provider can do — signal service loaded after sign-in; while unknown or on error every capability counts as available and the server still refuses — src/app/core/services/ai-capabilities.service.ts
- [x] A4: Buttons the provider cannot serve are blurred and say why — apply `appDisabledWhy` with `ai_unavailable_provider` and `.c-unavailable` (opacity plus a light blur) to every action that needs a missing capability: voice-note record buttons, the menu design AI background and picture actions, and any other action found by searching the callers of the gated endpoints — src/app/shared/**, src/app/pages/**, src/styles.scss, public/assets/data/dictionary.json
- [x] A5: Tests and records — adapter and capability tests, the one `[ui]` spec, folder maps and registry — server/test/**, e2e/ui/1020-1.spec.ts, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: plan 1019's neutral layer.
- New files needed: the adapter, the service, the spec.
- Model changes: a capabilities type.
- Backend / API: one new GET endpoint; one new 422 code.
- Auth and validation: signed-in user only.
- Security surface: outgoing calls to a second company; photos, documents and business text go to it.
- Data / migration: none.
- Project checks: log-query item; folder maps in scope.

## Out of Scope
The OpenAI-compatible adapter; tuning prompts for Claude; using a second provider for the missing features.

## Critical Questions
- none

## Execution Notes
- Builder 2026-12-29, evidence: `vitest run test/ai- test/gemini-fallback test/menu-design test/frontdesk test/operator test/modules test/assistant test/generate-from-url test/diag-router test/price-list-prompt` (in `server/`) -> 82 files, 1338 tests passed; `ng test --include=…` (app component, capabilities service, voice note, menu design AI panel and error, menu designer, stock AI draft, event logistics panel) -> 106 SUCCESS; `node --test` disabled-why-scss, breakpoints-no-literals, style-guard -> 19 pass, 0 fail.
- Builder: the Claude request shape, model ids and prices were read on 2026-12-29 from platform.claude.com/docs (messages/create, models/overview, pricing, define-tools, preserved-thinking/prefix-checks). No call was made to Anthropic.
- Builder: claude-sonnet-5-6 refuses `tool_choice: any`, so the adapter sends `auto` for it; no feature asks for `any`. Thinking is on by default and counts toward `max_tokens`; when earlier thinking blocks are sent back the adapter adds the beta header and `prefix_mismatch_behavior: drop_block`, because the operator changes its system text and tools between rounds.
- Builder: `e2e/ui/1020-1.spec.ts` is written, not run.
- Planner 2026-12-27, for the builder: the whole test suites and the build named in the Done-when are run by the gate, after you. List each one only in checksRun, with status not-run. Never put them in notDone: the runner reads that as unfinished work and sends the plan back before the gate runs.
- Builder, round 2 (fresh builder on the base that already holds round 1): the daily budget shows only when the provider has one (product and recipe AI dialogs, as the menu dialog did); three AI texts name no provider; a saved model of another provider is not listed as removed. Tests: `server/test/ai-adapter-claude.test.js`, the two dialogs' specs.
- Human 2026-12-25: unsupported actions stay visible, blurred, with a tooltip that explains.
- Human 2026-12-27: `run without mockups` — built from the words in `## Mockups`; the blurred buttons are shown as `NEW, NOT SEEN BEFORE` cards at the end of the run, and the merge waits for them.

- Closed 2026-12-29: the Human answered the two look cards with done; merged to main in #833. Not tested with a real Claude key: the recipe and the "tomorrow" event ran on simulated Claude answers only.
