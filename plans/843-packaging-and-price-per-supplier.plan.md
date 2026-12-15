# Plan 843 — Packaging and price per supplier (and a carton price never overwrites a per-kg price)

Status: draft
Depends-on: 827
Snapshot: 8ba74b49

## Problem Statement
A caterer buys the same product from several suppliers, and each one sells it in its own pack: flour in a 25 kg sack at one, in a 10 kg bag at another, each with its own code and its own name for the product. Today the app keeps only one price per kilo (or per other base unit) for each supplier. The pack belongs to the product, not the supplier, so an order for 60 kg says "60 kg" instead of "3 sacks", the supplier's code and name are nowhere, and the order total is not what the supplier will actually charge (whole packs). Worse, when a price list or invoice line prints a carton price ("unit", 54) for a product the app keeps per kilo, the import writes 54 over the per-kilo price and every recipe using it becomes wrong. The chef needs to store each supplier's pack, see orders in whole packs with the supplier's own name and code, and never lose a per-kilo price to a carton price.

## Goals & Success Criteria
**Primary:** each supplier row of a product can carry a pack (size, pack name, pack price, supplier code, supplier's product name); supplier order cards round to whole packs and show them; and an import row in a different unit family never overwrites a stored price.

- [auto] `pnpm run build:schemas` → exit 0, then `cd server && npx vitest run test/product-import-units.test.js` → all tests pass, including: kg product plus an import row priced per "unit" is skipped with reason `unit_mismatch` and the stored price is unchanged; a gram row converts to the kg price; same unit still updates; a source with a pack size keeps its pack price in step with the new price.
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/supplier-orders.util.spec.ts` (60 kg on a 25 kg pack gives 3 packs and a pack-priced cost; no pack keeps today's line; supplier name and code on the line) and `src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.spec.ts` (pack price and size derive the per-unit price; per-unit price and size derive the pack price; empty pack fields are dropped when saving).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/inventory/add`, signed in as the QA user: pick any supplier in the supplier picker; the row for it shows a button "אריזה אצל הספק"; clicking it shows the field "מחיר אריזה"; screenshot `screens/843-1.png`.
- [human] Card — the carton price bug: a product "קמח" priced per kg at one supplier. On `/inventory/import` paste a one-line price list for the same supplier with the product sold per "יחידה" at a price 12 times higher. The row shows "יחידה שונה מהמוצר – המחיר לא יעודכן" and after saving the product's price per kg is unchanged.
- [human] Card — a pack on the order: open a product with a supplier, tap "אריזה אצל הספק", enter pack size 25, pack name "שק", pack price 150, supplier code "K-25" and save; the per-kg box beside it reads 6. Open an event that needs about 60 kg of it and its supplier order card: the line reads "3 שק" and the card total counts 3 packs (450).
- [human] Card — the order message: on that card press the send or copy action; the text names the supplier's own product name and "מק״ט K-25".
- [human] a form with a change · change one pack field and follow a link out of the page · a question asks whether to leave or stay (check `/inventory/add` after typing a pack size)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (check the per-kg price beside the pack fields on `/inventory/add`)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (check a pack field as staff without money rights)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the "אריזה אצל הספק" button)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the hint on a pack field; the product form is a page, so no explanation text sits in the row itself)

