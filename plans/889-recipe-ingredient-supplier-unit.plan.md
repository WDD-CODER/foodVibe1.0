# Plan 889 — Recipe builder: pick the supplier of an ingredient, and its unit follows

Status: draft
Depends-on: none
Caused-by: 881, 536, 805
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (C5, with the Human's correction: any unit)

## Problem Statement

A product can be bought from several suppliers, and each supplier may sell it in its own unit (a sack of 10 kg from one, a sack of 25 kg from another, kilos from a third, litres from a fourth). Plan 881 let a purchase unit name the suppliers that sell it (`purchaseOptions[].supplierIds`). The recipe builder does not use that yet. The Human's feedback (C5): on an ingredient line of a product with several suppliers, let me pick the supplier, not only the average; picking one switches the unit to that supplier's unit when it differs (any unit — kg, litre, unit, sack, …); the average is computed on the product's base unit through each unit's conversion.

What the code does today (read on `orch/pilot-w3` at `686dc4b6`):

1. **The picker exists but only prices per base unit.** `app-supplier-picker` (`shared/supplier-picker/`, a truck button on the cost cell, shown when the product has 2 or more priced suppliers) stores the pick in the line's `supplierId`. `chooseSupplier` (`core/engine/supplier-choice.ts`) turns it into one price per base unit. The line's unit is never touched, and the picker rows show only the supplier name and the price per base unit.
2. **Purchase-unit suppliers are unused.** Both `RecipeCostService.computeIngredientCost` (`core/services/recipe-cost.service.ts`) and the table's `updateLineCalculations` (`recipe-ingredients-table.component.ts`) find the purchase unit with `purchaseOptions.find(o => o.unitSymbol === ing.unit)` — the first option with that symbol, whatever the supplier. A unit with `priceOverride` costs `amount × priceOverride` for every supplier choice.
3. **Two copies of the cost rule.** The table's `updateLineCalculations` re-implements the product branch of `computeIngredientCost` (unit option, override, base-unit conversion, yield factor) instead of calling `RecipeCostService.getCostForIngredient`. The brief for this plan says: keep the one cost rule, no second formula.
4. **The unit select collapses same symbols.** `getAvailableUnits` builds a `Set` of symbols, so two purchase units of the same symbol (two sacks with different suppliers and amounts) show as one entry.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/supplier-unit.util.spec.ts --watch=false` passes: `purchaseOptionFor(product, unit, supplierId)` returns the option of that symbol listing the supplier, else the option of that symbol with no suppliers, else the first option of that symbol, else null; `supplierUnitOf(product, supplierId)` returns the option listing that supplier (the first when several), else null; `convertLineAmount` turns 20 kg into 2 sacks of 10 kg, 2 sacks of 10 kg into 8 sacks of 2.5 kg, and 5 kg into 5.4348 litres through a litre unit of 0.92 kg, rounded to 4 decimals; a unit the product does not know returns null (the amount is kept).
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/recipe-cost.service.spec.ts --watch=false` passes, with cases: one supplier picked → the cost of that supplier's price through that supplier's unit conversion; no supplier picked with two priced suppliers → the average over the suppliers of each one's cost for the same line (two suppliers selling the same «שק» at 10 kg and 25 kg give the mean of the two per-supplier costs); a purchase unit with `priceOverride` and no suppliers still costs `amount × priceOverride` for every choice (old data unchanged); a purchase unit with `priceOverride` and a supplier list uses the override only for a listed supplier and converts through the base unit for an unlisted one; every case that passed before still passes unchanged.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts --watch=false` passes, with cases: picking a supplier whose unit differs switches the line's unit and converts the amount, keeps the food quantity, and shows an undo notice; picking a supplier whose unit is the same changes only the price; picking «automatic» keeps the current unit; the unit select lists two same-symbol units once each; the line cost shown equals `RecipeCostService.getCostForIngredient` for the same ingredient (no second formula); a staff member (no money rights) cannot pick.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/supplier-picker/supplier-picker.component.spec.ts --watch=false` passes, with cases: a row shows the supplier's own unit name when it sells in a purchase unit; a supplier without one shows only its price per base unit; the existing cases pass unchanged.
- [ ] [auto] `grep -n "unitSymbol === " src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts src/app/core/services/recipe-cost.service.ts` → no line that looks up a purchase unit by symbol alone (every lookup goes through `purchaseOptionFor`).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/889-1.spec.ts` (sign in with `signInQa`, demo data): open a recipe that uses rice (two suppliers, one of them selling it in a sack), open the truck button of the rice line, pick the sack supplier, and assert the line's unit shows «שק» and the line cost changes.
- [ ] [human] Recipe builder, a recipe with a product sold by two suppliers in different units · on its line press the truck button · each supplier row shows its price and, where it has one, its own unit; pick the supplier that sells in a sack · the unit changes to the sack, the amount is converted so the quantity of food is the same, a notice says so with an undo, and the cost is that supplier's.
- [ ] [human] The same line · pick «אוטומטי» (average) · the unit stays, the cost is the average of the suppliers and «ממוצע» shows; pick the other supplier · its price and its unit.
- [ ] [human] A product with one supplier only · its recipe line shows no supplier picker and no «ממוצע».

## Execution Mode
- Parallel: yes with plans that do not touch `recipe-ingredients-table`, `recipe-cost.service.ts` or the supplier picker.
- Concurrent plans: 888 (it edits `core/engine/supplier-choice.ts` for the one-supplier case and `recipe-ingredients-table.component.spec.ts` for a «ממוצע» case; 889 does not edit `supplier-choice.ts`, and the two plans' spec cases do not overlap — if both land, run both spec files), 886, 887.
- Isolated DB: no — no stored shape changes: the ingredient already stores `supplierId` and `unit`.

## Read-Write Scope

```scope
src/app/shared/custom-select/custom-select.component.ts
src/app/shared/custom-select/custom-select.component.html
src/app/shared/custom-select/custom-select.component.spec.ts
src/app/core/utils/supplier-unit.util.ts
src/app/core/utils/supplier-unit.util.spec.ts
src/app/core/services/recipe-cost.service.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/shared/supplier-picker/supplier-picker.component.ts
src/app/shared/supplier-picker/supplier-picker.component.html
src/app/shared/supplier-picker/supplier-picker.component.spec.ts
src/app/core/utils/breadcrumbs.md
public/assets/data/dictionary.json
e2e/ui/889-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/889-recipe-ingredient-supplier-unit.plan.md
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `src/app/core/engine/supplier-choice.ts` and its spec (the one price rule per base unit; plan 888 changes its one-supplier branch), `src/app/core/utils/product-source.util.ts` (`getEffectivePrice`), `src/app/core/utils/purchase-option-rate.util.ts` and `shared/schemas/units/to-base.ts` (`optionRateInBase`, the one unit rule shared with the server — not edited), `src/app/core/engine/event-plan.engine.ts` (lines around 93–112 and 403: its own purchase-unit reads; stays as is), `src/app/core/utils/product-price.util.ts`, `shared/schemas/entities/product.schema.ts` (`purchaseOptions`), `shared/schemas/entities/recipe.schema.ts` (ingredient `supplierId`, `unit`), `src/app/core/services/user-msg.service.ts` (`onSetSuccessMsgWithUndo`), `src/app/core/services/unit-registry.service.ts`, `docs/brain/invariants.md`, `docs/agent/standards-domain.md` (unit add-option rule).

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — no entity shape changes: the ingredient keeps its existing `supplierId` and `unit`, and the product keeps `purchaseOptions[].supplierIds`; no write path is touched and no shared schema file is in scope.
- INV-5: preserves — no unit or term is created or renamed; the unit select keeps its add-unit row and the registry stays the only unit store.
- INV-1, INV-2, INV-3, INV-6, INV-7: not reached — client-side costing only; no server file, no cross-document write, no AI call.

## Reuse Check
- `supplier-unit.util.ts` (`purchaseOptionFor`, `supplierUnitOf`, `convertLineAmount`) — family: helpers — rung: 3 — why: today four places look a purchase unit up by symbol (`recipe-cost.service.ts`, the table, `product-price.util.ts`, the event engine); this is the one lookup that knows suppliers. It lives in `core/utils/` beside `product-source.util.ts` and `purchase-option-rate.util.ts` and imports the shared `optionRateInBase`; no second unit rule.
- `RecipeCostService.getCostForIngredient` — family: event-plan — rung: 1 — why: the table's own copy of the product cost branch is deleted and the table calls the service (one cost rule).
- `app-supplier-picker` — family: supplier-picker — rung: 1 — why: the existing picker gets a second text on its rows (the supplier's unit); no new picker.
- `onSetSuccessMsgWithUndo` — family: feedback — rung: 1 — why: the existing notice with undo, as removing a line already uses.

## Adopt Check
- none — why: no package is added.

## Defaults
- hints-in-tooltips — applies — how: the picker's explanation of a row (supplier, price, unit) stays in its existing tooltip; no hint text is added on the page.
- house-tooltip — applies — how: the shared `[appTooltip]` already on the picker button; no browser title.
- unit-dropdown-add — applies — how: the line's unit select keeps its `__add_unit__` row (the product-unit creator); this plan does not change it.
- disabled-explains-why — applies — how: a staff member's picker rows keep `appDisabledWhy` with `money_locked_hint` as today.
- house-keyboard-focus — applies — how: the picker keeps its keyboard handling and Escape; after a pick that switches the unit the focus returns to the truck button.
- dropdown-opens-down — exception — why: the picker is an anchored popover (anchored-popup rule), not a dropdown list under a field; its placement code is untouched.
- anchored-popup — applies — how: unchanged `placeInViewport` placement; a row's second text only adds width, which the popover already measures.
- confirm-destructive-action — exception — why: switching the unit changes the line, not stored data until the recipe is saved, and the undo notice puts it back.
- live-summary — applies — how: the line cost and the recipe totals recompute from the draft line (unit, amount, supplier) before saving, as `updateLineCalculations` does today.
- unsaved-changes-on-leave — applies — how: the recipe page's guard already asks; a pick marks the line and the array dirty as it does now.
- one-breakpoint-set — exception — why: no `@media` rule is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef costing a dish, I want to pick the supplier of an ingredient on its line, so the cost is the price of the supplier I really buy from.
- As a chef, I want the line's unit to switch to that supplier's unit (the sack, the litre, the kilo) so I do not convert by hand.
- As a chef, I want the average to stay a fair average when suppliers sell in different units.

## Functional Requirements

### Must Have (P0)
1. **One lookup that knows suppliers.** `purchaseOptionFor(product, unit, supplierId)`: among the purchase options with that symbol, the one whose `supplierIds` lists the supplier; else the one with no suppliers (sold by anyone); else the first; null when no option has the symbol. `supplierUnitOf(product, supplierId)`: the purchase option whose `supplierIds` lists the supplier (the first when several), else null (the supplier sells in the base unit).
2. **One cost rule, supplier-aware.** `RecipeCostService.computeIngredientCost` (product branch) prices a line for a supplier `s` as before — unit option via `purchaseOptionFor(product, unit, s)`; a `priceOverride` above 0 counts only when the option lists `s` or lists no supplier (old data keeps costing the same); otherwise the amount goes to base units through the option's conversion (`optionRateInBase`) or the registry, divided by the yield factor, times `s`'s price per base unit. With a picked supplier the line costs that supplier's value. With no pick (or a pick with no price) the cost is the mean, over the product's priced suppliers, of each one's cost for the same line (amount, unit) — so the average is taken on base units through each supplier's own unit conversion. With no priced supplier it falls back to the product's general price, as `chooseSupplier` does. `chooseSupplier` itself is not changed.
3. **The table calls the service.** The product branch of `updateLineCalculations` in the table is replaced by a call to `getCostForIngredient` with the line as an `Ingredient` (the recipe branch is already a service call and stays). The spec compares the table's number with the service's for the same ingredient.
4. **Picking a supplier moves the unit.** `onSupplierPicked(group, supplierId)` (owner only, as today): when `supplierId` is not null and `supplierUnitOf(product, supplierId)` exists with a symbol different from the line's unit, the line's unit becomes that symbol and the amount is converted with `convertLineAmount` so the quantity of food stays the same (rounded to 4 decimals); a notice «היחידה הוחלפה ל{{unit}} של {{supplier}}» with an undo (`onSetSuccessMsgWithUndo`) puts the unit, the amount and the supplier back. When the supplier sells in the base unit and the line is in a purchase unit, the unit is left alone (it is still convertible). «Automatic» (null) never changes the unit. When the amount cannot be converted (a unit that is in neither the product's options nor the registry), the unit is not switched and no notice is shown; only the supplier changes.
5. **The unit select shows every purchase unit.** `getAvailableUnits` lists same-symbol purchase units once per symbol (one «שק» entry is right: the supplier pick decides which sack costs the line), and adds the supplier name in the option's tooltip when several options share a symbol. The current unit is always in the list.
6. **The picker rows show the supplier's unit.** A row gets a second small text with the supplier's own purchase unit and its amount («שק · 25 ק"ג») when `supplierUnitOf` finds one; a supplier selling in the base unit shows only its price. The picker's «אוטומטי» row text is unchanged («הזול ביותר (אוטומטי)»).
7. **Visibility and staff.** The picker stays visible for products with two or more priced suppliers (unchanged: one supplier needs no picker). A staff member sees the current supplier and unit but cannot change them (unchanged).

### Should Have (P1)
- The picker's tooltip names the current supplier and its unit.

## UI/UX Notes
- Page recipe: none — the recipe builder page frame is unchanged; this changes one cell's popover text and one notice.
- Dictionary keys (`public/assets/data/dictionary.json`, append only): `recipe_line_unit_switched` «היחידה הוחלפה ל{{unit}} של {{supplier}}», `supplier_picker_unit` «{{unit}} · {{amount}} {{base}}», `supplier_unit_option_hint` «נמכר אצל {{suppliers}}».
- Row text uses logical CSS from the picker's existing stylesheet; no scss file is added (the picker's `.scss` is not in scope: the second text reuses the existing `supplier-picker__price` and `c-chip` classes; if a rule is truly needed, ask `approved: src/app/shared/supplier-picker/supplier-picker.component.scss`).

## Atomic Sub-tasks

- [x] 889-1: Find the purchase unit of a supplier in one place — `purchaseOptionFor`, `supplierUnitOf`, `convertLineAmount` with a spec — src/app/core/utils/supplier-unit.util.ts, src/app/core/utils/supplier-unit.util.spec.ts, src/app/core/utils/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [x] 889-2: Cost a recipe line for the supplier picked, and the average through each supplier's own unit — one supplier-aware product branch, old data unchanged — src/app/core/services/recipe-cost.service.ts, src/app/core/services/recipe-cost.service.spec.ts
- [x] 889-3: Make the recipe table use the one cost rule — delete its own copy of the product formula, call the service — src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
- [x] 889-4: Switch the line to the supplier's unit when a supplier is picked — convert the amount, notice with undo, owner only — src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
- [x] 889-5: Keep two same-symbol units apart in the unit list and show the supplier's unit in the picker — src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts, src/app/shared/supplier-picker/supplier-picker.component.ts, src/app/shared/supplier-picker/supplier-picker.component.html, src/app/shared/supplier-picker/supplier-picker.component.spec.ts
- [x] 889-6: Add the new words to the dictionary — keys in UI/UX Notes — public/assets/data/dictionary.json
- [x] 889-7: Add the sign-in card for picking the sack supplier of rice — e2e/ui/889-1.spec.ts
- [x] 889-8: List every other place that finds a purchase unit by symbol alone — `product-price.util.ts`, `event-plan.engine.ts`, the inventory list, the server import: write the list in Execution Notes; fix only the ones inside this scope — plans/889-recipe-ingredient-supplier-unit.plan.md

## Technical Considerations
- Dependencies: `RecipeCostService` (its `unitRegistry_` and `kitchenState_`), `KitchenStateService` (`productsById_`, `suppliersById_`), `UnitRegistryService`, `UserMsgService`, `optionRateInBase`.
- New files: `src/app/core/utils/supplier-unit.util.ts` + spec, `e2e/ui/889-1.spec.ts`.
- Model changes: none. The ingredient already stores `supplierId` (a pick) and `unit`.
- Backend / API: none. The server's `@schemas/units/to-base` stays as it is, so server and browser still convert alike.
- Data / migration: none. A recipe saved before this plan loads and costs the same, because an option with no suppliers still takes `priceOverride` for every supplier choice.
- Size: M to L (a util, a cost-rule change with a spec, a table change, a picker change). If the cost-rule change grows beyond `computeIngredientCost`, stop and write the finding in Execution Notes before widening.
- `decision:` the average is the mean of each priced supplier's cost for the same line (amount, unit), each through its own unit conversion — it equals the old base-unit average whenever the suppliers share the unit conversion, and differs only where the suppliers' units really differ. See Critical Questions.
- `decision:` switching the unit converts the amount so the food quantity stays the same (2 kg → 0.2 sacks of 10 kg). The alternative (keep the number) would silently change the quantity by ten times.
- `decision:` the unit select keeps one entry per symbol; the supplier pick, not a second «שק» entry, decides which sack costs the line.
- `decision:` a unit that cannot be converted is not switched and no notice is shown, so the cost never goes to 0 by a pick.
- `decision:` the event-plan engine (`event-plan.engine.ts`) and `product-price.util.ts` are not changed here; their purchase-unit reads are listed in 889-8 for a later plan, since an event plan prices per base unit through `chooseSupplier` and does not use the line's unit symbol to choose a sack.
- Project checks: `docs/agent/plan-checks.md` — the `log-query` Done-when item is above; the `[ui]` card uses `signInQa`; a new util is in the Reuse Check with `docs/brain/component-families.md`, `docs/brain/inventory.md` and `src/app/core/utils/breadcrumbs.md` in scope.

## Out of Scope
- Changing `chooseSupplier` or the one price rule per base unit (plan 888 only changes its one-supplier case).
- The event-plan engine, order texts and the supplier order screens (their per-supplier units are a separate plan).
- Adding purchase units to products, or editing a unit's suppliers (the product form, plan 881/888).
- A picker for sub-recipe lines or for a product with one supplier.
- A second unit select per line, or showing every supplier's cost side by side.

## Critical Questions
- Q1 (recommended: yes): the «ממוצע» of a line is the mean of each supplier's own cost for the same line, each through that supplier's own unit conversion. For two suppliers that sell the same sack at 10 kg and 25 kg this differs from a plain base-unit average of the two prices only when the sack costs differ per kilo; if the Human wants the older plain average on the base unit instead (units only convert amount to base, one price), say so before the run — it changes `computeIngredientCost` only.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback of 2026-12-09 (C5, the correction «any unit, not only kg and litre») and the investigation findings (`chooseSupplier` prices per base unit; `supplierIds` of purchase units unused; the unit select collapses same symbols). Code read on `orch/pilot-w3` at `686dc4b6`.
- note: the supplier picker already exists (plan 536/811) with a pick that is stored on the line; what is missing is the unit following the pick, the per-supplier unit in the cost, and the single cost rule.
- decision: no change to the saved recipe shape; old recipes keep their cost.
- 2026-12-11 round 2 (fresh builder, re-implemented from base 1065666 after review STOP on round 1):
  - rev-1 fixed: `productLineCost_` (`recipe-cost.service.ts`) counts a unit's `priceOverride` when the option lists the supplier, lists none, or when the product has no priced supplier at all (supplier `null` — the unit's own price is then the only price). Spec: "a unit's own price still counts when the product has no priced supplier".
  - rev-2 fixed: the plan 811 placement case in `supplier-picker.component.spec.ts` is left exactly as on base (still `async` with `await fixture.whenStable()`); only new cases were added.
  - 889-1: `src/app/core/utils/supplier-unit.util.ts` + spec (`purchaseOptionFor`, `supplierUnitOf`, `convertLineAmount`, `pricedSupplierIds`, `sharedSymbolSupplierIds`); entry in `docs/brain/component-families.md` (helpers, supplier-picker). `src/app/core/utils/breadcrumbs.md` does not exist (the utils table lives in `src/app/core/breadcrumbs.md`, not in scope); `node scripts/breadcrumbs-check.mjs` → BREADCRUMBS: clean. `docs/brain/inventory.md` needed no change (family `helpers` already listed).
  - 889-2: product branch = mean over priced suppliers of `productLineCost_(s)`; a picked priced supplier = its own cost; no priced supplier = general price. Weight rows (`IngredientWeightRow.supplierId`) also take the picked supplier's sack.
  - 889-3: the table's `updateLineCalculations` product branch calls `getCostForIngredient(lineAsIngredient_(group))`; its old formula (and its `calculated_cost_per_unit` fallback) is gone.
  - 889-4: `onSupplierPicked` → `switchToSupplierUnit_`: different symbol only (as the plan's P0-4 says; a same-symbol sack of another supplier keeps unit and amount), amount via `convertLineAmount`, notice `recipe_line_unit_switched` with undo restoring supplier, unit and amount. Focus already returns to the truck button in the picker's `pick()`.
  - 889-5: `getUnitOptions` keeps one entry per symbol and adds `hint` (`supplier_unit_option_hint`) when several options share it; `app-custom-select` options take an optional `hint` shown in the shared `[appTooltip]`. Picker rows show `supplier_picker_unit`; the button tooltip names the supplier with its unit (P1).
  - 889-6: three keys appended to `dictionary.json`.
  - 889-7: `e2e/ui/889-1.spec.ts` written, not run (no app/QA login in the worktree).
  - 889-8: other places that find a purchase unit by symbol alone (left as is, outside this scope): `src/app/core/utils/product-price.util.ts:15`; `shared/schemas/units/to-base.ts:95` (`toBase`, used by `src/app/core/engine/event-plan.engine.ts:219`, and the engine's own option loop at :404); `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts:780`; `src/app/pages/inventory/components/stock-variance/stock-variance.component.ts:387`; `src/app/pages/inventory/components/stock-count/stock-count.component.ts:647` and `src/app/pages/cook-view/cook-view.page.ts:1109` (existence checks only); `server/scripts/check-unit-weights.js:96` (existence check). The server import path has no symbol lookup of its own (grep of `server/services`, `server/routes`: none). Inside scope, the table's `isPurchaseUnitRow` and add-unit check now use `purchaseOptionFor`.
