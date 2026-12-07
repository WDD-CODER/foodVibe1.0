# Plan 885 — Every uploaded file is kept and can be opened from what it created

Status: draft
Depends-on: none
Snapshot: d52b2a5a

## Problem Statement

The Human turned on the product default `show-source-file` on 2026-12-06: "save the uploaded image or file and let the user view it everywhere across the app". The rule: anything the app makes from an uploaded image or file keeps that file, and what it made shows a small show-source button that opens the original.

Today only one place does it. An invoice photo is kept in the private file store (`storedFiles`, plan 619) and the invoices list has «פתח את הקובץ» (`invoice_open_file`). Everything else throws the original away:

1. The price-list, supplier and client file import (plan 849, `file-import.component`) reads a CSV/XLSX in the browser and never sends it anywhere.
2. The sales/POS file import (plan 864, `sales-import.component`) does the same.
3. The AI product photo (`ai-product-modal`) and the AI recipe photo (`ai-recipe-modal`) send the picture to the model and keep nothing.
4. A stock count by voice keeps the recording (`kind: voice`, in the AI draft) but nothing opens it.
5. Invoice import (plan 881) and menu import (plan 882) will also store a file.

This plan lands the shared piece first (an upload route, one `sourceFileId` field, one viewer button) and wires entry points 1–4. Plans 881 and 882 use the same piece.

Entry points checked (grep of `type="file"`, `FormData`, the files route and `storedFiles` in `orch/pilot-w3`):

