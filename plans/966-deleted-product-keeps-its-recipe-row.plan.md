# Plan 966 — A deleted product stays in its recipes as a named row without a price, with a button to bring it back from the bin

Status: draft
Track: fix
Depends-on: 913
Caused-by: unknown
Snapshot: 9666f878
Source: run-4 validation 2026-12-18, FINAL/cards-run4-results.md (new rule "Trash rule (a)" and "(b)"; diagnosis B 5a)

## Problem Statement

Plan 913 made a product delete (`DELETE /api/v1/data/products/:id?removeFromRecipes=true`) strip the product's line out
of every recipe and dish (`stripProductFromRecipes` in `server/utils/delete-links.js`) and remember the lines on the
product (`removedFromRecipes`) so that a restore from the bin (`PUT /api/v1/data/products/:id/restore`) puts them back.
Between the delete and the restore the recipe silently has no trace of the ingredient: its cost drops and nobody sees
why.

The Human's rule, in their words: "if a produce is removed and it existed in other dishes/recipes it won't vanish away
from the recipe without a trace; instead we leave in the recipe the row of the produce with the name it had and no
price (because it doesn't exist anymore) but with the amount and name so the recipe isn't broken, just as we do when a
user adds a recipe with AI and there is an ingredient not linked" and "if this produce is still in trash allow a quick
button in that broken ingredient row to restore it straight from the recipe page." (card results: Trash rule (a) and
(b); [cards-run4-results.md](C:\Users\danwe\Documents\foodvibe-readiness\FINAL\cards-run4-results.md).)

An unlinked row already exists in the recipe builder: a line with a name and no `referenceId` (an ingredient the AI
import could not match) shows the `unlinked-row` style and a red "לא מוכן" chip
(`recipe-ingredients-table.component.html`, `isUnlinkedRow`), costs nothing, and marks the recipe's cost partial
(`RecipeCostService`, `partial` / `missing`).

## Goals & Success Criteria

Goal: deleting a product that recipes use leaves every recipe and dish with a row for it — same name, same amount and unit,
no price, drawn like an unlinked ingredient — and while the product is still in the bin that row has a "שחזר מהאשפה"
button that brings the product back from the recipe page and links the row again.

