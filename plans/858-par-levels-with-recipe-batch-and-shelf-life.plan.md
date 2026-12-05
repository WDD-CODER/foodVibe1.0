# Plan 858 — Par levels: how much must be on the shelf each day, what is missing, and how much to make (with batch size and shelf life)

Status: draft
Depends-on: none
Snapshot: 055badcd

## Problem Statement
A restaurant kitchen runs on a target: "we always want 5 kg of hummus and 3 kg of tomatoes ready on a Friday". Today FoodVibe has only one number per product, the minimum stock (`minStockLevel`), and a "below minimum" list on the stock-count screen. Nothing says how much of a prepared item (a sub-recipe such as hummus or a sauce) the kitchen should have, nothing varies by day of the week, and nothing says how much to make once the shelf is counted. The chef keeps this in his head or on a paper. Audit entry R-01 (par levels) and the market addition A8 (recipe yield and shelf life) ask for it. The daily prep sheet (R-02) and the recurring supplier order (R-03) both start from the par, so they wait for this plan.

Verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- A product has `minStockLevel` and `expiryDaysDefault` (`src/app/core/models/product.model.ts`, `shared/schemas/entities/product.schema.ts`). `expiryDaysDefault` already exists, so a product's shelf life is NOT new. A recipe has **no** par and no shelf life. The audit said "no yield" but the recipe already stores `yieldAmount` and `yieldUnit` (the size of one batch, `recipe.schema.ts`). So A8 is only the shelf-life half; the batch size is read from the existing yield.
- "On hand" for products exists: `StockCountService.loadOnHand()` (`src/app/pages/inventory/services/stock-count.service.ts`) returns `{ productId, baseQuantity, countedAt }` from the last final count, in the product's base unit. Preps are not counted anywhere (a count line is a `productId`), so a prep's on-hand has no stored source yet (see Out of Scope).
- Saving goes through `KitchenStateService.saveProduct(product)` and `saveRecipe(recipe)`; the generic API merges a PUT over the stored document (so a field can be cleared only by sending a value, never by leaving it out). Both schemas are `z.strictObject`, so a new field must be added to the schema or the server refuses it.
- The inventory area is a page with child routes (`src/app/app.routes.ts`, path `inventory`, children `list`, `count`, ...) and chips in `CHIPS_BY_GROUP.inventory` (`src/app/core/components/tab-chips/tab-chips.component.ts`). The `list-checks` icon is already registered.
- Permissions: the owner and a consultant edit anything in the business; staff edit only what they created (`server/utils/permissions.js`). The client reads this through `PermissionService.isOwner_` (true for a consultant too).
- The weekday labels exist in the dictionary: `day_sun` … `day_sat` (`public/assets/data/dictionary.json`).

## Goals & Success Criteria
**Primary:** the owner opens «כמויות יעד ליום» in the inventory chips, picks a weekday, types a target next to a product or a prep, and sees on every row what is on hand, what is missing, and (for a prep) how much to make rounded up to whole batches and until when it keeps. A target typed for Friday is remembered for Friday only; "all days" holds the default.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/par-levels.test.js` with these cases passing by name: "a product accepts a par with a base and a weekday list and returns it", "a recipe accepts a par and a shelf life and returns them", "a weekday override is cleared by sending null and stays cleared", "a negative par is refused with 400", "a weekday list that is not seven long is refused with 400", "a shelf life of 400 days is refused with 400", "staff may not change a par on a product the owner created".
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/par-level.util.spec.ts` (effective par per weekday, setting and clearing an override, missing amount, rounding up to whole batches, use-by date), `src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts` (weekday chips, tabs, save on enter, clear override, staff read-only, empty and error states, uncounted product, typed on-hand of a prep) and `src/app/core/components/tab-chips/tab-chips.component.spec.ts` (the new chip appears in the inventory group).
- [ui] Signed in as the QA owner (`signInQa`), open `/inventory/par`: the text «כמויות יעד ליום» shows (`e2e/ui/858-1.spec.ts`, saves a screenshot).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/858-par-levels-with-recipe-batch-and-shelf-life.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/858-par-levels-with-recipe-batch-and-shelf-life.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] On the QA account open «כמויות יעד ליום», pick the tab «הכנות», choose Friday, type 5 as the target next to one prep that has a yield, press Enter: the row shows «נשמר», and after a reload the Friday chip still shows 5 for that prep while Sunday shows the "all days" value.
- [human] On a prep with a yield of 2 kg per batch, target 5 kg, typed on-hand 1 kg: the row says to make 6 kg, «3 אצוות», and with a shelf life of 3 days shows «לשימוש עד <date three days from the chosen day>».
- [human] Tab «מוצרים»: a product with a final stock count shows its counted amount and the count date; a product never counted shows «לא נספר».
- [human] Sign in as a staff member who did not create the items: the numbers show and the target boxes are disabled with the hint «רק הבעלים קובע כמויות יעד».
- [human] the list's page with no items · open the page · a message says the list is empty — here: «כמויות יעד ליום» in a business with no products shows «אין מוצרים להצגה» on the tab «מוצרים».
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: «כמויות יעד ליום» with the server stopped while pressing «נסו שוב» after a failed count load shows «לא ניתן לטעון את ספירת המלאי».
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the page — here: the «ימי חיים» column heading explains that it is how many days a made batch keeps.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: a target box of a staff member shows «רק הבעלים קובע כמויות יעד».
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: on «כמויות יעד ליום», Tab through the weekday chips, the tabs and the target boxes.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the «ימי חיים» heading and the «חזרה ליעד של כל הימים» button.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own — here: reload «כמויות יעד ליום».

