# Plan 1000 — Small phones keep less empty space under lists, and lists lose the line under their header

Status: draft
Track: fix
Depends-on: 992
Caused-by: unknown
Snapshot: ecd14120df977acf740b1e6abfb05a2ade9849f0
Source: the Human's card replies on run style-fixes-1, 2026-12-23: "add a new breakpoint of 390px, in it the --bottom-bar-h should be calc(1.5rem + env(safe-area-inset-bottom, 0px)) instead — just making sure the only thing it affects is the space of the lists from the bottom"; ".list-header — remove the border-block-end: its redundant"

## Problem Statement

**1. Space under the content on a small phone.** On a phone (≤ `$break-phone-max`, 599 px) the page reserves room at its bottom for the fixed tab bar and for the lane of the round button above it:
- `src/app/appRoot/app.component.scss`: `.app-content { padding-block-end: calc(var(--bottom-bar-h) + var(--fab-lane)) }`.
- `src/app/shared/list-shell/list-shell.component.scss` (phone block, about line 495): the list card's height is `calc(100dvh - 2 * var(--space-3) - var(--bottom-bar-h) - var(--fab-lane))`, and the same value is the `max-block-size` of the card view.
- `src/styles.scss` (about line 2797): `--bottom-bar-h: calc(3.5rem + env(safe-area-inset-bottom, 0px)); --fab-lane: 4.75rem;`.

The Human wants less of that space on a small phone: the bar's share becomes `calc(1.5rem + env(safe-area-inset-bottom, 0px))` instead of 3.5rem.

The Human asked whether changing `--bottom-bar-h` affects only the space under lists. **It does not.** `--bottom-bar-h` is also read by `src/app/core/utils/viewport-placement.util.ts` (`bottomBarHeight()`), which decides whether a dropdown or popup has room to open downwards without going under the tab bar. Lowering the variable would let popups open 2rem under the real bar. The bar's own height does not come from the variable (`header.component.scss` sizes `.bottom-nav` by its items).

So this plan does **not** change `--bottom-bar-h`. It adds one new variable, `--page-end-bar`, for the bottom space only. It equals `var(--bottom-bar-h)` on every phone, and on a small phone it is `calc(1.5rem + env(safe-area-inset-bottom, 0px))`. The two space rules above (page padding and list card height) read `--page-end-bar` instead of `--bottom-bar-h`. Popup placement and the bar stay exactly as they are.

**2. The line under a list's header.** `.list-header` in `list-shell.component.scss` (about line 102) draws `border-block-end: 1px solid var(--border-default)` between the search/filter row and the list card. The Human calls it redundant: the card already has its own edge. The line goes, and the spacing the line divided is kept as one even gap (the tablet block's `margin-block-end: 1rem` comment "search · 1rem · divider · 1rem · card" becomes "search · gap · card"; the gap must not double).

## Goals & Success Criteria

