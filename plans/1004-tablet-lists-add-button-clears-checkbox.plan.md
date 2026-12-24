# Plan 1004 — Tablet lists: the round add button never covers a row checkbox

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: f23d5b19696a93db1616b293a7a864ed57bbf1d9
Source: the Human's card reply on run style-fixes-1, 2026-12-24 (card ⑥): "add another step of this to the break point from 599px-820px so the flame button won't cover the checkbox"

## Problem Statement

On a phone (≤599px) the list pages keep a lane at the bottom for the round add button (`app-hero-fab`). `src/styles.scss` sets `--fab-lane` and `--page-end-bar` inside `@media (max-width: $break-phone-max)`. `list-shell.component.scss` ends the list card above that lane, and `app.component.scss` pads `.app-content` by it. Plan 1000 added the shorter small-phone space (`--page-end-bar`, ≤389px).

From 600px up no lane is kept. Between about 600 and 820px the round button then floats over the last rows, and it covers a row's checkbox (`app-list-row-checkbox`). This happens on the list pages: `/inventory`, `/suppliers`, `/clients` and `/inventory/equipment`. The Human asked for the same bottom-space treatment there, so the last row's checkbox is never under the button.

The project has one breakpoint set of five steps (default `one-breakpoint-set`). Its files are `src/app/core/styles/_breakpoints.scss`, `src/app/core/utils/breakpoints.ts` and the `$break-*` names at the top of `src/styles.scss`, and `scripts/test/breakpoints-no-literals.test.mjs` keeps them equal. A new 820px step would change that default, so it is the Critical Question below.

## Goals & Success Criteria

Goal: on a tablet-width screen, the last row of every list page can be scrolled clear of the round add button, and its checkbox is fully tappable.

Done when:
- [auto] `node --test scripts/test/breakpoints-no-literals.test.mjs` passes.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include src/app/shared/list-shell/list-shell.component.spec.ts --include src/app/appRoot/app.component.spec.ts` passes. It includes new cases: in the tablet step, the list card's height subtracts `--fab-lane`, and `.app-content` pads by it.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Inventory (`/inventory`), 600 px wide · scroll to the last row · its checkbox sits fully above or beside the round add button and a tap on it ticks the row; the button covers no part of it.
- [human] Same page at 768 px and at 820 px · the same: the last row's checkbox is fully tappable, not under the button.
- [human] Suppliers (`/suppliers`), 600, 768 and 820 px · scroll to the last row · its checkbox is fully tappable beside the button.
- [human] Inventory (`/inventory`), 1440 px · scroll to the end · the list looks as before (no new empty band under it).
- [human] Inventory (`/inventory`), 360 px · the list's end space is as after plan 1000 (unchanged).

## Execution Mode
- Parallel: no. It touches `list-shell.component.scss` and the phone/tablet bottom-space rules plan 1000 just changed. It runs after run style-fixes-1 merges to main.
- Concurrent plans: none that touch list-shell or the bottom-bar variables.
- Isolated DB: no.
- No stored-data change.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts`: add to them,
never rewrite or remove an existing entry without escalating). For this plan, changing the existing phone bottom-chrome block in `src/styles.scss` (about line 2795, `--bottom-bar-h` / `--fab-lane` / `--page-end-bar`) is part of the work, not an escalation.

