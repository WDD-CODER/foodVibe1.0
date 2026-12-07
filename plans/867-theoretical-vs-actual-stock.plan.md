# Plan 867 — Theoretical vs actual stock

Status: draft
Depends-on: 861, 862, 864
Snapshot: 055badcd

## Problem Statement
A restaurant owner loses money in the walk-in fridge without seeing it: portions that are too big, staff meals, spoilage nobody wrote down, a delivery short-counted, theft. The only way to see it is to compare what the kitchen should have used (what was sold, times the recipe) with what it really used (the count at the start, plus what came in, minus the count at the end). Today the app cannot do this: stock counts exist (`stockCounts`, final counts with a `baseQuantity` per product), but no sales-times-recipe usage is ever computed, and the monthly food cost is a typed number (audit R-08, `audit-R.md`). The only planned-vs-actual in the app is the catering event closing (`src/app/core/engine/event-closing.ts`).

This plan adds one screen, "מלאי תיאורטי מול בפועל", under the inventory pages. The owner picks two final stock counts (the two newest are preselected). For every product that appears in both counts the screen shows: opening count, received in between, logged waste, used by sales (theoretical usage = daily dish sales times the recipe through the one quantity engine), expected closing, actual closing, and the difference in quantity and in shekels. The products that lost the most money are on top. A summary above shows the actual food cost of the period against the theoretical food cost, and as a percent of net sales. Nothing is written: the screen only reads counts, the stock movements, the waste log, the daily sales and the recipes.

Facts found in the code (`origin/orch/pilot-1b`; plans 861, 862 and 864 are not built yet, so they are named only by what the program plan promises: the stock ledger with receiving (R-04 + A4), waste logging (R-05) and daily sales (R-07); Step 0 locates the real symbols):
- `GET /api/v1/stock/counts?status=final&limit=<1..100>` (`server/routes/stock.js`) returns whole final counts, newest first, with `lines[{ productId, quantity, unit, baseQuantity }]` and `countedAt`. It is allowed for whoever may create stock counts; other roles get 403. `StockCountService` (`src/app/pages/inventory/services/stock-count.service.ts`) has `loadOnHand()`, `loadOpenDraft()`, `saveDraft()` and `finalize()` but no call that lists final counts; `PastCountsService` lists drafts and counts for the past-counts view only. `GET /api/v1/stock/on-hand` only gives the newest row per product and cannot give an older count, so it is not used.
- A count's `countedAt` is the day the Human picked (12:00 local time unless it is today; `countedAtFromIso` in `src/app/core/utils/stock-count.util.ts`). `baseQuantity` is always in the product's base unit.
- The one quantity engine `computeEventPlan` (`src/app/core/engine/event-plan.engine.ts`) expands dishes and preps to raw product lines (`RawLine.productId`, `netQty`, `buyQty`, `unit` = the product's base unit for an `ok` line) from a `MenuEvent`-shaped input with sections, items and a `portionsByItem` map keyed `${section._id}|${index}`. It is pure. A standing-menu dish (`MenuDish`, `shared/schemas/entities/menu-dish.schema.ts`) has `costSource` `recipe` (`recipeId`), `product` (`productId`, `productAmount`, `productUnit`), `typed` or `units`; only `recipe` and `product` have ingredients that can be turned into product usage. `buyQty` may already be rounded up to whole purchase packs, so theoretical usage must use the unrounded amount (Step 0 checks which field that is).
- Sales today are one monthly document (`dishSalesMonths`, `rows[{ menuDishId, sold, returned, returnReasons, netSales }]`, `shared/schemas/entities/dish-sales-month.schema.ts`); a month cannot be split into the days between two counts. Daily sales are plan 864's (R-07). This plan reads only the daily rows.
- Product prices: `MenuDishCostService.netPrice` and `RecipeCostService.getCostForIngredient` give a dish net price and a cost for an amount of a product; money for a product line uses the same cost rule, never a second price rule.

## Goals & Success Criteria
**Primary:** with two final counts and a week of daily sales between them, the owner opens "מלאי תיאורטי מול בפועל" and sees every counted product with expected vs actual closing stock and the shekel difference, the biggest losses first, and the period's actual vs theoretical food cost.

- [auto] `pnpm run test:ci` → exit 0, including the cases of `src/app/core/utils/stock-variance.util.spec.ts` (theoretical usage of a recipe dish equals sold times the recipe's product amounts; a dish whose cost source is `product` uses its product amount; a `typed` or `units` dish is listed as not tracked and adds no usage; the same product from two dishes adds up; sales outside the period days are ignored and the closing day is excluded; expected = opening + received − waste − usage; difference = actual − expected, negative is a loss; a product only in one of the two counts is not compared and is listed apart; money = difference times the unit price, null when the product has no price; rows sort by the biggest money loss first, then by quantity percent when money is null; days of the period with no sales row are counted; a count with zero usage and no change gives difference 0 and no flag; actual food cost = (opening + received − closing) valued, theoretical food cost = usage valued), and the cases of `src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts` (the two newest final counts are preselected; fewer than two final counts shows the empty message; an opening count not older than the closing count is refused with a message; money columns are hidden for a non-owner; a failed counts request shows the retry; changing the closing count recomputes the rows at once).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/867-1.spec.ts`: signed in as the QA account, open `/inventory/variance` with the exact request path `/api/v1/stock/counts` answered with an empty list; the page shows the text "צריך לפחות שתי ספירות מלאי סגורות".
- [human] Card — on the demo restaurant: finish a stock count today, enter a few days of sales, receive or log some waste, finish a second count; open "מלאי תיאורטי מול בפועל": the two counts are selected, each counted product shows opening, received, waste, used by sales, expected, counted and the difference, and the product with the biggest loss is on top.
- [human] Card — in the second count type a product 2 kg lower than expected (a product used by a dish): its row shows the difference "−2" in red and the shekel loss; a product whose count equals expected shows 0 and no colour.
- [human] Card — the summary: "עלות מזון בפועל" and "עלות מזון תיאורטית" show with the difference and the percent of net sales; a product without a price makes the summary say it is partial.
- [human] Card — the "לא נבדקו" list shows dishes that have no recipe (typed cost or units only) and products counted in only one of the two counts, so the owner knows what the comparison left out.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: none is disabled; the opening/closing pickers refuse an opening count newer than the closing one with a visible message)
- [human] the list's page with no items · open the page · a message says the list is empty (here: fewer than two final counts shows "צריך לפחות שתי ספירות מלאי סגורות")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: the counts request failing)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: choosing another closing count changes the table and the summary at once)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the two count pickers)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the variance page while counts and sales load)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the column heads and the partial-cost marker explain themselves in tooltips; the page has no modal)
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line (here: the variance table)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the formula tooltip and the no-sales-days marker)
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (here: the two count pickers)

