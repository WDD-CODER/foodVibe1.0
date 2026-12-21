# Plan 950 — The price saved from a receipt or invoice is worked out by the server, so any caller gets the same stored price

Status: draft
Track: fix
Depends-on: 930
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-42 (findings F-013)

## Problem Statement

A chef photographs a supermarket receipt that says "prices include VAT". The screen shows tomatoes at ₪12.00 and rice at
₪15.00 (printed ₪14.16 and ₪17.70, divided by 1.18). The server then stores whatever number it is sent: a future helper
that says "the receipt is in, update my prices" and sends the printed ₪14.16 gets ₪14.16 stored, not ₪12.00. The same
helper must also know that saving a price list takes four calls in a fixed order. Finding:
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-013.md` (connector gap; private chef, restaurant and caterer share
the import).

Cause found in the code: `priceToSave` / `isVatNetted` in
`src/app/pages/inventory/components/product-import/invoice-import.util.ts` divide by `1 + vatRatePct / 100` in the browser
(plan 844), and `saveAll()` in `product-import.component.ts` sends the net price; `POST /api/v1/product-import/apply`
(`server/routes/product-import.js`) reads `row.price` as sent and never looks at `invoice.vatIncluded` or the business's
VAT settings (its own comment in the component: "the server converts the unit and never nets VAT"). The line-total
correction (a printed unit price more than 5% away from the printed line total becomes line total ÷ quantity, flagged for
review) already lives on the server: `normalizeReceiptRows` in `server/utils/price-list-import.js`, used by
`/ai/receipt-photo` and `/ai/invoices`; so a helper that reads through those routes already gets ₪17.70 for the rice.

Fix in one line: `apply` takes the printed (gross) row prices and, when `invoice.vatIncluded` is true and the business is
not an exempt dealer, takes the VAT off each row price itself (same function as the browser, 6 decimals, before any unit
conversion); the browser sends the printed price and only shows the net price; the four-call save order is written in the
route's header.

## Goals & Success Criteria

Goal: whoever calls the import (the screen or a future helper) gets the same stored price for a VAT-inclusive receipt: ₪12.00 for printed ₪14.16 and ₪15.00 for ₪17.70. Finding: [F-013](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-013.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/product-import-vat.test.js`) → all tests pass on the in-memory database: in a business with `vatRatePct` 18 and dealer type `murshe`, `POST /api/v1/product-import/apply` with `invoice.vatIncluded: true` and rows `עגבניות` price 14.16 and `אורז בסמטי` price 17.70 stores supplier prices 12 and 15 (the price-history rows say 12 and 15, the answer says created 2); the same body with `vatIncluded: false`, and the same body with no `vatIncluded`, store 14.16 and 17.70; a business with dealer type `patur` stores 14.16 and 17.70 with `vatIncluded: true`; dealer type `company` nets like `murshe`; a gram row `טחינה` price 0.0295 (`baseUnit` gram, product in kg) with `vatIncluded: true` stores 25 per kg (0.0295 ÷ 1.18 = 0.025, then × 1000); a credit note (`isCreditNote: true`) writes no price; a body with no `invoice` stores the price as sent.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/product-import/product-import.component.spec.ts` → passes with the changed cases: a VAT-inclusive invoice (printed 118) still shows ₪100 in the preview and in the confirm text, and now sends `price: 118` with `invoice.vatIncluded: true`; dealer type `patur`, `company` and "VAT not stated" send 118 as before; the preview change percent is still +1900.0% (5 to 100).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/import`, photograph or choose the sample receipt that says prices include VAT (tomatoes ₪14.16, rice ₪17.70 for 2) · open the preview · the tomatoes row shows ₪12.00 and the rice row ₪15.00 (rice marked "לבדיקה"); save · open the product "עגבניות" · its new supplier line reads ₪12.00.

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d02 (truth rows PC-D02-09 tomatoes ₪12.00, PC-D02-11 rice ₪17.70 flagged, PC-D02-12 rice ₪15.00 after VAT, PC-D02-13 +50.0%).

## Execution Mode
- Parallel: no.
- Concurrent plans: none. Depends-on 930: it changes the same route and the same two screen files (purchase units and packs), so it merges after it.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/product-import.js
server/test/product-import-vat.test.js
src/app/pages/inventory/components/product-import/product-import.component.ts
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
src/app/pages/diagnosis/components/diag-invoice-queue/diag-invoice-queue.component.spec.ts
docs/workflow-kit/manifest.json
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — the plan changes one owner-only money route and the screen that calls it; it adds no collection, no permission and no cross-business read (every query keeps `scopeFilter(req)`; the route keeps `editMoney` on `products`).

## Reuse Check

- none — the server uses the shared `netCostOfVat` (`shared/schemas/dish-analysis/net-price.ts`, built into `server/generated`) that the browser already uses; no new piece.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: nothing is deleted; the existing big-change confirm stays
- empty-state-on-list — exception — why: no list or empty state changes
- loading-and-error-states — exception — why: the import screen keeps its loading and failed states
- hints-in-tooltips — exception — why: no hint is added; the existing VAT note stays
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button is disabled by this plan
- house-keyboard-focus — exception — why: no new control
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
- show-source-file — exception — why: how the source file is kept is unchanged

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a chef, I want a receipt saved the same way whether I use the screen or ask the app's helper so that my prices never depend on who did the clicking.
- As a chef, I want prices saved without VAT, as the screen already shows them, so that my costs are right.