## Execution Mode
- Parallel: yes
- Concurrent plans: 827 (data-quality; shares `src/app/core/engine/event-plan.types.ts`, `dictionary.json`); 834 (shares `product-import.component.ts`); siblings 844–854 of wave 2 (C-03 invoice price update shares `server/routes/product-import.js`, `product-import.component.ts`, `shared/schemas/entities/invoice.schema.ts`; C-06 supplier logic in ordering shares `supplier-orders.util.ts`, `supplier-choice.ts`); open design plan 806 (shares `supplier-orders.util.ts`).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/product.schema.ts
shared/schemas/entities/invoice.schema.ts
shared/schemas/units/price-unit.ts
server/routes/product-import.js
server/test/product-import-units.test.js
test/product-import-units.test.js
src/app/core/models/product.model.ts
src/app/core/engine/event-plan.types.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.spec.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html
src/app/pages/inventory/components/product-form/product-form.component.ts
src/app/pages/inventory/components/product-form/product-form.component.html
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/843-1.spec.ts
server/test/product-import-route.test.js
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/resolvers/product.resolver.spec.ts
src/app/core/services/export.service.spec.ts
src/app/core/services/kitchen-state.service.spec.ts
src/app/core/services/menu-dish-cost.service.spec.ts
src/app/core/services/menu-intelligence.service.spec.ts
src/app/core/services/metadata-registry.service.spec.ts
src/app/core/services/product-data.service.spec.ts
src/app/core/services/recipe-cost.service.spec.ts
src/app/core/services/recipe-export.service.spec.ts
src/app/core/services/scaling.service.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the new pack fields are optional keys on `product.sources` in the one shared Zod schema; generic CRUD and the import route still validate every write (`checkStoredDoc`), and the import route writes through the same stored shape.
- INV-3: preserves — the import apply stays one request that writes the product; the pack price is recomputed inside the same product write, with no second collection.
- INV-5: preserves — the pack name is the supplier's free text on the source, not a unit key, so the unit registry and taxonomy terms are untouched.
- INV-none beyond these: the engine's event cost (average price per base unit) is not changed.

## Reuse Check

- `price-unit.ts` (`priceInProductUnit`, one pure function) — family: taxonomy — rung: 3 — why: extends the shared unit rule folder `shared/schemas/units/` with the one price-per-unit conversion; server and browser share it, no second copy.
- Pack helpers (`reconcilePack`, `packsFromProduct`) — family: helpers — rung: 3 — why: added to the existing `supplier-prices.util.ts` beside `buildSources`, not a new util file.
- Pack section inside `app-supplier-prices` — family: supplier-picker — rung: 3 — why: extends the existing per-supplier price rows with inputs and a toggle; no new component, no new `.c-*` class.
- Order-line pack rounding — family: helpers — rung: 3 — why: extends `priceAtSupplier` and `describeOrderLine` in `supplier-orders.util.ts`.

## Adopt Check
- none — why: no npm package is added; Node and the existing unit table do the job.

## Defaults

- unsaved-changes-on-leave — applies — how: the product form already has `canDeactivate: [pendingChangesGuard]`; the pack fields are added to its dirty-check value so changing one counts as a change.
- live-summary — applies — how: the per-kg price beside the pack fields is a `computed` over the typed pack size and pack price, shown before saving.
- hints-in-tooltips — applies — how: the explanation of each pack field uses `[appTooltip]`.
- house-tooltip — applies — how: the "אריזה אצל הספק" toggle and hints use `[appTooltip]`, never a browser title.
- disabled-explains-why — applies — how: the pack inputs use the same `lockWhy_` and `[appDisabledWhy]` as the price box (staff without money rights, a product that is not theirs).
- unit-dropdown-add — exception — why: the pack name is the supplier's free text, not a unit picked from the unit list, so there is no dropdown to add an option to.
- tooltip-tap-dismiss — applies — how: the pack hints use the shared `[appTooltip]` and `[appDisabledWhy]`, which already dismiss on tap.
- loader-centered — exception — why: no loader is added; the product form and import preview keep theirs.
- app-list-container — exception — why: no list is added; the import preview rows and the supplier rows keep their layout.
- loading-and-error-states — exception — why: no new data load; the product form and import preview keep their own states.
- empty-state-on-list — exception — why: no new list; a supplier without a pack simply shows the toggle closed.
- row-action-icons — exception — why: the toggle is one labelled button on a form row, not an edit or delete action on a list row.
- one-breakpoint-set — exception — why: the pack inputs reuse the existing row styles and add no media query.
- anchored-popup — exception — why: no popup is added.
- house-column-carousel — exception — why: no table columns are added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `priceAtSupplier` and `describeOrderLine` in `supplier-orders.util.ts`; `buildSources` and `fillSupplierPrices` in `supplier-prices.util.ts`; the matched-product branch of `router.post('/apply')` in `server/routes/product-import.js`; `view_` in `product-import.component.ts`; `INVOICE_LINE_RESULTS` in `invoice.schema.ts`; `RawLine` in `event-plan.types.ts`.

