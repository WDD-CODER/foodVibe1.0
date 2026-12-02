# Plan 811 — The supplier popup opens at its button like the nutrition box, every dropdown shows at most five rows inside its container, and event orders can choose the average

Status: draft
Depends-on: 810
Snapshot: a5f0e525

## Problem Statement

Dandan, 2026-12-02, validating 810 on wt-2 (`orch/cleanup-w1` @ 338039dc):

1. **② The supplier popup opens far from its button.** The recipe row's supplier list (`app-supplier-picker`) opens
   at the top of the window, far from the button. Wanted: exactly like the nutrition box
   (`src/app/shared/nutrition-badge/`) and the house tooltip — as close as possible to the pressed button, on the side
   with room; **a page scroll or a click outside closes it** (reverses 810 D96 "re-place on scroll instead of
   closing").
2. **The average row in that popup shows no amount.** «ממוצע (אוטומטי)» must show its price (the average) like the
   supplier rows show theirs.
3. **Every dropdown list shows at most 5 rows — app-wide.** The list may lie over other content of the same
   container, but never outside the container the field is in (a popup, a panel). Today, in the phone quick edit, the
   base-unit and category lists open all their options and make the popup scroll a long way. This replaces 807's
   "the popup grows to hold the whole open list": a list is capped at 5 rows (it scrolls inside with the app's
   arrows), floats over the content below it inside its container, and is kept within the container's box.
4. **④ Event supplier orders cannot choose the average.** In «הזמנות לספקים» the product's picker offers only the real
   suppliers; choosing «ממוצע (אוטומטי)» is missing or has no effect, so the line's price is always a supplier's.
   The user must be able to set a product back to the average price.

## Goals & Success Criteria

Goal: one floating-box behaviour for the supplier popup, one five-row rule for every dropdown, and a working average
choice in event orders.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: the supplier picker is
  placed by `placeInViewport` from its button's rect (list top within 12 px of the button's bottom or list bottom
  within 12 px of its top); a window scroll closes it; an outside pointer-down closes it; its auto row shows the
  average amount; `app-scrollable-dropdown` defaults to a 5-row max height; inside `app-modal-shell` a list is not
  taller than 5 rows and its box stays inside the shell body's box; supplier orders: choosing the auto row stores
  the average choice and the line's planned price becomes the average.
- [ui] `e2e/ui/811-1.spec.ts`: recipe builder, a row near the middle of the window → press the supplier button → the
  list's nearest edge is within 12 px of the button and the auto row shows an amount; scroll the page → the list is
  gone.
- [ui] `e2e/ui/811-2.spec.ts`: phone 390×700 quick-edit popup → open «יחידת בסיס», then «קטגוריה» → each shows at most
  5 options in view, and the list's box lies inside the popup's box.
