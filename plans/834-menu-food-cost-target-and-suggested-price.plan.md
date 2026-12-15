# Plan 834 — Restaurant menu food-cost target, and a suggested price when an ingredient rises

Status: draft
Depends-on: 828
Snapshot: af89de9f

## Problem Statement
A restaurant owner sets a food-cost target (the share of the net selling price that the ingredients may cost; the business already keeps one for the month, default 32%). The standing-menu page shows each dish's price, net price, cost and profit, but never says which dishes are over that target. When a supplier raises a price, the import and invoice screens already list the recipes and dishes whose cost went up, but they stop at "before and after": the owner still has to work out by hand how much to raise the menu price to get back to the target. This plan adds the over-target flag to the restaurant menu and, under the price-rise impact list, a line "raise this dish by X to keep the target food cost" for every standing-menu dish whose cost moved. It builds on plan 828, which settles how VAT is counted.

## Goals & Success Criteria
**Primary:** a standing-menu dish whose cost is above the business food-cost target of its net price is flagged on the restaurant menu page; and after a price-list or invoice save that raises a dish's cost, the impact list shows the menu price that restores the target and by how much to raise it.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/services/menu-dish-cost.service.spec.ts` (food-cost % of the net price, over target, exactly on target, no price, partial cost = no flag, `patur` dealer, the suggested price and raise amount, no suggestion when the price already holds the target), `src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts` (flag shown for an over-target dish only) and the new cases in `src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts` and `src/app/pages/inventory/components/product-import/product-import.component.spec.ts` (suggestion row shown for a dish on the menu, none for a preparation or a dish not on the menu).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — over target on the menu: with a restaurant business, on `/restaurant-menu` add a dish from a recipe that costs about ₪20 per portion and give it a price of ₪40 with VAT (net about ₪33.90); that row's profit-percent cell shows the amber chip "מעל היעד" and hovering it says the dish's cost is above the food-cost target; set the price to ₪80 and the chip is gone.
- [human] Card — suggested price after a rise: import a price list (or an invoice) that raises the price of a main ingredient of that dish by 20% and save it; under "מה זה עושה למנות ולמתכונים" the dish's row also shows "מחיר מוצע בתפריט" with the new price and "להעלות ב־" with the amount, and the amount is positive.
- [human] a page with an explained control · hover the "מעל היעד" chip with the mouse, then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] Card — nothing to suggest: save a price change that lowers a dish's cost or leaves it under the target; the impact list shows the dish without a suggestion line.

## Execution Mode
- Parallel: yes — shares `dictionary.json` (append only) with sibling 1b plans.
- Concurrent plans: 828 (built first; this plan reads the VAT rule it settles), open plans 826 and 759 (edit `restaurant-menu.page.*`), 799 and 805 (read `menu-dish-cost.service.ts`).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/menu-dish-cost.service.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/pages/restaurant-menu/restaurant-menu.page.ts
src/app/pages/restaurant-menu/restaurant-menu.page.html
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.ts
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.html
src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
public/assets/data/dictionary.json
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-3: preserves — the target, the net price and the suggested price are computed in `MenuDishCostService` from the existing `dishPrice` rule of the month engine and `netPriceOf`; pages only display them, and nothing is written across documents.
- INV-4: preserves — no entity or schema changes; the target is read from the business settings that already hold it.
- INV-1: preserves — the menu page and the import screen are owner or consultant screens already; no per-person data and no role change.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the flag and the suggestion are methods on the existing `MenuDishCostService`, the suggested price reuses `dishPrice` (month engine), the chip reuses `c-chip--amber` and `[appTooltip]`, and the suggestion line is added to the existing price-impact panel.

## Adopt Check
- none — why: no npm package is added; the maths is one division on existing helpers.

## Defaults

- empty-state-on-list — exception — why: no list or empty state is added; the menu page and the impact panel keep theirs.
- loading-and-error-states — exception — why: no new load is shown; a failed dish load before the suggestion only leaves the suggestion out.
- loader-centered — exception — why: no loader is added.
- hints-in-tooltips — applies — how: the over-target chip explains itself in `[appTooltip]`; the suggestion line is a plain result, not a hint.
- disabled-explains-why — exception — why: no control is disabled by this plan.
- app-list-container — exception — why: the existing list shell and impact list are kept.
- unit-dropdown-add — exception — why: no dropdown of units or search pickers is touched.
- one-breakpoint-set — exception — why: no media query is added.
- anchored-popup — exception — why: the tooltip is the shared one; no new popup.
- house-tooltip — applies — how: the chip uses `[appTooltip]`, never a browser `title`.
- row-action-icons — exception — why: the chip is an indicator, not a row action.
- live-summary — exception — why: the screens read saved data, with no open form.
- house-column-carousel — exception — why: no column is added; the chip sits inside the existing profit-percent cell.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `MenuDishCostService.costOf`, `netPrice`, `leftPerDish`; `dishPrice` and `MONTH_TARGET_DEFAULTS` in the month engine (`src/app/core/engine/month-plan.ts`, `shared/schemas/month/month-rules.ts`); `impactRows_` in `product-import.component.ts`; `PriceImpactRow` in `price-impact-panel.component.ts`; `MenuDishDataService.load` and `allDishes_`.

