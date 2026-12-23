# Plan 1001 — The menu import page is one column at every width, and the inbox frame stops clipping

Status: draft
Track: fix
Depends-on: none
Caused-by: 989
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card replies on run style-fixes-1, 2026-12-23: "menu import — in @media (min-width: 1024px) cancel it, I don't want it that way, I want one column like the smaller breakpoints"; ".ibx-frame — remove the overflow"

## Problem Statement

**1. Menu import** (`/recipe-book/import`): `menu-import.component.scss` (about line 118) puts the two cards "התפריט" and "המנות והטיוטות" side by side from `$break-desktop-min` (1024 px): `grid-template-columns: minmax(0, 24rem) minmax(0, 1fr)`. Plan 989 kept and checked that layout (card ㉒). The Human now wants one column at every width, as on smaller screens: the menu card on top and the dishes card below it. The whole `@media (min-width: $break-desktop-min)` block of `.menu-import` is removed. The phone block (`max-width: $break-phone-max`) stays.

**2. Inbox** (`/inbox`): `inbox.page.scss` line 19, `.ibx-frame { overflow: clip; }`. The Human wants it removed. Before removing it, check what the clip was doing: if a child relies on it (rounded corners of the frame, a list that must scroll inside), keep that child's own rule (for example `overflow` on the inner scroll area or `border-radius` on the child) so nothing spills. Say what you found in Execution Notes.

## Goals & Success Criteria

Goal: menu import shows its two cards stacked at every width, and the inbox frame has no `overflow` rule, with nothing spilling out of it.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts --include=src/app/pages/inbox/inbox.page.spec.ts` passes, with these new cases: (1) at a 1440 px-wide test host, `.menu-import` has one grid column (its computed `grid-template-columns` holds one track); (2) `.ibx-frame`'s computed `overflow` is `visible`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Menu import (`/recipe-book/import`), 1440 px · open the page · the card "התפריט" is on top and "המנות והטיוטות" below it, both the full width of the page; the same at 768 px and 360 px.
- [human] Inbox (`/inbox`), 1440 px and 360 px · open a conversation with many messages and scroll the list and the conversation · nothing sticks out of the frame's rounded corners, and the conversation list and the messages still scroll inside their own areas.

## Execution Mode
- Parallel: yes. No open plan's scope holds these files.
- Concurrent plans: any.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/recipe-book/components/menu-import/menu-import.component.scss
src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
src/app/pages/inbox/inbox.page.scss
src/app/pages/inbox/inbox.page.spec.ts
src/app/pages/inbox/components/**/*.scss
scripts/test/style-989.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. Two page stylesheets; no route, server, data or permission change.

## Reuse Check

- none — no new piece; two rules are removed. uses: `.c-glass-panel`, `--space-4`, `--radius-lg`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: a desktop media block is removed; nothing new is typed
- hints-in-tooltips — exception — why: not touched
- dropdown-opens-down — exception — why: not touched
- unsaved-changes-on-leave — exception — why: no form logic changes
- empty-state-on-list — exception — why: not touched
- unit-dropdown-add — exception — why: not touched
- app-list-container — exception — why: not touched
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: no control changes
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — applies — how: the inbox's inner scroll areas keep scrolling on their own after the frame's clip is removed (second [human] card)
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: not touched
- loader-centered — exception — why: not touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef importing a menu on a computer, I want the menu card and the dishes card one under the other, so that I read them top to bottom as on my phone.

## Functional Requirements

### Must Have (P0)
- [ ] `menu-import.component.scss`: remove the `.menu-import` `@media (min-width: $break-desktop-min)` block. Remove the `@use` of the breakpoints only if nothing else in the file needs it.
- [ ] `inbox.page.scss`: remove `.ibx-frame { overflow: clip; }`. If a child spilled because of it, fix that child instead (in `inbox.page.scss` or the inbox components' own stylesheets).
- [ ] Specs: the two cases of the first Done-when line.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-form — menu import (`/recipe-book/import`)
- Page recipe: recipe-board — inbox (`/inbox`)
- This reverses the side-by-side layout plan 989 kept on menu import (its card ㉒), by the Human's decision of 2026-12-23.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Stack the two menu import cards at every width, as on small screens — menu-import.component.scss
- [x] A2: Remove the inbox frame's clipping without letting anything spill out — inbox.page.scss (and a child's own rule if needed)
- [x] A3: Cover both with specs — menu-import and inbox specs

## Technical Considerations
- Project checks: log-query Done-when item present; logical properties; tokens.

## Out of Scope
- Anything else on the two pages.

## Critical Questions
- Q: Remove the inbox clip even if the frame's rounded corners then show a child's square corner? A: decided by Planner (recommended): remove it, and give that child its own rounded corner or clip, so the look stays the same.

## Execution Notes
- behaviour: menu import is one column at every width.
- behaviour: what the inbox clip was holding in is now held by the child's own rule (filled in by the builder).
- size: 4–5 files.
- Caused-by 989: plan 989 kept the two-column desktop layout; the Human reversed it.
- Found: the clip only rounded the list's four corner cells (their white, hover and selected backgrounds are square) to the panel's `--radius-lg`. It never made a scroll area. Each corner cell now has its own radius (`inbox.page.scss`). The messages still scroll in `app-scroll-area`; the conversation list had no scroll area of its own before this plan and has none now (it scrolls with the page).
- evidence: `ng test` with the two `--include` specs -> exit 0, TOTAL: 46 SUCCESS.
- evidence: `pnpm run build` -> exit 0. `log-query --since=plan-start --level=error` -> exit 0, "SKIP: no database configured".
- evidence: `kit-checks` -> ok (9 checks); override, ledger, breadcrumbs, manifest, icons, native-select checks -> exit 0.
- BLOCKED: `node --test scripts/test/style-706.test.mjs scripts/test/style-989.test.mjs` -> exit 1 (pass 6, fail 1). `style-989.test.mjs:39` "the menu import has two columns from the desktop width" asserts the block this plan removes; the file is outside the scope. Needed: delete that test (lines 39-42) and the then-unused `menuImport` read only if nothing else uses it (lines 44-49 still do).