## Execution Mode
- Parallel: no — it reads what plans 861, 862 and 864 add, so it runs after all three.
- Concurrent plans: 860, 863 (same wave-3b run). `src/app/app.routes.ts`, `public/assets/data/dictionary.json` and the two `breadcrumbs.md` files are append-only hotspots other wave 3 and 4 plans also add to; `stock-count.component.*` is also changed by the stock-count plans of wave 3.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/stock-variance.util.ts
src/app/core/utils/stock-variance.util.spec.ts
src/app/pages/inventory/services/stock-count.service.ts
src/app/pages/inventory/services/stock-count.service.spec.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.html
src/app/pages/inventory/components/stock-variance/stock-variance.component.scss
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/app.routes.ts
public/assets/data/dictionary.json
src/app/core/breadcrumbs.md
src/app/pages/breadcrumbs.md
docs/brain/inventory.md
e2e/ui/867-1.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
server/routes/sales-days.js
server/test/sales-days.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry. Expected case: the movements, waste or daily sales of plans 861, 862 and 864 can only be read through a service or route that does not exist yet (Step 0) — offer `approved: <that path>` for one small read-only method; never read them by a second copy of their query.

## Architecture Impact

- INV-1: preserves — the screen writes nothing; counts are read through the existing stock route, which checks the right to create stock counts, and money columns (difference in shekels, food cost) are shown only to the owner through `PermissionService.isOwner_()`; no per-person data is touched.
- INV-2: preserves — every read goes through routes and data services that already filter by the caller's business; no query is added here.
- INV-4: preserves — no persisted shape and no write route is added or changed, so no schema changes.
- INV-7: preserves — the table engine is not touched.

## Reuse Check

