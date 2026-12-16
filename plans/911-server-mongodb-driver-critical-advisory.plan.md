# Plan 911 — Server: update the MongoDB driver past the critical advisory

Status: active
Track: feature
Depends-on: none
Snapshot: 6d0e3d87

## Problem Statement

The `security` workflow has failed on main since its scheduled run of 2026-12-14 and on PR #763:
`pnpm audit --prod --audit-level critical` (server) reports GHSA-qmhq-mh7j-xr7c, "MongoDB Node.js driver SRV
validation can redirect database traffic outside the expected domain", `mongodb >=3.3.3 <7.8.0` through
`mongoose` (`server/package.json` `"mongoose": "^8.9.2"`). Patched in `mongodb >=7.8.0`.

## Goals & Success Criteria

Goal: the server audit has no critical finding and every server test still passes.

Done when:
- [auto] in `server/`, `pnpm audit --prod --audit-level critical` exits 0.
- [auto] `pnpm run test:server` passes.
- [x] [human] On the local app · sign in, open the products list and save a product · everything loads and saves as before.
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
server/package.json
server/pnpm-lock.yaml
pnpm-lock.yaml
package.json
server/db.js
server/test/**
server/routes/generic.js
src/app/core/components/header/header.component.spec.ts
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

- INV-1: preserves — no data model change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- none — a dependency update; no new piece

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
- As the owner of the app, I want the database connection safe from a known critical driver flaw.

## Functional Requirements

### Must Have (P0)
- [ ] Move to a mongoose release whose driver is `mongodb >=7.8.0`, or pin the driver with a pnpm override if mongoose has none yet; follow the driver's upgrade notes for any breaking change.
- [ ] The live connection string handling is unchanged; never read or print `.env`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen change.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] J1: Update the database driver past the critical advisory — mongoose release or a pnpm override — server/package.json, pnpm-lock.yaml
- [x] J2: Fix whatever the driver update breaks and keep every server test green — server tests — server/db.js, server/test/**

## Technical Considerations
- A major driver jump (6.x → 7.x) can change connection options and result shapes: read the release notes first.

## Out of Scope
- The moderate and high findings (a separate pass).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- found while merging PR #763; pre-existing on main, not caused by the merge.
- 2026-12-15 wt-1: mongoose 8.24 -> 9.13.5 (driver 7.9.1); server audit critical exit 0. Driver 7 words the standalone-transaction error differently ("does not support retryable writes", code 20 nested), so replaceCollection no longer fell back on local/test Mongo (3 tests failed). Human approved server/routes/generic.js; the check now reads all three shapes. Server tests 3904/3904, build ok, lint 0 errors (app); server lint has 2 errors that are on main too.
- decision: behaviour: mongoose major bump (8 -> 9) rather than a pnpm override of the driver under mongoose 8 (unsupported pair) — reverse: revert server/package.json + lock.
- 2026-12-15: the Human validated the card (done).
- 2026-12-16: CI unit test "HeaderComponent ... avatar ... click signs out" failed 4/4 in the full suite (elementFromPoint null: page left scrolled by an earlier spec); Human approved the spec file; the test scrolls the avatar into view first. Full front-end suite 5341/5341.
