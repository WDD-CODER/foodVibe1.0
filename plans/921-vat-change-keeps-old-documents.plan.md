# Plan 921 — A VAT-rate change keeps issued invoices and finished events at the rate they were made with

Status: draft
Track: fix
Depends-on: 920, 925
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-23 (findings F-125, F-126)

## Problem Statement

When the owner changes the business VAT rate in settings, documents that are already done move with it
([F-125](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-125.md), [F-126](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-126.md)):

- The accountant file (`buildJournalRows` in `src/app/core/utils/accounting-export.util.ts`) applies the business's current `vatRatePct`
  to every invoice, because an invoice stores no rate. Invoice 1102 (₪200.00 without VAT) is 200.00 + 36.00 = ₪236.00 at 18% and
  ₪234.00 at 17%; invoice 1106 (₪118.00 VAT included) becomes 100.85 + 17.15. The monthly plan keeps its own frozen rate, so the plan
  and the file disagree.
- A finished, locked event recomputes its price meter at the new rate ("הכנסה ללא מע״מ ₪4,273.50 · מע״מ (17%)") while the closing box
  and the dashboard read the stored cache (₪4,237.29 at 18%, 81.8%).

Decided (Q-008, 2026-12-16): every issued invoice, sent quote and finished event keeps the VAT rate it was made with; only new
documents use the new rate. A sent quote already stores its rate (`vatRatePct` in `event-quote.schema.ts`) and a month plan too
(`month-plan.schema.ts`), so they are not touched.

## Goals & Success Criteria

Goal: after the owner changes the VAT rate, the accountant file and every finished event still show the figures they were made with, and only new invoices and events use the new rate.

Finding files: [F-125](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-125.md), [F-126](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-126.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/vat-freeze.test.js`) passes (new file): a business at 18% with invoice 1102 (200.00 without VAT) and invoice 1106 (118.00 VAT included), both stored without a rate; an owner call `PUT /api/v1/business/settings` with `vatRatePct: 17` leaves `vatRatePct: 18` on both invoices; an invoice that already carries `vatRatePct: 16` keeps 16; a settings save that does not change the rate stamps nothing; a second change 17 to 19 stamps only invoices that still have no rate.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/product-import-invoice.test.js`) passes with a new case: an invoice saved through `POST /api/v1/product-import/apply` at 17% is stored with `vatRatePct: 17`.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/business-settings.test.js`) passes (the existing settings cases are unchanged).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/accounting-export.util.spec.ts` passes with new cases at business rate 17: invoice 1102 stored with rate 18 gives purchases 200.00, input_vat 36.00, supplier 236.00; invoice 1106 stored with rate 18 and VAT included gives purchases 100.00, input_vat 18.00, supplier 118.00; an invoice with no stored rate uses the business rate (17).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/event-pricing.spec.ts` passes with new cases: a typed price of 100 per guest × 50 guests incl. VAT gives net 4,237.29 and VAT 762.71 at 18%; the same event with the stored rate 18 passed as the fixed rate while the settings say 17 still gives 4,237.29 / 762.71; `toPricingCache` carries `vatRatePct: 18`; the rate read from an old cache without `vatRatePct` (gross 5,000, revenue 4,237.29) is 18, and from a cache without gross it is none.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` passes with a new case: a finished event with stored rate 18 and settings at 17 shows "מע״מ (18%)", net ₪4,237.29, VAT ₪762.71; an open event at settings 17 shows 17%.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Settings > business · set VAT to 17 and save, then open a finished event made at 18% (50 guests, ₪100 per guest incl. VAT) · the price meter still reads "הכנסה ללא מע״מ ₪4,237.29", "מע״מ (18%) ₪762.71" and 81.8%, the same as the closing box.
- [human] Invoices page · "ייצוא לרואה החשבון" for the period of an invoice made at 18%, after the VAT was changed to 17 · the file's rows for that invoice are the rows of the file made before the change.

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this cause (the findings name none). New check row F-125: invoices page > "ייצוא לרואה החשבון" 01/12/2026-31/12/2026 at VAT 18, then settings VAT 17, export again → expected invoice 1102 `200.00 / 36.00 / 236.00` and invoice 1106 `100.00 / 18.00 / 118.00` in both files, none of them `234.00`, `100.85` or `17.15`. New check row F-126: finished event "D10 אירוע 30/11" (50 guests, ₪100 per guest incl. VAT) opened after settings VAT 17 → expected price meter "הכנסה ללא מע״מ ₪4,237.29 · מע״מ (18%) ₪762.71" and profit 81.8%, equal to the closing box.

