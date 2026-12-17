# Plan 907 — Platform page on the shared list frame, and menu import match chips spaced as asked

Status: active
Track: design
Depends-on: none
Snapshot: 6d0e3d87

## Problem Statement

Card replies of 2026-12-15:

- Platform (`/platform`): "platform-grid-scroll c-glass-panel - why is this not using the app's list container to have
  the same shared behaviour?" `src/app/pages/platform-dashboard/platform-dashboard.page.html` ~74-257 builds its own
  `.platform-grid[role=table]` with older `appColumnSlide` slides instead of `app-list-shell` and `*appFallColumn`.
- Card ㉑ (menu import `/recipe-book/import`): the Human set, in the browser,
  `.c-chip-group.c-chip-group--tight { gap: var(--space-1); padding-block: 5px; margin-inline-start: 50px; }` and said
  "update accordingly". That group is the match chips `.menu-import__matches`
  (`pages/recipe-book/components/menu-import/menu-import.component.html` ~192).

## Goals & Success Criteria

Goal: the platform business list behaves like every other list, and the menu import match chips sit where the Human placed them.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/platform-dashboard/**/*.spec.ts --include=src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts` passes.
- [ui] `e2e/ui/907-1.spec.ts`: as a platform admin on `/platform`, the business list is an `app-list-shell` with a header and rows; at 375 px the page has no sideways scroll. (Skips when the QA owner is not a platform admin, as 799-2 does.)
- [human] Platform page · look at the business list on a computer and on a phone · it looks and behaves like the products list: same frame, columns that fold into one switching column, actions at the end.
- [human] Menu import · read a menu so matches show · the match chips sit indented under their dish with the small gap and padding you set.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] the list's page with no items · open the page · a message says the list is empty
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own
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
src/app/pages/platform-dashboard/**
src/app/pages/recipe-book/components/menu-import/**
e2e/ui/907-1.spec.ts
src/app/pages/breadcrumbs.md
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
_shared/debt-baseline.json
src/app/shared/loader/loader.component.scss
src/app/shared/loader/loader.component.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- platform business list — family: list-page — rung: 1 — why: moves the page onto app-list-shell and *appFallColumn; no new piece

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — applies — how: the shell's empty state when no business matches
- loading-and-error-states — applies — how: the shell's loader and error
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — applies — how: the platform list moves into app-list-shell with app-page-header
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — applies — how: columns fall into the carousel by the shared rule (*appFallColumn)
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — applies — how: row actions keep the shared icon buttons in the row actions menu
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — applies — how: the shell's centred loader

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As the platform admin, I want the business list to work like every list in the app.

## Functional Requirements

### Must Have (P0)
- [x] The platform business list renders inside `app-list-shell` (title, actions with the CSV button, header and body slots, `[columns]`), with `*appFallColumn` columns; stat tiles and the AI usage section stay outside the shell.
- [x] Menu import match chips: gap one space step, 5 px block padding and a 50 px inline-start indent, scoped to `.menu-import__matches` (the engine class `.c-chip-group--tight` is also used by the menu library and event logistics, which keep their look).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: list-page — platform dashboard business list.
- Decision (behaviour): the chip spacing is scoped to the menu import, not the shared engine class, so four other pages do not move; nearest tokens if the style guard refuses literal lengths.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] F1: Move the platform business list onto the shared list frame and its folding columns — list-shell slots and fall columns — src/app/pages/platform-dashboard/**
- [x] F2: Space the menu import match chips the way the Human set them — scoped rule on the matches group — src/app/pages/recipe-book/components/menu-import/**
- [x] F3: Prove the platform list frame with a screen test — 907-1 — e2e/ui/907-1.spec.ts

## Technical Considerations
- The shell sets its height to the viewport minus chrome: keep the tiles above it, or move them into the shell header slot.

## Out of Scope
- New platform features.

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-15, card replies on the combined pilot-w3 + style-w3 validation list (wt-3, orch/style-w3), then "write the plans to all needed ... so I resume them one by one later".
- platform extra a, card ㉑.
- Loop 2026-12-17 (merges into orch/cardfix-w3 pre-approved by Dandan; main waits for his ok).
- F1: the list is `app-list-shell` (title, CSV in `shell-actions`, `[columns]` with 20 declared columns, `*appFallColumn` cells, the row actions menu). The name and actions stay; the front-desk detail falls first and the last activity last.
- behaviour: the totals sit in the shell's `shell-selection-bar` slot (under the header, inside the frame); on a phone they are one strip that slides sideways inside itself, so the list keeps the screen.
- behaviour: the filter panel holds a sort chip group (every sortable column); the header buttons still sort and reverse.
- behaviour: the actions column is 13rem so up to five actions stay on one line (80px wrapped them to two lines).
- Added: a failed business load now shows the shared error with a retry inside the list (it was a toast only).
- F2: unlayered `.menu-import__matches` x3 (outranks the unlayered engine rule without naming it; naming the engine raised the reuse ratchet): padding-block 5px, margin-inline-start 50px; the engine tight group already gives the one-step gap.
- F3: 907-1 runs with the admin flag on the session user and the admin endpoints answered in the browser (the QA user is not a platform admin; the shared database is untouched).
- Evidence: platform-dashboard/** + menu-import specs 130/130; UI 907-1 green 3/3 on 4203/3003; screenshots at 1440/1024/375 (one line per row, no sideways scroll at 375; the 7px at 1024 exists on /dashboard too, not this page); build ok; lint 0 errors; REUSE ok; kit-checks ok; breadcrumbs clean; log-query: the only errors since plan start are 503s my own probe mocks answered, none from a test run after the fix.
- Card reply 2026-12-17 ("modules too long to show on mobile, same behaviour as long rows"): the modules and front-desk cells use appNameFit: one line while it fits, else two smaller lines (clamped; the tooltip keeps the whole list). Evidence: platform specs 109/109, 907-1 green, 375px probe: long module lists is-two-lines, short ones one line.
- Remark 2026-12-17 (page loader is a white box in the middle of the screen): the Human approved the two loader files, added to the scope block. The overlay now paints the page background (kitchen glow fixed to the window), no card fill, shadow or blur. Evidence: overlay colour equals body at 1920, 375 and kitchen; header spec 35/35; build ok; lint 0 errors.
- Validated by the Human 2026-12-17: all cards of 904-907 and the two follow-up cards ("the cards are done").
