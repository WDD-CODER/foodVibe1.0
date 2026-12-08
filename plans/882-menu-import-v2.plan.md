# Plan 882 — Menu import matches the user's own recipes, keeps the menu until done, and marks fixed drafts

Status: draft
Depends-on: 885
Snapshot: d52b2a5a

## Problem Statement

Plan 841 reads a menu photo into a list of dishes and drafts a recipe per dish. The Human's card feedback (⑯–⑱, 2026-12-06) found four gaps, and triage found one bug:

> It should first look for matches in the user's own recipes/dishes (similar names, by our similarity percentage), suggest them, or create new. Exact name already says "already exists" — also catch close names.
> Draft with missing items → press the missing item → goes to the recipe to fix (correct) → on back/save it must return to the exact same place. Today going back to import-by-menu shows an empty page and the menu must be uploaded again. Keep the uploaded menu until fully done; back and forth without losing it.
> Since it is saved, do not ask "save changes before leaving" there.

1. **Matching is exact-name only.** `findExistingRecipe` in `menu-import.util.ts` compares trimmed names; «חומוס» against «חומוס ביתי» gets no hint, and nothing is offered to pick.
2. **The page forgets everything.** Rows, drafts and the uploaded menu live only in component signals (`rows_`, `file_`). Leaving the page and coming back opens it empty.
3. **The builder does not send the user back.** `onOpenBuilder` calls `router_.navigate(['/recipe-builder'])` with no `returnUrl`; the builder's `backRoute_()` only knows `fromMenu`, so save and back both land on `/recipe-book`.
4. **A leave question appears on a page that is saved.** The route has `canDeactivate: [pendingChangesGuard]` and `hasRealChanges()` is true while a draft is `ready`.
5. **Bug — «נשלח לבונה» after cancelling.** `onOpenBuilder` sets the row to `sent` before `navigate` resolves, and nothing persists. A row whose navigation was refused or whose builder was left without saving still reads «נשלח לבונה».
6. **A fixed draft looks the same as an untouched one**, so the user cannot tell which drafts they already corrected.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts --watch=false` passes, with cases: an identical name → score 1 and «כבר בספר המתכונים»; «חומוס» against recipes «חומוס ביתי», «חומוס חם», «סלט חומוס», «שקשוקה» → the three hummus names in score order and not «שקשוקה»; no similar name → an empty list; the list is at most 3 and covers recipes and dishes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts --watch=false` passes, with cases: a read row shows up to 3 matches with a % and «ליצור חדש»; choosing a match links the row and it cannot be drafted; `hasRealChanges()` is false with a ready draft; opening the builder keeps the row `ready` when the navigation resolves false (no «נשלח לבונה»); a row restored from a saved import is the same row (same name, draft, selection); returning with `?row=<id>&saved=<recipeId>` marks that row saved and shows «תוקן ✓».
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/menu-import-data.service.spec.ts --watch=false` passes (saves the import, loads the open one, keeps the browser copy and prefers the newer of browser and server).
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/recipe-builder.page.spec.ts --watch=false` passes, with cases: save with a safe `returnUrl` goes there with `saved=<id>` and the `row` value; back with a `returnUrl` goes there with no `saved`; an outside `returnUrl` is ignored.
- [ ] [auto] `pnpm run test:server` passes, including `server/test/menu-import-schema.test.js` (new; a 3-row import validates, an unknown state is refused), `server/test/cross-business.test.js` (another business sees no import) and `server/test/seed-pilot-demo.test.js` (the demo import is valid; a second seed inserts 0).
- [ ] [auto] `pnpm run test:ci` passes.
- [ ] [ui] `e2e/ui/882-1.spec.ts` on a seeded slot: open `/recipe-book/import` as the demo owner and see the saved import with 3 rows (one «כבר בספר המתכונים», one with 3 matches with %, one new); leave to `/recipe-book` and return and see the same 3 rows; no leave question appears.
- [ ] [human] Upload a real menu photo, open a draft with missing ingredients in the builder, cancel and see the row unchanged; open it again, fix and save, and see yourself back on the same row with «תוקן ✓»; press «קובץ המקור» and see the photo.

## Execution Mode
- Parallel: no — touches the menu-import page, the recipe builder's return, one new collection and the AI menu route.
- Concurrent plans: 881, 885 (same run pilot-fix2). none known.
- Isolated DB: no.

## Read-Write Scope

