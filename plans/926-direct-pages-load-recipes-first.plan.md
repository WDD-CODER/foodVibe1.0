# Plan 926 — Pages opened by address load the recipes before they close a month or say no dish got dearer

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-19 (findings F-092, F-043)

## Problem Statement

Recipes and dishes load lazily: only some routes carry the resolver that loads them. A page typed into the address bar (or reloaded)
starts with none in memory, and two screens then work on nothing without saying so.

- Closing a month straight from `/monthly-plan` freezes "no cost" (`costPerPortion: null`) for every dish built from recipes (5 of 8 dishes
  in the restaurant example); after the menu page was opened first, the same close freezes the right costs (burger ₪16.80, salad ₪5.38,
  pasta ₪5.26, schnitzel ₪12.55). The closed month is the number the owner keeps for good.
  ([F-092](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-092.md))
- After "שמור הכל" on `/inventory/import` reached by address, the card "מה זה עושה למנות ולמתכונים" says "אף מנה או מתכון לא התייקרו"
  while the sauce went from ₪63.60 to ₪79.60 (both costs are ₪0 because no recipe is loaded).
  ([F-043](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-043.md))

Code today: `closeMonth()` in `src/app/pages/monthly-plan/monthly-plan.page.ts` loads the menu dishes (`dishData.load()`) but not the recipes
before `MenuDishCostService.costOf(dish)`, which reads `KitchenStateService.recipesById_()`; the save in
`src/app/pages/inventory/components/product-import/product-import.component.ts` computes `recipesUsingProducts(this.kitchenState_.recipes_(), risen)`
and the old costs from the same list. The product list already waits for them with its own private `ensureRecipesLoaded_` (plan 420).

## Goals & Success Criteria

Goal: closing a month and the price-change card use the real recipes however the page was opened, and when the recipes cannot be
loaded the app says so instead of freezing blanks or claiming that nothing rose.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/kitchen-state.service.spec.ts --include=src/app/pages/monthly-plan/monthly-plan.page.spec.ts --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` passes. It reproduces the findings' numbers: with the recipes not yet loaded, closing the month freezes burger ₪16.80, salad ₪5.38, pasta ₪5.26 and schnitzel ₪12.55 (none `null`) and the typed lemonade ₪2.50; when the recipes fail to load the close is refused with the message `mp_close_failed` and nothing is frozen; with the recipes not yet loaded, saving a receipt that raises the tomatoes lists the sauce "לפני ₪63.60 אחרי ₪79.60 +25.2%", and when they fail to load the card is not shown (no "none" text).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] type `/monthly-plan?month=2026-12` in the address bar of a restaurant with a menu built from recipes · press "סגירת חודש" and confirm · the closed month's dish list shows a cost per portion for every dish built from recipes (burger ₪16.80, salad ₪5.38), not an empty cost.
- [human] type `/inventory/import` in the address bar · scan or paste a receipt that raises the tomatoes, choose the supplier, "שמור הכל" and confirm · the card "מה זה עושה למנות ולמתכונים" lists the sauce with "לפני ₪63.60 אחרי ₪79.60".

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts rs-d14 (F-092; truth rows RS-D14-25, RS-D14-26, RS-D14-27) and ct-d02 (F-043; CT-D02-23; also RS-D08-27, RS-D08-28, PC-D09-12, PC-D09-15 where the finding file names them) of the readiness folder.

## Execution Mode
- Parallel: no — adds one method to `src/app/core/services/kitchen-state.service.ts`, which plans 913 and 914 also change (different regions).
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): nothing is migrated; a month closed earlier keeps what it froze (it can be reopened and closed again).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/kitchen-state.service.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/pages/monthly-plan/monthly-plan.page.ts
src/app/pages/monthly-plan/monthly-plan.page.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/core/pipes/activity-value.pipe.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/daily-prep.service.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/services/unlinked-ingredient-link.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the recipes and dishes are read through the same data services and business scope as everywhere.
- INV-3: preserves — a read-only wait added to the state service; no cascade, no write, no loop of writes.

## Reuse Check

- `KitchenStateService.ensureRecipesLoaded()` — family: kitchen-state — rung: 3 — why: one shared "recipes and dishes are in memory" wait beside `recipes_` and `recipesById_`; the product list's private copy (`ensureRecipesLoaded_`) can use it later (left alone here to keep plan 913's scope apart).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — exception — why: no page load changes; the recipes are awaited when the chef presses close or save, a failure shows the existing error toast (`mp_close_failed`) and the button can be pressed again
- confirm-destructive-action — exception — why: this plan adds no delete or discard
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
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
- As a restaurant owner, I want the month I close to keep the real dish costs, so that I can compare months later.
- As a chef saving a receipt, I want the card to list the recipes that got dearer, so that I can reprice them.

## Functional Requirements

### Must Have (P0)
- [ ] `KitchenStateService.ensureRecipesLoaded()` waits for `RecipeDataService.ensureLoaded()` and `DishDataService.ensureLoaded()` and answers `true` only when neither list ended in a failed load (`loadFailed_()`).
- [ ] `closeMonth()` calls it after the menu dishes load and before any cost is read; `false` stops the close with the existing failure path (`mp_close_failed`, nothing frozen).
- [ ] The import save calls it before it reads the affected recipes and their old costs; `false` still saves the prices but shows no "none" text (the card stays hidden).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed.
- No new dictionary keys (`mp_close_failed` and the page's existing error texts are reused).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add one shared wait for the recipes and dishes — `ensureRecipesLoaded(): Promise<boolean>` on the state service; spec for loaded, still loading and failed — `src/app/core/services/kitchen-state.service.ts`, `src/app/core/services/kitchen-state.service.spec.ts`
- [x] A2: Load the recipes before the month's costs are frozen — in `closeMonth()` after `dishData.load()` and the failed check, `if (!(await this.injector_.get(KitchenStateService).ensureRecipesLoaded())) throw new Error('recipes not loaded')`; spec with the burger, salad, pasta and schnitzel numbers and a failed load — `src/app/pages/monthly-plan/monthly-plan.page.ts`, `src/app/pages/monthly-plan/monthly-plan.page.spec.ts`
- [x] A3: Load the recipes before the price-change card is built — in the save, before `recipesUsingProducts`, await `ensureRecipesLoaded()` when `risen.size`; on `false` skip `affected`, `before` and the `impact_` set; spec with the sauce ₪63.60 → ₪79.60 and a failed load — `src/app/pages/inventory/components/product-import/product-import.component.ts`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`

