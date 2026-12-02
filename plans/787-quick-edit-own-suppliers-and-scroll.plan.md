# Plan 787 — Quick edit shows only the product's suppliers and scrolls on phones

Status: draft
Depends-on: 785
Snapshot: 897e8a87

## Problem Statement

Dandan, 2026-12-01, validating plan 785 on wt-2 (`orch/cleanup-w1` @ f026df7):

1. **On a phone the quick-edit popup does not scroll**, so its Save button is out of reach behind the supplier chips.
   The popup is `src/app/shared/quick-edit-product-modal/**` hosting `app-quick-edit-product-panel`.
2. **The supplier area shows every supplier of the app as toggle chips**
   (`quick-edit-product-panel.component.html:98-108`, `@for (s of suppliers_())` over `kitchenState.suppliers_`, ts:119),
   plus a separate radio row choosing which supplier's price the box shows (html:4-13, `focusId_`, ts:90-93).
   Dandan wants, in the popup and in the inline quick edit of a recipe row
   (`recipe-ingredients-table.component.html`):
   - chips only for the suppliers this product already has;
   - the price is saved to a supplier only when that supplier's chip is marked;
   - a search field (multi-select) to find any supplier and add it to the product; clicking a supplier already selected
     in that field removes it from the product.

Agreed reading (Dandan `run it`, 2026-12-01): with no chip marked the price is the product's general price (today's
behaviour); a product with no supplier shows only the search field. The full product page already uses
`app-chip-search-dropdown` for suppliers (`product-form.component.html:237-249`) — reuse it.

## Goals & Success Criteria

Goal: the quick edit is usable on a phone and its supplier area shows the product's own suppliers, with a search to
add or remove any supplier.

Done when:
- [auto] `pnpm run build`, `pnpm run lint` and `pnpm run test:ci` pass, with new panel spec cases: chips list only
  the product's suppliers; marking a chip then saving writes the price to that supplier only; saving with no chip
  marked writes the general price; adding a supplier through the search field adds a chip; picking a selected supplier
  in the field removes it (and unmarks it if it was marked).
- [ui] `e2e/ui/787-1.spec.ts`: at 390 × 700, recipe builder → open an ingredient row's quick-edit popup → scroll its
  body to the end → the Save button is visible and in the viewport.
- [ui] `e2e/ui/787-2.spec.ts`: quick edit of a product with one supplier → exactly one supplier chip shows; type
  another supplier's name in the search field and pick it → two chips show.
- [human] Phone width: open a product's quick edit (popup and inline in a recipe row) · the body scrolls and Save is
  reachable; only this product's suppliers show as chips; mark one, change the price, save · the price shows under that
  supplier on the product page; add a supplier through the search and remove it again by clicking it in the field.
- [human] any form with a dropdown on a field near the bottom of the screen · open the dropdown · the page scrolls down a little and the whole list shows right under the field, as wide as the field; nothing opens above the field or to its side
  (default dropdown-opens-down) — here: the supplier search field in the quick-edit popup on a phone.

