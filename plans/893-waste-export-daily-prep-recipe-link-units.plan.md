# Plan 893 — Waste report export, daily prep opens the recipe at the amount to make, units beside par and stock

Status: draft
Depends-on: none
Caused-by: unknown
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (F1, F2, F4, F5)

## Problem Statement

The Human's feedback after the waste and daily-prep cards:

> F1 — explain how to see waste lowering the stock (redo card with clear steps).
> F2 — an export button for the waste report.
> F4 — daily prep: pressing the row link (`.c-row-link`) after typing an amount opens that recipe's cook view already scaled to that amount (e.g. 20 portions).
> F5 — the «במלאי» box (`.dp-on-hand`) starts with the par amount (`.dp-par`) as its value hint so the user only changes it when different.

What the code does today (read on `orch/pilot-w3`):

1. **Waste lowers stock, but nobody can see it happen.** `POST /api/v1/waste` (`server/routes/waste.js`) writes a `stockMovements` row of kind `waste` for a **product** entry (preps and dishes write none). On-hand is the last count plus the movements since; it shows on `/inventory/par` («במלאי»), `/inventory/reorder` and the below-minimum list of `/inventory/count`. A product that was never counted has no on-hand row, so the waste lowers nothing visible and the user sees nothing at all.
2. **The waste report cannot leave the page.** `waste.component.html` shows the report (`waste_report`: by reason, by station, top items, cost for the owner) with period chips and no export. The app's export pattern is a preview (`app-export-preview` with an `ExportPayload`, buttons export/print/close) and an Excel file through `downloadWorkbook` (`menu-export.service.ts`, `recipe-export.service.ts`).
3. **The daily-prep row link carries nothing.** `daily-prep.page.html` renders `<a class="c-row-link" [routerLink]="['/cook', line.recipeId]">`; the line knows `make` and `unit` (`makeText`). `cook-view.page.ts` `applyRouteRecipe_(recipe)` always resets the target quantity to the recipe's own yield (`yieldAmount ?? 1`) and the unit to `yieldUnit`, and reads no query params.
4. **Par and stock show a number with no unit.** `parText(line)` uses `daily_prep_par` = «פאר: {qty}» and the «במלאי» box (`.dp-on-hand`) is a bare number input with an empty box until typed.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/waste-export.service.spec.ts --watch=false` passes, with cases: the payload has the title «דוח פסולת», the period as subtitle, sections by reason, by station, top items and the entries list (time, item, quantity, unit, reason, station, note, logged by); the owner's payload has cost columns and a total, a non-owner's has none; an empty period gives a payload with one line «אין פסולת בתקופה הזו»; the workbook has one sheet per section, right-to-left, and a file name `waste-report_<period>.xlsx`.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/waste/waste.component.spec.ts --watch=false` passes, with cases: the report has an export button that is disabled with a reason when the period has no entries; pressing it opens the export preview of the selected period; «ייצוא» in the preview downloads and closes it; after saving a product waste the page shows «המלאי של {name} עכשיו: {qty} {unit}» when the product has been counted, and «{name} עוד לא נספר — אין מלאי להפחית ממנו» when it has not; after saving a prep or a dish no stock line shows; the stock line is replaced by the next save and cleared when the kind changes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/daily-prep/daily-prep.page.spec.ts --watch=false` passes, with cases: the row link goes to `/cook/<id>` with the query params `qty` = the line's `make` and `unit` = its unit; the «פאר» text shows its unit; the «במלאי» box shows the par amount as its placeholder, is empty (nothing saved) until the cook types, and has the unit beside it; typing the same amount as shown saves nothing new.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/cook-view/cook-view.page.spec.ts --watch=false` passes, with cases: `/cook/:id?qty=20&unit=dish` on a recipe whose yield unit is `dish` opens at 20 `dish`; a unit that is one of the recipe's `yieldConversions` opens in that unit at that quantity; a unit the recipe does not have opens at the recipe's own yield and yield unit; `qty` that is 0, negative, not a number or over 100000 opens at the base yield; no params opens as before; moving from `/cook/A?qty=20` to `/cook/B` resets to B's own yield.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/daily-prep-lines.util.spec.ts --watch=false` passes, with a case: `cookLinkParams(line)` returns `{ qty, unit }` for a line with an amount to make and `{}` when `make` is 0.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [auto] `node scripts/scope-check.mjs --reuse --plan=plans/893-waste-export-daily-prep-recipe-link-units.plan.md` exits 0.
- [ ] [ui] `e2e/ui/893-1.spec.ts` on a seeded slot (demo data): open `/daily-prep` on a day with a sheet, read a line's «להכין: 20 …», press its recipe link, and see the cook view's quantity box show 20.
- [ ] [human] the waste page · press «ייצוא» above the report, pick «ייצוא» in the preview · an Excel file downloads with the report of the chosen period (by reason, by station, top items, every entry); the preview looks like the menu's export preview.
- [ ] [human] the waste page, a product that was counted · save a waste of 1 kg · a line says what is left now; open `/inventory/par` and the «במלאי» of that product is lower by the same amount. With a product never counted · the line says it was not counted yet.
- [ ] [human] daily prep · type nothing, look at the «במלאי» box · the par amount shows faded inside it with its unit; type another amount and leave the box · it saves; press «למתכון» on a line · the recipe opens already at the amount to make.