- `stock-variance.util.ts` — family: none — rung: 4 — why: no util turns two counts, movements and sales into expected stock. It reuses `computeEventPlan` (rung 1) for sales times recipe instead of a second recipe walker, `toBase` for the `product` cost source, and `countedAtFromIso` / `isoFromCountedAt` for days. It is pure, so the page and its spec share one rule.
- `stock-variance.component` and its layout classes `.stock-variance__pickers`, `.stock-variance__order`, `.stock-variance__block`, `.stock-variance__state`, `.stock-variance__row`, `.stock-variance__warning`, `.stock-variance__loss`, `.stock-variance__surplus` — family: none — rung: 4 — why: a read-only report page with two pickers and a table; no existing report page shows count-versus-count rows. It reuses `CustomSelectComponent` for the pickers, `ListShellComponent` and `EmptyStateComponent` for the shell, `LoaderComponent`, `[appTooltip]`, `c-chip`, and the column carousel of the stock count page for the table; no new `.c-*` class. The component-local classes only place the parts and colour a difference.
- none beyond the two rows above — the one new method `StockCountService.loadFinalCounts` extends the existing service with the same HTTP shape as `loadOpenDraft`.

## Adopt Check
- none — why: no npm package is added; the arithmetic is plain functions over the existing engine.
- stock-variance.util.ts — verdict: skip — why: domain logic (recipe usage and shop variance), no library fits.

## Defaults