## Technical Considerations
- Dependencies: `RecipeDataService`, `DishDataService` (`BaseEntityDataService.ensureLoaded`, `loadFailed_`), `MenuDishCostService`, `recipesUsingProducts`.
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: none.
- Security surface: none.
- Data / migration: none.
- Project checks: reuse (kitchen-state family, rung 3), log-query item.

## Out of Scope
- The focaccia not being flagged partial and the three-decimal frozen number (F-014); dishes with `costSource: "components"` on other pages (F-088).
- The import page replacing the chosen supplier after a scan and its English-key prompt (F-043 repeat notes).
- A route resolver for `/monthly-plan` or `/inventory/import` (`app.routes.ts` is a hotspot); the page-level wait is the smaller change.
- Moving the product list onto the new method.

## Critical Questions
- Q: If the recipes cannot be loaded, should the month still close? A: decided by Planner (recommended): no — freezing blanks is the bug; the close stops with its existing error and can be pressed again.
- Q: If they cannot be loaded on the import page, should the price save stop? A: decided by Planner (recommended): no — the prices are the main action; only the warning card is skipped.

## Execution Notes
- behaviour: a failed recipe load refuses the month close (nothing frozen) and hides the import card; neither shows an empty result as if it were true.
- behaviour: the wait is a method on the state service, not a route resolver, so no route entry changes.
- size: 3 source files plus 3 specs.
- open plans sharing files: draft plans 929 and 930 also change `product-import.component.ts`; plans 913 and 914 change other regions of `kitchen-state.service.ts`.
- evidence: ng test (kitchen-state, monthly-plan, product-import specs) -> exit 0, 157 SUCCESS; pnpm run build -> exit 0; pnpm run lint -> 0 errors; manifest, override, icons, native-select, ledger, breadcrumbs checks -> clean
- [human] Done-when items (address-bar close, address-bar import) not run by the builder.
