# Plan 898 — Scroll rail shows no cut-off sliver of the last tab

Status: draft
Track: design
Depends-on: none
Snapshot: 3d42c165

## Problem Statement

The style check of 2026-12-14 on run branch `orch/pilot-w3` (slot wt-3, 51 pages; report
`C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\report.md`, screenshots beside it) found its biggest
shared problem in `app-scroll-rail` (`src/app/shared/scroll-rail/`): 48 L6 findings on 43 pages. At 375 and 768 px the
rail of tabs/pills (`app-scroll-rail.scroll-rail.nav-pills > .sr-frame.has-frame > .sr-scroller > a.nav-pill`) shows
only a 1–20 px sliver of the last pill at the inline-end edge, and on phones it scrolls with no scroll-snap. The house
rule (`house-scroll`, `docs/agent/house-style.md`) is: on phones the rail snaps per item and never shows a cut sliver
— either a whole item, or a clear fade/arrow that says "more".

## Goals & Success Criteria

Goal: on every page, the tab rail ends on a whole item or a clear "more" hint, and swiping it stops on an item.

Done when:
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/scroll-rail/scroll-rail.component.spec.ts` passes.
- [ui] `e2e/ui/898-1.spec.ts`: at 375 and 768 px on `/inventory/list` and `/inventory/count` → the scroller has `scroll-snap-type` with `x`, every pill has `scroll-snap-align` set, and the last pill that is partly visible shows at least 24 px or is hidden under the end fade/arrow (no 1–23 px sliver of a pill outside the fade).
- [human] Inventory page on a phone (360–390 px) · look at the tab chips under the title, then swipe them · the row ends on whole chips or on a soft fade with an arrow, and a swipe stops neatly on a chip.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
src/app/shared/scroll-rail/**
e2e/ui/898-1.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
src/app/shared/breadcrumbs.md
_shared/debt-baseline.json
```

## Read Scope

Entire repo. The report and screenshots in `C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — presentation only.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.
- INV-6: preserves — no AI call.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class; the fix lands in the one shared rail (family
  `scroll-area`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- house-scroll — applies — how: snap per item on phones, no cut sliver, end fade/arrow for "more"
- house-keyboard-focus — applies — how: a focused pill scrolls fully into view
- one-breakpoint-set — applies — how: any width rule uses the shared breakpoints, no literal px media query
- hints-in-tooltips — exception — why: no explanation text
- unsaved-changes-on-leave — exception — why: no form
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control
- empty-state-on-list — exception — why: no list
- loading-and-error-states — exception — why: no load path
- loader-centered — exception — why: no loader
- anchored-popup — exception — why: no floating box
- row-action-icons — exception — why: no row actions
- dropdown-opens-down — exception — why: no dropdown
- modal-centered — exception — why: no popup
- modal-scrollable — exception — why: no popup
- house-column-carousel — exception — why: not the column carousel
- tooltip-tap-dismiss — exception — why: no tooltip change
- unit-dropdown-add — exception — why: no unit dropdown
- live-summary — exception — why: no summary
- app-list-container — exception — why: not a list
- house-tooltip — exception — why: no tooltip change

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a user on a phone, I want the tab row to look finished and stop on a tab when I swipe it.

## Functional Requirements

### Must Have (P0)
- [ ] The rail scroller snaps per item (`scroll-snap-type: x mandatory` or `proximity`, each item `scroll-snap-align: start`) at phone and tablet widths.
- [ ] A partly hidden last item is covered by the existing end fade/arrow, or the rail pads its end so no 1–23 px sliver shows.
- [ ] Keyboard focus on a pill scrolls it fully into view.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new look: reuse the rail's existing fade/arrow (`sr-frame has-frame`). Logical properties only (RTL).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the tab rail stop on a whole item when swiped on a phone or tablet — scroll-snap on the scroller and items — src/app/shared/scroll-rail/**
- [x] A2: Hide the thin cut-off edge of the last tab behind the rail's fade or padding — end fade/arrow or end padding — src/app/shared/scroll-rail/**
- [x] A3: Prove it with a screen test at phone and tablet width — 898-1 — e2e/ui/898-1.spec.ts

## Technical Considerations
- The rail is shared by 43 pages; check `/inventory/list`, `/inventory/count`, `/settings`, `/menu-intelligence/<id>` visually in the builder's own screenshots.
- New files needed: `e2e/ui/898-1.spec.ts`.

## Out of Scope
- Other components' findings (plans 899–901).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-14, `תכתוב תוכניות תיקון לסטייל` + execute, after the style check of run pilot-w3 (533 findings, 122 visual).
- review (Architect + PM, Planner 2026-12-14): one shared component, fix once; no new pattern. open: none.
- round 2 (fresh builder from base e9937b5, review rev-1: items inside a wrapper did not snap): a rail whose one child is a wrapper that is not a button or link (floor view `.fv__strip`, event stage `.stage-row`) now snaps and measures the wrapper's children (`railItems()` in TS, `> :where(:only-child:not(button, a)) > *` in SCSS, phone + tablet via `$break-tablet-max`).
- design: the sliver is hidden by a mask on the scroller, measured in the component (only items showing under 24px), not by end padding — padding would not move the cut at rest. Keyboard focus (`:focus-visible`) scrolls a cut item fully into view.
- build: `ng test --include=…/scroll-rail.component.spec.ts` → exit 0, TOTAL: 28 SUCCESS (incl. wrapper snap + wrapper sliver).
- build: `e2e/ui/898-1.spec.ts` written, not run (no app or QA login in the builder's folder).
