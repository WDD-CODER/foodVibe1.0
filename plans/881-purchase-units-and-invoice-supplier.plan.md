# Plan 881 — One purchase-unit model with suppliers and barcode, unit mismatches become new purchase units, and the invoice import picks the supplier

Status: draft
Depends-on: 885
Snapshot: d52b2a5a

## Problem Statement

Card feedback of 2026-12-06 (orch/pilot-w2cat @ 2cf86be) and the receipt pre-check of 2026-12-07 found four linked defects in how a product is bought and how an invoice is imported.

1. **㉕ (843 supplier pack) — a second kind of purchase unit.** Plan 843 added a «אריזה אצל הספק» block under each supplier price (`supplier-prices.component.*`, `ProductSource.packSize/packUnit/packPrice/sku/supplierProductName`). The Human: «this should be another kind of "new purchase unit" and it needs to also carry a specific supplier or many suppliers' names as a multi-select. It should be a chip the width of its content; once selected it opens a container with all the inputs and the chip turns active green-teal. The "size of" needs a unit select (10 kg or 10 liter or whatever unit from the measurement-unit dropdown) — one select, not multi. When saved it sits as another "new purchase unit". Size the input containers down so it is not too high next to the purchase-unit container. It should change the price only of the specific pack. Why do we need this feature? I don't get the difference from the new purchase price — it's the same, with a barcode. Maybe add barcode to the regular one and that's it?» And: «`supplier-prices__error` — this needs to show in the name input or as a proper small red form notice close to the container.» Decision (Human): `pack = purchase unit`.
2. **㉙ (843 carton price guard) — a unit mismatch must become a purchase unit.** Today a matched row whose unit family differs from the product's («30 יחידה» against kg) is only held and skipped (`unit_mismatch`). The Human: «in import, if the product already exists with a different measurement unit … it should create for "קמח לבן" another purchase unit, save that the purchase unit exists and is waiting to be completed (how much one new unit is in the old unit: kg, liter…). Real life: milk always comes on the invoice as carton and one day in bags — the system should fit it correctly and easily; /imports should suggest making it a new purchase unit.»
3. **Invoice price import — no supplier chosen.** «Imported a cauliflower price by text; it showed the rise and I saved; the product price did not change — it went only into price history («ספק שנמחק … 100.00 … ייבוא») because no supplier was chosen. Wanted: the import shows the rise against the product's average price and lets me choose which supplier the update applies to; if the AI reads the supplier from the invoice it fills it (marked as done by AI) and compares with that supplier's price; if not found, it labels the change vs the average and offers "no supplier" in the same supplier select; choosing a supplier shows the difference vs that supplier's old price; applying changes that supplier's price on the product; "no supplier" saves it under a "no supplier" tag the user can change later.» Cause: with no supplier the server writes a hidden `supplierId: ''` source (`server/routes/product-import.js`, `sourceKey = supplierId ?? ''`); `chooseSupplier` ignores that source while any named supplier is priced, and the price-history page prints it as «ספק שנמחק» (`price_history_deleted_supplier`).
4. **Receipt pre-check (batch 2, slot 3).** The photo reader showed the printed supplier («על החשבונית: … ח.פ. 514892015») but left «ללא ספק». A credit note («החזרה», total −193.75) was read as a purchase (`cleanPrintedLines` and `positive()` in `server/utils/invoice-read.js` drop every negative number). The review screen shows no quantities, totals or VAT of the invoice.

## Goals & Success Criteria

Done when:

