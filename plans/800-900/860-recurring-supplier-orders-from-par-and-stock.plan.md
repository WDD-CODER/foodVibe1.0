# Plan 860 — Reorder from the shelf: a supplier order suggested from par levels and the last stock count

Status: done
Depends-on: 845, 847, 858
Snapshot: 055badcd

## Problem Statement
A restaurant orders from the same few suppliers every few days, and it does not know the quantities from an event: it knows how much of each thing it wants on the shelf (the par level, plan 858) and how much is there now (the last stock count). Today the only supplier orders in the app are built from a catering event (plan 435, saved by plan 845). A restaurant chef therefore writes the order by hand on a phone every morning, forgets what was already ordered yesterday, and does not see that the supplier delivers only on Tuesdays or has a minimum (audit-R.md R-03, program-plan Wave 3).

This plan adds one screen, «הזמנה לפי המלאי», that suggests the order. For every product that has a par level, the suggestion is `par - on hand - already on order`, rounded up to whole packs, grouped by the supplier the product is normally bought from. Each supplier card shows the supplier's next delivery day, the order-by date, and a warning when the card is under the supplier's minimum (plan 847). The chef edits any quantity, saves the card as a draft purchase order, or sends it by WhatsApp, share or copy; sending marks it sent (plan 845's record), and a sent order counts as «on order» in the next suggestion, so tomorrow's screen does not ask for the same goods again.

"Recurring" here means the chef opens the same screen each ordering day and gets a fresh suggestion; nothing is sent or scheduled by itself.

Facts verified in the code (`origin/orch/pilot-1b`, 2026-12-04, plus what the Depends-on plans add):
- No stock-derived order exists. `supplier-orders.component.ts` builds cards only from an event plan (`buildSupplierOrders` in `src/app/core/utils/supplier-orders.util.ts`).
- On-hand comes from `GET /api/v1/stock/on-hand` (`server/routes/stock.js`), rows `{ productId, baseQuantity, countedAt }`, in the product's base unit, already read in the browser by `StockCountService.loadOnHand()` (`src/app/pages/inventory/services/stock-count.service.ts`). It is allowed only for roles that may create stock counts; a refused read must leave the screen usable. A product never counted has no row.
- A product's suppliers are `Product.sources` (`supplierId`, `price` per base unit); `minStockLevel` exists but is not a par. Packaging per supplier comes from plan 843 (already in the run branch); the supplier terms `deliveryDays`, `minOrderMov`, `leadTimeDays` are read by plan 847's `src/app/core/utils/supplier-schedule.util.ts` (`planSchedule`, `checkMinimum`).
- Plan 845's `purchaseOrders` record has `eventIds` as 1 to 20 strings and `source` as `event | manual`. A stock-derived order has no event, so this plan widens that schema: a new `source` value `stock` that allows an empty `eventIds`. Every other source still needs at least one event id.
- Plan 858 (par levels) is expected to store a par quantity per product, in the product's base unit, possibly by day type. This plan only READS it; Step 0 finds the real field and reader in plan 858's files and uses them as they are named.
- Plan 806 (order by kind of goods, design placeholder) is not built here. The supplier of a line is chosen by one small function, so 806 can change it later without touching the saved record.

## Goals & Success Criteria
**Primary:** on a restaurant business with par levels and a finished stock count, the chef opens «הזמנה לפי המלאי», sees per supplier what to order, sends one card, and on reopening the screen that supplier's goods no longer appear as missing.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/purchase-orders.test.js` with these added cases passing by name: "a stock order with no events is saved", "an event order with no events is still 400", "a stock order cannot list more than 20 events", "an unknown source is 400".
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/reorder-suggestions.util.spec.ts` (suggestion is par minus on hand; on hand at or above par suggests nothing; a sent order counts as on order; a draft, cancelled or received order does not; an uncounted product is listed as not counted and not suggested; a count older than 7 days is marked stale; rounding up to whole packs; the supplier is the cheapest priced source and a product with no priced source goes to the no-supplier group; a manual quantity of 0 drops the line; the message text) and `src/app/pages/inventory/components/reorder/reorder.component.spec.ts` (cards by supplier, below-minimum warning, edit a quantity, save as draft, send saves first and marks sent, a failed save does not open WhatsApp, a refused on-hand read shows the retry message, empty state without par levels).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/860-recurring-supplier-orders-from-par-and-stock.plan.md` prints `ARCH: ok`.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [ui] `e2e/ui/860-1.spec.ts`: signed in as the QA account, with the exact request `/api/v1/stock/on-hand` answered with an empty list, open `/inventory/reorder` → the text «הזמנה לפי המלאי» shows.
- [human] As the owner of a business with par levels (plan 858) and one finished stock count where one product is below its par: open «הזמנה לפי המלאי» from the inventory chips. That product's supplier card lists it with the numbers «רמה», «במלאי», «בהזמנה», «להזמין», and «להזמין» equals par minus stock.
- [human] On that card press «שליחה ב-WhatsApp» (the chat opens in another tab), then come back and reload the screen: the supplier's card is gone or the line is gone, and the screen shows «בהזמנה» with the quantity you sent for that product.
- [human] Make a supplier's card total lower than its minimum order: the card shows «מתחת למינימום הזמנה» with the missing amount, and the send buttons still work.
- [human] Edit one quantity to 0: the line disappears from the saved draft and from the message text.
- [human] As staff (not owner): the screen opens, a card can be saved and sent, and no price or total is shown.
- [human] With the server stopped after the screen opened, press «שמירה כטיוטה»: a red «השמירה נכשלה» shows, the card keeps its quantities, and WhatsApp does not open on «שליחה».
- [human] any list page on a phone and on a desktop · look at the rows · the page header matches the other list pages and every row stays on one line — here: the reorder screen's cards.
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own — here: the first load of the reorder screen.
- [human] the list's page with no items · open the page · a message says the list is empty — here: a business with no par levels sees «עדיין לא הוגדרו רמות מלאי» with a link to set them.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: stop the server and reload the screen.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: the stale-count marker and the «לא נספר» marker.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: the send button on a card whose lines were all set to 0.
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the reorder screen.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the stale-count marker.
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once — here: changing a quantity changes the card's total and minimum warning at once.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: the send button on an empty card.

## Execution Mode
- Parallel: no with plans 845, 846, 855 and 858 (they define or edit `purchase-order.schema.ts`, `purchase-order.model.ts` and `purchase-order-data.service.ts`; this plan runs after all of them and adds to what they left). `public/assets/data/dictionary.json`, `src/app/pages/breadcrumbs.md` and `src/app/app.routes.ts` are append-only.
- Concurrent plans: 862, 863 (same wave-3b run). any that do not touch the purchase-order files or the inventory chips.
- Isolated DB: no — no data is reshaped; the schema is only widened.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/purchase-order.schema.ts
server/test/purchase-orders.test.js
src/app/core/models/purchase-order.model.ts
src/app/core/services/purchase-order-data.service.ts
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/core/components/tab-chips/tab-chips.component.ts
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
public/assets/data/dictionary.json
e2e/ui/860-1.spec.ts
src/app/core/guards/pending-changes-routes.spec.ts
src/app/pages/frontdesk/assistant/assistant-settings.data.spec.ts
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
- INV-1: preserves — prices of a saved order stay money fields (`expectedTotal`, `lines[].expectedPrice`, set by plan 845), so a staff write is stored without them; the screen shows estimates and card totals only to a role that passes the same `editMoney` check the supplier-orders sheet uses, and quantities and statuses are not money.
- INV-2: preserves — orders are read and written through the generic data API, which scopes by the token's `businessId`; on-hand comes from the business-scoped stock route.
- INV-4: preserves — the one Zod schema in `shared/schemas/` validates the widened `source` and `eventIds` rule on the server; the client type mirrors it.
- INV-none beyond these: no other invariant's `Touches` globs are reached.

## Reuse Check
- `reorder-suggestions.util.ts` — family: helpers — rung: 3 — why: pure suggestion logic is a new topic file beside `supplier-orders.util.ts` and `stock-count.util.ts`; it reuses `toWhatsAppPhone`, `unitLabel` and `formatDate` from `supplier-orders.util.ts`, and `planSchedule` / `checkMinimum` from plan 847's `supplier-schedule.util.ts`, and does not repeat them.
- `ReorderComponent` — family: list-page — rung: 3 — why: a screen of its own; the closest existing screen, `StockCountComponent`, is a count form and cannot show supplier cards. It reuses `app-page-header`, `app-empty-state`, `app-supplier-picker`, the shared tooltip directives, `c-chip` and the stock service's `loadOnHand()`.
- `PurchaseOrderDataService` — family: entity-data-service — rung: 1 — why: no new service; orders go through the existing one, to which this plan adds one read (open orders) only. No new `.c-*` class.
- Reorder screen (`reorder.component.ts`) classes `.reorder`, `.reorder__state`, `.reorder__error`, `.reorder__list`, `.reorder__card`, `.reorder__head`, `.reorder__name`, `.reorder__warn`, `.reorder__line`, `.reorder__line-name`, `.reorder__values`, `.reorder__num`, `.reorder__mark`, `.reorder__box`, `.reorder__total`, `.reorder__actions`, `.reorder__manual` — family: list-page — rung: 2 — why: page-local placement over the `.c-stack`, `.c-cluster`, `.c-note` and `.c-glass-card` engines.

## Adopt Check
- none — why: no npm package; arithmetic and dates are plain code.

## Defaults
- house-tooltip — applies — how: markers and the disabled-send reason use `[appTooltip]` / `[appDisabledWhy]`, never a browser `title`.
- hints-in-tooltips — applies — how: the explanation of the stale-count and «לא נספר» markers is a tooltip, not printed text.
- loading-and-error-states — applies — how: a failed read of orders or products shows a readable error with a retry; a failed on-hand read shows the cards with «המלאי לא נטען» and no suggestions rather than a blank page.
- empty-state-on-list — applies — how: no par levels, or nothing to order today, shows `app-empty-state` with a plain sentence.
- confirm-destructive-action — exception — why: nothing is deleted; setting a quantity to 0 only drops the line from the order being built.
- unsaved-changes-on-leave — exception — why: edited quantities are a working suggestion, recomputed on every visit; nothing the chef would mourn is lost, and saved drafts hold what matters.
- unit-dropdown-add — exception — why: no unit dropdown is added; units come from the product.
- app-list-container — applies — how: the cards sit in the app's standard list container with the standard page header.
- one-breakpoint-set — applies — how: the component scss uses the shared breakpoint variables only.
- anchored-popup — exception — why: no popup is added; the tooltip is the shared one.
- modal-centered — exception — why: the screen is a page, no modal is added.
- modal-scrollable — exception — why: no modal is added.
- disabled-explains-why — applies — how: send and save buttons on an empty card use `[appDisabledWhy]` with «אין שורות להזמנה».
- house-keyboard-focus — applies — how: plain buttons and inputs with the shared focus ring.
- row-action-icons — exception — why: the actions are text buttons on the card; no row icon is added.
- live-summary — applies — how: the card total and the minimum warning are `computed()` over the edited quantities.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive dismisses on tap.
- house-column-carousel — exception — why: the lines are a vertical list on a phone, not a wide table.
- house-sideways-row — exception — why: no row of chips wider than the screen.
- dropdown-opens-down — exception — why: the supplier choice uses the shared `app-supplier-picker`, which already places itself in the viewport.
- house-scroll — exception — why: the page scrolls as a whole; no inner scroll area.
- loader-centered — applies — how: the first load uses the app's centered loader.
- leave-and-return — exception — why: the only link, to the par-level screen from the empty state, is a plain link.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

Symbols to check by name in the run branch: plan 845's `purchaseOrderSchema` (`source`, `eventIds`, `status`, `lines[]`, `sentLines`, `sendCount`) and `PurchaseOrderDataService` (and what plan 855 added to the schema, e.g. `sentVia` `email`); plan 847's `planSchedule(terms, eventDate, now)` and `checkMinimum(terms, total, partial)`; plan 843's per-supplier pack rounding on `RawLine.purchase`; plan 858's par field and its reader (name, unit, day-type handling). If `planSchedule` requires an event date, STOP and offer `approved: src/app/core/utils/supplier-schedule.util.ts` to make it optional. If plan 858 stores par only for prep or dishes and not per raw product, STOP and tell the Human: this plan needs a par per raw product.

## User Stories
- As a restaurant chef, I want a suggested order made from my par levels and my last count, so that I do not write it from memory every morning.
- As a restaurant chef, I want goods I already ordered to count as on the way, so that I do not order them twice.
- As a restaurant chef, I want to see each supplier's delivery day and minimum before I send, so that I do not miss a delivery or get a refused order.
- As a restaurant chef, I want to change any quantity and send the order from my phone, so that the suggestion helps without deciding for me.
- As an owner, I want staff who send orders not to see prices, so that money stays hidden as today.

## Functional Requirements

### Must Have (P0)
- [ ] **Widen the saved order:** in `purchase-order.schema.ts` add the `source` value `stock`; `eventIds` may be empty only when `source` is `stock` (every other source needs 1 to 20); an unknown source or more than 20 events stays 400. A stock order has `eventIds: []` and, when the chef sets one, `deliveryDate` (the supplier's next delivery day).
- [ ] **The suggestion** (pure, `buildReorderSuggestions(products, onHand, orders, par, now)`): for every product that has a par: `onOrder` = sum of `buyQty` of that product in orders with status `sent` or `partially_received` (any source, including event orders); `toOrder` = `max(0, par - onHand - onOrder)` in the base unit, rounded up to whole packs with the same pack rounding the event cards use (plan 843). `toOrder` of 0 means the product is not listed as needed, but it is still shown in a collapsed «מכוסה» count. A product with a par but no on-hand row is listed under «לא נספר» with no suggested quantity (the chef can type one). A count older than 7 days is marked stale.
- [ ] **The supplier of a line:** the product's lowest-priced source with a price above 0 whose supplier still exists; with several equal, the first. A product with no such source goes to a «ללא ספק» group that can be copied but not saved or sent. The chef may pick another of the product's own sources from the shared `app-supplier-picker` on the line; the choice lasts for this visit only.
- [ ] **Supplier cards:** one card per supplier, each line showing the product name, `רמה` (par), `במלאי`, `בהזמנה`, an editable `להזמין` quantity with its unit, and the pack text when the product is packed. A quantity of 0 removes the line from the order. The card header shows the supplier's next delivery day and order-by date and the below-minimum warning with the missing amount, all from plan 847's functions; no terms → no schedule line; a card with an unknown (partial) total shows the «can't check» text of plan 847. Money (estimate, card total, minimum gap) appears only for a role that passes `editMoney`; warnings are advisory and never block sending.
- [ ] **Save as draft:** «שמירה כטיוטה» saves the card as a `stock` order, `draft`, `eventIds: []`, the lines as edited, `deliveryDate` = the next delivery day when known. When an open draft of source `stock` exists for this supplier, it is updated, not duplicated. Success «ההזמנה נשמרה»; failure «השמירה נכשלה» and nothing else happens. Cards of the no-supplier group have no save button.
- [ ] **Send:** «שליחה ב-WhatsApp» (phone works) or the share sheet, else copy, exactly as plan 845's sheet: the draft is saved first, and only when that save succeeds the chat opens; then the order is `sent` with `sentAt`, `sentVia`, `sentLines` and `sendCount` + 1. A copy to the clipboard does not mark sent; the card then offers «סימון כנשלחה». The message starts «הזמנה ל-{supplier}» with the date, then one line per product with quantity and unit (pack text when packed), and never contains par, stock or prices.
- [ ] **On order, not twice:** the next load counts the sent order as `onOrder` (above), so the product's `toOrder` falls. A sent order stops counting when its status becomes `received` or `cancelled` (plan 846 sets `received` when goods are receipted).
- [ ] **Where it lives:** route `/inventory/reorder` (a child of the inventory routes, appended) with a chip «הזמנה לפי המלאי» in the inventory group of `tab-chips.component.ts`, icon `shopping-cart`; if that icon is not already registered in `src/app/app.config.ts`, use `list-checks` instead (do not edit app.config).
- [ ] **Failure rules:** a refused or failed on-hand read (403 or error) shows the screen with «המלאי לא נטען» and no suggested quantities, and a retry button; a failed read of orders is a readable error with retry; a business with no par levels shows the empty state with a link to the screen where plan 858 sets them.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: list page with supplier cards (the `app-list-container` page header, then cards) — mobile first, one card per supplier, lines as rows with the quantity input at the inline end; RTL, logical properties only; no new `.c-*` class: chips use `c-chip`, the few card styles live in the component scss.
- Dictionary keys to append (section `general`): `reorder_title` («הזמנה לפי המלאי»), `reorder_par` («רמה»), `reorder_on_hand` («במלאי»), `reorder_on_order` («בהזמנה»), `reorder_to_order` («להזמין»), `reorder_covered` («מכוסה: {n}»), `reorder_not_counted` («לא נספר»), `reorder_not_counted_hint` («אין ספירת מלאי למוצר הזה. אפשר להקליד כמות בעצמכם.»), `reorder_stale_hint` («הספירה בת {n} ימים — ייתכן שהמלאי השתנה»), `reorder_save_draft` («שמירה כטיוטה»), `reorder_send_whatsapp` («שליחה ב-WhatsApp»), `reorder_mark_sent` («סימון כנשלחה»), `reorder_no_lines` («אין שורות להזמנה»), `reorder_stock_failed` («המלאי לא נטען»), `reorder_empty_no_par` («עדיין לא הוגדרו רמות מלאי»), `reorder_empty_covered` («הכול מכוסה — אין מה להזמין היום»), `reorder_set_par_link` («הגדרת רמות מלאי»), `reorder_message_title` («הזמנה ל-{supplier}»), `reorder_next_delivery_for` («אספקה הבאה: {when}»). Reuse existing keys for «ההזמנה נשמרה», «השמירה נכשלה» (`save_failed`), the minimum and schedule texts of plan 847, `chip` keys, and `retry`. The chip key `reorder_title` is also the chip's label.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A0: Run the reality check — confirm the symbols named under Step 0 in the run branch and print one line per plan (845, 847, 843, 858, 855); stop only on a conflict — no files written
- [x] A1: Let a saved order come from stock instead of an event — add `stock` to the sources and allow empty event ids for it only; every other source keeps 1 to 20 — shared/schemas/entities/purchase-order.schema.ts, src/app/core/models/purchase-order.model.ts
- [x] A2: Test the widened order on a real test database — the four cases named in Done-when — server/test/purchase-orders.test.js
- [x] A3: Let the client read the orders that are still on the way — add one read to the order service that returns drafts and orders in status sent or partially received, newest first, and a helper to update the one open stock draft of a supplier — src/app/core/services/purchase-order-data.service.ts
- [x] A4: Write the suggestion logic and its tests — par minus on hand minus on order, whole packs, supplier choice, stale and uncounted marks, the order message — and cover each case named in Done-when — src/app/core/utils/reorder-suggestions.util.ts, src/app/core/utils/reorder-suggestions.util.spec.ts
- [x] A5: Build the reorder screen — load products, suppliers, par, on-hand and open orders; supplier cards with editable quantities; delivery day, order-by and minimum warning from plan 847; save as draft, send (save first, then open the chat, then mark sent), mark as sent after a copy; empty, error and retry states; money only for `editMoney` — src/app/pages/inventory/components/reorder/reorder.component.ts, src/app/pages/inventory/components/reorder/reorder.component.html, src/app/pages/inventory/components/reorder/reorder.component.scss
- [x] A6: Test the screen — one case for each flow listed for the component spec in Done-when — src/app/pages/inventory/components/reorder/reorder.component.spec.ts
- [x] A7: Make the screen reachable — append the route under inventory and the chip in the inventory group; add the folder to the pages breadcrumbs — src/app/app.routes.ts, src/app/core/components/tab-chips/tab-chips.component.ts, src/app/pages/breadcrumbs.md
- [x] A8: Add the on-screen texts — the keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A9: One browser check — write `e2e/ui/860-1.spec.ts` as in the Done-when: sign in with `signInQa`, answer the exact URL `/api/v1/stock/on-hand` with an empty list, open `/inventory/reorder`, expect «הזמנה לפי המלאי» visible, save a screenshot; run it against the slot seeded with `pnpm run seed:qa` — e2e/ui/860-1.spec.ts

## Technical Considerations
- Dependencies: plan 845 (order record, service, `buildOrderMessage` style), plan 847 (`planSchedule`, `checkMinimum`), plan 858 (par levels), plan 843 (packs), `KitchenStateService`, `StockCountService.loadOnHand()`, `toWhatsAppPhone` / `formatDate` / `unitLabel` from `supplier-orders.util.ts`.
- New files needed: `src/app/core/utils/reorder-suggestions.util.ts` and its spec, the four `reorder.component.*` files, `e2e/ui/860-1.spec.ts`.
- Model changes: `PurchaseOrder.source` gains `stock`; `eventIds` may be empty for it.
- Backend / API: no new route; the generic `/api/v1/data/purchaseOrders` and the existing `GET /api/v1/stock/on-hand`.
- Auth and validation: generic API permissions as for plan 845; the Zod schema carries the new rule; on-hand needs the stock-count right, and a refusal is handled in the screen.
- Security surface: no secret, no new endpoint; the message is built on the client from the saved order, as in plan 845.
- Data / migration: none; the schema is widened, no stored order changes. The screen loads the business's orders and filters to open ones on the client: fine at pilot size, a server-side filter is a follow-up.
- Project checks: new file listed in `src/app/pages/breadcrumbs.md`; texts through `translatePipe` and the dictionary; signals only, `inject()`, `input()`/`output()`, no `any`.

## Out of Scope
- Prep need from the daily prep sheet (`par - on hand - on order + prep need`, audit R-03): the prep half waits for the daily prep sheet (R-02); this plan covers raw-product par only. Follow-up.
- Anything automatic: sending by itself, a schedule, reminders or push notifications. The chef opens the screen.
- Sending by email (plan 855 may add it to events' cards): follow-up to reuse it for stock orders.
- Reading received quantities of a partly received order: a `partially_received` order counts in full as on order until it is closed in goods receiving (plan 846).
- Day-type pars (weekday vs weekend) beyond what plan 858 already returns for a date; the screen asks plan 858's reader for today.
- Stock going up when goods are received (A4, stock ledger) and a theoretical stock between counts: the screen trusts the last count.
- Choosing suppliers by kind of goods (plan 806, a design placeholder): this plan keeps the supplier choice in one small function so 806 can replace it.
- An order history page, editing a sent order, cancelling an order, and moving a line to a supplier that does not sell it.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-03. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: a sent or partly received order counts in full as «on order» until it is received or cancelled, whatever its age; the chef closes it in goods receiving. The simplest rule; a stale sent order can hold back a reorder, and the screen shows the on-order number so it is visible.
- behaviour: a product that has a par but was never counted is not suggested, it is listed as «לא נספר»; ordering from a guessed zero would over-order.
- behaviour: the supplier of a line is the cheapest priced source; the chef's own pick on the line lasts for the visit only.
- behaviour: quantities are rounded up to whole packs, never down, so the order meets par.
- behaviour: one open stock draft per supplier is updated in place; two devices saving at once can leave two drafts, accepted for the pilot, as in plan 845.
- behaviour: the next-delivery date is advice only; sending is never blocked by a minimum or a late order.
- behaviour: no module switch; the screen sits in the inventory chips for any business that has par levels, and shows the empty state otherwise.
- Builder evidence: A0 reality check clean (`scope-check --drift` → REALITY: clean; 845/847/843/858/855 symbols present; `planSchedule` accepts no event date; par reader is `parFor(product.par, day)` in `par-level.util.ts`).
- `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); focused specs (reorder util + component, 22) → pass; tab-chips spec → pass (29); `vitest run test/purchase-orders.test.js` → 11 passed (incl. the 4 new cases); `pnpm run test:ci` → only the 2 tab-chips cases failed (chip added), fixed in `tab-chips.component.spec.ts` and rerun green.
- scope extended: src/app/core/components/tab-chips/tab-chips.component.spec.ts — the spec beside the scoped chips file lists the inventory chips; the new chip changes it.
- A9: `e2e/ui/860-1.spec.ts` written, not run (no running app in the builder folder).
- Retry: `kit-checks` → `KIT_CHECKS: ok (6 checks)`: the screen moved onto the `.c-stack` / `.c-cluster` / `.c-note` engines, its classes are declared in Reuse Check, and the two registry lines are in `docs/brain/component-families.md` (append-only in a run).
- Retry: a failed read of orders now says `load_failed`, not «השמירה נכשלה».
- behaviour: the «מכוסה: n» line opens to the covered products (par, on hand, on order) and also shows when nothing is left to order, so the sent quantity stays visible (the second `[human]` check). Reverse: replace the `<details>` with the plain count.
- Retry evidence (at 16870664): `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `pnpm run test:ci` → 0, TOTAL: 5039 SUCCESS (an earlier run lost the headless browser, the rerun had 1 unnamed failure that did not repeat on the last run); `pnpm run test:server` → 0, 11 passed; `scope-check --arch` → ARCH: ok; `log-query` → SKIP: no database configured.
- Fix rev-1: pack rounding and the line estimate now come from `priceAtSupplier` (the event cards' own function: the supplier's purchase unit first, then the source's pack fields); pack names are translated as on the event cards.
- Fix rev-2: behaviour: the line's supplier picker lists prices, so it shows only to a role that passes `editMoney`; staff keep the automatic cheapest supplier. Reverse: give `app-supplier-picker` a hide-price input (outside this scope) and show it to every role.
- Fix rev-3: the card header shows the order-by date (next delivery minus lead time), with the cutoff time when the supplier has one.
- Fix evidence (at f27c0e84): `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `pnpm run test:ci` → 0, TOTAL: 5044 SUCCESS; `pnpm run test:server` → 0, 11 passed; `scope-check --diff=origin/orch/pilot-w3` (this worktree's copy) → SCOPE: ok; `kit-checks` → ok (6 checks); `scope-check --arch` → ARCH: ok; `log-query` → SKIP: no database configured.
- 2026-12-27, checked on main: the owner flow passes (16 suggested, sent once, then listed under "on order") and e2e/ui/860-1 passes. The staff check FAILS: since plan 917 the server removes prices for staff, so `chooseReorderSupplier` finds no priced source and every line lands in the «ללא ספק» card with no save or send button. Kept open until that is fixed.
- The staff fix is plan 1028. After it merges, repeat only the staff check, then close this plan.

- Closed 2026-12-28: the last open check (staff save an order and see no price) was answered with `done` on the build of plan 1028, now on main (#822). The owner flow and e2e/ui/860-1 passed on 2026-12-27.
