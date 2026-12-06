# Plan 844 — Price update from an invoice: VAT netting, invoice unit shown, and a trace for hand-typed prices

Status: draft
Depends-on: 843
Snapshot: 3fb9ade1

## Problem Statement
A caterer photographs a supplier invoice and the app updates product prices from it. Plan 843 already makes the update safe against a wrong unit: a line in another unit family (a carton against a per-kg price) is held, and a gram or ml line is converted to the product's unit. Three completions of the invoice price update are still missing. The invoice header says whether prices include VAT, but the app stores that fact and never uses it, so a VAT-inclusive invoice makes every cost about 18 percent too high. For a product that already exists, the preview shows only the product's own unit, so the owner cannot see in which unit the invoice priced the line, or correct a misread unit on a held line. And a price typed by hand in the product form leaves no trace in the price history, so the history is incomplete. This plan nets VAT off the invoice price, shows the invoice's unit on the row with a way to correct it, and records hand-typed price changes. The screen that shows a product's price history is the follow-up plan 856.

## Goals & Success Criteria
**Primary:** VAT-inclusive invoice prices are saved without VAT, the owner sees and can correct the unit each invoice line was priced in, and every price change (invoice, import or hand-typed) is in the price history.

- [auto] `pnpm run build:schemas` → exit 0, then `cd server && npx vitest run test/price-history.test.js` → all tests pass, including `netCostOfVat` (118 at 18 percent is 100, dealer type `patur` unchanged, 0 percent unchanged, no rounding to 2 decimals: 1 at 18 percent is 0.847458), a hand-typed price change through the generic products route (one history row, `source` is `manual`, `prevPrice` and `changePct` set), a new product created with a price (one row, no `prevPrice`), a new supplier source on an existing product (one row), a price edit that changes nothing (no row), an edit that removes a supplier (no row), and a history write that fails (the product save still answers 200).
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/pages/inventory/components/product-import/product-import.component.spec.ts` (a VAT-inclusive invoice shows the price without VAT and the note; a business with dealer type `patur` is not netted; VAT not stated is not netted; the change percent and the big-change confirm use the net price; a matched row priced in another unit shows the invoice unit note; changing a held row's unit to a compatible one releases it).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — VAT is taken off: open an invoice photo whose header says the prices include VAT (or one the read marks so); a row printed at 118 shows 100 as the price to save, with the note "ללא מע״מ" (business VAT 18 percent, dealer type עוסק מורשה); the saved product price is 100.
- [human] Card — the invoice's unit is visible: import a line for a product counted in grams but priced per kg; the row shows "בחשבונית: ק״ג" beside the converted price. Then import a line for a product counted in kilos priced per "יחידה"; the row is held (plan 843's hint) and shows the same "בחשבונית: יחידה" note with a unit picker; picking "ק״ג" releases the row and it shows a price to save.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the "ללא מע״מ" note and the "בחשבונית" note on the import preview: the explanations show only as tooltips)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (check the two notes on the import preview)

## Execution Mode
- Parallel: no — plan 843 (packaging and price per supplier) owns the unit guard and the held-row flag in the same apply route and the same import component; the runner builds 843 first.
- Concurrent plans: 848, 849, 851, 852, 853, 856 — and 843 (shares `product-import.component.ts`, `product-import.component.html`, `component-families.md`); 856 (price-history screen, builds after this plan); wave 2 siblings 845–854 (append-only `dictionary.json`, breadcrumbs); plan 806 stays possible (this plan never chooses which supplier a kitchen orders from).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/dish-analysis/net-price.ts
shared/schemas/entities/price-history.schema.ts
server/routes/generic.js
server/services/price-history.js
server/test/price-history.test.js
test/price-history.test.js
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.html
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
public/assets/data/dictionary.json
server/breadcrumbs.md
docs/brain/component-families.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — prices are money: the apply route keeps its `editMoney` gate on products; the hand-typed history step only runs inside the generic products save the caller was already allowed to make.
- INV-2: preserves — every history row carries the `businessId` of the saving user's business.
- INV-3: preserves — the apply route stays the single request that writes products, history and the invoice; the manual-history write is one extra step after a generic product save, logged and never able to undo or block that save.
- INV-4: preserves — the new `source` value is added to the Zod schema in `shared/schemas/entities/`, and the server validates every history row against `priceHistorySchema` before writing it.

## Reuse Check

- `netCostOfVat` — family: helpers — rung: 3 — why: one more pure function in the existing shared `net-price.ts` beside `netPriceOf` (plan 724); `netPriceOf` rounds to 2 decimals, which is wrong for a price per gram, so it cannot be called, but it keeps the same dealer-type rule.
- `price-history.js` (server service) — family: server-auth — rung: 3 — why: a small server helper that diffs a product's supplier prices and writes history rows; the invoice apply route keeps writing its own rows (its rows carry an invoice id).

Unit conversion is not built here: the preview reuses plan 843's `priceInProductUnit` (`shared/schemas/units/price-unit.ts`) and its `unit_mismatch` result as they are.

## Adopt Check
- none — why: no npm package is added; Node and the existing unit rule do the job.

## Defaults

- hints-in-tooltips — applies — how: the VAT note and the invoice-unit note use `[appTooltip]` for their explanation.
- house-tooltip — applies — how: `[appTooltip]` / `[appDisabledWhy]` only, never a browser `title`.
- tooltip-tap-dismiss — exception — why: the plan adds no blocked button; the tooltips sit on small notes and use the shared tooltip directive as it is.
- disabled-explains-why — exception — why: no control is disabled by this plan.
- empty-state-on-list — exception — why: the plan adds no list or screen; the import table keeps its states.
- loading-and-error-states — exception — why: the plan adds no new load; the import screen keeps its states.
- loader-centered — exception — why: the plan adds no loader.
- app-list-container — exception — why: the import preview table is unchanged in kind.
- unsaved-changes-on-leave — exception — why: the import screen's own leave guard is unchanged.
- unit-dropdown-add — exception — why: the held-row unit picker lists only the five base units, as the import's new-product row already does; adding a unit stays in the product form.
- anchored-popup — exception — why: the plan adds no popup; the tooltips use the shared directive and its own placement.
- row-action-icons — exception — why: the rows get two notes and a picker, not edit or delete actions.
- live-summary — exception — why: the import preview already shows its summary; no new summary.
- dropdown-opens-down — exception — why: the only dropdown touched is the existing unit picker, which keeps its own placement.
- one-breakpoint-set — exception — why: no media query is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `priceInProductUnit` in `shared/schemas/units/price-unit.ts` and the `unitHeld` flag in `view_` of `product-import.component.ts` (both added by plan 843); `netPriceOf` in `shared/schemas/dish-analysis/net-price.ts`.

## User Stories
- As an owner, I want prices that include VAT saved without VAT so that my food cost and my profit are real.
- As a caterer, I want to see in which unit the invoice priced each line, and to correct it when the photo was misread, so that a good line is not held for nothing.
- As an owner, I want a price I type by hand to leave a trace so that the price history is complete when I look at it later (plan 856 shows it).

## Functional Requirements

### Must Have (P0)
- [ ] `netCostOfVat(price, vatRatePct, dealerType)` (shared): price divided by `1 + vatRatePct / 100` for dealer type `murshe`; unchanged for `patur` (an exempt dealer cannot reclaim VAT, so the gross price is its real cost). Rounded to 6 decimals, not 2.
- [ ] VAT netting in the preview: when the invoice says its prices include VAT (`vatIncluded` is true), each row's price to save is `netCostOfVat(printed price, business VAT rate, dealer type)` (after plan 843's unit conversion, in the product's unit), and the row shows a short note "ללא מע״מ". When VAT is not stated, or the dealer type is `patur`, prices are saved as printed. The old-price comparison, the change percent, the big-change confirm and the rise alert use the net price. The save sends the net price; the invoice's stored lines keep the printed `unitPrice` and `lineTotal` and store the saved price in `price`. The server does not net VAT.
- [ ] Invoice unit visible: a row matched to an existing product shows, beside the price, the note "בחשבונית: {unit}" whenever the unit the invoice printed differs from the product's unit; a row held by plan 843 (another unit family) also shows a unit picker bound to the row's unit, and changing it to a unit the product accepts releases the row (its price is then converted and compared as in 843).
- [ ] Hand-typed price history: a product saved through the generic products route (create or update) writes one `priceHistory` row for every supplier source whose price is new or changed, with `source` `manual`, `prevPrice` and `changePct` when there was an earlier price above 0, `by` the user and `at` now. A save that changes no price, or only removes a supplier, writes nothing. A failure to write the rows is logged (ids and counts only) and never changes the answer of the save.

### Should Have (P1)
- [ ] The change percent on a netted row uses the existing `changeText` and the amber colour for a rise, as the import preview already does.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page and no page frame changes; the import preview table gains two small notes and, on a held row, a unit picker.
- Notes use the existing small-text styles of the import row (`import-old-price` family); the picker is the existing `app-custom-select` compact variant used for a new product's unit; no new engine class, so `styles.scss` is not touched. Prices keep their `dir="ltr"` spans.
- New keys in `public/assets/data/dictionary.json`: `import_vat_net_note` "ללא מע״מ", `import_vat_net_hint` "המחירים בחשבונית כוללים מע״מ. נשמר המחיר לפני מע״מ.", `import_invoice_unit_note` "בחשבונית: {unit}", `import_invoice_unit_hint` "היחידה שהחשבונית הדפיסה לשורה. אם נקראה לא נכון, תקנו אותה.".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the VAT rule — `netCostOfVat(price, vatRatePct, dealerType)` beside `netPriceOf`, same dealer-type rule, rounded to 6 decimals — shared/schemas/dish-analysis/net-price.ts
- [x] A2: Allow a hand-typed source in the history — add `'manual'` to `PRICE_HISTORY_SOURCES`; run `pnpm run build:schemas` so the server copy follows — shared/schemas/entities/price-history.schema.ts
- [x] A3: Write history for hand-typed prices — new `recordManualPrices(db, { businessId, userId, before, after, log })` that compares `before.sources` and `after.sources` per supplier, builds one row per new or changed price above 0 (`source: 'manual'`, `prevPrice` and `changePct` from `changePct` in `server/utils/invoice-trail.js` when there was an earlier price above 0), checks each with `checkStoredDoc('priceHistory', row)` and inserts them in one `insertMany`, all in try/catch; call it in the generic products PUT (keep the stored document read before the update in a variable the call can see) and POST (before is `{ sources: [] }`), after the write succeeded, never in a path that returns an error — server/services/price-history.js, server/routes/generic.js
- [x] A4: Net VAT and show the invoice unit in the import preview — in the pure helper in the util: the price to save = netted price (when `vatIncluded` is true and the dealer type is not `patur`) of plan 843's converted price; in `view_` use it for the old-price comparison, the change percent, the big-change confirm and the rise alert; `saveAll` sends it; show the notes `import_vat_net_note` and `import_invoice_unit_note` with tooltips from their hints, and for a row flagged `unitHeld` the unit picker bound to the row's unit (an edit re-runs 843's conversion); keep 843's chip and hint unchanged; read `vatRatePct` and `dealerType` from the business settings with `BUSINESS_SETTINGS_DEFAULTS` as the fallback — src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.html, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [x] A5: Add the texts, the server tests and the maps — the dictionary keys of UI/UX Notes; one server test file with the `netCostOfVat` cases and the manual-history cases of the Done-when; the new server service in `server/breadcrumbs.md`; the new function in the `helpers` family of `docs/brain/component-families.md` — public/assets/data/dictionary.json, server/test/price-history.test.js, server/breadcrumbs.md, docs/brain/component-families.md

## Technical Considerations
- Dependencies: plan 843 (`priceInProductUnit`, the `unit_mismatch` result, the `unitHeld` flag in `view_`, the apply guard); `server/utils/invoice-trail.js` (`changePct`); `BusinessService` settings (`vatRatePct`, `dealerType`); `ProductImportService`; the generic products route.
- New files needed: `server/services/price-history.js`, `server/test/price-history.test.js`.
- Model changes: `PriceHistory.source` gains `'manual'`. No change to the invoice, product or `ApplyRow` shapes.
- Backend / API: no new route; the generic products POST and PUT gain one trailing history step. The apply route is unchanged by this plan.
- Auth and validation: every history row is checked with `checkStoredDoc('priceHistory', row)` before insert; the generic route's own permission checks run before the step.
- Security surface: no new secret or input; no price, product name or unit text is logged (ids and counts only).
- Data / migration: none. Old history rows stay valid (`source` only gains a value). Prices already saved are not corrected.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; logical CSS only; Hebrew through `translatePipe` + `dictionary.json`; `pnpm run lint:icons` safe (no new icon).

## Out of Scope
- The unit guard, the gram/kg and ml/liter conversion, the `unit_mismatch` result and the held-row chip (plan 843).
- The price-history read route and the screen that shows a product's history (plan 856, which depends on this plan).
- Saving a carton or pack price as the supplier's pack price, pack rounding of orders (plan 843 and the purchase-order plans).
- Mass-to-volume conversion with a density, or a custom unit on an invoice line.
- Correcting prices already saved, or a "fix old prices" tool.
- A price-gap alert against an agreed price with a credit-request message (program item A10, later).
- Netting VAT for an exempt dealer, or reading the VAT rate printed on the invoice.
- Choosing which supplier a kitchen orders from (open plan 806 stays possible; this plan does not touch supplier choice in ordering).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-03. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: a business with dealer type `patur` keeps gross invoice prices (it cannot reclaim VAT); when the invoice does not say whether VAT is included, the price is saved as printed.
- behaviour: the preview nets the VAT and sends the net price; the server does not net VAT, so a caller of the apply route outside the app sends the price it wants stored.
- behaviour: a held row is released by correcting its unit in the row; no separate approve button.
- build:schemas, server vitest test/price-history.test.js (10 pass), pnpm run build (0), lint (0 errors), test:ci (4507 SUCCESS), lint:icons, no-native-select, ledger, breadcrumbs, override checks ok.
- [ui] items are [human] only; no e2e written.
