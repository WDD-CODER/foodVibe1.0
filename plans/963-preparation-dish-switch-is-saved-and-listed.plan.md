# Plan 963 — Switching a recipe between preparation and dish is really saved, shows in the list at once, and its events follow

Status: draft
Track: fix
Depends-on: none
Caused-by: 914
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (card ㊴)

## Problem Statement

Plan 914 made the chip "הכנה / מנה" keep the record's `_id` by moving it between the collections with
`PUT /api/v1/data/<recipes|dishes>/:id/convert`. The Human's card ㊴ failed: "prep → dish switch shows the success toast but the
list still shows the old type." Diagnosis A, item 6, confirmed against the code of the run branch:

1. `KitchenStateService.saveRecipe` (`src/app/core/services/kitchen-state.service.ts`, line 322) decides the type with
   `recipe.recipeType === 'dish' || !!(recipe.prepItems?.length || recipe.prepCategories?.length)`: a record the form says is a
   "preparation" but that still carries prep rows is saved as a dish, and a dish switched to a preparation is not seen as changed.
   The same fallback is used for `previous` (line 326). The form's own chosen type must win.
2. After the move, `writeRecipe` (line 403) calls `reloadFromStorage()` on both data services. In
   `BaseEntityDataService.reloadFromStorage` (`src/app/core/services/base-entity-data.service.ts`, line 176) a load that is already in flight
   makes the call return without loading again, so a list that was loading when the person pressed save keeps the copy it read before the move; then
   `updateDish` / `updateRecipe` map over a list that does not hold the record yet, change nothing in memory, and the list still shows the old type until a hard reload.
3. The server half of 914, `convertRecipeKind` (`server/utils/recipe-convert.js`, line 27), updates the saved events with
   `{ 'items.recipeId': _id }` and `items.$[it].recipeType`, but a menu event keeps its dishes in `sections[].items`
   (`shared/schemas/entities/menu-event.schema.ts`, line 121), so no event is ever updated; plan 914's own server spec seeded a top-level
   `items` array that real events do not have.

## Goals & Success Criteria