server/test/collections.test.js
server/test/business-data.test.js
```scope
src/app/pages/recipe-book/components/menu-import/**
src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts
src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
src/app/core/services/menu-import-data.service.ts
src/app/core/services/menu-import-data.service.spec.ts
src/app/core/models/menu-import.model.ts
src/app/core/services/breadcrumbs.md
src/app/core/models/breadcrumbs.md
src/app/pages/breadcrumbs.md
shared/schemas/entities/menu-import.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/constants/all-user-entity-types.js
server/breadcrumbs.md
server/scripts/lib/demo-pilot-data.js
server/scripts/seed-pilot-demo.js
server/test/menu-import-schema.test.js
server/test/cross-business.test.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
public/assets/data/dictionary.json
e2e/ui/882-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/882-menu-import-v2.plan.md
server/test/admin-business.test.js
server/test/business-data.test.js
server/test/collections.test.js
server/test/generic-lineage.test.js
server/test/menu-design-schema.test.js
server/test/migration-0006-business-tenant.test.js
server/test/restaurant-registry.test.js
docs/workflow-kit/manifest.json
server/routes/generic.js
```

## Read Scope
- `src/app/core/utils/recipe-match.util.ts` (`scoreDishName`, `normalizeHebrew`), `src/app/core/services/return-to.service.ts`, `src/app/core/services/base-entity-data.service.ts`, `src/app/core/utils/downscale-image.util.ts`, `server/services/file-store.js`, `src/app/app.routes.ts` (the import route's guard).
- The Human's words are quoted above (`feedback-2026-12-06-cards.md`, ⑯–⑱).

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new `menuImports` collection goes through `server/routes/generic.js` and `*-data.service.ts` (the one addition to `generic.js` narrows what a write may store: `sourceFileId`, ask 882-1); every import belongs to one business and reads and writes follow the existing owner/staff rules; the stored menu file is read only through `server/routes/files.js` (a member of the file's business).
- INV-2: preserves — every import carries the business id and is read through `scopeFilter`; the collection is not cloneable, so a new business gets none.
- INV-4: preserves — a new Zod schema (`menu-import.schema.ts`) in `shared/schemas/entities/` registered in `SCHEMA_BY_COLLECTION`; the server validates every write.
- INV-6: preserves — the menu is still read through `POST /api/v1/ai/menu-import/dishes`, unchanged; no client-side key and no new AI call (matching uses the existing name score, in code).

## Reuse Check
- `MenuImportDataService` (new, `src/app/core/services/menu-import-data.service.ts`) — family: entity-data-service — rung: 3 — why: extends `BaseEntityDataService` like `menu-design-data.service.ts`; adds the browser copy next to it.
- `menuImportSchema` (new, `shared/schemas/entities/menu-import.schema.ts`) — family: entity-schemas — rung: 3 — why: one more stored shape in the existing schema family, registered like the others.
- `closestRecipeMatches` (new, in `menu-import.util.ts`) — family: entity-form — rung: 1 — why: a thin wrapper over the existing `scoreDishName` (plan 614), the project's similarity percentage; no new scorer.
- Leave and return — family: page-entry-loading — rung: 1 — why: `ReturnToService.leaveFor` / `goBack` / `safeUrl` used as is.
- Menu file — family: file-store — rung: 1 — why: plan 885's `SourceFileService.upload` (purpose `menu`), `linkSourceFile` and `app-source-file-button` used as is; no storage or viewer of its own.
- Chip — family: chip — rung: 1 — why: `.c-chip--teal` already exists; no new `.c-*` class.
- `.menu-import__matches`, `.menu-import__match` (new, in the page's own styles) — family: menu-import — rung: 3 — why: the page's own layout of the short radio list under a dish name; tokens only, the radios stay the house radios.

## Adopt Check
- none — why: no package is added.

## Defaults
- leave-and-return: applies — the builder is a page the import sends the user to; the import is saved without asking, save and back return to the same row (`ReturnToService`).
- unsaved-changes-on-leave: exception — why: the import is saved as it goes, so there is nothing to lose (Human, ⑱); `hasRealChanges()` returns false.
- show-source-file: applies (ON) — the stored menu picture is viewable from the import through the shared `app-source-file-button` (plan 885); with no picture kept the button is not shown.
- ai-knows-now: preserved — no change to dates sent to the AI.
- empty-state-on-list, loading-and-error-states, disabled-explains-why, hints-in-tooltips: the existing page already follows them; the new button and match choices keep them (a disabled choice says why).
- row-action-icons, house-tooltip: the existing icon buttons stay as they are.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories

- As an owner, I read a menu and, for each dish, see whether I already have it or something close, with the similarity in %, so I do not create a duplicate.
- As an owner, I leave the import to fix a recipe and come back to the same row; I never upload the menu twice.
- As an owner, I see which drafts I already fixed.

## Functional Requirements

1. **Matches.** For each read dish name, score every recipe and dish (`kitchenState.recipes_()`) with `scoreDishName`; keep the 3 highest with a score of at least 0.40, best first, one per distinct name. Show each as «<name> · <n>%» (rounded) plus the choice «ליצור חדש» (default). A score of 1 shows the chip «כבר בספר המתכונים» and defaults to the match. Choosing a match stores `linkedRecipeId` on the row, takes it out of the draft selection and shows «מקושר ל־<name>»; choosing «ליצור חדש» clears it. The same list is recomputed when the user renames a row (replaces `findExistingRecipe`, which stays exported for its callers).
2. **Kept import.** One `menuImports` record per import: `sourceFileId` (optional), `fileName`, `rows`, `done`, plus the base fields. A row keeps `id`, `name`, `description`, `selected`, `state` (`idle`, `ready`, `failed`, `saved`, `skipped`), `draft` (the AI draft), `linkedRecipeId`, `fixed`, `savedRecipeId`. The converted recipe and the badges are recomputed from `draft` on restore (`draftToRecipe`). In-flight states (`waiting`, `drafting`) are saved as `idle` with their selection; `sent` is never saved.
   - The browser copy (localStorage, key per business and import) is written at every change; the server record is saved shortly after each change and awaited before the page leaves for the builder. On open the page takes the newer of the two (`updatedAt`); with neither it opens empty as today.
   - The import is `done` (and no longer reopened) when no row is `idle`/`ready`/`failed`, or when the user starts a new menu («תפריט חדש»); a new read creates a new import and marks the open one done.
3. **Menu picture on the server (plan 885 pieces).** When a menu photo is read, the page calls `SourceFileService.upload(file, 'menu')` and stores the returned id as `sourceFileId` on the import record (`linkSourceFile` on the server keeps only a file of this business with purpose `menu`). A failed upload never blocks the read. The shared `app-source-file-button` in the menu panel opens it; with no `sourceFileId` it is not shown. The AI route is unchanged.
4. **Back to the same row.** `onOpenBuilder` saves the import, then `ReturnToService.leaveFor(['/recipe-builder'], { queryParams: { row: <id> } })`. The row is marked `sent` only after `leaveFor` resolves `true`; on `false` the row stays `ready` and the handed-over draft is cleared. The recipe builder's save and back go to a safe `returnUrl` when present (save adds `saved=<recipeId>`; both keep `row`); with none they go where they go today. Restored with `?row=<id>&saved=<recipeId>` the page marks that row `saved` with `fixed: true` and `savedRecipeId`; restored with `?row=<id>` and no `saved`, the row is `ready` again (not «נשלח לבונה»). The page scrolls to that row and focuses it.
5. **No leave question.** `hasRealChanges()` returns false and `warnBeforeUnload` is removed (the route's guard stays; it never asks).
6. **«תוקן ✓».** A row with `fixed: true` shows a `.c-chip--teal` chip «תוקן ✓» next to its name, and the state text «נשמר». A draft saved straight from the page (approve) is not `fixed`.

## UI/UX Notes

- Matches sit under the dish name as a short radio list (3 + «ליצור חדש»), inside the existing row; at phone width they stack, tap targets at least 32 px (house checkbox/radio).
- `app-source-file-button` («קובץ המקור») sits in the menu panel, beside «תפריט חדש».
- Logical CSS properties only; Hebrew through `translatePipe`.

## Atomic Sub-tasks

- [x] 882-1: Offer the three closest of the user's own recipes and dishes for each menu row — name score in code, with the % and «create new» — src/app/pages/recipe-book/components/menu-import/menu-import.util.ts, src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts, public/assets/data/dictionary.json
- [x] 882-2: Show the matches on each row and let the user pick one or create new — row template, link state, exact name says «already exists» — src/app/pages/recipe-book/components/menu-import/menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.html, src/app/pages/recipe-book/components/menu-import/menu-import.component.scss, src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
- [x] 882-3: Keep the menu import on the server so it survives leaving the page — new collection with its schema, model, data service, registry lines — shared/schemas/entities/menu-import.schema.ts, shared/schemas/entities/index.ts, server/constants/collections.js, server/constants/all-user-entity-types.js, src/app/core/models/menu-import.model.ts, src/app/core/services/menu-import-data.service.ts, src/app/core/services/menu-import-data.service.spec.ts, server/test/menu-import-schema.test.js, server/test/cross-business.test.js
- [x] 882-4: Keep a browser copy and reopen the same import with the same rows — local copy plus newer-of-two restore — src/app/core/services/menu-import-data.service.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.ts
- [x] 882-5: Link the uploaded menu picture to the import and show the shared viewer button — upload through the shared source-file service, keep its id on the import — src/app/pages/recipe-book/components/menu-import/menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.html, shared/schemas/entities/menu-import.schema.ts
- [x] 882-7: Stop saying «sent to the builder» when the user cancelled — mark sent only after the page opened, never save it — menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
- [x] 882-8: Remove the "save changes before leaving?" question from the menu import — menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
- [x] 882-9: Mark a fixed draft with a green-teal «fixed» chip — menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.html, public/assets/data/dictionary.json
- [x] 882-10: Add a saved menu import to the demo data — one import, 3 rows: exact match, close match, new — server/scripts/lib/demo-pilot-data.js, server/scripts/seed-pilot-demo.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 882-11: Check the new flow end to end on a seeded slot — e2e/ui/882-1.spec.ts
- [x] 882-12: Update the maps and registries for the new collection and helpers — src/app/core/services/breadcrumbs.md, src/app/core/models/breadcrumbs.md, src/app/pages/breadcrumbs.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Demo data: the seeded import has no `sourceFileId`, so the pre-check shows no viewer button there and tests the button on a real upload only. Its 3 rows must name recipes/dishes that exist in the demo (an exact name; a close name such as the exact name plus one word; a name with none like it). Add `menuImports` to `PILOT_COLLECTIONS`.
- Depends on 885: `SourceFileService`, `app-source-file-button`, `linkSourceFile` and purpose `menu` must exist; this plan adds no storage of its own. File size limits are plan 885's.
- `menuImports` is a user-data, non-cloneable, backup, non-searchable, soft-delete collection; check `server/test/collections.test.js` and `server/test/business-data.test.js` after registering it and add the lines they need (name them in Execution Notes; both need `approved:` if outside the scope).
- `draft` is stored as the AI draft shape (`nameHebrew`, `recipe_type`, `yield_amount`, `yield_unit`, `ingredients[{name,amount,unit}]`, `steps[]`, `equipment[]?`); rows are capped at 40 (`MENU_IMPORT_MAX_DISHES`).
- The builder receives the draft through `AiRecipeDraftService` (in memory) as today; only the return address and `row` travel in the URL.

## Out of Scope
- Changing the ten-per-round AI limit or the draft prompt.
- A history list of past imports.
- Linking a dish to an existing recipe from inside the recipe itself.

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: drafted from card feedback ⑯–⑱ (plan 841). Human decisions: show the 3 closest matches; keep in the browser and store the uploaded image on the server, linked.
- 2026-12-08 (builder): built 882-1..882-12. Step 0: drift report is plan-file commits only: ok.
- all-user-entity-types.js, business-data.test.js, collections.test.js and the other listed server tests needed no edit: they derive from COLLECTIONS and pass.
- ask 882-1 (Human: `approved: server/routes/generic.js`): POST and PUT on menuImports keep `sourceFileId` only for this business's `menu` file (`linkSourceFile`) and drop it otherwise; a dropped value on PUT leaves the stored one. Covered in server/test/menu-import-schema.test.js; that file + source-file-link + cross-business -> 100 passed.
- docs/brain/inventory.md: node scripts/inventory.mjs -> exit 0, no change.
- targeted ng test (menu-import specs, data service, recipe builder) -> green; 11 related server test files -> 213 passed.
- pnpm run test:ci -> first run 1 failed of 5017 (name not captured), rerun -> TOTAL: 5017 SUCCESS.
- 2026-12-08 (builder): after the commit test:ci failed once in supplier-picker.component.spec.ts:263 (a popover position test, not touched here); see the rerun in the result.
- 2026-12-08 (builder): a later full run showed the new builder save test timing out (an admin session left by another spec) - fixed in the spec - and one product-form failure (RouterLink subscribe); product-form, supplier-picker and the builder spec together -> 74 of 74. Final full run -> TOTAL: 5017 SUCCESS; build, lint, kit checks, scope and test:server -> exit 0.
