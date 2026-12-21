# Plan 944 — Price-list and invoice import rows: pick a unit, say why a row is held back, keep the chosen supplier, match short names, store real categories

Status: draft
Track: fix
Depends-on: 933
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-31 (findings F-018, F-135, F-139, F-044, F-064, F-137, F-138)

## Problem Statement

A client brings a supplier's price file ("ייבוא מקובץ", `/inventory/import-file`) or scans an invoice ("ייבוא", `/inventory/import`), and the import rows trip her up in seven small ways. All are minor, but together they make the import something to fight with:

- [F-018](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-018.md): a price file with no unit column (`שם מוצר,מחיר,כמות במארז`: parmesan 120, feta 50, eggs 36 per pack of 30) makes every row "דורש בדיקה — היחידה לא מוכרת — יש לתקן בקובץ"; the screen has no unit picker and shows the English keys `unit` and `kg` in the unit column.
- [F-135](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-135.md): oil and cream quoted per litre are held back because the starter products are kept in grams; the row says only "היחידה לא מתאימה ליחידת המוצר", never which unit the product is kept in, and has no way forward.
- [F-139](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-139.md): a file with a pack-quantity column quoting the price per sack shows `אורז בסמטי kg 262.5` (25 times too much) unless the small box "המחיר בקובץ הוא למארז" is ticked; nothing warns, and save is enabled.
- [F-044](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-044.md): scanning a receipt throws away the supplier the chef picked first: the strip shows the printed `השוק הסיטונאי` with "ספק לא קיים" although the business has `השוק הסיטונאי - פתח תקווה`; the same for `בשר הגליל בע״מ` against `בשר הגליל`.
- [F-064](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-064.md): the invoice line `תפו״א` is not matched to `תפוחי אדמה`; the row says "חדש", so saving as it stands adds a second potato product and loses the price rise.
- [F-137](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-137.md): products imported from a file store the typed category word (`ירקות`) while the kit's products store the key (`vegetables`); the "ירקות" filter chip does not find them.
- [F-138](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-138.md): the result line "נשמרו: 2 חדשים, 0 עודכנו, 0 דולגו" hides the rows it left out, a supplier named only on a held-back row is still created (51 suppliers instead of 50, with no product under it), and the preview's supplier cell stays empty when the supplier comes from the file-wide box.

Cause found in the code (all on the snapshot):
- `cleanProductRows` (`src/app/core/utils/import-file.util.ts`) gives a row with no unit word the reason `unit_unknown` and the unit `unit`; the preview in `FileImportComponent` shows `p.baseUnit` raw and offers no unit control. `classifyProductRow` returns only the reason `unit_mismatch`, not the product's unit.
- `pricePerPack_` in `FileImportComponent` starts `false` whatever the file holds.
- `ProductImportComponent.setInvoiceFrom_` runs `this.supplierId_.set(state.suggestedSupplierId)`, which is `''` when the read did not recognise the supplier, so the chef's pick is overwritten.
- `matchProductName` (`src/app/core/utils/product-name-match.util.ts`) folds plural and spelling variants but does not know an abbreviation written with a gershayim; the AI step ran and linked nothing for this row.
- `saveProducts_` sends `r.category` as typed; the invoice import resolves it to a key first (`resolveCategories_`), the file import does not. The server stores what it is sent (`server/routes/product-import.js`).
- `newSupplierNames_` takes every previewed row that `isSendable` (blocking reasons only), including rows `classifyProductRow` holds back; `saveClients_` and `saveSuppliers_` do not add the held-back rows to `skipped` (`saveProducts_` does).

## Goals & Success Criteria

