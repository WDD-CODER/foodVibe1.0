# Plan 913 — Deleting a product or supplier and bringing it back from the bin no longer breaks recipe and event costs

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-01 (findings F-068, F-141, F-142)

## Problem Statement

Three deletes break money without a word, and the bin cannot repair two of them.

- Deleting a product that recipes use: the screen strips the product's line out of every recipe and dish (a loop of
  one write per recipe, `cascadeRemoveIngredientForAll`), then deletes the product. Restoring it from the bin brings
  the product back but not its lines: 57 recipes and dishes (19 recipes + 38 dishes) keep a cost without the lemon and show
  no warning. A dearer product (meat, oil) would cut a dish cost by tens of percent and make margins look better than
  they are. ([F-068](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-068.md), Blocker)
- Deleting a supplier: the server pulls it out of every product's `sources`, so the product loses its price and every
  recipe, dish and event that uses it costs ₪0.00 (event margin 71.7% becomes 100.0%). Restoring the supplier gives the
  supplier back but not the price. ([F-141](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-141.md), Blocker)
- Deleting a client that events use (only the server allows it): the events keep a dead link and the client's history
  is gone for good. ([F-142](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-142.md), Minor)

Code today: `DELETE /api/v1/data/:type/:id` in `server/routes/generic.js` (refuses a product a live recipe uses with a 409,
so the client strips the lines first; for a supplier calls `unlinkSuppliersFromProducts`; clients have no check),
`PUT /api/v1/data/:type/:id/restore` (only unsets `deletedAt`), `onDeleteProduct` / `onBulkDeleteSelected` in
`inventory-product-list.component.ts`, `TrashService` in `src/app/core/services/trash.service.ts`.

## Goals & Success Criteria

Goal: a chef who deletes a product or supplier by mistake and restores it from the bin gets every recipe, dish and event
cost back exactly as it was, and the dialogs say beforehand what a delete does; a client that events use cannot be deleted.

Done when:
- [auto] `pnpm run build:schemas` then `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/delete-restore-links.test.js`, `server/test/generic.test.js`, `server/test/supplier-delete.test.js`, `server/test/soft-delete.test.js`) passes. The new file reproduces the findings' numbers on the in-memory test database: a lemon used by 19 recipes + 38 dishes (57) is deleted with `?removeFromRecipes=true` (0 lines left), restored from the bin (57 lines back, each at its old position, e.g. "טחינה ירוקה" 7 lines → 6 → 7); a supplier linked to one product at ₪10.00 is deleted (product `sources` empty) and restored (`sources` holds the ₪10.00 source again, a 2 kg recipe line still stores `calculatedCost` 20); deleting a client used by 3 events answers 409 `CLIENT_IN_USE` with `eventCount` 3 and the client stays live, also for `?permanent=true`; a delete without the flag still answers the existing 409 for a product in use.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/services/trash.service.spec.ts --include=src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts --include=src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts --include=src/app/core/services/http-storage.adapter.spec.ts --include=src/app/core/services/kitchen-state.service.spec.ts` passes (restore reloads recipes, dishes and products; the delete dialogs use the new texts and the red button reads "מחיקה"; the client refusal shows its message).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/list` · delete a product that recipes use (dialog: "חומר הגלם הזה בשימוש ב-N מתכונים/מנות. המחיקה תוציא אותו מכולם ועלות המתכונים תרד. בשחזור מהאשפה הוא יחזור לכולם. להמשיך?", red button "מחיקה") · open `/trash`, press "שחזר מהאשפה" (dialog says N lines come back) · a recipe that used it shows its old cost and the product is in it again.
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (check it on `/inventory/list` and on `/suppliers/list`).
- [human] `/suppliers/list` · delete a supplier that products use (dialog names the products and says the price and the recipe costs go with it) · `/trash` restore · the product page shows the supplier and the price again and the recipe cost is back.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts rs-d09 (F-068) and sb00-f141 (F-141) of the readiness folder. New check row F-142: Clients > a client with 3 events linked > the server delete (`DELETE /api/v1/data/clients/<id>` with the owner token, or "מחק לצמיתות" in `/trash` for a trashed client) → expected HTTP 409 `CLIENT_IN_USE` with `eventCount` 3, and in the app the message "ללקוח הזה יש 3 אירועים, אי אפשר למחוק אותו. מזגו אותו ללקוח אחר."

