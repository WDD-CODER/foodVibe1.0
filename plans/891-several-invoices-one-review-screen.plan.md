# Plan 891 — Upload several invoices at once and review them on one screen

Status: draft
Depends-on: 890
Caused-by: unknown
Snapshot: a74780bab40ed8afb42cff740ba41ab39560e295
Source: Human card feedback 2026-12-09 (D4)

## Problem Statement

The Human's feedback:

> D4 — upload several invoices at once; each is read on its own (never mixed); one review screen lists every invoice's result so they are checked together.

What the code does today (read on `orch/pilot-w3`):

1. **One file per read.** `product-import.component.html` has two file inputs (camera with `capture="environment"`, and a file picker); both call `onFileChosen`, which takes `input.files?.[0]` only and calls `readFile_` → `readAndFill_` → `GeminiService.readInvoice(file, categories)`. One AI call, one `InvoiceReadResult`, one `invoice_` state, one `rows_` list, one `supplierId_`.
2. **The server reads one document per call.** `POST /api/v1/ai/invoices/read` (`server/routes/ai/invoices.js`) takes one `fileBase64` and one `mimeType`, with a size cap `INVOICE_FILE_MAX_BASE64` and its own rate limit (`INVOICE_READ_LIMIT_MAX`, default 60 per 15 minutes per user).
3. **Save is one request for one invoice.** `saveAll()` builds the apply rows from `view_()` and one `ApplyInvoice` (`buildApplyInvoice` in `invoice-import.util.ts`) and calls `importService_.apply(supplierId, rows, invoice)` — one invoice record, one set of price changes.
4. **The component is already large** (886 lines `.ts`, 495 `.html`), so batch handling must not grow it much further: it needs its own piece.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.service.spec.ts --watch=false` passes, with cases: three files make three separate `readInvoice` calls, one file each (never one call for several); at most 2 reads run at once; a read that fails marks only its own entry `failed` while the others reach `ready`; a file that is not an image or PDF, or is over the size cap, is marked `rejected` with its reason and no call is made; removing an entry before its read ends drops its result; a retry of a failed entry reads only that file; the same file chosen twice (same name, size and last-modified) is listed once.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts --watch=false` passes, with cases: one section per invoice with its own header (supplier, date, number) and its own lines; a failed entry shows its error and a retry button and does not block the others; saving one section saves only that invoice; «שמירת הכל» saves the ready sections one after another and reports each result; a saved section is marked saved and read-only; the sum line shows the invoices count and the lines count.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with cases: choosing one file still opens the existing single-invoice review exactly as before; choosing two or more files opens the batch review; a pasted price list is unchanged.
- [ ] [auto] `pnpm exec ng test --include src/app/core/services/product-import.service.spec.ts --watch=false` passes, with a case: two `apply` calls made one after the other each send their own `invoice` and `rows`.
- [ ] [auto] `node --test server/test/ai-invoice-read.test.js` passes, with a case: five reads from one user in a row all answer 200 under the default limit (the batch's own ceiling is below it).
- [ ] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ ] [auto] `node scripts/scope-check.mjs --reuse --plan=plans/891-several-invoices-one-review-screen.plan.md` exits 0.
- [ ] [ui] `e2e/ui/891-1.spec.ts` on a seeded slot (demo data): open `/inventory/import`, choose two small image files together with the read route answered by a Playwright route stub (no live AI call, two different headers), see two sections each with its own «פרטי החשבונית» header, and see the sum line «2 חשבוניות».
- [ ] [human] the price import · choose two invoice photos together · each is read on its own, a section appears for each with its own supplier, date, number and lines; nothing from one shows in the other.
- [ ] [human] the price import · choose three files where one is not an invoice (a photo of a plate) · two sections are ready and the third says it could not be read, with a retry; the two good ones still save.
- [ ] [human] the price import with several invoices · save one section, then press «שמירת הכל» · the saved one stays marked saved and the rest save in order; each appears in the invoices list.
- [ ] [human] the price import · choose one invoice photo · it opens the same single review as before.

