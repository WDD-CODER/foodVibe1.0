# Plan 877 — Fixes the card pre-check found: price-list import, price-list export, the live prep-sheet banner

Status: draft
Depends-on: 876
Snapshot: 303ec4e8

## Problem Statement

The first agent pre-check of the pilot cards (2026-12-06, slot 3, orch/pilot-demo, QA demo data) found:

1. **Price-list import drops changes (849).** `docs/demo-files/price-list-hebrew.csv`: the preview says «2 חדשים · 6 שינוי מחיר · 2 ללא שינוי · 2 דורשות בדיקה»; after «ייבוא לרשימה» the result says «נשמרו: 4 חדשים, 4 עודכנו, 4 דולגו». Four price changes (שמן חמניות, חמאה, שמנת מתוקה, בטטה) are not saved, the two «דורשות בדיקה» rows (unknown unit) are created as new products anyway, and the counts do not match the preview.
2. **The exported price list does not re-import as "unchanged" (849).** «הורדת רשימת מחירים» writes several rows per product (e.g. «בצל צהוב» 4 rows, prices 10/10/10/25, supplier cell empty); re-importing it marks 3269 of 4352 rows «כבר מופיע בקובץ».
3. **Live prep sheet says "the event changed" right after saving (848).** /prep-sheets shows «האירוע השתנה אחרי שמירת הדף» immediately after «שמירה כדף הכנה חי» with nothing changed, and still after «עדכון הדף החי».
4. **A product's edit page cannot be opened by its URL.** `/inventory/edit/qa_prod_tomato` typed or reloaded lands on the products list; it opens only when clicked from the list.

Also found (cards and data, no app bug): card ⑦ cannot show a frozen dish cost on `/restaurant-menu/sales`; every seeded event has equipment so card ㉛ («אין עדיין מה להעמיס…») cannot be reproduced; no seeded invoice has VAT 0, so the 2-row export case is untested; the 853-1 UI spec clicks an ambiguous «שמירה» (5 matches on demo data).

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/import-file.util.spec.ts --include src/app/core/services/product-import.service.spec.ts --watch=false` passes, with new cases: (a) a preview's counts equal the apply result's counts for the same rows; (b) a row whose price changed is saved as a change; (c) a «דורש בדיקה» row is not created on apply; (d) `priceListCsv` writes one row per product × supplier source and re-parsing its output previews every row as unchanged.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/menu-intelligence/components/prep-sheets/prep-sheets.component.spec.ts --include src/app/pages/prep-day/prep-day.page.spec.ts --watch=false` passes, with a case: a sheet saved (or updated) from an event shows no "event changed" note until the event's `updatedAt` is later than the sheet's `eventUpdatedAt`.
- [ ] [auto] `node --test server/test/seed-pilot-demo.test.js server/test/seed-qa-business.test.js` passes, with the seed now holding one event with no equipment at all and one invoice with `vatIncluded: false` from a supplier with no tax id (VAT 0 case).
- [ ] [ui] `e2e/ui/877-1.spec.ts` against a seeded slot: import `docs/demo-files/price-list-hebrew.csv` → the result line equals the preview counts; reloading `/inventory/edit/qa_prod_tomato` shows the product form; `/prep-sheets` right after a save shows no «האירוע השתנה אחרי שמירת הדף».
- [ ] [auto] `e2e/ui/853-1.spec.ts` clicks the «שמירה» of the row it edited (scoped to that row), not the first of the page.
- [ ] [human] On the demo owner: import the Hebrew price list and then the downloaded price list; both results read right.

## Execution Mode
- Parallel: yes with server-only plans.
- Concurrent plans: none (its own run `pilot-fix1`, cut from the `orch/pilot-demo` tip).
- Isolated DB: no.

## Read-Write Scope