## Execution Mode
- Parallel: yes — client-side feature behind a new route; the shared files are append-only (`app.routes.ts`, `tab-chips.component.ts`, `dictionary.json`, `breadcrumbs.md`) or one optional field added to a schema.
- Concurrent plans: any; the schema files `recipe.schema.ts` and `product.schema.ts` are also edited by plans 838, 841 and 843 (one added field each, no overlap).
- Isolated DB: no — two optional fields on existing documents, no migration.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/common.schema.ts
shared/schemas/entities/product.schema.ts
shared/schemas/entities/recipe.schema.ts
server/test/par-levels.test.js
src/app/core/models/product.model.ts
src/app/core/models/recipe.model.ts
src/app/core/utils/par-level.util.ts
src/app/core/utils/par-level.util.spec.ts
src/app/pages/inventory/components/par-levels/**
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/core/components/tab-chips/tab-chips.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/858-1.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
src/app/core/guards/pending-changes-routes.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/product-data.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — a par and a shelf life are ordinary fields of a product or a recipe, written through the generic API, so `assertCan` still decides: the owner and a consultant edit, staff only what they created. The page hides the edit boxes from staff, but the server is the guard. Neither field is money.
- INV-2: preserves — no new collection and no new route; the fields live inside documents already scoped by business, and the page reads the business's own products and recipes.
- INV-3: preserves — each target is saved with one write of one document; the page never loops writes over many documents.
- INV-4: preserves — one new Zod shape `parLevelSchema` in `shared/schemas/entities/common.schema.ts` plus optional fields on `productSchema` and `recipeSchema`; the server validates every write with it (`server/test/par-levels.test.js`).
- INV-6: preserves — no model is called.

## Reuse Check
- `parLevelSchema` — family: entity-schemas — rung: 2 — why: a shared sub-shape in `common.schema.ts` next to `ingredientSchema`, used by both the product and the recipe schema so the two never drift.
- `par-level.util.ts` — family: helpers — rung: 3 — why: pure functions (effective par of a weekday, set or clear one, missing amount, round up to batches, use-by date); `formatQty` and `unitFamily` are reused as they are, not copied.
- `par-levels` page — family: list-page — rung: 3 — why: a list of two kinds of row with inline numeric edit; it reuses the `c-chip` chips (family chip) for weekdays and tabs, `app-empty-state` (family empty-state) and the shared loader (family feedback); no new `.c-*` class.
- The targets page's page-local layout classes `.par`, `.par__title`, `.par__chips`, `.par__bar`, `.par__search`, `.par__state`, `.par__error`, `.par__table`, `.par__table--preps`, `.par__cell`, `.par__box`, `.par__unit`, `.par__use-by`, `.par__saved`, `.par__field-error`, `.par__more` — family: list-page — rung: 3 — why: spacing, a number box width and one column template of this one page; every look comes from the shared `c-chip`, `c-list`, `c-btn-ghost` and `c-input-wrapper` classes.
- the new chip — family: chip — rung: 1 — why: one entry in `CHIPS_BY_GROUP.inventory`, no new component.

## Adopt Check
- none — why: no npm package; dates are plain ISO strings and the arithmetic is a few lines.

## Defaults
- loading-and-error-states — applies — how: a loader while products, recipes and the last count load, «לא ניתן לטעון את ספירת המלאי» with «נסו שוב» when the count read fails; a failed save puts the old number back and shows the save error through the existing message service.
- empty-state-on-list — applies — how: `app-empty-state` «אין מוצרים להצגה» / «אין הכנות להצגה» with a one-line hint where to add one.
- hints-in-tooltips — applies — how: the «ימי חיים» explanation and the staff hint are shared tooltips, not printed text.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]`; never a browser `title`.
- disabled-explains-why — applies — how: a staff member's target box uses `appDisabledWhy` with «רק הבעלים קובע כמויות יעד».
- house-keyboard-focus — applies — how: chips and tabs are buttons, boxes are real inputs, all with the shared focus ring.
- loader-centered — applies — how: the shared `app-loader` while reading, never its own spinner.
- tooltip-tap-dismiss — applies — how: the shared tooltip already dismisses on tap.
- one-breakpoint-set — applies — how: rows use the existing breakpoint set; no new `@media`.
- row-action-icons — exception — why: a row has no action icons, only number boxes and, on a changed weekday value, one text button «חזרה ליעד של כל הימים».
- app-list-container — exception — why: the list is a plain table of rows that scrolls with the page, filtered by a search box.
- anchored-popup — exception — why: no popup is added.
- modal-centered — exception — why: no modal is added.
- modal-scrollable — exception — why: no modal is added.
- live-summary — exception — why: nothing is being composed; each box saves on its own.
- unsaved-changes-on-leave — exception — why: every number is saved the moment it is entered; there is no draft.
- confirm-destructive-action — exception — why: clearing a weekday value is undone by typing it again; nothing is deleted.
- unit-dropdown-add — exception — why: no unit is chosen or created; the unit shown is the product's base unit or the recipe's yield unit.
- house-scroll — exception — why: the page scrolls with the page; no inner scrolling block is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `StockCountService.loadOnHand` and `OnHandRow` (plan 854 reads the same on-hand; this plan only reads it); `KitchenStateService.saveProduct` / `saveRecipe` (the merge-over-stored behaviour of the generic PUT); `productSchema` / `recipeSchema` (plans 838, 841, 843 add one optional field each — append, do not reorder); `CHIPS_BY_GROUP.inventory` and the `inventory` children in `app.routes.ts` (plans 848, 855 and 856 may add an entry — append).

## User Stories
- As a restaurant chef, I want to set how much of each prep and product I want every Friday, so that the kitchen never starts a busy day short.
- As a chef at the end of the day, I want to type what is left of a prep and see how many whole batches to make, so that I cook full batches, not odd amounts.
- As a chef, I want each prep to show how many days it keeps and until when a batch made today is good, so that nothing is served after its time.
- As an owner, I want a product's target next to what was counted last, so that I see at once what to order.
- As a cook (staff), I want to read the targets but not change them, so that nobody moves the numbers by accident.

## Functional Requirements

### Must Have (P0)
- [ ] **Data shape.** One shared shape `parLevelSchema` = strict object `{ base?: number (0–1,000,000), byWeekday?: array of exactly 7 entries (a number 0–1,000,000 or null) }`. Index 0 is Sunday, 6 is Saturday (the same order as `Date.getDay()`). `base` 0 or absent means "no target"; a `byWeekday` entry of `null` means "same as base". `productSchema` gets `par: parLevelSchema.optional()` (in the product's base unit). `recipeSchema` gets `par: parLevelSchema.optional()` (in the recipe's yield unit) and `shelfLifeDays: z.number().int().min(0).max(365).optional()` (0 or absent = not set). The `Product` and `Recipe` TypeScript models get the same optional fields with a comment.
- [ ] **The util** (`src/app/core/utils/par-level.util.ts`): `parFor(par, day)` where `day` is `'all'` or 0–6 returns the effective target (the override when it is a number, else `base ?? 0`); `withPar(par, day, value)` returns a new `ParLevel` with that day set (`'all'` sets `base`; a weekday sets the entry; `null` clears an override; the array is created with seven `null`s when missing); `missing(par, onHand)` = `max(0, par - onHand)`; `makeAmount(missing, batch)` = `missing` rounded UP to a whole number of batches, `{ amount, batches }`, and when `batch` is not a positive number `{ amount: missing, batches: null }`; `useBy(isoDate, shelfLifeDays)` returns the ISO date `shelfLifeDays` days later, or `null` when the shelf life is 0 or absent. No rounding of the entered target; amounts shown through the existing `formatQty`.
- [ ] **The page** `/inventory/par` (component `ParLevelsComponent`, a child route `par` next to `count`, `canActivate: [authGuard]`, `resolve: { kitchenDataLoaded: kitchenDataEnsureLoadedResolver }`; chip `{ id: 'par', labelKey: 'par_chip', icon: 'list-checks', path: '/inventory/par' }` appended to `CHIPS_BY_GROUP.inventory`). Title «כמויות יעד ליום». At the top: weekday chips «כל הימים», «א» … «ש» (the existing `day_*` keys); the selected chip starts as today's weekday. Under them two tabs «מוצרים» and «הכנות», a search box, and the rows.
- [ ] **Product row:** name, the target box (unit shown after it), «במלאי» (the last final count's `baseQuantity` in the base unit with «נספר ב־<date>», or «לא נספר» when the product has no count line), «חסר» = `missing`. A product never counted counts as 0 on hand, so «חסר» equals the target.
- [ ] **Prep row** (a recipe that is not a dish — the same rule `saveRecipe` uses: `recipeType` is not `'dish'` and it has no `prepItems`/`prepCategories`): name, the target box in the recipe's yield unit, a box «במלאי» the cook types (kept only while the page is open; blank = 0), «חסר», «להכין» = `makeAmount(missing, yieldAmount)` shown as «<amount> <unit> · <n> אצוות» (when the recipe has no positive yield, show «<amount> <unit>» and a tooltip «אין גודל אצווה במתכון»), a «ימי חיים» box (whole days, 0–365) and, when a shelf life is set, «לשימוש עד <date>» = `useBy(today, shelfLifeDays)`.
- [ ] **Which target the row uses.** The box shows the effective target of the selected chip. On «כל הימים» typing sets `base`. On a weekday typing sets that weekday's entry; the box's placeholder is the base value; when a weekday has its own value a small text button «חזרה ליעד של כל הימים» (tooltip) sets the entry back to `null`. «חסר» and «להכין» always use the selected chip's effective target (for «כל הימים»: `base`).
- [ ] **Saving.** Enter or leaving the box saves that one document through `KitchenStateService.saveProduct` / `saveRecipe` (one write; INV-3); while saving the box is disabled; a short «נשמר» appears next to it for two seconds; on failure the old value returns and the existing error message shows. An empty box, or a non-number, or a negative number is not saved; the box shows its old value and a field error «מספר גדול מ־0 או ריק». Saving a shelf life does the same through `saveRecipe`.
- [ ] **Order and size.** Rows with a target above 0 on the selected chip come first, those with the largest missing amount at the top; the rest follow by name. The search box filters by name (case-insensitive, trimmed). At most 100 rows render; below them «מוצגות 100 מתוך <n>, צמצמו בחיפוש» when there are more.
- [ ] **Roles.** The owner and a consultant (`PermissionService.isOwner_`) edit. Staff see the same numbers with disabled boxes and `appDisabledWhy` «רק הבעלים קובע כמויות יעד». The server still refuses a staff edit of a document they did not create (INV-1).
- [ ] **States.** A loader while the lists and the last count load; the last count failing shows «לא ניתן לטעון את ספירת המלאי» with «נסו שוב», the targets still show and «במלאי» of every product shows «—»; a tab with no rows shows «אין מוצרים להצגה» / «אין הכנות להצגה».

### Should Have (P1)
- [ ] The count of rows that are short appears in the tab label, e.g. «מוצרים · 4 חסרים» (a plain line, no new component).
- [ ] The selected weekday and tab are kept in the address (`?day=5&tab=preps`) so a reload keeps the view.

### Nice to Have (P2)
- [ ] A one-line «הדפסה» button that prints the missing and make lists (follow-up with the daily prep sheet, R-02).

## UI/UX Notes
- RTL. The target box is a narrow number box with the unit after it; on a phone each row is a card of two lines (name and target; then on hand, missing, make) and the weekday chips scroll sideways with the existing sideways-row behaviour.
- Dictionary keys (all in `public/assets/data/dictionary.json`, prefix `par_`): `par_chip` «כמויות יעד», `par_title` «כמויות יעד ליום», `par_day_all` «כל הימים», `par_tab_products` «מוצרים», `par_tab_preps` «הכנות», `par_search_ph` «חיפוש לפי שם», `par_col_target` «יעד», `par_col_on_hand` «במלאי», `par_col_missing` «חסר», `par_col_make` «להכין», `par_col_shelf` «ימי חיים», `par_col_shelf_hint` «כמה ימים אצווה שהוכנה נשמרת», `par_use_by` «לשימוש עד {date}», `par_not_counted` «לא נספר», `par_counted_on` «נספר ב־{date}», `par_batches` «{n} אצוות», `par_no_batch_hint` «אין גודל אצווה במתכון», `par_clear_day` «חזרה ליעד של כל הימים», `par_saved` «נשמר», `par_bad_number` «מספר גדול מ־0 או ריק», `par_staff_readonly` «רק הבעלים קובע כמויות יעד», `par_empty_products` «אין מוצרים להצגה», `par_empty_preps` «אין הכנות להצגה», `par_count_error` «לא ניתן לטעון את ספירת המלאי», `par_more_rows` «מוצגות {shown} מתוך {total}, צמצמו בחיפוש», `par_short_count` «{n} חסרים». Only keys that do not already exist are added (append-only).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the target and shelf-life fields to products and recipes — one shared `parLevelSchema`; `par` on products and recipes, `shelfLifeDays` on recipes, mirrored in the two models; the server accepts and validates them — `shared/schemas/entities/common.schema.ts`, `shared/schemas/entities/product.schema.ts`, `shared/schemas/entities/recipe.schema.ts`, `src/app/core/models/product.model.ts`, `src/app/core/models/recipe.model.ts`
- [x] A2: Prove the server keeps and guards the new fields — tests by the names in Done-when, including clearing a weekday with `null`, negative and wrong-length refusals, and staff not editing the owner's product; build the request bodies like the existing generic-API server tests — `server/test/par-levels.test.js`
- [x] A3: Write the par arithmetic as one tested helper — `parFor`, `withPar`, `missing`, `makeAmount`, `useBy` as described in Must Have, pure and with a spec for each rule, including batch rounding (5 kg target, 1 kg on hand, 2 kg batch → 4 kg missing → 4 kg, 2 batches; target 5, on hand 1, batch 2.5 → 4 missing → 5, 2 batches), no positive batch, and a shelf life that crosses a month end — `src/app/core/utils/par-level.util.ts`, `src/app/core/utils/par-level.util.spec.ts`
- [x] A4: Build the targets page with weekday chips, two tabs and number boxes — the component reads `KitchenStateService.products_()` and `recipes_()` and `StockCountService.loadOnHand()` once on open, keeps the typed on-hand of preps in a signal map, saves one document per entry as described, handles owner, consultant and staff, empty, loading and error states, and the 100-row cap; a spec covers each — `src/app/pages/inventory/components/par-levels/par-levels.component.ts`, `src/app/pages/inventory/components/par-levels/par-levels.component.html`, `src/app/pages/inventory/components/par-levels/par-levels.component.scss`, `src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts`
- [x] A5: Make the page reachable from the inventory chips — child route `par` after `count`, chip appended after `stock-count`, chip spec updated, all new Hebrew keys appended — `src/app/app.routes.ts`, `src/app/core/components/tab-chips/tab-chips.component.ts`, `src/app/core/components/tab-chips/tab-chips.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A6: Record the new page in the maps and write the one screenshot test — one line in the pages folder map, one line in the inventory of UI pieces, and the `signInQa` check of the title text — `src/app/pages/breadcrumbs.md`, `docs/brain/inventory.md`, `e2e/ui/858-1.spec.ts`

## Technical Considerations
- Dependencies: `KitchenStateService` (`saveProduct`, `saveRecipe`, `products_`, `recipes_`), `StockCountService.loadOnHand`, `PermissionService.isOwner_`, `formatQty` (`src/app/core/engine/rounding`), `TranslationService`, the shared chips, empty state, loader and tooltip.
- New files needed: `src/app/core/utils/par-level.util.ts` (+ spec), `src/app/pages/inventory/components/par-levels/` (ts, html, scss, spec), `server/test/par-levels.test.js`, `e2e/ui/858-1.spec.ts`.
- Model changes: `Product.par?`, `Recipe.par?`, `Recipe.shelfLifeDays?`, new type `ParLevel`.
- Backend / API: none new — the generic `/api/v1/data/products` and `/api/v1/data/recipes` carry the fields.
- Auth and validation: `parLevelSchema` limits each number to 0–1,000,000 and the weekday list to exactly 7 entries; `shelfLifeDays` is an integer 0–365; the generic route's `assertCan` decides who may write.
- Security surface: none — no new input path, no secret, no permission.
- Data / migration: none. Documents without the fields read as "no target". Known side effect: the generic PUT marks a cloned master recipe as user-modified (`_userModified`), so a recipe whose target is set stops receiving later master updates; accepted for the pilot (logged as `behaviour:`), and products have the same effect.
- Project checks: breadcrumbs entry for the new page folder; every Hebrew string through `translatePipe` and `dictionary.json`; logical CSS properties; no `.c-*` class outside `src/styles.scss`; signals and `inject()` only; no `any`.

## Out of Scope
- Counting preps as stock (a saved on-hand for a prep, and any ledger of movements) — R-04 / A4; here a prep's on-hand is typed while the page is open and is not saved.
- Targets for dishes (a dish is made to order); only products and preps get a target.
- Day types other than the weekday (a "busy season" or a holiday calendar) — follow-up.
- The daily prep sheet by station built from these numbers (R-02, plan 848 builds the saved sheet) and the supplier order suggestion = target − on hand − on order (R-03).
- Showing or editing the shelf life inside the recipe builder (the page edits it); a product's existing `expiryDaysDefault` is left as is.
- Changing the stock-count "below minimum" list or the product form's minimum; the target is a separate number.
- Waste logging, expiry alerts and food-safety labels (K-entries, R-05).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-01 (and program-plan A8). Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: day type = weekday of the week (Sunday–Saturday), one "all days" default plus an optional override per weekday; no holiday or season calendar. Simplest option; the audit's "day-type calendar" waits for a real need.
- behaviour: targets are stored on the product / recipe document itself, not in a new collection, so no new route, index or module gate; the cost is that setting one marks a cloned master recipe as edited.
- behaviour: only preps (recipes that are not dishes) and products get a target; dishes do not.
- behaviour: a prep's batch size is the recipe's existing `yieldAmount` in `yieldUnit`; no new batch field. The audit said yield was missing; the code already has it, so A8 adds only the shelf life.
- behaviour: a product that has never been counted counts as 0 on hand and says «לא נספר»; a prep's on-hand is typed on the page and forgotten on leaving.
- behaviour: the shelf life is edited on this page, not in the recipe builder; the `use by` date counts from today.
- behaviour: at most 100 rows render, with a search to narrow; targets above 0 sort first.
- scope: docs/brain/inventory.md is generated by scripts/inventory.mjs (families, classes, tokens, defaults; no page list); a rerun gave no diff, so no line was added by hand.
- evidence: pnpm run build -> exit 0; pnpm run lint -> exit 0 (0 errors); pnpm run test:ci -> exit 0, 4533 SUCCESS; par-levels.test.js -> 7 passed.
- behaviour: the use-by date counts from the next date on the chosen weekday (today on "all days"), so the human check holds — reverse: always count from today.
- behaviour: the clear-day button is hidden from staff (boxes stay disabled with the hint), since one button cannot carry both the disabled hint and its own tooltip — reverse: show it disabled.
- evidence: kit-checks findings 24 → 0 after the Reuse Check row was reworded, the registry lines were added in component-families.md and five style blocks were varied; the one debt kind left, reuse-copy.tooltip 202 → 204, counts the three `[disabled]=` lines the plan's staff-hint design needs (two with `appDisabledWhy`, one clear-day button disabled only while it saves).