Goal: a chef who switches a recipe between "הכנה" and "מנה" and saves sees the new type in the recipe list straight away, in both
directions, and the saved events that use it carry the new type too.
The Human's words (card ㊴): "prep → dish switch shows the success toast but the list still shows the old type." Source:
[cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/kitchen-state.service.spec.ts` passes. New cases: (1) a preparation `sauce` saved with `recipeType: 'dish'` and no prep rows calls `convertKind('recipes', 'sauce')` and `updateDish`, not `updateRecipe` or `addDish`; (2) a dish `d1` saved with `recipeType: 'preparation'` while it still holds prep rows calls `convertKind('dishes', 'd1')` and `updateRecipe`, and the toast is `recipe_type_changed_saved`; (3) a record with no `recipeType` keeps today's fallback (prep rows mean dish); (4) after either move both lists are reloaded with `{ force: true }`, and `recipes_()` then holds `sauce` once, with `recipeType: 'dish'`, and does not hold the old preparation.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/base-entity-data.service.spec.ts` passes. New cases: while a first load is still pending, `reloadFromStorage({ force: true })` waits for it and then reads storage a second time and the store holds the second answer; `reloadFromStorage()` without the option still returns after the pending load without a second read (today's behaviour); a forced reload with nothing pending reads once.
- [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/recipe-convert.test.js`) → all tests pass on the in-memory database. The events are seeded as real events are, with `sections: [{ items: [...] }]`: converting a preparation used by two items in two different sections of one event and one item of a second event of the same business sets `recipeType: 'dish'` on exactly those three items and leaves every other item and the other recipe types of the sections as they were; converting a dish back sets `preparation` on its items; an event of another business with the same `recipeId` is not touched; a second call (`converted: false`) changes no event.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/recipe-book` and `/recipe-builder/<id>` of a preparation (for example "רוטב לסלט איטריות" of the business `rdpc_noam`) · press the chip "הכנה" (it turns "מנה"), "שמור מנה", then "אשר", then go back to the recipe list · the recipe is listed as a dish (no preparation tag), once, and opening it shows the dish form.
- [human] Same page, a dish (for example the one just switched) · press the chip "מנה" (it turns "הכנה"), save, confirm, go back to the list · the recipe is listed as a preparation, once.
- [human] An event that uses the recipe, opened after the switch · its row shows the recipe's name and its cost, with no "חלקי" badge.

Re-checked by: the Human's card ㊴ (re-sent after the run).

## Execution Mode
- Parallel: yes — shares no file with 959, 960, 961, 962.
- Concurrent plans: 959, 960, 961, 962.
- Isolated DB: no
- No stored-data change in code: nothing is migrated; events converted by plan 914's earlier code kept their old `recipeType` and are not repaired here (see Out of Scope).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/services/kitchen-state.service.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/base-entity-data.service.ts
src/app/core/services/base-entity-data.service.spec.ts
server/utils/recipe-convert.js
server/test/recipe-convert.test.js
src/app/core/pipes/activity-value.pipe.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/daily-prep.service.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/services/unlinked-ingredient-link.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the event update stays inside the converted record's own `businessId`; the filter still carries it.
- INV-2: preserves — no cross-tenant read or write is added.
- INV-3: preserves — the cross-document consistency (events follow the converted record) stays on the server in `convertRecipeKind`; the client only forces a fresh read.

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: an option on an existing method, a changed condition and a corrected update path.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- activity-log-on-write — exception — why: this plan does not change that behaviour (`saveRecipe` already records the activity; the type change keeps its entry)
- confirm-destructive-action — exception — why: this plan does not change that behaviour (the confirm before a type change, plan 914, is untouched)
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour (the forced reload runs in the background; no loader is added)
- live-summary — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want a recipe I switch from preparation to dish (or back) to show its new type in my list at once so that I know the switch worked.
- As a caterer, I want the events that use the recipe to follow the switch so that their rows stay right.

## Functional Requirements

### Must Have (P0)
- [ ] `saveRecipe` takes the type from the form's `recipeType` when it is set (`'dish'` → dish, `'preparation'` → preparation); only a record with no `recipeType` falls back to the prep-rows rule. The same helper decides the type of `previous`.
- [ ] `BaseEntityDataService.reloadFromStorage` takes an optional `{ force: true }`: with it, a load already in flight is awaited and then a new read is made, so the store holds the answer read after the change. Without it, behaviour is as today. `writeRecipe` calls both reloads with `{ force: true }` after `convertKind`.
- [ ] `convertRecipeKind` updates `menuEvents` at `sections[].items[]` (filter `'sections.items.recipeId'`, update `'sections.$[].items.$[it].recipeType'`, `arrayFilters` on `it.recipeId`), in both directions, for the converted record's business only.
- [ ] Specs cover both directions on the client and the server (Done-when).

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed.
- No new dictionary key: the toasts `recipe_type_changed_saved` and the others stay as they are.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the form's own type decide whether a save is a dish or a preparation — one small private helper in the service used for the saved record and for `previous` (`recipeType` first, the prep-rows rule only when it is empty); use it in `saveRecipe` only (the permanent-delete path keeps its own rule) — `src/app/core/services/kitchen-state.service.ts`
- [x] A2: Let a caller demand a fresh read even when a load is already running — `reloadFromStorage(options?: { force?: boolean })`: with `force`, await the pending load, then run a new one (no clearing of the store); keep the one-read behaviour without it; subclasses that override `reloadFromStorage()` keep working — `src/app/core/services/base-entity-data.service.ts`
- [x] A3: After a move, reload both lists with the forced read so the list shows the new type — call `reloadFromStorage({ force: true })` on the recipe and dish services in `writeRecipe` — `src/app/core/services/kitchen-state.service.ts`
- [x] A4: Make saved events follow the switch — change the `menuEvents` update to the `sections[].items[]` path with `arrayFilters`, business-scoped — `server/utils/recipe-convert.js`
- [x] A5: Cover both directions with specs — client: the four cases of the Done-when; forced reload cases; server: events seeded with `sections[].items` (two sections, two events, another business) for both directions and the second call — `src/app/core/services/kitchen-state.service.spec.ts`, `src/app/core/services/base-entity-data.service.spec.ts`, `server/test/recipe-convert.test.js`

## Technical Considerations
- Dependencies: `reloadFromStorage` is also called by `retryLoad`, the demo-data load and other services; the new option is optional and the default path is unchanged. Subclasses that override it (`MenuDesignDataService` and others) take no argument and are unaffected.
- The existing spec `plan 914: a type change keeps the record id` seeds the dish with `recipeType: 'dish'` and prep rows; it keeps passing (the form's type is `'dish'`).
- New files needed: none.
- Model changes: none (`Recipe.recipeType` already exists and is optional).
- Backend / API: the convert route (`PUT /data/:type/:id/convert`) keeps its answer; only the events it updates are now the right ones.
- Auth and validation: none new; the route's permission check (plan 914) is untouched.
- Security surface: none.
- Data / migration: no migration; see Out of Scope for events converted before this plan.
- Project checks: log-query item present; no dictionary key; no folder gets a new file, so no `breadcrumbs.md` line. Server tests use the in-memory database.

## Out of Scope
- Repairing events whose items kept a stale `recipeType` after a switch made with plan 914's code (the event engine decides dish or preparation from the recipe itself, `isDish` in `event-plan.engine.ts`, so the stale field does not change their numbers; a data repair would be a separate stored-data change).
- The yield, portions and cooking-step handling of the switch (plan 914).
- The permanent-delete path's type rule (`permanentlyDeleteRecipe`).
- Any list other than recipes and dishes.

## Critical Questions
- Q: Which wins when the form says "preparation" but the record still holds prep rows? A: decided by Planner (recommended): the form — it is what the person pressed; the prep rows are kept as saved data, and the old fallback stays only for records with no `recipeType`.
- Q: Change `reloadFromStorage` for everybody or add an option? A: decided by Planner (recommended): an option (`force`), so the other callers keep their single-read behaviour and the cost stays where it is needed.
- Q: Repair already-converted events? A: decided by Planner (recommended): no — see Out of Scope.

## Execution Notes
- behaviour: the form's `recipeType` decides the type; the prep-rows rule is only the fallback for a record with no `recipeType`.
- behaviour: the forced reload awaits the pending load and then reads again (two reads at most), and does not empty the store while it waits.
- behaviour: the event update is business-scoped and touches only the `recipeType` of items with the converted `recipeId`, in every section.
- size: 6 files, no dictionary key.
- cause note: Caused-by 914 because the switch it built saves and converts but neither reloads reliably nor updates the events' real structure.
- evidence: `ng test --include=…kitchen-state.service.spec.ts` -> TOTAL: 25 SUCCESS; `--include=…base-entity-data.service.spec.ts` -> TOTAL: 12 SUCCESS
- evidence: `pnpm --dir server exec vitest run test/recipe-convert.test.js` -> 7 passed (7)
- evidence: all FOCUSED_TESTS client specs in one `ng test --include=…` run -> TOTAL: 1450 SUCCESS; `pnpm run build` -> output written
