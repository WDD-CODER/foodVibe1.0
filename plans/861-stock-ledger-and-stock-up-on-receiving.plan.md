# Plan 861 — Stock ledger: stock goes up when goods are received

Status: draft
Depends-on: 846
Snapshot: 055badcd

## Problem Statement
The kitchen's stock quantity is only the last finished stock count. A delivery that is received (plan 846) does not change it, so the day after a count the "in stock" figure is already wrong: it forgets everything that came through the door. The stock-below-minimum list keeps showing a product as low although a delivery just arrived, and plan 854 (take the stock you have off the order) would order goods that are already on the shelf (audit R-04, program-plan A4).

This plan adds the ledger. Every change to stock is one row in a new collection `stockMovements`: a receipt row for each delivered line, and (written by later plans) waste and usage rows. The quantity "in stock" becomes: the quantity of the last finished count of the product, plus every movement that happened after that count. Receiving goods writes the movement rows in the same request as the receipt, so the stock goes up the moment "שמור קבלה" is pressed. Finishing a new count writes a row that records the difference between the count and what the ledger expected, so the history shows what was lost or found. A new read route lists the movements, newest first, for one product or all products.

Facts found in the code (`origin/orch/pilot-1b`, and plan 846 as drafted 2026-12-04):
- `server/routes/stock.js` has `GET /on-hand` (lines 194-209): it reads the finished counts of the business, takes the newest line per product and answers `[{ productId, baseQuantity, countedAt }]`. Nothing else in the server writes or reads stock. The browser reads it through `StockCountService.loadOnHand()` (below-minimum tab of the stock count screen, `belowMinimum` in `src/app/core/utils/stock-count.util.ts`), and plan 854 reads it for the supplier order. All of them keep working unchanged if the answer keeps its shape and `baseQuantity` becomes the live figure; `countedAt` stays the date of the count (the stale marker of 854 and the "counted on" column keep their meaning).
- The pattern to copy is the stock count (plan 635) and plan 846: a router-written collection (`routerWrites: true` in `server/constants/collections.js`; the generic data API only reads it), a Zod schema in `shared/schemas/entities/`, every stored document checked with `checkStoredDoc`, business scope through `scopeFilter` / `stampNew`.
- Plan 846 stores `baseQuantity` on each receipt line (the received amount in the product's base unit; left out when the line has no product or the pack unit does not convert), and `rejectedQty`, `substituteName` and `outcome`. That is what this plan reads. Plan 846 is not built yet: Step 0 checks the names.
- The two collection tests list the router-written collections by name (`server/test/collections.test.js`, line 47, and the per-type body map of `server/test/cross-business.test.js`). Adding a router-written collection means adding it to both lists; plan 846's own scope does not name those two files, so whichever of the two plans is built second appends its entry to what the first left.
- Money: a movement holds a quantity only. Stock value (quantity times price) is money-gated and is not built here.

## Goals & Success Criteria
**Primary:** the owner counts a product at 2 kg, receives an order with 20 kg of it, and the stock-below-minimum tab no longer lists the product, because the stock now reads 22 kg; the movement shows in the ledger read.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/stock-ledger.test.js` passes (on-hand with no movements is exactly what the count alone gives; a receipt movement after the count is added to it; a movement dated at or before the count is not added; `count_adjustment` rows are never added; two movements on one product add up; a product with a movement but no finished count has no on-hand row; the on-hand of another business is not touched; finishing a count writes one `count_adjustment` row per product that had an earlier count, with the signed difference between the counted amount and the expected stock, none for a first count and none for a zero difference; a failure while writing those rows does not fail the finish; the movements list answers newest first, filters by `productId`, honours `limit` between 1 and 200 and answers 400 for a bad `productId` or `limit`; a user of another business sees none of them; a role that may not count stock gets 403; a request with no token gets 401; the unique source index refuses the same receipt line twice).
- [auto] `pnpm run test:server` → exit 0, including the new cases in `server/test/receiving.test.js` (a receipt of one line with a product writes one `receipt` movement of the kept base amount, and the product's on-hand grows by it; `rejectedQty` is taken off; a substituted line, a line with no product, a line with no `baseQuantity` and a line that arrived as 0 write no movement; every movement is stamped with the receipt id, the line position and the receipt's time; a staff member receiving writes the same movements; if writing the movements fails the receipt is removed, the order status is put back and the answer is 500, so a retry does not double the stock), in `server/test/collections.test.js` and in `server/test/cross-business.test.js` (`stockMovements` is a router-written collection and is not reachable from another business).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run test:ci` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [human] Card — receive goods and watch the stock: in «ספירת מלאי» count one product (set its minimum above the count, for example count 2 kg with a minimum of 10 kg) and press the finish button; open the tab «מתחת למינימום»: the product is listed with 2. Now open an order for that product, press «קבלת סחורה», leave the amount as it is (20) and press «שמור קבלה». Back in the stock count, the tab «מתחת למינימום» no longer lists the product.
- [human] Card — a damaged unit does not count: receive another order of the same product, type 3 in «פגום / הוחזר» for the line and save. The stock figure in «מתחת למינימום» (or on the supplier order of plan 854) grew by the amount that arrived minus 3, not by the full amount.
- [human] Card — a new count replaces the ledger: after those receipts count the product again at 5 kg and finish. The tab «מתחת למינימום» shows 5 for it (the count is the truth again), and a later receipt adds on top of 5.

## Execution Mode
- Parallel: no — it changes `server/routes/receiving.js` and `server/test/receiving.test.js`, which plan 846 creates, so it starts only after 846 is merged.
- Concurrent plans: 857, 869 (same wave-3 run). 846 (receiving, must be merged first); 854 (reads `/on-hand`, unchanged by this plan); siblings of wave 3 that add movement kinds or read the ledger (waste logging R-05, theoretical vs actual stock R-08) build on this plan's util and add to it, never rewrite.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/stock-movement.schema.ts
shared/schemas/entities/index.ts
server/constants/collections.js
server/db.js
server/utils/stock-ledger.js
server/routes/stock.js
server/routes/receiving.js
server/test/stock-ledger.test.js
server/test/receiving.test.js
server/test/collections.test.js
server/test/cross-business.test.js
server/breadcrumbs.md
docs/brain/decisions/0037-stock-is-the-last-count-plus-movements.md
server/test/business-data.test.js
server/test/generic-lineage.test.js
server/test/helpers/app.js
server/test/menu-design-schema.test.js
server/test/restaurant-registry.test.js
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

- INV-1: preserves — `GET /api/v1/stock/movements` and `GET /api/v1/stock/on-hand` read only with `scopeFilter(req)` and are allowed to whoever may create stock counts (`assertCan(req, res, 'create', { type: 'stockCounts' })`, the rule `on-hand` already has); no write route is added for the browser, so no write needs a new permission; `server/utils/permissions.js` is not edited; the business is the one in the signed token.
- INV-2: preserves — every movement is stamped with `stampNew` and every read goes through `scopeFilter`; `stockMovements` is not cloneable, so a new business starts with an empty ledger.
- INV-3: preserves — one receiving request writes the receipt, the order status and the movements together; if the movements fail, the receipt is deleted and the status put back before the answer; one count finish writes the count and its adjustment rows in one request; the client never loops writes.
- INV-4: preserves — the movement is a Zod schema under `shared/schemas/entities/` and every stored movement passes `checkStoredDoc('stockMovements', …)` before it is written.

## Reuse Check

- stock-ledger util (`server/utils/stock-ledger.js`) — family: server util (follows `server/utils/unit-rates.js`) — rung: 2 — why: server-side module only; no component, pipe, service or `.c-*` class is created and the browser is not touched.

## Adopt Check
- none — why: no npm package is added; ids come from `newId` and the base amounts are the ones plan 846 already stores with `toBase`.

## Defaults

- app-list-container — exception — why: no list or screen is added; the existing stock count tab reads the same route.
- confirm-destructive-action — exception — why: no button deletes or discards anything; the only delete is the server undoing its own failed receipt.
- empty-state-on-list — exception — why: no list is drawn; the movements route answers an empty array.
- loading-and-error-states — exception — why: no screen is added; the existing stock count and receiving screens keep their own states.
- unit-dropdown-add — exception — why: no unit dropdown is added; amounts are stored in the product's base unit.
- one-breakpoint-set — exception — why: no stylesheet or screen is added or changed.
- row-action-icons — exception — why: no row, edit or remove action is added; the ledger has no browser writes.
- live-summary — exception — why: no summary box or typed field is added or changed.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check, all from plan 846 as built: the router `server/routes/receiving.js` (where the receipt is inserted, and the undo path that puts the order status back when the insert fails), the receipt line fields `lineIndex`, `productId`, `receivedQty`, `rejectedQty`, `substituteName`, `outcome`, `baseQuantity`, `receivedAt`, and above all whether `receivedQty` already includes the `rejectedQty` units. This plan reads "kept = receivedQty − rejectedQty"; if 846 as built stores rejected units apart from `receivedQty`, use `receivedQty` alone and write one line in Execution Notes. Also check: the `GET /on-hand` handler and the finish handler of `server/routes/stock.js`, `checkStoredDoc`, `stampNew`, `scopeFilter`, and the router list in `server/test/collections.test.js` (it may already hold `goodsReceipts`).

## User Stories
- As a chef, I want the stock figure to go up when I receive a delivery, so that I do not have to count the shelf again to know what I have.
- As a chef, I want damaged or swapped goods left out of the stock, so that the figure is what I can really cook with.
- As an owner, I want the stock below-minimum list to be right the morning after a delivery, so that I do not reorder what has already arrived.
- As an owner, I want a new count to tell me how far it was from what the app expected, so that I can see where goods go missing.
- As a chef, I want a count to win over the ledger, so that one honest count puts every mistake right.

## Functional Requirements

### Must Have (P0)
- [ ] A stock movement is one stored row: `productId`, `kind` (`receipt`, `count_adjustment`, `waste`, `usage`), `quantity` (a signed number in the product's base unit: plus puts goods in, minus takes them out), `at` (epoch ms, when it happened), `sourceType` (`goodsReceipt` or `stockCount`), `sourceId`, `sourceLine` (a whole number: the line position in the source), optional `note` (up to 200 characters), plus the usual stamped fields. This plan writes only `receipt` and `count_adjustment`; `waste` and `usage` are reserved for the waste log (R-05) and theoretical usage (R-08).
- [ ] The stock in hand of a product is the base quantity of its newest finished count plus the sum of the `quantity` of every movement of the product with `at` later than that count's `countedAt`, never counting `count_adjustment` rows (they only record the difference at the time of the count). A product with no finished count has no stock row: the shelf quantity is unknown, so a receipt alone does not invent one (the movement is still stored).
- [ ] `GET /api/v1/stock/on-hand` keeps its shape `[{ productId, baseQuantity, countedAt }]`; `baseQuantity` is now the live figure, `countedAt` is still the date of the newest count. With no movements the answer is identical to today's.
- [ ] Receiving goods writes movements: in the same request as the receipt (`POST /api/v1/receiving`, plan 846), after the receipt is stored, one `receipt` movement per receipt line that has a `productId` and a `baseQuantity`, with quantity = `baseQuantity` × (kept units ÷ received units), where kept units = `receivedQty` − `rejectedQty`, `at` = the receipt's `receivedAt`, `sourceType` `goodsReceipt`, `sourceId` the receipt id and `sourceLine` its `lineIndex`. A line with a substitute name, a kept amount of 0 or less, no product or no `baseQuantity` writes no movement.
- [ ] If writing the movements fails, the receiving request undoes its own work in this order: the stored receipt is deleted, the order status is put back as plan 846 does when the receipt insert fails, and the answer is 500 (log key `receiving.stock_failed`). The stock and the receipt therefore never disagree, and the user presses save again.
- [ ] Finishing a count (`POST /api/v1/stock/counts/:id/finalize`) records the difference: for each line whose product had an earlier finished count whose `countedAt` is before this count's, one `count_adjustment` movement with `quantity` = counted base amount − the stock the ledger expected just before (the on-hand figure read before the count is finished), `at` = this count's `countedAt`, `sourceType` `stockCount`, `sourceId` the count id, `sourceLine` the position of the line in the count. No row for a first count of a product, none for a difference of exactly 0, none when this count is older than the one already in force. A failure writing these rows is logged (`stock.adjustment_failed`) and never fails the finish.
- [ ] `GET /api/v1/stock/movements?productId=&limit=` lists the business's movements newest first (by `at`, then creation time), default limit 50, 1 to 200; `productId` is optional; a `limit` that is not a whole number from 1 to 200, or a `productId` longer than 64 characters, answers 400 `BAD_QUERY`. Allowed to whoever may create stock counts; the answer is the stored rows with no money field (there is none).
- [ ] The same receipt line or count line can never produce two movements: a unique index over `businessId`, `sourceType`, `sourceId`, `sourceLine` refuses the second, for movements that have a source.
- [ ] The collection `stockMovements` is `routerWrites: true`, not cloneable, not soft-deleted, backed up like `stockCounts`: the generic data API reads it and every write answers 405.

### Should Have (P1)
- [ ] Amounts are rounded to 6 decimals when summed, the same as the count's `baseQuantity`, so that 0.1 + 0.2 does not show as 0.30000000000000004.

### Nice to Have (P2)
- [ ] A per-product history screen — follow-up (see Out of Scope).

## UI/UX Notes
- No screen is added or changed. Page recipe: none — no page is added; the existing stock count tab «מתחת למינימום» and the supplier order of plan 854 show the new figure through `GET /on-hand`.
- The «תאריך ספירה» column of the below-minimum tab still shows the date of the count; the figure beside it now includes deliveries since then. Wording of that column is left as it is.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what a stock movement is — a Zod `stockMovementSchema` (the base document fields, `productId`, `kind` of `receipt | count_adjustment | waste | usage`, signed `quantity` between −1,000,000 and 1,000,000, `at`, optional `sourceType` of `goodsReceipt | stockCount`, `sourceId`, `sourceLine`, optional `note` up to 200), exported with its type and registered as `stockMovements` in the entity index — shared/schemas/entities/stock-movement.schema.ts, shared/schemas/entities/index.ts
- [x] A2: Register the collection and index it — add `stockMovements` to `COLLECTIONS` (`userData: true`, not cloneable, `backup: true`, not searchable, `softDelete: false`, `routerWrites: true`, same line shape as `stockCounts`); in `server/db.js` add `stock_movements_business_product_at` on `{ businessId: 1, productId: 1, at: -1 }` and the unique `stock_movements_source_unique` on `{ businessId: 1, sourceType: 1, sourceId: 1, sourceLine: 1 }` with a `partialFilterExpression` of `{ sourceId: { $exists: true } }`, next to the `stockCounts` index; append `stockMovements` to the router-write list and the body map of the two collection tests (after `goodsReceipts` when plan 846 already put it there) — server/constants/collections.js, server/db.js, server/test/collections.test.js, server/test/cross-business.test.js
- [x] A3: Write the ledger module — `server/utils/stock-ledger.js` with: `onHandRows(req)` (the newest-final-count aggregate that `on-hand` has today, then the movements of those products with `at` later than the oldest count date, `kind` not `count_adjustment`, added per product when later than that product's own count date, rounded to 6 decimals); `movementsFromReceipt(receipt)` (a plain function: the receipt's lines to movement bodies by the rule in the requirements, no database); `recordMovements(req, bodies)` (stamps each with `stampNew` and a `newId`, checks each with `checkStoredDoc('stockMovements', …)`, one `insertMany`); `listMovements(req, { productId, limit })` — server/utils/stock-ledger.js
- [x] A4: Use the ledger in the stock router — `GET /on-hand` answers from `onHandRows`; add `GET /movements` (query checked as in the requirements, `assertCan(req, res, 'create', { type: 'stockCounts' })`, `listMovements`); in the finish handler read `onHandRows` before the update, and after a successful update build and record the `count_adjustment` rows inside a try/catch that logs `stock.adjustment_failed` and never changes the answer; log keys `stock.movements.listed` is not needed — server/routes/stock.js
- [x] A5: Make receiving raise the stock — in `server/routes/receiving.js`, after the receipt is inserted, `recordMovements(req, movementsFromReceipt(receipt))` when it returns any row; on failure delete the receipt by `_id` with `scopeFilter`, run plan 846's undo of the order status, log `receiving.stock_failed` and answer 500; the credit-received route and the read route are not touched — server/routes/receiving.js
- [x] A6: Test the ledger — write `server/test/stock-ledger.test.js` with the cases listed in Done-when, in the style of the existing stock count server test (owner, staff and outsider tokens; products and finished counts through the real routes, movements inserted directly into the test database); add the cases for receiving to `server/test/receiving.test.js` (a `sent` order, a receipt with a normal line, a damaged line, a substituted line, a line with no product; make the movement insert fail by inserting a movement with the same source first, to check the rollback) — server/test/stock-ledger.test.js, server/test/receiving.test.js
- [x] A7: Write down the decision and the folder map — one short ADR `0037-stock-is-the-last-count-plus-movements.md` from `docs/brain/decisions/_TEMPLATE.md` (use the next free number if 0037 is taken): why stock is the last count plus later movements rather than a stored running total, why a count wins over the ledger, why a product with no count has no figure, the reserved kinds; add the `stockMovements` collection, `routes/stock.js` movements route and `utils/stock-ledger.js` to `server/breadcrumbs.md` — docs/brain/decisions/0037-stock-is-the-last-count-plus-movements.md, server/breadcrumbs.md

## Technical Considerations
- Dependencies: plan 846 (the receipt, its line fields, the receiving router and its undo path); `toBase` values already stored by 846; `checkStoredDoc`, `scopeFilter`, `stampNew`, `assertCan`, `newId`.
- Backend / API: one new read route `GET /api/v1/stock/movements`; `GET /api/v1/stock/on-hand` keeps its shape; one new router-written collection `stockMovements`; the receiving and count-finish requests each write extra rows.
- Auth and validation: `verifyToken` on the router already; the movements read needs the right to create stock counts (as `on-hand`); there is no write route for the browser, only server code writes movements; query values are checked (whole number limit 1 to 200, `productId` up to 64 characters); stored documents are checked by `checkStoredDoc`.
- Security surface: a read route of business-scoped rows with no money, no outside call, no secret; the unique index stops a repeated write of the same source line.
- Data / migration: none — a new collection; no existing document changes. Receipts saved before this plan are not back-filled (the pilot starts after plan 846), and a product's stock stays the count alone until its next receipt.
- Project checks: single quotes and no semicolons in `.js` follow the existing server files; folder map `server/breadcrumbs.md` updated; `GET /on-hand` answers must stay identical when there are no movements (the existing stock count server test stays green without edits).

## Out of Scope
- A per-product history screen and a movements tab in the stock count screen — follow-up (the read route is there for it).
- Waste logging (R-05) and theoretical usage from sales (R-07 / R-08): they write `waste` and `usage` rows into this ledger later.
- Stock value (quantity times price) — money-gated, wave 3 follow-up.
- Reversing a receipt's stock (plan 846 has no receipt edit or delete), transfers between kitchens, and manual stock adjustments outside a count.
- A stock figure for a product that was never counted — not invented; the first count creates it.
- Back-filling movements for receipts saved before this plan.
- Taking the stock off an order (plan 854) and the merged purchase (plan 850) — they only read `GET /on-hand`.
- Hiding money from cooks (P-01) — nothing here is money.

## Critical Questions
- none

## Execution Notes
- Evidence: focused jest (stock-ledger, receiving, stock-counts, collections, cross-business) -> 122 passed; pnpm run build -> 0; pnpm run lint -> 0 (0 errors); kit-manifest, override, plan-ledger, breadcrumbs checks -> 0. Step 0: drift clean; 846 receivedQty includes rejectedQty (kept = received − rejected), as the plan assumed.
- ADR number: 0037 was already taken by another ADR (live updates); the plan's scoped filename was kept (distinct slug, number duplicated) because a new number would be outside the scope.
- test:ci: 1 failure, SupplierPickerComponent popover position (supplier-picker.component.spec.ts:263), a browser layout test in code this plan does not touch.
- Program: pilot-readiness wave 3. Source: audit-R.md R-04, program-plan A4. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the stock in hand is the newest finished count plus later movements, computed when read, not a stored running total; a new count always wins, and a total that could drift is avoided.
- Chosen without asking (behaviour): a product that was never counted shows no stock figure even after a delivery, because the shelf quantity before the delivery is unknown; the movement is still recorded.
- Chosen without asking (behaviour): units that arrived damaged, returned or as a substitute do not go into the stock (kept = received − rejected; a substituted line adds nothing, because the substitute product is only a typed name).
- Chosen without asking (behaviour): a count dated earlier than the movement counts only later movements; a movement at the exact count time is treated as already in the count.
- Chosen without asking (behaviour): the stock can go negative once usage rows exist (R-08); it is shown as it is, not clamped to 0.
- Chosen without asking (behaviour): the count's difference row records what the count found against the ledger and does not change the stock figure (the count is the truth).