## Execution Mode
- Parallel: no — shares `server/routes/generic.js` with plan 914 (a different region) and `src/app/core/services/kitchen-state.service.ts` with plans 914 and 926; run in the order 913, 914, 926.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the new fields (`removedFromRecipes` on a product, `unlinkedFromProducts` on a supplier) are optional and are written only on a delete made after this plan merges. An item deleted earlier restores as it does today (nothing to put back). Nothing is migrated or backfilled.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/generic.js
server/utils/delete-links.js
server/test/delete-restore-links.test.js
server/test/generic.test.js
server/test/supplier-delete.test.js
server/test/soft-delete.test.js
server/breadcrumbs.md
shared/schemas/entities/product.schema.ts
shared/schemas/entities/supplier.schema.ts
src/app/core/services/http-storage.adapter.ts
src/app/core/services/http-storage.adapter.spec.ts
src/app/core/services/async-storage.service.ts
src/app/core/services/product-data.service.ts
src/app/core/services/kitchen-state.service.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/trash.service.ts
src/app/core/services/trash.service.spec.ts
src/app/pages/trash/trash.page.ts
src/app/pages/trash/trash.page.spec.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts
src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts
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
src/app/core/services/master-push.service.spec.ts
src/app/core/services/menu-design-data.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-dish-data.service.spec.ts
src/app/core/services/menu-export.service.spec.ts
src/app/core/services/menu-import-data.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/core/services/preparation-registry.service.spec.ts
src/app/core/services/product-import.service.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/request-data.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/services/station-registry.service.spec.ts
src/app/core/services/taxonomy-store.service.spec.ts
src/app/core/services/translation.service.spec.ts
src/app/core/services/unit-registry.service.spec.ts
src/app/core/services/unlinked-ingredient-link.service.spec.ts
src/app/core/services/user-msg.service.spec.ts
src/app/core/services/waste-export.service.spec.ts
src/app/pages/dashboard/dashboard.page.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and write stays inside `scopeFilter(req)`; the server checks that the caller may edit each recipe or dish it strips a line from (a staff member who may not edit one gets the same refusal as today and nothing is changed).
- INV-2: preserves — only the caller's own business documents are touched; the shared `__master__` catalog and the "delete for everyone" admin routes are not changed.
- INV-3: preserves — and removes a violation: the product cascade moves from a client loop of one write per recipe (`cascadeRemoveIngredientForAll`) to one server request; the supplier unlink and both restores also run in one request.
- INV-4: preserves — the two new optional fields are added to the Zod schemas in `shared/schemas`, so the server still validates every stored shape.

## Reuse Check

- `server/utils/delete-links.js` (`stripProductFromRecipes`, `restoreProductLines`, `unlinkSupplierRemembering`, `relinkSupplier`) — family: helpers — rung: 3 — why: extends the server helper set beside `unlinkSuppliersFromProducts` in `generic.js`; keeps the 1,577-line route file from growing further.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- confirm-destructive-action — applies — how: the product and supplier delete still go through `ConfirmModalService` (`src/app/core/services/confirm-modal.service.ts`); only the text and the button label change, and cancel still removes nothing.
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
- As a chef, I want a product I deleted by mistake to come back into every recipe it was in, so that my costs are the same as before.
- As a chef, I want a supplier I deleted by mistake to give its prices back to my products, so that no recipe or event costs ₪0.00.
- As an owner, I want the app to refuse to delete a client that events use, so that no event is left pointing at nobody.

## Functional Requirements

### Must Have (P0)
- [x] `DELETE /api/v1/data/products/:id?removeFromRecipes=true`: in one request the server finds the caller's live recipes and dishes that hold a line with `referenceId` = the product, writes the removed lines (collection, document id, index, whole line) on the product as `removedFromRecipes`, pulls the lines out of those documents (stamping `updatedAt`), then soft-deletes the product. Without the flag the existing 409 stays. More than 2,000 lines, or a recipe the caller may not edit: refused with nothing changed.
- [x] `PUT /api/v1/data/products/:id/restore` puts each remembered line back into its recipe or dish when that document is live and holds no line for this product yet (same `_id`, position clamped to the line count), then removes `removedFromRecipes`. The existing name-clash 409 is unchanged.
- [x] `DELETE /api/v1/data/suppliers/:id` writes `unlinkedFromProducts` on the supplier (product id + the whole source object, price included) before pulling the supplier from the caller's products; `PUT /api/v1/data/suppliers/:id/restore` pushes each source back into its product when that product is live and has no source for this supplier, then removes the field.
- [x] `DELETE /api/v1/data/clients/:id` (soft and `?permanent=true`) answers 409 `{ error: 'CLIENT_IN_USE', messageKey: 'client_in_use', eventCount }` while live `menuEvents` of the business point at the client; a merged client (events already moved) deletes as before.
- [x] The product list's single and bulk delete send the flag, then reload recipes and dishes; the loop in `cascadeRemoveIngredientForAll` is removed.
- [x] After a restore the trash reloads what changed (a product restore reloads recipes and dishes, a supplier restore reloads products); the restore dialog says how many lines come back when the item has any.