## Execution Mode
- Parallel: no — one plan, run into `orch/cleanup-w1` after 785.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/shared/quick-edit-product-panel/**
src/app/shared/quick-edit-product-modal/**
src/app/pages/recipe-builder/components/recipe-ingredients-table/**
public/assets/data/dictionary.json
e2e/ui/787-1.spec.ts
e2e/ui/787-2.spec.ts
docs/workflow-kit/manifest.json
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — saves go through the existing product save path; only which supplier gets the price changes.
- INV-2: preserves — suppliers come from the same scoped kitchen state.
- INV-3: preserves — no cross-document write is added.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class. The search field is `app-chip-search-dropdown`
  as the product form uses it — family `pickers`, rung 1; the chips are `.c-chip` / `.c-chip--toggle` — family
  `chips`, rung 1; the scroll is the modal shell's own scrolling body (`app-modal-shell`) — family `modal-shell`, rung 1.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- dropdown-opens-down — applies — how: the supplier search list opens straight down through `app-scrollable-dropdown` (plan 781)
- house-keyboard-focus — exception — why: no focus handling changes; `app-modal-shell` keeps Escape, the Tab trap and the focus return, and the search field uses the picker's own keyboard handling
- one-breakpoint-set — applies — how: any phone rule for the popup body uses `$break-phone-max` from `src/styles.scss`
- empty-state-on-list — exception — why: the supplier chips are not a list page; a product with no supplier shows only the search field (agreed with the Human)
- loading-and-error-states — exception — why: no load path changes; the panel's save error line stays as it is
- app-list-container — exception — why: no list page is added or changed; the chips are a small row inside the panel
- anchored-popup — exception — why: no small floating box is added; the supplier list is a dropdown under its field (dropdown-opens-down)
- row-action-icons — exception — why: no row edit / remove action; removing a supplier is done in the search field as the Human asked
- unsaved-changes-on-leave — applies — how: adding/removing a supplier or marking a chip counts in the panel's `hasChanges()` (plan 783/785)
- confirm-destructive-action — exception — why: removing a supplier from the product is undone by picking it again before saving; nothing is stored until Save
- house-tooltip — exception — why: no hint is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef on a phone, I want to reach Save in the quick edit.
- As a chef, I want to see only this product's suppliers and choose which one gets the new price.

## Functional Requirements

### Must Have (P0)
- [ ] The quick-edit popup's body scrolls at phone width; Save is reachable.
- [ ] The supplier chips list only the product's own suppliers; one chip at a time can be marked (click again to
  unmark). Marking replaces today's radio row (`focusId_`): the marked chip is the supplier whose price the box shows
  and saves; no mark = the general price.
- [ ] Below the chips, `app-chip-search-dropdown` (multi-select) lists every supplier; picking one adds it to the
  product (new chip); picking a selected one removes it (its chip goes; if marked, the mark clears). "Add new
  supplier" behaves as on the product page.
- [ ] A product with no supplier shows only the search field.
- [ ] Inline quick edit in a recipe row behaves the same (same panel).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Chips use the existing chip look; the marked chip uses the selected chip state. Hebrew RTL; reuse existing keys
  (`supplier`, `choose_supplier`, `add_new_supplier`, `no_suppliers`); a new key only if a label has none.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the quick-edit popup scroll on a phone so Save is always reachable — modal shell body scrolls; 787-1 — src/app/shared/quick-edit-product-modal/**, e2e/ui/787-1.spec.ts
- [x] A2: Show only the product's own suppliers as chips, and save the price to the marked one — replace the all-suppliers toggles and the radio row; spec — src/app/shared/quick-edit-product-panel/**
- [x] A3: Let the user search any supplier to add it, or click a selected one to remove it — app-chip-search-dropdown in the panel; spec; 787-2 — src/app/shared/quick-edit-product-panel/**, e2e/ui/787-2.spec.ts
- [x] A4: Check the inline quick edit in a recipe row works the same — only host wiring if needed — src/app/pages/recipe-builder/components/recipe-ingredients-table/**

## Technical Considerations
- Keep the panel's save contract (`saveAndClose`, `hasChanges`, the NG0950 guard from 785).
- The supplier list for the search comes from `kitchenState.suppliers_`; the product's own list from its
  `supplierIds` / `supplierPrices_`.
- New files needed: `e2e/ui/787-1.spec.ts`, `e2e/ui/787-2.spec.ts`.
- Model changes: none. Backend / API: none.

## Out of Scope
- The full product page's supplier area (already a search field).

## Critical Questions
- none

## Execution Notes
- origin: Dandan 2026-12-01 card ① reply on the 785 round ("the container is not scrollable … I want to change the
  way the suppliers show in this container and in the inline one"); confirmed reading, `run it`.
- review (Architect + PM, Planner 2026-12-01): one panel serves both hosts, so one change; reuses the product form's
  picker; no invariant touched. open: none.
- builder (2026-12-01): A1 — `.quick-edit-product-modal` was `overflow: hidden`, which beat the shell's phone
  scrolling; the card now has a window-bound `max-block-size` and `overflow: hidden auto`.
- A4: no host wiring needed — the recipe row renders the same `app-quick-edit-product-panel`; the search list stops its
  click from reaching the row's click-outside, and popups are already excluded (`POPUP_SELECTOR`).
- evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors, 71 warnings); `pnpm run test:ci` → exit 0,
  `TOTAL: 3451 SUCCESS`; focused run (panel, popup, ingredients table specs) → exit 0, `TOTAL: 53 SUCCESS`.
- `e2e/ui/787-1.spec.ts`, `e2e/ui/787-2.spec.ts`: written, not run (they answer the product and supplier reads
  themselves and save nothing).
- behaviour: with no chip marked, a typed price is saved as the general (no-supplier) price and supplier prices stay;
  costs still use the cheapest priced supplier, so the general price counts only when no supplier has a price —
  reverse: lock the box while the product has suppliers.
- behaviour: a supplier added in the quick edit starts unpriced (0) unless its chip is marked and priced — reverse: copy
  the box price to new suppliers in `sourcesToSave_`.
- behaviour: a stored general price is kept beside supplier prices; removing the last priced supplier keeps the price as
  the general price — reverse: drop general sources whenever a supplier is selected.
- behaviour: the search field shows no chips of its own; its list marks the product's suppliers with ✓ and picking one
  removes it (typing such a supplier's exact name also offers "add") — reverse: pass `selected` to the dropdown.
- removes: the «all» radio chip and the locked price box with its "pick a supplier first" reason on products with 2+
  suppliers — reverse: restore `priceLocked_` and the radio row.
