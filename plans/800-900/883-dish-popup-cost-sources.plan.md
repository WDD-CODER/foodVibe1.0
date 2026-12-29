# Plan 883 — The restaurant dish popup: food cost %, several recipes and products, units of a recipe, and its cost bugs

Status: done
Depends-on: none
Snapshot: d52b2a5a

## Problem Statement

The Human's feedback on the dish popup of the restaurant menu («Dish modal», `c-modal-card c-modal-card--md`, component `menu-dish-dialog`):

> Add food cost % to the metrics.
> Removing an added recipe doesn't remove its cost until another product/recipe is added — bug.
> Allow more than one recipe and more than one product in a dish: chips "by recipe" / "by product" can both be active, each opens its container with a + to add more (selected items listed); "typed cost" and "quantity only" are exclusive single options.
> Adding an existing product says "old data the system doesn't know" — must be valid; if it happens elsewhere, validate all existing data.
> When picking a recipe/dish: choose its measurement unit from the ones that recipe/dish has (portion, kg, …) and the quantity (e.g. grams of the dish in the menu item).

What the code does today (read at d52b2a5a):

1. **Metrics.** The popup's live line («נטו», «עלות למנה», «נשאר למנה») has no food cost %. `MenuDishCostService.foodCostPct` and `isOverTarget` already exist; the menu page uses them, the popup does not.
2. **Removing a recipe does not take its cost away.** The popup keeps `recipeId_` and `productId_` when the search box is cleared (`recipeQuery_` is only text); `toDoc_` still writes the old id, so the cost stays until another pick replaces it. There is no «remove» action at all.
3. **One source only.** `menuDishSchema` (`shared/schemas/entities/menu-dish.schema.ts`) takes exactly one `costSource` of `recipe | product | typed | units` with exactly that source's fields (`recipeId`; `productId` + `productAmount` + `productUnit`; `typedCost`). A dish with two recipes and a product cannot be stored.
4. **A recipe has no quantity or unit.** A `recipe` source costs one yield unit of the recipe (`getRecipeCostPerUnit`); the dish cannot say «150 גרם».
5. **The «old data» message.** On a refused save the auth interceptor toasts `saveRefusalMessage`, which maps only the first path segment through `PATH_LABEL_KEYS` (`src/app/core/utils/server-refusal.util.ts`). That map has no menu-dish field, so every schema refusal on a dish save falls to `save_refused_hidden` («בפריט נשמר נתון ישן שהמערכת לא מכירה…») — whatever the real issue. The dialog's own inline error shows the raw `body.message ?? body.error` text. Why the server refuses an existing product is not yet known (see 883-1).

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm run test:server` passes, with new cases in `server/test/dish-analysis-schema.test.js`: a `components` dish with two recipes and a product is valid; an empty `components` list, a component with amount 0, an unknown `kind`, and `components` on a `typed` dish are refused; every old shape (`recipe`, `product`, `typed`, `units`) still validates; a frozen month row with `costSource: 'components'` validates; `dishComponentsOf` turns an old `recipe` dish and an old `product` dish into one component each and a `typed` dish into none.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/menu-dish-cost.service.spec.ts --watch=false` passes, with cases: two recipes and a product add up; a removed component lowers the cost; one gone component → `partial` with a `deleted` item, all gone → `missing`; a recipe unit the recipe does not know → `partial` with a `unit` item; an old `recipe` dish and an old `product` dish cost exactly what they cost before; `foodCostPct` of a components dish.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/recipe-units.util.spec.ts --watch=false` passes: a recipe with yield unit `unit` and conversions `[{ amount: 1, unit: 'kg' }]` offers `unit` and `kg`, once each, yield unit first.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.spec.ts --watch=false` passes, with cases: «לפי מתכון» and «לפי מוצר» both active; adding two recipes and a product shows three rows and the sum; removing a row lowers the cost line at once, with no further pick; clearing the search box adds or removes nothing; «עלות מוקלדת» and «כמות בלבד» clear the other chips and the rows; the unit select of a recipe row lists that recipe's units; the food cost % shows next to the other metrics; saving sends `costSource: 'components'` with `components`; opening an old `recipe` dish shows one recipe row with the recipe's own unit and saving it sends `components`.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/server-refusal.util.spec.ts --watch=false` passes: a refusal on `productAmount`, `productUnit`, `typedCost`, `priceWithVat` or `components` names the field in plain words; a refusal with no mapped path keeps `save_refused_hidden`.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts --watch=false` passes, with a case: a components dish row shows its summed cost, and «המתכון נמחק» / «המוצר נמחק» still show for an old dish whose single source is gone.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with a case: a price change on a recipe that sits inside a components dish still lists a suggested menu price for that dish.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [ui] `e2e/ui/883-1.spec.ts` on a seeded slot (demo data): open `/restaurant-menu`, open the dish «דמו — פלטת עוף וסלט» (two recipes and a product), see «עלות מזון» with a % in the popup, remove one recipe and see «עלות למנה» drop at once, and add an existing product and save with no «נתון ישן» message.
- [x] [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the dish popup's chips).
- [x] [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (the dish popup's save button with no item added).
- [x] [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (the dish popup).
- [x] [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (the unit select of a row).
- [x] [human] The dish popup looks right on desktop and phone: the two chips and the two single options, the lists of added items, the unit picker, the food cost %.

## Execution Mode
- Parallel: yes with plans that do not touch the restaurant menu, `menu-dish.schema.ts` or `server-refusal.util.ts`.
- Concurrent plans: 860 (same run pilot-w3). none known otherwise.
- Isolated DB: no — old dishes stay valid and are read through an adapter (see `decision:` in Technical Considerations).

## Read-Write Scope

```scope
shared/schemas/entities/menu-dish.schema.ts
src/app/core/models/menu-dish.model.ts
src/app/core/services/menu-dish-cost.service.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/utils/recipe-units.util.ts
src/app/core/utils/recipe-units.util.spec.ts
src/app/core/utils/server-refusal.util.ts
src/app/core/utils/server-refusal.util.spec.ts
src/app/pages/restaurant-menu/**
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
server/test/dish-analysis-schema.test.js
server/test/dish-analysis-store.test.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
server/scripts/lib/demo-pilot-data.js
public/assets/data/dictionary.json
e2e/ui/883-1.spec.ts
docs/agent/standards-backend.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
_shared/debt-baseline.json
.claude/todo.md
plans/883-dish-popup-cost-sources.plan.md
src/app/core/services/menu-dish-data.service.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
server/routes/generic.js
```

## Read Scope
- `shared/schemas/entities/dish-sales-month.schema.ts` (`frozenDishSchema` reads `DISH_COST_SOURCES`), `src/app/pages/monthly-plan/month-close.util.ts` (`buildFrozenDishes` copies `costSource` and takes the cost only from `costOf`), `src/app/core/services/recipe-cost.service.ts`, `src/app/core/engine/units.ts`, `src/app/core/interceptors/auth.interceptor.ts`, `server/routes/generic.js` (the write path and the 400 answer), `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the new shape is defined once in `shared/schemas/entities/menu-dish.schema.ts` and the server keeps validating every write against it; the client adds no second definition (`dishComponentsOf` lives in the schema file and both sides import it).
- INV-3: preserves — no rename, no re-key and no loop of writes: an old dish is converted by a read adapter and rewritten only when the owner saves that one dish in the popup (one PUT, one document). There is no migration script and no client loop. Frozen month rows keep their stored `costSource`; the enum only grows.
- INV-6: preserves — the `src/app/pages/**` glob reaches *ai* files by pattern only; no AI call is added or moved.

## Reuse Check
- `dishComponentsOf` — family: entity-schemas — rung: 3 — why: pure read adapter (old shape → components) in the existing menu-dish schema file; the cost service and the popup both import it, so the old shape is read in one place.
- `recipe-units.util.ts` — family: helpers — rung: 3 — why: `recipeUnitsOf` (yield unit plus its conversions); `engine/units.ts` and `recipe-cost.service.ts` already read `yieldConversions` inline, and this is the one list the popup's unit select needs.
- `.rm-row__grow`, `.rm-row__amount` — family: engine-classes — rung: 2 — why: two sizing rules on top of `.c-cluster` and `.c-input-wrapper` for an item row; layout only.

## Adopt Check
- none — why: no package is added.

## Defaults
- hints-in-tooltips — applies — how: the chips keep their hint as an `[appTooltip]` on the chip; the new «+» and remove buttons get an aria-label and a tooltip, no hint text on the modal.
- live-summary — applies — how: the cost line and the new food cost % are a `computed()` over the draft signals (`live_`), so a removed row changes them before saving.
- disabled-explains-why — applies — how: the save button uses `appDisabledWhy` with the reason «הוסיפו לפחות מתכון או מוצר אחד» (or the missing field) instead of a bare `disabled`.
- modal-scrollable — applies — how: the rows live inside `app-modal-shell`'s body, so a long list scrolls inside the popup.
- modal-centered — applies — how: the popup stays the existing centred `c-modal-card--md` shell.
- house-keyboard-focus — applies — how: after «+» picks an item the focus goes to that row's amount; after a remove it goes to the next row, else to the «+»; Escape closes only the popup.
- dropdown-opens-down — applies — how: the unit select and the search list use the existing `app-custom-select` / `app-search-combobox` placement.
- house-tooltip — applies — how: the shared tooltip `[appTooltip]` on the chips and on the «+» and remove buttons; no browser title.
- tooltip-tap-dismiss — applies — how: the shared `[appTooltip]` and `appDisabledWhy` directives already do it; no custom code.
- anchored-popup — exception — why: no new popup box; the search list and the unit select keep their existing anchored placement.
- house-scroll — exception — why: the popup body scrolls through `app-modal-shell`, which already uses `app-scroll-area`; the rows list adds no scroll area of its own.
- confirm-destructive-action — exception — why: removing a row only changes the unsaved draft (the popup's unsaved-changes question guards a mistake); nothing stored is deleted.
- empty-state-on-list — exception — why: the rows are part of a form, not a list page; an empty chip container shows the «הוסיפו לפחות מתכון או מוצר אחד» line.
- app-list-container — exception — why: no list page is added or changed; the rows are form rows inside the popup.
- row-action-icons — exception — why: the remove button is a single icon button in a form row, not a list row menu; it uses `.c-icon-btn` with the `trash-2` icon.
- loading-and-error-states — exception — why: no screen or load is added; the popup's save error stays the inline `c-field-error` line.
- one-breakpoint-set — exception — why: the new rows add no `@media` rule; they wrap with flex and logical properties.
- unit-dropdown-add — exception — why: the unit choices of a row are the units that recipe or product itself declares; a new unit belongs on that recipe or product, not in the dish popup.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a restaurant owner, I want a dish to hold two recipes and a product so its cost is the whole plate, not one part.
- As a restaurant owner, I want to say «150 גרם» of a recipe in a dish so the cost follows the amount I really serve.
- As a restaurant owner, I want to see the food cost % in the popup so I know at once if the dish is over target.
- As a restaurant owner, I want removing an item to take its cost away at once, and saving an existing product to just work.

## Functional Requirements

### Must Have (P0)
1. **Food cost %.** The popup's live line gets «עלות מזון» with `MenuDishCostService.foodCostPct(draft)` shown by `formatPct1`; «—» when the dish has no price or is not fully costed; the existing «מעל היעד» treatment (`isOverTarget`) when above target. No second formula.
2. **Remove takes the cost away at once.** Each added item is a row with a remove button; removal drops the row from the draft and `live_` recomputes at the same moment. The popup keeps no hidden id: the search box is only a way to add, and clearing it changes nothing already added.
3. **Several recipes and products.** Two chips «לפי מתכון» and «לפי מוצר» are independent toggles and can both be on. Each opens its container: the search box (picking an item adds a row) and the listed rows. «עלות מוקלדת» and «כמות בלבד» stay exclusive single options: choosing one clears the chips and their rows; choosing a chip while one of them is set clears it. Turning a chip off removes that kind's rows (what is on screen is what is saved). A dish needs at least one row, or a typed cost, or «כמות בלבד», to save.
4. **Stored shape (`menuDishes`).** `DISH_COST_SOURCES` gets a fifth value `components`. A dish with `costSource: 'components'` carries `components: [{ kind: 'recipe' | 'product', id, amount, unit }]` (1 to 30 rows; `id` non-empty; `amount` > 0; `unit` 1 to 40 characters; strict objects) and no `recipeId`, `productId`, `productAmount`, `productUnit` or `typedCost`. `typed` and `units` are unchanged. The old `recipe` and `product` shapes stay valid (read-only legacy); the popup writes only `components`, `typed` or `units`.
5. **Reading old dishes.** `dishComponentsOf(dish)` in the schema file returns the components of any dish: `components` as stored; an old `recipe` dish as `[{ kind: 'recipe', id: recipeId, amount: 1, unit: '' }]` (`''` = the recipe's own yield unit, so the cost is exactly today's `getRecipeCostPerUnit`); an old `product` dish as `[{ kind: 'product', id: productId, amount: productAmount, unit: productUnit }]`; `typed` and `units` as `[]`.
6. **One cost rule.** `MenuDishCostService.costOf` sums `dishComponentsOf(dish)`: a product row costs as today (`getCostForIngredient` type `product`); a recipe row costs amount × cost per yield unit when its unit is `''` or the yield unit, else `getCostForIngredient` type `recipe` with its unit (recognised units only). One gone component → `partial` with a `deleted` missing item; all gone → `missing`; an unpriced product, a recipe's own missing items, or a unit the recipe does not know → `partial` with the matching item. `typed` and `units` unchanged. Every reader keeps going through `costOf` — the menu page, dish sales, the frozen costs of the month close (plan 868, `buildFrozenDishes` copies `costSource` and takes the cost from `costOf`), and the commission profit of plan 866 (`leftOnPlatform`, `platformPrice`) — so none computes a cost itself. `product-import` finds the dishes that use a recipe through `dishComponentsOf`, not `d.recipeId`.
7. **Unit and quantity of a recipe or dish.** Picking a recipe (a preparation or a dish — both are `recipes`) adds a row with amount 1 and a unit select listing `recipeUnitsOf(recipe)` (yield unit first, then each `yieldConversions` unit, no duplicates), default the yield unit. The owner types the amount («150» with unit «גרם» when the recipe declares it). A product row keeps today's amount and unit select (the product's base unit and purchase units), default the base unit, amount 1.
8. **A refusal says what is wrong.** `PATH_LABEL_KEYS` gains the menu-dish fields (`productAmount`, `productUnit`, `typedCost`, `priceWithVat`, `components`, `recipeId`, `productId`) mapped to existing or new dictionary labels, so the toast and the popup name the field. The popup shows the same sentence through `saveRefusalMessage` for a data-API 400 instead of the raw server text; `save_refused_hidden` stays only for a path no label covers.

### Should Have (P1)
- A row whose recipe or product was deleted stays listed with «נמחק» (name from the id when the name is gone) so the owner can remove it.
- The food cost % has the house «over target» colour already used on the menu page.

## UI/UX Notes
- Page recipe: none — a popup on the existing restaurant menu page; no page frame changes.
- The source group keeps its `fieldset` and `c-chip-group`. Chips «לפי מתכון» and «לפי מוצר» are checkboxes (`c-chip--toggle`); «עלות מוקלדת» and «כמות בלבד» stay radio-like and exclusive. The legend stays «מקור העלות».
- A chip's container shows under the group: the search box with a «הוספת מתכון» / «הוספת מוצר» placeholder, then the rows. Row: name, amount (number box), unit select, remove icon button (aria-label «הסרת {{name}}»). Rows use logical CSS only; no new `.c-*` class.
- The live line gains «עלות מזון X%» between «עלות למנה» and «נשאר למנה».
- Dictionary keys (`public/assets/data/dictionary.json`): change `menu_dish_source_product` to «לפי מוצר» (the Human's word); new `menu_dish_food_cost_pct` «עלות מזון», `menu_dish_add_recipe` «הוספת מתכון», `menu_dish_add_product` «הוספת מוצר», `menu_dish_component_remove` «הסרת {{name}}», `menu_dish_components_empty` «הוסיפו לפחות מתכון או מוצר אחד», `menu_dish_component_gone` «נמחק», `menu_dish_components` «רכיבי העלות»; labels for the refusal fields reuse `menu_dish_product_amount`, `menu_dish_typed_cost`, `menu_dish_price_with_vat` and `unit`.

## Atomic Sub-tasks

- [x] 883-1: Find why saving an existing product is refused — reproduce on a product, name the exact schema issue, write it in Execution Notes — one server test that saves a dish with each seeded product's base unit and purchase units through `menuDishSchema`, plus the popup spec with a product shaped like the demo products; if the issue is a schema or popup bug, fix it here (the fix must not weaken `strictObject`) — server/test/dish-analysis-schema.test.js, src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.spec.ts, shared/schemas/entities/menu-dish.schema.ts
- [x] 883-2: Let a dish hold a list of recipes and products in the stored shape — add `components` as a cost source, keep reading old dishes — `DISH_COST_SOURCES` + `components`, `FIELDS_OF`/`SOURCE_FIELDS` extended, new `dishComponentsOf`, exported `DishComponent` type, strict rules from Functional Requirement 4 — shared/schemas/entities/menu-dish.schema.ts, src/app/core/models/menu-dish.model.ts, server/test/dish-analysis-schema.test.js, server/test/dish-analysis-store.test.js
- [x] 883-3: Cost a dish from all its recipes and products — `costOf` sums `dishComponentsOf`, old dishes cost the same as before — Functional Requirement 6; frozen months and commission profit need no change because they read `costOf` (state this in the spec) — src/app/core/services/menu-dish-cost.service.ts, src/app/core/services/menu-dish-cost.service.spec.ts
- [x] 883-4: List the units a recipe or dish has for the quantity picker — new `recipeUnitsOf(recipe)` — yield unit then conversion units, unique, trimmed — src/app/core/utils/recipe-units.util.ts, src/app/core/utils/recipe-units.util.spec.ts
- [x] 883-5: Rebuild the source part of the dish popup: two chips, a + and a list, two single options — draft signals `recipeRows_`, `productRows_`, `mode_`; no `recipeId_`/`productId_` kept; remove button; focus rules; `toDoc_` writes `components` — src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, .html, .scss, .spec.ts
- [x] 883-6: Show the food cost % in the popup and drop a removed item's cost at once — `live_` adds `foodPct` and over-target from `MenuDishCostService`; save button explains why it is disabled — src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, .html, .spec.ts
- [x] 883-7: Show a readable reason when a dish save is refused — label the menu-dish fields; the popup shows `saveRefusalMessage` text instead of raw server text — src/app/core/utils/server-refusal.util.ts, src/app/core/utils/server-refusal.util.spec.ts, src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, public/assets/data/dictionary.json
- [x] 883-8: Make the menu page and the price-change impact read dishes with several sources — gone-text by the single source kind, impact suggestions through `dishComponentsOf` — src/app/pages/restaurant-menu/restaurant-menu.page.html, src/app/pages/restaurant-menu/restaurant-menu.page.ts, src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] 883-9: Add the new words to the dictionary — the keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] 883-10: Seed a demo dish with two recipes and a product, and the cards that test it — a seventh standing-menu dish `menu_7` «דמו — פלטת עוף וסלט» (price 88, course main): `components` = recipe `dish('chickenBreast')` 1 in that recipe's yield unit, recipe `dish('salsaSalad')` 1 in its yield unit, product `prod('salmon')` 0.1 kg; the two seed tests count dishes (6 → 7) and the cost-source list gets `components`; the `[ui]` spec reads it — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js, e2e/ui/883-1.spec.ts
- [x] 883-11: Update the maps — `docs/agent/standards-backend.md` menuDishes row (costSource list + `components`), `docs/brain/component-families.md` `menu-dish-cost` (reads `dishComponentsOf`; the popup shows food cost %), `docs/brain/inventory.md` (the new util) — docs/agent/standards-backend.md, docs/brain/component-families.md, docs/brain/inventory.md
- [x] 883-12: List the same refusal elsewhere — grep every `save_refused_hidden` path: which entities have fields missing from `PATH_LABEL_KEYS`; write the list in Execution Notes (do not fix them here) — plans/883-dish-popup-cost-sources.plan.md

## Technical Considerations
- Dependencies: `MenuDishCostService`, `RecipeCostService.getCostForIngredient` / `getRecipeCostPerUnit` / `computeRecipeCostStatus`, `KitchenStateService` (`recipesById_`, `productsById_`), `dishComponentsOf` from `@schemas/entities`.
- New files: `src/app/core/utils/recipe-units.util.ts` + spec, `e2e/ui/883-1.spec.ts`.
- Model changes: `DishCostSource` gains `'components'`; new `DishComponent` type, exported through `src/app/core/models/menu-dish.model.ts`.
- Backend / API: no route change — the generic write path already validates against `menuDishSchema`. Money fields (`shared/schemas/money-fields.ts`: `priceWithVat`, `typedCost`) are unchanged; component amounts are not money.
- Auth and validation: unchanged — owner and consultant only; strict schema.
- Data / migration: none. `decision:` no migration — old `recipe` and `product` dishes stay valid and are read by `dishComponentsOf`; a dish converts to `components` the first time the owner saves it in the popup. Reason: a migration over all businesses is a cross-document write (INV-3) and needs a server job, for no user gain; the read adapter costs one pure function. The enum only grows, so frozen months written earlier (`costSource: 'recipe'`) stay valid.
- A frozen month row for a `components` dish stores `costSource: 'components'` and the summed `costPerPortion`; plan 868's rule (cost only from `costOf`) is untouched.
- Triage for the «old data» message (883-1) — two causes are possible and both need an answer: (a) the toast is wrong: any dish refusal prints `save_refused_hidden` because no dish field is labelled (fixed by 883-7); (b) the server really refuses a valid-looking existing product. Candidates to check against real product shapes: a `baseUnit` empty or over 40 characters written as `productUnit`, an edit that spreads a stored dish with a key the strict schema does not know, an amount typed as text. State the finding in Execution Notes before changing the schema.
- Triage for the stale cost (bug 2): `recipeId_`/`productId_` survive clearing the search box; the redesign removes both signals, and the dialog spec replays the broken scenario (add a recipe, remove it, cost drops with no other pick).
- Project checks: `docs/agent/plan-checks.md` — the `log-query` Done-when item is above; `[ui]` card is `e2e/ui/883-1.spec.ts` with `signInQa`; Reuse Check section filled.

## Out of Scope
- Validating or repairing every stored document of every collection (the Human's «validate all existing data»): this plan makes the dish save truthful and lists where else the same refusal text can appear (883-12); a data-wide check is its own plan.
- A migration job that rewrites all old `recipe` and `product` dishes.
- Adding a unit from inside the popup (the unit-dropdown-add default is declared an exception).
- Changing the menu page's columns, the sales page, the month close or the commission screens beyond reading `costOf` as they already do.

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-07: drafted from the Human's «Dish modal» feedback of 2026-12-06 (`feedback-2026-12-06-cards.md`).
- decision: a read adapter, no migration of old dishes (reason in Technical Considerations).
- decision: a new fifth `costSource` value `components` rather than changing the old values — it keeps every stored dish and every frozen month valid with no migration.
- decision: turning a chip off, or choosing «עלות מוקלדת» / «כמות בלבד», removes the rows it hides, so the saved dish is exactly what is on screen (the unsaved-changes question of the popup still guards a mistake).
- decision: an old `recipe` dish opens as one recipe row, amount 1, in the recipe's own yield unit — the same cost as before.
- decision: the recipe unit select offers only the units the recipe declares (yield unit and `yieldConversions`), as the Human asked; no registry units.
- decision: the demo dish is a seventh dish, so the existing six keep their cost sources for the other cards.
- 883-1 finding (builder, 2026-12-07): the demo products are accepted by the schema in every unit. The real refusal is the generic PUT: `server/routes/generic.js` validates `{ ...stored, ...sent }`, so a dish that changes cost source keeps its old source fields. Reproduced with a temporary case in `dish-analysis-store.test.js`: a `recipe` dish saved as a bought product → 400 `[{ path: 'recipeId', message: 'not allowed for product' }]`, shown as `save_refused_hidden`.
- **BLOCKED:** the same merge refuses every old `recipe`/`product` dish saved as `components`, and a `components` dish changed to typed or units. The fix needs `server/routes/generic.js` (outside the scope): in PUT, for `menuDishes` with a sent `costSource`, drop from the validated doc and `$unset` each of `recipeId, productId, productAmount, productUnit, typedCost, components` that is stored and not sent; plus a case in `server/test/dish-analysis-store.test.js`. 883-1 stays unticked until then.
- 2026-12-08 (session, one by one): resolved. `server/routes/generic.js` added to the scope (the answer to the blocked ask, as for 882; the Human asked to finish the program without stopping). In a `menuDishes` PUT that sends `costSource`, each stored field of `DISH_SOURCE_FIELDS` (now exported from `menu-dish.schema.ts`) that the request does not send joins `staleNulls`: left out of the validated doc and `$unset`. A PUT without `costSource` keeps them; a wrong field that is sent is still refused. Four cases in `dish-analysis-store.test.js`.
- 2026-12-08: the WIP (`e4f500ea`, run pilot-fix3) re-applied on `orch/pilot-w3` (with plan 884): kept both sides in the cost service and its spec, the menu page spec, the seed tests (7 dishes + 884's salmon snapshot) and the maps; the popup spec now uses the real cost service, so the 884 snapshot case pins `Date.now`. A frozen-month fixture lacked the required `priceWithVat`.
- 883-12 list: every refused field with no label in `PATH_LABEL_KEYS` prints `save_refused_hidden`. Not fixed here. Top-level unlabelled fields per collection a user saves:
  - menuDishes: name, course, costSource, active, note · dishSalesMonths: month, note, rows, closedAt, closedBy, frozen, skipped · dishSalesAliases: name, action, menuDishId, portionFactor
  - products: nameEnglish, sources, yieldFactor, allergens, minStockLevel, expiryDaysDefault, par, nutritionPer100g · recipes and dishes: ingredients, steps, par, shelfLifeDays, yieldConversions, defaultStation, labels, course, prepItems, prepCategories, logistics, rating, imageUrl
  - suppliers: phone2, email, orderCutoffTime, taxId · equipment: scalingRule, isConsumable, tags · venues: all but name, notes and environmentType · clients: name, clientType, companyName, email, tags
  - every field (apart from shared names such as notes) of: menuEvents, eventTemplates, menuDesigns, productionUnits, taxonomyTerms, frontDeskProfiles, knowledgeItems, requests, bookings, waitlistEntries, floorPlans, invoices, diagnoses, stockCounts, monthPlans, prepSheets, dailyPrepSheets, purchaseOrders, goodsReceipts, wasteEntries
- behaviour: the «+» beside each search box opens that list and puts the cursor in the box — reverse: remove the button.
- behaviour: picking an item already in the list adds a second row — reverse: ignore a pick whose id is already listed.
- behaviour: no row limit in the popup; a 31st row is refused by the server, naming «רכיבי העלות» — reverse: block the pick at 30.
- behaviour: a deleted recipe of an old dish is saved with the unit `unit` when the dish is saved without removing it — reverse: block saving while a gone row is listed.
- design: item rows are `.c-stack` / `.c-cluster` / `.c-note` plus two page-local sizing classes (`rm-row__grow`, `rm-row__amount`).

- Closed by the Planner 2026-12-27: merged to main earlier; the Human replied "792 and 883 verified".