- [ui] `e2e/ui/811-3.spec.ts`: a product form or any page list with more than 5 options → open the dropdown → at most
  5 options in view, the rest scroll inside with no native scroll bar.
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side
- [human] Event menu → «הזמנות לספקים» → a product's supplier icon → choose «ממוצע (אוטומטי)» · the line's price is
  the average again and the planned cost follows.

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 810.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/supplier-picker/**
src/app/shared/scrollable-dropdown/**
src/app/shared/chip-search-dropdown/**
src/app/shared/custom-select/**
src/app/shared/custom-multi-select/**
src/app/shared/search-combobox/**
src/app/shared/client-picker/**
src/app/shared/modal-shell/**
src/app/shared/nutrition-badge/**
src/app/shared/quick-edit-product-panel/**
src/app/core/utils/viewport-placement.util.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/app/core/directives/**
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/pages/menu-intelligence/components/supplier-orders/**
src/styles.scss
_shared/product-defaults.md
public/assets/data/dictionary.json
e2e/ui/811-1.spec.ts
e2e/ui/811-2.spec.ts
e2e/ui/811-3.spec.ts
e2e/ui/781-1.spec.ts
e2e/ui/787-1.spec.ts
e2e/ui/807-1.spec.ts
e2e/ui/809-1.spec.ts
e2e/ui/810-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the event's price choice saves through the existing event save path (810/805 `supplierMoves`).
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Placement: `placeInViewport` as
  `nutrition-badge` uses it (family `tooltip`, rung 1). Five rows: a default of the shared `app-scrollable-dropdown`
  (family `pickers`, rung 1). Average choice: the existing supplier picker and `supplierMoves` entry (family
  `pickers` / `helpers`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- anchored-popup — applies — how: the supplier list is placed from its button with `placeInViewport` exactly as nutrition-badge, closes on scroll and outside click
- dropdown-opens-down — applies — how: rule text updated: lists show at most 5 rows, float over the content of their own container and never leave it (replaces "the popup grows to hold the whole list")
- house-tooltip — exception — why: no new tooltip; the picker keeps 810's tooltip surface
- unsaved-changes-on-leave — applies — how: the event's average choice is part of the event's unsaved state as other supplier moves
- confirm-destructive-action — exception — why: nothing is deleted
- house-keyboard-focus — exception — why: keyboard handling unchanged
- hints-in-tooltips — exception — why: no new explanation text
- disabled-explains-why — exception — why: no new disabled control
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no `@media` rule is added
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want the supplier popup right at the button I pressed, gone when I scroll or click away.
- As a chef on a phone, I want every list short (5 rows) so the popup does not become a long scroll.
- As a planner, I want to put a product back on the average price in the event orders.

## Functional Requirements

### Must Have (P0)
- [ ] Supplier picker: placed from the button's rect with `placeInViewport` (below when it fits, else above), the
  same way and distance as `nutrition-badge`; find and fix why it lands at the top of the window (e.g. the top-layer
  element's containing block, an offset parent, a missing re-measure after render); a page scroll or an outside
  pointer-down closes it (remove 810's re-place-on-scroll).
- [ ] The auto row shows its amount: the average price (via `chooseSupplier(...).pricePerBaseUnit` with
  `basis: 'average'`), formatted like the supplier rows.
- [ ] `app-scrollable-dropdown`: default max height = 5 option rows (measured row height, not a fixed 40 px when
  possible); every picker that does not set its own smaller cap gets it.
- [ ] Inside `app-modal-shell` (and any panel container): the list is absolutely positioned over the content below
  the field (no longer in-flow), capped at 5 rows, and kept inside the container's box (if there is not room below
  within the container, the container scrolls so it fits — `revealBelow` on the container — never outside it).
  Remove 807's `.modal-shell-body .c-dropdown__list { max-height: none }` lift and 809's `keepCap` special case,
  since every list is now capped.
- [ ] Update the `dropdown-opens-down` entry in `_shared/product-defaults.md` (rule, how, card) to the new wording:
  at most 5 rows, floats over its own container's content, never outside the container.
- [ ] Supplier orders: the picker offers «ממוצע (אוטומטי)»; choosing it stores the average choice (805's
  `PRICE_CHOICE_FROM` entry) or removes the supplier pick so the line returns to the average; the line's price and the
  planned cost follow.
- [ ] Update earlier specs whose assertions the new behaviour changes (781-1, 787-1, 807-1, 809-1, 810-2) only as needed.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Same distance from the button as the nutrition box; same arrow side logic.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Open the supplier popup right at its button and close it on scroll or outside click, with the average amount — placeInViewport like nutrition-badge; 811-1 — src/app/shared/supplier-picker/**, e2e/ui/811-1.spec.ts
- [x] A2: Cap every dropdown at five rows that float inside their own container — scrollable-dropdown default, modal-shell rules, default text; 811-2, 811-3 — src/app/shared/scrollable-dropdown/**, src/app/shared/chip-search-dropdown/**, src/app/shared/custom-select/**, src/app/shared/modal-shell/**, src/styles.scss, _shared/product-defaults.md, e2e/ui/811-2.spec.ts, e2e/ui/811-3.spec.ts
- [x] A3: Let event supplier orders set a product back to the average price — auto row in the picker, stored choice, planned cost; spec — src/app/pages/menu-intelligence/components/supplier-orders/**, src/app/core/engine/event-plan.engine.ts

## Technical Considerations
- A1: 810 moved the list to the top layer; a fixed/top-layer element needs viewport coordinates from
  `getBoundingClientRect()` of the button measured after the list renders. Compare with nutrition-badge line by line.
- A2: a list inside a scrolling container must not be clipped by the container's overflow; keep it within the
  container by placement, not by `overflow: visible` on the container.
- New files needed: `e2e/ui/811-1.spec.ts`, `e2e/ui/811-2.spec.ts`, `e2e/ui/811-3.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- How orders choose suppliers (plan 806).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 810 cards (②, the average amount, five rows everywhere, ④).
- decision (Human 2026-12-02): reverses 810 D96 (popup closes on scroll) and 807's "popup grows to hold the whole
  list" (lists are capped at 5 rows inside their container).
- review (Architect + PM, Planner 2026-12-02): one placement path (nutrition-badge), one list cap in the shared
  dropdown; the event average reuses 805's stored choice. open: none.
- evidence (builder): `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `pnpm run test:ci` → exit 0
  (twice); kit-manifest-check ok; kit-checks ok (after `node scripts/inventory.mjs`); override-check, lint:icons,
  lint:no-native-select, plan-ledger-check, breadcrumbs-check ok.
- root cause (A1): supplier-picker's `viewChild('scroll')` sat on `<app-scroll-area>`, so it returned the component,
  not an element; `place_()` threw on `list.style` and never set top/left, leaving the box at the window's top. Fixed
  with `read: ElementRef`. The list now closes on a page scroll (not on its own scroll) and re-places on resize.
- A2: `app-scrollable-dropdown` caps every list at 5 measured rows (a smaller own `maxHeight` still wins); `keepCap`
  and the modal-shell lifts removed; the list floats (engine default) over the popup body, which scrolls via `revealBelow`.
- A3: the average is stored as an explicit event entry (`average` → `average`); the engine then costs the line at the
  average even when the recipe picked a supplier; orders still go to the line's supplier.
- [ui] 811-1/-2/-3: written, not run.
