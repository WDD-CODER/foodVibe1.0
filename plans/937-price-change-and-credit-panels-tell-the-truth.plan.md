# Plan 937 — Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product

Status: draft
Track: fix
Depends-on: 926, 929
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-14 (findings F-084, F-085, F-065, F-071)

## Problem Statement

After a price list or an invoice is saved, three panels talk about money, and each says something the data does not support.

- Pasting a new price list ("עגבניות ₪10.40 לק״ג", agreed ₪10.00) shows the strip "1 פריטים חויבו מעל המחיר המוסכם" and a drafted credit request to the supplier. No invoice exists: the chef agreed a new price.
  ([F-084](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-084.md); rule R-D07 — "charged above the agreed price" only when an invoice price is above the agreed price.)
- The card "מה זה עושה למנות ולמתכונים" says the burger now costs ₪16.79 and the menu price should rise to ₪61.91 (+₪1.91); the burger itself says ₪16.80 and ₪61.95.
  ([F-085](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-085.md); rule R-D14 — the panel shows old cost, new cost and the percent.)
- "בקשת זיכוי" opens with an empty "כמות שחויבה" box on every line although the invoice just saved printed 20, 25 and 1 kilos; the message has no money until the chef retypes them.
  ([F-065](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-065.md))
- The amber triangle on the events list (`/menu-library`) says "a raw material price rose" and nothing else; the chef must open every marked event to learn which product, how much and the new price.
  ([F-071](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-071.md))

Code today: `product-import.component.ts` `gapLines_()` builds the overcharge lines from every saved row whose price is above the same supplier's earlier price, for a pasted list and an invoice alike, and sets `qty: null`. `impactRows_()` reads each affected recipe through `computeRecipeCost` on the recipe objects captured before the save. `menu-library-list.component.ts` `staleKeys_` knows only a dictionary key per event (`event_price_stale_rise`), although `PriceRise` carries `productId`, `from`, `to` and `changePct`.

## Goals & Success Criteria

