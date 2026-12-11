# Plan 890 — Invoice and menu imports: say when the file is not kept, explain every flag, unknown supplier in the field, fix the draft save

Status: draft
Depends-on: none
Caused-by: 626, 881, 882, 885
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (D1, D2, D3, I1, I2, I3)

## Problem Statement

The Human's feedback after the 2026-12-08 cards:

> D1 — uploaded invoices are not saved: each upload is lost (also menu photos, see I2).
> D2 — every flag chip in the import review (e.g. «לבדיקה») gets a tooltip with the reason for that row.
> D3 — an unknown supplier read from the invoice goes straight into the supplier field with a clickable «ספק לא קיים» tag inside the field; the tag adds the supplier; the field stays free text and a normal pick still works. The separate «הוסף את הספק מהקבלה» button goes.
> I1 — suggest only matches of 60% or more; below that show none.
> I2 — the uploaded menu file is not saved (see D1).
> I3 — saving a fixed draft toasts that fields are missing without naming them, and nothing looks missing.

What the code does today (read on `orch/pilot-w3`):

1. **The file store is off, and the invoice read says nothing.** The private file store is Cloudinary plus the `storedFiles` collection (`server/services/file-store.js`). It needs `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`; they are not set, so every upload is dropped. The menu photo already warns the user (`SourceFileService.upload` toasts `source_file_not_saved`). The invoice read does not: `server/routes/ai/invoices.js` calls `putPrivateFile`, gets `null`, answers `fileId: null`, and `product-import.component.ts` shows nothing. **Setting the three keys is a deployment task for the Human, not code** (see Critical Questions).
2. **Products and recipes made from an upload do not point at it.** `server/routes/product-import.js` stamps `sourceFileId` on created products only from `req.body.sourceFileId` (pasted lists), never from `invoice.fileId`. A recipe saved from a menu import never carries the import's `sourceFileId`: `menu-import.component.ts` hands the draft to the builder through `AiRecipeDraftService.set(draft)` and the builder only knows the draft's own photo.
3. **Flag chips have no reason.** In `product-import.component.html` (the `import-flags` cell) only `import_unit_held` has a tooltip. «לבדיקה» is the server's `needsReview` boolean; `normalizePriceListRows` and `normalizeReceiptRows` in `server/utils/price-list-import.js` set it in six different cases and send no reason.
4. **The unknown supplier is a separate note and button.** `invoice-header-strip` shows «על החשבונית: <name>» and the button `import_add_invoice_supplier` under the supplier field. The field is an `app-custom-select` without `allowTypedAdd` / `addNewChosen`, so a new name cannot be typed.
5. **Matches below 60% are offered.** `MATCH_FLOOR = 0.4` in `src/app/pages/recipe-book/components/menu-import/menu-import.util.ts`.
6. **The draft save fails without naming the field.** `getRecipeValidationError_()` in `recipe-builder.page.ts` falls back to `fill_required_fields` when the form is invalid but none of its listed checks fires. The likely cause: `prefillFromDraft` in `recipe-ai-flow.service.ts` creates equipment rows with `equipmentId: ''` (required) when the draft's equipment name matches no equipment, and a draft yield of 0 or empty is not named either. Sub-task 890-8 proves the cause before fixing.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm --dir server exec vitest run price-list-import` (the file `server/test/price-list-import.test.js`) passes, with cases: a row with an unknown unit gets `reviewReason: 'unit_unknown'`; a row the AI flagged gets `'ai_unsure'`; a pack price with no pack quantity gets `'purchase_qty_missing'`; a printed unit price more than 5% away from the line total gets `'price_mismatch'`; a total with no quantity gets `'total_without_qty'`; a line with no usable number gets `'no_price'`; a row that needs no review has no `reviewReason`.
- [ ] [auto] `pnpm --dir server exec vitest run product-import-invoice` (the file `server/test/product-import-invoice.test.js`) passes, with a case: a product created by an apply that carries an `invoice.fileId` of the business's own file has `sourceFileId` equal to that id; a `fileId` of another business's file is refused as before and stamps nothing.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with cases: an invoice read with `fileId: null` shows the warning «הקובץ המקור לא נשמר» once; with a `fileId` it shows none; the «לבדיקה» chip's tooltip text names the row's `reviewReason`; the rise, duplicate, unknown-unit, new and update chips each carry a tooltip; an invoice whose supplier is unknown puts the printed name in the supplier field with the tag «ספק לא קיים», pressing the tag calls the add-supplier flow and, when it saves, the field holds the new supplier; the old button `invoice-add-supplier` is gone.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/invoice-header-strip/invoice-header-strip.component.spec.ts --watch=false` passes, with cases: a typed new name in the supplier field emits the add-supplier flow with that name; a normal pick still sets `supplierId`; the printed-name note and the add button no longer render.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/custom-select/custom-select.component.spec.ts --watch=false` passes, with cases: `freeText` shows in the field when nothing is chosen; its tag shows and pressing it emits `freeTextTagClick`, not a change of value; with no `freeText` nothing changes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts --watch=false` passes, with cases: a name scoring 0.59 against every recipe gets no match; one scoring 0.6 gets it.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts --watch=false` passes, with a case: opening the builder from a row passes the import's `sourceFileId` along with the draft.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts --watch=false` passes, with cases: a draft with unmatched equipment adds no equipment row with an empty `equipmentId`; the draft's `sourceFileId` is the one `keepSourcePhoto` hands back when the draft has no photo.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/recipe-builder/recipe-builder.page.spec.ts --watch=false` passes, with a case: a form that is invalid only because of an equipment row or a yield of 0 gives a message that names that field, never `fill_required_fields`.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/ai-recipe-draft.service.spec.ts --watch=false` passes: `consumeSourceFileId()` returns the id once, then `null`.
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [auto] `node scripts/scope-check.mjs --reuse --plan=plans/890-import-file-warning-flag-reasons-supplier-tag.plan.md` exits 0.
- [ ] [ui] `e2e/ui/890-1.spec.ts` on a seeded slot (demo data): open `/inventory/import`, paste a price list with one line whose unit is unreadable, hover the «לבדיקה» chip and see the tooltip text «היחידה לא זוהתה».
- [ ] [human] the invoice import with a photo while the file store keys are off · read an invoice photo · a warning «הקובץ המקור לא נשמר» shows once and the review still opens.
- [ ] [human] the invoice import with a photo of an invoice from a supplier you do not have · read it · the printed supplier name sits in the supplier field with a tag «ספק לא קיים»; press the tag, the add-supplier popup opens with that name, save it, and the field now holds that supplier; typing another new name in the field also offers to add it.
- [ ] [human] the price import review · hover each chip in the flags column (new, update, rise, duplicate, unknown unit, «לבדיקה») · each shows a short reason for that row.
- [ ] [human] the menu photo import · read a photo and open the matches of a dish · no match under 60% is offered.
- [ ] [human] the menu photo import · open a read dish in the builder with equipment the book does not have, press save · the message names what is missing (or the dish saves), never a bare «יש למלא שדות חובה».

