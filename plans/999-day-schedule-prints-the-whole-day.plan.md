# Plan 999 — The day schedule prints the whole day instead of a blank page

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card reply on run style-fixes-1, 2026-12-23 (card ⑬, day schedule: "c-chip c-chip--tap prints a blank space, it should print a full event menu")

## Problem Statement

On the day schedule (`/day-schedule`, plan 851) the print chip (`day-schedule.page.html`, the `c-chip c-chip--tap` with the printer icon) calls `window.print()`, and the printout is blank.

Cause: the global print rules in `src/styles.scss` (about line 1858, `@media print`) hide everything (`body * { visibility: hidden }`) and then show only a fixed list of printable pages: the recipe builder, the menu editor, the report page (plan 568) and the onboarding form (plan 556). `app-day-schedule-page` is not on the list, so its own print styles (`day-schedule.page.scss` `@media print`: `.day-print-title` shown, the panel's padding, shadow and background removed) never show. The hidden page still takes its space, so the sheet comes out as blank space.

What the printout must hold: the day's title (`.day-print-title`, the date and the event filter when one is set) and every row of the list, as on screen: time, step label, event name, the overlap tag and the note. A long day runs onto more sheets; nothing is cut by the panel or the page frame. The toolbar and the page header stay out of the print (they already carry `no-print`). The app's top bar, bottom bar and flame button do not print.

## Goals & Success Criteria

Goal: pressing the print chip on the day schedule prints the day's title and its full list of steps, never a blank page.

Done when:
- [auto] `node --test scripts/test/day-schedule-print.test.mjs` passes. It is a new test that reads `src/styles.scss` and checks that an `@media print` block makes `app-day-schedule-page` and `app-day-schedule-page *` `visibility: visible`, sets `position: static` on the page, and comes after the global `body * { visibility: hidden }` rule.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Day schedule (`/day-schedule`), 1440 px, a day with several event steps (use the arrows to find one) · press the chip "הדפסה" (printer icon) · the print preview shows the day's title and every row (time, step, event name, notes); no toolbar, no top bar, no round button; a long day goes on to a second sheet.
- [human] Day schedule (`/day-schedule`), 1440 px · pick one event so the "all events" chip appears, then press print · the preview shows the title with that event and only its rows.
- [human] Report (`/report`), 1440 px · press "הדפסה" · the report still prints as before, on one A4 sheet.

## Execution Mode
- Parallel: yes. It shares no file with any open plan except the append-only `src/styles.scss`, where it only adds a block.
- Concurrent plans: any.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/day-schedule/day-schedule.page.scss
src/app/pages/day-schedule/day-schedule.page.html
src/app/pages/day-schedule/day-schedule.page.spec.ts
scripts/test/day-schedule-print.test.mjs
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. One print block in the global stylesheet and the page's own print styles; no route, server, data or permission change.

## Reuse Check

- none — nothing new. The fix follows the report page's print block (plan 568, `src/styles.scss`). uses: `.no-print`, `.c-glass-panel`, `--space-3`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — exception — why: a print block, no width media query
- hints-in-tooltips — exception — why: no hint is touched
- dropdown-opens-down — exception — why: no dropdown is touched
- unsaved-changes-on-leave — exception — why: no form is touched
- empty-state-on-list — exception — why: the empty state is not changed
- unit-dropdown-add — exception — why: not touched
- app-list-container — exception — why: not touched
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: no control changes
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
- As a chef, I want to print today's schedule and hang it in the kitchen, so that the team sees every step without a screen.

## Functional Requirements

### Must Have (P0)
- [ ] `src/styles.scss`: append a block after the existing print blocks, modelled on plan 568's report block: `@media print { app-day-schedule-page, app-day-schedule-page * { visibility: visible } app-day-schedule-page { position: static; background: #fff } }`. Elements with `no-print` stay hidden (the global `.no-print` print rule keeps working).
- [ ] `day-schedule.page.scss` print block: the page and the list print in full. No `max-block-size`, `overflow` or sticky rule cuts the list. The page's own top offset from the app frame is zero in print, so the title sits at the top of the sheet. Rows avoid splitting across sheets (`break-inside: avoid` on `.day-row`).
- [ ] `scripts/test/day-schedule-print.test.mjs`: the test in the first Done-when line (it reads the stylesheet as text; no browser). Register it wherever the project lists node tests (the kit manifest if the gate asks).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen: a print sheet of the day schedule page. The screen view does not change.
- Links (event names) print as plain text in the page's text colour.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the day schedule page show through the global print rule that hides every page — src/styles.scss (append a block)
- [x] A2: Make the printed list run in full, starting at the top of the sheet, without rows split in two — src/app/pages/day-schedule/day-schedule.page.scss
- [x] A3: Add a test that guards the print block so the page can't go blank again — scripts/test/day-schedule-print.test.mjs

## Technical Considerations
- The global print rule hides with `visibility`, so hidden elements still take space. That is why the report block also sets `position: static`. Check that the app frame's padding (`.app-content`) does not push the list down on the sheet; if it does, zero it for print inside the day schedule block only.
- Project checks: log-query Done-when item present; logical properties; tokens where a colour is set (except the print `#fff`, as in the report block).

## Out of Scope
- Printing an event's menu (dishes): see the Critical Question.
- Print buttons on any other page.

## Critical Questions
- Q: "It should print a full event menu": does that mean the day's full schedule as shown on the page, or the menu (dishes) of an event? A: decided by Planner (recommended): the day's full schedule, as on screen: every step of every event that day, or of the one picked event. Printing an event's dishes is the menu page's own print. The Human can change this before the run.

## Execution Notes
- behaviour: the printout holds the title and every row; the toolbar, the top bar, the bottom bar and the round button never print.
- behaviour: with one event picked, only its rows print, as on screen.
- size: 3–4 files.
- build: `pnpm run build` -> exit 0.
- test: `node --test scripts/test/day-schedule-print.test.mjs` -> exit 0, pass 1, fail 0; `day-schedule.page.spec.ts` -> TOTAL: 2 SUCCESS.
- logs: `node scripts/log-query.mjs --since=plan-start --level=error` -> `SKIP: no database configured` (no entries).
- the `.c-page` print reset sits in `src/styles.scss`: the UI guard refuses an engine class in a component stylesheet.
- the print title also names the picked event (the Problem Statement asks for it; `title_()` held the date only).
- not checked here: the real print preview (no running app in the builder folder) — the `[human]` items.