## Functional Requirements

### Must Have (P0)
- [ ] `POST /api/v1/product-import/apply` nets each row price when `invoice.vatIncluded === true` and the business dealer type is not `patur`, with the business's `vatRatePct` (default 18), to 6 decimals, before the unit conversion and the pack price.
- [ ] The screen sends the printed price and keeps showing the net price in the preview and the confirm text.
- [ ] The save order of a pasted price list (read, match names, keep the text as a file, apply) is written in the route's header comment.

### Should Have (P1)
- [ ] The price shown in the answer's skipped rows and in the invoice trail is the stored (net) price, so the screen's "same price" skip still agrees with the server.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no screen changes; the preview already shows the net price and the note `import_vat_net_note`.
- No new dictionary key.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let the server take VAT off a receipt price itself — in `apply`, read the business once (`getBusiness`), build `netOf(row)` = `positive(row.price)` then `netCostOfVat(price, vatRatePct, dealerType)` when `invoice?.vatIncluded === true` (defaults from `BUSINESS_SETTINGS_DEFAULTS`), and use it everywhere the loop read `positive(row.price)` (first price, the invalid and duplicate outcomes), so the unit conversion, the pack price, the price history and the invoice trail all see the net price — server/routes/product-import.js
- [x] A2: Write down the order of the four calls and the new contract — header comment: `POST /ai/parse-price-list` (text to rows), `POST /ai/match-product-names` (names to products), `POST /files` (keep the pasted text), then `apply` (prices as printed; with `invoice.vatIncluded: true` the server takes the VAT off; the line-total rule stays in the read step) — server/routes/product-import.js
- [x] A3: Stop the browser from netting before it sends — in `saveAll()` send `row.price` as printed (the preview keeps `priceToSave` for what it shows and for the change percent) and fix the comment that says the server never nets VAT — src/app/pages/inventory/components/product-import/product-import.component.ts
- [x] A4: Prove the server numbers of the finding — cases of the first Done-when item (₪12 and ₪15 from ₪14.16 and ₪17.70, not stated, false, patur, company, gram row, credit note, no invoice) — server/test/product-import-vat.test.js
- [x] A5: Update the screen's cases to the new contract — the VAT cases now expect `price: 118` in the body with `invoice.vatIncluded: true`, preview and confirm text unchanged — src/app/pages/inventory/components/product-import/product-import.component.spec.ts

## Technical Considerations
- Backend / API: one existing route changes what it does with a field it already receives (`invoice.vatIncluded`); the body shape does not change. A caller that used to net by itself and still sends `vatIncluded: true` would now be netted twice: the only caller is the screen, changed in the same plan. A browser tab left open from before the deploy sends net prices with `vatIncluded: true` once; the app's update banner reloads it.
- Auth and security surface: the route keeps its owner-only `editMoney` check and its limiter; the new code reads the caller's own business settings only. No new input is accepted.
- Validation: the netted price must stay a positive number; a price that nets to 0 or less is treated as no price (`no_price` skip), as before for a missing price.
- Data / migration: none; prices already stored stay as they are. Code-only fix: the server rule is a few lines in the route, and the old stored prices were already netted by the screen.
- Pasted price lists have no `invoice`, so nothing is netted (same as today, rule R-12).

## Out of Scope
- The receipt's `creditDue` (RS-D12: the ₪57.60 overcharge exists only as text built in the browser): a separate receiving plan.
- The other connector gaps of F-013: the three calls of "add an own purchase unit", the waste percent stored only as a yield factor, and the AI name-to-product guess made in the browser (F-010).
- Moving the line-total rule: it already runs on the server in the read step.

## Critical Questions
- Q: Does the server net any `vatIncluded: true` invoice or only when the caller asks? A: decided by Planner (recommended): any invoice that says `vatIncluded: true`; that is the field the contract already has and what a helper reading the receipt will send.
- Q: Should the line-total correction also run in `apply`? A: decided by Planner (recommended): no; the owner may edit a price on the preview, and `apply` must store the price it is sent. The correction stays in the read step, which every reader goes through.
- Q: A deploy window where an old tab sends net prices? A: decided by Planner (recommended): accepted; test data only, and the update banner reloads old tabs.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-42, finding F-013.
- behaviour: the server nets only when `invoice.vatIncluded` is `true` and the dealer type is not `patur`; `false` or missing leaves the price as sent.
- behaviour: netting happens before unit conversion, with the same 6-decimal rounding as the screen, so stored prices equal what the screen showed.
- behaviour: the line-total correction is not repeated in `apply`; it stays in the read step.
- behaviour: no hold: no stored data changes, only how a new request is read.
- size: 4 files (1 new, 3 changed).
- evidence: `pnpm exec vitest run test/product-import-vat.test.js` (in server/) → 9 passed; apply + route tests → 30 passed; the other 8 server test files of FOCUSED_TESTS → 137 passed.
- evidence: `ng test --include=…/product-import.component.spec.ts` → 120 SUCCESS; the other 7 focused specs → 90 SUCCESS.
- evidence: `node --test scripts/test/style-712.test.mjs` → 4 pass; `style-888.test.mjs` → 10 pass; `pnpm run build` → exit 0.
