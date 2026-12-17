# Plan 914 — Turning a preparation into a dish keeps its events, its portions and its cooking steps

Status: draft
Track: fix
Depends-on: 913
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-02 (findings F-057, F-002, F-016)

## Problem Statement

The small "הכנה / מנה" chip on a recipe turns a preparation into a dish (or back) by making a new record and sending the old
one to the bin. Everything that points at the old record then points at nothing.

- A saved event that uses the sauce shows a blank dish row, "עלות כוללת ₪0.00" and the badge "חלקי", with no word about it;
  the old address opens "המתכון לא נמצא". ([F-057](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-057.md), Blocker)
- The typed yield is lost: a preparation of "4 מנה" becomes a dish of 1 portion, and the dialog does not say so.
  ([F-002](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-002.md), Minor)
- The four cooking steps of an AI draft become four rows "1 ק"ג" in the dish's "רשימת הכנות (מיזאנפלאס)", and the cook view
  multiplies them ("4 ¼ ק"ג מחממים את השמנת עם הסוכר" at 17 portions).
  ([F-016](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-016.md), Minor)

Code today: `KitchenStateService.writeRecipe` (`src/app/core/services/kitchen-state.service.ts`) on a type change calls
`deleteRecipe(previous)` and then `addDish` / `addRecipe` without the old `_id`; `RecipeYieldManager.toggleType()`
(`src/app/core/utils/recipe-yield-manager.util.ts`) sets the dish portions to `lastDishPortions_() ?? 1`;
`onRecipeTypeChange` in `recipe-builder.page.ts` turns each step instruction into a prep row on the first switch to a dish,
and `buildRecipeFromForm` for a dish stores `steps: []`. The event engine already decides dish or preparation from the
recipe itself (`isDish` in `event-plan.engine.ts`), so an event keeps working as long as the record keeps its id.

## Goals & Success Criteria

Goal: switching a recipe between "הכנה" and "מנה" keeps the same record, so saved events, other recipes and the cook view keep
working, the typed portions survive, and the cooking steps never turn into "1 ק"ג" rows.

Done when:
- [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/recipe-convert.test.js`) passes. It reproduces F-057 on the in-memory test database: a preparation (5 ingredient rows) used by one saved event is converted with `PUT /api/v1/data/recipes/<id>/convert`; the same `_id` is now live in `dishes` and not live in `recipes`, the event item keeps its `recipeId` and its `recipeType` changes from `preparation` to `dish`, a second call answers 200 with `converted: false`, a master clone leaves a stub in `recipes` and does not come back on the next master sync, another business's event is not touched, and a staff member who may not delete the recipe gets 403 with nothing moved.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/kitchen-state.service.spec.ts --include=src/app/core/utils/recipe-yield-manager.util.spec.ts --include=src/app/pages/recipe-builder/recipe-builder.page.spec.ts --include=src/app/core/services/http-storage.adapter.spec.ts` passes. It covers: a type change calls the convert route, keeps the recipe `_id`, and calls neither `deleteRecipe` nor an add without the id; a preparation with yield "4 מנה" switched to a dish gives 4 portions (a preparation of 5,440 גרם gives 1); the F-016 text with four steps ("מחממים את השמנת עם הסוכר", "מוסיפים שוקולד", "מערבבים ביצים", "מצננים במקרר 4 שעות") switched to a dish leaves one empty prep row and no row named like a step, the saved dish keeps the four steps in `steps`, and switching back restores the four steps.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/recipe-builder/<id>` of a preparation that a saved event uses · press the chip "הכנה" (it turns "מנה"), "שמור מנה", then "אשר" · open that event: the sauce row still shows its name, "עלות כוללת" is not ₪0.00 and the badge "חלקי" is gone.
- [human] `/recipe-builder` · make a recipe with yield 4 מנה and four cooking steps, press the chip, then the chip again · the dish shows 4 portions, "רשימת הכנות" has one empty row (no "1 ק"ג" rows), and after the second press the four steps are back.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts pc-d01 (F-002; truth rows PC-D04-03, PC-D04-04, PC-D04-05) and pc-d03 (F-016; PC-D03 step 2) of the readiness folder. New check row F-057: Recipe book > a preparation used by a saved event > recipe builder, chip "הכנה" → "שמור מנה" → "אשר" > open the event after 10 s → expected the dish row shows the sauce name, "עלות כוללת" is not "₪0.00" and the badge "חלקי" is absent.

## Execution Mode
- Parallel: no — shares `server/routes/generic.js`, `http-storage.adapter.ts`, `async-storage.service.ts` and `kitchen-state.service.ts` with plan 913; run after it.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): nothing is migrated; a record moves between `recipes` and `dishes` only when a chef presses the chip and saves, and its `_id` does not change. Records converted by the old flow earlier stay as they are (the old preparation sits in the bin).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/generic.js
server/utils/recipe-convert.js
server/test/recipe-convert.test.js
server/breadcrumbs.md
src/app/core/services/http-storage.adapter.ts
src/app/core/services/http-storage.adapter.spec.ts
src/app/core/services/async-storage.service.ts
src/app/core/services/kitchen-state.service.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/utils/recipe-yield-manager.util.ts
src/app/core/utils/recipe-yield-manager.util.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
docs/brain/inventory.md
docs/brain/component-families.md
src/app/core/pipes/activity-value.pipe.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/add-supplier-flow.service.spec.ts
src/app/core/services/base-entity-data.service.spec.ts
src/app/core/services/booking-data.service.spec.ts
src/app/core/services/client-data.service.spec.ts
src/app/core/services/daily-prep.service.spec.ts
src/app/core/services/dish-sales-month-data.service.spec.ts
src/app/core/services/event-pipeline.service.spec.ts
src/app/core/services/event-template-data.service.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/front-desk-profile-data.service.spec.ts
src/app/core/services/invoice-data.service.spec.ts
src/app/core/services/knowledge-item-data.service.spec.ts
src/app/core/services/live.service.spec.ts
src/app/core/services/menu-design-data.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-dish-data.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-import-data.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/product-data.service.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/request-data.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/translation.service.spec.ts
src/app/core/services/trash.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
src/app/core/services/unlinked-ingredient-link.service.spec.ts
src/app/core/services/user-msg.service.spec.ts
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

- INV-1: preserves — the convert route reads and writes only inside `scopeFilter(req)` and asks `authorizeDelete` on the stored record and `create` on the target collection, the same permissions the old delete-then-add flow needed.
- INV-2: preserves — a user's copy of a shared item is detached from the master (own item) and leaves a stub in the old collection so master sync never clones it back; the master catalog is not written.
- INV-3: preserves — the event items' `recipeType` follows the move in the same server request; the client no longer deletes and adds in two calls.
- INV-4: preserves — the moved document already has the shape both collections share (`recipeSchema`); the follow-up save is validated as every save is.

## Reuse Check

- `server/utils/recipe-convert.js` (`convertRecipeKind`) — family: helpers — rung: 3 — why: a server helper beside `server/utils/delete-links.js` and the other utils; keeps the move out of the 1,577-line `generic.js`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — exception — why: no delete is added; the existing "שינוי למנה" confirmation at save is unchanged and the old record no longer goes to the bin
- ai-knows-now — exception — why: this plan makes no AI request; the AI draft is only an existing source of rows
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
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
- As a chef, I want to turn my sauce into a dish without breaking the events that use it, so that my event costs stay right.
- As a chef, I want the portions I typed to survive the switch, so that I do not have to retype them.
- As a cook, I want the cooking steps to stay steps, so that the cook view never tells me to heat 4¼ kg of a step.

## Functional Requirements

### Must Have (P0)
- [ ] `PUT /api/v1/data/:type/:id/convert` (`recipes` or `dishes`): moves the caller's live record to the other collection with the same `_id` and all its fields, in one request: insert into the target, `disposeDoc` on the source (a stub for a copy of a shared item, a delete otherwise), set `recipeType` on every item of the business's `menuEvents` that points at the id. A record already live in the target answers 200 `{ ok: true, converted: false }`; one found nowhere answers 404.
- [ ] `KitchenStateService.writeRecipe` on a type change calls the convert route, reloads the recipe and dish lists, then saves the form content with the normal update of the target collection; it no longer calls `deleteRecipe` or an add without the id.
- [ ] A preparation switched to a dish keeps its typed portions: yield unit `dish` or `portion` with an amount of 1 or more gives that many portions (rounded to a whole number, at least 1); any other yield unit gives 1.
- [ ] A step is never turned into a prep row: the first switch to a dish leaves one empty prep row; the steps are held in the form, saved on the dish as `steps`, loaded back when a dish with stored steps is opened, and restored on a switch back.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; the chip and its dialogs stay as they are.
- No new dictionary keys.
- `recipe-builder.page.ts` is a large page file: the builder keeps its net line count at or below today's (the removed step-to-row conversion pays for the new lines).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Write the server move that keeps a record's id when it changes between recipe and dish — `convertRecipeKind(db, existing, from, to, now)`: copy the document with the same `_id` into the target (a copy of a shared item becomes an own item: `_masterId` = its own `_id`, `_userModified: true`), `disposeDoc` on the source, `updateMany` on `menuEvents` of the business with `arrayFilters` so each item with that `recipeId` gets the new `recipeType` — `server/utils/recipe-convert.js`
- [x] A2: Add the convert route — `PUT /:type/:id/convert` placed before `PUT /:type/:id`; only `recipes` and `dishes` (400 otherwise); `authorizeDelete` on the stored record and `assertCan(req, res, 'create', { type: target })`; idempotent when the id is already live in the target; a duplicate-key error answers 409 — `server/routes/generic.js`
- [x] A3: Cover the move with the F-057 case — preparation with 5 rows used by one saved event; same id live in `dishes`, none live in `recipes`; event item keeps `recipeId`, `recipeType` becomes `dish`; second call 200 `converted: false`; master clone leaves a stub; other business untouched; staff refused with 403; the in-memory test database only — `server/test/recipe-convert.test.js`
- [x] A4: Let the browser call the convert route — `convertKind(entityType, id)` on the storage adapter and facade (`PUT .../convert`), with a spec for the URL and method — `src/app/core/services/http-storage.adapter.ts`, `src/app/core/services/http-storage.adapter.spec.ts`, `src/app/core/services/async-storage.service.ts`
- [x] A5: Make a type change in the state service convert instead of delete and add — in `writeRecipe` call `convertKind`, reload both lists, then `updateDish` / `updateRecipe` with the form content; keep the success message `recipe_type_changed_saved` and the version-history entry; spec with the id kept and no delete — `src/app/core/services/kitchen-state.service.ts`, `src/app/core/services/kitchen-state.service.spec.ts`
- [x] A6: Keep the typed portions when a preparation becomes a dish — in `toggleType()` with no cached dish portions read the first yield row: unit `dish` or `portion` and amount ≥ 1 gives `Math.max(1, Math.round(amount))`, else 1; spec with "4 מנה" and with 5,440 גרם — `src/app/core/utils/recipe-yield-manager.util.ts`, `src/app/core/utils/recipe-yield-manager.util.spec.ts`
- [x] A7: Stop turning cooking steps into "1 ק"ג" rows — in `onRecipeTypeChange` push one empty prep row on a first switch to a dish and keep `cachedSteps_`; in the page's `buildRecipeFromForm` give a dish `steps` from `cachedSteps_` (non-empty instructions, `order`, `laborTimeMinutes`, `cookingTimeSecs`); in `patchFormFromRecipe` fill `cachedSteps_` from a dish's stored `steps`; spec with the four steps of F-016 — `src/app/pages/recipe-builder/recipe-builder.page.ts`, `src/app/pages/recipe-builder/recipe-builder.page.spec.ts`
- [x] A8: Record the new helper — one line each in `server/breadcrumbs.md` (`utils/recipe-convert.js`), `docs/brain/inventory.md` and the `helpers` family of `docs/brain/component-families.md` — those three files

## Technical Considerations
- Dependencies: `disposeDoc` and `LIVE` from `server/jobs/purge-deleted.js`, `authorizeDelete` and `assertCan` in `generic.js`, `RecipeDataService` / `DishDataService` (`reloadFromStorage`), `RecipeYieldManager`.
- New files needed: `server/utils/recipe-convert.js`, `server/test/recipe-convert.test.js`.
- Model changes: none (the type of a record is the collection it lives in; event items keep their `recipeType` field).
- Backend / API: new `PUT /api/v1/data/:type/:id/convert`; no change to the existing routes.
- Auth and validation: the caller needs the right to delete the stored record and to create in the target; the id comes from the URL and is looked up inside the caller's business; the follow-up save is validated by the normal schema check.
- Security surface: none new beyond one scoped route; no secrets, no AI call.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (helpers family, docs lines), breadcrumbs for `server/`, log-query item.

## Out of Scope
- Re-pointing ids (not needed: the id stays).
- Showing the stored steps of a dish in the cook view (a dish's cook view still lists its prep rows; the steps are kept so switching back loses nothing).
- A named choice instead of the chip, and the chip's label (F-002 wording): the screen stays as it is.
- Records converted by the old flow before this plan (their old preparation stays in the bin).
- Making the AI draft arrive as a dish when the text says "4 מנות" (F-016 side note).

## Critical Questions
- Q: Keep the old record in the bin after a switch, as today? A: decided by Planner (recommended): no, the record is the same one, so nothing goes to the bin.
- Q: What happens to the steps when the chef saves as a dish? A: decided by Planner (recommended): they are stored on the dish and come back on a switch to "הכנה"; the dish screens do not show them.
- Q: What are the typed portions when the preparation's yield is in grams? A: decided by Planner (recommended): 1 portion, as today; only a yield counted in portions carries over.

## Execution Notes
- behaviour: the move is one server request that also updates the `recipeType` of the business's event items, instead of the screen deleting and adding.
- behaviour: a copy of a shared item that is switched becomes the business's own item (detached from the master), and the old collection keeps a stub so master sync does not clone it again.
- behaviour: the save is two calls (move, then the normal update); if the second fails, the record already lives in the new collection with its old content and a second save finishes it (the move is idempotent).
- behaviour: the bulk type change of the recipe book (`recipe-row-actions.service.ts`) goes through `saveRecipe`, so it gets the same fix with no change of its own.
- size: 8 source files plus 4 specs and the new server test; the page file stays at or below its line count.
- evidence: `pnpm --dir server exec vitest run test/recipe-convert.test.js` → exit 0, 7 passed; `pnpm run test:server` → exit 0.
- evidence: `pnpm exec ng test` (4 named specs) → exit 0, 57 of 57 SUCCESS; `pnpm run build`, `pnpm run lint` → exit 0.
- size: `recipe-builder.page.ts` 1388 → 1376 lines.
- inventory.md is generated; `node scripts/inventory.mjs` left it unchanged, so the helper line is in `component-families.md` and `server/breadcrumbs.md`.
- [human] items not run here (no app, no login).