### Should Have (P1)
- [x] The delete dialogs say what the delete does and that restore undoes it; the red confirm button of the product and supplier delete reads "מחיקה" instead of "שמור".

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen is added or reframed; only dialog texts change on `/inventory/list`, `/suppliers/list` and `/trash`.
- New keys in `public/assets/data/dictionary.json` (append; the old keys stay, the code switches to the new ones):
  - `confirm_delete_product_in_use_restorable`: "חומר הגלם הזה בשימוש ב-{n} מתכונים/מנות. המחיקה תוציא אותו מכולם ועלות המתכונים תרד. בשחזור מהאשפה הוא יחזור לכולם. להמשיך?"
  - `confirm_bulk_delete_products_in_use_restorable`: "{inUse} מתוך {total} המוצרים שנבחרו בשימוש ב-{affected} מתכונים/מנות בסך הכל. המחיקה תוציא אותם מכולם ועלות המתכונים תרד. בשחזור מהאשפה הם יחזרו. להמשיך?"
  - `supplier_delete_in_use_restorable`: "הספק מקושר ל-{n} מוצרים. המחיקה תוריד ממוצרים אלה את הספק ואת המחיר שלו, ועלות המתכונים שלהם תרד. בשחזור מהאשפה הספק והמחירים יחזרו. להמשיך?"
  - `trash_confirm_restore_product_links`: "לשחזר פריט זה? הוא יחזור גם ל-{n} מתכונים/מנות שהוסר מהם."
  - `trash_confirm_restore_supplier_links`: "לשחזר פריט זה? הספק והמחיר שלו יחזרו ל-{n} מוצרים."
  - `client_in_use`: "ללקוח הזה יש {n} אירועים, אי אפשר למחוק אותו. מזגו אותו ללקוח אחר."