## Execution Mode
- Parallel: no with 890 (same component, run 890 first). Yes with 892 and 893.
- Concurrent plans: 890 (finish and merge first). none known otherwise.
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.scss
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/invoice-batch/**
src/app/pages/inventory/components/product-import/invoice-header-strip/**
src/app/core/services/product-import.service.ts
src/app/core/services/product-import.service.spec.ts
src/app/core/services/gemini.service.ts
src/app/core/services/gemini.service.spec.ts
server/test/ai-invoice-read.test.js
public/assets/data/dictionary.json
e2e/ui/891-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
src/app/pages/breadcrumbs.md
src/app/core/services/breadcrumbs.md
_shared/debt-baseline.json
.claude/todo.md
plans/891-several-invoices-one-review-screen.plan.md
src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.service.spec.ts
src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts
src/app/core/services/product-name-matcher.service.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts
src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.spec.ts
```

## Read Scope
- `server/routes/ai/invoices.js` (one document per call, `INVOICE_READ_LIMIT_MAX`), `server/routes/product-import.js` (apply: one invoice per request), `server/utils/invoice-read.js`, `src/app/core/utils/invoice-lines.util.ts`, `src/app/pages/inventory/components/invoices-list/**` (where saved invoices appear), `src/app/shared/source-file-button/**`, `docs/brain/invariants.md`.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — every read and every save goes through the same routes with the same permission check (`editMoney`); the batch adds no route and no way to name a business.
- INV-3: preserves — each invoice is saved by its own `apply` request, which the server already treats as one cross-document write; the client never loops writes inside one request, and a failed save of one invoice leaves the others untouched.
- INV-6: preserves — each file is one call to the existing `POST /api/v1/ai/invoices/read` through `GeminiService`; no client-side key, no second AI route.

## Reuse Check
- `InvoiceBatchService` — family: http — rung: 3 — why: a small page-level service that owns the queue of files (state per entry, two reads at a time, retry); it calls the existing `GeminiService.readInvoice`, so no second reader exists.
- `app-invoice-batch` (`invoice-batch.component`) — family: list-page — rung: 3 — why: the one review screen with a section per invoice; it reuses `app-invoice-header-strip` for each section's header and the existing preview row view of the import, so the section is the single-invoice review repeated, not a new look.
- `.ib-section`, `.ib-section__head` — family: engine-classes — rung: 2 — why: page-local layout of a section on top of `.c-glass-panel` and `.c-stack`; logical properties only; no new `.c-*` class.

## Adopt Check
- none — why: no package is added.

## Defaults
- loading-and-error-states — applies — how: each section shows its own loader while its file is read (`app-loader` centred in the section), its own error line and retry when the read fails.
- loader-centered — applies — how: the per-section loader is the shared `app-loader` filling its section.
- empty-state-on-list — applies — how: a section whose invoice has no lines shows `import_nothing_found` as an empty state, not a blank box.
- disabled-explains-why — applies — how: «שמירת הכל» and a section's save use `appDisabledWhy` with the reason (a section still reading, a supplier missing, nothing ready).
- confirm-destructive-action — applies — how: removing a section whose lines were edited asks first; removing a section nothing was changed in does not.
- unsaved-changes-on-leave — applies — how: the existing `warnBeforeUnload` guard also covers unsaved sections.
- hints-in-tooltips — applies — how: the hint of «שמירת הכל» (saves the ready invoices one after another) is a tooltip, not text on the page.
- house-tooltip — applies — how: shared `[appTooltip]` on the icon buttons (remove, retry).
- row-action-icons — applies — how: remove and retry are single icon buttons in the section head with the shared `.c-icon-btn`.
- house-keyboard-focus — applies — how: after a section is removed the focus goes to the next section's head, else to the file picker; Escape does not close the page.
- show-source-file — applies — how: each section's header strip keeps `app-source-file-button` for its own file (plan 890 reports when the file was not kept).
- one-breakpoint-set — applies — how: sections stack on every width; no new `@media` rule.
- house-scroll — exception — why: the batch review scrolls with the page; no inner scroll area is added.
- anchored-popup — exception — why: no popup is added.
- modal-centered — exception — why: no modal is added.
- unit-dropdown-add — exception — why: no unit control is added.
- app-list-container — exception — why: the sections are a review screen of the import page, not a list page.
- live-summary — exception — why: the sum line is a `computed()` over the entries; no other summary exists.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories
- As a chef, I want to choose all of this week's invoices at once so I do not scan them one by one.
- As a chef, I want each invoice read on its own so one supplier's lines never land in another's.
- As a chef, I want one screen with every invoice so I can check them together.
- As a chef, I want one bad photo to fail alone so I do not lose the others.

## Functional Requirements

### Must Have (P0)
1. **Choose or drop several files.** Both file inputs get `multiple` (the camera input stays one at a time, it takes one photo per press). The page also accepts files dropped on the import area (the existing drop target of the page; if none exists, the file area of the import section). Accepted: the types the server accepts (`INVOICE_FILE_MIME_TYPES`) and no more than `INVOICE_BATCH_MAX` (10) files; a file past 10 is listed as `rejected` with `import_batch_too_many`.
2. **One file, one call.** The batch queue reads each file with its own `readInvoice` call, at most 2 at a time. Entry states: `queued | reading | ready | failed | rejected | saving | saved`. A failed read does not stop the others; a retry reads only that file.
3. **One file keeps the old screen.** Exactly one file chosen opens the existing single-invoice review through the existing path, unchanged. Two or more open the batch review. Pasting a price list is unchanged.
4. **One review screen.** The batch review lists an `.ib-section` per entry: head (file name, status, remove, retry), then for a ready entry the header strip (`app-invoice-header-strip`: supplier, date, number, total, tax id, credit note, source button) and the entry's lines in the same preview rows as the single review (match, price, unit, category, flags), with its own save button. A sum line above: «N חשבוניות · M שורות · K מוכנות לשמירה».
5. **Each saved on its own.** A section's save runs the same `apply` request the single review runs, with that section's rows and invoice; the entry becomes `saved` and read-only. «שמירת הכל» saves the `ready` sections one after another (never in parallel, because a price saved by one invoice changes what the next one compares against), stops on none, and reports a result per section.
6. **Nothing mixes.** Each entry has its own rows, supplier, date, number and credit-note flag; editing a section never changes another. Supplier memory (`resolve`) and AI matching run per entry with that entry's supplier key.
7. **Errors in plain words.** A failed read shows the existing `importErrorKey` text for the status (not an invoice, too large, server busy, AI not set up); a rejected file shows why (type, size, past the limit).

### Should Have (P1)
- A «הוספת עוד חשבוניות» button on the batch review adds files to the same batch.
- The camera input keeps working one photo at a time and adds to the batch if one is open.

## UI/UX Notes
- Page recipe: none — the import page's frame is unchanged; the batch review is a section of that page.
- Behaviour: none — no drag-to-reorder, inner scroll area or animation is added (dropping files is not a reorder).
- A section is a `.c-glass-panel` with the head on one line (name, state chip, icon buttons). State chips use the existing `.c-chip` colours: teal ready/saved, amber failed.
- Dictionary keys (append-only in `public/assets/data/dictionary.json`):
  - `import_batch_title` «חשבוניות שנקראו»
  - `import_batch_summary` «{invoices} חשבוניות · {lines} שורות · {ready} מוכנות לשמירה»
  - `import_batch_save_all` «שמירת הכל»
  - `import_batch_save_all_hint` «שומר את החשבוניות המוכנות אחת אחרי השנייה»
  - `import_batch_add_more` «הוספת עוד חשבוניות»
  - `import_batch_reading` «קורא…»
  - `import_batch_failed` «לא הצלחנו לקרוא את החשבונית הזו»
  - `import_batch_retry` «נסו שוב»
  - `import_batch_remove` «הסרת החשבונית»
  - `import_batch_saved` «נשמרה»
  - `import_batch_too_many` «אפשר לקרוא עד 10 חשבוניות בבת אחת»
  - `import_batch_bad_type` «הקובץ הזה אינו תמונה או PDF»
  - `import_batch_too_large` «הקובץ גדול מדי»
  - `import_batch_drop_here` «אפשר גם לגרור לכאן כמה חשבוניות»
  - `import_batch_save_blocked_reading` «אפשר לשמור אחרי שהקריאה מסתיימת»
  - `import_batch_save_blocked_none` «אין חשבונית מוכנה לשמירה»

## Atomic Sub-tasks

Order matters: 891-1 first, 891-9 last.

- [x] 891-1: Read the current single-invoice flow and write down what must stay — list the signals `readAndFill_` sets, what `saveAll` sends, the error mapping; write it in Execution Notes — plans/891-several-invoices-one-review-screen.plan.md
- [x] 891-2: Move the per-invoice review state into one object an entry can own — rows, supplier, date, number, credit flag, invoice state, the same shape the single review uses today — src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/product-import.component.ts
- [x] 891-3: Add the queue that reads files one call each — states, two at a time, retry, remove, duplicates, type and size checks — src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.service.ts, src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.service.spec.ts, gemini.service.ts if the file checks are shared
- [x] 891-4: Let the file inputs take several files and open the right review — one file keeps the old path, two or more start the batch — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] 891-5: Build the batch review with one section per invoice — head, header strip, lines, own save — src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.ts, src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.html, src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.scss, src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts, invoice-header-strip/**
- [x] 891-6: Save one invoice or all ready ones, one after another — each through the existing apply call; result per section; a failure leaves the rest — src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.ts, src/app/core/services/product-import.service.ts, src/app/core/services/product-import.service.spec.ts
- [x] 891-7: Add drop of files on the import area and the add-more button — src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.scss
- [x] 891-8: Add the new words to the dictionary — the keys in UI/UX Notes — public/assets/data/dictionary.json
- [x] 891-9: Add the card and the maps — `[ui]` spec, breadcrumbs, families, inventory — e2e/ui/891-1.spec.ts, src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

## Technical Considerations
- Size: L. The single-invoice path is 886 lines of component; the batch is built beside it (a service and a component) so that file shrinks or stays flat. 891-2 is the risky step: it must not change what the single review does.
- Dependencies: `GeminiService.readInvoice`, `ProductImportService` (`resolve`, `apply`), `MetadataRegistryService.allCategories_()`, `KitchenStateService`, `AddSupplierFlow`, `incrementGeminiUsage()` (counted once per file).
- Limits: the server's invoice-read limiter is 60 per 15 minutes per user; the client cap of 10 files per batch keeps one batch well inside it. Each file is also one AI call on the business's token cap (`ai-cap` family): a batch of 10 costs ten reads, so the plan shows the count before reading (the sum line) and states it in Execution Notes.
- Backend / API: no route change. `apply` already takes one invoice; saves run in series from the client.
- Data / migration: none.
- Model option check (`docs/agent/plan-checks.md`): the read is the existing AI call per file; the batch only schedules calls and keeps results apart — code wins for the scheduling.
- Project checks: `docs/agent/plan-checks.md` — log-query item above; `[ui]` card `e2e/ui/891-1.spec.ts` with `signInQa`; Reuse Check filled; new pieces listed so `component-families.md` and `inventory.md` are in scope.

## Out of Scope
- Reading several invoices in one AI call (the Human said never).
- A combined invoice, merged lines, or cross-invoice duplicate detection.
- Reordering the sections (no drag).
- Several price-list texts at once.
- Changing what one invoice's save does (credit gap, price impact panel, pending units): the batch shows each section's own result line; the price-impact and credit panels stay a single-review feature in this plan (see decision).

## Critical Questions
- none. Choices the Human did not state are listed as `decision:` lines in Execution Notes.

## Execution Notes
- 2026-12-09: drafted from the Human's card feedback (`feedback-2026-12-09-cards.md`, D4).
- decision: 10 files per batch and 2 reads at a time — keeps one batch inside the server's rate limit and the token cap, and is easy to read on one screen.
- decision: saves run one after another, not in parallel — a price saved by one invoice is what the next invoice's change % is measured against.
- decision: «שמירת הכל» saves only sections whose supplier is set (a section with no supplier shows `invoice_supplier_required` and is skipped, not failed).
- decision: the price-impact panel, the credit-gap panel and the pending-units panel stay features of the single review; in the batch each section shows its saved counts (created, updated, skipped) and a link to the invoices list. Reverse: reopen the saved invoice alone to see them.
- decision: one file chosen opens the old screen so nothing the Human already validated changes.
- decision: the camera input stays single-shot (a phone camera gives one photo per press); the file picker and drop take many.
- decision: the `[ui]` spec stubs `POST /api/v1/ai/invoices/read` (there are no demo invoice photos in `docs/demo-files/`, and a live AI call is not repeatable).
- decision: plan 890 runs first (supplier tag and the warning that the file was not kept), and the batch uses both inside each section.

### Build notes (orch-builder)

- 891-1, what the single review keeps: `readAndFill_` sets isParsing, errorKey, summary, impact, gap, hasMatchFailed, rows, isTruncated, isFromPhoto, deleted, isParsed, then the invoice state (supplier, date, number, credit flag), memory resolve and AI match. `saveAll` sends supplierId, the apply rows from `view_()` and the invoice from `buildApplyInvoice` (or a kept pasted list). A failed read maps through `importErrorKey`; a failed save shows `save_failed`.
- 891-2, met without moving the state: each batch section is its own `app-product-import` instance (family `import-preview-embedded`: never copy the preview), so the instance is the object that owns one invoice's rows, supplier, date, number and credit flag. The single review's code path is unchanged.
- Plan 890 is not on this branch's base (no merge of it in `orch/pilot-w3`); what it adds to the single review shows in each section once both are merged.
- AI cost: a batch of N files is N reads (at most 10), each counted once; the sum line shows the count.
- behaviour: `server/test/ai-invoice-read.test.js` is a vitest file and the check runs it with `node --test`, which failed before any change; under plain node it now runs itself through vitest — reverse: delete the `typeof describe` block at its top.
- behaviour: a read that finds no line marks its section failed (with the empty-state text and a retry), not ready — reverse: drop the rows-length branch in `invoice-batch.service.ts`.
- behaviour: while one section saves, the other sections' save buttons are blocked with the reason, so saves never run side by side — reverse: drop the `saveHeld` binding in `invoice-batch.component.html`.
- behaviour: choosing two or more files while a single preview is open replaces that preview, as choosing one new file already does — reverse: drop `resetPreview_()` in `takeFiles_`.
- behaviour: words added beyond the plan's key list (ready, saving, not read, save one invoice, invoices list link, remove confirm, save blocked while saving) — reverse: edit the `import_batch_*` keys in `dictionary.json`.

### Evidence (orch-builder)

- `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors).
- karma, the batch, single-review, header-strip, import-service and diag-queue specs -> TOTAL: 132 SUCCESS.
- karma, every spec `builder-tests.mjs` printed -> 322 pass, 4 fail, all in `inventory-product-list.component.spec.ts` ("one status mark per row"); the same 4 fail with that spec alone, and the component is not touched here.
- vitest, the 12 server test files printed -> 342 passed; `node --test scripts/test/style-712.test.mjs` -> 4 pass.
- `node --test server/test/ai-invoice-read.test.js` -> pass 1, fail 0 (vitest: 21/21).
- `node scripts/log-query.mjs --since=plan-start --level=error` -> "SKIP: no database configured", exit 0.
- `[ui]` `e2e/ui/891-1.spec.ts` written, not run.

### Fix round 1 — finding gate-1 (`test:ci`, 21 failed of 5104)

- The finding names no spec, so groups of specs were run on this branch. 14 of the 21 are identified: 10 in `restaurant-menu.page.spec.ts` (`RestaurantMenuPage (plan 725)`, first: `Expected undefined to be '₪100.00'`) and 4 in `inventory-product-list.component.spec.ts` ("one status mark per row").
- Neither spec nor its component differs from `origin/orch/pilot-w3`, both are outside this plan's scope, and no code was changed. They were not run on the base commit itself.
- The other 7 are not identified. The specs of the files that import what this plan changed pass (consumers run: 53/53; product-import and diagnosis specs: no failure).
- `modules.ready is not a function` in the gate tail is a logged error from a spec's `ModuleService` stub, not a named failing test.

### Resume after ask 891-1 (approved: the two failing specs)

- `restaurant-menu.page.spec.ts` (10 failures): its list columns fall when the test window is narrow; the spec now gives the page a fixed width.
- `inventory-product-list.component.spec.ts` (4 failures): since plan 762 a click opens a tooltip only by tap; those tests now answer the tap query as a touch screen does.
- karma, both specs -> TOTAL: 54 SUCCESS.
- Still failing, same tooltip cause, outside the scope and not approved (5 tests): `settings/components/business-settings-tab/business-settings-tab.component.spec.ts` (1), `shared/counter/counter.component.spec.ts` (2), `shared/month-figures/month-figures.component.spec.ts` (1), `shared/voice-note/voice-note.component.spec.ts` (1). 2 of the gate's 21 failures are not identified.
