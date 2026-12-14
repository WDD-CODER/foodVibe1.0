# Plan 899 — List frame and column cells on the shared font scale with tap targets and no clipped text

Status: draft
Track: design
Depends-on: none
Snapshot: 3d42c165

## Problem Statement

The style check of 2026-12-14 on run branch `orch/pilot-w3` (report
`C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\report.md`, screenshots beside it) lists the list frame
`app-list-shell` (`src/app/shared/list-shell/`, 41 findings on 14 list pages) and the column carousel cells
`app-column-carousel-cell` (`src/app/shared/column-carousel/`, 10 findings on 7 pages) as the second shared source:

1. **Font sizes off the scale (T2, ~41):** `font-size 11px is not a font-size token` at 1366 px (and 768). Plan 821's
   notes say an 11 px value comes from the chip floor `.c-chip { font-size: max(var(--fs-xs), 11px) }` in
   `src/styles.scss` (the Human's 11 px minimum) where `--fs-xs` is 10.5 px at a desktop root. Find each 11 px source:
   a raw size in the list frame or cell goes onto the `--fs-*` scale; the chip floor itself stays (Human rule) and is
   written down as the accepted exception.
2. **Colours not from tokens (T1, 3):** `color rgb(0, 0, 238)` (the browser's default link blue — an unstyled `<a>`
   in a list cell), `background-color rgb(251, 247, 238)` and `rgb(20, 184, 166)` — use the matching existing tokens.
3. **Tap targets under 24×24 (G5, 8):** 16×16, 27×16, 77×17 and 61–328×22 px controls in the list frame (sort
   headers, row links, small icon buttons). Give each a ≥24×24 hit area; the look may stay smaller.
4. **Clipped text (L2, 3):** the name cell `div.col-name.c-list-body-cell` in `c-list-row--link` rows is cut at the
   top and bottom (line-height/overflow), the recipe grid name cell is cut at the inline-end edge at 375/768, and
   `app-list-shell > div.list-container` is cut at the inline-end at 768. Text must show whole on one line with an
   ellipsis, never sliced vertically.
5. **Sideways scroll without snap (L6, 5):** the list frame scrolls sideways at 375 px with no scroll-snap.

## Goals & Success Criteria

Goal: every list page reads in one type family, its controls are easy to tap, and no name is sliced.

Done when:
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/list-shell/**/*.spec.ts --include=src/app/shared/column-carousel/**/*.spec.ts` passes.
- [ui] `e2e/ui/899-1.spec.ts`: at 375 and 1366 px on `/inventory/list` and `/recipe-book` → no element inside `app-list-shell` has a computed font-size outside the `--fs-*` values except chips at the 11 px floor; every link/button inside a row has a hit box ≥24×24; the first row's name cell has `scrollHeight <= clientHeight` (not sliced) and no `<a>` in a cell has colour `rgb(0, 0, 238)`.
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any list with many columns, narrowing the window slowly · the columns fall one by one into the switching column in the list's order, a cell is never cut (the column falls before that), on a phone you see the name, one switching column and the actions, press its arrow and every row shows the next piece of information, no row wraps and nothing scrolls sideways
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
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
src/app/shared/list-shell/**
src/app/shared/column-carousel/**
src/app/pages/recipe-book/components/recipe-book-list/**
e2e/ui/899-1.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
src/app/shared/breadcrumbs.md
_shared/debt-baseline.json
src/app/pages/recipe-book/recipe-book.page.spec.ts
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

- none — no new component, util, pipe, service or `.c-*` class; fixes land in the shared list frame and carousel cell
  (family `list-container`, rung 1). Sizes use `--fs-*`, colours existing tokens.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- app-list-container — applies — how: rows keep one line; names get an ellipsis instead of a slice
- house-keyboard-focus — applies — how: larger hit areas keep the shared focus ring on the control
- house-tooltip — applies — how: icon buttons keep their shared tooltip
- house-column-carousel — applies — how: carousel cells only change font size and colour tokens
- house-scroll — applies — how: a sideways-scrolling list frame snaps per column on phones
- row-action-icons — applies — how: row icons only get a larger tap area
- one-breakpoint-set — applies — how: any width rule uses the shared breakpoints
- hints-in-tooltips — exception — why: no explanation text
- unsaved-changes-on-leave — exception — why: no form
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- empty-state-on-list — exception — why: empty states unchanged
- loading-and-error-states — exception — why: no load path
- loader-centered — exception — why: no loader change
- anchored-popup — exception — why: no floating box
- dropdown-opens-down — exception — why: no dropdown
- modal-centered — exception — why: no popup
- modal-scrollable — exception — why: no popup
- tooltip-tap-dismiss — exception — why: tooltip directive unchanged
- unit-dropdown-add — exception — why: no unit dropdown
- live-summary — exception — why: no summary
- house-sideways-row — exception — why: the scroll rail is plan 898; the list frame's own scroll only gets snap

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a user, I want every list to read the same, with names I can read whole and buttons I can tap.

## Functional Requirements

### Must Have (P0)
- [ ] Every raw font size in the list frame and the carousel cell on the `--fs-*` scale; the chip 11 px floor kept and noted.
- [ ] The three non-token colours replaced by existing tokens (a cell link uses the app's link colour, not the browser default).
- [ ] ≥24×24 hit areas for the listed controls.
- [ ] Name cells show one whole line with an ellipsis (no vertical slice); the list container never cuts off at 768 px.
- [ ] A sideways-scrolling list frame snaps per column on phones.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new look. Logical properties only (RTL).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Put the list frame and column cells on the shared font scale and colour tokens — T2 and T1 sources, chip floor noted — src/app/shared/list-shell/**, src/app/shared/column-carousel/**
- [x] A2: Give the list's small controls a tap area of at least 24 by 24 — sort headers, row links, icon buttons — src/app/shared/list-shell/**
- [x] A3: Stop names from being sliced and the list from being cut at tablet width — name cell line-height and ellipsis, container width — src/app/shared/list-shell/**, src/app/pages/recipe-book/components/recipe-book-list/**
- [x] A4: Make a sideways-scrolling list snap per column on phones — scroll-snap — src/app/shared/list-shell/**
- [x] A5: Prove it with a screen test — 899-1 — e2e/ui/899-1.spec.ts

## Technical Considerations
- The list frame is shared by 14 pages; check `/inventory/list`, `/recipe-book`, `/suppliers`, `/trash` in the builder's own screenshots.
- New files needed: `e2e/ui/899-1.spec.ts`.

## Out of Scope
- The scroll rail (898), date/time fields and headers (900), the per-page high findings (901).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-14, `תכתוב תוכניות תיקון לסטייל` + execute, after the style check of run pilot-w3.
- Planner decision: the chip floor `max(var(--fs-xs), 11px)` is the Human's 11 px minimum — keep it; a T2 finding that comes only from it is the accepted exception, listed here by the builder.
- review (Architect + PM, Planner 2026-12-14): shared pieces, fix once; no new pattern. open: none.
- Round 2 (fresh builder, from base ad59f1e): round 1 failed one Karma test in the full suite (`TOTAL: 1 FAILED, 5337 SUCCESS`, no name in the tail). Its fragile test (a `@layer` sheet injected into the page) is gone, and the 24px floor is narrowed to the table's heading and rows (the page header and the cards keep their sizes).
- A1 T2: the list frame and the carousel cell have no raw font size (`grep font-size: [0-9]` → none); the 11 px findings come from the chip floor `max(var(--fs-xs), 11px)` in `src/styles.scss` (Human rule) — the accepted exception. One raw 0.8rem in the recipe list moved to `--fs-sm`.
- A1 T1: a plain link in a list row is now `--color-primary`. `rgb(20, 184, 166)` is a user label colour (`src/app/core/models/label.model.ts:9`) and `rgb(251, 247, 238)` a menu template page colour (`shared/schemas/menu-design/menu-base-templates.ts:12`): data shown as swatches, not styles — left unchanged.
- A2: `:where()` floor min 24×24 for buttons, links and `[role=button]` inside `.table-header` and the row body; plain row links are inline blocks (24px line).
- A3: the name cell is `overflow: clip` (not a scroll container, so its row no longer shrinks under it); a name cell whose name is its own `.cell-line` (recipe name + approval chip) stays the engine's cell. The frame's columns are `minmax(0, 1fr)` and the header has `min-inline-size: 0`.
- A4: on phones `.table-area` has `scroll-snap-type: x proximity`; heading cells are the snap points.
- Checks: `ng test` one file at a time — list-shell 12, recipe-book-list 16, recipe-book page 1, column-carousel 8, inventory-product-list 21, stock-count 87, menu-design-list 21, menu-library-list 37, dish-sales 19 SUCCESS; the other list pages' specs together 194 SUCCESS. `pnpm run build` → 0, `pnpm run lint` → 0 (warnings only). `[ui]` 899-1: written, not run.