## Execution Mode
- Parallel: no — shares `buildJournalRows` with 920 and the event page with 925.
- Concurrent plans: none; 920 and 925 merge first.
- Isolated DB: no
- Hold: none — code-only. No migration, no backfill on deploy and no starter-catalog change. Invoices get their rate at creation. Invoices made before this plan have no stored rate: the server writes the old rate onto them at the moment the owner saves a different VAT rate (the only moment the old rate is still known), so a deploy changes no stored record. Finished events need no data change: their stored cache already holds net and gross, so the rate is read from it (see Technical Considerations).

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/invoice.schema.ts
shared/schemas/entities/menu-event.schema.ts
server/routes/product-import.js
server/routes/business.js
server/services/business.js
server/test/vat-freeze.test.js
server/test/product-import-invoice.test.js
server/test/business-settings.test.js
src/app/core/models/menu-event.model.ts
src/app/core/engine/event-pricing.ts
src/app/core/engine/event-pricing.spec.ts
src/app/core/utils/accounting-export.util.ts
src/app/core/utils/accounting-export.util.spec.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.html
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
docs/finance/accounting-export-format.md
server/test/admin-business-delete.test.js
server/test/admin-platform.test.js
server/test/daily-prep.test.js
server/test/event-quotes.test.js
server/test/frontdesk-runs.test.js
server/test/invoice-memory.test.js
server/test/prep-sheets.test.js
server/test/restaurant-registry.test.js
src/app/pages/menu-intelligence/components/event-quote-panel/event-quote-panel.component.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
docs/workflow-kit/manifest.json
server/test/dish-analysis-store.test.js
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the stamp writes only into the caller's own business (`scopeFilter` by the token's business) and only after `assertCan(..., 'editSettings')` has passed; no role gets a new right.
- INV-2: preserves — the stamp is scoped to one business; no master item is read or written.
- INV-4: preserves — two optional fields are added to the shared Zod schemas (`invoice.schema.ts`, `menu-event.schema.ts` `pricing`); the stamp and the invoice insert still pass `checkStoredDoc`.

## Reuse Check

- none — a field on two existing schemas, an optional parameter on the existing pricing engine and meter, one function in the existing business service; no new component, util, pipe, service or `.c-*` class.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: this plan does not change that behaviour
- unit-dropdown-add — exception — why: this plan does not change that behaviour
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
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want an invoice I already booked to keep the VAT it had, so that the file my accountant gets matches the supplier's paper.
- As an owner, I want a finished event to keep its closing figures, so that the event page, the closing box and the dashboard tell the same story.

## Functional Requirements