## User Stories
- As a restaurant owner, I want the menu page to flag dishes whose ingredients cost more than my target, so that I know which prices to fix first.
- As a restaurant owner, I want the flag to compare the cost with the price without VAT, so that the 18% VAT does not hide a bad dish.
- As a restaurant owner, I want, right after I load a supplier's new prices, to see by how much to raise each dish's menu price to keep my target, so that I do not do the maths on a napkin.
- As an exempt dealer (עוסק פטור), I want the same flag and suggestion without VAT added.
- As a consultant, I want to see the flag and the suggestion like the owner; staff do not reach these screens (unchanged).

## Functional Requirements

### Must Have (P0)
- [ ] The food-cost target is the business month food target: `settings.monthTargets.foodPct`, falling back to `MONTH_TARGET_DEFAULTS.foodPct` (32). One rule, read in one place (`MenuDishCostService`).
- [ ] `MenuDishCostService.foodCostPct(dish)`: cost per portion ÷ net price × 100, only for a fully costed dish with a price; otherwise null. `isOverTarget(dish)`: true when that is above the target (equal is not over).
- [ ] The restaurant menu page shows an amber chip "מעל היעד" in the profit-percent cell of an over-target dish, with a tooltip that names the dish's food-cost % and the target ("עלות המזון {pct} מהמחיר ללא מע״מ, מעל היעד {target}"). A dish with a partial cost, no price or no cost shows no flag (its number is not reliable).
- [ ] `MenuDishCostService.suggestedPrice(dish)`: for a fully costed dish with a price, the menu price with VAT that keeps the target, from the month engine's `dishPrice(costPerPortion, target, vatRatePct, dealerType).gross`, plus `raiseBy` = suggested − current; null when the dish has no price or cost, or when the current price already holds the target (`raiseBy <= 0`). Amounts are rounded to 2 decimals as `dishPrice` does.
- [ ] After a price-list or invoice save, each impact row of a dish (a recipe of type dish) that is the recipe of one or more active standing-menu dishes shows, for each such menu dish, the line "מחיר מוצע בתפריט {price}" and "להעלות ב־{amount}" when `suggestedPrice` is not null. The menu dishes are read when the save finishes (the menu list is loaded first if it is not, and a failed load leaves the suggestions out without an error message).

### Should Have (P1)
- [ ] A dish that is over target but whose cost did not move in this save is not listed (the impact list only lists what moved); the menu page flag covers it.

### Nice to Have (P2)
- [ ] Suggestions for menu dishes costed from a bought product and for catering events — follow-up.