Done when:
- [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/delete-restore-links.test.js`, `server/test/generic.test.js`) passes. The updated `server/test/delete-restore-links.test.js` reproduces plan 913's numbers on the in-memory test database: a lemon used by 19 recipes + 38 dishes (57 lines) deleted with `?removeFromRecipes=true` leaves all 57 lines in place (each recipe's line count unchanged, e.g. "טחינה ירוקה" stays at 7 lines), every one of them with no `referenceId`, `nameSnapshot` "לימון" (the product's name), the same `amount` and `unit`, `calculatedCost` 0 and `removedProductId` = the lemon's id; the product holds `removedFromRecipes` of 57 entries; restoring the lemon links the 57 lines again (`referenceId`, `type: 'product'`, `supplierId` and the old `calculatedCost` back) and a line whose amount the chef changed in between keeps the new amount; a line the chef deleted by hand in between stays gone; a line the chef linked to another product in between is not touched; a recipe in the bin is skipped; a staff member who may not edit one recipe is refused and nothing changes; a delete without the flag still answers 409.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts --include=src/app/pages/recipe-builder/services/recipe-form.service.spec.ts --include=src/app/core/services/trash.service.spec.ts --include=src/app/pages/trash/trash.page.spec.ts --include=src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts` passes. New cases: a stored line without `referenceId` that carries `removedProductId` loads into the form with its name and amount and keeps `removedProductId` when the recipe is saved again; a plain unlinked line (AI import) has no `removedProductId` and shows no restore button; the row of a removed product whose id is in the bin shows `[data-testid="rb-row-restore"]` reading "שחזר מהאשפה", a row whose product is no longer in the bin shows only the existing "לא מוכן" chip; pressing the button calls `TrashService.restore('products', id)` and then the row has the product's `referenceId` again, no button, and a cost; a refused restore (name taken) leaves the row as it was; the delete dialog texts are the new "kept" texts.
- [auto] `pnpm run build` passes.
- [auto] `pnpm run lint` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [auto] `node scripts/product-defaults.mjs list` lists `deleted-product-keeps-recipe-row` with status `on`.
- [human] Recipe builder (`/recipe-builder`, open a recipe that uses the product "לימון") in one tab; `/inventory/list` in another · delete "לימון" (the dialog says the recipes keep a row without a price) · reload the recipe · the row of "לימון" is still there with its name and amount, no price, drawn like an unlinked ingredient, with a "שחזר מהאשפה" button, and the recipe shows the partial-cost sign.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (check it on `/inventory/list`, with a product that recipes use)
- [human] The same recipe · press "שחזר מהאשפה" on that row · the row becomes the normal "לימון" row with its price and the recipe cost is back as before the delete; open the `/trash` page: "לימון" is no longer there.
- [human] `/trash` · delete "לימון" again, then "מחק לצמיתות" in the bin, reload the recipe · the row is still there with name and amount but has no restore button (only the usual unlinked chip).

Re-checked by: the Human's cards for the trash rule (re-sent after the run).

## Execution Mode
- Parallel: no — shares `server/routes/generic.js`, `server/utils/delete-links.js`, `src/app/core/services/trash.service.ts`, `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts` and their specs with plan 913 (already merged on the run branch); other plans of this batch (964, 965, 967, 968) share no file.
- Concurrent plans: 964, 965, 967, 968.
- Isolated DB: no
- No stored-data change (not a hold): the new line field `removedProductId` is optional and written only by a delete made after this plan merges; nothing is migrated or backfilled. A product deleted before this plan merges (lines already stripped, remembered in `removedFromRecipes`) restores as today: the lines come back by position when their recipe holds no line for the product (the old path is kept for such an entry).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
_shared/product-defaults.md
_shared/debt-baseline.json
shared/schemas/entities/common.schema.ts
server/utils/delete-links.js
server/routes/generic.js
server/test/delete-restore-links.test.js
server/test/generic.test.js
src/app/core/services/trash.service.ts
src/app/core/services/trash.service.spec.ts
src/app/pages/trash/trash.page.ts
src/app/pages/trash/trash.page.spec.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
src/app/pages/recipe-builder/services/recipe-form.service.ts
src/app/pages/recipe-builder/services/recipe-form.service.spec.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.html
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss
src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts
docs/workflow-kit/manifest.json
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and write stays inside `scopeFilter(req)`; the unlink still checks `assertCan(req, res, 'edit', { type, doc })` per recipe or dish, so a staff member who may not edit one gets the same refusal and nothing changes; the restore route still goes through `authorizeDelete`, and the recipe page offers the button only to whoever the product list's delete button is offered to.
- INV-2: preserves — only the caller's own business documents are touched; the shared `__master__` catalog and the "delete for everyone" admin routes (`deleteProductFromMaster`, `purgeProductIngredientEverywhere`) are not changed.
- INV-3: preserves — the unlink and the relink each run on the server in one request; the client never loops one write per recipe.
- INV-4: preserves — the one new optional line field `removedProductId` is added to `ingredientSchema` in `shared/schemas`, so the server still validates every stored recipe and dish against the same schema.

## Reuse Check

- Restore button on the unlinked row — family: chip — rung: 2 — why: the row's existing `c-chip c-chip--tag c-chip--sm` chip markup with the already registered `undo-2` icon, the existing key `trash_recover` ("שחזר מהאשפה") and the existing `TrashService.restore`; no new component or class — uses: .c-chip, .c-chip--tag, .c-chip--sm, .c-chip--teal, --space-1
- `unlinkProductFromRecipes` and `relinkProductLines` (replace `stripProductFromRecipes` and `restoreProductLines` in `server/utils/delete-links.js`) — family: helpers — rung: 3 — why: the same server helper file plan 913 made, same call sites; renamed because they no longer strip — uses: none (server code, no template)
- `TrashService.productIdsInTrash()` — family: entity-data-service — rung: 3 — why: one small read method on the existing trash service (a single `storage.trash('products')` call) so a recipe page does not load nine trash lists — uses: none (service method, no template)

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: src/app/core/services/confirm-modal.service.ts (the shared confirm modal); the product delete dialogs keep it and only their text changes
- hints-in-tooltips — exception — why: the new hint sits on a row button through the shared tooltip, not in a dialog, and no explanation text is added to a modal
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`. This plan is verified against the run
branch `orch/readiness-fixes-4` (plan 913 merged there, not on main): it depends on 913 being merged first.

## User Stories
- As a chef, I want a deleted ingredient to stay in my recipes with its name and amount so that I see what the recipe needs and the recipe is not silently cheaper.
- As a chef, I want a restore button on that row while the product is still in the bin so that I fix a mistaken delete without leaving the recipe.

## Functional Requirements

### Must Have (P0)
- [ ] Product delete with `?removeFromRecipes=true`: for every live recipe and dish of the business that holds a line for the product, the server keeps the line but unlinks it: removes `referenceId`, `type` and the line's `supplierId`, sets `calculatedCost` 0, sets `nameSnapshot` to the line's own snapshot or else the product's name, keeps `_id`, `amount`, `unit`, `note`, and sets `removedProductId` to the product's id. The whole old lines are still remembered on the product (`removedFromRecipes`, unchanged shape and 2,000 cap) and the permission check per document is unchanged.
- [ ] Product restore: for each remembered entry whose recipe or dish is live and still holds a line with that `_id`, no `referenceId` and `removedProductId` = this product, the server links the line again (`referenceId`, `type`, `supplierId`, and the remembered `calculatedCost`), keeping the chef's current amount, unit and note; then removes `removedProductId` from it. A line the chef deleted, re-linked to another product or whose recipe is in the bin is skipped. An entry of the old shape (lines stripped before this plan) is put back by position when its document has no line for the product, as today.
- [ ] A stored line with a name and no `referenceId` loads into the recipe form as an unlinked row and keeps `removedProductId` through a save.
- [ ] The row of a removed product whose id is still in the bin shows a "שחזר מהאשפה" button (`data-testid="rb-row-restore"`) next to its name; pressing it restores the product (`TrashService.restore('products', id)`) and links that row (and the other rows of the same product in the open recipe) again without leaving the page.
- [ ] A row whose product is no longer in the bin (emptied, or purged after 30 days) is an ordinary unlinked row: no button, the existing "לא מוכן" chip.
- [ ] The two product delete dialogs say the rows stay without a price and that a restore links them again.

### Should Have (P1)
- [ ] The trash page's restore dialog for a product says how many rows are linked again ("הוא יחובר מחדש ל-{n} מתכונים/מנות").
- [ ] The row's tooltip says the product was deleted (`ingredient_removed_hint`).

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; a button appears on an existing row of the recipe builder, and two dialog texts change.
- The removed row is the existing unlinked row (`unlinked-row` class, name shown from `nameSnapshot`, amount and unit editable, cost 0, the partial-cost sign of the recipe). The "שחזר מהאשפה" button replaces the red "לא מוכן" chip on that row while the product is in the bin; it is a `c-chip c-chip--tag c-chip--sm c-chip--teal` with the `undo-2` icon; its label uses the existing key `trash_recover`.
- New keys in `public/assets/data/dictionary.json` (append; the old keys stay, the code switches to the new ones):
  - `confirm_delete_product_in_use_kept`: "חומר הגלם הזה בשימוש ב-{n} מתכונים/מנות. אחרי המחיקה השורה שלו תישאר בהם בלי מחיר, עם השם והכמות. בשחזור מהאשפה היא תתחבר מחדש. להמשיך?"
  - `confirm_bulk_delete_products_in_use_kept`: "{inUse} מתוך {total} המוצרים שנבחרו בשימוש ב-{affected} מתכונים/מנות בסך הכל. אחרי המחיקה השורות שלהם יישארו בלי מחיר, עם השם והכמות. בשחזור מהאשפה הן יתחברו מחדש. להמשיך?"
  - `trash_confirm_restore_product_kept`: "לשחזר פריט זה? הוא יחובר מחדש ל-{n} מתכונים/מנות שבהם נשארה שורה שלו."
  - `ingredient_removed_hint`: "המוצר נמחק, השורה נשארה בלי מחיר. אפשר לשחזר אותו מהאשפה."
- The button sits on the logical end side of the name; logical CSS only; keyboard: it is a real `button`, Enter and Space press it.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Record the Human's rule as a product default so every later plan keeps it — run exactly `node scripts/product-defaults.mjs add --id deleted-product-keeps-recipe-row --rule "A product moved to the trash never vanishes from the recipes and dishes that use it: its row keeps the name and amount, has no price, looks like an unlinked ingredient, and offers a restore button while the product is in the trash" --trigger destructive-action --how "server/utils/delete-links.js unlinks instead of strips, and the recipe ingredients table (src/app/pages/recipe-builder/components/recipe-ingredients-table/) draws the removed product's row as an unlinked row with a restore button" --card "Recipe builder · delete a product a recipe uses, open the recipe · its row is still there with name and amount, no price, and a restore button"` and keep what it writes — `_shared/product-defaults.md`, `_shared/debt-baseline.json` (the baseline file the script writes, `paths.debtBaseline` in `kit.config.json`)
- [x] A2: Let a recipe line remember which deleted product it was — add optional `removedProductId: z.string().optional()` to `ingredientSchema` (the strict object, so the server accepts it on save); run `pnpm run build:schemas` — `shared/schemas/entities/common.schema.ts`
- [x] A3: Make the delete keep and unlink each line instead of stripping it — rename `stripProductFromRecipes` to `unlinkProductFromRecipes(db, scope, product, canEdit)`: same document search, same permission and 2,000-line refusals, then per document rewrite only the matching lines as described under Functional Requirements (keep array length and order), stamp `updatedAt`, and still return the remembered entries `{ collection, docId, index, line }` with the whole old line — `server/utils/delete-links.js`
- [x] A4: Make the restore link the lines again — rename `restoreProductLines` to `relinkProductLines(db, scope, product)`: per remembered entry find the line by `_id` with `removedProductId` = the product and no `referenceId`, set `referenceId`, `type`, `supplierId` and `calculatedCost` from the remembered line, `$unset` `removedProductId`; skip as listed under Functional Requirements; keep the old by-position put-back for an entry whose document holds no line with that `_id` and no line for the product; return `{ restored, skipped }` — `server/utils/delete-links.js`
- [x] A5: Call the renamed helpers from the delete and restore routes — pass the whole `existing` product to `unlinkProductFromRecipes`, call `relinkProductLines` in `PUT /:type/:id/restore`; the 409 without the flag, `?permanent=true` and the other types stay as they are — `server/routes/generic.js`
- [x] A6: Update the server tests to the new behaviour with plan 913's numbers — the cases listed under Done-when, on the in-memory test database only (never the shared local database `foodvibe`); change the existing "strips 57 lines" case to "keeps 57 lines unlinked" — `server/test/delete-restore-links.test.js`, `server/test/generic.test.js`
- [x] A7: Carry the removed-product mark through the recipe form — add a `removedProductId` control to `createIngredientGroup`, fill it when a stored line loads (also for a line with no `referenceId`), write it back in `buildRecipeFromForm` only for a line with no `referenceId`; spec: load, save, plain unlinked line has none — `src/app/pages/recipe-builder/services/recipe-form.service.ts`, `src/app/pages/recipe-builder/services/recipe-form.service.spec.ts`
- [x] A8: Let the app ask which deleted products are still in the bin — `TrashService.productIdsInTrash(): Promise<ReadonlySet<string>>` reads only `storage.trash('products')`; spec — `src/app/core/services/trash.service.ts`, `src/app/core/services/trash.service.spec.ts`
- [x] A9: Show the restore button on the removed product's row and relink the row after a restore — in the ingredients table, load `productIdsInTrash()` once when the form holds a row with `removedProductId` (and again after a restore), `isRemovedRow(group)` = unlinked row whose `removedProductId` is in that set and the user may delete products (the same `PermissionService` check the product list uses); in the template put the teal `undo-2` chip `rb-row-restore` before the "לא מוכן" chip for such a row, with `ingredient_removed_hint` as its tooltip; `onRestoreRow(group)` calls `TrashService.restore('products', id)`, then re-reads the product from `KitchenStateService` (reload the products list when it has loaded) and patches every row with that `removedProductId` the way `onUnlinkedBadgeClick` links an existing product (`referenceId`, `item_type`, `nameHebrew`, `nameSnapshot`, cost recomputed, `removedProductId` cleared); on a refusal change nothing — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.ts`, `.html`, `.scss`, `.spec.ts`
- [x] A10: Say in the two delete dialogs and in the trash restore dialog what now happens — switch to `confirm_delete_product_in_use_kept`, `confirm_bulk_delete_products_in_use_kept` (product list) and `trash_confirm_restore_product_kept` (trash page); the old keys stay in the dictionary — `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts` (+ spec), `src/app/pages/trash/trash.page.ts` (+ spec)
- [x] A11: Add the four dictionary keys named under UI/UX Notes — `public/assets/data/dictionary.json`

## Technical Considerations
- Dependencies: plan 913 (merged on the run branch only), `generic.js` delete and restore routes, `TrashService`, `KitchenStateService`, `RecipeFormService`, the recipe ingredients table.
- New files needed: none (every change is in an existing file).
- Model changes: optional `removedProductId` on the shared ingredient line (recipes and dishes); `ReadonlySet` method on `TrashService`.
- Backend / API: `DELETE /api/v1/data/products/:id?removeFromRecipes=true` keeps and unlinks lines instead of removing them (the query flag keeps its name so the client and the storage adapter do not change); `PUT /api/v1/data/products/:id/restore` links them again.
- Auth and validation: unchanged — `assertCan(..., 'edit', …)` per recipe on delete, `authorizeDelete` on restore; the new field is validated by the Zod schema and is server-written on delete.
- Security surface: none new (no new input; `removedProductId` is an id of the same business, checked on restore by `_id` and `businessId` scope).
- Data / migration: none (see Execution Mode).
- Costing: an unlinked line costs ₪0 and marks the recipe cost partial (existing `RecipeCostService` behaviour, as for an AI-import row); events and menu dishes read recipe costs live, so they drop and show their partial sign until the restore; closed events keep their frozen plan. Stock variance, shopping lists and orders skip a line with no `referenceId`, as they do for any unlinked row.
- Project checks: reuse (rows above, family ids from `docs/brain/component-families.md`), dictionary keys named, log-query item present, no new file so no `breadcrumbs.md`, the `_shared/` and `docs/` file the default script writes is in scope.

## Out of Scope
- The admin "delete for everyone" path (`masterPush.purgeProductIngredientEverywhere`), the bulk hard delete and the 30-day purge — unchanged.
- "Restore all" in the bin (`PUT /:type/trash/restore-all` only unsets `deletedAt`; it does not relink lines — seen in plan 913's notes, left as it is).
- A banner on events whose cost dropped (the partial-cost sign and the row itself say it).
- Relinking a row to a different product from the removed-row button (the existing "לא מוכן" search does that).
- Renaming the `removeFromRecipes` query flag and the client option (the name is now a little off; renaming touches the storage adapter and its callers).

## Critical Questions
- Q: Where does a deleted product's row keep its identity? A: decided by Planner (recommended): on the line itself — the line keeps `_id`, name snapshot, amount, unit and note, and gets `removedProductId`; the product keeps `removedFromRecipes` (as in 913) so the restore knows the old link, supplier and cost.
- Q: What if the chef edited the row after the delete? A: decided by Planner (recommended): the restore keeps the chef's current amount, unit and note and only puts back the link, supplier and cost; a row the chef deleted or linked elsewhere is not touched.
- Q: Who sees the button? A: decided by Planner (recommended): only a user who may delete products (the owner; staff only what they created), the same check as the product list's delete button, because the restore is that permission on the server.
- Q: Does the button show for a product that left the bin? A: decided by Planner (recommended): no, the row is then a plain unlinked row (Human: "if this produce is still in trash").
- Q: Is this a product default? A: decided by Planner (recommended): yes — recorded as `deleted-product-keeps-recipe-row` by the Human's word in chat (2026-12-18); sub-task A1 writes it with the script.

## Execution Notes
- built 2026-12-19: A1–A11 done.
- evidence: `vitest run test/delete-restore-links.test.js` -> 11 passed; `test/generic.test.js` -> 36 passed; the other 51 server files the focused list names -> no failure; `node --test scripts/test/invariants.test.mjs` -> 17 pass.
- evidence: `ng test` with the 5 specs of Done-when -> TOTAL: 118 SUCCESS; the other 14 focused specs -> TOTAL: 166 SUCCESS; `pnpm run build` -> built; `pnpm run lint` left to the gate.
- A1: the script wrote `_shared/product-defaults.md`; `_shared/debt-baseline.json` did not change.
- A6: `server/test/generic.test.js` needed no change.
- The remembered entry gained `kept: true`: without it a line the chef deleted could not be told from a line stripped before this plan, and the by-position put-back would bring it back.
- `removedProductId` is typed where it is read; `src/app/core/models/ingredient.model.ts` is outside the scope and was not changed.
- `productIdsInTrash` takes an optional filter, so the delete permission is checked on the trashed document (staff: only what they created).
- The restore chip takes the place of the "לא מוכן" chip (UI/UX Notes).
- size: 19 files in scope (server 4, schema 1, client 12 incl. specs, plus the two default files) and the dictionary hotspot, over the usual 8, because one rule spans server, schema, trash and the recipe builder; no spare plan number was given to split it. The server half (A2–A6) can be reviewed first.
- behaviour: the delete keeps the line's position, so a recipe's line count does not change on delete (the old strip path changed it).
- behaviour: the old by-position put-back stays only for an entry whose line cannot be found by `_id` and whose document has no line for the product (a product deleted by plan 913's behaviour before this plan merges).
- behaviour: the line's `supplierId` is dropped on unlink (it is an owner-only money field naming a supplier price of a product that is gone) and comes back from the remembered line on restore.
- behaviour: the restore keeps the chef's current amount, unit and note.
- behaviour: after a restore on the recipe page every row of the same `removedProductId` in the open recipe links again, not only the pressed one.
- behaviour: the button is hidden for a user without the delete permission; they see the normal unlinked chip.
- default proposal for the Planner to record (Human's word, 2026-12-18): `deleted-product-keeps-recipe-row` — trigger `destructive-action`, check `card`; A1 runs the command; the Planner confirms the `on` status line and the `_shared/debt-baseline.json` result when the plan is saved (the contract cannot be written on main by a builder run, so this plan carries it).
- seen, not fixed here: the delete dialogs and `masterPush.purgeProductIngredientEverywhere` for "delete for everyone" still strip lines everywhere; a product that is also a master product follows that admin path.
- blocked: `kit-checks.mjs --base origin/orch/readiness-fixes-4` -> exit 1, 3 findings, all in files outside the scope: `docs/brain/inventory.md` is stale (the new default adds a line; `node scripts/inventory.mjs` rewrites it) and `docs/brain/component-families.md` needs `unlinkProductFromRecipes` / `relinkProductLines` under `### helpers` (its plan-913 line still names the old two) and `TrashService.productIdsInTrash` under `### entity-data-service`. Needs `approved: docs/brain/component-families.md, docs/brain/inventory.md`.
- resumed 2026-12-19 (answer 966-1, advisor): both files are in scope; `component-families.md` names the renamed and new helpers, and `node scripts/inventory.mjs` -> `INVENTORY: written docs/brain/inventory.md`.
- seen, not fixed here: `server/breadcrumbs.md:31` still names `stripProductFromRecipes` / `restoreProductLines` (outside the scope).