```scope
src/app/shared/list-shell/list-shell.component.scss
src/app/shared/list-shell/list-shell.component.spec.ts
src/app/appRoot/app.component.scss
src/app/appRoot/app.component.spec.ts
src/app/core/components/hero-fab/hero-fab.component.scss
src/app/core/styles/_breakpoints.scss
src/app/core/utils/breakpoints.ts
src/app/core/utils/breakpoints.spec.ts
scripts/test/breakpoints-no-literals.test.mjs
docs/workflow-kit/manifest.json
docs/agent/house-style.md
src/app/shared/breadcrumbs.md
src/app/core/breadcrumbs.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves. CSS variables and media queries only; no route, server, data or permission change. With Critical Question option 2, the `one-breakpoint-set` default changes. That is a product default, not an invariant, and it goes through the product-defaults skill.

## Reuse Check

- none — nothing new. It reuses the phone lane variables `--fab-lane` and `--page-end-bar` (plan 1000) and the breakpoint names in `_breakpoints.scss`. uses: `$break-tablet-max`, `$break-phone-max`, `--fab-lane`, `--page-end-bar`, `--bottom-bar-h`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- one-breakpoint-set — keeps (option 1) — why: the fix uses the existing tablet step; option 2 is the Critical Question and would change this default
- hints-in-tooltips — exception — why: no hint is touched
- dropdown-opens-down — exception — why: no dropdown is touched; popups keep reading --bottom-bar-h
- unsaved-changes-on-leave — exception — why: no form is touched
- empty-state-on-list — exception — why: the empty state is not changed
- unit-dropdown-add — exception — why: not touched
- app-list-container — keeps — why: the list container is the one that gets the end space
- row-action-icons — exception — why: not touched
- house-keyboard-focus — exception — why: no control changes
- disabled-explains-why — exception — why: no control is disabled
- house-tooltip — exception — why: not touched
- house-scroll — keeps — why: the list still scrolls in its own card
- tooltip-tap-dismiss — exception — why: not touched
- loading-and-error-states — exception — why: no screen loads differently
- loader-centered — exception — why: not touched

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef using a tablet, I want to tick the last item in a list, so that I don't have to fight the round add button sitting on top of it.

## Functional Requirements

### Must Have (P0)
- [ ] In the tablet step (option 1: 600–1023px), the list card ends above the round add button's lane. `--fab-lane` is defined for that step, and the list-shell `.table-area` rules that subtract it apply up to `$break-tablet-max`, not only on a phone.
- [ ] `.app-content` pads its end by the lane in the same step, so a page that is not a list also scrolls clear of the button.
- [ ] Do not add a bottom tab bar on a tablet. The tablet has none, so the tablet's `--page-end-bar` is only a small end space (safe area plus a little air), not `--bottom-bar-h`.
- [ ] Desktop (≥1024px) and phone (≤599px, with plan 1000's small-phone space) look exactly as before.
- [ ] Specs: new list-shell and app-component cases for the tablet step (see Done-when).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: recipe-list — the list page's end space at tablet widths; nothing else on the page changes.
- The empty space under the last row is just enough for the button plus a small gap: the same lane the phone uses (3.5rem button + 0.75rem gap + 0.5rem air).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep a lane for the round add button on tablet widths so list rows end above it — src/styles.scss (phone bottom-chrome block), src/app/core/styles/_breakpoints.scss only if option 2
- [x] A2: Make the list card and the page padding use that lane on tablets too — src/app/shared/list-shell/list-shell.component.scss, src/app/appRoot/app.component.scss
- [x] A3: Add tests that prove the tablet lane is kept and phone and desktop are unchanged — src/app/shared/list-shell/list-shell.component.spec.ts, src/app/appRoot/app.component.spec.ts, scripts/test/breakpoints-no-literals.test.mjs if option 2

## Technical Considerations
- Popups place themselves above `--bottom-bar-h` (`viewport-placement.util`); plan 1000 kept that variable for popups. Leave `--bottom-bar-h` as it is on a tablet (no bar), and only add the lane.
- The hero-fab's own position at tablet widths (`hero-fab.component.scss`) may need its inset matched to the lane; read it first.
- Project checks: logical properties; no typed widths in `@media` (use the `$break-*` names); log-query Done-when present.

## Out of Scope
- The round button's look or position on a phone or desktop.
- Any change to popups' placement.

## Critical Questions
- Q: How should the 600–820px range get the lane? Options: (1, recommended) do it inside the existing tablet step (600–1023px). Every tablet width keeps the lane, there's no new breakpoint, and `one-breakpoint-set` stays at five steps. (2) Add a sixth step, 600–820px, as the Human wrote. That changes the `one-breakpoint-set` default through the product-defaults skill, plus `_breakpoints.scss`, `breakpoints.ts`, the `$break-*` names in `src/styles.scss` and `breakpoints-no-literals.test.mjs`, and 821–1023px stays as today. A: (1) inside the existing tablet step 600–1023px, no new breakpoint (the Human, 2026-12-24).

## Execution Notes
- Base: written against run branch `orch/style-fixes-1` (plan 1000's `--page-end-bar`), which merges to main before this plan runs.
- behaviour: the tablet lane is the same size as the phone lane (option 1); the tablet gets no bottom tab bar.
- size: 4–6 files.
- Step 0: c269ec24 ok · 45d5518e ok · a4e0d273 ok · 83937019 ok · d718c2f3 ok · 9edde6f3 ok · e78f8ef8 ok (the lane variables and the list-shell rules this plan reads are present).
- On a tablet the lane comes off `.list-container`'s height, not `.table-area`'s: there the card fills a fixed-height grid row, so sizing the card itself would cut its last rows. The phone rules are unchanged.
- The tablet variables are added at the end of `src/styles.scss` (the part above the plan 720 marker is frozen). `hero-fab.component.scss` needed no change: 0.75rem inset + 3.5rem button fits in the 4.75rem lane.
- `pnpm exec ng test … --include list-shell.component.spec.ts --include app.component.spec.ts` → exit 0, TOTAL: 40 SUCCESS.
