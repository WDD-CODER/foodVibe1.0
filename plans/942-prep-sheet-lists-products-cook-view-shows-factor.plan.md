# Plan 942 — The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-26 (findings F-086, F-017)

## Problem Statement

A cook cannot prepare from the sheets the app gives. Findings: [F-086](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-086.md) (Major) and [F-017](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-017.md) (Minor).

- F-086: the printed prep sheet "דפי הכנה" > "לפי מנה" of the wedding event (250 guests, 330 portions per dish) lists preparations only. The salad (made straight from products) says "אין הכנות במנה זו"; the chicken dish lists one row "רוטב עגבניות ובצל 41.25 ק"ג" and nothing of what goes into the sauce. Only the by-supplier view has product amounts, summed over all dishes. Expected: the salad's products (tomatoes, onion, olive oil, salt at factor 330 ÷ 4 = 82.5) and the sauce at ×8.25 with its own products.
- F-017: in the cook view, scaling a dish by portions (12 portions of a 4-portion salad, 17 of the chicken dish) shows no factor badge ("×3.00", "×4.25") and no lit preset chip. Amounts of rows kept in kilos or litres come back as fractions that are 20 to 35 g off ("½ ק"ג" for 480 g, "1 ⅔ ק"ג" for 1,700 g, rule R-22 allows 0.04 of a unit), and grams are not shown.

Cause found in the code:
- `computeEventPlan` (`src/app/core/engine/event-plan.engine.ts`) walks every dish and its preparations and keeps, per dish, the products it needs in `ctx.contributions`, but it only adds preparations to `EventPlan.prepLines`; the per-dish products are merged into `rawLines` and the dish is forgotten. `buildPrepSheetGroups` (`src/app/core/utils/prep-sheet-groups.util.ts`) reads `prepLines` only, so a dish with no preparation is an empty group.
- The cook view (`src/app/pages/cook-view/cook-view.page.html`) draws the badge `×factor` only when `recipe.yieldUnit !== selectedUnit_()`; scaling in the recipe's own unit never shows it. Amounts go through `FormatQuantityPipe` (fractions within 0.04) in the unit stored on the ingredient row (kg, liter).

## Goals & Success Criteria