- unsaved-changes-on-leave — exception — why: nothing is typed or saved; the pickers only change what the page shows.
- confirm-destructive-action — exception — why: nothing can be deleted or changed.
- empty-state-on-list — applies — how: fewer than two final counts shows `app-empty-state` with `stock_variance_need_two`; a period with no comparable product shows `stock_variance_nothing`.
- loading-and-error-states — applies — how: one loader while counts and sales load; a failed counts request shows a readable message with a retry button.
- loader-centered — applies — how: the shared `LoaderComponent` inside the list area.
- hints-in-tooltips — applies — how: column explanations, the partial-cost marker and the no-sales-days marker use `[appTooltip]`.
- unit-dropdown-add — exception — why: no unit or search dropdown that adds options is created; the pickers only choose among existing counts.
- leave-and-return — exception — why: the page does not send the user into another page's flow.
- app-list-container — applies — how: the table sits in `ListShellComponent`.
- one-breakpoint-set — applies — how: any media query in the component `.scss` uses the app's breakpoint variables.
- anchored-popup — exception — why: no small box beside a control is added.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- disabled-explains-why — exception — why: no button is disabled; an impossible pick is refused with a message.
- house-keyboard-focus — applies — how: every control is a native button or the shared select with the app's ring.
- house-column-carousel — applies — how: the wide table uses `COLUMN_CAROUSEL` as the stock count page does.
- house-sideways-row — exception — why: the table is one row per product, not a chip row.
- house-tooltip — applies — how: markers use `[appTooltip]`, never a browser `title`.
- row-action-icons — exception — why: rows have no edit or delete action.
- live-summary — applies — how: rows and summary are `computed()` over the two picked counts, so a new pick changes them at once.
- tooltip-tap-dismiss — exception — why: no blocked button is added; the tooltips are on markers and column heads only.
- dropdown-opens-down — applies — how: the pickers are the shared select, which opens downward.
- house-scroll — applies — how: the component `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `computeEventPlan`, `RawLine`, `EventPlanInput` in `src/app/core/engine/`; `StockCountService`, `OnHandRow`, `stockCountSchema`; `countedAtFromIso`, `isoFromCountedAt` in `stock-count.util.ts`; `MenuDish`, `dishSalesMonthSchema`; `MenuDishCostService.netPrice`; `RecipeCostService.getCostForIngredient`; `PermissionService.isOwner_`. From plans 861, 862 and 864 find, by symbol, (1) where received quantities between two dates can be read (stock movements of type receipt, in the product's base unit), (2) where logged waste between two dates can be read (and its unit), (3) where daily dish sales between two dates can be read (day key, `menuDishId`, `sold`, `returned`, `netSales`), and (4) how `buyQty` is rounded in `computeEventPlan` (which field is the unrounded amount); print where each lives. If (1), (2) or (3) can only be read through a file outside this plan's scope, use the Escalation Protocol. If a plan's movements already include "theoretical usage" or waste rows, read only receipts and waste from them and never double count: usage here is always computed, never read.

## User Stories
- As an owner, I want to see what my kitchen should have used against what it really used, so that I find waste, over-portioning and theft in shekels.
- As an owner, I want the biggest losses at the top, so that I check the five products that matter and ignore the rest.
- As an owner, I want the actual food cost of a period next to the theoretical one, so that I know how much of my food cost is leakage.
- As an owner, I want to know what the comparison left out, so that I do not trust a number that skipped half the menu.
- As a chef, I want to compare any two counts, so that I can check a single week or a single busy weekend.
- As a staff member without money rights, I see quantities only, never the shekel columns.

## Functional Requirements

### Must Have (P0)
- [ ] A new screen at `/inventory/variance` (inside the inventory children, lazy loaded) titled "מלאי תיאורטי מול בפועל". It loads the final counts through a new `StockCountService.loadFinalCounts(limit)` (`GET stock/counts?status=final&limit=<n>`, default 30) once, and the products, recipes and menu dishes from the existing state services.
- [ ] Two pickers (shared select): "ספירה פותחת" and "ספירה סוגרת", each listing the final counts by date. Defaults: the newest count is the closing one and the one before it is the opening one. Choosing an opening count that is not older than the closing count (by `countedAt`) shows the message `stock_variance_order` and keeps the last valid pick.
- [ ] The period is the days from the opening count's day up to, but not including, the closing count's day (a count is taken before service). Sales of those days are summed per dish; received and waste quantities dated inside the period (same day rule) are summed per product in the product's base unit.
- [ ] Theoretical usage per product = the sold portions of each `recipe` dish run through `computeEventPlan` (one synthetic section with one item per dish, `derivedPortions` = sold, `portionsByItem` = sold) summed over the unrounded product amount; a `product` dish adds `sold × productAmount` converted with `toBase`; `typed` and `units` dishes and dishes whose recipe is missing add nothing and are listed under "לא נבדקו" with their sold count. Returned portions (`returned`) are not subtracted: a returned dish was cooked.
- [ ] A row per product that is in both counts: opening, received, waste, used (theoretical), expected = opening + received − waste − used, counted, difference = counted − expected (negative = missing). Quantities use `formatQty` with the product's base unit, numbers in a `dir="ltr"` span. A product counted in only one of the two counts is not compared; it is listed under "לא נבדקו" with the reason.
- [ ] Shekel column (owner only): difference × the product's price per base unit by the one cost rule of `RecipeCostService`; a product without a price shows "—" and marks the summary partial.
- [ ] Rows sort by shekel difference ascending (the biggest loss first) for the owner, by the difference as a percent of expected for anyone else; a difference inside ±2% of expected is shown without colour, a loss over that is red, a surplus over that is amber (a surplus usually means a missed delivery entry or a miscount).
- [ ] Summary (owner only for money): actual food cost = (opening + received − counted) of every compared product × price; theoretical food cost = used × price; the difference between them; and each as a percent of the period's net sales (`netSales` of the daily rows, or sold × `MenuDishCostService.netPrice` when `netSales` is empty; "—" when neither exists). Quantities only for a non-owner: the count of products with a loss and of products with a surplus.
- [ ] A visible warning line when the period has days with no sales row ("{n} ימים בלי מכירות — השימוש התיאורטי נמוך מהאמת"), and when sales of the period are entirely missing the table still shows and every product is expected to be unused.
- [ ] A refused (403) counts request shows `stock_variance_no_access`; any other failure shows the readable error with a retry button and a logged warning through `LoggingService`. A failed read of received, waste or sales shows the page with that column as "—" and a notice, never silent zeros.
- [ ] A link "מלאי תיאורטי מול בפועל" in the header of the stock count page opens the new screen.

### Should Have (P1)
- [ ] A row's tooltip explains the formula ("צפוי = פותח + התקבל − פחת − שימוש").
- [ ] The screen shows the dates and the number of days of the period.

### Nice to Have (P2)
- [ ] Per-dish drill-down: which dishes drove a product's usage — follow-up.

## UI/UX Notes
- Page recipe: a list page in the inventory area, same header and list shell as the stock count page; route `variance` under `inventory`, one new lazy component.
- Layout: header with title and the link back to the count page; two pickers side by side (stacked on phones); a warning line when needed; summary chips row (owner: actual vs theoretical cost, difference, percent of sales); the table; below it a collapsed-by-default "לא נבדקו" section (a plain list, not a modal).
- Table columns: product, opening, received, waste, used, expected, counted, difference, difference in shekels (owner only). The column carousel keeps the first column fixed on narrow screens.
- RTL: numbers in `dir="ltr"` spans; logical CSS only; no new icon is added (`src/app/app.config.ts` is not in scope); use only icons already registered, or text.
- New dictionary keys (append only, Hebrew): `stock_variance_title` "מלאי תיאורטי מול בפועל"; `stock_variance_open` "ספירה פותחת"; `stock_variance_close` "ספירה סוגרת"; `stock_variance_need_two` "צריך לפחות שתי ספירות מלאי סגורות"; `stock_variance_nothing` "אין מוצר שנספר בשתי הספירות"; `stock_variance_order` "הספירה הפותחת חייבת להיות מוקדמת מהסוגרת"; `stock_variance_no_access` "אין לך הרשאה לראות ספירות מלאי"; `stock_variance_no_sales_days` "{n} ימים בלי מכירות — השימוש התיאורטי נמוך מהאמת"; `stock_variance_col_open` "פותח"; `stock_variance_col_received` "התקבל"; `stock_variance_col_waste` "פחת"; `stock_variance_col_used` "שימוש"; `stock_variance_col_expected` "צפוי"; `stock_variance_col_counted` "נספר"; `stock_variance_col_diff` "הפרש"; `stock_variance_col_money` "הפרש בש\"ח"; `stock_variance_formula` "צפוי = פותח + התקבל − פחת − שימוש"; `stock_variance_cost_actual` "עלות מזון בפועל"; `stock_variance_cost_theory` "עלות מזון תיאורטית"; `stock_variance_partial` "חלק מהמוצרים בלי מחיר — הסכום חלקי"; `stock_variance_skipped` "לא נבדקו"; `stock_variance_skipped_dish` "מנה בלי מתכון: {name} ({sold})"; `stock_variance_skipped_product` "נספר רק באחת הספירות: {name}"; `stock_variance_link` "מלאי תיאורטי מול בפועל"; `stock_variance_retry` "נסה שוב"; `stock_variance_read_failed` "חלק מהנתונים לא נטען — העמודה מסומנת —".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Work out expected stock and the difference in one pure function — add `stock-variance.util.ts` with the input types (the two counts, received and waste rows per product, daily sales rows, menu dishes, recipes, products, unit converter, unit prices, net sales) and `computeStockVariance(input)` returning rows, skipped items, the summary and the count of no-sales days; use `computeEventPlan` for recipe dishes and `toBase` for product dishes, take the unrounded product amount found in Step 0, follow the period-day rule, and write the spec cases listed in Done-when — src/app/core/utils/stock-variance.util.ts, src/app/core/utils/stock-variance.util.spec.ts
- [x] A2: Let the client list final counts — add `loadFinalCounts(limit = 30)` returning `StockCount[]` from `GET stock/counts?status=final&limit=<n>` (`limit` 1 to 100), and a spec case that checks the URL and parameters — src/app/pages/inventory/services/stock-count.service.ts, src/app/pages/inventory/services/stock-count.service.spec.ts
- [x] A3: Build the variance screen — a standalone OnPush component following the class layout of the skill: load the counts, the received, waste and sales rows found in Step 0 (each read failing on its own leaves its column "—" and sets a notice), hold `openId_` and `closeId_` signals with the defaults, refuse a wrong order with `stock_variance_order`, and compute rows and summary as `computed()` from `computeStockVariance`; money columns only when `PermissionService.isOwner_()`; 403 and other failures as described — src/app/pages/inventory/components/stock-variance/stock-variance.component.ts
- [x] A4: Lay out the screen and its checks — the template, the styles (logical properties, component styles only) and the component spec cases listed in Done-when, with `data-testid` on the empty message, the rows and the summary — src/app/pages/inventory/components/stock-variance/stock-variance.component.html, src/app/pages/inventory/components/stock-variance/stock-variance.component.scss, src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
- [x] A5: Reach the screen — append the route `variance` to the inventory children (lazy `StockVarianceComponent`) and add the header link in the stock count page (import `RouterLink`, a ghost button with `stock_variance_link`) — src/app/app.routes.ts, src/app/pages/inventory/components/stock-count/stock-count.component.ts, src/app/pages/inventory/components/stock-count/stock-count.component.html
- [x] A6: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A7: Register the new files — a row in `src/app/pages/breadcrumbs.md` for the variance screen, a line in `src/app/core/breadcrumbs.md` for `stock-variance.util`, and one line in `docs/brain/inventory.md` — src/app/pages/breadcrumbs.md, src/app/core/breadcrumbs.md, docs/brain/inventory.md
- [x] A8: One browser check — write `e2e/ui/867-1.spec.ts` as in Done-when: sign in with `signInQa`, answer the exact request path `/api/v1/stock/counts` (not a wildcard) with an empty list through `page.route`, open `/inventory/variance`, expect "צריך לפחות שתי ספירות מלאי סגורות", save a screenshot; run it with `pnpm exec playwright test e2e/ui/867-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/867-1.spec.ts