Goal: on a small phone, pages and list cards end 2rem closer to the bottom bar (the bar's share of the space is `1.5rem + safe area`), while popups still keep clear of the bar. Lists have no line under their header row at any width, and the gap there stays even.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/list-shell.component.spec.ts --include=src/app/core/utils/viewport-placement.util.spec.ts` passes, with these new cases: (1) the computed `border-block-end-width` of `.list-header` is `0px`; (2) with `--page-end-bar` set to `24px` and `--bottom-bar-h` to `56px` on the document at phone width, the list card's height uses 24px (its computed `block-size` is 32px more than with both at 56px); (3) `viewport-placement`'s existing bottom-bar case still reads `--bottom-bar-h` (unchanged at 56px gives the same result as before).
- [auto] `node --test scripts/test/breakpoints-no-literals.test.mjs` passes (no width is typed in a media query).
- [auto] `grep -n "padding-block-end: calc(var(--page-end-bar) + var(--fab-lane))" src/app/appRoot/app.component.scss` prints one line.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Inventory (`/inventory`), small phone width (the width agreed in the Critical Question) · scroll to the end of the list · the list card ends a little above the round button's lane, about 2 cm less empty space under it than before; at 414 px wide the space is as before.
- [human] Any list page (`/suppliers`, `/inventory`, `/clients`), 360 px and 1440 px · look between the search/filter row and the list card · there is no thin line; the gap between them looks even, not doubled.
- [human] Recipe builder (`/recipe-builder`), small phone width · open a dropdown near the bottom of the screen (for example the unit select of the last ingredient row) · it opens upwards or stays fully above the bottom bar, never under it.

## Execution Mode
- Parallel: no. Depends on 992, which changes `list-shell.component.scss` and its spec; this plan runs after 992 on the same run branch.
- Concurrent plans: none.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/appRoot/app.component.scss
src/app/shared/list-shell/list-shell.component.scss
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/app/core/styles/_breakpoints.scss
src/app/core/utils/breakpoints.ts
scripts/test/breakpoints-no-literals.test.mjs
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. Shell and shared-list styles plus one CSS variable; no route, server, data or permission change.

## Reuse Check

- none — no new component, util or `.c-*` class. One new CSS custom property, `--page-end-bar`, beside `--bottom-bar-h` and `--fab-lane` in the same `:root` block family.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — applies — how: the small-phone rule uses the project's named breakpoint variable, never a typed width; see the Critical Question for which step
- hints-in-tooltips — exception — why: no hint is touched
- dropdown-opens-down — applies — how: popup placement keeps reading the real bar height (`--bottom-bar-h` unchanged), so dropdowns still open down only when there is room above the bar (third [human] card)
- unsaved-changes-on-leave — exception — why: no form is touched
- empty-state-on-list — exception — why: the empty state is not touched
- unit-dropdown-add — exception — why: not touched
- app-list-container — applies — how: the shared list shell is changed once, and every list page follows
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: no control changes
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — exception — why: the list's scroll area keeps its behaviour; only its height on a small phone grows by 2rem
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: not touched
- loader-centered — exception — why: not touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef on a small phone, I want lists to use more of the screen so that I see more rows before scrolling.
- As a chef, I want the list header and the list to read as one block, without a line between them.

## Functional Requirements

### Must Have (P0)
- [ ] `src/styles.scss` (append-only: add, don't rewrite): in the phone `:root` block's family add `--page-end-bar: var(--bottom-bar-h)` (phone), and a new small-phone `:root` block setting `--page-end-bar: calc(1.5rem + env(safe-area-inset-bottom, 0px))`. `--bottom-bar-h` and `--fab-lane` keep their values.
- [ ] `app.component.scss`: the phone padding becomes `calc(var(--page-end-bar) + var(--fab-lane))`.
- [ ] `list-shell.component.scss`: the two phone height formulas read `var(--page-end-bar)`; `.list-header` loses `border-block-end`, and the gap between the header and the card stays one even step at every width (fix the tablet `margin-block-end` and its comment).
- [ ] `viewport-placement.util.ts` is not changed; its spec gets the guard case (3).
- [ ] The small-phone step moves to 390 px (Critical Question): `$break-phone-small-max: 390px` in `src/app/core/styles/_breakpoints.scss`, in the declaration at the top of `src/styles.scss`, and in `src/app/core/utils/breakpoints.ts`; the breakpoints test keeps the three equal. Changing that one existing value in the `src/styles.scss` hotspot is approved by this plan (no escalation needed); update the comment's "small phone up to 389px, phone 390–599px" to "up to 390px, phone 391–599px".

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — every list page built on the shared list shell (`/inventory`, `/suppliers`, `/clients` and the rest)
- No dictionary key is added.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add a separate bottom-space value so small phones get less empty space without moving popups — src/styles.scss (append), breakpoint per the Critical Question
- [x] A2: Make the page padding and the list card height use the new value — src/app/appRoot/app.component.scss, src/app/shared/list-shell/list-shell.component.scss
- [x] A3: Remove the line under the list header and keep the gap below it even — src/app/shared/list-shell/list-shell.component.scss
- [x] A4: Cover the line, the new space and the unchanged popup rule with specs — list-shell and viewport-placement specs

## Technical Considerations
- `--bottom-bar-h` keeps its meaning ("what the fixed bottom bar covers"), so `viewport-placement.util.ts` stays correct. Only the two places that reserve space read the new variable.
- With 1.5rem + safe area + the 4.75rem lane, the content still ends above the bar (3.5rem). The round button's lane shrinks by 2rem in practice, so the last row can sit a little under the round button while it is shown; plan 991 hides the button while the page scrolls. Accepted by the Human's request.
- Project checks: log-query Done-when item present; logical properties; tokens; no typed widths in media queries.

## Out of Scope
- The bottom bar's own height and look.
- The round button's lane on bigger phones.

## Critical Questions
- Q: Which phones get the smaller space? A: decided by Planner (recommended; the Human did not pick, 2026-12-23 — change it before the run if wrong): **≤ 390 px**, so 390 px-wide phones (most current iPhones) are included: the project's small-phone step (`$break-phone-small-max`, now 389 px) moves to 390 px, which also moves the two existing small-phone rules (product form, stock count) by 1 px. The other choice is to keep the step at ≤ 389 px, which leaves 390 px phones unchanged.

## Execution Notes
- behaviour: popups keep reading the real bar height; only the page's end space and the list card height use the smaller value.
- behaviour: the gap that the line split in two becomes one even gap.
- behaviour: the small-phone step moves from 389 px to 390 px (`$break-phone-small-max` in `_breakpoints.scss`, the top of `src/styles.scss` and `breakpoints.ts`), so 390 px phones get the smaller space; Planner's recommendation, not yet confirmed by the Human.
- size: about 7 files.
- scope: breakpoints.spec.ts (beside breakpoints.ts) updated 389 to 390. ng test 3 specs: 51 SUCCESS; breakpoints node test pass; build exit 0.