## Execution Mode
- Parallel: yes with plans that do not touch waste, daily prep or the cook view.
- Concurrent plans: 892, 894, 895, 897 (no shared files; 892 works in the stock-count folder only).
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/core/services/waste-export.service.ts
src/app/core/services/waste-export.service.spec.ts
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/waste/waste.component.html
src/app/pages/inventory/components/waste/waste.component.scss
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/inventory/components/waste/waste.service.ts
src/app/pages/daily-prep/daily-prep.page.ts
src/app/pages/daily-prep/daily-prep.page.html
src/app/pages/daily-prep/daily-prep.page.scss
src/app/pages/daily-prep/daily-prep.page.spec.ts
src/app/core/utils/daily-prep-lines.util.ts
src/app/core/utils/daily-prep-lines.util.spec.ts
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/cook-view/cook-view.page.spec.ts
public/assets/data/dictionary.json
e2e/ui/893-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
_shared/debt-baseline.json
.claude/todo.md
plans/893-waste-export-daily-prep-recipe-link-units.plan.md
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/services/menu-export.service.ts` and `recipe-export.service.ts` (the payload + workbook pattern), `src/app/core/services/excel-workbook.util.ts` (`downloadWorkbook`, `addStyledTableSheet`, `HOUSE_TABLE_VIEW`), `src/app/core/utils/export.util.ts` (`ExportPayload`, `buildExportFileName`), `src/app/shared/export-preview/**`, `src/app/pages/menu-intelligence/menu-intelligence.page.ts` (how a page opens the preview and exports), `src/app/pages/inventory/services/stock-count.service.ts` (`loadOnHand`), `src/app/pages/inventory/components/waste/waste.service.ts` (`groupEntries`, `costOfEntries`, `periodBounds`), `server/routes/waste.js`, `src/app/core/utils/supplier-orders.util.ts` (`unitLabel`), `src/app/core/engine/rounding.ts` (`formatQty`), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the cost columns of the waste export appear only when `showMoney_` (the owner), as the report on screen does; a non-owner's file has no money; no route or permission changes.
- INV-3: preserves — no write is added; the stock line after a save is read through the existing `GET on-hand`, and the server stays the owner of the movement it wrote.
- INV-6: preserves — the scope's `src/app/**` globs reach `*ai*` file names by pattern only; no AI call is added or moved.

## Reuse Check
- `WasteExportService` (`waste-export.service.ts`) — family: http — rung: 3 — why: one service in the same shape as `MenuExportService` (a payload builder for the preview and a workbook builder for the file), built on `addStyledTableSheet` and `downloadWorkbook`; the report page owns no export code.
- `cookLinkParams(line)` — family: helpers — rung: 3 — why: one pure function in the existing `daily-prep-lines.util.ts`; the page's link and its spec read it.
- `.wst-stock-line` — family: engine-classes — rung: 2 — why: one page-local line under the form on top of `.c-note`; logical properties only; no new `.c-*` class.

## Adopt Check
- none — why: `exceljs` is already a dependency of the menu export.

## Defaults
- hints-in-tooltips — applies — how: the export button's hint and the empty-report reason are tooltips, not text on the page.
- disabled-explains-why — applies — how: «ייצוא» with an empty period uses `appDisabledWhy` with `waste_export_empty`.
- house-tooltip — applies — how: shared `[appTooltip]` on the export icon-button; no browser title.
- tooltip-tap-dismiss — applies — how: the shared directives already do it.
- live-summary — applies — how: the «המלאי של … עכשיו» line is a signal set by the save and cleared on the next change; the cook view's quantity is the existing `targetQuantity_`.
- loading-and-error-states — applies — how: a failed on-hand read leaves the stock line out and the save toast as it is; a failed export shows the app's error toast (`export_failed`).
- empty-state-on-list — applies — how: an empty period keeps the existing `waste_empty_period` state and disables the export.
- row-action-icons — exception — why: the export is one button in the report head, not a list row action.
- confirm-destructive-action — exception — why: nothing is deleted.
- modal-centered — exception — why: the export preview is the shared `app-export-preview`, unchanged.
- anchored-popup — exception — why: no new popup box.
- house-keyboard-focus — applies — how: closing the export preview returns the focus to the export button; the preview keeps its own Escape handling.
- unit-dropdown-add — exception — why: no unit control changes.
- one-breakpoint-set — exception — why: no `@media` rule is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want to export the waste report so I can send or file it.
- As a chef, I want to see right away what is left of a product after I log waste, or be told it was never counted.
- As a prep cook, I want the recipe to open at the amount I have to make so I do not rescale it by hand.
- As a prep cook, I want par and what is in stock to show their unit so I do not wonder if it is kilos or trays.

## Functional Requirements

### Must Have (P0)
1. **Export the waste report (F2).** An export button (`download` icon, label «ייצוא») in the report head opens `app-export-preview` with `WasteExportService.getReportPreviewPayload(entries, period)`; «ייצוא» in the preview calls `exportReport` (an `.xlsx` through `downloadWorkbook`), then closes it; print and close work as in the other previews. The payload covers the selected period only: summary (entries count, and for the owner the cost total and the unpriced count), sections by reason, by station, top items (same grouping and numbers as the page, from the same `groupEntries` / `costOfEntries`), and a section of every entry (time, item, quantity, unit, reason, station, note, logged by; the owner's also a cost column).
2. **Waste lowers the stock — shown (F1).** After a product waste is saved the page shows one line under the form: «המלאי של {name} עכשיו: {qty} {unit}» from the product's on-hand row (`loadOnHand`, base quantity in the product's base unit, `formatQty`), or «{name} עוד לא נספר — אין מלאי להפחית ממנו» when it has no on-hand row. The line is only for kind `product` (preps and dishes write no stock movement); it is replaced by the next save and cleared when the kind changes.
3. **Recipe link opens at the amount (F4).** The daily-prep row link goes to `/cook/:id` with `queryParams: { qty: line.make, unit: line.unit }` (only when `make` > 0). `applyRouteRecipe_` reads `qty` and `unit` from the route's query params: when `unit` equals the recipe's yield unit or one of its `yieldConversions` units and `qty` is a finite number between the cook view's minimum and 100000, it sets `selectedUnit_` to that unit and `targetQuantity_` to `qty` (in that unit); otherwise it opens at the base yield as today. Changing recipe (`/cook/A` → `/cook/B`) resets as today.
4. **Par and stock show their unit (F5).** `daily_prep_par` gets the unit: a new key `daily_prep_par_unit` «פאר: {qty} {unit}» (unit through `unitLabel`) replaces the use of `daily_prep_par`. The «במלאי» box (`.dp-on-hand`) shows the line's par amount as its `placeholder` (faded hint) and the unit label beside the input; nothing is saved until the cook types, and an unchanged value saves nothing.

### Should Have (P1)
- The stock line links to the product's row on the par page when the product was counted.

## UI/UX Notes
- Page recipe: none — no page frame changes; one button, one line and a preview that already exists.
- **F1 — where the user sees waste lowering stock (for the card and the doc):** (1) right after saving, on the waste page itself — the new line «המלאי של … עכשיו» (counted product) or «… עוד לא נספר» (never counted); (2) `/inventory/par` — column «במלאי» of that product is lower by the waste; (3) `/inventory/reorder` — the product's on-hand and what is missing to par change; (4) `/inventory/count` — the below-minimum list shows the product if its on-hand fell under its minimum. Stock exists only for a product that has been counted at least once; waste of a prep or a dish does not change stock.
- The stock line is `.c-note.wst-stock-line` under the save button, `role="status"`.
- The export button sits at the inline-end of the report head, an `.c-icon-btn` with `download` and tooltip `waste_export`.
- Dictionary keys (append-only in `public/assets/data/dictionary.json`; the existing `daily_prep_par` is left as it is — it is a hotspot entry and is no longer used by the page):
  - `waste_export` «ייצוא הדוח»
  - `waste_export_empty` «אין פסולת בתקופה הזו לייצא»
  - `waste_export_title` «דוח פסולת»
  - `waste_export_entries` «כל הרישומים»
  - `waste_export_total_entries` «מספר רישומים»
  - `waste_stock_now` «המלאי של {name} עכשיו: {qty} {unit}»
  - `waste_stock_never_counted` «{name} עוד לא נספר — אין מלאי להפחית ממנו»
  - `daily_prep_par_unit` «פאר: {qty} {unit}»

## Atomic Sub-tasks

- [x] 893-1: Build the waste report's export — payload for the preview and a workbook for the file, owner-only cost columns, file name by period — src/app/core/services/waste-export.service.ts, src/app/core/services/waste-export.service.spec.ts
- [x] 893-2: Add the export button and preview to the waste report — button with a reason when the period is empty, preview, export, print, close — src/app/pages/inventory/components/waste/waste.component.ts, src/app/pages/inventory/components/waste/waste.component.html, src/app/pages/inventory/components/waste/waste.component.scss, src/app/pages/inventory/components/waste/waste.component.spec.ts
- [x] 893-3: Show what is left of a product right after saving its waste — read the on-hand row, say the number or that it was never counted — src/app/pages/inventory/components/waste/waste.component.ts, src/app/pages/inventory/components/waste/waste.component.html, src/app/pages/inventory/components/waste/waste.component.spec.ts
- [x] 893-4: Make the cook view open at an amount and unit from the link — read `qty` and `unit`, accept only the recipe's yield unit or a conversion — src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view.page.spec.ts
- [x] 893-5: Make the daily-prep recipe link carry the amount to make — query params from `cookLinkParams` — src/app/core/utils/daily-prep-lines.util.ts, src/app/core/utils/daily-prep-lines.util.spec.ts, src/app/pages/daily-prep/daily-prep.page.html, src/app/pages/daily-prep/daily-prep.page.ts, src/app/pages/daily-prep/daily-prep.page.spec.ts
- [x] 893-6: Show the unit beside par and stock on daily prep, and the par amount as the hint in the stock box — new key, placeholder, unit label, nothing saved until typed — src/app/pages/daily-prep/daily-prep.page.html, src/app/pages/daily-prep/daily-prep.page.ts, src/app/pages/daily-prep/daily-prep.page.scss, src/app/pages/daily-prep/daily-prep.page.spec.ts
- [x] 893-7: Add the new words to the dictionary — the keys in UI/UX Notes — public/assets/data/dictionary.json
- [x] 893-8: Add the card and the maps — `[ui]` spec, breadcrumbs, families, inventory — e2e/ui/893-1.spec.ts, src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `ExportPayload` / `addStyledTableSheet` / `downloadWorkbook`, `groupEntries` and `costOfEntries` (the report's own helpers), `StockCountService.loadOnHand`, `TranslationService`, `ActivatedRoute` in the cook view (it already injects `route`).
- Cook view math: `selectedUnit_` and `targetQuantity_` already pair as «amount in the chosen unit»; `onYieldUnitChange` converts between units through `convertedYieldAmount_()`. Setting both directly from the link needs no conversion because the link's `qty` is already in the link's `unit`. A spec case pins the conversion-unit path.
- The link's unit is the daily-prep line's unit, which is the prep's yield unit in the usual case; when a line was made in a conversion unit it still works. Anything else falls back to the base yield, never to a wrong number.
- Backend / API: none. Data / migration: none.
- Model option check (`docs/agent/plan-checks.md`): no messy input and no model step; the export is code (numbers must be identical every time).
- Project checks: `docs/agent/plan-checks.md` — log-query item above; `[ui]` card `e2e/ui/893-1.spec.ts` with `signInQa`; Reuse Check filled; new pieces listed so `component-families.md` and `inventory.md` are in scope.

## Out of Scope
- Exporting the variance, count or par pages.
- Changing how the server computes on-hand, or counting waste of preps and dishes into stock.
- A daily-prep scale on the cook view for the on-hand amount (the link scales to the amount to make).
- Printing the daily-prep sheet.

## Critical Questions
- «after typing an amount» (F4): the plan scales the recipe to the amount **to make** on that line («להכין: 20 מנות»), not to the amount typed in «במלאי». Is that what you meant? (Default: yes. The on-hand amount is what is on the shelf, not what is cooked.)

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (`feedback-2026-12-09-cards.md`, F1 F2 F4 F5); F3 (variance demo data) is not in this plan.
- decision: F4 scales to `make` (the amount to make) and its unit, not to the typed on-hand amount; see Critical Questions.
- decision: F5 shows the par amount as the box's placeholder (a faded hint), not as a saved value, so nothing is written unless the cook types — the Human's wording was «value hint»; reverse: prefill the value and save it on blur.
- decision: a new key `daily_prep_par_unit` is added instead of editing `daily_prep_par` (the dictionary is append-only; the old key stays unused).
- decision: the export covers the period chosen on the page (today, week, month), in the same preview-and-Excel pattern as the menu; PDF/print is the preview's existing print button.
- decision: the stock line shows only for a product waste, because the server writes a stock movement only for products; preps and dishes show nothing, and the UI/UX note says why.
- decision: the owner's export has the cost columns and total; anyone else gets the file without money, matching what the page shows.
- Step 0: 10e0b1a6 ok, c679f36a ok, bd35dab9 ok (plan-text commits only).
- evidence: `pnpm exec ng test` on the 22 focused spec files -> exit 0, TOTAL 256 SUCCESS.
- evidence: `pnpm exec vitest run` on the 10 focused server test files -> exit 0, 317 passed; `node --test` on the 2 focused script tests -> pass 15, fail 0.
- evidence: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); kit-checks -> ok (6 checks); scope-check --diff -> ok.
- behaviour: the stock line of a counted product links to `/inventory/par` (the page, not the row: it takes no row parameter) — reverse: drop the link.
- not run: `e2e/ui/893-1.spec.ts` (written; no running app or QA login in the builder folder).