- [ ] [auto] `pnpm run build` passes.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-form/product-form.component.spec.ts --watch=false` passes, with cases: a purchase unit can hold suppliers and a barcode; a bad barcode shows the small red notice next to the field; a pending unit opens as a row that needs its amount.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.spec.ts --watch=false` passes: the pack helpers are gone and `buildSources` writes only supplier and price.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/product-import/product-import.component.spec.ts --watch=false` passes, with cases for 881-5 to 881-10 (mismatch row offers a new purchase unit; supplier select pre-filled and marked «מולא ע״י AI»; difference against the chosen supplier or the average; «ללא ספק» in the same select; credit note marked; totals and VAT shown).
- [ ] [auto] `pnpm exec ng test --include src/app/core/utils/supplier-orders.util.spec.ts --watch=false` passes: order rounding reads the purchase unit that lists the supplier, and still reads a legacy source pack.
- [ ] [auto] `pnpm exec ng test --include src/app/pages/inventory/components/price-history/price-history.component.spec.ts --watch=false` passes: a no-supplier group reads «ללא ספק», never «ספק שנמחק».
- [ ] [auto] `pnpm run test:server` passes, including `server/test/migration-0013-supplier-packs.test.js` (a source with a pack becomes a purchase unit; a second run changes nothing), `server/test/product-import-units.test.js` (mismatch row writes a pending unit; a row with an amount writes a complete unit and a per-base price), `server/test/product-import-route.test.js` (a row with `supplierId` changes that supplier's price; no supplier writes the no-supplier source), `server/test/ai-invoice-read.test.js` (credit note, totals, VAT) and `server/test/seed-pilot-demo.test.js` / `server/test/seed-qa-business.test.js` (the new demo rows).
- [ ] [auto] `node scripts/scope-check.mjs --arch --plan=plans/881-purchase-units-and-invoice-supplier.plan.md` passes.
- [ ] [ui] `e2e/ui/881-1.spec.ts` on a seeded slot: on the demo product open «ספקים וברקוד» on a purchase unit, see the chip turn green-teal and the container open; on `/inventory/import` a pasted line in another unit shows «יחידה חדשה לרכישה», and the waiting list shows the demo pending unit.
- [ ] [human] the list's page with no items · open the page · a message says the list is empty
- [ ] [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page
- [ ] [human] any screen with a unit dropdown · open the dropdown · an add-unit option is there and opens the add-unit popup; the new unit is selected after saving
- [ ] [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons
- [ ] [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side
- [ ] [human] The purchase-unit row with suppliers and barcode looks right and is not taller than its neighbours; the import review shows the supplier select, the difference and the invoice totals as the Human described.

## Execution Mode
- Parallel: no — one run, sub-tasks in order (the model first).
- Concurrent plans: 878, 882 (same run pilot-fix2). none.
- Isolated DB: no.

## Read-Write Scope

```scope
shared/schemas/entities/product.schema.ts
shared/schemas/entities/invoice.schema.ts
shared/schemas/ai-invoice-read.schema.ts
src/app/core/models/product.model.ts
src/app/core/services/product-import.service.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/core/utils/product-source.util.ts
src/app/core/utils/product-source.util.spec.ts
src/app/pages/inventory/components/product-form/**
src/app/pages/inventory/components/product-import/**
src/app/pages/inventory/components/price-history/**
server/migrations/0013-supplier-packs-to-purchase-options.js
server/test/migration-0013-supplier-packs.test.js
server/routes/product-import.js
server/routes/ai/invoices.js
server/utils/invoice-read.js
server/test/product-import-route.test.js
server/test/product-import-invoice.test.js
server/test/product-import-units.test.js
server/test/ai-invoice-read.test.js
server/scripts/lib/demo-pilot-data.js
server/test/seed-pilot-demo.test.js
server/test/seed-qa-business.test.js
src/styles.scss
public/assets/data/dictionary.json
e2e/ui/881-1.spec.ts
src/app/pages/breadcrumbs.md
server/breadcrumbs.md
docs/brain/component-families.md
docs/brain/inventory.md
docs/brain/remarks/**
_shared/debt-baseline.json
.claude/todo.md
plans/881-purchase-units-and-invoice-supplier.plan.md
server/test/supplier-key.test.js
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/product-data.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
src/app/core/services/product-data.service.ts
src/app/pages/inventory/components/invoices-list/**
```

## Read Scope
- `src/app/shared/custom-multi-select/**` and `src/app/shared/chip-search-dropdown/**` (the multi-pick family), `src/app/shared/form-field/**`, `src/app/core/engine/supplier-choice.ts`, `src/app/core/utils/price-change.util.ts` (`previousPriceOf`), `shared/schemas/units/price-unit.ts`, `docs/agent/house-style.md`, `_shared/product-defaults.md`.
- The Human's card feedback: `C:\Users\danwe\Documents\foodvibe-pilot-audit\feedback-2026-12-06-cards.md` (㉕, ㉙, «Invoice price import»).

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `src/app/core/services/*-data.service.ts` is reached only by glob; the import route keeps `assertCan(req, res, 'editMoney', ...)` and the owner/consultant rule; no role changes.
- INV-2: preserves — the migration (`server/migrations/**`) scopes every read and write by `businessId` like migrations 0006-0011, and runs per business; the route keeps `scopeFilter(req)`.
- INV-3: preserves — a pending purchase unit and a changed supplier price are written by the server in the one `product-import/apply` request (with the invoice trail); the product form still saves one product document through the existing data service.
- INV-4: preserves — every new field (`purchaseOptions[].supplierIds/barcode/...`, `pendingUnits`, invoice `isCreditNote/total/vatAmount`) is added to the one Zod schema first; the server validates the write (`checkStoredDoc`); `source.pack*` stays in the schema as deprecated until the migration has run everywhere.
- INV-5: preserves — a purchase unit symbol comes from the existing unit registry; no new taxonomy kind and no registry write path.
- INV-6: preserves — the reader change is inside `server/routes/ai/invoices.js` and its prompt in `server/utils/invoice-read.js`; no client-side key, no new AI call.

## Reuse Check
- `app-pending-units-panel` (the waiting-units list on the import page) — family: invoice-screen — rung: 3 — why: extends the import screen's own pieces (`app-price-impact-panel` sits beside it); uses `.c-glass-panel`, `app-form-field`, `.c-input`, `.c-field-error`.
- `pending-units-panel` (the file name of `app-pending-units-panel` above) — family: invoice-screen — rung: 3 — why: the same piece, named as the checker reads it.
- `pending-units.util.ts` (`pendingUnitFor`, `completePendingUnit`) — family: helpers — rung: 3 — why: pure functions next to `invoice-import.util.ts`.
- none for the supplier multi-select (`app-custom-multi-select`, family multi-pick), the active chip (`.c-chip--toggle`) and the validation notice (`.c-field-error`) — rung 1, used as they are.
- `server/migrations/0013-supplier-packs-to-purchase-options.js` — family: helpers — rung: 3 — why: same shape as the existing `server/migrations/0011-clients-crm.js` (dry run, `--write=yes`, `--verify=yes`).

## Adopt Check
- none — why: no package is added.

## Defaults
- ai-knows-now — applies — how: the supplier select pre-filled from the reader is marked «מולא ע״י AI» (the existing `invoice_supplier_suggested` chip pattern in `invoice-header-strip`), and the credit-note mark says it was read by the reader; the user can change both.
- show-source-file — applies — how: plan 885's `app-source-file-button` next to the totals and VAT on the review screen (a photo or PDF keeps `invoices.fileId`, kind `invoice`; a pasted text list is uploaded at save with `SourceFileService.upload(file, 'invoice-text')` and linked by `linkSourceFile`); no second upload or viewer is built here.
- disabled-explains-why — applies — how: the save button on the import keeps `saveWhy_` (`why_list_empty`, `invoice_supplier_required`); a purchase unit that cannot save names the missing amount with `.c-field-error`.
- hints-in-tooltips — applies — how: `[appTooltip]` on the «ספקים וברקוד» chip and on the «מולא ע״י AI» mark; no explanation text on the form.
- unit-dropdown-add — applies — how: the unit select of a purchase unit keeps `addNewValue="NEW_UNIT"` and `allowTypedAdd` as in the existing row.
- row-action-icons — applies — how: the existing trash button of the purchase-unit row stays; no new text action buttons.
- unsaved-changes-on-leave — applies — how: the product form keeps `pendingChangesGuard`; the new fields are part of the form's `formValue_` compare.
- loading-and-error-states — applies — how: the waiting-units list shows `app-loader`, and `app-empty-state` with retry when the products fail to load.
- empty-state-on-list — applies — how: the waiting-units list shows `app-empty-state` when nothing waits.
- confirm-destructive-action — exception — why: removing a purchase unit already exists and is unchanged; the waiting-unit «הסרה» only removes a suggestion and can be re-created by the next import.
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max), used in every @media of the new container and panel
- app-list-container — exception — why: the waiting-units panel is a short block on the import page, not a list page
- live-summary — exception — why: the waiting-units panel and the review strip show saved or read values, not a draft summary
- dropdown-opens-down — applies — how: the supplier multi-select and the unit select open through app-scrollable-dropdown as they do today

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Print one line per commit: `ok` or `conflict: <what>`. STOP only on a `conflict`.

## User Stories

- As the owner, I add one purchase unit «ארגז 10 ק״ג» and say which suppliers sell it and its barcode, instead of a separate «supplier pack».
- As the owner, when milk arrives in bags instead of cartons, the import offers a new purchase unit and I only say how many liters a bag holds.
- As the owner, I choose which supplier an imported price belongs to, see the difference against that supplier (or the average), and the supplier's price on the product changes.
- As the owner, a credit note is marked as a credit and I see its totals and VAT before saving.

## Functional Requirements

**Model (881-1, 881-2)**
1. `purchaseOptions[]` gets optional `supplierIds: string[]` (empty or absent = any supplier) and `barcode: string` (digits, 6-14). Its existing fields stay: `unitSymbol` (the unit's name, e.g. ארגז), `conversionRate` + `uom` (the one «size and unit»: 10 + kg), `priceOverride` (the unit's own price; a unit that lists suppliers changes only its own price, never the per-base-unit price).
2. `product.pendingUnits[]` (new, optional): `{ unitSymbol, supplierId?, price?, at, invoiceId? }` — a purchase unit seen on an invoice whose amount is not known yet. `purchaseOptions` always holds complete units, so no cost code meets a unit without an amount.
3. `ProductSource.packSize/packUnit/packPrice` become deprecated optional fields (read only). `sku` and `supplierProductName` stay on the source untouched and unseen in the form (the Human questioned the feature; nothing is deleted).
4. Migration `0013-supplier-packs-to-purchase-options.js` (modes like 0011: dry run, `--write=yes`, `--verify=yes`, `--target=local|atlas`): for each product source with `packSize`, add a purchase option `{ unitSymbol: packUnit || 'pack', conversionRate: packSize, uom: baseUnit, priceOverride: packPrice, supplierIds: [supplierId] }` unless an equal option for that supplier exists, then unset `packSize/packUnit/packPrice` on the source. Idempotent.
5. Order rounding (`supplier-orders.util.ts`) takes the pack from the purchase option whose `supplierIds` has the supplier and whose `uom` equals the base unit; if none, it falls back to the legacy source fields so unmigrated data keeps working.

**Product form (881-3, 881-4)**
6. Remove the «אריזה אצל הספק» chip and its container from `supplier-prices.component.*`; the component shows only supplier and price. Remove `supplierPacks_`, `packNeedsName`, `reconcilePack`, `packsFromProduct`, the `packName` validator and the pack lines of `buildSources`.
7. In each purchase-unit row add a chip «ספקים וברקוד» (the width of its content, `.c-chip--toggle`). It starts active (green-teal, the house active colour) when the unit already has suppliers or a barcode. Pressing it opens a container under the row with: a supplier multi-select (`app-custom-multi-select`, the business's suppliers), a barcode input. The unit select (`uom`) and quantity stay as the row's single «size and unit» pair; the unit's own price stays the existing «מחיר מיוחד לרכישה» chip.
8. The inputs of the container are the compact size (the same height as the row's inputs) so the row is not taller than the purchase-unit container.
9. Validation messages (a missing amount, a bad barcode, a unit name missing) show as the house `.c-field-error` directly under the field they belong to, never as a floating line; `supplier-prices__error` is deleted.
10. A product with `pendingUnits` opens with each one as a purchase-unit row with its name filled and the amount empty and marked invalid until typed; saving moves it from `pendingUnits` to `purchaseOptions`.

**Import mismatch (881-5, 881-6, 881-7)**
11. A matched row whose unit family cannot be converted (`priceInProductUnit` returns null) is not only held: the row shows «יחידה חדשה לרכישה: {unit}» (the printed unit when it is in the unit registry, else `unit`) with an optional amount input «כמה {base unit} ביחידה» and the existing unit select as the other way out. The default action for the row is the new purchase unit.
12. On save (`ApplyRow` gets `asPurchaseUnit?: { unitSymbol: string; amount?: number }`): without an amount the server adds `pendingUnits` `{ unitSymbol, price, supplierId?, at, invoiceId? }` and the line result is `unit_pending` (new value of `INVOICE_LINE_RESULTS`); no price is overwritten. With an amount the server adds a complete `purchaseOptions` entry (`conversionRate: amount`, `uom: baseUnit`, `supplierIds: [supplier]` when one is chosen, `priceOverride: price`) and updates the per-base price as `price / amount` for the chosen supplier; the line result is `updated`. An existing pending or complete unit with the same symbol is reused, not duplicated.
13. `/inventory/import` shows `app-pending-units-panel` above the paste box: every product with `pendingUnits`, the unit's name and the last printed price, an amount input with the base unit, «שמירה», and a link to the product. Saving writes through `ProductDataService.updateProduct` (moves the unit into `purchaseOptions`).

**Supplier choice (881-8, 881-9, 881-10)**
14. The supplier select on the import (the existing `import-supplier` select, and `invoice-supplier` in the header strip) is one control. A supplier read from the invoice is pre-selected and marked «מולא ע״י AI» (the `invoice_supplier_suggested` chip). The reader matches by the printed tax id (ח.פ.) first, then phone, then name (already `suggestSupplier`).
15. Each row shows the change against the chosen supplier's old price on that product («היה {price} אצל {name}», already built for the other-supplier case) and, when there is no supplier or the product has no price from that supplier, against the product's average price (`chooseSupplier(...).pricePerBaseUnit`) labelled «לעומת ממוצע». Applying with a supplier writes that supplier's price on the product (the existing `update` path; the row's «add as new supplier» choice stays).
16. «ללא ספק» stays in the same select. Saving with it writes the no-supplier source `supplierId: ''` and the price history row, as today, but: the price-history page prints the group as «ללא ספק» (not «ספק שנמחק»; the deleted-supplier label is only for a `supplierId` that is not empty and not found), the product form's supplier-prices list shows the no-supplier price as a row «ללא ספק» with a supplier select to assign it later (assigning moves the price to that supplier's source), and the import summary says which rows were saved without a supplier. The server never writes a hidden source the user cannot see.

**Reader (881-11, 881-12, 881-13)**
17. The reader prompt and the cleaning accept negative numbers: `cleanPrintedLines` keeps a negative `quantity`/`unitPrice`/`lineTotal`; the header gets `total`, `vatAmount` and `isCreditNote` (true when the document says credit / return / «החזרה» / «זיכוי», or its total is negative). `invoiceReadModelSchema` and `InvoiceReadHeader` gain the three fields; the `invoice` document gets optional `isCreditNote`, `total`, `vatAmount`, and lines may carry negatives.
18. A credit note never raises or sets a price: rows of a credit note are read for the record only (the import offers no price change), and the review shows «זיכוי» with the negative total.
19. When the printed supplier is not in the supplier list, the strip offers «הוספת הספק מהחשבונית» (name and tax id from the header) through the existing add-supplier path of the import, then selects it. The review strip shows the quantities (per line), the invoice total and the VAT amount the reader found (`data-testid="invoice-total"`, `invoice-vat-amount`).

## UI/UX Notes

- The chip «ספקים וברקוד» is `.c-chip--toggle` (house active colour when on), never full width; the container under it uses the same compact inputs as the row (`.c-input`, the row's `row-qty` size) and wraps on a phone.
- Errors: `.c-field-error` directly under the field, in the form field family; `role="alert"` stays.
- Strings through `translatePipe` + `dictionary.json` (new keys: `purchase_unit_suppliers_barcode`, `purchase_unit_suppliers`, `purchase_unit_barcode`, `purchase_unit_barcode_invalid`, `purchase_unit_amount_needed`, `import_new_purchase_unit`, `import_pending_amount`, `import_pending_title`, `import_pending_empty`, `import_vs_average`, `import_filled_by_ai`, `import_saved_no_supplier`, `import_add_invoice_supplier`, `invoice_credit_note`, `invoice_total`, `invoice_vat_amount`, `price_history_no_supplier`). The old `supplier_pack_*` keys are removed when no template uses them.
- Logical CSS properties only; new styles in the component SCSS layer; any `.c-*` addition in `src/styles.scss` only if the chip needs a missing state.

## Atomic Sub-tasks

**A. Model and migration**
- [x] 881-1: Let a purchase unit hold suppliers, a barcode and waiting units in the stored product — `purchaseOptions[].supplierIds/barcode`, `pendingUnits`, deprecated pack fields, invoice credit/total/VAT fields — shared/schemas/entities/product.schema.ts, shared/schemas/entities/invoice.schema.ts, shared/schemas/ai-invoice-read.schema.ts, src/app/core/models/product.model.ts
- [x] 881-2: Move every existing supplier pack into a purchase unit and keep ordering working — migration 0013 (dry run / write / verify, idempotent), `supplier-orders.util.ts` reads purchase units first then the legacy pack — server/migrations/0013-supplier-packs-to-purchase-options.js, server/test/migration-0013-supplier-packs.test.js, src/app/core/utils/supplier-orders.util.ts, src/app/core/utils/supplier-orders.util.spec.ts

**B. Product form UI**
- [x] 881-3: Remove the separate supplier pack from the price list of a product — strip pack UI, state, validator and helpers; adapt specs — src/app/pages/inventory/components/product-form/supplier-prices/**, src/app/pages/inventory/components/product-form/product-form.component.ts, src/app/pages/inventory/components/product-form/product-form.component.html
- [x] 881-4: Add a «suppliers and barcode» chip to each purchase unit that opens its inputs, with errors next to the field — chip active green-teal, compact inputs, `.c-field-error`, pending units open as rows needing an amount — src/app/pages/inventory/components/product-form/product-form.component.*, src/styles.scss, public/assets/data/dictionary.json

**C. Import with a unit mismatch**
- [x] 881-5: Offer a new purchase unit when an imported unit does not fit the product — row choice and optional amount in the preview — src/app/pages/inventory/components/product-import/product-import.component.*, src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/core/services/product-import.service.ts
- [x] 881-6: Save a mismatched line as a waiting purchase unit, or as a complete one when the amount is typed — server apply, new line result `unit_pending` — server/routes/product-import.js, server/test/product-import-units.test.js, shared/schemas/entities/invoice.schema.ts
- [x] 881-7: Show the waiting purchase units on the import page so they can be finished — `app-pending-units-panel` and `pending-units.util.ts` — src/app/pages/inventory/components/product-import/pending-units-panel/**, src/app/pages/inventory/components/product-import/pending-units.util.ts

**D. Supplier choice on the invoice import**
- [x] 881-8: Compare each imported price with the chosen supplier or with the product's average — difference text and label — src/app/pages/inventory/components/product-import/product-import.component.*
- [x] 881-9: Mark the supplier the reader found as filled by AI and let «ללא ספק» sit in the same select — header strip and text-import select — src/app/pages/inventory/components/product-import/invoice-header-strip/**, src/app/pages/inventory/components/product-import/product-import.component.*
- [x] 881-10: Keep a price saved without a supplier visible and assignable later — «ללא ספק» in history and in the product's supplier list — src/app/pages/inventory/components/price-history/**, src/app/pages/inventory/components/product-form/supplier-prices/**, server/routes/product-import.js, server/test/product-import-route.test.js, src/app/core/utils/product-source.util.ts, src/app/core/utils/product-source.util.spec.ts

**E. Invoice reader fixes**
- [x] 881-11: Read a credit note as a credit and keep negative numbers — prompt, cleaning, header `isCreditNote/total/vatAmount` — server/utils/invoice-read.js, server/routes/ai/invoices.js, server/test/ai-invoice-read.test.js
- [x] 881-12: Offer to add the printed supplier when it is not in the list — name and tax id from the header — src/app/pages/inventory/components/product-import/invoice-header-strip/**, src/app/pages/inventory/components/product-import/product-import.component.*, server/test/product-import-invoice.test.js
- [x] 881-13: Show the quantities, total and VAT the reader found on the review screen and no price change for a credit note — src/app/pages/inventory/components/product-import/**, src/app/pages/inventory/components/invoices-list/**

**F. Demo data and checks**
- [x] 881-14: Add demo data for the new states — a product with a supplier-and-barcode purchase unit, an invoice line waiting to be completed, a credit-note invoice — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js
- [x] 881-15: Add the UI spec, breadcrumbs and registry lines — e2e/ui/881-1.spec.ts, src/app/pages/breadcrumbs.md, server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md

## Technical Considerations

- Depends on plan 885 (lands first): use `SourceFileService`, `app-source-file-button`, `linkSourceFile` and purpose `invoice-text`; the invoices list's «פתח את הקובץ» is already 885's shared button, so 881-13 only adds the credit mark there. If 885 is not merged when 881 starts, STOP and say so.
- The Worker adds `invoices-list/**` to a change only for 881-13 (credit mark in the list); `invoices-list` is under `src/app/pages/inventory/components/` — if it needs more than a label, escalate with `approved:`.
- `server/generated/**` is built from `shared/schemas/**` (`pnpm run build:schemas`) and is git-ignored; run it before the server tests.
- Ordering: 881-1 first (schema), then 881-2 and 881-6 (server) and the UI sub-tasks; 881-11 is independent of the others.
- The migration is run by the Human on Atlas (`--target=atlas --confirm-host=...`, never by an agent); until then the read-time fallback in 881-2 covers old data. The plan does not run it against Atlas.
- `chooseSupplier` is not changed: the average of priced named suppliers stays the product price; the no-supplier price is general only when no supplier is priced. 881-10 makes that visible instead of hidden.
- A `pendingUnits` entry carries the printed price only as a hint; it never feeds a cost.
- Mismatch rule: `priceInProductUnit` returning null (carton against kg) is the only trigger; gram/kg and ml/liter still convert silently.

## Out of Scope

- Barcode scanning with the camera; looking a product up by barcode.
- Changing how recipes and orders choose a purchase unit (only the data and the ordering round-up read it).
- Showing the legacy `sku` and `supplierProductName` source fields (kept in data, not in the form).
- The 878 plan's reader-adjacent items other than the four here.

## Critical Questions
- none. Unasked choices are logged as `decision:` lines in Execution Notes below.

## Execution Notes
- 2026-12-07: drafted from card feedback ㉕, ㉙ and «Invoice price import» (2026-12-06) plus the receipt pre-check. Snapshot d52b2a5a.
- decision: migration plus read-time fallback (not an adapter alone) — a stored model that matches the form is simpler; the fallback keeps unmigrated businesses working until the Human runs 0013.
- decision: waiting units live in a separate `pendingUnits` array, not in `purchaseOptions` — a unit without an amount can never reach a cost calculation.
- decision: pack price becomes the purchase unit's `priceOverride`; `sku` and `supplierProductName` are kept on the source, unseen.
- decision: the printed invoice unit becomes the new unit's symbol only when it is in the unit registry, else `unit`.
- 2026-12-07: coordinator: Depends-on 885; kept import files use 885's shared pieces.
- decision: «ללא ספק» keeps the `supplierId: ''` source in storage but is shown and assignable everywhere (no hidden source, no «ספק שנמחק»).
- 2026-12-08 builder, Step 0: the drift commits are plan and ledger commits of other plans and the qa-seed merge — ok, no conflict. 885 is merged (f8455c51).
- 2026-12-08 builder, blocked (881-4, 881-7): `normalizeProduct` in `src/app/core/services/product-data.service.ts` copies only the fields it lists, so `pendingUnits` is dropped on every load. The waiting-units panel and the waiting rows of the product form are built and pass with mocks, but show nothing in the app until that file gets `pendingUnits: legacy.pendingUnits` (outside the scope block).
- 2026-12-08 builder, 881-13: the review screen is done; the «זיכוי» label in the invoices list is not (`invoices-list/**` is named in the sub-task but is not in the scope block).
- evidence: `pnpm run build` -> bundle complete; `ng test` on every spec of `builder-tests.mjs` -> 1225 SUCCESS; `pnpm run test:server` -> 3807 passed, 1 failed (an old negative-number expectation in supplier-key.test.js, updated: 12 passed); `kit-checks.mjs` -> ok (6 checks); `scope-check --arch` -> ok INV-1..6.
- 2026-12-08 builder, resume after ask 881-1 (approved by the Human): `normalizeProduct` keeps `pendingUnits`; the invoices list marks a credit note with «זיכוי». Both blocks above are closed.
- evidence (resume): `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `ng test` with every `src/` spec of `builder-tests.mjs` -> 1279 SUCCESS; `node --test` style-711 / style-712 -> 3 and 4 pass; `pnpm run test:server` -> 23 files, 426 passed.
- 2026-12-08 builder: `kit-manifest-check` failed on `unclassified: scripts/test-server.mjs` (added on the run branch by 5934e368, not by this plan); added its manifest entry (the manifest is in scope) -> check passes.
- behaviour: a credit note's lines are stored as printed (no sign is added to a positive one); its rows create no product — reverse: drop the `isCreditNote` branch in server/routes/product-import.js.
- behaviour: closing «ספקים וברקוד» keeps the suppliers and barcode already typed — reverse: clear both when `show_extra_` turns off.
- behaviour: a new supplier price does not rewrite the price of a purchase unit that lists that supplier — reverse: update `priceOverride` beside the `packPrice` line in the apply route.
- behaviour: a changed supplier price in the form drops the legacy `packPrice` that no longer matches it — reverse: remove the `delete out.packPrice` line in supplier-prices.util.ts.