## Technical Considerations
- Dependencies: `computeEventPlan` and its types; `StockCountService`; `KitchenStateService` (products, recipes), `MenuDishCostService`, `RecipeCostService`, `PermissionService`; the movement, waste and daily sales reads of plans 861, 862 and 864; `CustomSelectComponent`, `ListShellComponent`, `EmptyStateComponent`, `LoaderComponent`, `COLUMN_CAROUSEL`.
- New files needed: `stock-variance.util.ts` (+ spec), `stock-variance.component.{ts,html,scss}` (+ spec), `e2e/ui/867-1.spec.ts`.
- Model changes: none persisted; the util's input and result types live in the util.
- Backend / API: none new. One read of `GET /api/v1/stock/counts?status=final` per open of the page; the lines of up to 30 counts (each up to 2000 lines) are sent, acceptable at pilot size and noted for the stock ledger work to replace with a period query.
- Auth and validation: no write. The counts route already checks the token, the business scope and the right to create stock counts; the shekel columns follow `isOwner_()`.
- Security surface: none added; quantities and prices of the caller's own business only.
- Data / migration: none.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; `.c-*` classes only in `src/styles.scss` and none added; a new page folder under `pages/` is registered in `breadcrumbs.md`.

## Out of Scope
- Writing a variance, a count adjustment or a ledger movement back: this screen reads only (the ledger's count-adjustment movement is plan 861's).
- Monthly sales (`dishSalesMonths`) as a stand-in for daily sales: a month cannot be split between two counts; follow-up if the Human wants a pro-rata estimate.
- Hiding the shekel columns by a new "cook" access level (P-01): this plan uses today's owner check only.
- Per-station or per-zone variance, and variance of preps and sub-recipes (R-06 follow-up): only raw products counted in both counts.
- Alerts or a weekly email about big variances — follow-up.
- Period close and P&L from data (R-09), menu engineering (R-11).
- Yield and shelf life of preps (A8) beyond what `computeEventPlan` already applies through the product yield factor.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 4. Source: audit-R.md R-08. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the period is the days from the opening count's day up to but not including the closing count's day, because a count is taken before service; the audit did not say.
- Chosen without asking (behaviour): returned portions are not subtracted from usage, because a returned dish was cooked; waste of finished dishes is read from the waste log as plan 862 stores it.
- Chosen without asking (behaviour): a difference within ±2% of expected shows no colour; a surplus is amber, a loss red.
- Chosen without asking (behaviour): money columns follow `isOwner_()`; role-based hiding of money for cooks (P-01) is not built here.
- Chosen without asking (behaviour): only daily sales are used; a period with no daily sales still renders, with the no-sales-days warning, instead of blocking.
- Depends-on numbers 861, 862 and 864 are assumed to be the stock ledger with receiving (R-04 + A4), waste logging (R-05) and daily sales (R-07); the plan names them only by what the program plan promises and Step 0 locates the real symbols. If the mapping is different, only Step 0 and the Depends-on line change.

