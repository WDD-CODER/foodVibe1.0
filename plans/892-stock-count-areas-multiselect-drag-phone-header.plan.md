# Plan 892 — Stock count areas: multi-select, drag to order, add products from the area itself; phone header lines up

Status: draft
Depends-on: none
Caused-by: 863
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (E1, E2, E3, E4)

## Problem Statement

The Human's feedback on the stock-count areas (plan 863):

> E1 — the area's product dropdown becomes multi-select with remove per item.
> E2 — drag and drop to order products; the up/down buttons go.
> E3 — the area chip on the count page gets its own search + multi-select to add products; the «ניהול אזורים» popup only creates/renames areas; products of an area are managed in the list itself.
> E4 — at phone width the list header slides out to the left and does not line up with the rows; hide the grid header cells on phone. **Correction:** re-validate first — the Human was using DevTools, which can disturb the layout; it was seen on some pages.

What the code does today (read on `orch/pilot-w3`):

1. **Products are managed inside the popup.** `stock-areas-dialog` shows, per area, a list of its products with an up button, a down button and a remove button, and an `app-search-combobox` that adds ONE product per pick (`addProduct`). Everything is saved by one `save()` through `StockAreaService.saveArea` (one PUT per changed area).
2. **Order is by buttons.** `move(view, productId, ±1)` swaps a product with its on-screen neighbour; the order of `StockArea.productIds` is the shelf order (`shelfOrder()` in `stock-area.util.ts`).
3. **The count page's area chips only select.** `stock-count.component.html` renders the chips (`stk-area-chip`) in an `app-scroll-rail` and one settings button (`stk-area-manage`) that opens the popup.
4. **Phone header.** The sheet is an `app-list-shell` with `gridTemplate` and `mobileGridTemplate` (`stock-count.component.ts`: `mobileGridTemplate_` = `minmax(0, 1.5fr) auto minmax(6rem, 1fr) auto`). The header cells and each row's cells are separate grid containers, so `auto` tracks size to their own content and the columns can drift apart. It was seen by the Human with DevTools open, which may change widths; it must be re-checked in a clean browser first.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts --watch=false` passes, with cases: the multi-select lists only products not in the area and picks several at once; applying adds them to the end of the list in the order picked; each listed product has a remove button that takes it out at once; dragging a row from index 0 to index 2 moves it and the saved `productIds` follow the on-screen order; the grip's arrow keys (`appReorderKeys`) move a row up and down; there are no up/down buttons; «שמירה» sends one `saveArea` with the new `productIds` and the area's `cadence` unchanged; «ביטול» sends nothing; unsaved changes ask before leaving; the editor is not offered to staff.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts --watch=false` passes, with cases: the popup creates, renames, sets the cadence of and deletes an area; it lists no products, no up/down buttons and no product search; a save sends `productIds` exactly as stored for an existing area and `[]` for a new one.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts --watch=false` passes, with cases: with an area chosen the owner sees the edit button on the chip row and not on «הכל»; pressing it opens the area editor under the chips; a saved editor changes the rows' order and members at once; staff never see the button; and, only when 892-1 saw the header drift, on a phone width the header cells are not drawn (or header and rows share one fixed template) — when 892-1 saw no drift this case is replaced by a recorded note in Execution Notes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts --watch=false` passes, with cases for the new pure helpers: `moveProduct(ids, from, to)` keeps every id once; `withProducts(ids, added)` appends in order without duplicates; `withoutProduct(ids, id)` removes one.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [auto] `node scripts/scope-check.mjs --reuse --plan=plans/892-stock-count-areas-multiselect-drag-phone-header.plan.md` exits 0.
- [ ] [ui] `e2e/ui/892-1.spec.ts` on a seeded slot (demo data): open `/inventory/count`, choose an area chip, press «עריכת המוצרים», add two products with the multi-select, drag the second above the first, save, and see the rows in the new order.
- [ ] [human] the stock count, owner, an area chosen · press «עריכת המוצרים» on the area · a panel opens under the chips with a search box that adds several products at once, and the area's products in a list with a grip and an «×» on each; add three products, drag one to the top, remove one, save · the count list shows the area's products in that order.
- [ ] [human] the stock count, owner · open «ניהול אזורים» · it only creates, renames, sets how often to count and deletes areas; no product list, no up/down arrows.
- [ ] [human] the stock count at a phone width (360 and 390 px, real phone or a clean browser window with no DevTools open), the whole kitchen and an area · look at the header above the rows · the headings sit over their columns, or there is no header on a phone; nothing slides out to the left.

## Execution Mode
- Parallel: yes with plans that do not touch the stock count or `stock-area*` files.
- Concurrent plans: 893, 894, 895, 897 (no shared files; 893 touches other inventory pages — waste, par, daily prep — not these files).
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-area.util.ts
src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts
src/app/pages/inventory/components/stock-count/stock-area.service.ts
src/app/pages/inventory/components/stock-count/stock-area-editor/**
src/app/pages/inventory/components/stock-count/stock-areas-dialog/**
public/assets/data/dictionary.json
e2e/ui/892-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
src/app/pages/breadcrumbs.md
_shared/debt-baseline.json
.claude/todo.md
plans/892-stock-count-areas-multiselect-drag-phone-header.plan.md
src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/shared/custom-multi-select/**` (the multi-pick control), `src/app/pages/recipe-builder/components/recipe-ingredients-table/**` (the reference drag list), `src/app/core/directives/reorder-keys.directive.ts`, `src/styles.scss` (`.c-drag-list`, `.c-drag-item`, `.c-drag-handle`), `src/app/shared/list-shell/list-shell.component.ts` (how `mobileGridTemplate` becomes `--list-grid-mobile`), `src/app/shared/column-carousel/**`, `shared/schemas/entities/stock-area.schema.ts`, `docs/agent/house-style.md` (the `drag` behaviour rule), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — areas stay business-owned `stockAreas` documents written through the generic API; only the owner and consultant see the editor (the same `isOwner_()` gate the manage button uses), and the server's permission check is unchanged.
- INV-4: preserves — `stockAreaSchema` is not touched; the editor writes `productIds` (max 2000) and `cadence` through the existing `StockAreaService.saveArea`.

