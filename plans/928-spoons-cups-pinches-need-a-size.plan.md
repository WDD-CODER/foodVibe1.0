# Plan 928 — A spoon, a cup or a pinch without a size is not costed as grams: the row says "size missing" and the recipe says "חלקי"

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-16 (findings F-014, F-015, F-007)

## Problem Statement

A chef pastes "3 כפות טחינה גולמית" and "1 קורט מלח" (or types a spoon, or an AI draft brings "30" with no unit). The recipe
costs the spoons as grams: the tahini row ₪0.08, the pinch ₪0.003, and the header and the recipe book show ₪13.48 with no
"חלקי" badge. The same wrong number reaches the menu hints, the bell alert and the cook view. The owner's rule R-01
(Dandan, 2026-12-15): nothing built-in turns a spoon, cup, pinch or piece into grams; spoon, teaspoon and cup keep a fixed size
only as a VOLUME (15 / 5 / 240 ml) for a product measured in ml or liters; a size comes only from what the product itself holds; no
size means the line cannot be costed and is marked, never guessed. Findings (all in `C:\Users\danwe\Documents\foodvibe-readiness\findings\`):
[F-014](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-014.md) (Major), [F-015](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-015.md) (Minor), [F-007](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-007.md) (Polish).

Code, verified on main:
- `RecipeCostService.productLineCost_` (`src/app/core/services/recipe-cost.service.ts`) converts a unit that is not one of the
  product's purchase units with `convertToBaseUnits` = the registry's gram-equivalent table (`SYSTEM_UNITS` in
  `shared/schemas/units/to-base.ts`: tablespoon 15, cup 240, pinch 1, unit 1) divided by the product's base unit: spoons count as 15 g of
  anything, a pinch and a plain "unit" as 1 g. `computeIngredientCost` and `findMissing` only ask `isUnitRecognised` ("the registry has a
  key of that name"), so every such row looks fine.
- The event engine already refuses these lines (`toBase` in `shared/schemas/units/to-base.ts`: same unit, a purchase unit of the product, or the
  same family only: weight with weight, volume with volume; otherwise `no_conversion`). The recipe cost is the one place that is looser.
- The paste reader (`src/app/core/utils/ingredient-line-parser.util.ts`) knows "כף" but not the plural "כפות" the chef writes, so the word
  is not read as a unit and the line becomes `3 יחידה` with the spoon word left in the name.
- The yellow triangle in the ingredients table (`isWarningRow` in `recipe-ingredients-table.component.ts`) always shows the same tooltip
  `product_warning_hint`, never the field that is missing.

## Goals & Success Criteria

Goal: a recipe line whose unit has no size for its product is never costed as grams: the row costs ₪0.00, the recipe and every screen that reads it say "חלקי" and name the unit, the paste reader understands "כפות", and the yellow triangle says what is missing (findings [F-014](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-014.md), [F-015](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-015.md), [F-007](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-007.md)).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/units.spec.ts` → passes with new cases for `isUnitConvertible` (the shared rule: same as `toBase` returning a number): a kg product with tablespoon, pinch, cup or plain `unit` → false; with gram or kg → true; a liter product with 3 tablespoons → true (45 ml, R-01 "volume yes"); any product with its own purchase unit `כף` → true; a product whose base unit is `unit` with `unit` → true; an empty unit → false.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/recipe-cost.service.spec.ts` → passes with new cases from the findings: (a) PC-D03: `12.50 + 0.90` of priced rows plus `3 tablespoon` of tahini (kg product) and `1 pinch` of salt → the two rows cost 0, the recipe cost is ₪13.40 (not ₪13.48) and `computeRecipeCostStatus` is partial with two missing items of kind `unit` (units `tablespoon` and `pinch`, reason `no_size`); (b) CT-D03: 3 tablespoons of olive oil on a liter product at ₪28 a liter → ₪1.26 and not partial; `4 unit` of tahini at ₪22 a kg → 0 and partial (not ₪0.09); (c) the product's own typed size: 3 `tbsp` with a purchase unit `tbsp` = 0.015 kg of tahini at ₪25 a kg → ₪1.125; (d) RS-D03: 2 tablespoons of a preparation with a kg yield at ₪68 a kg → 0 and partial (not ₪2.04); a row with no unit field is still not checked.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/ingredient-line-parser.util.spec.ts` → passes with new cases: `3 כפות טחינה גולמית` → amount 3, unit `tablespoon`, name `טחינה גולמית`; `2 כפיות סוכר` → `teaspoon`; `2 כוסות קמח` → `cup`; `1 קורט מלח` → `pinch`; `3 כף טחינה` still reads as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/partial-cost-badge/partial-cost-badge.component.spec.ts` → passes with new cases: a `unit` item with reason `no_size` shows the typed unit and the text key `partial_unit_size_note`; an item with another reason keeps `partial_unit_note`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts` → passes with new cases: the yellow triangle's tooltip for a product with no category reads `המוצר חסר: קטגוריה — לחץ לעריכה`, for no category and no supplier `המוצר חסר: קטגוריה, ספק — לחץ לעריכה`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Recipe builder, button "הדבק מצרכים" · paste the two lines `3 כפות טחינה גולמית` and `1 קורט מלח` and press "הוסף" · the rows read unit `כף` and `קורט`, each row cost ₪0.00, and the "חלקי" badge shows.
- [human] Recipe builder, same recipe · open the "חלקי" badge · both rows are listed with their unit and the sentence "אין גודל ליחידה הזו עבור המוצר. הוסיפו את הגודל במוצר או בחרו יחידה אחרת."
- [human] Recipe builder, a row of a product with no category · hover the yellow triangle · the tooltip says what is missing ("המוצר חסר: קטגוריה — לחץ לעריכה") and shows in the shared tooltip box.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the yellow triangle on an ingredient row, whose explanation is a tooltip)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d03 (truth rows PC-D03-12 tahini row ₪0.00 and marked "חלקי", PC-D03-13 salt row not costed, PC-D03-14 recipe cost ₪13.40 with the badge), kept script rs-d03 (RS-D03-26 pesto row ₪0.00 marked, RS-D03-27 pinch not costed, RS-D03-28 header ₪6.45 "חלקי", RS-D03-37 cook view of the focaccia x2.5 ₪16 partial), kept script rs-d04 (RS-D04-29 "עלות למנה" ₪6.45 with the partial badge, RS-D04-30 profit and percent both "לא מלא"), kept script ct-d03 (CT-D03-15, -16, -17: tahini and salt rows ₪0.00 and "חלקי", recipe ₪45.26 "חלקי"). New check row F-007: add a product through "מלאי" > "הוסף מוצר" with only a name, a supplier price and a waste percent, use it in a recipe row and hover the yellow triangle on the row → expected "המוצר חסר: קטגוריה — לחץ לעריכה".