## User Stories
- As a chef, I want to record that this supplier sells flour in 25 kg sacks at 150 so that I do not do the maths by hand.
- As a chef, I want an order for 60 kg to read "3 sacks" so that I order what the supplier really delivers.
- As a chef, I want the order to carry the supplier's own name for the product and their code so that the supplier does not call me back to ask.
- As an owner, I want an invoice or price list line sold per carton never to overwrite my per-kilo price so that my dish costs stay right.
- As staff without money rights, I want to see the pack but not change its prices, like the price box today.
- As a consultant, I want the same pack fields as the owner on the products I may edit.

## Functional Requirements

### Must Have (P0)
- [ ] Each source of a product (one supplier's offer) may carry `packSize` (base units in one pack, above 0), `packUnit` (the supplier's pack name, short text), `packPrice` (price of one pack, above 0), `sku` (the supplier's code) and `supplierProductName`. All optional; old products load and save unchanged. The per-base-unit `price` stays the one price the whole app costs with.
- [ ] On the product form every supplier price row has a toggle "אריזה אצל הספק" that opens five fields: pack size (in the product's base unit), pack name, pack price, supplier code, supplier's name for the product. A pack size needs a pack name (an inline message when it is missing; saving is blocked until the name is typed or the size is cleared).
- [ ] Typed values stay in step: pack price plus pack size sets the per-unit price (pack price / pack size, 4 decimals); a typed per-unit price with a pack size sets the pack price (price x size, 2 decimals); a new pack size with a pack price re-derives the per-unit price, else with a per-unit price derives the pack price.
- [ ] Saving the product keeps each supplier's pack fields (empty fields are left out); removing a supplier removes its pack.
- [ ] A supplier order card prices and shows a line at its supplier's pack: packs = whole number up, cost = packs x pack price (or packs x pack size x per-unit price when no pack price), the line shows "N <pack name>" through the existing pack text, the supplier's product name replaces the product name on the card and in the message, and the message adds "מק״ט <code>" when a code exists. A line with no pack at its supplier behaves exactly as today. The event's own cost (average price) is not changed.
- [ ] Import apply (the A3 fix): when a row matches an existing product and its unit family differs from the product's base unit and cannot be converted (for example "unit" against kg), nothing is written for that row: it is reported as skipped with reason `unit_mismatch`, and an invoice line records result `unit_mismatch`. A convertible difference (gram against kg, ml against liter) is converted to the product's unit before comparing and writing, so the stored price stays per the product's base unit.
- [ ] When an import update changes a source that has a pack size, its pack price is recomputed (price x pack size, 2 decimals) in the same write so the two never disagree.
- [ ] The import preview marks such a held row: status shows "ללא שינוי" style as "same" plus the hint "יחידה שונה מהמוצר – המחיר לא יעודכן", and a convertible row compares at its converted price.

### Should Have (P1)
- [ ] The hint on the toggle explains in one sentence what a pack changes (orders in whole packs).

### Nice to Have (P2)
- [ ] Showing the supplier's code on the on-screen order card (today only in the message) — follow-up.

## UI/UX Notes
- RTL. The toggle sits under each supplier price row of `app-supplier-prices`; closed by default, open by default when that source already has a pack. Fields: size (number box with the base unit beside it), name (text, up to 40), pack price (number box with ₪), code (text, up to 40), the supplier's product name (text, up to 80). The per-unit price box above updates live as pack price or size is typed.
- Inputs reuse the existing `app-form-field`, `appNumberBox`, `c-input` and the row styles in `supplier-prices.component.scss`; no new `.c-*` class and no `styles.scss` change. Logical properties only.
- Page recipe: none — this adds fields inside an existing form row and a hint line in an existing import row; no page, route or page frame changes.
- New keys in `public/assets/data/dictionary.json` (next to `price_by_supplier`): `supplier_pack_toggle` "אריזה אצל הספק", `supplier_pack_hint` "הזמנות לספק יעוגלו לאריזות שלמות", `supplier_pack_size` "גודל אריזה", `supplier_pack_unit` "שם האריזה (שק, ארגז…)", `supplier_pack_price` "מחיר אריזה", `supplier_pack_sku` "מק״ט אצל הספק", `supplier_pack_name` "שם המוצר אצל הספק", `supplier_pack_unit_needed` "יש לתת שם לאריזה או לנקות את הגודל", `pack_default` "אריזה", `order_msg_sku` "מק״ט", `import_unit_held` "יחידה שונה מהמוצר – המחיר לא יעודכן".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let each supplier offer carry its pack and code — add the five optional fields to the source shape (`packSize` and `packPrice` positive numbers; `packUnit`, `sku` up to 40 characters; `supplierProductName` up to 80), mirror them on `ProductSource`, add result `unit_mismatch` to `INVOICE_LINE_RESULTS`, and add `priceInProductUnit(price, fromUnit, toUnit)` in a new shared file: same unit returns the price; gram and kg (factor 1 and 1000) or ml and liter convert; anything else returns null; run `pnpm run build:schemas` — shared/schemas/entities/product.schema.ts, shared/schemas/entities/invoice.schema.ts, shared/schemas/units/price-unit.ts, src/app/core/models/product.model.ts
- [x] A2: Stop a carton price overwriting a per-kg price on import — in the matched-product branch of `/apply` call `priceInProductUnit(price, row.baseUnit, match.baseUnit)`; null means no write: outcome `unit_mismatch`, a `skippedRows` entry with reason `unit_mismatch`, no history row, no alert; a number replaces the row price for the same-price check, the source update, the history row and the alert; when the updated source has `packSize`, set `packPrice` to price x packSize rounded to 2 decimals; new-product creation is unchanged; update the file's header comment; tests in a new file cover: kg product with a "unit" row is skipped and unchanged, gram row converts (4.5 per kg from 0.0045 per gram), same unit still updates, a pack source's pack price follows, an invoice line records `unit_mismatch` — server/routes/product-import.js, server/test/product-import-units.test.js
- [x] A3: Add the pack maths to the supplier price helpers — types `SupplierPack` (size, unit, price, sku, name) and `SupplierPacks` by supplier id; `packsFromProduct(product)`; `reconcilePack(pricePerUnit, pack, edited)` returning the new per-unit price and pack with the rules in Must Have; `buildSources` also writes each supplier's non-empty pack fields and keeps unknown existing source fields; specs for each rule and for dropping empty fields — src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.ts, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.util.spec.ts
- [x] A4: Show the pack fields under each supplier price — in `app-supplier-prices` add inputs `packs` and output `packsChange`, a toggle per row (`[appTooltip]` hint), the five fields, the inline message when a size has no name, the lock from `lockWhy_` on every input (view-only form, staff without money rights); typing calls `reconcilePack` and emits both `pricesChange` and `packsChange` — src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.ts, src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.html
- [x] A5: Keep the packs on the product form — add control `supplierPacks_` (default `{}`), fill it from `packsFromProduct` when a product loads, include it in the dirty-check value so leaving asks a question, block save while a size has no name (the form's existing validation message path), pass it to `buildSources`, and bind `[packs]` and `(packsChange)` in the template — src/app/pages/inventory/components/product-form/product-form.component.ts, src/app/pages/inventory/components/product-form/product-form.component.html
- [x] A6: Round supplier orders to whole packs — add optional `pack` (count, size, unit), `sku` and `supplierProductName` to `RawLine`; in `priceAtSupplier`, when the supplier's source has a pack size: packs = ceil of needed quantity / size (float noise dropped first), `purchase` = packs in the pack name (default `pack_default`), cost = packs x pack price, else packs x size x price; `describeOrderLine` shows the supplier's product name; the order message appends "מק״ט <code>"; lines without a pack unchanged; specs for 60 kg on 25 kg, exact multiple (50 kg gives 2), no pack, name and code — src/app/core/engine/event-plan.types.ts, src/app/core/utils/supplier-orders.util.ts, src/app/core/utils/supplier-orders.util.spec.ts
- [x] A7: Tell the owner a held import row will not be saved — in `view_` compute the row price in the product's unit with `priceInProductUnit`: converted rows compare at the converted price; a row that cannot convert gets status `same` and a flag `unitHeld`; show the chip text `import_unit_held` (tooltip via `[appTooltip]`) on that row; save still sends the row and the server holds it — src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html
- [x] A8: Add the texts and the UI spec — all keys named in UI/UX Notes in `dictionary.json`; register the new shared function and the pack helpers in the two docs maps (`docs/brain/component-families.md` taxonomy and helpers lines, `docs/brain/inventory.md`); the spec signs in with `signInQa`, opens `/inventory/add`, picks a supplier, expects the button "אריזה אצל הספק", clicks it, expects the field "מחיר אריזה", saves `screens/843-1.png` — public/assets/data/dictionary.json, docs/brain/component-families.md, docs/brain/inventory.md, e2e/ui/843-1.spec.ts

## Technical Considerations
- Dependencies: `chooseSupplier` and the engine are untouched (cost stays the average per base unit); `priceAtSupplier` already reprices a card line at its supplier's price (plan 819) — the pack step builds on it; `app-supplier-prices` (plan 473); the import route (plans 432, 625, 641).
- New files needed: `shared/schemas/units/price-unit.ts`, `server/test/product-import-units.test.js`, `e2e/ui/843-1.spec.ts`.
- Model changes: five optional keys on a product source (schema and `ProductSource`); `RawLine` gains optional `pack`, `sku`, `supplierProductName`; `INVOICE_LINE_RESULTS` gains `unit_mismatch`.
- Backend / API: `POST /api/v1/product-import/apply` — a matched row in another unit family is skipped with `unit_mismatch` (still 200); gram/kg and ml/liter rows are converted. No new endpoint.
- Auth and validation: unchanged (owner or `editMoney`); the new source keys are validated by the shared strict schema on generic CRUD and by `checkStoredDoc` in the import route. Staff without money rights cannot edit the pack prices in the form (same lock as the price box).
- Security surface: none — no secret, no new route, no new permission. The supplier code and names are plain text up to 40 and 80 characters, rendered through Angular interpolation (escaped).
- Data / migration: none — optional keys; old products unchanged; no backfill. Run `pnpm run build:schemas` after the schema edit because the server reads the generated copy.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; logical CSS only; Hebrew through `translatePipe` + `dictionary.json`; tooltips via `[appTooltip]`; the product form is a large file, so the new logic lives in `supplier-prices.util.ts` and the child component and the form gets only the control, the load, the save and the binding. Supplier choice for ordering stays open for plan 806 and C-06: nothing here picks a supplier, it only prices and rounds a line at the supplier the engine already chose.

## Out of Scope
- A default (preferred) supplier per product and ordering by category (audit C-02's last item): belongs to C-06 "Supplier logic in ordering" and the open placeholder 806; this plan changes no choice of supplier.
- The saved purchase order record, its status flow and email send (C-04, A2): later plans; they will read the pack fields added here.
- Unit and pack matching of invoice lines, VAT netting and price history (C-03): this plan only stops the overwrite; C-03 may turn "held" into "convert or ask".
- Using the invoice alias `packQty` to fill a pack (follow-up).
- The event's cost and quote using pack prices (cost stays the per-unit average).
- Showing the supplier's code on the on-screen card (P2).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-02 + program-plan A3. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: a supplier's pack is stored beside its per-unit price and the per-unit price stays the one the app costs with; typing one of pack price, size or unit price updates the other.
- behaviour: an import row in a unit family the product does not use (carton against kg) is held, not saved, and reported as skipped; gram against kg and ml against liter are converted rather than held.
- behaviour: a pack size without a pack name blocks the save with a message, rather than inventing a name.
- behaviour: orders round to whole packs only at a supplier that has a pack size; the extra quantity is shown as packs, not added to the needed quantity.
- Evidence (builder): pnpm run build -> 0; pnpm run lint -> 0 (0 errors); server tests product-import-units/-apply/-invoice -> pass; ng test over inventory + supplier-orders specs -> 311 pass; override, icons, native-select, ledger, breadcrumbs, log-query, kit-manifest checks -> 0.
- scope: product-import.component.spec.ts (beside its scoped component) — two fixtures sent a kg row against a liter product and expected an update; their row unit is now liter (the old behaviour was the bug).
- RESOLVED (approved by advisor) A2: server/test/product-import-route.test.js:95 sends a 'liter' row for a kg product and expects an update — the carton-price bug this plan stops. It must send 'kg'. Outside the scope; needs `approved: server/test/product-import-route.test.js`.
- seen: src/app/core/services/product-import.service.ts:96 — the `skippedRows.reason` type lacks 'unit_mismatch' (type only; out of scope).
- scope: server/test/product-import-route.test.js line 95 row unit liter→kg (advisor approved 843-1); server tests 28 pass; build, lint, test:ci (4502) exit 0
