# Plan 910 — Live updates reach a second signed-in user of the same business

Status: active
Track: feature
Depends-on: none
Caused-by: 886
Snapshot: 6d0e3d87

## Problem Statement

Card ⑥ of 2026-12-15: with the owner in one browser and `demo-staff` in a private window on `/inventory/list`, a
product the owner adds or renames does not appear in the staff list until a reload. Card ⑦ (it updates after a reload)
passed. The Human: "it doesn't work, but drop it for now, we will deal with it later." Plan 886 made the live channel
retry until sign-in (`src/app/core/services/live.service.ts`); plan 872 built live updates across a business.

## Goals & Success Criteria

Goal: a change by one user shows within seconds in another signed-in user's open list of the same business, with no reload.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/live.service.spec.ts` passes.
- [auto] `pnpm run test:server` passes (server/test/live.test.js included).
- [human] Two browsers, owner and staff, on the products list · the owner adds then renames a product · the staff list shows it and then its new name within a few seconds, with no reload.
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/live.service.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/base-entity-data.service.ts
server/routes/live.js
server/services/live-bus.js
server/test/live.test.js
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — events go only to users of the same business.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- none — a fix inside the existing live channel

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a kitchen worker, I want the list on my screen to show what the owner just changed.

## Functional Requirements

### Must Have (P0)
- [x] Reproduce with owner + staff in two browsers; find where the event is lost (server broadcast scope by business, the staff client's subscription, or the list not applying the event) and fix it at the cause.
- [x] A spec covers the cause found (client or server).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen change.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] I1: Find where an owner's change is lost on its way to a staff user's open list — reproduce, log, write the cause — src/app/core/services/live.service.ts, server/routes/live.js
- [x] I2: Fix it at the cause and cover it with a spec — client or server — src/app/core/services/live.service.ts, server/services/live-bus.js, server/test/live.test.js

## Technical Considerations
- Server side: server/routes/live.js and server/services/live-bus.js.

## Out of Scope
- Live updates for other entity types beyond what 872 built.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- Human 2026-12-15: drop for now, later. Keep this plan for later; do not start it before the Human asks.
- Human 2026-12-16: `execute plan 910`.
- Step 0: REALITY drift listed commits 886-898; none touches the live channel (last change 23da2dd5, plan 886) - all ok.
- cause (I1): the stream was gzip-compressed. `server/app.js` skips compression when `req.path` starts with `/api/v1/live`,
  but compression decides on the first write, inside the live router, where `req.path` is `/`. A browser (and Node fetch)
  sends `Accept-Encoding: gzip`, so the stream was buffered and no notice ever arrived; the old test sent no
  Accept-Encoding, so it never saw it. Reproduced: owner POST 201, staff stream received [] with `content-encoding: gzip`.
- fix (I2): `openStream` sends `Cache-Control: no-cache, no-transform` (compression and proxies leave it alone);
  live.test.js now opens streams with a browser's Accept-Encoding (8 of 16 failed before the fix, 16/16 after).
  After: staff stream gets `{"type":"changed","entity":"products",...,"by":"other"}` and the staff list shows the new product.
- [human] validated 2026-12-16 by the Human ("done"): owner adds and renames, the staff list follows with no reload.
- decision: seen: server/app.js:103 - the compression filter tests `req.path`, which is relative inside a mounted router;
  `req.originalUrl` would be right. Harmless now (no-transform), outside this plan's scope.
