# Plan 939 — "Stock expected vs counted" counts the usage of dishes built in the menu

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-22 (findings F-088, F-089)

## Problem Statement

On `/inventory/variance` a restaurant whose dishes were built in the menu's dish dialog sees usage 0 on every product, a big loss on every counted
product and a theoretical food cost of ₪0.00; all dishes are listed as "מנה בלי מתכון".

- The dish dialog stores a dish with `costSource: 'components'` (a list of recipes and products with an amount and a unit). `theoreticalUsage()` in
  `src/app/core/utils/stock-variance.util.ts` only reads `'recipe'` and `'product'` dishes and puts every other value into the skipped list. Diary numbers:
  usage 0, parmesan expected 4 ק"ג (diff −1.5, −₪180.00) instead of 2.56 ק"ג (−0.06, −₪7.20), eggs −124 instead of −6, buns −168 instead of 0, spaghetti −18 instead
  of −0.72; theoretical cost ₪0.00 instead of ₪773.76 (2.40% of ₪32,198.32); "מוצרים עם חוסר 4" instead of 3.
  ([F-088](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-088.md))
- The owner's header shows three money chips only; the loss and surplus counts exist only in the staff branch of the template, and a loss is marked
  only by a red colour. Small wording: "1 ימים בלי מכירות".
  ([F-089](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-089.md))
- The staff view gets its dish links from `GET /api/v1/sales-days/usage` (`server/routes/sales-days.js`, `USAGE_LINK_FIELDS`), which sends `costSource`,
  `recipeId`, `productId`, `productAmount`, `productUnit` but not `components`, so staff would still see no usage after the owner's page is fixed.

`dishComponentsOf()` in `shared/schemas/entities/menu-dish.schema.ts` already turns every cost mode into one list of components and is what the dish cost
(`MenuDishCostService.costOf`) reads.

## Goals & Success Criteria