| Entry point | Keeps the original today | This plan |
| --- | --- | --- |
| Invoice photo / PDF / text (`product-import`, `ai/invoices`) | yes, `invoices.fileId` | button moves to the shared component; wiring of the import itself is 881 |
| Menu photo import (`menu-import`) | no | plan 882 (uses this plan's piece) |
| Price list, suppliers, clients file (`file-import`, 849) | no | wired here |
| Sales/POS file (`sales-import`, 864) | no | wired here |
| AI product photo, AI recipe photo | no | wired here |
| Stock count by voice | recording kept in the AI draft, not openable | wired here |
| Diagnosis invoice queue (`diag-invoice-queue`) | feeds the invoice flow | nothing new (platform admin tool; its invoices keep their file) |
| Event closing delivery-note photos, venue photo, recipe header photo | already public pictures shown as thumbnails; they are the item, not a source | out of scope |
| Menu design reference picture | never stored by design (`menu-design.schema.ts`: "The reference an AI design was made from is never stored") | out of scope, see Out of Scope |

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm run test:server` passes, including `server/test/source-file-link.test.js` (new): upload of a CSV, an XLSX and a JPEG returns a file id; a too-large or wrong-type file answers a calm error and nothing is stored; a file id of another business is refused; apply with `sourceFileId` stamps only the created products / suppliers / clients and the sales days; an owner opens the link, a staff member gets 403 for a price-list file and 200 for a recipe photo.
- [ ] [auto] `pnpm exec ng test --include src/app/shared/source-file-button/source-file-button.component.spec.ts --watch=false` passes: the button shows «קובץ המקור», opens the link in a new tab, and shows «לא הצלחנו לפתוח את הקובץ – נסו שוב» when the link fails.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/source-file.service.spec.ts --watch=false` passes: a file is turned into base64 and posted; a file above the limit is not posted and the answer is `null`; the import is never blocked by a failed upload.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/file-import/file-import.component.spec.ts --watch=false` passes, with a case that applying a price list posts the file first and sends its id.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/restaurant-menu/dish-sales/import/sales-import.component.spec.ts --watch=false` passes, with a case that saving sends the file id.
- [ ] [auto] `pnpm run test:ci` passes.
- [ ] [ui] `e2e/ui/885-1.spec.ts` on a seeded slot (demo owner): the product «עגבניות» (seeded with a source file) shows «קובץ המקור» on its form, and so does the seeded sales month on the dish-sales page; clicking either opens a new tab or, where file storage is off, shows «שמירת קבצים כבויה כאן». A staff user does not see the button on the price-list product.
- [ ] [human] With real file-store keys: import a small price-list CSV, then open the product it created and press «קובץ המקור» — the CSV downloads; import a sales XLSX and open its month — the XLSX downloads; add a product from a photo and open its photo from the product.

## Execution Mode
- Parallel: no — it lands first; plans 881 and 882 wait for it.
- Concurrent plans: 879, 880 (same run pilot-fix2). none (881 and 882 start after this merges).
- Isolated DB: no.

## Read-Write Scope

```scope
shared/schemas/entities/stored-file.schema.ts
shared/schemas/entities/product.schema.ts
shared/schemas/entities/recipe.schema.ts
shared/schemas/entities/supplier.schema.ts
shared/schemas/entities/client.schema.ts
shared/schemas/entities/dish-sales-day.schema.ts
shared/schemas/entities/stock-count.schema.ts
server/services/file-store.js
server/services/cloudinary-requests.js
server/routes/files.js
server/routes/product-import.js
server/routes/customer-import.js
server/routes/sales-days.js
server/routes/stock.js
server/scripts/lib/demo-pilot-data.js
server/test/source-file-link.test.js
server/test/files-route.test.js
server/test/file-store.test.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
server/breadcrumbs.md
src/app/shared/source-file-button/**
src/app/shared/breadcrumbs.md
src/app/core/services/source-file.service.ts
src/app/core/services/source-file.service.spec.ts
src/app/core/services/invoice-data.service.ts
src/app/core/services/invoice-data.service.spec.ts
src/app/core/services/breadcrumbs.md
src/app/pages/inventory/components/invoices-list/**
src/app/pages/inventory/components/file-import/**
src/app/pages/inventory/components/product-form/**
src/app/pages/inventory/components/stock-count/**
src/app/pages/suppliers/components/supplier-form/**
src/app/pages/clients/components/client-profile/**
src/app/pages/recipe-builder/components/recipe-header/**
src/app/pages/restaurant-menu/dish-sales/dish-sales.page.*
src/app/pages/restaurant-menu/dish-sales/dish-sales-day.service.ts
src/app/pages/restaurant-menu/dish-sales/import/**
src/app/shared/ai-product-modal/**
src/app/shared/ai-recipe-modal/**
src/app/core/services/product-import.service.ts
src/app/core/services/http-storage.adapter.ts
src/app/pages/inventory/services/customer-import.service.ts
src/styles.scss
public/assets/data/dictionary.json
e2e/ui/885-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
.claude/todo.md
plans/885-show-source-file-everywhere.plan.md
server/test/admin-business-delete.test.js
server/test/ai-invoice-read.test.js
server/test/ai-voice-transcribe.test.js
server/test/business-exit.test.js
server/test/retention.test.js
src/app/core/services/async-storage.service.spec.ts
docs/workflow-kit/manifest.json
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/client-data.service.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/gemini-shots.service.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/master-push.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/permission.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/services/trash.service.spec.ts
src/app/core/services/product-data.service.ts
src/app/core/models/product.model.ts
src/app/core/models/recipe.model.ts
src/app/core/models/supplier.model.ts
src/app/core/models/client.model.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.ts
src/app/core/services/ai-recipe-draft.service.ts
src/app/pages/recipe-builder/services/recipe-ai-flow.service.ts
src/app/pages/recipe-builder/recipe-builder.page.ts
server/routes/generic.js
_shared/product-defaults.md
```

## Read Scope
- Entire repo. Read first: `server/services/file-store.js`, `server/routes/files.js`, `server/routes/ai/invoices.js` (how the invoice file is kept), `server/routes/product-import.js` (the `invoice.fileId` check and `keepStoredFile`), `src/app/core/services/invoice-data.service.ts` (`openFile`), `src/app/pages/inventory/components/invoices-list/invoices-list.component.html` (the existing button).
- `_shared/product-defaults.md` section `show-source-file` (on the branch `chore/defaults-and-design-rules`).

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `server/routes/files.js` and `server/routes/stock.js` are in this scope; opening a file still goes through `assertCan` (money purposes need `editMoney`: owner and consultant; other purposes any member of the business), and the business always comes from the token, never the request.
- INV-2: preserves — every `storedFiles` read and write is filtered by the token's `businessId`; a file id of another business answers "not found" and is never stamped on anything.
- INV-3: preserves — the link is written by the same server request that saves the thing (`apply`, `import`, `/counts`), never by a second client write.
- INV-4: preserves — `sourceFileId` is added to the Zod schemas in `shared/schemas` first; the server validates every write against them.
- INV-6: preserves — no AI call is added or moved; the AI routes are not edited.

## Reuse Check
- `SourceFileButtonComponent` in `src/app/shared/source-file-button/` (one small «קובץ המקור» button) — family: file-store — rung: 3 — why: extends the private-file family from the server to the screen, so every page opens a stored file the same way.
- `SourceFileService` in `src/app/core/services/source-file.service.ts` (`upload`, `open`) — family: file-store — rung: 3 — why: `openFile` already exists inside `InvoiceDataService`; it moves here and the invoice list uses it, so there is one open path.
- `POST /api/v1/files` and `linkSourceFile` in `server/services/file-store.js` — family: file-store — rung: 3 — why: `putPrivateFile`, `readUploadedFile` and the `storedFiles` collection already do the storing; this adds the entry route and one link check.
- The button styling (`c-btn-ghost--sm`, as in the invoices list) — family: chip — rung: 2 — why: existing engine class; no new `.c-*` class.

## Adopt Check
- none — why: no package is added; the file store and the provider requests already exist.

## Defaults
- show-source-file: ON — this plan builds it.
- tooltip: ON — the button uses `appTooltip` with the file name; one tooltip source per element.
- unsaved-changes-on-leave: ON — no new form; the forms touched keep their own guard.
- unsaved-changes-on-leave — exception — why: recipe-header is a part of the recipe builder page, whose route already has the guard; this plan only adds the show-source button to it.
- ai-knows-now: ON but not triggered — no AI request is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`. If a path named in the Atomic Sub-tasks moved, add it to the scope block (`approved:` is offered, never concluded as "needs a new plan").

## User Stories

- As an owner, I import a price list and later open a product it created and see the original file.
- As an owner, I import a sales file and open the month to see the file the numbers came from.
- As a cook, I add a product or a recipe from a photo and open that photo from the product or recipe.
- As an owner, I open the recording a stock count was spoken from.
- As staff, I see a source file only on things I can see, and never a money file (price list, sales).

## Functional Requirements

1. One stored-file kind `source` (new) beside `invoice` and `voice`, with `purpose` (`prices`, `suppliers`, `clients`, `sales`, `menu`, `invoice-text`, `product-photo`, `recipe-photo`) and the original `name` (up to 120 characters). Allowed types: JPEG, PNG, WebP, PDF, CSV, plain text, TSV, XLSX. Plans 881/882 use purposes `menu` and `invoice-text` (and kind `invoice` for photos, as today).
2. `POST /api/v1/files` `{ purpose, name, mimeType, base64 }` → `{ fileId }`. Uses `readUploadedFile` + `putPrivateFile`; the same size limit (1.35 MB); a per-user rate limiter like the import routes. A file that is too large, of a wrong type or when file storage is off answers `{ fileId: null, reason }` with status 200 — the feature continues without the file and never blocks.
3. `GET /api/v1/files/:id` checks the file's `purpose`: money purposes (`prices`, `suppliers`, `clients`, `sales`) need `editMoney`; `product-photo` and `recipe-photo` any member; `kind: voice` and `invoice` keep their current rules.
4. `linkSourceFile(req, fileId, purposes)` in `file-store.js`: returns the id only when the file belongs to the caller's business, is `kind: source` and its purpose is in the list; otherwise `null`. Routes stamp `sourceFileId` only from its answer.
5. `sourceFileId` (optional string, ≤ 64) on product, recipe, supplier, client, dish-sales day and stock count.
6. Apply routes take an optional `sourceFileId`: `product-import/apply` and the supplier/client routes of `customer-import` stamp it on the items they CREATE (an updated item keeps its own link); `sales-days/import` stamps every day of the request and a day saved without a file loses the link; `stock` `POST /counts` fills `sourceFileId` from the voice file of the count's `draftIds` (the server reads `aiDrafts.input.fileId`).
7. The browser uploads at the moment of saving, never at pick time: `SourceFileService.upload(file, purpose)` right before the apply call, then the apply carries the id. A failed upload applies the import without a file and shows «הקובץ המקור לא נשמר» once; nothing is retried in a loop.
8. `app-source-file-button` takes `[fileId]` (and an optional `[name]` for the tooltip), shows «קובץ המקור» with the `eye` icon, opens the 300-second link in a new tab (tab opened inside the click, as `openFile` does today), and on failure shows `invoice_file_open_failed`. When file storage is off the server answers 503 `FILE_STORE_OFF` and the button shows «שמירת קבצים כבויה כאן».
9. Where it shows (each only when the item has a `sourceFileId` and the viewer may open it — money-purpose files only when `PermissionService.can('editMoney', { type: 'products' })`): product form, supplier form, client profile, recipe header, the dish-sales page (one button per distinct file of the month's imported days, next to the days line), the past stock counts list, and the invoices list (existing button replaced by the shared one). The result panel of the file import and the sales import also shows the button for the file just saved.

## UI/UX Notes

- The button is small, ghost style, in the item's header or detail line, never a new row. At 360 px it stays one line; the tooltip carries the file name.
- Staff on an item with a money file: no button (not a disabled one).
- Wording: «קובץ המקור» (button), «הקובץ המקור לא נשמר» (toast when the upload failed), «שמירת קבצים כבויה כאן» (storage off).

## Atomic Sub-tasks

- [x] 885-1: Keep any uploaded file in the private store, not only invoices and recordings — a new file kind `source` with purpose and name; tabular files stored as raw files — shared/schemas/entities/stored-file.schema.ts, server/services/file-store.js, server/services/cloudinary-requests.js
- [x] 885-2: Let the app send a file to be kept, and open it only for those who may see what it made — `POST /api/v1/files` and the purpose check on the open link — server/routes/files.js, server/test/files-route.test.js, server/test/file-store.test.js
- [x] 885-3: Give every kind of thing that can come from a file one link field — `sourceFileId` on product, recipe, supplier, client, sales day and stock count, plus the shared link check — shared/schemas/entities/*.schema.ts, server/services/file-store.js
- [x] 885-4: Link the price-list, supplier and client file to what it created — `apply` and the customer-import routes stamp created items — server/routes/product-import.js, server/routes/customer-import.js
- [x] 885-5: Link the sales file to the days it filled — server/routes/sales-days.js, dish-sales-day.service.ts
- [x] 885-6: Link a spoken stock count to its recording — the server reads the file of the count's drafts — server/routes/stock.js
- [x] 885-7: Add one small button that opens a kept file, and one service that sends and opens files — src/app/shared/source-file-button/**, src/app/core/services/source-file.service.ts (new), move `openFile` out of `invoice-data.service.ts`, `invoices-list` uses it
- [x] 885-8: Keep the file when the owner imports a price list, suppliers, clients or sales — upload right before saving, send its id, show the button on the result — src/app/pages/inventory/components/file-import/**, src/app/pages/restaurant-menu/dish-sales/import/**, customer-import and product-import client services
- [x] 885-9: Keep the photo when a product or a recipe is made from a picture — upload on save, set `sourceFileId` — src/app/shared/ai-product-modal/**, src/app/shared/ai-recipe-modal/**
- [x] 885-10: Show «קובץ המקור» on the product, supplier, client, recipe, sales month and past stock count — src/app/pages/inventory/components/product-form/**, supplier-form, client-profile, recipe-header, dish-sales.page.*, stock-count/**
- [x] 885-11: Seed two items with a source file so the pre-check can test the button — a demo product and a demo sales month — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 885-12: Add the words, the registry lines and one browser check — public/assets/data/dictionary.json, docs/brain/component-families.md (file-store family: the button and the service), docs/brain/inventory.md, breadcrumbs, e2e/ui/885-1.spec.ts

## Technical Considerations

- Lands FIRST. `Depends-on: none`; plans 881 and 882 must set `Depends-on: 885` and must use `SourceFileService.upload`, `app-source-file-button`, `linkSourceFile` and purposes `menu` / `invoice-text` instead of a second upload or viewer. If 881 or 882 merge first by mistake, their file code is replaced by these pieces in a follow-up, not kept in parallel.
- Invoice photos keep `kind: invoice` and `invoices.fileId` (no migration); only the button changes.
- Raw files: CSV, TXT, TSV and XLSX are not pictures; `resourceTypeOf` in `cloudinary-requests.js` must return `raw` for them and the download URL builder must use the file's `resourceType` (already stored). A raw public id keeps its extension. Cannot be tested without real keys: cover the request builders in `file-store.test.js`, and the real download is the `[human]` item.
- Seeded demo files cannot exist at the provider offline: the seeded `storedFiles` documents point to ids that do not resolve, so on the seeded slot the button's click answers 503 or a failed link and shows the calm message. The `[ui]` check asserts the button and the calm message, not the downloaded file.
- Uploading at save time leaves an orphan file if the save then fails; accepted (it is deleted with the business, `erase-business.js` already removes `storedFiles`). No temporary `deleteAfter` is used, so no `keepStoredFile` call is needed for these files.
- Money data: a price list and a sales file are money; the files route gates them like the import routes (`editMoney` on `products`). Do not rely on hiding the button; the server decides.
- Verified: the supplier/client import client service is `src/app/pages/inventory/services/customer-import.service.ts` (imported by `file-import.component.ts`).
- Logs hold the purpose, the byte count and the file type only: never the file name or content.

## Out of Scope

- Invoice import wiring (photo, PDF and text, the stored invoice) — plan 881. Menu photo import — plan 882. Both use this plan's piece.
- The menu design reference picture: it is deliberately never stored (`menu-design.schema.ts`). Keeping it reverses that decision and needs the Human's word (`approved: keep design reference pictures`); the design's own background picture is already the kept, viewable result.
- Delivery-note photos, venue and recipe header photos: public pictures that are the item itself.
- Deleting a source file when its item is deleted; a file viewer inside the app (images and PDFs open in the browser's own tab).
- Showing a file on an item that was only UPDATED by an import.

## Critical Questions
- none.

## Execution Notes
- 2026-12-07: drafted from the Human's `show-source-file` default (turned on 2026-12-06).
- decision: the shared piece lands first (`Depends-on: none`); 881 and 882 depend on 885 — chosen over "885 depends on 881/882" so no second upload or viewer is ever built.
- decision: the browser uploads at save time, not at pick time — no temporary files to expire and no `keepStoredFile` call; an orphan is possible only when the save fails afterwards.
- decision: only items an import CREATES carry the link; an updated item keeps its own.
- decision: money files (price list, suppliers, clients, sales) open only for `editMoney` (owner, consultant); staff never see the button on them.
- decision: the menu design reference picture stays unstored (privacy decision in the schema); offered as an `approved:` follow-up.
- 2026-12-07 build: Step 0 - drift is `chore(plans)` / ledger / merge commits plus `35caf595` (821 style fix) and `47ae819b` (826 list loader): ok, no conflict.
- 2026-12-07 evidence: `pnpm run build` -> exit 0; `pnpm run test:ci` -> exit 0, TOTAL: 4919 SUCCESS; server vitest of the 9 touched files -> 96 passed.
- 2026-12-07 STOPPED (ESCALATE, scope): 885-9 and the product half of 885-10 need files outside the scope. `product-data.service.ts` `normalizeProduct` drops `sourceFileId`, so the product form button never shows; the AI product save is in `inventory-product-list.component.ts`; the AI recipe photo must travel through `ai-recipe-draft.service.ts` -> `recipe-ai-flow.service.ts` -> `recipe-builder.page.ts`; `generic.js` push-to-master copies `sourceFileId` onto the shared master item; the four models need the field (casts stand in today).
- behaviour: a retry of a stopped file import or sales import reuses the already kept copy - reverse: upload again on every press of save.
- behaviour: a price list's file is also linked to the suppliers that list creates - reverse: drop 'prices' from the suppliers route's purposes.
- behaviour: added `GET /api/v1/files/:id/access` ({ openable, name }) so the button knows if staff may see a product's file and can name it in the tooltip - reverse: remove the route and hide the button from staff everywhere.
- behaviour: `invoice-text` files are treated as money files, like invoices - reverse: take it out of MONEY_SOURCE_PURPOSES.
- behaviour: in past stock counts, a final count that has a recording is not dimmed; the "final" reason sits on its status chip, because a blocked row swallows the button's press - reverse: remove the button from that list.
- The seeded demo product is «עגבנייה» (the plan wrote «עגבניות»); the browser check has no staff login, so the staff half of the [ui] item is covered by the component spec and the server test only.
- 2026-12-07 open: `kit-checks` still reports `default unsaved-changes-on-leave` on `recipe-header.component.ts` (the diff check ignores the plan's exception row). It is a part of the recipe builder page, which has the guard; the rule's `exclude` list in `_shared/product-defaults.md` (outside the scope) is where that is recorded. The same file still says the show-source button is "to be made".
- 2026-12-07 build (run pilot-fix2b): started from the parked commits of run pilot-fix2 (4b278d94, 87c03cb4, dbd80284, cherry-picked clean), then built what was blocked on scope: models, `normalizeProduct`, the AI product and AI recipe photos, push-to-master without the link, the recipe-header line in `_shared/product-defaults.md`.
- behaviour: a photo above the 1.35 MB limit is kept as a smaller copy (longest side 2048 px) instead of not at all - reverse: drop the `downscaleImage` call in `SourceFileService.upload`.
- evidence: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `pnpm run test:ci` -> exit 0, TOTAL: 4922 SUCCESS.
- scope: the 11 paths approved in ask 885-1 are in `main` (5bf198d5) but not in the plan on `orch/pilot-fix2b`, so `scope-check --diff=origin/orch/pilot-fix2b` answers `SCOPE: out` until they are added there. Nothing else is outside the scope.
- evidence: `pnpm run test:server` -> exit 0, Test Files 257 passed (257), Tests 3792 passed (3792), including `server/test/source-file-link.test.js`.
- 2026-12-07 resume: the answer to ask 885-1 put the 11 paths in the plan on `orch/pilot-fix2b` (b847a71a), which settles the `scope:` line above; `node scripts/scope-check.mjs --diff=origin/orch/pilot-fix2b` -> `SCOPE: ok`, exit 0. `kit-checks` -> `ok (6 checks)`, so the 2026-12-07 `open:` line is settled too.
- evidence (resume, merged with the run branch): `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors, 75 warnings); `pnpm run test:ci` -> exit 0, TOTAL: 4922 SUCCESS; `pnpm run test:server` -> exit 0, Test Files 257 passed, Tests 3792 passed.