Goal: an owner's price file or scanned invoice lands as the file says: every row has a unit she can pick, a held-back row says why, her supplier and categories are kept, and the result line names what it left out. Findings: [F-018](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-018.md), [F-135](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-135.md), [F-139](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-139.md), [F-044](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-044.md), [F-064](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-064.md), [F-137](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-137.md), [F-138](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-138.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/import-file.util.spec.ts` → passes with new cases: the file of F-018 (`גבינת פרמזן,120,1`, `גבינת פטה,50,1`, `ביצים L,36,30`, no unit column) with a whole-file unit `kg` and the row unit of the eggs set to `unit` has no `unit_unknown`, prices 120, 50 and 1.2 (36 ÷ 30); a file-wide unit never overrides a unit word the file has; `classifyProductRow` of an oil row in `liter` against a product kept in `gram` returns `unit_mismatch` with `productUnit: 'gram'` (F-135); the pack-price default is true for a file whose pack-quantity column is mapped and holds a number above 1 and false otherwise, and with it the rice (262.5, pack 25), sugar (130, 25), lemon (80, 10) and cabbage (54, 12) rows read 10.5, 5.2, 8 and 4.5 (F-139).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/file-import/file-import.component.spec.ts` → passes with new cases: a row with an unknown unit shows a unit picker and picking `kg` makes it saveable; the held-back oil row shows "המוצר נשמר ב־גרם והמחיר בקובץ ל־ליטר"; the unit column shows Hebrew names (ק"ג, יחידה), never `kg` or `unit`; a file with a pack-quantity column starts with "המחיר בקובץ הוא למארז" ticked and the owner can untick it; an import of `ירקות`, `קפואים`, `יבשים` sends the keys `vegetables`, `frozen`, `dry`; the clients file with 4 rows, 2 of them blocked (a repeated phone, no phone), ends with "נשמרו: 2 חדשים, 0 עודכנו, 2 דולגו" and names the 2 rows left out; a supplier named only on a held-back row is not created; the supplier chosen in the file-wide box is shown in the preview's supplier cell.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/product-name-match.util.spec.ts` → passes with new cases: `תפו״א` matches `תפוחי אדמה` (kind `variant`) among products `תפוחי אדמה`, `עגבניות`, `בצל`; with `תפוזים אדומים` also in the list the answer is `ambiguous` (never picked silently); a name with no gershayim behaves as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` → passes with new cases: the chef picks `השוק הסיטונאי - פתח תקווה`, then a read returns the printed supplier `השוק הסיטונאי` with no recognised id → the picked supplier stays and the strip shows no "ספק לא קיים"; with no pick, `השוק הסיטונאי` suggests the one supplier whose name starts with it, `בשר הגליל בע״מ` suggests `בשר הגליל`, and two suppliers that both start with the printed name suggest none.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Page "ייבוא מקובץ" (`/inventory/import-file`) · choose a price file with no unit column · each row shows a unit picker, picking a unit makes the row saveable, and no English `unit` or `kg` is shown.
- [human] Page "ייבוא מקובץ" · choose `docs/demo-files/price-list-other-columns.xlsx` · the box "המחיר בקובץ הוא למארז" is already ticked and the rice row reads 10.5; the oil row says which unit the product is kept in.
- [human] Page "ייבוא" (`/inventory/import`) · pick a supplier first, then scan a receipt whose header names a shorter supplier · the supplier you picked is still selected after the scan and the line `תפו״א` is linked to the potatoes.

Proved later by (Phase 3, run by the loop, not the builder): kept script rs-d02 (truth rows RS-D02-12, RS-D02-13, RS-D02-14: the three prices 120.00, 50.00 and 1.20 and three savable rows), kept script ct-d02 (truth row CT-D02-15: the supplier of the receipt), kept script rs-d08 (truth row RS-D08-02: the potato line linked with the rise flag). No kept script covers F-135, F-139, F-137 and F-138. New check row F-135: import `docs/demo-files/price-list-hebrew.csv` and read the row `שמן חמניות` → expected the row names the unit the product is kept in and offers a unit to pick. New check row F-139: choose `docs/demo-files/price-list-other-columns.xlsx` and read the preview without touching any box → expected `אורז בסמטי` reads 10.5 and the pack-price box is ticked. New check row F-137: import `docs/demo-files/price-list-hebrew.csv`, open "מוצרים" and press the chip "ירקות" → expected the imported vegetable rows are listed and counted in the chip. New check row F-138: import `docs/demo-files/clients-b.csv` and save → expected the result line reads "נשמרו: 2 חדשים, 0 עודכנו, 2 דולגו" and names the 2 rows left out.