Goal: the variance page counts the usage of every dish that has components, for the owner and for staff, shows the owner the number of short products,
and marks a loss with a word.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/stock-variance.util.spec.ts --include=src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts` passes. It reproduces F-088 with the finding's numbers:
  a dish with `costSource: 'components'` and one recipe component (amount 1, unit of the recipe's yield) sold 168 times uses 42 ק"ג of potatoes for a recipe of 1,000 גרם per 4 portions (expected, not 0);
  tomatoes 17.6 ק"ג and onion 4.4 ק"ג for 88 salads sold (400 גרם and 100 גרם per 2 portions), so a counted drop of 30 to 12 ק"ג is −0.4 ק"ג and not −18 ק"ג;
  a product component (parmesan 20 גרם per dish) adds `sold × 20` גרם; a recipe component in another mass unit (200 גרם of a sauce whose yield is in ק"ג) adds 0.2 yield units per sale;
  a dish with a typed cost or units only is still listed as skipped and a component whose recipe or product is gone skips the whole dish and never counts half of it;
  with the restaurant's numbers the theoretical cost is ₪773.76 and 3 products have a loss; the owner's header shows "מוצרים עם חוסר" and "מוצרים עם עודף" with the counts;
  the difference cell of a loss row shows the word "חוסר" beside the minus sign and a surplus row "עודף", a row inside the 2% band shows neither;
  one day without sales reads "יום אחד בלי מכירות — …" and a one-day period reads "… · יום אחד".
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/sales-days.test.js`) passes. It checks that `GET /sales-days/usage` for a staff user returns the `components` of a dish with `costSource: 'components'` (recipe id, product id, amount, unit) and still returns no price, typed cost or net sales.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/variance` as the owner with a menu of dishes built in the dish dialog, an opening and a closing count and the sales import · open the page · the "לא נבדקו" box no longer lists those dishes as "מנה בלי מתכון", "עלות מזון תיאורטית" is above ₪0.00, and the header shows "מוצרים עם חוסר" and "מוצרים עם עודף" with numbers.
- [human] `/inventory/variance` · look at a row with a loss and a row without · the loss row says "חוסר" next to the number, in black and white too, and the other row says nothing.

Proved later by (Phase 3, run by the loop, not the builder): the kept script rs-d13 (F-088, F-089; truth rows RS-D13-18 to RS-D13-28, RS-D13-30 to RS-D13-34). New check row F-089: Inventory > "מלאי תיאורטי מול בפועל" > open the variance page as the owner → expected "מוצרים עם חוסר 3", "מוצרים עם עודף 0" in the header and the word "חוסר" on each loss row.

## Execution Mode
- Parallel: no — plan 917 (staff never receive money) changes server read routes and the same staff screens; run the two in one order. The variance files themselves are in no other open plan.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the variance is computed from stored dishes, counts and sales on every open of the page; nothing is written. Server tests use the in-memory test database.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/stock-variance.util.ts
src/app/core/utils/stock-variance.util.spec.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.html
src/app/pages/inventory/components/stock-variance/stock-variance.component.scss
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
server/routes/sales-days.js
server/test/sales-days.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — no ownership change.
- INV-2: preserves — the usage route keeps its business filter; it adds one field to the dish projection.
- INV-4: preserves — no new write, the `components` shape is the existing `dishComponentSchema`.
- INV-7: preserves — usage is still computed by the one quantity engine (`computeEventPlan`); the util only builds its input.
- INV-none: preserves — no schema, collection or data-service change.

## Reuse Check

- none — the fix reuses `dishComponentsOf` (menu-dish.schema.ts), `convertWithinFamily` and `normalizeUnit` (`@schemas/units/to-base`) and the existing variance util and page; no new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: this plan adds no delete or discard
- ai-knows-now — exception — why: this plan makes no AI request
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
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
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a restaurant owner, I want the variance page to use the dishes I built on my menu, so that a short product is a real shortage and not every product.
- As an owner, I want the number of short products and a word on each loss row, so that I do not have to count red cells.
- As a manager counting stock, I want the same corrected numbers, so that I do not chase staff for a loss that is not there.

## Functional Requirements

### Must Have (P0)
- [ ] `theoreticalUsage()` reads each sold dish through `dishComponentsOf()`: a product component adds `sold × amount` converted to the product's base unit (`toBase`); a recipe component adds `sold × amount` portions of the recipe (an amount in the recipe's yield unit or with no unit), or, in another unit of the same mass or volume family, `sold × convertWithinFamily(amount, unit, yieldUnit)`; the recipe portions go through the existing `computeEventPlan` call.
- [ ] A dish with no component (typed cost, units only, an old dish with no link) stays in the skipped list; a dish with a component whose product or recipe is missing, or whose unit cannot be converted, is skipped whole and never counted partly.
- [ ] `GET /api/v1/sales-days/usage` adds `components` to the dish projection, so staff and consultants get the same usage; it still returns no price, typed cost or net sales.
- [ ] The owner's header shows the counts of short and surplus products as the staff header does; a loss row's difference cell shows the word "חוסר" and a surplus row "עודף" (no word inside the 2% band).
- [ ] One day reads "יום אחד" in the period line and in the no-sales warning, not "1 ימים".

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — `/inventory/variance` keeps its frame; the header chips and one word in a cell change.
- New keys in `public/assets/data/dictionary.json` (append): `stock_variance_mark_loss`: "חוסר", `stock_variance_mark_surplus`: "עודף", `stock_variance_period_one`: "{from} – {to} · יום אחד", `stock_variance_no_sales_one`: "יום אחד בלי מכירות — השימוש התיאורטי נמוך מהאמת". The existing keys stay.
- The word sits in the same cell as the number, after the unit, with the red colour kept; it is text, so a printout and a colour-blind reader see it. Logical CSS only.
- The owner's header order: the three money chips, then "מוצרים עם חוסר", "מוצרים עם עודף".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Count the usage of dishes built from components so the variance stops reading zero — in `theoreticalUsage` read `dishComponentsOf(dish)` for every sold dish, add product components with `toBase`, send recipe components (amount in the yield unit, or converted in the same family) to the existing plan call, skip a dish whole when any part cannot be read; specs with the potato, salad and parmesan numbers, the typed-cost dish and a deleted component — `src/app/core/utils/stock-variance.util.ts`, `src/app/core/utils/stock-variance.util.spec.ts`
- [x] A2: Give staff the same component list as the owner without any money — add `components: 1` to the usage projection and extend the staff test (components present, still no price, typed cost or net sales) — `server/routes/sales-days.js`, `server/test/sales-days.test.js`
- [x] A3: Show the owner how many products are short and mark a loss with a word — move the losses and surpluses chips out of the staff-only branch, add the word to the loss and surplus difference cell, add the singular day texts and keys; component spec for the owner header, the word and "יום אחד" — `src/app/pages/inventory/components/stock-variance/stock-variance.component.ts`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.html`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.scss`, `src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts`, `public/assets/data/dictionary.json`

## Technical Considerations
- Dependencies: `dishComponentsOf`, `DishComponent` (`shared/schemas/entities/menu-dish.schema.ts`), `toBase`, `convertWithinFamily`, `normalizeUnit` (`@schemas/units/to-base`), `computeEventPlan`.
- The portions scale of the existing recipe path stays: one sale of a recipe dish is one portion times its amount.
- New files needed: none. Model changes: none. Backend / API: one projected field on an existing read route.
- Auth and validation: the usage route keeps `assertCan(... 'create', { type: 'stockCounts' })`; `components` hold ids, amounts and units only (no money).
- Security surface: none beyond the note above.
- Data / migration: none (see Execution Mode).
- Project checks: dictionary keys named, log-query item, server test wording.

## Out of Scope
- The month close freezing no cost for recipe-built dishes (F-092, plan 926).
- Dishes with a typed cost or units only: they have no ingredients, so they stay in the skipped box with their present wording.
- A new "not checked" wording for skipped dishes, and the month-close variance numbers.
- Staff-money rules for other routes (plan 917).

## Critical Questions
- Q: A recipe component in a unit that is not the recipe's yield unit and not in the same mass or volume family: guess a conversion? A: decided by Planner (recommended): no — skip the whole dish and list it, as today, so the page never shows half a dish.
- Q: Where does the loss word go? A: decided by Planner (recommended): in the difference cell after the unit; the money cell keeps its colour only.
- Q: Should the typed-cost dish (lemonade) stay in "לא נבדקו"? A: decided by Planner (recommended): yes — it has no ingredients to count; its wording is unchanged.

## Execution Notes
- behaviour: a dish is counted only when every component can be read; otherwise it is skipped whole and listed.
- behaviour: staff get the component list (ids, amounts, units) with the dish links; no money field is added.
- behaviour: the loss word is "חוסר" and the surplus word "עודף", shown only outside the 2% band.
- size: 4 source files in the page and util, 1 server route, 3 specs; no new file.
- open plans sharing files: draft plan 917 changes server read routes for staff (not `sales-days.js`) and the same screens' money fields; none of the open plans lists a stock-variance file.
- seen: src/app/pages/inventory/services/stock-count.service.ts:16 — UsageDish type lacks components (runtime has it; out of scope, type-only)
- evidence: ng test (variance util + component specs) -> exit 0, 36 SUCCESS; test:server, build, lint -> exit 0; kit-checks ok