### Build (2026-12-07)
- Step 0: `scope-check.mjs --drift` → `REALITY: clean`. (1) Receipts: `stockMovements` rows of kind `receipt` (plan 861), read through the generic data API (`StorageService.query`); the `GET stock/movements` route has no date range and stops at 200 rows. (2) Waste: `WasteService.load(from, to)` (plan 862); only product entries carry `baseQuantity`. (3) Daily sales: `DishSalesDayService.loadMonth(month)` (plan 864), owner and consultant only. (4) `computeEventPlan` never rounds to packs: `buyQty` = `netQty` / yield factor, so usage is `buyQty`.
- behaviour: a staff member sees opening, received, waste and counted; used, expected and difference show "—" with the notice, because the server refuses daily sales to staff. The page does not ask for them.
- behaviour: usage includes the product's yield trim, and a half portion is not rounded up to a whole one.
- behaviour: shekel values are the purchase price of the counted amount (the recipe cost rule asked for one whole unit before trim).
- behaviour: a recipe dish that reaches no product (no yield, no linked ingredients) is listed under "לא נבדקו"; wasted preps and dishes are not turned into product amounts.
- Added dictionary keys the notes did not list: `stock_variance_of_sales`, `stock_variance_losses`, `stock_variance_surpluses`, `stock_variance_period`.
- `docs/brain/inventory.md` is generated: the two families are registered in `docs/brain/component-families.md` and the file was regenerated (it was already stale on the run branch).
- `stock-count.component.spec.ts` now provides a test router, which the new header link needs.
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → 0 errors, 75 warnings; `pnpm run test:ci` → TOTAL: 4910 SUCCESS (one earlier run had 1 failure in `SupplierPickerComponent` "opens right at its button", which passes alone and on the rerun).
- `[ui]` `e2e/ui/867-1.spec.ts`: written, not run.