## Execution Mode
- Parallel: no.
- Concurrent plans: none.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/units/to-base.ts
src/app/core/engine/units.spec.ts
src/app/core/engine/event-plan.types.ts
src/app/core/services/recipe-cost.service.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/utils/ingredient-line-parser.util.ts
src/app/core/utils/ingredient-line-parser.util.spec.ts
src/app/shared/partial-cost-badge/partial-cost-badge.component.html
src/app/shared/partial-cost-badge/partial-cost-badge.component.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/merged-plan.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
src/app/core/utils/data-quality.util.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/utils/purchase-orders.util.spec.ts
src/app/core/utils/stock-offset.util.spec.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the unit rule stays in the one shared package (`shared/schemas/units/to-base.ts`) that browser and server both read; no stored shape changes.
- INV-none: preserves — no ownership, tenancy or taxonomy write is touched.

## Reuse Check

- none — one new function `isUnitConvertible` joins the shared unit rule in `shared/schemas/units/to-base.ts` (it is `toBase` returning a number); the badge, the tooltip and the parser extend their existing files.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — applies — how: the yellow triangle's explanation is the shared tooltip [appTooltip] (already on the triangle) with a text that names the missing fields
- unit-dropdown-add — exception — why: the unit dropdown is not changed; the add-unit option stays as it is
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
- house-tooltip — applies — how: the same shared tooltip box, so the new text opens on hover, focus and tap like the others
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: the shared tooltip already hides on a tap elsewhere
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is changed
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a private chef, I want a spoon of something with no known weight to be marked as not costed so that my recipe cost is not quietly wrong.
- As a chef who pastes a list, I want "3 כפות" to be read as spoons so that I do not retype each line.

## Functional Requirements