## UI/UX Notes
- Page recipe: none — no page is added; the menu page keeps its frame and gains one chip, and the impact panel gains one line per dish row.
- Menu page: the chip is `c-chip c-chip--tag c-chip--sm c-chip--amber` placed before the profit-percent text inside the existing `data-testid="menu-dish-profit-pct"` cell, `tabindex="0"`, `data-testid="menu-dish-over-target"`, `[appTooltip]`. No new CSS class and no `.scss` change.
- Impact panel: for a row with `suggestions`, one extra `<li>`-level block under the row's numbers, `data-testid="price-impact-suggestion"`, plain text with the two amounts as `c-num` `dir="ltr"`.
- New keys in `public/assets/data/dictionary.json` (append): `menu_dish_over_target` "מעל היעד"; `menu_dish_over_target_hint` "עלות המזון {{pct}} מהמחיר ללא מע״מ, מעל היעד {{target}}"; `price_impact_suggested` "מחיר מוצע בתפריט"; `price_impact_raise_by` "להעלות ב־".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the dish cost service the target, the flag and the suggested price — add `foodTargetPct()` (settings `monthTargets.foodPct` else `MONTH_TARGET_DEFAULTS.foodPct`), `foodCostPct(dish)`, `isOverTarget(dish)` and `suggestedPrice(dish)` returning `{ price, raiseBy } | null` through `dishPrice` and the business VAT rate and dealer type (default 18 / `murshe`, as `netPrice` does); add spec cases for the rules listed in Functional Requirements, including a dish at exactly the target, a partial cost and `patur` — src/app/core/services/menu-dish-cost.service.ts, src/app/core/services/menu-dish-cost.service.spec.ts
- [x] A2: Flag over-target dishes on the restaurant menu — in the page's `rows_` add `overTarget` and `overTargetTip` (translated with the food-cost % and the target through `formatPct1`); in the template show the chip described in UI/UX Notes; add a spec case: an over-target dish shows the chip, an under-target and a partial-cost dish do not — src/app/pages/restaurant-menu/restaurant-menu.page.ts, src/app/pages/restaurant-menu/restaurant-menu.page.html, src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
- [x] A3: Show the suggested price under the impact list — add optional `suggestions?: { dishName: string; price: number; raiseBy: number }[]` to `PriceImpactRow`; in the panel template render each suggestion block under the row; add spec cases: a row with a suggestion shows both amounts, a row without shows none — src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.ts, src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.html, src/app/pages/inventory/components/product-import/price-impact-panel/price-impact-panel.component.spec.ts
- [x] A4: Fill the suggestions when the import is saved — inject `MenuDishDataService` and `MenuDishCostService` into the import component; after `apply` and before `impactRows_` runs, when the dish list is `idle` call `await load()` (a failure is only logged, as `load()` already does) and when the user may not edit money skip suggestions; in `impactRows_`, for a row whose recipe is `recipeType === 'dish'`, collect the active menu dishes with `costSource === 'recipe'` and that `recipeId`, call `suggestedPrice` for each and attach the non-null ones as `suggestions` (name = the menu dish's name); add spec cases: a risen dish on the menu gets a suggestion, a preparation does not, a dish not on the menu does not, a failed dish load leaves rows without suggestions — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] A5: Add the Hebrew texts — append the four keys named in UI/UX Notes — public/assets/data/dictionary.json

## Technical Considerations
- Dependencies: plan 828 (VAT rule and the way the business VAT rate is read); `dishPrice` (`src/app/core/engine/month-plan.ts`), `MONTH_TARGET_DEFAULTS` (`shared/schemas/month/month-rules.ts`), `MenuDishDataService`, `BusinessService`, `RecipeCostService`.
- Model changes: `PriceImpactRow` gains optional `suggestions`; no entity or schema change.
- Backend / API: none.
- Auth and validation: the menu and the import screen already require money permission; the suggestion code runs only for a user who may edit money, and menu dish reads are refused by the server for others (existing behaviour).
- Security surface: none — no new input, secret or endpoint.
- Data / migration: none.
- Project checks: signals only and `inject()`; no `any`; logical CSS properties (none added); Hebrew through `translatePipe` + `dictionary.json`; no icon added.

## Out of Scope
- VAT on the event price and the stale-figures marker — plan 828.
- A different food-cost target per dish or per course (one business target, as the month plan has).
- Applying the suggested price to the dish in one click, or changing a menu price automatically.
- Suggestions for dishes costed from a bought product, and for catering events (the event price bar already shows the minimum price per guest).
- A "raise by" figure on the price-rises dashboard card.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-C.md C-09 (restaurant menu target flag) and program-plan.md A9. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Chosen without asking (behaviour): the restaurant food-cost target is the business month food target (`monthTargets.foodPct`, default 32%), so the owner sets one number; the catering profit target stays separate.
- Chosen without asking (behaviour): an event-style "food cost" is not used for the menu flag; the flag compares cost with the price WITHOUT VAT, matching the page's net-price column.
- Chosen without asking (behaviour): a dish is flagged only when strictly above the target, and never while its cost is partial.
- Split from 828 to keep each plan near 15 files; it depends on 828 only for the shared VAT convention.
- Evidence: pnpm run build -> exit 0; pnpm run lint -> exit 0 (0 errors); focused specs (restaurant-menu, product-import, menu-dish-cost, supplier-picker) -> 175 SUCCESS.
- Evidence: pnpm run test:ci -> 4247 pass, 1 fail in two runs: SupplierPickerComponent "opens right at its button" (supplier-picker.component.spec.ts:263, plan 811 layout test); passes alone and with this plan's specs, unrelated to this plan.
- Evidence: kit-manifest-check, kit-checks, override-check, plan-ledger-check, breadcrumbs-check, lint:icons, lint:no-native-select -> ok; log-query -> SKIP no database.