## Execution Mode
- Parallel: no.
- Concurrent plans: 933 (same name-matching util; this plan runs after it), 926, 929, 930, 937 (all edit `product-import.component.ts`; different functions).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/import-file.util.ts
src/app/core/utils/import-file.util.spec.ts
src/app/pages/inventory/components/file-import/file-import.component.ts
src/app/pages/inventory/components/file-import/file-import.component.html
src/app/pages/inventory/components/file-import/file-import.component.spec.ts
src/app/core/utils/product-name-match.util.ts
src/app/core/utils/product-name-match.util.spec.ts
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-5: preserves — a category typed in a file is resolved to the existing taxonomy key through the same lookup the invoice import uses (`TranslationService.resolveCategory`); a word with no key stays as typed, as today.
- INV-none: preserves — no route, schema or tenancy rule changes; the server import route is untouched.

## Reuse Check

- none — the unit picker reuses the shared custom select the page already uses for the column boxes; the near-name supplier suggestion is a small function in the existing `invoice-import.util.ts`; the abbreviation rule is a new tier inside the existing `matchProductName`. No new component, pipe, service or class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: the file-import page keeps its own leave warning (`warnBeforeUnload`); this plan adds no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: the held-back reason is plain text in the row, not a hover hint
- unit-dropdown-add — exception — why: the row picker offers the five base units only; adding a unit stays on the product form (a file row is read in base units)
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: the save button already explains itself through `saveWhy_`; unchanged
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: the row picker is the shared select, which already opens down
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no new AI call; the existing name-matching call is unchanged
- show-source-file — exception — why: the existing source-file button is unchanged

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want to pick the unit of a price-file row myself so that a file without a unit column still imports.
- As a chef, I want a held-back row to say why and which unit the product is kept in so that I know what to change.
- As a chef, I want the supplier I picked to stay after I scan a receipt so that the prices go to the right supplier.
- As a chef, I want the invoice's short name for potatoes to find my potatoes so that the price rise is recorded.

## Functional Requirements

### Must Have (P0)
- [ ] A row with no or an unknown unit gets a unit picker; a whole-file unit box covers a file with no unit column; the unit column shows Hebrew names.
- [ ] A row held back for a unit mismatch names the unit the product is kept in and the unit of the file.
- [ ] The pack-price box starts ticked when the file maps a pack quantity above 1; the owner can untick it.
- [ ] A supplier the chef picked before a scan stays picked; with none picked, a unique near-name supplier is suggested.
- [ ] `תפו״א`-style abbreviations match a unique product; two candidates stay "ambiguous".
- [ ] A category typed in a file is stored as the taxonomy key when one exists.
- [ ] The result line counts every row not saved and names them; a supplier is created only for a saved row.

