# Plan 929 — Changing a product's unit converts its price, and prices read per kilo or litre instead of per gram

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-17 (findings F-008, F-136, F-036)

## Problem Statement

Prices are stored per the product's base unit, and many starter products are kept in grams. Three results for a client:

- F-008 (Major): a chef changes the unit of a product, or of a new-product row in the file import, from grams to kg; the price box keeps
  the old number, so tahini at ₪0.025 a gram becomes ₪0.025 a kg and every recipe using it costs almost nothing. After the chef retypes
  25, the price history shows the change as +99900% and the dashboard card "מחירים שעלו" lists it as a rise.
- F-136 (Minor): a real rise of red pepper from ₪12 to ₪15 a kilo reads "₪0.01 ← ₪0.02" on the card and in the history, because the
  stored per-gram price is shown rounded to agorot.
- F-036 (Minor): a price typed with no supplier is saved (`sources: [{ supplierId: '', price: 6 }]`) and used in costs as a price that
  belongs to nobody; nothing says so.

Findings: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-008.md`, `F-136.md`, `F-036.md` (same folder). Rules: R-05
(a price per gram or kg converts inside its family, 6 decimals), R-D18 ("מחירים שעלו" lists only real rises of a supplier's own price).

Code, verified on main:
- `src/app/pages/inventory/components/product-form/product-form.component.ts`: the `baseUnit` control's `valueChanges` only remembers
  `previousBaseUnit_`; the supplier prices (`supplierPrices_`), `buy_price_global_` and `noSupplierPrice_` are never converted.
- `src/app/pages/inventory/components/product-import/product-import.component.ts`: for a new-product row the unit select does
  `updateRow(id, { baseUnit })` only; a matched row is already converted by plan 843 (`priceInProductUnit`).
- `server/services/price-history.js` `manualPriceEntries(before, after)` compares each source price with the previous one; a unit change
  that rescales the price looks like a +99900% rise.
- `src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.ts` and
  `src/app/pages/inventory/components/price-history/price-history.component.*` print the stored per-base-unit price.
- The plain price box of the product form (`<app-form-field label="buy_price">`) has no word about the supplier; `app-form-field` already
  accepts a `hint` text key.

## Goals & Success Criteria

Goal: a chef who changes a product's unit keeps the same real price (₪25.00 a kg, not ₪0.025 a kg), sees prices in the unit she reads (a kilo or a litre), and is told when a price is saved with no supplier (findings [F-008](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-008.md), [F-136](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-136.md), [F-036](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-036.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/price-unit.util.spec.ts` → passes (new file) with: `priceInProductUnit(0.025, 'gram', 'kg')` = 25, (0.005, 'gram', 'kg') = 5, (0.012, 'gram', 'kg') = 12, (12, 'kg', 'gram') = 0.012, a price per `unit` against kg → null; and the new reading helper: stored 0.012 on a gram product → 12 per `kg`, 0.015 → 15 per `kg`; stored 0.02 on an ml product → 20 per `liter`; a kg, liter or unit product is returned unchanged with its own unit.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-form/product-form.component.spec.ts` → passes with new cases: changing the base unit of a product from gram to kg turns the supplier price 0.005 into 5 and 0.0042 into 4.2, converts `buy_price_global_` and `noSupplierPrice_` the same way and shows one message with the new price; changing between families (kg to unit) keeps every price and shows no conversion message; opening a saved product does not convert anything; with a price above 0 and no supplier the plain price box shows the hint key `price_no_supplier_hint`, and the hint is gone after a supplier is picked.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` → passes with new cases: a new-product row with price 0.025 in gram turned to kg reads 25; 0.022 in gram to kg reads 22; a row turned to a unit of another family keeps its price; a row with no price stays without a price.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts` → passes with new cases: a gram-based product with stored 0.012 to 0.015 shows `₪12.00` and `₪15.00` with the unit text for kg and +25.0%; a kg product (cucumber ₪5.50 to ₪6.05, +10.0%) is unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/price-history/price-history.component.spec.ts` → passes with a new case: the same pepper history shows previous 12.00 and new 15.00 with the kg unit and +25.0%.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/price-history.test.js`) → all tests pass on the in-memory database, with new cases: a product saved with base unit gram to kg and its supplier price 0.005 to 5 writes no priceHistory row; the same change with the price typed as 5.5 writes one row with prevPrice 5 and changePct 10; a change to a base unit of another family writes a row without prevPrice; a price change with no unit change still writes its row as before.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Inventory, "ייבוא מוצרים" · paste `טחינה גולמית - 0.025 ש"ח לגרם`, press "נתח", make the row a new product and change its unit from גרם to ק"ג · the price box reads 25.
- [human] Inventory, product edit (the starter product `סוכר`, unit גרם, supplier price 0.005) · change "יחידת בסיס" to ק"ג · the supplier price reads 5 and a message says the price became ₪5 per ק"ג; the price history of the product has no new row.
- [human] Dashboard · look at the card "מחירים שעלו ב-60 הימים האחרונים" after a price file raised the red pepper from 12 to 15 a kilo · the row reads ₪12.00 then ₪15.00 with "לק"ג" and +25.0%.
- [human] Inventory, new product · type a name and a price and leave the supplier empty · a short note under the price box says the price is saved without a supplier.

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d02 (truth rows PC-D02-03 tahini preview ₪25.00 per ק"ג; the sugar unit change of day 2 with no "+99900.0%" row in PC-D09 and in the dashboard card), the restaurant and catering repeats of the same unit change (RS-D02-33 tomatoes 8.00 per ק"ג and RS-D08-20 two price-history rows, RS-D12-12 three rows; CT-D02-05 tahini 22 per ק"ג; CT-D09 no day-2 unit rows on the card). New check row F-136: after importing `פלפל אדום` kg 12 for supplier `ירקות השדה` and then `docs/demo-files/price-list-above-agreed.csv` (kg 15), open the dashboard card "מחירים שעלו ב-60 הימים האחרונים" and the product's price history → the card row reads "פלפל אדום · ירקות השדה · ₪12.00 ← ₪15.00 · +25.0%" with "לק"ג", the history shows previous 12.00 and new 15.00. New check row F-036: open `/inventory/add`, type the name `עגבניות` and the price `6`, pick no supplier → under the price box the text "המחיר יישמר ללא ספק. בחרו ספק כדי שהמחיר יהיה שלו." shows; then import a file with no supplier column and the box "ספק לכל הקובץ" empty and save → the result panel lists the saved products under "נשמרו ללא ספק" (existing note `import_saved_no_supplier`).

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/units/price-unit.ts
src/app/core/utils/price-unit.util.spec.ts
src/app/core/breadcrumbs.md
src/app/pages/inventory/components/product-form/product-form.component.ts
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-form/product-form.component.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.ts
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.html
src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts
src/app/pages/inventory/components/price-history/price-history.component.ts
src/app/pages/inventory/components/price-history/price-history.component.html
src/app/pages/inventory/components/price-history/price-history.component.spec.ts
server/services/price-history.js
server/test/price-history.test.js
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-2: preserves — the history service still writes only rows of the product's own business; no cross-business read is added.
- INV-4: preserves — no schema changes; the shared unit helper stays in `shared/schemas`, read by browser and server.
- INV-none: preserves — no other invariant is touched.

## Reuse Check

- none — the conversion reuses `priceInProductUnit` (plan 843, family taxonomy); the per-kilo reading is one new function in the same shared file `shared/schemas/units/price-unit.ts`; the hint reuses the `hint` input of the form field and the message toast reuses the user-message service.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan adds no form and the conversion happens inside the existing form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: the no-supplier note is a field hint under the price box of a page form, not an explanation inside a dialog
- unit-dropdown-add — exception — why: the unit dropdowns are not changed
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no tooltip
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is changed
- show-source-file — exception — why: no uploaded file is added or changed

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef who pastes a price list, I want the price to stay right when I change a product from grams to kilos so that my recipe costs do not collapse.
- As an owner, I want the price-rise card to show the prices as my supplier prints them so that I can check them.

## Functional Requirements

### Must Have (P0)
- [ ] Changing the base unit of the product form inside one unit family (gram with kg, ml with liter) converts every price on the form (each supplier's price, the plain price, the no-supplier price) and says so once; across families nothing is converted and nothing is said.
- [ ] Changing the unit of a new-product row in the file import converts its price the same way.
- [ ] A save whose supplier prices differ from the stored ones only by that conversion writes no price-history row.
- [ ] The price-rise card and the price history show a gram product in kg and an ml product in litres, with the unit named.
- [ ] A price typed with no supplier shows a note under the price box that it is saved without a supplier.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; a note under an existing field, a unit word on two existing lines, one toast.
- New dictionary keys: `price_no_supplier_hint` = "המחיר יישמר ללא ספק. בחרו ספק כדי שהמחיר יהיה שלו."; `price_converted_to_unit` = "המחיר הומר ל{{unit}}: ₪{{price}}".
- The unit text on the card and the history reuses the existing key `quick_price_per_unit` ("מחיר ל{{unit}}") or the unit's own translated name; the builder picks the shorter form that fits the row ("לק"ג").
- The note is the form field's existing `hint` text; no new component.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add one reading helper to the shared price-unit file — `priceForReading(price, baseUnit)` returns the price per kg for a gram product, per liter for an ml product, and the same price and unit otherwise; cover it and `priceInProductUnit` with the numbers of the findings in a new spec — shared/schemas/units/price-unit.ts, src/app/core/utils/price-unit.util.spec.ts, src/app/core/breadcrumbs.md
- [x] A2: Convert the prices of the product form when its unit changes — in the `baseUnit` change subscription, after the first real unit has been set (never on loading a saved product, never for the "add new unit" entry), convert each supplier price, the plain price and the no-supplier price with `priceInProductUnit(old, previousUnit, newUnit)`, leave them when it returns null, and show the toast `price_converted_to_unit` once — src/app/pages/inventory/components/product-form/product-form.component.ts
- [x] A3: Say it when a price is saved with no supplier — the plain price box gets the hint `price_no_supplier_hint` while its value is above 0 and no supplier is chosen — src/app/pages/inventory/components/product-form/product-form.component.html, src/app/pages/inventory/components/product-form/product-form.component.ts
- [x] A4: Cover the form with specs — the cases of the second Done-when item — src/app/pages/inventory/components/product-form/product-form.component.spec.ts
- [x] A5: Convert a new-product import row's price when its unit changes — the unit select calls a new `setRowUnit(id, unit)` that converts a present price inside the family and keeps it across families; spec — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] A6: Write no history row for a pure unit change — `manualPriceEntries` compares each source with the previous price converted into the new base unit when the base unit changed (no comparison across families), and skips a source whose price equals that conversion; tests with the numbers of the Done-when item — server/services/price-history.js, server/test/price-history.test.js
- [x] A7: Show the rise card and the price history in the unit the chef reads — each row reads its product's base unit, converts both prices with the helper and prints the unit word beside them; specs with the pepper and cucumber numbers — src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.ts, src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.html, src/app/pages/dashboard/components/price-rises-card/price-rises-card.component.spec.ts, src/app/pages/inventory/components/price-history/price-history.component.ts, src/app/pages/inventory/components/price-history/price-history.component.html, src/app/pages/inventory/components/price-history/price-history.component.spec.ts

## Technical Considerations
- Prices stay stored per base unit; only the reading changes. The helper rounds to 6 decimals like `priceInProductUnit`, and the screens show two decimals of the converted price.
- The server never trusts the browser's conversion: `manualPriceEntries` derives the comparison itself from `before.baseUnit` and `after.baseUnit`.
- Rows already in `priceHistory` (for example the old +99900% rows) are test data and stay as they are; no migration.
- Server tests use the in-memory test database (the `price-history.test.js` helper); the builder never writes the shared local database.

## Out of Scope
- The import preview row of a product that already exists in grams: the printed price (0.025) beside the product's own unit while the saved price is converted (plan 843 already converts it; the confusing display of that row is not in the fix direction).
- Rewriting stored prices and history rows of existing test businesses.
- Blocking a save with no supplier: it is allowed, with a note (a client may keep one price for a product bought anywhere).
- Product quick-edit panels outside the product form that change a unit (they share the server comparison, so no false rise is written).

## Critical Questions
- Q: Convert the price when the unit changes, or ask? A: decided by Planner (recommended): convert inside one family and say so once with a toast; across families the old number has no meaning in the new unit, so it is left and nothing is said.
- Q: What does the no-supplier note do? A: decided by Planner (recommended): a field hint only; saving stays allowed. The import already lists products saved with no supplier after the save (`import_saved_no_supplier`); this plan does not add a preview warning there.
- Q: Show per kilo for every gram product? A: decided by Planner (recommended): yes, for the two families that have a bigger everyday unit (gram → kg, ml → liter); a kg, liter or count product shows its own unit.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-17.
- behaviour: the unit conversion toast appears once per change and only when at least one price moved.
- behaviour: the history comparison after a unit change uses the previous price converted to the new base unit; a price that differs from that conversion still writes a row (prevPrice = the converted one).
- behaviour: the card and the history convert only for display; the stored numbers and the threshold test (`changePct`) are untouched.
- size: 17 changed files in 10 areas plus their specs and one new spec file; one cause, one plan. A reviewer may split the history screens (A7) from the form and import (A2 to A6) if the run needs smaller steps.
- evidence: ng test (ChromeHeadless) price-unit.util 4/4, price-rises-card 8/8, price-history 7/7, product-form 49/49, product-import 108/108, diag-invoice-queue 6/6 → exit 0; `vitest run test/price-history.test.js` 13/13 → exit 0; build, lint, lint:icons, lint:no-native-select, override/ledger/breadcrumbs/ci-scope checks, kit-manifest and kit-checks → exit 0.
- behaviour: the card and history unit word is "ל" + the unit's translated name (לק"ג); shown only when the product's base unit is known.
- behaviour: a cross-family unit change on the server writes a row without prevPrice even when the number is unchanged (the old number has no meaning in the new unit).
- [ui] items: not written as e2e tests (no running app here); the four [human] items are left for the Human.