```scope
src/app/core/utils/import-file.util.ts
src/app/core/utils/import-file.util.spec.ts
src/app/core/services/product-import.service.ts
src/app/core/services/product-import.service.spec.ts
src/app/pages/inventory/components/file-import/**
src/app/pages/menu-intelligence/components/prep-sheets/**
src/app/pages/prep-day/**
src/app/core/services/prep-sheet.service.ts
src/app/core/services/prep-sheet.service.spec.ts
server/routes/prep-sheets.js
server/routes/product-import.js
server/test/prep-sheets.test.js
src/app/app.routes.ts
src/app/pages/inventory/**
src/app/core/guards/**
server/scripts/lib/demo-pilot-data.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
docs/demo-files/**
e2e/ui/877-1.spec.ts
e2e/ui/853-1.spec.ts
public/assets/data/dictionary.json
docs/brain/remarks/**
.claude/todo.md
plans/877-pilot-precheck-fixes.plan.md
src/app/core/components/header/header.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope
- `C:\Users\danwe\Documents\foodvibe-pilot-audit\precheck-flows-2026-12-06.md` is local; the findings are copied in the Problem Statement.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — `src/app/pages/inventory/**` reaches files named *ai* only through the glob; no AI call is added or moved.

## Reuse Check
- none — why: fixes inside existing utils, services and components; no new shared piece.

## Adopt Check
- none — why: no package is added.

## Defaults
- none triggered beyond what the touched screens already follow.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## Functional Requirements

1. Import apply uses the same row classification as the preview; counts in the result line equal the preview's. A «דורש בדיקה» row is never saved until fixed in the preview.
2. `priceListCsv`: one row per product and supplier source, with the supplier's name filled; a product with no supplier source gets one row with an empty supplier. Re-importing the file it writes previews all rows «ללא שינוי».
3. The live prep-sheet "event changed" note compares the event's `updatedAt` with the sheet's saved `eventUpdatedAt`; saving and updating store the event's current `updatedAt` (after the event's own save), so a fresh sheet shows no note.
4. Reloading or opening `/inventory/edit/:id` directly shows the product form (find what sends it to the list — a guard, a resolver or a missing state — and fix the cause; write it in Execution Notes).
5. Seed: add one event with no menu equipment and no equipment rules reaching it (`«דמו — אירוע בלי ציוד»`), and one invoice with `vatIncluded: false`, no `supplierTaxId`.
6. 853-1 spec: scope its «שמירה» click to the edited row.

## Atomic Sub-tasks

- [x] 877-1: Save every price change the import preview shows, and keep rows that need review out — import-file.util, product-import service, file-import page — src/app/core/utils/import-file.util.ts, src/app/core/services/product-import.service.ts
- [x] 877-2: Make the downloaded price list re-import as unchanged — one row per product and supplier — src/app/core/utils/import-file.util.ts
- [x] 877-3: Stop the live prep sheet saying the event changed right after it was saved — prep-sheets component, prep-day page, prep-sheet service — src/app/pages/menu-intelligence/components/prep-sheets/**, src/app/pages/prep-day/**
- [x] 877-4: Let a product's edit page open from its own address — src/app/app.routes.ts, src/app/pages/inventory/**
- [x] 877-5: Add the missing demo cases — an event with no equipment and an invoice without VAT — server/scripts/lib/demo-pilot-data.js
- [x] 877-6: Make the equipment-return UI test click the right save button — e2e/ui/853-1.spec.ts

## Technical Considerations
- Finding 4 may predate the pilot; fix it anyway (cards link to edit pages).

## Out of Scope
- Card wording (the Planner rewrites cards ⑦ ㉒ ㉔ ㉛ itself); the frozen dish cost display on the sales page (card ⑦ — ask the Human whether it should exist).

## Critical Questions
- none.

## Execution Notes
- 2026-12-06: written from the agent pre-check trial (27 pass / 4 fail / 4 card-wrong / 1 skip of 36 cards).
- 2026-12-07 (builder): 877-1/2 — preview and save share `classifyProductRow` (import-file.util); rows with any reason (incl. unknown unit, and a matched product in another unit family = `unit_mismatch`) are not sent and count as skipped. The export already wrote one row per source; the re-import failed because the duplicate check used the name only — with a supplier column it is now name + supplier.
- 877-3: the sheet stored `event.updatedAt ?? 0` from the open copy; it now stores the newest `updatedAt` of the stored event (MenuEventDataService) and the open copy, and the live page shows no note for a sheet with `eventUpdatedAt` 0.
- 877-4 cause: `productResolver` ran before the products were loaded (reload / typed URL) and redirected to the list; a route-level `productAfterLoadResolver` in app.routes.ts awaits `ProductDataService.ensureLoaded()` first.
- 877-5: equipment rules of the demo set now start at minQuantity 0 (a rule with a minimum reached every event, so no event could have an empty loading list); new event «דמו — אירוע בלי ציוד» (guests 0, no dishes) and invoice inv_7 (`vatIncluded: false`, no tax id). Counts in the two seed tests updated.
- 877-6: 853-1 clicks «שמירה» inside the row holding «חסר מנגל פחמים».
- Checks: pnpm run build → 0; pnpm run lint → 0 errors; pnpm run test:ci → 4675 SUCCESS; node --test seed tests → 14 pass. [ui] 877-1 written, not run.
