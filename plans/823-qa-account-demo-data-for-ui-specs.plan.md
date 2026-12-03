# Plan 823 — The QA test account gets the demo business's data, so every UI check runs on real lists, events and suppliers

Status: draft
Depends-on: none
Snapshot: 7ca74f20

## Problem Statement

Every `[ui]` spec written by an orchestrator builder failed the first time it ran (plans 804, 807, 812, 816, 819 on
2026-12-02/03): the QA account (`ORCH_QA_USER`, shown as «qa-bot») has an empty business — no recipes, suppliers,
products, events, requests or notifications — so specs either find nothing or rely on hand-written `page.route` mocks
that drift from the real API (819-3 mocked `/menuEvents` with a wildcard that also caught `/menuEvents/:id`). Each
failure cost an agent round after the merge, and visual misses reached Dandan's cards.

A local, idempotent demo seed already exists: `server/scripts/seed-demo-business.js` + `server/scripts/lib/demo-data.js`
(plan 575: 4 suppliers, 30 products, 6 preparations, 10 dishes, 2 venues, 6 clients, 7 events, 21 days of usage,
a front-desk profile). Dandan 2026-12-03 approved "seed the test account with demo data so the UI tests run on real
data" (`do all 5`).

## Goals & Success Criteria

Goal: a `[ui]` spec signed in as the QA user sees real data on every main page, with no mocks needed for reads.

Done when:
- [auto] `pnpm run build`, `pnpm run lint`, `pnpm run test:ci`, `pnpm run test:scripts` pass; `server` tests pass
  (`node --test server/test/seed-qa-business.test.js` covers: idempotent, local only, refuses Atlas, gives the QA
  user's business suppliers, products, recipes, dishes, events, requests and one notification).
- [auto] `node --test server/test/seed-qa-business.test.js` also proves: a dry run prints the counts it would insert and
  writes nothing; with `--write` a second run inserts 0.
- [ui] `e2e/ui/823-1.spec.ts`: signed in as the QA user on a seeded slot → `/inventory`, `/recipe-book`, `/suppliers`,
  `/requests` each show at least 3 rows/cards and the bell shows at least one notification — with no `page.route` mock.
- [human] Open the app on a slot as the QA user · the inventory, recipe book, suppliers, events and requests all show the demo data.

## Execution Mode
- Parallel: yes — touches only the seed scripts, an e2e helper, docs and tests.
- Concurrent plans: 821 (style-w2) — no shared files.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/scripts/seed-qa-business.js
server/scripts/lib/demo-data.js
server/scripts/lib/demo-qa-extras.js
server/test/seed-qa-business.test.js
server/test/seed-demo-business.test.js
e2e/helpers/qa-session.ts
e2e/helpers/qa-seed.ts
e2e/ui/823-1.spec.ts
playwright.config.ts
package.json
docs/agent/ui-specs.md
docs/workflow-kit/manifest.json
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — seed data uses the same shapes and money fields as the demo seed; no engine change.
- INV-2: preserves — every seeded document carries the QA user's own `businessId`; nothing crosses businesses.
- INV-3: preserves — the seed inserts whole documents; no cross-document write path changes.
- INV-4: preserves — every document is validated with the shared schemas before insert, as the demo seed does.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class; the QA seed calls the existing `buildDemoData`
  (`server/scripts/lib/demo-data.js`) with the QA user's ids instead of copying the data.

## Adopt Check
- none — why: no rung-4 row and no package.json dependency change (only a script entry).

## Defaults

- unsaved-changes-on-leave — exception — why: no form
- confirm-destructive-action — exception — why: nothing is deleted
- loading-and-error-states — exception — why: no screen changes
- empty-state-on-list — exception — why: no list changes
- one-breakpoint-set — exception — why: no styles
- loader-centered — exception — why: no screen changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As the Planner, I want UI checks to run on real data so that misses are caught before the Human's cards.

## Functional Requirements

### Must Have (P0)
- [ ] `server/scripts/seed-qa-business.js`: local only (refuses `--target=atlas` / `--confirm-host`), dry run by
  default, `--write` inserts; finds the QA user by `ORCH_QA_USER` (else `QA_USER`) in the local DB and seeds THAT
  user's business with `buildDemoData` (QA ids prefixed `qa_` so they never clash with the demo business), plus
  extras the demo seed lacks: 4 requests (pending / approved / declined), 3 inbox conversations, 5 notifications, 2
  team members. Idempotent by `_id`; never changes or deletes existing documents; never prints credentials.
- [ ] `pnpm run seed:qa` (root `package.json` script) runs it with `--target=local --write` against the slot's DB
  (`MONGO_URI` / db name from the slot's `server/.env`, read by the existing server config loader).
- [ ] `e2e/helpers/qa-seed.ts` + Playwright `globalSetup` (only when `E2E_SEED_QA=1`): runs the seed once before the
  specs, so `E2E_SEED_QA=1 … playwright test ui/NNN` works on any local slot.
- [ ] `docs/agent/ui-specs.md` (new, short): write `[ui]` specs against the seeded QA data; use `page.route` only for
  failures, slow responses or states the seed cannot make; mock exact URLs, never a wildcard that also catches `/:id`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- none (no screen changes).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Seed the QA user's own business with the demo data and the missing requests, inbox and notifications — server/scripts/seed-qa-business.js, server/scripts/lib/demo-qa-extras.js, server/test/seed-qa-business.test.js
- [x] A2: Let UI checks seed the QA data before they run and write down how specs should use it — 823-1 — package.json, e2e/helpers/qa-seed.ts, playwright.config.ts, e2e/ui/823-1.spec.ts, docs/agent/ui-specs.md

## Technical Considerations
- The QA login helper: `e2e/helpers/qa-session.ts` / `scripts/qa/lib/qa-login.mjs`.
- New files needed: `server/scripts/seed-qa-business.js`, `server/scripts/lib/demo-qa-extras.js`,
  `server/test/seed-qa-business.test.js`, `e2e/helpers/qa-seed.ts`, `e2e/ui/823-1.spec.ts`, `docs/agent/ui-specs.md`.
- Model changes: none. Backend API: none.

## Out of Scope
- Making the orchestrator run `[ui]` specs inside its gate (kit change — on the kit-fix list for the program merge).
- Atlas or any remote database.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-03, `do all 5` (item 1: seed the test account so UI tests run on real data).
- review (Architect + PM, Planner 2026-12-03): reuse the plan-575 seed, local only, idempotent. open: none.
- scope note: seed uses mongoose.mongo.MongoClient (server has no direct mongodb dependency); notification kind is only price_change, so the 5 bell alerts are price changes.
- evidence: node --test server/test/seed-qa-business.test.js -> exit 0, 4 pass; vitest run of same file -> 4 pass; build/lint/test:ci (second run; first run had 1 flaky QrCodeComponent canvas failure) -> exit 0; test:scripts 298 pass.
- [ui] 823-1: written, not run.