## Execution Mode
- Parallel: yes with 891 only after 890-6 (both touch `product-import.component.*` and `invoice-header-strip`); run 891 after 890. Yes with 892 and 893.
- Concurrent plans: 886, 888, 889, 892, 893, 894, 895, 897 (no shared component files; the run's file locks keep 896, which shares menu-import and custom-select, apart). 891 shares the same component files and runs after this one.
- Isolated DB: no.

## Read-Write Scope

```scope
server/utils/price-list-import.js
server/test/price-list-import.test.js
server/routes/product-import.js
server/test/product-import-invoice.test.js
src/app/core/services/product-import.service.ts
src/app/core/services/ai-recipe-draft.service.ts
src/app/core/services/ai-recipe-draft.service.spec.ts
src/app/shared/custom-select/custom-select.component.ts
src/app/shared/custom-select/custom-select.component.html
src/app/shared/custom-select/custom-select.component.scss
src/app/shared/custom-select/custom-select.component.spec.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.scss
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/invoice-header-strip/**
src/app/pages/recipe-book/components/menu-import/menu-import.util.ts
src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts
src/app/pages/recipe-book/components/menu-import/menu-import.component.ts
src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
src/app/pages/recipe-builder/recipe-builder.page.spec.ts
src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts
src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts
public/assets/data/dictionary.json
e2e/ui/890-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
src/app/shared/breadcrumbs.md
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
_shared/debt-baseline.json
.claude/todo.md
plans/890-import-file-warning-flag-reasons-supplier-tag.plan.md
server/test/ai-receipt-photo.test.js
server/test/catalog-enrichment.test.js
src/app/core/services/gemini-shots.service.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `server/routes/ai/invoices.js` (the read and its `putPrivateFile` call), `server/services/file-store.js` (`putPrivateFile`, `linkSourceFile`, `keepStoredFile`), `server/routes/files.js` (`isMoneyFile`: an `invoice` file opens for money roles), `src/app/core/services/source-file.service.ts` (the existing `source_file_not_saved` warning), `src/app/core/services/gemini.service.ts` (`readInvoice`), `src/app/pages/recipe-builder/services/recipe-form.service.ts` (`createBaselineRow`), `shared/schemas/entities/recipe.schema.ts`, `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `server/routes/product-import.js` keeps stamping only a file of the caller's own business (`storedFiles` lookup with `businessId: req.user.businessId`, the check that already guards `invoice.fileId`); no permission rule changes.
- INV-4: preserves — `reviewReason` is a response field of an existing route, not a stored shape; `sourceFileId` already exists on `products` and `recipes` (`shared/schemas/entities/*.schema.ts`), so no schema file changes.
- INV-6: preserves — no AI call is added or moved; `server/routes/ai/invoices.js` is only read, and the client keeps calling it through `GeminiService`.

## Reuse Check
- `freeText` / `freeTextTag` inputs and `freeTextTagClick` output on `app-custom-select` — family: search-combobox — rung: 3 — why: extends the existing single-pick control (`src/app/shared/custom-select/`) so a typed or read name shows inside the field with a clickable tag; no second dropdown, no new shared component. `allowTypedAdd` / `addNewChosen` stay the way a typed new name is reported.
- `reviewReason` (server field) and `importFlagReason()` — family: helpers — rung: 3 — why: one pure function in the existing `invoice-import.util.ts` maps a server `reviewReason` to a dictionary key; the chips read it, nothing else does.

## Adopt Check
- none — why: no package is added.

## Defaults
- hints-in-tooltips — applies — how: every flag chip gets its reason as an `[appTooltip]`; no explanation text is added to the page.
- house-tooltip — applies — how: the shared `[appTooltip]`, never a browser title; chips get `tabindex="0"` so the keyboard shows it.
- tooltip-tap-dismiss — applies — how: the shared directive already hides a tooltip on any tap or scroll; no custom code.
- show-source-file — applies — how: the invoice's file and products made from it point at the same stored file, so `app-source-file-button` opens the original from the product; when the file could not be kept the user is told at once.
- loading-and-error-states — applies — how: the warning is a toast through `UserMsgService` (the same call `SourceFileService` uses), the review still opens.
- dropdown-opens-down — applies — how: the supplier field keeps `app-custom-select`'s existing placement; the tag adds no popup.
- disabled-explains-why — applies — how: while a save runs the tag is disabled with the existing `disabledWhy` of the strip.
- house-keyboard-focus — applies — how: the tag is a real button reachable by Tab after the field; after the add-supplier popup closes the focus goes back to the field.
- unit-dropdown-add — exception — why: no unit control changes.
- empty-state-on-list — exception — why: no list is added.
- confirm-destructive-action — exception — why: nothing is deleted.
- one-breakpoint-set — exception — why: the tag and the chips add no `@media` rule; they wrap with flex and logical properties.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want to be told when the photo I scanned was not saved, so I do not think I can open it later.
- As a chef, I want every warning chip to say why it is there, so I know what to check.
- As a chef, I want a supplier the invoice names but I do not have to sit in the supplier field with a clear way to add it, so I do not hunt for a button.
- As a chef, I want a menu import to suggest only dishes that really look alike, so I am not shown noise.
- As a chef, I want a failed save to name the field that is wrong, so I can fix it.

## Functional Requirements

### Must Have (P0)
1. **Warn when the invoice file was not kept (D1).** When `InvoiceReadResult.fileId` is `null`, the import component shows `source_file_not_saved` once per read through `UserMsgService.onSetWarningMsg` (same text and call as `SourceFileService`). The review still opens. A read that returns a `fileId` shows nothing.
2. **Products from an invoice photo point at its file (I2 / D1).** In `server/routes/product-import.js`, when the request has no usable `sourceFileId` and a verified `invoice.fileId` (the `storedFiles` row of `kind: 'invoice'` already looked up for `UNKNOWN_FILE`), created products get `sourceFileId: invoice.fileId`. A pasted list keeps its own `sourceFileId`. Nothing changes for products that are only updated.
3. **Recipes from a menu import carry the import's file.** `AiRecipeDraftService.set(draft, shotKey?, photo?, sourceFileId?)` keeps the id; `consumeSourceFileId()` returns it once; `onOpenBuilder` in `menu-import.component.ts` passes `sourceFileId_()`; `RecipeAiFlowService.keepSourcePhoto()` returns the pending photo's kept id, else the draft's `sourceFileId`; the builder saves it as the recipe's `sourceFileId`.
4. **Reason on every flag (D2).** The server adds `reviewReason` to every preview row with `needsReview: true`, one of `unit_unknown | ai_unsure | purchase_qty_missing | price_mismatch | total_without_qty | no_price` (first cause that fires; `ai_unsure` only when nothing else did). The client service types it; `importFlagReason(row)` in `invoice-import.util.ts` maps it to a dictionary key. Chips new, update, rise, duplicate, unknown-unit and «לבדיקה» each get a tooltip: new = no product of this name exists; update = a product of this name exists and the price is saved on it; rise = the price is higher than the saved one by the shown %; duplicate = the name appears twice, the last line is kept; unknown unit = the pack unit is not in the unit list, so it is not saved; «לבדיקה» = the row's reason.
5. **Unknown supplier in the field (D3).** In `invoice-header-strip`, when the invoice names a supplier that is not in the business and none is chosen, the supplier field shows the printed name through `freeText` with the tag «ספק לא קיים» (`freeTextTag`). Pressing the tag emits `addSupplier` with that name; the existing `addPrintedSupplier()` flow opens, and on save the field holds the new supplier. The field also accepts a typed new name: `allowTypedAdd` + `addNewChosen` emit the same `addSupplier` with the typed name. A normal pick works as today. The separate note «על החשבונית:» and the button `invoice-add-supplier` are removed.
6. **Match floor 0.6 (I1).** `MATCH_FLOOR = 0.6`; below it a row shows no suggested match.
7. **A draft save names the missing field (I3).** `prefillFromDraft` adds an equipment row only for equipment that matched a record (an unmatched name is not added; it is listed in the draft's notes line if the builder has one, else dropped). `getRecipeValidationError_()` also names: an equipment row with no equipment, a yield of 0 or empty, and any other invalid control by its label; the `fill_required_fields` fallback stays only for a form the check cannot explain.

### Should Have (P1)
- The warning shows on the menu photo path too only if it does not already (it does, through `SourceFileService`): no second toast there.

## UI/UX Notes
- Page recipe: none — no page frame changes; chips, one field and a toast on existing screens (`/inventory/import`, the menu photo import, the recipe builder).
- The tag sits inside the supplier field at its inline-end, a `.c-chip.c-chip--tag.c-chip--sm.c-chip--amber` button; while text is typed the tag hides.
- Dictionary keys (append-only in `public/assets/data/dictionary.json`; `source_file_not_saved` exists as «הקובץ המקור לא נשמר» — the invoice path reuses it):
  - `import_supplier_missing_tag` «ספק לא קיים»
  - `import_supplier_missing_tag_hint` «הספק שכתוב בחשבונית לא קיים אצלכם. לחצו כדי להוסיף אותו»
  - `import_flag_new_hint` «אין אצלכם מוצר בשם הזה — ייווצר מוצר חדש»
  - `import_flag_update_hint` «יש מוצר בשם הזה — המחיר יתעדכן עליו»
  - `import_flag_rise_hint` «המחיר גבוה מהמחיר השמור»
  - `import_flag_duplicate_hint` «השם מופיע פעמיים — נשמרת השורה האחרונה»
  - `import_flag_unknown_unit_hint` «יחידת הרכש לא ברשימת היחידות, לכן לא תישמר»
  - `import_review_unit_unknown` «היחידה לא זוהתה»
  - `import_review_ai_unsure` «הקריאה לא בטוחה בשורה הזו — בדקו שם, כמות ומחיר»
  - `import_review_purchase_qty_missing` «יש מחיר לאריזה אבל לא כמות באריזה»
  - `import_review_price_mismatch` «מחיר היחידה והסכום לא מתאימים — חושב מחיר מהסכום»
  - `import_review_total_without_qty` «יש סכום בלי כמות — הסכום נלקח כמחיר ליחידה»
  - `import_review_no_price` «לא נמצא מחיר בשורה»
  - `recipe_equipment_missing` «ציוד בשורה {n} לא נבחר»
  - `recipe_yield_missing` «כמות התפוקה חסרה»

## Atomic Sub-tasks

- [x] 890-1: Tell the user when the invoice photo was not kept — warn once on a read whose file id is empty, same words as the menu photo — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] 890-2: Give every review row a reason code on the server — `reviewReason` set where `needsReview` is set, six codes in order — server/utils/price-list-import.js, server/test/price-list-import.test.js, src/app/core/services/product-import.service.ts
- [x] 890-3: Explain every flag chip with a tooltip — `importFlagReason` maps the code to a dictionary key, the chips read it — src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.spec.ts, public/assets/data/dictionary.json
- [x] 890-4: Let products made from an invoice photo point at its file — stamp the verified invoice file id on created products — server/routes/product-import.js, server/test/product-import-invoice.test.js
- [x] 890-5: Let recipes saved from a menu import carry the import's file — draft service keeps the id, the import passes it, the builder saves it — src/app/core/services/ai-recipe-draft.service.ts, src/app/core/services/ai-recipe-draft.service.spec.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.ts, src/app/pages/recipe-book/components/menu-import/menu-import.component.spec.ts, src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts, src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts, src/app/pages/recipe-builder/recipe-builder.page.ts
- [x] 890-6: Let the supplier field show a name and a clickable tag — `freeText`, `freeTextTag`, `freeTextTagClick` on the single select; a typed new name reports through `addNewChosen` — src/app/shared/custom-select/custom-select.component.ts, src/app/shared/custom-select/custom-select.component.html, src/app/shared/custom-select/custom-select.component.scss, src/app/shared/custom-select/custom-select.component.spec.ts, docs/brain/component-families.md, docs/brain/inventory.md
- [x] 890-7: Put the unknown invoice supplier into the supplier field and remove the add button — header strip uses the new inputs and `allowTypedAdd`; the component opens the add flow for the tag and for a typed name — invoice-header-strip/**, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] 890-8: Show only menu matches of 60% or more — `MATCH_FLOOR` to 0.6 and the spec boundary — src/app/pages/recipe-book/components/menu-import/menu-import.util.ts, src/app/pages/recipe-book/components/menu-import/menu-import.util.spec.ts
- [x] 890-9: Find and fix the draft save that names no field — first reproduce with a draft whose equipment matches nothing and a draft yield of 0, write the finding in Execution Notes, then drop unmatched equipment rows on prefill and name the equipment and yield errors in `getRecipeValidationError_` — src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts, src/app/pages/recipe-builder/services/recipe-ai-flow.service.spec.ts, src/app/pages/recipe-builder/recipe-builder.page.ts, src/app/pages/recipe-builder/recipe-builder.page.spec.ts, public/assets/data/dictionary.json
- [x] 890-10: Add the new words to the dictionary — the keys in UI/UX Notes — public/assets/data/dictionary.json
- [x] 890-11: Add the card that checks the «לבדיקה» tooltip — e2e/ui/890-1.spec.ts
- [x] 890-12: Update the maps — breadcrumbs of shared, pages and core/services; the custom-select entry in the families file and the inventory — src/app/shared/breadcrumbs.md, src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Dependencies: `UserMsgService`, `TranslationService`, `AddSupplierFlow` (the service behind `addSupplierFlow_`), `SourceFileService`, `AiRecipeDraftService`, `RecipeAiFlowService`.
- New files: `e2e/ui/890-1.spec.ts`. No new component.
- Model changes: `ImportRow` (client and server preview row) gains optional `reviewReason`.
- Backend / API: `POST /api/v1/ai/invoices/read` and the price-list parse answer gain `reviewReason` on rows through `normalizePriceListRows`; `POST /api/v1/product-import/apply` stamps `sourceFileId` from the verified invoice file. No route is added.
- Data / migration: none. Products and recipes already made keep no file; no backfill (the files were never stored).
- **D1/I2 deployment task for the Human (not code):** set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `server/.env` (local) and on the Render service. Until then every upload is dropped and this plan's warning tells the user so. The «הקובץ המקור לא נשמר» card above is the check that works with the keys off; with the keys on, an upload shows the source button (plan 885).
- Triage for I3 (890-9): candidates in order — an equipment row with `equipmentId: ''` from `prefillFromDraft`; `yield_amount` 0 or empty from the draft (`toStoredDraft` coerces a missing number to 0); `serving_portions` below 1 on a dish; a duplicate-name async validator. State the finding before changing code.
- Model option check (`docs/agent/plan-checks.md`): the reason text is a fixed map from code, not a model call — code wins (the result must be identical every time); no AI step is added.
- Project checks: `docs/agent/plan-checks.md` — log-query item above; `[ui]` card is `e2e/ui/890-1.spec.ts` with `signInQa`; Reuse Check filled; breadcrumbs and the families/inventory files are in scope.

## Out of Scope
- Setting the Cloudinary keys, and any other file-store provider.
- Uploading several invoices at once (plan 891).
- Re-reading files that were already lost; backfilling `sourceFileId` on old products or recipes.
- Changing how the AI reads invoices or menus.

## Critical Questions
- Do you set the three Cloudinary keys (local `server/.env` and Render) before the cards of this plan are run? Without them the «הקובץ המקור לא נשמר» warning is what you will see; the source button on products and recipes can only be checked with them. (Default: the plan is built and validated with the keys off.)

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (`feedback-2026-12-09-cards.md`, D1 D2 D3 I1 I2 I3) and the findings file of the same day.
- decision: the invoice warning reuses `source_file_not_saved` instead of a new key — one wording for every uploaded file.
- decision: `reviewReason` is the first cause that fires, one code per row (not a list) — the simplest tooltip.
- decision: the tag hides while the user types in the field, and a typed new name offers the add through the dropdown's `הוסף "<name>"` row (existing `allowTypedAdd` behaviour).
- decision: an unmatched equipment name from a menu draft is dropped on prefill rather than kept as a blank row — a blank row blocks the save and cannot be completed by the user.
- decision: the `invoice` file is stamped on products as their `sourceFileId` (the file route already opens `invoice` files for money roles); no copy of the file is made.
- decision: 891 (several invoices) runs after this plan because both change `product-import.component.*` and the header strip.
- 2026-12-10 (builder) Step 0: 14c8b51f ok, c679f36a ok, bd35dab9 ok (plan commits only).
- 2026-12-10 (builder) 890-9 finding, reproduced before the fix: with a complete form, an equipment row with `equipmentId: ''` and, separately, a preparation yield of 0 each gave `fill_required_fields` (2 of 2 new cases failed on the old code). The row makes the form invalid; the yield is refused only by the header check, so no listed check named it.
- 2026-12-10 (builder) `node --test` on the two server test files failed with `describe is not defined` (they are vitest files). Both now hand themselves to vitest when run by `node --test`, so the exit code is the vitest result.
- 2026-12-10 (builder) one existing server case changed: «keeps the file clean-up date when the invoice insert fails» now sends no new product, because a product that points at the file keeps it.
- 2026-12-10 (builder) evidence: `pnpm run build` exit 0; `pnpm run lint` 0 errors; `node --test server/test/price-list-import.test.js` and `…/product-import-invoice.test.js` pass 1 fail 0 (46 vitest tests); the eight ng spec files of Done-when pass.
- seen: `src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts` `applyPatch` (AI edit window) still adds a row with `equipmentId: ''` for an unmatched name; the save now names it.
- seen: `scripts/test/style-715.test.mjs:29` fails on the run branch too (`menu-import.component.html` / `.scss`).
- seen: `notification-bell` and `menu-library-list` specs fail on the run branch too when run in one bundle with `product-import.component.spec.ts`; they pass without it.
