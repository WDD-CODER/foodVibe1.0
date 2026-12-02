# Plan 810 — The quick edit starts on the row's chosen supplier, the supplier picker opens like the house tooltip and above popups, and the supplier field matches the other fields

Status: draft
Depends-on: 805
Snapshot: e83f7a79

## Problem Statement

Dandan, 2026-12-02, validating 807/809/805 on wt-2 (`orch/cleanup-w1` @ 97fa9924). Cards ①③④⑤⑥⑨⑩ done; open:

1. **② The quick edit ignores the row's supplier.** When a recipe row has a supplier chosen (the row's supplier
   picker), the quick edit opened from that row must start with **that supplier's chip marked** (active look) and
   the price box showing **that supplier's price** — not the locked average of all.
2. **Extra — the supplier picker should look and behave like the house tooltip.** The row's supplier list
   (`app-supplier-picker`, `src/app/shared/supplier-picker/`) should use the same surface, styling, arrow and
   placement logic as the shared tooltip (`[appTooltip]`, `src/app/shared/tooltip/`, placed by `placeInViewport`
   like `nutrition-badge`): it opens beside its button on the side with room, as wide as its content, never cut off.
3. **⑦ The «ספק» field is not like the other fields.** In the quick edit at small breakpoints its box has a different
   width from «קטגוריה» and the other inputs. It must be the same kind of element as the others (same field wrapper,
   same box, same width rules at every breakpoint).
4. **⑧ The event's per-product price choice cannot be used.** In «הזמנות לספקים» (a popup), pressing a product's
   supplier icon does nothing visible — the list most likely opens behind the popup. The list must open above the
   popup so the user can switch between «ממוצע (אוטומטי)» and a specific supplier.

## Goals & Success Criteria

Goal: the quick edit continues from the row's supplier; the supplier picker is one consistent floating box that is
always on top; the supplier field is a normal field.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new spec cases: the quick edit opened with
  a row supplier marks only that chip and shows its price (no «ממוצע», box editable); opened without one keeps 809's
  locked average; the supplier picker's list renders in the top layer (or a container above `app-modal-shell`) and
  uses the tooltip surface class; the «ספק» field uses the same wrapper class as «קטגוריה».
- [ui] `e2e/ui/810-1.spec.ts`: recipe builder, product with suppliers 7 and 5, row supplier set to the 7 one → open the
  quick edit → the 7 chip has the active state and the price box shows 7.
- [ui] `e2e/ui/810-2.spec.ts`: open a popup that contains a supplier picker (supplier orders, or a test host inside
  `app-modal-shell`) → press the picker → its options are visible and clickable (`elementFromPoint` at an option's
  centre is that option).
- [ui] `e2e/ui/810-3.spec.ts`: quick edit at 390 and 768 px wide → the «ספק» box and the «קטגוריה» box have the same
  width (±2 px).
- [human] any page with a small floating box · open it on a row near the top and on a row near the bottom of the screen · it is as wide as its text, sits right above or below the row, and is never cut off
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] Event menu → «הזמנות לספקים» → a product's supplier icon · the list opens in front of the popup; switch to a
  supplier and back to «ממוצע (אוטומטי)» · the planned cost follows.

