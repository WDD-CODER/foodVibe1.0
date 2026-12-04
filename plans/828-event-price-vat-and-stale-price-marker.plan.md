# Plan 828 — Event price with VAT, and a marker when the saved prices are out of date

Status: draft
Depends-on: none
Snapshot: af89de9f

## Problem Statement
A private chef or caterer quotes a client a price per guest, and the client pays that price including VAT. Today the event price ignores VAT completely: the price meter treats the typed price per guest as pure income, so the profit and profit % it shows are about 15 percent too high for a business that charges 18% VAT, and the "minimum price per guest" it recommends is a price before VAT. The business already stores its VAT rate and dealer type (plan 723) and the restaurant menu already shows net prices, but the event side does not use them. In addition, the menu library list shows a food-cost % and a revenue figure that were stored the last time the event was saved. If a supplier price rises afterwards, or the figures were saved before VAT was counted, nothing on the list says the number is out of date. The client quote of plan 829 needs "price per guest including VAT, VAT amount and net total" from one place, so this plan builds that place first.

## Goals & Success Criteria
**Primary:** the event's price per guest is what the client pays including VAT; the profit, profit %, food-cost % and minimum price all follow from the price without VAT; the price meter shows the VAT amount; and a saved event whose figures are out of date is marked on the menu library list.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/engine/event-pricing.spec.ts` (VAT 18% on a typed price, VAT on dish prices, dealer type `patur` = no VAT, VAT 0, no rounding inside, cache carries `grossRevenue`), `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` (VAT line shown for a `murshe` business, hidden for `patur`) and `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts` (marker shown for a cache without `grossRevenue`, shown when a used product rose after `computedAt`, not shown for a finished event or a cache computed after the rise).
- [auto] `pnpm run build:schemas` → exit 0, then `cd server && npx vitest run test/menu-event-pricing.test.js` → all tests pass, including a stored `pricing` object with `grossRevenue` and an older one without it.
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [ui] Page `/menu-library`, open it signed in as the QA user (seeded events were priced before VAT): at least one row shows the marker `[data-testid="event-price-stale"]`; hovering it shows the text "החישוב נשמר לפני שנוסף מס ערך מוסף. פתחו ושמרו כדי לעדכן."; screenshot `screens/828-1.png`.
- [human] Card — VAT on the event price: open an event in the menu editor, set the guest count to 100 and type 118 as the price per guest (a business with VAT 18%, dealer type עוסק מורשה); the price bar shows "הכנסה ללא מע״מ" ₪10,000.00 and "מע״מ (18%)" ₪1,800.00, and the profit % is counted on the ₪10,000.00.
- [human] Card — no VAT for an exempt dealer: set the dealer type to עוסק פטור in the business settings, reload the same event; the VAT line is gone, the label reads "מחיר לאורח ללקוח" again and the income is ₪11,800.00.
- [human] a page with an explained control · hover the marker on the menu library list with the mouse, then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] Card — an old figure is refreshed: open a marked event from the menu library, change nothing, save it, go back to the list; the marker is gone from that row.