### Must Have (P0)
- [ ] A recipe line is costed only when its unit converts for its product: base unit, a purchase unit of the product, or the same family (weight with weight, volume with volume; spoon, teaspoon and cup are volume). Otherwise the line costs 0 and is listed as missing with its unit.
- [ ] The same rule holds for a line that is a preparation: the amount is read in the preparation's yield unit with its own yield conversions first, then the same family; no registry gram table.
- [ ] The "חלקי" badge says the size is missing when the unit is a known one without a size for that product.
- [ ] The paste reader understands the plural spoon, teaspoon and cup words.
- [ ] The yellow triangle names the fields that are missing.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; a note in an existing popover and a tooltip text.
- New dictionary keys: `partial_unit_size_note` = "אין גודל ליחידה הזו עבור המוצר. הוסיפו את הגודל במוצר או בחרו יחידה אחרת."; `product_warning_missing` = "המוצר חסר: {fields} — לחץ לעריכה" (the field names are the existing `missing_*` keys translated and joined with ", ").
- The existing keys `product_warning_hint`, `partial_unit_note`, `line_status_unit` stay as they are.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add one shared test for "can this unit be read for this product" — `isUnitConvertible(unit, product, units)` is true when `toBase(1, unit, product, units)` gives a number; an empty unit is false; covered in the units spec with the cases of the first Done-when item — shared/schemas/units/to-base.ts, src/app/core/engine/units.spec.ts
- [x] A2: Stop costing a unit without a size as grams — in `RecipeCostService` a product line uses `toBase` for a unit that is not a purchase unit (null = cost 0), a preparation line reads its amount with `readYield` (null = cost 0), and `findMissing` flags the row as kind `unit` with reason `no_size` when the registry knows the unit but the product has no size for it, `unknown_unit` otherwise; the existing "row with no unit field is not checked" rule stays — src/app/core/services/recipe-cost.service.ts, src/app/core/engine/event-plan.types.ts
- [x] A3: Cover the cost rule with the numbers of the findings — the four case groups (a) to (d) of the second Done-when item — src/app/core/services/recipe-cost.service.spec.ts
- [x] A4: Say "size missing" in the "חלקי" popover — the unit rows with reason `no_size` show `partial_unit_size_note` instead of `partial_unit_note`; spec for both — src/app/shared/partial-cost-badge/partial-cost-badge.component.html, src/app/shared/partial-cost-badge/partial-cost-badge.component.spec.ts
- [x] A5: Read "כפות", "כפיות" and "כוסות" when a list is pasted — a small plural table checked after the alias and dictionary lookups in `createUnitWordResolver`; spec with the paste lines of the findings — src/app/core/utils/ingredient-line-parser.util.ts, src/app/core/utils/ingredient-line-parser.util.spec.ts
- [x] A6: Make the yellow triangle say which details are missing — the tooltip text is built from the product's missing fields (`getProductMissingFields`) through the new key; the hint stays on the shared tooltip; spec — src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html, src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts

## Technical Considerations
- The recipe cost, the menu dish cost, the menu hints, the bell alert and the cook view all read `RecipeCostService`, so one fix there reaches them; the cook-view scaling of a row keeps its own weight maths.
- A recipe saved before the fix keeps its stored `calculatedCost` on each ingredient until it is opened and saved again; screens that recompute (recipe book, menu) show the new number at once.
- `UnitLookup.has` (the registry) decides `no_size` vs `unknown_unit`; no new service is needed.

## Out of Scope
- A row that picks a pack or an odd unit by itself and offers no grams (readiness cause C-15).
- Adding built-in spoon, cup and pinch choices to every product's unit list: R-01 says a size comes only from the product, and the existing "הוסף יחידה חדשה" dialog already asks "how many ... in one spoon of this product". A product that already has the unit is not offered it twice.
- The ingredient search hiding a product already in the recipe (F-015, third point): the paste route allows the second row and the fix direction does not ask for more.
- `menu-import.util.ts` still uses `isUnitRecognised` for the menu import preview.
- The event engine (already strict) and stock counts.

## Critical Questions
- Q: Give spoon, cup and pinch default sizes, or mark the row? A: decided by Planner (recommended): mark the row, per Dandan's R-01 ruling of 2026-12-15 ("no setting, no cost, marked, never guessed"); the volume sizes 15 / 5 / 240 ml stay usable for ml and liter products only.
- Q: Does a plain `unit` row on a kg product cost anything? A: decided by Planner (recommended): no, "unit" matches only "unit" (R-01 and R-03); the row is marked, and a product with its own purchase unit named `unit` (for example 0.3 kg) still costs through that option.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-16.
- behaviour: a line's reason is `no_size` when the registry knows the unit (a spoon, a pinch, a crate) and the product has no size for it, `unknown_unit` when the registry does not know it; both make the recipe partial.
- behaviour: a preparation line is read with the same strict yield reading the event engine uses, so recipe cost and event cost agree.
- behaviour: no change to stored ingredient rows or data; old `calculatedCost` values are replaced only when a recipe is saved again.
- size: 12 changed files, no new file (each spec belongs to its changed file); one cause, one plan.
- evidence: focused specs (48 files incl. units, recipe-cost, parser, badge, ingredients table) via ng test ChromeHeadless -> TOTAL 914 SUCCESS; pnpm run build -> exit 0; pnpm run lint -> 0 errors; override/ledger/breadcrumbs/icons/no-native-select/kit-manifest checks -> ok; log-query -> skip, no database.
- behaviour: a purchase-option-less product line in a unit of another family (a crate, a spoon on a kg product) is now marked `no_size` and costs 0; previously the registry gram table costed it.
- behaviour: the yellow-triangle tooltip falls back to `product_warning_hint` when the product names no missing field.