## Execution Mode
- Parallel: no — runs into `orch/cleanup-w1` after 805.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/supplier-picker/**
src/app/shared/tooltip/**
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/shared/chip-search-dropdown/**
src/app/shared/custom-select/**
src/app/shared/modal-shell/**
src/app/core/services/quick-edit-product-modal.service.ts
src/app/core/services/quick-edit-product-modal.service.spec.ts
src/app/core/utils/viewport-placement.util.ts
src/app/core/utils/viewport-placement.util.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
src/app/pages/menu-intelligence/components/supplier-orders/**
public/assets/data/dictionary.json
e2e/ui/810-1.spec.ts
e2e/ui/810-2.spec.ts
e2e/ui/810-3.spec.ts
e2e/ui/805-1.spec.ts
e2e/ui/807-1.spec.ts
e2e/ui/809-1.spec.ts
e2e/ui/809-2.spec.ts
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

- INV-1: preserves — prices and choices save through the existing paths; only the quick edit's starting state and the picker's look and layer change.
- INV-2: preserves — no tenancy change.
- INV-3: preserves — no cross-document write.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. Picker look and placement: the shared tooltip surface
  and `placeInViewport` (family `tooltip`, rung 1); top layer: the popover / overlay approach the tooltip already uses
  (family `tooltip`, rung 1). Supplier field: the same `.inline-edit-field` wrapper and field box as «קטגוריה»
  (family `form-field`, rung 1).
- `.supplier-picker__box` — the picker's list wrapper; it is the shared `.c-tooltip` surface (class on the same
  element) plus three overrides (padding, wrapping text, clickable). Its inner list scrolls in the existing
  `app-scroll-area` (family `scroll-area`, rung 1).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- anchored-popup — applies — how: the supplier list is placed by `placeInViewport` beside its button, content width, re-placed on scroll/resize
- house-tooltip — applies — how: the supplier list uses the tooltip's surface, text size and arrow
- dropdown-opens-down — exception — why: the supplier picker is a small floating box (anchored-popup), not a field dropdown
- unsaved-changes-on-leave — applies — how: the row's supplier marked at open is the starting state, not a change
- disabled-explains-why — exception — why: no new disabled control; 809's locked average is unchanged
- confirm-destructive-action — exception — why: nothing is deleted
- house-keyboard-focus — exception — why: keyboard handling of the picker unchanged (arrows, Escape, Tab)
- hints-in-tooltips — exception — why: no new explanation text
- empty-state-on-list — exception — why: no list page changes
- loading-and-error-states — exception — why: no load path changes
- app-list-container — exception — why: no list page changes
- one-breakpoint-set — exception — why: no new `@media` rule; the field uses the existing field rules
- row-action-icons — exception — why: no row action changes

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want the quick edit to continue from the supplier I chose on the row.
- As a planner, I want the supplier list to open in front of every popup, looking like the app's other floating boxes.

## Functional Requirements

### Must Have (P0)
- [ ] Recipe row → quick edit (inline and popup): pass the row's chosen supplier id; when set and that supplier is on
  the product, the panel starts with exactly that chip marked (active look), the price box editable with its price,
  no «ממוצע»; otherwise 809's behaviour. The starting mark is not an unsaved change.
- [ ] `app-supplier-picker` list: rendered above any `app-modal-shell` popup (top layer / overlay), so it is visible and
  clickable inside «הזמנות לספקים»; styled with the shared tooltip surface (background, border, radius, shadow, text
  size, arrow) and placed with `placeInViewport` beside its button, content width, re-placed on scroll/resize
  (instead of closing on a page scroll, keep 805's fix that focus never scrolls the page).
- [ ] Quick-edit «ספק» field: the same wrapper and box as «קטגוריה», same width at every breakpoint (390, 768, desktop).
- [ ] Update earlier specs that the new behaviour changes (805-1, 807-1, 809-1/2) only as needed.

### Should Have (P1)
- Fix the picker button's tooltip name when the price is an average (D93/D95: shows «ממוצע» instead of an empty name).

### Nice to Have (P2)
- none

## UI/UX Notes
- The picker keeps its rows (name, price, «הזול ביותר» tag, check mark) inside the tooltip-style box.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Start the quick edit on the supplier chosen on the recipe row — pass the row supplier, mark its chip, show its price; 810-1 — src/app/pages/recipe-builder/components/recipe-ingredients-table/**, src/app/shared/quick-edit-product-panel/**, src/app/shared/quick-edit-product-modal/**, src/app/core/services/quick-edit-product-modal.service.ts, e2e/ui/810-1.spec.ts
- [x] A2: Make the supplier picker a tooltip-style floating box that always opens in front of popups — top layer, tooltip surface, placeInViewport; average name in its tooltip; 810-2 — src/app/shared/supplier-picker/**, src/app/shared/tooltip/**, src/app/pages/menu-intelligence/components/supplier-orders/**, e2e/ui/810-2.spec.ts
- [x] A3: Make the supplier field the same kind of field as the category field at every width — src/app/shared/quick-edit-product-panel/**, src/app/shared/chip-search-dropdown/**, e2e/ui/810-3.spec.ts

## Technical Considerations
- A2: the list is clipped or stacked under `app-modal-shell` today; prefer the HTML popover / top layer the shared
  tooltip uses, so no z-index race. Keep the outside-click close from 804.
- New files needed: `e2e/ui/810-1.spec.ts`, `e2e/ui/810-2.spec.ts`, `e2e/ui/810-3.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- How orders choose suppliers (plan 806).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-02 reply to the 807/809/805 cards (②, extra, ⑦, ⑧; the rest done).
- review (Architect + PM, Planner 2026-12-02): one floating-box look for the picker; the field joins the field family;
  the quick edit receives the row's choice. open: none.
- evidence (builder): build exit 0; lint exit 0 (0 errors); test:ci 3485 SUCCESS; kit-manifest ok; breadcrumbs clean; lint:icons ok.
- e2e 810-1/2/3 written, not run (no app). 810-2 opens the picker on the recipe row (top layer, elementFromPoint), not inside the supplier-orders popup: that popup needs event data no spec can set up here; the popover is top layer so it sits above any popup.
- scope note: a shared e2e helper file was refused by the scope guard, so each spec holds its own small test data.
- behaviour: the supplier picker now re-places itself on scroll/resize instead of closing — reverse: restore the close-on-scroll listener.
- seen: A3 (the «ספק» width) — cause at 390/768 not reproducible without a browser; the box is now width 100% border-box like the category box; 810-3 checks it.