- The confirm button label uses the existing key `delete` ("מחיקה") through `saveLabel: 'delete'`.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the two optional "remembered links" fields to the product and supplier shapes — `removedFromRecipes` (max 2,000 entries: collection `recipes`|`dishes`, docId, index, the whole ingredient line via `ingredientSchema`) on the product, `unlinkedFromProducts` (max 500 entries: productId and the whole source object) on the supplier; export the source shape from the product file and reuse it — `shared/schemas/entities/product.schema.ts`, `shared/schemas/entities/supplier.schema.ts`
- [x] A2: Write the server helper that strips a product's lines out of recipes and dishes and remembers them — `stripProductFromRecipes(db, scope, productId, canEdit)` returns the entries or throws a refusal when over 2,000 or when `canEdit` says no; `restoreProductLines(db, scope, product)` puts them back (skip a trashed or missing document, skip a document that already has a line for the product, keep the line's `_id`, clamp the index) and returns `{ restored, skipped }` — `server/utils/delete-links.js`
- [x] A3: Write the server helper that remembers and returns a supplier's prices on its products — `unlinkSupplierRemembering(db, businessId, supplierId)` returns the entries it pulled; `relinkSupplier(db, businessId, supplier)` pushes each source back into a live product that has no source for the supplier — `server/utils/delete-links.js`
- [x] A4: Make the product delete strip and remember in one request when asked — in `DELETE /:type/:id` for `products` with `?removeFromRecipes=true` call `stripProductFromRecipes` (permission per document through `assertCan(req, res, 'edit', { type, doc })`), store `removedFromRecipes` in the same `$set` as the delete stamp; without the flag keep today's 409; `?permanent=true` drops the field with the document — `server/routes/generic.js`
- [x] A5: Make the supplier delete and the two restores remember and return links — in `DELETE /:type/:id` for `suppliers` store `unlinkedFromProducts` before unlinking; in `PUT /:type/:id/restore` for `products` call `restoreProductLines` and for `suppliers` call `relinkSupplier`, then `$unset` the field; the restore answer stays the restored document — `server/routes/generic.js`
- [x] A6: Refuse to delete a client that live events use — in `DELETE /:type/:id` for `clients`, count `menuEvents` of the business with that `clientId` and no `deletedAt`; more than 0 answers 409 `CLIENT_IN_USE` with `eventCount` and `messageKey: 'client_in_use'`; the merge route is untouched — `server/routes/generic.js`
- [x] A7: Cover the server work with a test file that uses the findings' numbers — lemon in 19 recipes + 38 dishes (57 lines), delete with the flag, restore, positions; supplier at ₪10.00 on one product, delete, restore; client with 3 events, 409 for soft and permanent delete; staff without edit right on one recipe is refused and nothing changes; the in-memory test database only — `server/test/delete-restore-links.test.js` (and one added case in `server/test/generic.test.js` for "no flag, still 409")
- [x] A8: Let the storage layer send the delete flag — `remove(entityType, id, opts?: { removeFromRecipes?: boolean })` appends `?removeFromRecipes=true`; `ProductDataService.deleteProduct(id, opts)` passes it — `src/app/core/services/http-storage.adapter.ts`, `src/app/core/services/async-storage.service.ts`, `src/app/core/services/product-data.service.ts`, spec `src/app/core/services/http-storage.adapter.spec.ts`
- [x] A9: Use the server cascade in the product list instead of looping writes — `KitchenStateService.deleteProduct(id, { removeFromRecipes })`; remove `cascadeRemoveIngredientForAll`; `onDeleteProduct` and `onBulkDeleteSelected` pass the flag when the product is used, show the new texts with `saveLabel: 'delete'`, and reload recipes and dishes (`reloadFromStorage` of `RecipeDataService` and `DishDataService`) once after the delete(s) — `src/app/core/services/kitchen-state.service.ts` (+ spec), `src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts` (+ spec)
- [x] A10: Say in the supplier delete dialog what follows and what restore does — switch `confirmDelete_` to `supplier_delete_in_use_restorable` with `saveLabel: 'delete'` — `src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts` (+ spec)
- [x] A11: Make the bin reload what a restore changed and say what comes back — `TrashItem.linkCount` from `removedFromRecipes` / `unlinkedFromProducts`; after a product restore reload recipes and dishes, after a supplier restore reload products (only lists that already loaded); `dispose` shows the 409 `client_in_use` message with `{n}` = `eventCount` the way `restore` already shows its refusal; the page picks `trash_confirm_restore_product_links` / `trash_confirm_restore_supplier_links` when `linkCount` > 0 — `src/app/core/services/trash.service.ts`, `src/app/pages/trash/trash.page.ts` (+ specs)
- [x] A12: Add the six dictionary keys and the folder records — keys named under UI/UX Notes; one line each in `server/breadcrumbs.md` (`utils/delete-links.js`), `docs/brain/inventory.md`, and the `helpers` family of `docs/brain/component-families.md` — `public/assets/data/dictionary.json`, docs files above

## Technical Considerations
- Dependencies: `generic.js` delete/restore routes, `unlinkSuppliersFromProducts` (kept for the bulk and master paths), `TrashService`, `KitchenStateService`.
- New files needed: `server/utils/delete-links.js`, `server/test/delete-restore-links.test.js`.
- Model changes: optional `removedFromRecipes` (product) and `unlinkedFromProducts` (supplier) in `shared/schemas`; `TrashItem.linkCount` on the client.
- Backend / API: `DELETE /data/products/:id` accepts `?removeFromRecipes=true`; restore of products and suppliers returns links; `DELETE /data/clients/:id` can answer 409 `CLIENT_IN_USE`.
- Auth and validation: the caller must pass `authorizeDelete` as today; stripping a line needs `edit` on that recipe (staff: only what they created); every write stays inside the caller's business.
- Security surface: none new (no new input beyond a boolean query flag; the stored snapshot is server-written and never taken from the request).
- Data / migration: none (see Execution Mode).
- Project checks: reuse (helpers family, docs lines), breadcrumbs for `server/`, dictionary keys named, log-query item.