Goal: a cook can prepare a dish from the printed prep sheet (every product of the dish and of each preparation, scaled exactly) and sees the scale factor and exact amounts in the cook view. Findings: [F-086](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-086.md), [F-017](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-017.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/event-plan.engine.spec.ts` → passes with new cases: the wedding of F-086 (330 portions of a 4-portion salad with tomatoes 800 g, onion 160 g, olive oil 60 ml, salt 10 g) gives `ingredientLines` for the salad with tomatoes 66,000 g, onion 13,200 g, olive oil 4,950 ml, salt 825 g (factor 82.5); the chicken dish with 41.25 kg of a 5 kg sauce (tomatoes 6,400 g, onion 800 g, oil 400 ml, salt 100 g per batch) gives the sauce lines tomatoes 52,800 g, onion 6,600 g, oil 3,300 ml, salt 825 g (factor 8.25, not rounded to whole batches, R-D02), each line carrying the dish and the preparation it belongs to.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/prep-sheet-groups.util.spec.ts` → passes with new cases: "לפי מנה" for the salad lists 4 product rows (עגבניות 66 ק"ג, בצל 13.2 ק"ג, שמן זית 4.95 ליטר, מלח 825 גרם) and no longer says "אין הכנות במנה זו"; the chicken group lists the sauce row (41.25 ק"ג) and then the sauce's 4 products (52.8 ק"ג, 6.6 ק"ג, 3.3 ליטר, 825 גרם) with the column "בתוך" naming the sauce; the repeat of F-086 (250 guests, sauce 125 ק"ג, onion 25 ק"ג directly in the dish, 25 ק"ג in the sauce, 25 ק"ג in the salad) lists each of the three onion rows separately, not summed; the printed table has the extra column only on this view; a dish with nothing to list keeps its "אין הכנות במנה זו" line.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/rounding.spec.ts` → passes with new cases for the cook amount: 2.4 kg → 2,400 gram; 0.48 kg → 480 gram; 1.7 kg → 1,700 gram; 1.36 kg → 1,360 gram; 0.12 liter → 120 ml; 0.17 liter → 170 ml; a unit that is not kg or liter (unit, tablespoon) comes back unchanged.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/cook-view/cook-view.page.spec.ts` → passes with new cases: the salad (yield 4 portions) typed to 12 portions shows the badge "×3.00" and lights the preset "3x"; the chicken dish typed to 17 shows "×4.25" and no preset lit; 1x shows no badge; the salad rows read tomatoes 2,400 גרם, onion 480 גרם, oil 120 מ"ל and the chicken dish rows 3,400, 1,700, 1,360 גרם and 170 מ"ל, with no fraction sign.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Event page of the wedding (250 guests) · "פעולות מהירות" > "צ׳קליסט והדפסות" > "דפי הכנה" > "לפי מנה" > "תצוגה" · the salad lists its four products with their amounts and the chicken dish lists the sauce and, below it, the sauce's products with the column "בתוך" saying which preparation each belongs to.
- [human] Cook view of the salad · type 12 in the number box next to "מנה" · the badge "×3.00" shows next to the box and the amounts are whole grams with no ½ or ⅓.

Proved later by (Phase 3, run by the loop, not the builder): kept script ct-d12 (truth rows CT-D12-12 salad products at factor 82.5 and CT-D12-13 sauce at ×8.25 with its products), kept script pc-d03 (truth rows PC-D03-15, PC-D03-16, PC-D03-18 and PC-D03-22: the factor badge and the amounts in grams; the catering rows CT-D03-18, -21, -24, -27, -30 and -33 name the factor).

## Execution Mode
- Parallel: no.
- Concurrent plans: 928 (event-plan.types.ts), 930 (event-plan.engine.ts and its spec) edit the same engine files; run this plan after them or merge carefully.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/event-plan.types.ts
src/app/core/engine/event-plan.engine.ts
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/utils/prep-sheet-groups.util.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/core/engine/rounding.ts
src/app/core/engine/rounding.spec.ts
src/app/pages/cook-view/cook-view.page.ts
src/app/pages/cook-view/cook-view.page.html
src/app/pages/cook-view/cook-view.page.spec.ts
server/test/order-text.test.js
src/app/core/engine/event-plan.service.spec.ts
src/app/core/engine/event-pricing.spec.ts
src/app/core/engine/merged-plan.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/engine/portions-plan.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/prep-sheet.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/utils/data-quality.util.spec.ts
src/app/core/utils/purchase-orders.util.spec.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/core/utils/stock-offset.util.spec.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts
docs/brain/component-families.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the event-plan engine stays the one place that computes quantities (the new lines are the arithmetic the cost and the order lists already use, only kept per dish instead of dropped); no storage, route, tenancy, taxonomy or AI rule is touched.

## Reuse Check

- `ingredientLines` on `EventPlan` — family: none — rung: 4 — why: the per-dish product amounts the engine already computes (`ctx.contributions`) are kept in one new optional array of the same plan object; no component, util, pipe or service is added.
- `cookAmount` in `rounding.ts` — family: none — rung: 4 — why: a three-line sibling of `formatQty`, the file that already owns display rounding; nothing registered fits (`formatQty` turns grams into kilos, the opposite).

## Adopt Check
- ingredientLines on EventPlan — verdict: skip — why: a field of the project's own plan object, filled from data the engine already holds; no library or package does this.
- cookAmount in rounding.ts — verdict: skip — why: a three-line unit conversion beside `formatQty`; no package is needed.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: a dish with nothing to list keeps its existing empty line; no new list
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan adds no hint
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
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
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is involved
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a cook, I want the prep sheet to list the products of each dish and each preparation so that I can prepare from the paper.
- As a cook, I want the cook view to show how many times the recipe was scaled and the exact grams so that I can check my work.

## Functional Requirements

### Must Have (P0)
- [ ] The engine keeps, per dish, the products of the dish and of each preparation it uses, scaled exactly (no whole batches), without changing any cost or order number.
- [ ] The prep sheet "לפי מנה" (screen, paper and Excel, which share one builder) lists those products under the dish, after its preparation rows, with the preparation named in a column "בתוך".
- [ ] The cook view shows "×factor" whenever the scale differs from 1, and lights the preset chip when the factor equals it.
- [ ] The cook view shows rows kept in kilos or litres in grams or ml as whole numbers (exact amounts, no fractions).

### Should Have (P1)
- [ ] A product that is not linked or no longer exists still appears on the sheet with its own name and unit.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; the prep sheet gets rows and one table column on its existing printed page, the cook view one badge rule and one unit rule.
- New dictionary key (append): `prep_sheets_col_from`: "בתוך".
- The extra column appears only when the group has product rows (the view "לפי מנה"); "לפי קטגוריה", "לפי תחנה" and "לפי ספק" are unchanged.
- The cook view keeps its per-row unit switch; grams or ml are only the starting unit of a row whose stored unit is kg or liter.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Keep the products of every dish and every preparation in the event plan — add an optional list of per-dish product lines (dish, owner dish or preparation, name, amount, unit) to the plan type and fill it from the walk, one line per product per owner, for items with portions — src/app/core/engine/event-plan.types.ts, src/app/core/engine/event-plan.engine.ts
- [x] A2: Prove the engine numbers of the wedding — salad at factor 82.5 and sauce at ×8.25 with the amounts of the first Done-when item, and that costs, raw lines and prep lines are unchanged — src/app/core/engine/event-plan.engine.spec.ts
- [x] A3: Put the products on the prep sheet under each dish — after the preparation rows add one row per product with its amount (kilos from 1,000 g, house rounding) and the preparation it belongs to; a table column "בתוך" on this view only; a dish with nothing keeps its empty line — src/app/core/utils/prep-sheet-groups.util.ts
- [x] A4: Prove the sheet rows with the salad, the sauce and the repeat business — src/app/core/utils/prep-sheet-groups.util.spec.ts
- [x] A5: Add the cook amount helper — turns an amount in kg into grams and in liter into ml (whole numbers), leaves every other unit as it is — src/app/core/engine/rounding.ts, src/app/core/engine/rounding.spec.ts
- [x] A6: Show the factor and exact amounts in the cook view — the badge shows whenever the factor is not 1, the preset chip lights when the factor equals it, rows in kg or liter start in grams or ml with no fraction — src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view.page.html
- [x] A7: Prove the cook view with 12 and 17 portions — specs for the badge, the chip and the amounts of the Done-when item — src/app/pages/cook-view/cook-view.page.spec.ts

## Technical Considerations
- Client only. The engine adds one optional array (`ingredientLines?`) so every existing consumer and every literal `EventPlan` in a spec keeps compiling. `walkIngredient` already pushes each product contribution with the recipe it came from (`recipeId`); the final per-dish loop in `computeEventPlan` appends the line with `dishId: recipe._id`, `ownerId: c.recipeId`, `qty: c.net`.
- `buildPrepSheetGroups` in mode `by_dish` appends the rows; the other modes and `linesFromGroups` (the live prep sheet saves station mode) are untouched, so a saved live sheet does not change.
- The cook view helper never changes the stored recipe; only what is drawn and the number typed back (the existing `toRowUnitAmount` ratio) is kept consistent.

## Out of Scope
- Product rows on the views "לפי קטגוריה" and "לפי תחנה" and on the live prep sheet (the finding asks for the per-dish sheet; those views group preparations).
- The preset chip and amounts of the recipe builder (only the cook view is named).
- Rounding rule R-22 itself for other screens (the cook view stops using the fraction display for kg and liter rows; the pipe stays for other units).
- Unit choice F-003 (grams offered in the unit switch of a product kept in kg), planned apart.

## Critical Questions
- Q: Show grams on the printed sheet too (the truth rows say 66,000 גרם)? A: decided by Planner (recommended): no, the sheet keeps the house display of `formatQty` (66 ק"ג, 825 גרם), the same rule as the preparation rows of the same page and the recorded verdict "right, unit drift only" on those rows; the cook view starts in grams because its finding asks for them.
- Q: Add the products to all prep-sheet views? A: decided by Planner (recommended): only "לפי מנה"; the finding's complaint and the repeat both read that view, and the other views group preparations by category or station.
- Q: Put products into `prepLines`? A: decided by Planner (recommended): no. `prepLines` feeds the live prep sheet, the daily prep and the loading list; a product row in it would change them. A separate optional array leaves them as they are.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-26.
- behaviour: product rows sit under their dish after its preparation rows, each in the order of the recipe, with the column "בתוך" naming the preparation (empty for a product straight in the dish).
- behaviour: a product used twice by one dish through different owners (directly and inside a sauce) is listed twice, not summed (the repeat of F-086 expects three onion rows).
- behaviour: amounts on the sheet use `formatQty` (kg from 1,000 g, two decimals); the cook view uses whole grams and ml for rows kept in kg and liter.
- behaviour: the factor badge shows for any factor other than 1 (within 1e-9), with two decimals as before.
- size: 10 files (0 new, 10 changed) plus the dictionary hotspot; one cause with two screens, kept as one plan (no spare number).
- Overlap: 928 and 930 also edit `event-plan.types.ts` / `event-plan.engine.ts`; this plan adds one optional field and one append, so a merge is mechanical.
- Step 0: drift checked by symbol (computeEventPlan, buildPrepSheetGroups, cook-view badge and amounts): no conflict.
- evidence: ng test (engine, sheet, rounding, cook view specs) -> 86 of 86; menu-export spec -> 13 of 13; server vitest (11 focused files) -> 328 passed; pnpm run build -> complete.
- resolved (ask 942-1): the prep-sheets component spec now expects the pasta dish to list its product and keeps a separate empty-dish case; the two Reuse Check pieces are listed in docs/brain/component-families.md.
- resume: the "בתוך" column now appears only on a by-dish group that has product rows (UI/UX Notes); its key is `prep_sheets_col_from`, as the plan names it.
- evidence (resume): ng test, 16 spec files -> 271 of 271; ng test, 11 more spec files -> 214 of 214; server vitest 3 files -> 20 passed, 8 files -> 308 passed; node --test style-716 -> 3 pass, design-handoff-ingest -> 12 pass.
- behaviour: an amount that would round to 0 g or 0 ml stays in kg or liter; a kg or liter unit picked by hand is written as a decimal.
- fix (review rev-1): a typed cook-view amount is converted with the unrounded ratio, not the number on screen (new case: 42.5 g shown as 43, 100 typed reads 100).
- evidence (rev-1): ng test on the cook view and rounding specs -> 34 of 34; 16 plan spec files -> 262 of 262; 30 other focused spec files -> 233 and 391 pass; server vitest 11 files -> 328 passed; node --test 2 files -> 15 pass; pnpm run build -> complete.