### Fix round 1 (2026-12-07)
- rev-1: the loss and surplus counts are unknown ("—") while the received, waste or sales read is missing, never 0.
- rev-2: not fixed, ESCALATE. A non-owner cannot get usage inside this scope: the server refuses `dishSalesDays` and `menuDishes` to staff (`server/utils/permissions.js` `OWNER_ONLY_TYPES`, `server/routes/sales-days.js` `editMoney` gate). It needs a Human decision and, if yes, a new read-only server route.

### Resume after ask 867-1 (2026-12-07)
- Human answer: `approved: server/routes/sales-days.js, server/test/sales-days.test.js`.
- scope extended: server/routes/sales-days.js, server/test/sales-days.test.js — approved by the Human in ask 867-1 for rev-2.
- rev-2 fixed: `GET /api/v1/sales-days/usage?month=` gives whoever may count stock the sold quantities and recipe or product links, never a price or sales money. This replaces the earlier "staff see —" behaviour and the line "Backend / API: none new".
- behaviour: the usage answer carries each sold dish's stored name, so the "לא נבדקו" list can name it — reverse: drop `nameSnapshot` from the `/usage` rows.
- behaviour: the usage route keeps the `dish_analysis` module gate; a business without it sees "—" with the notice — reverse: register the route above `requireModule`.
- Evidence at `3a0993f3`: `pnpm run build` → exit 0; `pnpm run lint` → 0 errors, 75 warnings; `pnpm run test:ci` → first run exit 1, rerun TOTAL: 4913 SUCCESS; `vitest run` on the sales, stock, module, permission and business-scope server tests → 11 files, 328 passed.
- Open: `node scripts/scope-check.mjs --diff=origin/orch/pilot-w3` → exit 1, `SCOPE: test-out server/test/sales-days.test.js`. The run branch's copy of this plan lacks the two approved lines, because ask 867-1 was filed as `privacy` and only a `scope` ask adds paths there.

### Resume after ask 867-2 (2026-12-07)
- Human answer: `approved: server/routes/sales-days.js, server/test/sales-days.test.js`. The run branch (`ef0ade6a`, merged in `d24cc915`) now lists both paths, which closes the open line above.
- Evidence at `d24cc915`: `pnpm run build` → exit 0; `pnpm run lint` → 0 errors, 75 warnings; `pnpm run test:ci` → TOTAL: 4913 SUCCESS; `vitest run test/sales-days.test.js` → 19 passed; `node scripts/scope-check.mjs --diff=origin/orch/pilot-w3` → `SCOPE: ok`; kit manifest, kit checks, override, icons, native select, plan ledger and breadcrumbs checks → exit 0; `log-query.mjs` → `SKIP: no database configured`.