Goal: the strip and the credit request appear only for an invoice, the card shows the same cost and menu price as the recipe and the dish, the credit dialog opens with the invoice's own quantities, and the events-list marker names the product, the percent and the new price.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts --include=src/app/shared/credit-request-dialog/credit-request.util.spec.ts --include=src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts` passes. It reproduces the findings' numbers: a pasted list with tomatoes at ₪10.40 against an agreed ₪10.00 saves the row and shows no overcharge strip, while the same row read from an invoice file shows "1 פריטים חויבו מעל המחיר המוסכם" (F-084); after a save the burger row of the card reads before ₪16.25, after ₪16.80 (not ₪16.79) and the suggestion "₪61.95 להעלות ב־₪1.95" for a menu price of ₪60.00 (F-085); invoice B (tomatoes 20 ק"ג at ₪8.80 against ₪8.00, potatoes 25 ק"ג at ₪5.50 against ₪5.00, basil 1 ק"ג at ₪84.00 against ₪80.00) opens the credit dialog with the quantities 20, 25 and 1 already filled, the lines ₪16.00, ₪12.50 and ₪4.00 and "סה״כ לזיכוי: ₪32.50" (F-065); an event whose recipes use tomatoes (₪8.00 to ₪10.00, +25.0%) has a marker tip that reads "עגבניות עלה ב־25.0% ל־₪10.00 לק"ג. פתחו ושמרו כדי לעדכן.", and one that uses both tomatoes and salmon (₪90.00 to ₪99.00, +10.0%) names the bigger rise and adds "ועוד 1" (F-071).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/import` · paste a price list whose price is above the one saved for that supplier, pick the supplier, press "שמור הכל" · no line about being charged above the agreed price and no "בקשת זיכוי" button appear.
- [human] `/inventory/import` · scan or open an invoice file that prices a line above the agreed price, save it, press "בקשת זיכוי" · the boxes "כמות שחויבה" already hold the invoice quantities and the message ends with a total to be credited.
- [human] `/menu-library` · look at the amber triangle of an event after a price rise · its tip names the product, the percent and the new price.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts rs-d12 (F-084 truth row RS-D12-10, F-085 truth row RS-D12-28), rs-d08 (F-065 truth rows RS-D08-11, RS-D08-12, RS-D08-13) and pc-d09 (F-071 truth rows PC-D09-17, PC-D09-18; the stored food cost of E3 stays ₪1,592.40 on the record).

## Execution Mode
- Parallel: no — plans 926, 929 and 930 also change `product-import.component.ts`, and 929 adds the reading-price helper this plan uses; run 926 and 929 first.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): every fix reads values already stored (the pasted-or-invoice state of the screen, the invoice's printed quantities, the price-rise list) and writes nothing new.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/shared/credit-request-dialog/credit-request.util.ts
src/app/shared/credit-request-dialog/credit-request.util.spec.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
src/app/shared/credit-request-dialog/credit-request-dialog.component.spec.ts
src/app/pages/inventory/components/product-import/invoice-batch/invoice-batch.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — no server, schema, route or data-service file is in scope; the plan changes three client files that only read stored prices, recipes and invoice lines.

## Reuse Check

- none — one pure function is added to the existing `credit-request.util.ts` (`invoiceQtyInBase`), next to the credit lines it feeds; the reading-price helper comes from plan 929 (`priceForReading`), not a new piece here.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- hints-in-tooltips — exception — why: the amber marker already explains itself in a tooltip; only the tooltip's text changes, no explanation text is added to a modal or a page
- show-source-file — exception — why: this plan adds no file and no file display; the invoice's source-file button on the import screen is untouched
- ai-knows-now — exception — why: this plan makes no AI request
- confirm-destructive-action — exception — why: this plan adds no delete or discard
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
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
- As a restaurant owner, I want a new price list never to be called an overcharge, so that I do not send a false claim to my supplier.
- As a chef, I want the price-change card to show the same cost and menu price as the dish, so that I can set the menu price from it.
- As an owner crediting an invoice, I want the quantities already filled in, so that I only check and send.
- As a chef, I want the events list to say which product rose and what it costs now, so that I know which events to open.

## Functional Requirements

### Must Have (P0)
- [ ] The overcharge strip and the credit request exist only after an invoice (a photo or a PDF read) is saved; a pasted price list never builds them.
- [ ] The "after" cost of each row of the price-change card is the cost of the recipe read after the save (the recipe as the recipe screen shows it), and the suggested menu price and raise are computed from that same cost; "before" is unchanged.
- [ ] A credit line made from an invoice row carries the invoice's printed quantity, converted to the product's base unit; a row with no printed quantity keeps `qty: null` and the empty box.
- [ ] The tooltip of the amber marker on an event names the product with the biggest rise since the event was saved, its percent and its new price in the unit the chef reads, and adds "ועוד N" when other products rose too; the VAT marker keeps its line.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame changes: the strip, the card and the tooltip keep their place; only values and one text change.
- New keys in `public/assets/data/dictionary.json` (append, `general`): `event_price_stale_rise_detail`: "{product} עלה ב־{pct}% ל־{price}. פתחו ושמרו כדי לעדכן."; `event_price_stale_more`: " ועוד {n}" (appended right after the product name).
- The price text is `formatMoney(price)` and the unit word of the product's reading unit, e.g. "₪10.00 לק"ג".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Stop calling a new price list an overcharge — `gapLines_` returns no line unless the screen holds a read invoice (`invoice_()` is not null); specs: a pasted list at ₪10.40 against ₪10.00 shows no strip, the same row from an invoice shows "1 פריטים חויבו מעל המחיר המוסכם" — `src/app/pages/inventory/components/product-import/product-import.component.ts`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [x] A2: Make the price-change card use the recipe's own new cost — `impactRows_` reads each affected recipe again from the kitchen state after the save and takes `after` and the menu suggestion from it; first write the spec with the burger numbers (before ₪16.25, after ₪16.80, menu price ₪60.00 → ₪61.95, +₪1.95) and see it fail on the captured recipe — same two files
- [x] A3: Convert an invoice quantity to the product's base unit — pure `invoiceQtyInBase(quantity, unit, baseUnit, rates)` returns the quantity in base units or `null` when the unit cannot be read; cases ק"ג→גרם, same unit, unknown unit — `src/app/shared/credit-request-dialog/credit-request.util.ts`, `src/app/shared/credit-request-dialog/credit-request.util.spec.ts`
- [x] A4: Open the credit dialog with the invoice's quantities — `gapLines_` takes each row's printed quantity and unit from `buildInvoiceLines` (the same lines the save sends) and fills `qty` through `invoiceQtyInBase` with the unit registry; spec with invoice B (20, 25, 1 → ₪16.00, ₪12.50, ₪4.00, total ₪32.50) — `src/app/pages/inventory/components/product-import/product-import.component.ts`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [x] A5: Say which product rose, by how much and what it costs now on the events-list marker — `staleKeys_` also keeps the biggest rise inside the event's recipes (name from the kitchen products, percent, price through `priceForReading`) and a new `staleTip(event)` builds the text from `event_price_stale_rise_detail` and `event_price_stale_more`; the template binds `staleTip(event)`; spec with tomatoes +25.0% and tomatoes plus salmon — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [x] A6: Add the two new texts — the keys named in UI/UX Notes, appended — `public/assets/data/dictionary.json`

## Technical Considerations
- Dependencies: `buildInvoiceLines` (`@utils/invoice-lines.util`), `UnitRegistryService` (`getConversion`), `KitchenStateService` (`recipesById_`, `productsById_`), `PriceRise` (`ProductImportService`), `priceForReading` from plan 929 (`shared/schemas/units/price-unit.ts`).
- New files needed: none.
- Model changes: none.
- Backend / API: none.
- Auth and validation: money stays behind `canEditMoney_` / `allowed_()` as today.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: dictionary keys named, log-query item, no breadcrumbs file (no file is added).

## Out of Scope
- Showing the stored food cost in shekels on the events list (the list keeps the percent; the record already holds ₪1,592.40 — F-071 expected that number on the list, the plan names the product and price instead, see Critical Questions).
- The statement "אף מנה או מתכון לא התייקרו" when a page is opened by address (F-043 — plan 926).
- The unit of a price in the rise card and history (plan 929) and the supplier list on the import page.
- A credit request for a short or damaged delivery (the receiving screen already fills its quantities).

## Critical Questions
- Q: Where does the credit strip belong? A: decided by Planner (recommended): only after an invoice is saved (R-D07); a pasted price list is an agreement, not a bill.
- Q: Should the events list show the shekel food cost? A: decided by Planner (recommended): no — the list keeps the percent; the tooltip names the product and its price, which is what the chef needs to decide whether to open the event (F-071's own "Expected" asks for the marker detail).
- Q: Which unit is the quantity filled in? A: decided by Planner (recommended): the product's base unit, converted from the invoice's printed unit; the dialog already shows it in the unit the chef reads.

## Execution Notes
- behaviour: the overcharge strip is built only for a saved invoice; a pasted list shows the old "was ₪X +4.0%" row text but no strip.
- behaviour: a quantity the invoice does not print stays empty in the credit dialog, as today.
- behaviour: the marker tooltip names one product (the biggest rise) plus "ועוד N", not a list.
- behaviour: the price in the tooltip is the supplier price that rose (`rise.to`), shown per kg or liter through plan 929's helper.
- size: 3 source files, 3 specs, the dictionary.
- open plans sharing files: draft plans 926, 929, 930 and 883 also change `product-import.component.ts` and its spec; run 926 and 929 before this one.

### Build evidence
- `ng test` on the three named specs → exit 0, TOTAL: 174 SUCCESS; the other focused Angular specs → exit 0, TOTAL: 320 SUCCESS.
- `vitest run` on the focused server tests (from `server/`) → exit 0, 321 passed.
- `pnpm run build` → exit 0; kit-manifest-check, kit-checks, `scripts/scope-check.mjs --diff` → ok; log-query → exit 0 (SKIP: no database configured).
- behaviour: an invoice unit that cannot be read leaves the quantity box empty; common Hebrew spellings (ק"ג, גרם, ליטר, מ"ל) are read.

### Fix round 1
- rev-1 (F-085): the card's ₪16.79 was the burger's true cost at that moment. `truth/restaurant.md`: invoice C is saved first, with tomatoes averaging ₪9.40 (11.34 + 1.50 + 0.47 + 0.08 + 2.50 + 0.90 = 16.79); the tomato list (10.00 → 10.40) is saved after it and makes 16.80. So the card reads right, before and after this plan. The faked spec is replaced by two that cost the burger with the real services: both prices in one save → ₪16.80 / ₪61.95 (+₪1.95); the beef price alone → ₪16.79 / ₪61.91.
- Phase 3: row RS-D12-28 will read ₪61.91 again on the panel after invoice C; its expected value holds only after the later tomato list.
- rev-2: `invoiceQtyInBase` takes the product and the supplier (not only the base unit): the product's purchase option first, else weight or volume inside its family; a count unit is never a weight.
- rev-3: a quantity with no printed unit is read in the unit the row was read in.
- behaviour: a pack size typed on the row in this save is used for that row's invoice quantity — reverse: pass `match` instead of `withNewUnit_(…)`.
- `ng test` on the focused specs → 198 SUCCESS and 300 SUCCESS; `vitest run` and `node --test` on the other focused files → exit 0.

### Fix round 2 (fresh builder, from base 53c48e1; the reviewed round-1 files restored from 85d3549)
- rev-1 (P0 tooltip): a product that rose inside a preparation of the event's dish was found by the marker but not named in the tip — the per-product lookup passed one recipe only, so the preparation could not be followed. Now each risen product is looked up over all recipes and kept when one of its users is a recipe of the event (`menu-library-list.component.ts` `stale_`).
- spec: the two-product case now matches the plan (tomatoes ₪8.00→₪10.00 +25.0% is the bigger rise, salmon +10.0% → "עגבניות ועוד 1 …"); new case: salmon inside a preparation of the dish → "סלמון עלה ב־10.0% ל־₪99.00 לק"ג. …".
- `ng test` on the three plan specs → exit 0, TOTAL: 178 SUCCESS; the other focused Angular specs → exit 0, TOTAL: 314 SUCCESS; `vitest run` on the focused server tests → exit 0, 321 passed; `node --test` style-704/712 → exit 0, 6 pass.