## Reuse Check
- `app-stock-area-editor` (`stock-area-editor.component`) — family: multi-pick — rung: 3 — why: one inline panel that composes the existing `app-custom-multi-select` (search + several picks) and the `drag-reorder` pieces (`cdkDropList`, `.c-drag-*`, `appReorderKeys`); no new control, only the composition of the area's draft.
- `moveProduct`, `withProducts`, `withoutProduct` — family: helpers — rung: 3 — why: three pure functions added to the existing `stock-area.util.ts` (next to `shelfOrder`); the dialog's `move` and `addProduct` are removed with the buttons they served.
- `.sae`, `.sae-row`, `.sae-row__name`, `.sae-row__many`, `.sae-row--gap` — family: engine-classes — rung: 2 — why: page-local row sizing on top of `.c-cluster` and `.c-drag-item`; logical properties only; no new `.c-*` class.

## Adopt Check
- none — why: Angular CDK drag-drop is already a dependency (the recipe ingredients table uses it).

## Defaults
- hints-in-tooltips — applies — how: the edit button and the remove button explain themselves with `[appTooltip]` and an aria-label; no hint text in the panel.
- house-tooltip — applies — how: shared `[appTooltip]`; no browser title.
- disabled-explains-why — applies — how: «שמירה» uses `appDisabledWhy` («אין שינוי לשמור» when nothing changed); the edit button is hidden for staff rather than disabled.
- dropdown-opens-down — applies — how: the multi-select keeps `app-custom-multi-select`'s own placement; the list shows at most 5 rows and scrolls inside.
- house-keyboard-focus — applies — how: pressing the edit button puts the focus in the multi-select's search; Escape closes the panel (after the unsaved-changes question when there are changes) and returns the focus to the edit button; after a remove the focus goes to the next row's grip.
- unsaved-changes-on-leave — applies — how: closing the panel with changes asks through the existing confirm modal.
- confirm-destructive-action — exception — why: removing a product only edits the unsaved draft (the unsaved-changes question guards a mistake); nothing stored is deleted until «שמירה».
- row-action-icons — applies — how: remove is a single `.c-icon-btn` with the `x` icon in the row, as in the recipe ingredients table.
- house-scroll — applies — how: a long list of products scrolls inside `app-scroll-area` (as the popup's list does today), never with the browser scroll bar.
- empty-state-on-list — applies — how: an area with no products shows the existing `stk_area_no_products` line inside the panel.
- anchored-popup — exception — why: the editor is an inline panel in the page, not a popup box.
- modal-centered — exception — why: no modal is added; the existing «ניהול אזורים» modal keeps its shell.
- one-breakpoint-set — applies — how: the panel stacks with flex; the header fix uses the existing phone breakpoint variables only.
- live-summary — exception — why: the panel shows the draft's own list; there is no total.
- unit-dropdown-add — exception — why: no unit control changes.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want to add many products to an area in one go so I do not pick them one at a time.
- As a chef, I want to put the products in shelf order by dragging so the count walks the shelf the way I do.
- As a chef, I want to change an area's products from the count page itself so I do not open a settings popup.
- As a chef counting on a phone, I want the headings to sit over their columns, or not be there, so I do not read the wrong column.

## Functional Requirements

### Must Have (P0)
1. **Edit an area where it is (E3).** On the count page, when an area chip is chosen and the user is the owner or a consultant, an edit button «עריכת המוצרים» (pencil icon, tooltip) shows beside the chips. It opens `app-stock-area-editor` under the chips for the chosen area. It is not offered on «הכל» or to staff.
2. **Add many (E1).** The panel has `app-custom-multi-select` (`searchable`, options = every product not in the area, label = Hebrew name). Picking several and closing the list adds them, in the order picked, to the end of the area's draft list.
3. **Remove per item (E1).** Each listed product has its own remove button; it takes the product out of the draft at once.
4. **Drag to order (E2).** The draft list is a `cdkDropList.c-drag-list`; each row is `cdkDrag.c-drag-item` with a `cdkDragHandle.c-drag-handle` showing the Lucide `grip-vertical` icon and a placeholder. It follows the house behaviour rule **`drag`** (`docs/agent/house-style.md`): the same grip, the same lift (`--shadow-card`), the same gap where the row will land, and the keyboard way — `appReorderKeys` on the grip, arrow up and down, calling the same move method the drop handler calls (`moveProduct`). The up and down buttons are removed everywhere.
5. **Save as one change.** «שמירה» sends one `saveArea` for the area with the draft's `productIds` and the area's existing `cadence`; «ביטול» drops the draft. The count list updates when the save returns (the chosen area's rows follow the new `productIds`).
6. **The popup only manages areas.** `stock-areas-dialog` keeps: add an area, rename, set how often to count, delete. Its product list, product search, up/down buttons and the «in many areas» marker are removed from it; the marker moves to the editor's rows. Saving the popup never changes an existing area's `productIds`.
7. **Phone header (E4).** First check, then fix, in this order (see 892-1 and 892-2): reproduce at 360 and 390 px in a clean browser window with no DevTools and screenshot the whole-kitchen sheet and one area; if the header is aligned, change nothing and record that; if it drifts, hide the header cells on phone (the Human's wording) so rows are read by their own controls, or give both header and rows the same fixed tracks.

### Should Have (P1)
- A product already in another area shows the `info` marker (`stk_area_in_many`) in the multi-select's option and in the editor row.

## UI/UX Notes
- Page recipe: none — the count page's frame (header, search, chips, list) is unchanged; one inline panel is added under the chips.
- Behaviour: drag — follows the `drag` rule of `docs/agent/house-style.md` (grip, lift, gap, keyboard); family `drag-reorder`, reference `recipe-ingredients-table`.
- The panel is a `.c-glass-panel.c-stack` under the chip row: row 1 the multi-select (full width), row 2 the draggable list (inside `app-scroll-area`, max 14rem like the popup's list today), row 3 «שמירה» (primary) and «ביטול».
- Dictionary keys (append-only in `public/assets/data/dictionary.json`; existing `stk_area_*` stay, those the popup no longer uses are left in place):
  - `stk_area_edit_products` «עריכת המוצרים»
  - `stk_area_editor_title` «מוצרים באזור {name}»
  - `stk_area_pick_products` «הוספת מוצרים לאזור»
  - `stk_area_remove_named` «הסרת {name} מהאזור»
  - `stk_area_editor_save` «שמירה»
  - `stk_area_editor_nothing_changed` «אין שינוי לשמור»
  - `stk_area_editor_saved` «האזור נשמר»
  - `stk_area_editor_save_failed` «שמירת האזור נכשלה»

## Atomic Sub-tasks

- [x] 892-1: Re-check the phone header in a clean browser and write down what is seen — screenshots at 360 and 390 px of the whole-kitchen sheet and of one area, with no DevTools, and the measured left edge of the first header cell against the first row cell; write the finding in Execution Notes before any change — plans/892-stock-count-areas-multiselect-drag-phone-header.plan.md
- [x] 892-2: Fix the phone header only if 892-1 saw it drift — hide the header cells at the phone width, or give header and rows the same fixed tracks; one spec line pins it — src/app/pages/inventory/components/stock-count/stock-count.component.ts, src/app/pages/inventory/components/stock-count/stock-count.component.html, src/app/pages/inventory/components/stock-count/stock-count.component.scss, src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
- [x] 892-3: Add the pure helpers for an area's product list — move one, add several, remove one — src/app/pages/inventory/components/stock-count/stock-area.util.ts, src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts
- [x] 892-4: Build the area editor panel — multi-select to add many, draggable list with grip and keyboard, remove per item, save and cancel — src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.ts, src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.html, src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.scss, src/app/pages/inventory/components/stock-count/stock-area-editor/stock-area-editor.component.spec.ts
- [x] 892-5: Open the editor from the area chip on the count page — edit button for owner and consultant on a chosen area, panel under the chips, rows follow the save — src/app/pages/inventory/components/stock-count/stock-count.component.ts, src/app/pages/inventory/components/stock-count/stock-count.component.html, src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
- [x] 892-6: Make the manage popup only manage areas — remove its product list, search and up/down buttons; saving never touches existing products — src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.ts, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.html, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.scss, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts
- [x] 892-7: Add the new words to the dictionary — the keys in UI/UX Notes — public/assets/data/dictionary.json
- [x] 892-8: Add the card and the maps — `[ui]` spec, breadcrumbs, families, inventory — e2e/ui/892-1.spec.ts, src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `StockAreaService.saveArea`, `KitchenStateService.products_()`, `PermissionService` (via the existing `isOwner_()` of the page), `ConfirmModalService`, `CdkDragDrop` (`moveItemInArray`), `appReorderKeys`.
- New files: `stock-area-editor/` (component, template, styles, spec), `e2e/ui/892-1.spec.ts`.
- The count page's selected-area guard (`canSwitchArea`, products already counted) is unchanged: while a count is in progress the editor is offered only when removing products cannot strand a counted one — the editor refuses to remove a product already counted in the open draft, with the reason as a tooltip (`stk_area_locked`).
- Backend / API: none. `stockAreaSchema` allows 2000 products per area; unchanged.
- Data / migration: none; existing areas keep their `productIds`.
- Model option check (`docs/agent/plan-checks.md`): no messy input and no understanding step; code only.
- Project checks: `docs/agent/plan-checks.md` — log-query item above; `[ui]` card `e2e/ui/892-1.spec.ts` with `signInQa`; Reuse Check filled; new pieces listed so `component-families.md` and `inventory.md` are in scope; `src/app/pages/breadcrumbs.md` in scope.

## Out of Scope
- Changing how the count itself works (draft, final, AI voice) or the due-area reminders.
- Areas outside the count page (par levels, reorder).
- The page loader on a full reload (E5) and other phone layouts.
- Re-ordering the area chips themselves.

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (`feedback-2026-12-09-cards.md`, E1 E2 E3 E4 and the correction «re-validate first»).
- decision: E1 and E3 together mean the multi-select with remove-per-item lives in the new inline editor on the count page, not in the popup (the popup keeps no product list).
- decision: the editor works on a draft with «שמירה» / «ביטול» (one `saveArea` call), not one write per drag.
- decision: the cadence («כל כמה זמן סופרים») stays in the popup with the name, because it belongs to the area, not to its products.
- decision: the edit button is a pencil icon beside the settings button on the chip row, shown only while an area (not «הכל») is chosen.
- decision: E4 starts as a check (892-1), because the Human was using DevTools; if the header is aligned in a clean window nothing is changed and the plan says so. If it drifts, the Human's own fix (hide the header cells on a phone) is the default; fixed tracks are the alternative.
- decision: products added in one pick go to the end of the list in the order picked.
- Step 0 (builder): `10e0b1a6` ok, `c679f36a` ok, `bd35dab9` ok (plan files only).
- 892-1 (before any change): the production build served to headless Chromium with a mocked API, 360 and 390 px, no DevTools. It drifts. Left/right px of header cells against first-row cells: 360 amount header 300-348, row 230-348; 390 name header 216-378, row 267-378; 390 amount header 168-216, row 149-267. The page was also 604 px wide at both widths: the page header's three actions overflowed and the finish button sat off screen (360: left -244). Screenshots were kept in the builder's temp folder (`892-header-before-*`), not committed.
- 892-2: no column headings on a phone; the variance link is icon-only there and the count date sits with the tabs. After: page width 360 / 390, finish button on screen, no header cells.
- scope-check --reuse -> exit 0; `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); kit-manifest-check -> ok; breadcrumbs-check -> clean.
- design: the count date moves from the header to the tab row on a phone, and the variance link shows its icon only (it keeps its tooltip and label for screen readers).
- behaviour: switching area chip or view tab, or opening «ניהול אזורים», with unsaved editor changes asks the same unsaved-changes question first.
- behaviour: the empty area's button now says «עריכת המוצרים» and opens the editor (the popup it used to open has no products any more).
- tests, one file at a time -> all exit 0: stock-area-editor 10, stock-area.util 8, stock-areas-dialog 8, stock-count 85; the other specs and the server and script tests that `builder-tests.mjs` lists pass. The end-to-end specs are written or listed but not run (no app here). `kit-checks.mjs` -> ok (6 checks); `scope-check --diff=origin/orch/pilot-w3` -> ok.
- retry (checker rev-1): `finalize()` now asks the unsaved-changes question before it closes the count over an editor with changes. After 241eaba9: stock-count spec -> 87 SUCCESS; `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors). The main checkout's copy of `scope-check.mjs` lists the main checkout's uncommitted files; this folder's copy -> SCOPE: ok.