## Execution Mode
- Parallel: yes — shares `event-pricing.ts`, `pricing-meter/**`, `menu-event.schema.ts`, `menu-event.model.ts` and `dictionary.json` with sibling 1b plans (additive edits; 830 adds labour cost to the same engine function, so the runner should build 828 first).
- Concurrent plans: sibling run 1b plans 829 (quote, reads this plan's VAT fields), 830 (event profit), 831, 832, 833; open plans 824 and 826 edit `menu-library-list/**`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/engine/event-pricing.ts
src/app/core/engine/event-pricing.spec.ts
shared/schemas/entities/menu-event.schema.ts
src/app/core/models/menu-event.model.ts
server/test/menu-event-pricing.test.js
test/menu-event-pricing.test.js
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.ts
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html
src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts
src/app/core/services/plan-snapshot.service.spec.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/828-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-4: preserves — the only schema change is one optional number (`grossRevenue`) inside the existing derived `pricing` object of `menuEvents`; the server still validates every write and older documents without it stay valid.
- INV-3: preserves — the VAT maths stays in the one pricing engine (`computeEventPricing`); the list and the meter only display what it returns, and the list reads kitchen data without writing across documents.
- INV-1: preserves — no per-person data and no role change; the marker is shown only to a user who may edit money (owner or consultant).

## Reuse Check

- none — no new component, util, pipe, service or `.c-*` class: the VAT maths extends `computeEventPricing`, the VAT rule reuses `BUSINESS_SETTINGS_DEFAULTS` from the business schema, the stale test reuses `recipesUsingProducts` and `ProductImportService.getPriceRises`, and the marker uses the existing `appTooltip` and the registered `alert-triangle` icon.

## Adopt Check
- none — why: no npm package is added; the maths is plain arithmetic on existing helpers.

## Defaults

- empty-state-on-list — exception — why: no list or empty state is added; the menu library list keeps its own.
- loading-and-error-states — exception — why: the list's loading and error states are unchanged; a failed price-rise lookup only hides the marker (logged as a warning), it never blocks the list.
- loader-centered — exception — why: no loader is added.
- hints-in-tooltips — applies — how: the marker's explanation and the food-cost % hint use `[appTooltip]`, with no explanation text sitting in the row.
- disabled-explains-why — exception — why: no control is disabled by this plan; the existing locked price box already explains itself with `money_locked_hint`.
- app-list-container — exception — why: the existing list shell is kept as is.
- unit-dropdown-add — exception — why: no dropdown of units or search pickers is touched.
- one-breakpoint-set — exception — why: no media query is added.
- anchored-popup — exception — why: the tooltip is the shared one; no new popup.
- house-tooltip — applies — how: the marker and the hint use `[appTooltip]`, never a browser `title`.
- row-action-icons — exception — why: the marker is an indicator, not a row action.
- live-summary — applies — how: the meter's VAT and net lines are computed from the live form (`result_`), so they change as the chef types the price.
- house-column-carousel — exception — why: no column is added; the existing cost and sale cells are edited in place.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `computeEventPricing`, `toPricingCache`, `PricingSettings` in `src/app/core/engine/event-pricing.ts`; `BUSINESS_SETTINGS_DEFAULTS` in `shared/schemas/entities/business.schema.ts`; `recipesUsingProducts` in `src/app/core/utils/price-change.util.ts`; `getPriceRises` in `src/app/core/services/product-import.service.ts`.

## User Stories
- As a private chef, I want the price I type per guest to be the price my client pays including VAT, so that I quote what the client will actually see on the bill.
- As a private chef, I want the price bar to show the VAT amount and the income without VAT, so that I know what is really mine.
- As a private chef, I want the profit and profit % counted on the price without VAT, so that I do not think I earn 18% more than I do.
- As a private chef, I want the recommended minimum price per guest to include VAT, so that I can quote it as it is.
- As an owner who is an exempt dealer (עוסק פטור), I want no VAT line anywhere, so that my numbers are not changed.
- As an owner, I want a marker on the menu library next to an event whose saved figures are old, so that I do not send a quote based on last month's supplier prices.
- As staff, I do not see prices at all (unchanged), and so I do not see the marker.

## Functional Requirements

### Must Have (P0)
- [ ] The engine counts VAT: the VAT rate is 0 for dealer type `patur`, else the business `vatRatePct`, and when the business has none stored the default of `BUSINESS_SETTINGS_DEFAULTS` (18, `murshe`). The typed price per guest and every dish `sellPrice` are what the client pays including VAT (gross).
- [ ] `computeEventPricing` returns, besides today's fields: `grossRevenue` (what the client pays), `vatAmount` (`grossRevenue - revenue`) and `vatRatePct` (the rate applied, 0 when none). `revenue` becomes the income WITHOUT VAT (`grossRevenue / (1 + vatRatePct / 100)`); `profit`, `profitPct`, `profitPerGuest`, `safetyMarginAmount` and `meetsTarget` follow from it. `pricePerGuest` stays the price including VAT. `minPricePerGuest` includes VAT (`totalCost / (1 - target/100) / guests * (1 + vatRatePct/100)`), so `shortfallPerGuest` compares like with like. No rounding inside the engine.
- [ ] The pricing cache stored on every save carries `grossRevenue`; its `revenue` is the figure without VAT, so the food-cost % (`foodCost / revenue`) is a share of income without VAT.
- [ ] The price bar (meter) shows, when the VAT rate is above 0: the price box labelled including VAT, a line "הכנסה ללא מע״מ", a line "מע״מ (18%)" with the amount, and the minimum price labelled including VAT. With rate 0 the old labels stay and no VAT line shows.
- [ ] The menu library list marks an active-stage event with `alert-triangle` and a tooltip when its stored cache has no `grossRevenue` (saved before VAT was counted) or when a product used by the event rose in price after the cache's `computedAt`. The marker is shown only to a user who may edit money, and never for finished or not-closed events.
- [ ] The library "revenue" column shows `grossRevenue` (what the client pays), falling back to `revenue` for an old cache; the food-cost chip gets a tooltip saying it is a share of the income without VAT.

### Should Have (P1)
- [ ] An event whose price is not typed (computed from dish prices) is treated the same way: dish prices are gross.

### Nice to Have (P2)
- [ ] Re-pricing all marked events in one click — follow-up.

## UI/UX Notes
- Page recipe: none — no page is added; the price bar and the menu library list keep their frames and gain one line and one marker.
- Meter: inside the existing `fin-metric` blocks, insert two metrics (VAT and income without VAT) after the existing income metric; no new CSS class, no `.scss` change. The label of the price box becomes `price_per_guest_incl_vat` only while the rate is above 0.
- List: the marker sits after the food-cost chip in the cost cell, `lucide-icon name="alert-triangle"` size 14 in an amber chip (`c-chip c-chip--tag c-chip--sm c-chip--amber`), `tabindex="0"`, `data-testid="event-price-stale"`, with `[appTooltip]`.
- New keys in `public/assets/data/dictionary.json` (append; do not change existing values): `price_per_guest_incl_vat` "מחיר לאורח ללקוח, כולל מע״מ"; `revenue_net_label` "הכנסה ללא מע״מ"; `vat_amount_label` "מע״מ ({{rate}}%)"; `min_price_per_guest_incl_vat` "מחיר מינימום לאורח, כולל מע״מ"; `event_price_stale_vat` "החישוב נשמר לפני שנוסף מס ערך מוסף. פתחו ושמרו כדי לעדכן."; `event_price_stale_rise` "מחיר של חומר גלם בתפריט עלה מאז השמירה. פתחו ושמרו כדי לעדכן."; `food_cost_net_hint` "עלות המזון באחוזים מההכנסה ללא מע״מ".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the pricing engine count VAT — export `vatRateOf(settings)` (0 for `patur`, else `vatRatePct ?? BUSINESS_SETTINGS_DEFAULTS.vatRatePct`); add optional `vatRatePct` and `dealerType` to `PricingSettings`; in `computeEventPricing` compute `grossRevenue` as today's `revenue`, then `revenue` without VAT, `vatAmount`, `vatRatePct`, a VAT-inclusive `minPricePerGuest`, profit and margin from the net revenue; add `grossRevenue` to `PricingCache` and `toPricingCache`; keep `DEFAULT_PRICING_SETTINGS` as is (the engine falls back to the business defaults); add spec cases: price 118 × 100 guests at 18% (gross 11,800, net 10,000, VAT 1,800), dish prices, `patur`, rate 0, a settings object without VAT fields (18 applies), minimum price including VAT, and update the old cases to pass `vatRatePct: 0` so their numbers stand — src/app/core/engine/event-pricing.ts, src/app/core/engine/event-pricing.spec.ts
- [x] A2: Let the saved event carry the gross income — add optional `grossRevenue: z.number()` to the derived `pricing` object of the event schema and `grossRevenue?: number` to `MenuPricingCache`; add server test cases: a `pricing` with `grossRevenue` is stored as sent and an older `pricing` without it is still accepted — shared/schemas/entities/menu-event.schema.ts, src/app/core/models/menu-event.model.ts, server/test/menu-event-pricing.test.js
- [x] A3: Fix specs that read the old revenue — run `pnpm run test:ci` and, for the two specs that build a business with settings and expect a revenue figure, set `vatRatePct: 0` (or expect the net figure); change nothing else in them — src/app/pages/menu-intelligence/services/menu-event-save.service.spec.ts, src/app/core/services/plan-snapshot.service.spec.ts
- [x] A4: Show VAT in the price bar — in the meter add computed `vatRate_`, `netRevenue_`, `vatAmount_`, `vatLabel_` (from `result_()` and `TranslationService`), switch the price-box and minimum-price labels to the `_incl_vat` keys while `vatRate_() > 0`, add the two metrics after the income metric (shown only when `vatRate_() > 0`), keep the income metric showing the gross figure under its old label; add spec cases for `murshe` (VAT line with the amount), `patur` (no VAT line, old labels), and a typed price changing the VAT line live — src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.ts, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.html, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
- [x] A5: Mark out-of-date figures on the menu library list — inject `ProductImportService`, `KitchenStateService`, `PermissionService` and `LoggingService`; when the user may edit money (`can('editMoney', { type: 'menuEvents' })`) load `getPriceRises(60)` once; a failed load is logged as a warning and shows no rise-based marker; add `isPriceStale(event)`: true for an active stage (`isActiveStage`), with a `pricing` cache, and either `grossRevenue === undefined` or a recipe used by one of the event's items (through `recipesUsingProducts(recipes, riseProductIds)`; item `recipeId` in that set) with a rise `at` after `pricing.computedAt`; the tooltip text is `event_price_stale_vat` for the first reason and `event_price_stale_rise` for the second; show `grossRevenue ?? revenue` in the revenue column; put `[appTooltip]` with `food_cost_net_hint` on the food-cost chip; add spec cases for each marker rule and for a user who may not edit money — src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts, src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html, src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
- [x] A6: Add the Hebrew texts — append the seven keys named in UI/UX Notes — public/assets/data/dictionary.json
- [x] A7: Write the UI spec — signed in as the QA user (`signInQa`), open `/menu-library`, wait for rows, expect `[data-testid="event-price-stale"]` first visible, hover it and expect the text "החישוב נשמר לפני שנוסף מס ערך מוסף. פתחו ושמרו כדי לעדכן.", save `screens/828-1.png` — e2e/ui/828-1.spec.ts

## Technical Considerations
- Dependencies: `BUSINESS_SETTINGS_DEFAULTS` (`shared/schemas/entities/business.schema.ts`), `recipesUsingProducts` (`src/app/core/utils/price-change.util.ts`), `ProductImportService.getPriceRises`, `KitchenStateService.recipes_`, `isActiveStage` (`event-stage-ui.util.ts`).
- Model changes: `EventPricing` gains `grossRevenue`, `vatAmount`, `vatRatePct`; `PricingCache` / `MenuPricingCache` gain optional `grossRevenue`; `PricingSettings` gains optional `vatRatePct`, `dealerType`. For plan 829 (quote): the price per guest including VAT is `EventPricing.pricePerGuest`, the VAT amount `vatAmount`, the net total `revenue`, the total to pay `grossRevenue`, the rate `vatRatePct`.
- Side effects the Worker must keep in mind: the planning snapshot (`plannedRevenue`, `plannedProfit`) and the dashboard figures read `pricing.revenue` and now get the figure without VAT, which is the correct basis for profit; no code change is needed there. Events saved before this plan keep their old `pricing` until saved again; the marker says so.
- Backend / API: none; the existing generic `menuEvents` endpoint accepts the extra optional field through the shared schema (`pnpm run build:schemas` first).
- Auth and validation: the field is part of the derived `pricing` object, which staff may already save for their own events (existing test); money-field permissions are unchanged. The price-rise lookup is owner or consultant only, so the marker is hidden for others.
- Security surface: none — no new input, secret or endpoint.
- Data / migration: none. No stored event is rewritten; the marker flags old caches.
- Project checks: signals only and `inject()`; no `any`; logical CSS properties (none added); Hebrew through `translatePipe` + `dictionary.json`; the `alert-triangle` icon is already registered in `app.config.ts`.

## Out of Scope
- The restaurant menu food-cost target flag and the suggested selling price when an ingredient rises — plan 834.
- The client quote document and its VAT lines — plan 829.
- Labour cost in the event profit — plan 830.
- Re-pricing marked events in one click, and updating the QA seed data to carry `grossRevenue` (`server/scripts/lib/demo-data.js`).
- Per-line VAT rates (food at a different rate) — the business keeps one rate (plan 723).
- A VAT report or invoice numbering.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-C.md C-09 (event pricing and stale marker) and program-plan.md A1. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Chosen without asking (behaviour): the price typed per guest, and every dish sell price on an event, is read as including VAT from now on (the audit says "client price incl. VAT"). Existing events' profit therefore drops by the VAT share when they are saved again; the marker tells the owner which events to reopen.
- Chosen without asking (behaviour): the safety margin stays 10% of the income without VAT, since VAT is not the business's money.
- Chosen without asking (behaviour): the marker for rising supplier prices uses only rises at or above the business's price-rise alert percent (what `getPriceRises` returns); smaller moves do not mark.
- Evidence: `pnpm run build:schemas` → 0; `cd server && npx vitest run test/menu-event-pricing.test.js` → 9 passed; `pnpm run build` → 0; `pnpm run lint` → 0 errors; `pnpm run test:ci` → 4222 SUCCESS.
- A3: the plan-snapshot spec needed no change (it passed with the 18% default); the save-service spec got `vatRatePct: 0` and `grossRevenue` in its expected cache.
- The [ui] item 828-1 is written (`e2e/ui/828-1.spec.ts`), not run.
- Split: the audit's C-09 "food-cost target flag on the restaurant menu" and program row A9 (suggested price when an ingredient rises) are in plan 834, which depends on this one, to keep each plan near 15 files.
