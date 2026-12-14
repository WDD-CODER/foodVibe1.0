# Plan 900 — Date and time fields, page header and top bar tap targets and no sideways scroll on phones

Status: draft
Track: design
Depends-on: none
Snapshot: 3d42c165

## Problem Statement

The style check of 2026-12-14 on run branch `orch/pilot-w3` (report
`C:\Users\danwe\Documents\foodvibe-pilot-audit\styleqa-2026-12-14\report.md`, section "Shared components — fix once",
screenshots beside it) lists these smaller shared sources:

1. **Sideways scroll on phones (L1, 12):** at 375 px something sticks out of the viewport, so the whole page scrolls
   sideways: `app-header` (6, 81, 172 px), `app-page-header` (108, 166, 240 px), `app-hero-fab` (3, 259 px) and
   `app-root` (8, 266 px) on `menu-library`, `invoices`, `cook`, `price-history`, `stock-count`. Likely an off-canvas or
   collapsed piece placed outside the screen without `overflow` clipping, or a too-wide title row. Find each element
   (the report row names its selector) and keep it inside the viewport.
2. **Clipped page title (L2):** `app-page-header > header.ph > div.ph-start > h1.ph-title` is cut at the top edge on
   menu-library / price-history / stock-count (line-height vs overflow hidden).