## Out of Scope
- A warning banner on a recipe or event that lost a line (the restore repairs it, and the dialog now names the effect).
- Items deleted before this plan merges (nothing remembered: they restore as today).
- The "delete for everyone" admin routes, the bulk `DELETE /:type/bulk` (a hard delete that is not restorable) and the 30-day purge.
- Restoring a line into a recipe that is itself in the bin (skipped, counted in `skipped`).
- A recipe line pointing at a deleted product when the recipe was saved later (the line was already gone).
- The sign format of negative numbers (rule RM-05).

## Critical Questions
- Q: Does a restore put a line back into a recipe the chef has since edited? A: decided by Planner (recommended): yes, unless that recipe already holds a line for the product; the line goes to its old position (or the end).
- Q: Should the delete of a client with events ask "merge into another client instead"? A: decided by Planner (recommended): no, a plain refusal with the count; the merge dialog already exists and the message names it.
- Q: Should the app warn on a recipe or event whose cost dropped because of a delete? A: decided by Planner (recommended): no new banner; the dialog warns before, the restore repairs after.

## Execution Notes
- size: about 14 source files plus 5 specs, over the usual 8, because one cause spans server, schemas, storage, trash and two list screens; no spare plan number was given to split it. The server half (A1-A7) can be reviewed first.
- behaviour: a product delete with the flag removes the lines on the server in one request (INV-3) instead of the screen looping writes; the screen then reloads recipes and dishes.
- behaviour: the remembered lines are capped at 2,000 per product and 500 products per supplier; over the cap the delete is refused with the existing 409 text path (nobody has that many).
- behaviour: a restore skips a recipe that is in the bin or already holds a line for the product, and never fails because of it.
- behaviour: the red button of the product and supplier delete dialogs reads "מחיקה" (F-068 side note).
- behaviour: the client delete refusal counts live events only; quotes are not counted (they hang on events).
- behaviour: the "Proved later" row for F-142 is a server call plus the trash screen, because no screen deletes a client with events.
- seen, not fixed here: the card of an order already received is recomputed against live stock (PC-D13; not in this cause, see plan 925's notes) and the English key asked when adding a unit (F-058, plan 927).
- evidence: `pnpm run build:schemas` → 0; server vitest on delete-restore-links, generic, supplier-delete, soft-delete → 4 files, 69 passed; `pnpm exec ng test` on the five named specs → 65 of 65 SUCCESS; `pnpm run build` → 0; `pnpm run lint` → 0 errors; override, icons, native-select, plan-ledger, breadcrumbs, kit-manifest, kit-checks → ok; log-query → SKIP: no database configured.
- seen: server/routes/generic.js `PUT /:type/trash/restore-all` (products, suppliers) only unsets `deletedAt`: "restore all" does not put remembered recipe lines or supplier prices back (single restore does). Out of this plan's list.
- behaviour: the plain (not-in-use) supplier and product delete dialogs also use the "מחיקה" button label; reverse: drop `saveLabel` in those calls.
- not run here: the Done-when [human] items (UI) need a running app.
- round 2 (fresh builder, from base f3c8748e): re-applied the round-1 change, then reran every check after the last commit:
  - `pnpm run build:schemas` → 0; `pnpm run test:server` → 0, focused 42 files, 845 passed (includes delete-restore-links, generic); `npx vitest run` on delete-restore-links, generic, supplier-delete, soft-delete → 4 files, 69 passed.
  - `pnpm exec ng test` with the five named specs → 0, TOTAL: 65 SUCCESS.
  - `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors, 76 warnings).
  - `node scripts/log-query.mjs --since=plan-start --level=error` → 0, "SKIP: no database configured".
  - FOCUSED_TESTS: 119 Karma spec files run one at a time → all exit 0 (menu-portions.service.spec failed once because the disk was full and the cache was cleared mid-run (ENOENT in .angular/cache); reran → 9 SUCCESS); the 10 extra server files → 317 passed; the 4 scripts/test files → 0. The 5 Playwright files in the list (`e2e/**`) are not Karma specs.
  - kit-manifest, scope-check (worktree copy: SCOPE ok), kit-checks, override, icons, native-select, plan-ledger, breadcrumbs, ci-scope-check → 0.
- A12: `docs/brain/inventory.md` is generated by `node scripts/inventory.mjs` ("do not edit"); the `helpers` line in `docs/brain/component-families.md` is the source, so it was not edited by hand.
