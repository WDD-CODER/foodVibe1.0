# Plan 1005 — Day schedule: remove the print button the Human finds redundant

Status: draft
Track: fix
Depends-on: none
Caused-by: 999
Snapshot: f23d5b19696a93db1616b293a7a864ed57bbf1d9
Source: the Human's card reply on run style-fixes-1, 2026-12-24 (card ㉘, day schedule prints in full): "remove the print from there, it's redundant"

## Problem Statement

The day schedule (`/day-schedule`, plan 851) has a print chip in its toolbar: `day-schedule.page.html`, the `c-chip c-chip--tap` with the `printer` icon and the text key `day_schedule_print`, calling `print_()` → `window.print()`. Plan 999 made that print show the whole day. The Human now finds the button redundant and wants it gone from the page.

Plan 999's print rules (the `@media print` block for `app-day-schedule-page` in `src/styles.scss`, the page's own print styles and `scripts/test/day-schedule-print.test.mjs`) stay. They are harmless without the button: the browser's own print (Ctrl+P) still gives a clean sheet. Removing them would mean rewriting a hotspot block for no visible gain.

## Goals & Success Criteria

Goal: the day schedule page shows no print button; nothing else on the page or on the report page changes.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include src/app/pages/day-schedule/day-schedule.page.spec.ts` passes. It includes a new case: the toolbar renders no element with the `printer` icon and no `day_schedule_print` text.
- [auto] `node --test scripts/test/day-schedule-print.test.mjs` passes (plan 999's print block is kept).
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint:icons` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Day schedule (`/day-schedule`), 1440 px and 360 px · look at the toolbar · there is no "הדפס" chip and no printer icon; the date arrows and the event chips are as before, with no gap left where the chip was.
- [human] Report (`/report`), 1440 px · press "הדפסה" · the report still prints on one A4 sheet, as before.

## Execution Mode
- Parallel: yes. It touches only the day schedule page and one dictionary key.
- Concurrent plans: any.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating). For this plan, removing the one key `day_schedule_print` from `public/assets/data/dictionary.json` is part of the work (it has no other use), not an escalation.

```scope
src/app/pages/day-schedule/day-schedule.page.html
src/app/pages/day-schedule/day-schedule.page.ts
src/app/pages/day-schedule/day-schedule.page.scss
src/app/pages/day-schedule/day-schedule.page.spec.ts
scripts/test/day-schedule-print.test.mjs
public/assets/data/dictionary.json
src/app/pages/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. One button and its handler leave one page; no route, server, data or permission change.

## Reuse Check

- none — nothing new; a removal. uses: `.c-chip`, `.no-print`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: no width media query is touched
- hints-in-tooltips — exception — why: no hint is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form is touched
- empty-state-on-list — exception — why: the empty state is not changed
- unit-dropdown-add — exception — why: not touched
- app-list-container — exception — why: not touched
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: the remaining toolbar controls keep their focus order
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — exception — why: no scroll area is touched
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: no screen loads differently
- loader-centered — exception — why: not touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want the day schedule's toolbar to hold only what I use, so that the page stays simple.

## Functional Requirements

### Must Have (P0)
- [ ] `day-schedule.page.html`: remove the print chip (the `button.c-chip.c-chip--tap` with the `printer` icon and `day_schedule_print`).
- [ ] `day-schedule.page.ts`: remove `print_()`; remove the `printer` icon from the page's icon imports if it was only used there (keep `lint:icons` green).
- [ ] `day-schedule.page.scss`: remove any rule that only placed or spaced the print chip; keep the `@media print` block and `.day-print-title`.
- [ ] `public/assets/data/dictionary.json`: remove the key `day_schedule_print` (no other use; checked on the run branch).
- [ ] Spec: the new case in the first Done-when line.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — the day schedule list page; a control is removed from its toolbar, which keeps its layout with one item fewer.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Take the redundant print button off the day schedule toolbar — day-schedule.page.html, day-schedule.page.ts, day-schedule.page.scss
- [x] A2: Drop the print button's text from the dictionary now that nothing uses it — public/assets/data/dictionary.json (key day_schedule_print)
- [x] A3: Add a test that the toolbar shows no print button — src/app/pages/day-schedule/day-schedule.page.spec.ts

## Technical Considerations
- Before removing `day_schedule_print`, grep `src/` and `public/` once more; keep the key if any other use appeared.
- Project checks: log-query Done-when present; translations through translatePipe (nothing added).

## Out of Scope
- Plan 999's print block in `src/styles.scss` and its test: kept (see Execution Notes).
- The report page's print button.

## Critical Questions
- none

## Execution Notes
- Base: written against run branch `orch/style-fixes-1` (plan 999 added the print view), which merges to main before this plan runs.
- behaviour: only the button goes; plan 999's print rules stay, so Ctrl+P still prints a clean day sheet. Reverse: remove the `app-day-schedule-page` print block in `src/styles.scss` and `scripts/test/day-schedule-print.test.mjs`.
- size: 4–5 files.

### Build evidence (builder, 2026-12-24)
- `ng test --include .../day-schedule.page.spec.ts` -> exit 0, TOTAL: 3 SUCCESS (new case: no printer icon, no day_schedule_print text).
- The other focused Angular specs, one file at a time -> all SUCCESS; the 10 server specs with vitest -> all passed.
- `node --test scripts/test/day-schedule-print.test.mjs` -> pass 1, fail 0. `pnpm run build` -> built (CommonJS warnings only).
- `lint:icons` -> 0 violations; `lint:no-native-select` -> exit 0 (both run as `pnpm run <name> -- <spec>`, the form the shell hook printed).
- `day-schedule.page.scss` unchanged: no rule placed the chip. `Printer` stays registered in app.config.ts (used elsewhere).
- e2e specs listed by FOCUSED_TESTS (sweep, 751-4, 896-1) not run: no running app in the builder folder.