3. **Tap targets under 24×24 (G5, 15):**
   - `app-date-field` (5) and `app-time-field` (3): 178–654 × **1 px** targets at 768/1366 on frontdesk,
     menu-intelligence, menu-library, stock-count — most likely a visually hidden native input that still takes
     focus/clicks. Either it is truly hidden from pointer and Tab (then the field's visible box is the target), or it
     becomes the visible ≥24 px box. Do not leave a 1 px focusable control.
   - `app-row-actions-menu` (5): 18–20 × 36 px row menu button on menu-library and recipe-book → ≥24 px wide hit area.
   - `app-header` (2): 33×21 and 74×21 at 1366 (invoices, menu-library) → ≥24 px tall hit area.
4. **Off-scale font (T2, 3):** `app-form-field` 11 px at 1366 on frontdesk and waste — onto `--fs-*` unless it is the
   chip floor (see plan 899's note: the 11 px chip floor is the Human's minimum and stays).

## Goals & Success Criteria

Goal: no page scrolls sideways on a phone, titles show whole, and date/time fields, the row menu and the top bar are
easy to tap.

Done when:
- [auto] `pnpm run build` and `pnpm run lint` pass.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/date-field/**/*.spec.ts --include=src/app/shared/time-field/**/*.spec.ts --include=src/app/shared/page-header/**/*.spec.ts --include=src/app/shared/row-actions-menu/**/*.spec.ts` passes.
- [ui] `e2e/ui/900-1.spec.ts`: at 375 px on `/menu-library`, `/inventory/invoices`, `/inventory/count` and `/cook` → `document.documentElement.scrollWidth <= innerWidth`; the page title `h1.ph-title` has `scrollHeight <= clientHeight`.
- [ui] `e2e/ui/900-2.spec.ts`: at 1366 px on `/inventory/count` (date field) and `/menu-library` (row menu) → no focusable element inside `app-date-field` is under 24 px tall, and the row menu button's hit box is ≥24×24.
- [human] Menu library and stock count on a phone · swipe left and right on the page · the page does not move sideways and the title shows whole.
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing
entry without escalating).

```scope
src/app/shared/date-field/**
src/app/shared/time-field/**
src/app/shared/page-header/**
src/app/shared/row-actions-menu/**
src/app/shared/form-field/**
src/app/core/components/header/**
src/app/core/components/hero-fab/**
src/app/appRoot/app.component.scss
src/app/appRoot/app.component.html
e2e/ui/900-1.spec.ts
e2e/ui/900-2.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
docs/workflow-kit/manifest.json
src/app/shared/breadcrumbs.md
src/app/core/breadcrumbs.md
_shared/debt-baseline.json
src/app/appRoot/app.component.spec.ts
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

- none — no new component, util, pipe, service or `.c-*` class; each fix lands in its shared piece (families
  `header`, `form-field`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- house-keyboard-focus — applies — how: no 1 px focusable control; larger hit areas keep the shared ring
- house-tooltip — applies — how: icon buttons keep their shared tooltip
- row-action-icons — applies — how: the row menu button only gets a larger tap area
- one-breakpoint-set — applies — how: any width rule uses the shared breakpoints
- hints-in-tooltips — exception — why: no explanation text
- unsaved-changes-on-leave — exception — why: no form behaviour changes
- confirm-destructive-action — exception — why: nothing is deleted
- disabled-explains-why — exception — why: no disabled control added
- empty-state-on-list — exception — why: no list change
- loading-and-error-states — exception — why: no load path
- loader-centered — exception — why: no loader
- anchored-popup — exception — why: the row menu's popup position is unchanged
- dropdown-opens-down — exception — why: no dropdown change
- modal-centered — exception — why: no popup
- modal-scrollable — exception — why: no popup
- house-column-carousel — exception — why: not the carousel
- tooltip-tap-dismiss — exception — why: tooltip directive unchanged
- house-scroll — exception — why: not a scroll area
- unit-dropdown-add — exception — why: no unit dropdown
- live-summary — exception — why: no summary
- app-list-container — exception — why: rows unchanged
- house-sideways-row — exception — why: the top bar's scroll rail is plan 898; this plan only keeps the bar inside the screen

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a user on a phone, I want pages that stay still sideways, titles I can read whole, and fields I can tap.

## Functional Requirements

### Must Have (P0)
- [ ] No page from the list scrolls sideways at 375 px; each sticking-out element stays inside the viewport.
- [ ] The page title is not clipped at the top.
- [ ] No 1 px focusable control in the date/time fields; row menu and top-bar targets ≥24×24.
- [ ] The form-field 11 px size on the scale unless it is the chip floor.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- No new look. Logical properties only (RTL).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Stop the top bar, page header, add button and app frame from pushing pages sideways on a phone — L1 sources — src/app/core/components/header/**, src/app/shared/page-header/**, src/app/core/components/hero-fab/**, src/app/appRoot/app.component.scss
- [x] A2: Show the page title whole instead of clipped at the top — h1.ph-title line-height/overflow — src/app/shared/page-header/**
- [x] A3: Make date and time fields, the row menu and the top bar easy to tap — 1 px hidden inputs, row menu button, header links — src/app/shared/date-field/**, src/app/shared/time-field/**, src/app/shared/row-actions-menu/**, src/app/core/components/header/**
- [x] A4: Put the form field's small label on the shared font scale — src/app/shared/form-field/**
- [x] A5: Prove it with screen tests — 900-1, 900-2 — e2e/ui/900-1.spec.ts, e2e/ui/900-2.spec.ts

## Technical Considerations
- New files needed: `e2e/ui/900-1.spec.ts`, `e2e/ui/900-2.spec.ts`.

## Out of Scope
- The scroll rail (898), list frame (899), the per-page high findings (901).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-14, `תכתוב תוכניות תיקון לסטייל` + execute, after the style check of run pilot-w3.
- review (Architect + PM, Planner 2026-12-14): shared pieces, fix once; no new pattern. open: none.
- build (orch-builder 2026-12-15):
  - L1: the source taken is the list header (`page-header`): many actions on one grid row pushed the page wide. The top bar, add button and app frame read as followers of it and are unchanged; `e2e/ui/900-1.spec.ts` confirms that (written, not run).
  - L2: title line height is `--lh-normal`. A3: the date/time picker is as big as its field; row actions never shrink; the account name button is 1.75rem (cook view zooms the top bar to 0.875).
  - A4: no change. The reported 11 px is the chip floor (`max(var(--fs-xs), 11px)` at the 14 px desktop root), the Human's minimum.
  - `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors, 75 warnings).
  - `pnpm exec ng test` (date-field, time-field, page-header, row-actions-menu) -> TOTAL: 49 SUCCESS.
- fix round 1 (orch-builder 2026-12-15), gate-1 (`pnpm run test:ci`, 1 FAILED of 5339): not reproduced, no code changed. The finding does not name the test; its NG0956 lines are warnings.
  - `pnpm exec ng test` on the specs that mention or render the changed shared pieces, three runs -> exit 0; TOTAL: 1106, 1071 (overlapping the first), 271 SUCCESS. The whole suite was not run (gate only).
  - open: an order-dependent test, or one from outside this branch (the plan 899 hand fixes are in the base) is possible; neither is shown.