### Must Have (P0)
- [ ] A new invoice is stored with `vatRatePct` = the business's rate at that moment (default 18 when none is stored).
- [ ] `PUT /api/v1/business/settings` with a different `vatRatePct` first writes the previous rate onto every live invoice of the business that has none, then saves the settings. Same rate or no rate in the body: nothing is written to invoices.
- [ ] The accountant file uses `invoice.vatRatePct` when the invoice has one, else the business rate.
- [ ] The event pricing cache (`pricing`) stores the rate it was computed with (`vatRatePct`), on every save.
- [ ] The price meter of a finished event uses the rate stored in its cache (its own field, or derived from the cache's gross and net when the field is missing); an open event and an event with no usable cache use the business rate.
- [ ] `docs/finance/accounting-export-format.md` says the file uses the rate stored on each invoice.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no layout change; the price meter and the closing box show the same labels with the rate the event was made with.
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let an invoice and an event's price cache carry the VAT rate they were made with — optional `vatRatePct` (0 to 100) on the invoice schema and inside `pricing` of the event schema, and on `MenuPricingCache` — shared/schemas/entities/invoice.schema.ts, shared/schemas/entities/menu-event.schema.ts, src/app/core/models/menu-event.model.ts
- [x] A2: Store the rate on every new invoice — in the product-import apply route read the business settings once and write `vatRatePct` on the invoice document (default from `BUSINESS_SETTINGS_DEFAULTS`); add the 17% case — server/routes/product-import.js, server/test/product-import-invoice.test.js
- [x] A3: Freeze the old rate on older invoices when the owner saves a different VAT rate — add one function to the business service that `updateMany`s `invoices` of the business (live, `vatRatePct` absent) with the old rate; the settings route calls it after validation and before `setBusinessSettings`, only when the new rate differs from the stored (or default) one; cover it with the new test file — server/services/business.js, server/routes/business.js, server/test/vat-freeze.test.js, server/test/business-settings.test.js
- [x] A4: Make the accountant file use each invoice's own rate — `invoice.vatRatePct ?? options.vatRatePct` in `buildJournalRows`; add the 1102 / 1106 cases at business rate 17 — src/app/core/utils/accounting-export.util.ts, src/app/core/utils/accounting-export.util.spec.ts, docs/finance/accounting-export-format.md
- [x] A5: Let the pricing engine take a fixed rate and write the rate into the cache — `PricingSettings.fixedVatRatePct` (the stored rate is already the effective rate, so `vatRateOf` returns it before looking at the business rate or the dealer type), `toPricingCache` adds `vatRatePct`, new `storedVatRateOf(pricing)` reads the field or derives it from gross and net — src/app/core/engine/event-pricing.ts, src/app/core/engine/event-pricing.spec.ts
- [x] A6: Show a finished event at its own rate — the price meter takes `fixedVatRatePct` (new input) into its result; the event page passes it when the stored event's stage is finished — src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.ts, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts, src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts

## Technical Considerations
- Server: the stamp is one `updateMany` per rate change; it uses `scopeFilter`-style business scoping (`businessId` from the token), `LIVE` filter, and `$exists: false` on `vatRatePct`, so running it twice is harmless.
- A finished event needs no stamping: its cache (`pricing.revenue` net, `pricing.grossRevenue` gross) already encodes the rate, `rate = round((gross / revenue - 1) × 100, 2)`. A cache without `grossRevenue` (saved before plan 828 counted VAT) gives no rate: the meter falls back to the business rate, as today.
- Open events are not frozen on purpose: they recompute at the current rate until they finish (Q-008 names finished events only).
- A dealer-type change (murshe to patur) is not a rate change and is not handled here.
- Backend / API impact: one write inside the existing settings route; no new route. Auth: unchanged (`editSettings`, owner only). Validation: both new fields are validated by the shared schemas. Security surface: none new. Data / migration impact: none on deploy; invoices get a field when the owner changes the rate.

## Out of Scope
- The monthly plan's purchases (`server/services/month-purchases.js`) keep the rate frozen on the month.
- Sent quotes (already stored with their rate) and quote versions.
- Dealer type changes and the dish VAT on the restaurant menu.

## Critical Questions
- Q: Old invoices have no stored rate — hold for a backfill, or a code fallback? A: decided by Planner (recommended): neither a hold nor a migration. A new invoice stores its rate; an old invoice is stamped with the previous rate at the moment the owner saves a different rate (code in the settings route, nothing runs on deploy). Until then it uses the business rate, which is its real rate.
- Q: Old finished events have no stored rate field. A: decided by Planner (recommended): read the rate from the cache's gross and net; no data change.
- Q: Should an event that is still open keep its rate? A: decided by Planner (recommended): no; Q-008 names finished events, and an open event is re-priced when saved.

## Execution Notes
- behaviour: an invoice without a stored rate is stamped with the previous rate when the owner saves a different VAT rate; no job runs on deploy.
- behaviour: a finished event reads its VAT rate from its stored price cache; an open event keeps using the business rate.
- Size: 19 files in scope (7 code, 7 specs and tests, 3 server files, 1 doc, schemas) because the one cause crosses invoice, settings and event pricing; the order A1 to A6 keeps each step testable alone.
- Overlap: plan 920 changes `buildJournalRows` and `accounting-export.util.spec.ts` (listed in Depends-on); plan 925 changes `menu-intelligence.page.*`, `menu-event-save.service.ts` and `plan-snapshot.service.ts` (Depends-on); plan 917 changes the `GET /business` answer in `server/routes/business.js` (different handler; merge order is free).
- Evidence: `vitest run` vat-freeze + product-import-invoice + business-settings → 49 passed; `ng test` accounting-export + event-pricing + pricing-meter specs → 80 SUCCESS; scope-drift (906 commit) touches no symbol of this plan.
- behaviour: a product-import apply whose business read fails stores the default rate 18 and logs `trail_failed` stage `vat_rate` — reverse: make the invoice insert fail instead.
- seen: `menu-event-save.service` still stamps the cache at the business rate when a finished event is saved (not in this plan's scope).
- Resume (answer 921-2, approved by advisor): `server/test/dish-analysis-store.test.js` staff read test no longer expects `name` hidden on `menuDishes` (a staff field since plan 917). `vitest run` dish-analysis-store + vat-freeze + product-import-invoice + business-settings → exit 0, 74 passed.