### Should Have (P1)
- [ ] The preview's supplier cell shows the file-wide supplier.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change on either page; a picker in the unit cell, one select in the columns panel (file-wide unit), one line in the result.
- New dictionary keys (append): `file_import_unit_for_file`: "יחידה לכל הקובץ"; `file_import_pick_unit`: "בחרו יחידה"; `file_import_reason_unit_mismatch_named`: "המוצר נשמר ב־{product} והמחיר בקובץ ל־{file}"; `file_import_left_out`: "לא נשמרו: {names}"; `file_import_left_out_more`: "ועוד {n}"; `file_import_pack_auto_hint`: "בקובץ יש כמות במארז, אז המחיר חולק בה. אפשר לבטל בתיבה".
- The picker lists the five base units with their Hebrew names (the existing unit keys); the unit column never prints a raw key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let a price-file row take a unit from the owner — extend the row cleaning with a whole-file unit and per-row units (used only when the file gives no readable unit), and let `classifyProductRow` return the unit the product is kept in with a unit mismatch — src/app/core/utils/import-file.util.ts
- [x] A2: Decide the pack-price default from the file — a small function that says true when a pack-quantity column is mapped and some row holds a number above 1 — src/app/core/utils/import-file.util.ts
- [x] A3: Prove A1 and A2 with the numbers of F-018, F-135 and F-139 — src/app/core/utils/import-file.util.spec.ts
- [x] A4: Show the unit picker, the named reason and the Hebrew unit in the file-import preview, and start the pack-price box from the file — the file-wide unit select next to the supplier box, a picker in the unit cell of a row with a unit problem, the supplier name in the preview cell, the box ticked by A2 until the owner touches it — src/app/pages/inventory/components/file-import/file-import.component.ts, src/app/pages/inventory/components/file-import/file-import.component.html
- [x] A5: Store the real category key and tell what the save left out — resolve each typed category to its key before sending, count held-back rows as skipped for clients and suppliers too, list their names in the result line, create a new supplier only for a row that is saved — src/app/pages/inventory/components/file-import/file-import.component.ts, src/app/pages/inventory/components/file-import/file-import.component.html
- [x] A6: Prove the file-import screen with the findings' files — specs listed in the second Done-when item — src/app/pages/inventory/components/file-import/file-import.component.spec.ts
- [x] A7: Match an abbreviation written with a gershayim to the one product it stands for — a new tier in the name matcher: the letters before the mark begin the first word and the letters after it begin the second, one fit gives a variant match, two fits stay ambiguous — src/app/core/utils/product-name-match.util.ts, src/app/core/utils/product-name-match.util.spec.ts
- [x] A8: Keep the supplier the chef picked when a receipt is scanned — keep a picked id; with none picked take the recognised one, else a unique near-name supplier (company suffix and quotes ignored, one name starting with the other) — src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/product-import.component.ts
- [x] A9: Prove the supplier cases of F-044 — the picked supplier stays, the near-name suggestions and the two-fit case — src/app/pages/inventory/components/product-import/product-import.component.spec.ts

## Technical Considerations
- Client only; the server import route and its tests stay as they are (the category key and the held-back rows are decided before the call).
- **Model option (plan-checks, Dandan 2026-11-28) — for the short name `תפו״א` (F-064).** The input is messy (a supplier's own spelling) and the answer needs understanding, so the two options side by side:

  | | A. Code rule (the letters around a gershayim begin two words) | B. The model (the existing one-call name matcher, `POST /ai/match-product-names`) |
  | --- | --- | --- |
  | Result quality | right for the `X״Y` shape, e.g. `תפו״א` → `תפוחי אדמה`; says nothing about other short forms | handles any short form in principle, but on this very row it returned nothing (F-064) |
  | Cost per use / per month | none | one call per scan already happens for the names the code could not settle; it counts 1 against the 300 monthly calls (R-D15); no extra call is added by this plan |
  | Speed | instant, in the browser | about 1 s |
  | When wrong | two fits stay "ambiguous" and nothing is linked silently; one wrong fit needs two products with those letters | links nothing or the wrong product; the row shows "חדש" and the owner can type the name |

  Recommended: a mix. The code rule runs first (certain, free, never silent on two fits); what it cannot settle still goes to the existing model call, whose answer the code already checks (positions inside the sent lists only). The model is not asked more, so the cost does not change. Not run on a real example here (no model call may be made while planning); if Dandan wants the model's side tried first, the prompt to paste into the Gemini app is the text of `PRODUCT_MATCH_SYSTEM_PROMPT` in `server/routes/ai.js` followed by `NAMES:` / `0. "תפו״א" (kg)` and `PRODUCTS:` / `0. "תפוחי אדמה" (kg)`, `1. "תפוזים אדומים" (kg)`, `2. "בצל" (kg)`.
- The unit picker never writes a unit on a product: it sets the base unit of the row the same way a unit cell in the file would.
- The near-name supplier suggestion is a suggestion on the strip, never a silent save: the chef still sees the supplier and can change it; with the chef's own pick nothing is replaced.

## Out of Scope
- The sales import result ("נשמרו 8 ימים" with 6 unlinked names, F-138 last bullet): another page and another service; named in Execution Notes for a follow-up.
- A density (litre to gram) for oil and cream: the app does not guess; the owner picks the unit of the row.
- A `ק"ג` written without quotes that splits a CSV line (F-018 side note): a corner of the file reader, not the import rows.
- Changing the starter products' units (F-010, cause C-17).
- The AI prompt for name matching (server `ai.js`, plan 936's file).

## Critical Questions
- Q: Is a price per litre of a product kept in grams converted (1 litre = 1 kg)? A: decided by Planner (recommended): no. The row says which unit the product is kept in and lets the owner pick the unit of the row; she decides that her oil is priced "per kg". Silent density guesses would put wrong money in recipes.
- Q: Tick the pack-price box by default (F-139 offers "start ticked" or "warn")? A: decided by Planner (recommended): start ticked when the pack-quantity column holds a number above 1, with a one-line hint and a box the owner can untick. A file whose price is per unit but which also lists a pack size is the rare case; the cost of the wrong default the other way is a price 25 times too high.
- Q: Use the picked supplier or the recognised one when they differ? A: decided by Planner (recommended): the picked one; the owner chose it on purpose. The recognised one fills the box only when nothing was picked.
- Q: Match short names with the model or a rule? A: decided by Planner (recommended): a rule first, the existing model call for the rest (see the Model option table).

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-31.
- behaviour: the row unit picker and the file-wide unit apply only to rows whose file gives no readable unit; a unit written in the file always wins.
- behaviour: the unit column shows Hebrew unit names through the existing unit labels; the stored value stays the key.
- behaviour: a category word with no taxonomy key is saved as typed, exactly as before (no new key is created by a file import).
- behaviour: the result line lists up to 5 names left out and then "ועוד {n}".
- behaviour: a supplier named in the file is created only when at least one of its rows is saved.
- size: 10 files (0 new, 10 changed) plus the dictionary hotspot, across two pages and two utils for seven findings of one cause (messy import rows); kept as one plan (no spare number). Suggested run order inside the plan: A1-A3, A4-A6, A7, A8-A9.
- Overlap: 933 edits the same name-matching util and spec (this plan depends on it); 926, 929, 930, 937 and 883 edit other functions of `product-import.component.ts`; 920 adds cases to `import-file.util.spec.ts` (append-only, no shared case).
- Follow-up not planned here: the sales import's result line ("6 לא מקושרים" left out of "נשמרו 8 ימים").
- evidence: focused specs (import-file.util, product-name-match.util, file-import.component, product-import.component, diag-invoice-queue) -> exit 0 each; `pnpm run build` -> exit 0; kit-manifest, kit-checks, override, lint:icons, lint:no-native-select, plan-ledger, breadcrumbs, ci-scope, log-query -> exit 0. scope-check against the stale local origin ref lists other plans' files, none from this diff.
- behaviour: a unit the owner picks on a row wins over the file's unit word (a held-back unit mismatch needs a way forward); the file-wide unit never overrides a file unit word — reverse: ignore rowUnits when the row has a readable unit word.
- behaviour: when a supplier is chosen (picked, recognised or near-name), the invoice state's suggestedSupplierId is set to it so the strip hides "ספק לא קיים" (the strip html is out of scope); side effect: the "filled by AI" chip also shows on a picked supplier — reverse: add a separate flag to the strip html.
- seen: the sales import result line hides unlinked names (out of scope, named above).
