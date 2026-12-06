# Plan 846 — Goods receiving against an order: what arrived, what was short, what is owed

Status: draft
Depends-on: 845
Snapshot: 8ba74b49

## Problem Statement
When a delivery arrives, the chef has no place in the app to say what actually came. Orders to suppliers (plan 845 saves them) end at "sent". Nothing records that 8 of the 10 cartons of tomatoes arrived, that the eggs were swapped for a different brand, that two trays were damaged, or that a shortage means the supplier owes a credit. Today the only trace is the invoice photo, which stores prices and quantities per line but is never compared with what was ordered (audit C-05), and the event closing only has an "arrived" tick per supplier with no item rows.

This plan adds a receiving screen for one order. It is built for a phone at the loading door: one card per order line, the quantity still expected is already filled in, the person changes only what differs, can mark damaged units, a substitute product, or a note, and saves. The server keeps the receipt as its own record, works out the outcome of each line (arrived in full, short, not delivered, over-delivered, damaged, substituted), moves the order to "partially received" or "received", and — for the owner — works out the money side: the price variance against the price on the order and the credit the supplier owes for shortages and damaged goods. The owner can mark a credit as received.

Facts found in the code (`origin/orch/pilot-1b`) and in the audit:
- There is no order record, receipt, credit or return entity today (audit C-05, C-04). The order record comes from plan 845 (drafted 2026-12-04): collection `purchaseOrders`, schema `shared/schemas/entities/purchase-order.schema.ts`, written through the generic data API, with `supplierId`, `supplierName`, `eventIds`, `deliveryDate`, `status` (draft / sent / partially_received / received / cancelled — 845 writes only draft and sent and reserves the other three for this plan), `lines[]` of `productId` (or null), `name`, `unit`, `buyQty`, optional `purchase { unit, count }` and optional `expectedPrice`, plus `sentLines` and `sendCount`. This plan reads the order, writes only the order's `status` and `updatedAt`, and never changes the order's schema.
- Plan 845 has no orders page: an order exists only as a status chip on a supplier's card in the «הזמנות לספקים» dialog. Receiving therefore brings its own entry point (a «קבלת סחורה» button on such a card) and its own small page `/receiving/<order id>`.
- The pattern to copy is the stock count (plan 635): a router-written collection (`routerWrites: true` in `server/constants/collections.js`; the generic data API only reads it), a router file `server/routes/stock.js` that checks every body with a shared Zod schema, computes base amounts on the server with `toBase` and `loadUnitRates`, and stores the document with `checkStoredDoc`. The receipt follows it.
- Money: `shared/schemas/money-fields.ts` lists the money fields per type; staff may never change them (`editMoney` is owner-only in `server/utils/permissions.js`). Any member of the business may receive goods, so the quantities are open to staff, while the price typed from the invoice and the credit amounts are owner/consultant only. Hiding money from cooks on reads is wave 3 (P-01) and is not done here.
- Stock does not go up on receiving: that is wave 3 (R-04 / A4). Each receipt line stores the base-unit amount (`baseQuantity`, computed with `toBase`, left out when the pack unit cannot be converted) so that the stock ledger can read receipts later.
- Plan 806 (open design: order from the few suppliers a kitchen uses per kind of goods) is not built here. Receiving works on one order, which has one supplier, so it does not care how the supplier was chosen and leaves 806 possible.

## Goals & Success Criteria
**Primary:** from a sent order's supplier card the chef opens "קבלת סחורה", changes only the lines that differ from the order, saves, and the order shows "התקבלה חלקית" or "התקבלה"; the owner sees the price variance and the credit due and can mark the credit as received.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/receiving.test.js` passes (a receipt for a sent order is stored with the outcome of each line worked out by the server; a full delivery moves the order to `received`; a partial one to `partially_received` and a second receipt covers the rest; a line received over the remaining amount is stored as `over`; `rejectedQty` makes the outcome `damaged`; a substitute name makes the outcome `substitute`; `closeOrder` closes an order with a shortage and stores the credit; a draft, cancelled or already received order answers 409 `ORDER_NOT_RECEIVABLE`; a line position that is not on the order, a repeated position, a line with no product (stored without `baseQuantity`), a negative amount and a body of an unknown shape answer 400; staff may receive quantities but a body with `paidPrice` from staff answers 403 and the stored receipt of a staff member has no money field; the owner's `paidPrice` produces the variance and `creditDue` from the order's expected price; marking a credit received is owner only and one way; a user of another business gets 404; `baseQuantity` is stored when the pack unit converts and left out when it does not).
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/pages/receiving/receiving.page.spec.ts` (the form starts with the remaining amount on every line, the summary counts change at once when a typed amount changes, the price fields are not drawn for staff, a finished order shows no form) and the new cases in `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` (the «קבלת סחורה» button shows for a sent and a partially received order only, and goes to `/receiving/<order id>`).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/846-1.spec.ts`: signed in as the QA account, with a sent order created through `/api/v1/data/purchaseOrders`, open `/receiving/<order id>`, change the first line's "התקבל" to 0 and press "שמור קבלה" → the text "התקבלה חלקית" shows on the page.
- [human] Card — on the demo data, open an event's «הזמנות לספקים», send a supplier card of three lines by WhatsApp, reopen the dialog, press "קבלת סחורה" on that card: each line shows the ordered amount and the "התקבל" field already filled with the same amount. Lower one line, press "בעיה" on another and type 1 in "פגום / הוחזר", leave the third: the summary under the title reads "1 תקין · 1 חסר · 1 פגום" and changes the moment a number is typed. Save: the order says "התקבלה חלקית", and the past-receipts panel shows the receipt.
- [human] Card — as the owner, type the invoice price on a line that is dearer than the order's price: the line shows the difference in a chip, and after saving the receipt shows "זיכוי לקבל" with the amount for the short and damaged units. Press "סמן שהזיכוי התקבל": the chip changes to "הזיכוי התקבל" and cannot be undone.
- [human] Card — sign in as a staff member (not the owner), open the same page: the amounts can be typed and saved, and no price field, variance or credit shows anywhere on the page.
- [human] Card — on a phone width (360px) the page fits without sideways scrolling and every field is reachable with a thumb; change a number, then follow the back link: a question asks whether to leave or stay.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: "שמור קבלה" while a line has a typed amount that is not a number, and "סמן שהזיכוי התקבל" for a staff member)
- [human] the list's page with no items · open the page · a message says the list is empty (here: an order with no receipts shows "עדיין לא התקבלה סחורה להזמנה הזאת" in the past-receipts panel)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: `/receiving/<an id that does not exist>` shows "ההזמנה לא נמצאה" with a retry, and a failed save leaves the typed amounts in place with the usual error message)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the outcome chips and the "סגור את ההזמנה עם מה שהגיע" switch explain themselves in a tooltip, with no explanation text on the page)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the receiving page; the confirm question when leaving with unsaved changes)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the outcome chips)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: the counts under the title and, for the owner, the credit due)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the disabled "שמור קבלה")
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the page while the order and its receipts load)

## Execution Mode
- Parallel: yes — shares append-only files (`public/assets/data/dictionary.json`, `src/app/app.routes.ts`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, the two `breadcrumbs.md`, `shared/schemas/money-fields.ts`, `shared/schemas/entities/index.ts`, `server/constants/collections.js`, `server/app.js`, `src/app/core/services/http-storage.adapter.ts`) with sibling plans 843–854.
- Concurrent plans: 849, 851, 852 — and 845 (saved orders — this plan starts only after it is merged, and adds a button and two chips to the supplier cards of the supplier-orders dialog that 845 extends); 836 and the supplier-logic and merged-purchase plans of this wave may also touch the supplier-orders component; they add to it, never rewrite.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/goods-receipt.schema.ts
shared/schemas/entities/index.ts
shared/schemas/receiving/receiving-input.schema.ts
shared/schemas/money-fields.ts
server/constants/collections.js
server/db.js
server/routes/receiving.js
server/routes/generic.js
server/app.js
server/test/receiving.test.js
server/test/collections.test.js
server/test/cross-business.test.js
server/breadcrumbs.md
src/app/core/services/http-storage.adapter.ts
src/app/pages/receiving/receiving.page.ts
src/app/pages/receiving/receiving.page.html
src/app/pages/receiving/receiving.page.scss
src/app/pages/receiving/receiving.page.spec.ts
src/app/pages/receiving/receiving.service.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
src/app/pages/breadcrumbs.md
src/app/app.routes.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/846-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `server/routes/receiving.js` scopes every read and write with `scopeFilter(req)`, authorises a receipt with `assertCan(req, res, 'create', { type: 'goodsReceipts' })` (any member of the business) and every money field with `assertCan(req, res, 'editMoney')` (owner and consultant; staff get 403), and `permissions.js` is not edited; a user of another business gets 404; the business is the one in the signed token, never one named by the request.
- INV-2: preserves — every query goes through `scopeFilter` / `stampNew` of `server/utils/business-scope.js`; `goodsReceipts` is not cloneable, so a new business starts with none.
- INV-3: preserves — one request writes one receipt and the order's status together (status first with a conditional filter, the receipt second, the status put back if the receipt fails); the client never loops writes.
- INV-4: preserves — the receipt shape and the request body are Zod schemas under `shared/schemas`; the router checks the body with `receivingInputSchema` and the stored document with `checkStoredDoc('goodsReceipts', …)` before writing.

## Reuse Check

- `receiving.page.ts` (the receiving page) — family: page-entry-loading — rung: 3 — why: one page for one record with a header, titled panels and a form, built from the `recipe-detail` pieces (`app-page-header`, `.c-glass-panel` sections) with the `entity-form` pieces for leaving with unsaved changes (`useUnsavedChanges`, `pendingChangesGuard`); no existing page receives goods, so the page is new while every piece in it is reused.
- `receiving.service.ts` (the browser's one client of the receiving routes) — family: entity-data-service — rung: 3 — why: it follows `StockCountService` (one `url_` helper over `API.*`, `firstValueFrom`); the second use is the same page, no other service sends receipts.
- `.rc-page`, `.rc-panel`, `.rc-h`, `.rc-meta`, `.rc-qty`, `.rc-done`, `.rc-summary`, `.rc-credit`, `.rc-lines`, `.rc-receipts`, `.rc-line`, `.rc-line-head`, `.rc-name`, `.rc-fields`, `.rc-problem`, `.rc-price`, `.rc-field`, `.rc-label`, `.rc-input`, `.rc-problem-btn`, `.rc-receipt`, `.rc-actions`, `.rc-note` (new component classes in `receiving.page.scss`) — family: page-entry-loading — rung: 3 — why: the page's own layout (stacked panels, one card per order line, a field grid) has no shared class; they use the app's tokens only.
The outcome rule is plain functions in the shared input schema file, used by the server and the page, so no new util file is created, and the page's `rc-*` classes live in its component `.scss`, so no new `.c-*` class is created.

## Adopt Check
- none — why: no npm package is added; ids come from `newId` (server), amounts are plain numbers and the unit conversion is the existing `toBase`.

## Defaults

- unsaved-changes-on-leave — applies — how: the page registers its typed amounts with `useUnsavedChanges` and the route has `pendingChangesGuard` as `canDeactivate`.
- confirm-destructive-action — exception — why: nothing is deleted or discarded by a button; a saved receipt cannot be removed, and leaving a changed form is already asked by the unsaved-changes guard.
- empty-state-on-list — applies — how: an order with no receipts shows `app-empty-state` with the message `receiving_no_receipts` in the past-receipts panel.
- loading-and-error-states — applies — how: the page shows `app-loader` until the order and its receipts are loaded, and `app-empty-state` with `alert-triangle`, the message `load_failed` and a `retry` button when loading fails or the order is not found.
- loader-centered — applies — how: the loader is the shared `app-loader`, centred in the page body.
- hints-in-tooltips — applies — how: the outcome chips and the close-the-order switch explain themselves with `[appTooltip]`, never as text on the page.
- house-tooltip — applies — how: every hint uses `[appTooltip]` / `[appDisabledWhy]`, never a browser `title`.
- tooltip-tap-dismiss — applies — how: the tooltips come from the shared directives, which already handle tap and dismiss.
- disabled-explains-why — applies — how: "שמור קבלה" and "סמן שהזיכוי התקבל" use `[appDisabledWhy]`.
- unit-dropdown-add — exception — why: no unit dropdown is added; the pack unit of a line is shown as text and comes from the order.
- leave-and-return — exception — why: the supplier-orders dialog holds no typed work when its button opens the receiving page, and the page's back link returns to the event page it came from.
- app-list-container — exception — why: the page shows one order's lines and one order's receipts as panels of cards, not a list page; the order list is plan 845's.
- house-column-carousel — exception — why: no table with columns is added; every line is a card.
- house-sideways-row — exception — why: no row of chips wider than the screen is added; the outcome chips wrap inside the card.
- one-breakpoint-set — applies — how: the page's `.scss` uses the app's breakpoint variables only, if it needs a media query at all.
- anchored-popup — exception — why: no small box beside a control is added other than the shared tooltip.
- modal-centered — exception — why: no popup is added; the leave question is the shared confirm modal, which opens centred.
- modal-scrollable — exception — why: no popup is added; the page scrolls as a page.
- house-keyboard-focus — applies — how: every field, chip and button is a native control with the app's focus ring; the shared confirm modal returns the focus to what opened it.
- row-action-icons — exception — why: no row has an edit or remove action; a saved receipt has none.
- live-summary — applies — how: the counts under the title and the owner's credit due are `computed()` over the typed amounts, so they change as the user types.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — applies — how: the page scrolls as a whole page and the component `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: plan 845's `purchaseOrders` schema (`status` values, `lines[]` fields `productId`, `name`, `unit`, `buyQty`, `purchase`, `expectedPrice`, and whether `expectedPrice` is the cost of the whole line or of one unit), `PurchaseOrderDataService.ordersForEvent`, and how `SupplierOrdersComponent` shows an order's chip per card; `StockCountService`, `convertLines` and `readInput` in `server/routes/stock.js`; `toBase` and `loadUnitRates`; `MONEY_FIELDS` in `shared/schemas/money-fields.ts`; `stripMoneyFields` and the `editMoney` action in `server/utils/permissions.js`; `API` in `src/app/core/services/http-storage.adapter.ts`. If a field of the order is named differently from this plan, use plan 845's name in the files of this plan and write one line in Execution Notes.

## User Stories
- As a chef at the loading door, I want every order line already filled in with what I ordered, so that I only touch the lines that are different.
- As a chef, I want to mark what arrived damaged and what came instead of what I ordered, so that the record says what really happened and I can claim it from the supplier.
- As a chef, I want a short delivery to leave the order open as "received in part", so that the rest can be received when the second delivery comes.
- As a chef whose supplier will not deliver the rest, I want to close the order with what arrived, so that it stops waiting.
- As an owner, I want to see what the supplier charged against what the order said and the credit I am owed, so that a short or damaged delivery does not cost me money silently.
- As an owner, I want to mark a credit as received, so that I know which ones I still have to chase.
- As a staff member, I want to receive goods without seeing prices, so that I can do the job without money showing on my phone.

## Functional Requirements

### Must Have (P0)
- [ ] The page is `/receiving/<order id>`. It shows the supplier name (`supplierName` of the order), the order's `deliveryDate` and status, and one card per order line (by its position in `lines`) with the line's `name`, the amount still expected (ordered minus everything received on earlier receipts) and its unit. The receiving amount and unit of a line are `purchase.count` and `purchase.unit` when the line has `purchase`, otherwise `buyQty` and `unit`.
- [ ] Each line has a number field "התקבל" filled with the amount still expected. A line already fully received on an earlier receipt shows "התקבל במלואו" and no field.
- [ ] Each line has a "בעיה" button that opens two more fields inside the card: "פגום / הוחזר" (a number of units rejected, default 0), "הוחלף במוצר אחר" (free text, up to 80 characters, the name of what came instead) and "הערה" (up to 200 characters).
- [ ] The outcome of a line is worked out by one rule that the server and the page share (`deriveLineOutcome`): a substitute name gives `substitute`; otherwise `rejectedQty` above 0 gives `damaged`; otherwise `receivedQty` of 0 gives `not_delivered`; otherwise `receivedQty` below the remaining amount gives `short`; above it gives `over`; equal gives `ok`. The page shows the outcome as a chip on the card, with a tooltip saying what it means.
- [ ] `POST /api/v1/receiving` takes `{ orderId, lines: [{ lineIndex, receivedQty, rejectedQty?, substituteName?, note?, paidPrice? }], note?, closeOrder? }`, where `lineIndex` is the position of the line in the order's `lines` (an order line may have no `productId`, so the position is the key). The server recomputes the remaining amount of every line from the order and the earlier receipts (the client's number is never trusted), refuses a body that names a position not on the order or names one twice, and stores the receipt with each line's `lineIndex`, `productId` (when the order line has one), `name`, `unit`, `orderedQty` (the remaining amount at that moment), its derived `outcome` and, when the line has a product and the unit converts, its `baseQuantity`.
- [ ] After a receipt the server sets the order's status (plan 845 reserved `partially_received` and `received` for this plan and writes only `draft` and `sent`): `received` when every order line has nothing remaining or `closeOrder` is true, otherwise `partially_received`. Only an order in `sent` or `partially_received` can be received; any other status answers 409 `ORDER_NOT_RECEIVABLE`. A summary line on the page shows the same result before saving ("1 תקין · 1 חסר · 1 פגום").
- [ ] A switch "סגור את ההזמנה עם מה שהגיע" (off by default) sets `closeOrder`. It is for a supplier who will not send the rest.
- [ ] Any member of the business may save a receipt with quantities. `paidPrice` (the price per pack on the supplier's invoice, optional) is accepted only from the owner or a consultant; a staff request carrying it answers 403. The page does not draw the price fields for staff.
- [ ] Owner and consultant only: each line shows the order's expected price per receiving unit, and the `paidPrice` field (the price per receiving unit on the supplier's invoice) with a chip for the difference once typed. The expected price per receiving unit is the order line's `expectedPrice` divided by the line's full ordered amount in the receiving unit (Step 0 confirms that `expectedPrice` is the cost of the whole line, as copied from the engine's `lineCost`; if plan 845 stores it per unit, the division is dropped). The server stores per line `expectedPrice` (that per-unit figure, computed from the order) and `paidPrice`, and per receipt `creditDue` = rejected units times the expected price, plus, when `closeOrder` is true, the units still missing times the expected price. `creditDue` is left out when the order has no expected prices. `creditStatus` is `open` when `creditDue` is above 0.
- [ ] The owner or consultant presses "סמן שהזיכוי התקבל" on a receipt: `POST /api/v1/receiving/:id/credit-received` sets `creditStatus` to `received` and `creditReceivedAt`; it cannot be undone and answers 409 when the receipt has no open credit.
- [ ] Past receipts of the order show under the lines, newest first: date, who received, the outcome counts, the note, and for the owner the credit and its status. `GET /api/v1/receiving/orders/:orderId` returns `{ order, receipts }` for the business only (the page loads its order from here, so it needs no order service of its own), with money fields removed for staff (`stripMoneyFields('purchaseOrders', …)` and `stripMoneyFields('goodsReceipts', …)`); a missing order answers 404.
- [ ] Plan 845 has no orders page: an order lives as a status chip on a supplier's card inside the «הזמנות לספקים» dialog (`app-supplier-orders`). This plan adds the entry there. A card whose saved order is `sent` or `partially_received` (and the «הזמנה שנשלחה ל-{supplier} כבר לא נחוצה» line of such an order) shows a «קבלת סחורה» button that closes the dialog and opens `/receiving/<order id>`. A card whose order is `partially_received` or `received` shows the chip «התקבלה חלקית» or «התקבלה» next to 845's «טיוטה» / «נשלחה» chips. A card with a draft order or no saved order shows no receiving button. The page's back link returns to the event page (`/menu-intelligence/<first event id of the order>`).
- [ ] An order that is already `received` or `cancelled` opens the page read-only: the lines show their totals, the form and the save button are not drawn, and the past receipts show.
- [ ] Saving with an amount that is not a number, below 0, or above 100000 is blocked on the page (the save button is disabled with a reason) and refused by the server with 400.
- [ ] A failed save keeps what the user typed and shows the usual error message; a saved receipt shows a success message and returns to the order.
- [ ] The new collection `goodsReceipts` is `routerWrites: true`, not cloneable and not soft-deleted: the generic data API reads it and every write answers 405.

### Should Have (P1)
- [ ] The owner's price chip says whether the invoice price is higher or lower than the order's, in a different colour for higher.
- [ ] The line's "התקבל" field accepts the pack unit's decimals (for weight packs) up to 3 digits.

### Nice to Have (P2)
- [ ] Photo of the delivery note on the receipt — follow-up (see Out of Scope).

## UI/UX Notes
- Page recipe: recipe-detail — the receiving page. Header `app-page-header` with the back link to the order and the title "קבלת סחורה"; panels are `<section class="c-glass-panel">` with an `h2`: the lines, the totals (the summary counts and, for the owner, the credit due), the note and the close switch, then the past receipts. The save action is `.c-btn-primary` at the end of the form, with a `.c-btn-ghost` cancel (back to the order). Loading, empty and error states as listed in Defaults.
- A line card: product name (start side), the ordered/remaining amount with the pack unit (`dir="ltr"` for the numbers), the "התקבל" number input, the outcome chip, and the "בעיה" button. The whole card is one block, minimum height 3rem per control, so each field is reachable with a thumb. On a phone the cards stack in one column; the page scrolls as a page.
- Owner view adds below each line one row: "מחיר בהזמנה" and the "מחיר בחשבונית" field with the difference chip.
- Styles: component `.scss` only (`rc-*` classes), logical properties, no `.c-*` class, no new global rule.
- New dictionary keys (append only, Hebrew): `receiving_title` "קבלת סחורה"; `receiving_open` "קבלת סחורה"; `receiving_not_receivable` "אפשר לקבל סחורה רק להזמנה ששלחנו ועוד לא התקבלה במלואה"; `receiving_ordered` "הוזמן"; `receiving_remaining` "נותר לקבל"; `receiving_received` "התקבל"; `receiving_received_full` "התקבל במלואו"; `receiving_problem` "בעיה"; `receiving_rejected` "פגום / הוחזר"; `receiving_substitute` "הוחלף במוצר אחר"; `receiving_note` "הערה"; `receiving_close_order` "סגור את ההזמנה עם מה שהגיע"; `receiving_close_order_hint` "הספק לא ישלח את השאר — ההזמנה תיסגר וחסר ייחשב לזיכוי"; `receiving_save` "שמור קבלה"; `receiving_saved` "הקבלה נשמרה"; `receiving_summary` "{ok} תקין · {short} חסר · {damaged} פגום"; `receiving_outcome_ok` "תקין"; `receiving_outcome_short` "חסר"; `receiving_outcome_not_delivered` "לא סופק"; `receiving_outcome_over` "יותר מהמוזמן"; `receiving_outcome_damaged` "פגום"; `receiving_outcome_substitute` "הוחלף"; `receiving_outcome_hint_short` "התקבל פחות ממה שנותר לקבל"; `receiving_outcome_hint_not_delivered` "לא הגיעה אף יחידה"; `receiving_outcome_hint_over` "התקבל יותר ממה שנותר לקבל"; `receiving_outcome_hint_damaged` "חלק מהיחידות הגיעו פגומות או הוחזרו"; `receiving_outcome_hint_substitute` "הגיע מוצר אחר במקום המוצר שהוזמן"; `receiving_expected_price` "מחיר בהזמנה"; `receiving_paid_price` "מחיר בחשבונית"; `receiving_price_higher` "יקר ב־{amount}"; `receiving_price_lower` "זול ב־{amount}"; `receiving_credit_due` "זיכוי לקבל"; `receiving_credit_received` "הזיכוי התקבל"; `receiving_credit_mark` "סמן שהזיכוי התקבל"; `receiving_credit_mark_owner_only` "רק הבעלים יכול לסמן זיכוי שהתקבל"; `receiving_past` "קבלות קודמות"; `receiving_no_receipts` "עדיין לא התקבלה סחורה להזמנה הזאת"; `receiving_bad_number` "יש להקליד מספר תקין בכל שורה"; `receiving_order_not_found` "ההזמנה לא נמצאה"; `receiving_status_partial` "התקבלה חלקית"; `receiving_status_received` "התקבלה".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what a receipt is and how a line's outcome is worked out — a Zod `goodsReceiptSchema` (supplier id, order id, `receivedAt`, `receivedBy` name, optional `note`, `closedOrder`, `lines[]` with `lineIndex`, optional `productId`, `name`, `unit`, `orderedQty`, `receivedQty`, `rejectedQty`, `outcome` of `ok | short | not_delivered | over | damaged | substitute`, optional `substituteName`, `note`, `baseQuantity`, `expectedPrice`, `paidPrice`; optional `creditDue`, `creditStatus` of `open | received`, `creditReceivedAt`; at most 200 lines); register it as `goodsReceipts` in the entity index; in `receiving-input.schema.ts` write `receivingInputSchema` (the POST body, strict, bounded: at most 200 lines, amounts from 0 to 100000, names up to 80, notes up to 200) and the plain functions `deriveLineOutcome` and `remainingByLine` (keyed by `lineIndex`), used by the server and the page — shared/schemas/entities/goods-receipt.schema.ts, shared/schemas/entities/index.ts, shared/schemas/receiving/receiving-input.schema.ts
- [x] A2: Mark the receipt's prices as money, register the collection and index it — add `goodsReceipts: ['lines[].expectedPrice', 'lines[].paidPrice', 'creditDue']` to `MONEY_FIELDS` (append only; plan 845 already added `purchaseOrders`), add the `goodsReceipts` entry to `COLLECTIONS` with `routerWrites: true`, not cloneable, no soft delete, add the index `goods_receipts_business_order` on `{ businessId: 1, orderId: 1, receivedAt: -1 }` (non-unique) to `server/db.js` next to plan 845's index, and check `server/routes/generic.js` for a type list (such as `NO_LINEAGE`) that a non-cloneable type must join, adding it there only when the list exists — shared/schemas/money-fields.ts, server/constants/collections.js, server/db.js, server/routes/generic.js
- [x] A3: Build the receiving router — `server/routes/receiving.js` with the three routes: `POST /` (body checked by `receivingInputSchema`; order loaded with `scopeFilter` and refused with 404 or 409 `ORDER_NOT_RECEIVABLE`; `assertCan('create')`, and `assertCan('editMoney')` only when a `paidPrice` is present; the order is read from the `purchaseOrders` collection by `_id` and `scopeFilter`; remaining amounts from the order and earlier receipts through `remainingByLine`; outcome from `deriveLineOutcome`; `baseQuantity` through `toBase` and `loadUnitRates` only for a line with a `productId`, left out when the unit does not convert; the order's status updated first with a conditional `findOneAndUpdate` on its current status (also setting `updatedAt`), then the receipt inserted after `checkStoredDoc`, and the status put back if the insert fails; log keys `receiving.created`, `receiving.failed`), `GET /orders/:orderId` (`{ order, receipts }`: the order and its receipts, newest first, money fields removed for staff with `stripMoneyFields`) and `POST /:id/credit-received` (`assertCan('editMoney')`, one way, 409 `NO_OPEN_CREDIT`); the router uses `dataWriteLimiter` and `verifyToken` like `stock.js`; mount it at `/api/v1/receiving` — server/routes/receiving.js, server/app.js
- [x] A4: Test the server door — write `server/test/receiving.test.js` with the cases listed in Done-when, in the style of the stock count server test (owner, staff and outsider tokens; products and a `sent` document of the `purchaseOrders` collection (the shape of plan 845's schema, including a line with no `productId` and a line with `purchase`) inserted directly into the test database; collections emptied before each test); add the router to `server/breadcrumbs.md` — server/test/receiving.test.js, server/breadcrumbs.md
- [x] A5: Add the browser's client — `API.receiving(path)` in the API adapter and `ReceivingService` with `loadReceipts(orderId)`, `saveReceipt(input)` and `markCreditReceived(id)`, in the style of `StockCountService` — src/app/core/services/http-storage.adapter.ts, src/app/pages/receiving/receiving.service.ts
- [x] A6: Build the receiving page — standalone `ReceivingPage` (`OnPush`; signals only; `inject()`), route `receiving/:orderId` appended to `app.routes.ts` with `pendingChangesGuard`; it loads the order and its receipts from `GET /api/v1/receiving/orders/:orderId` through `ReceivingService`, builds one form row per order line (by position) with `receivedQty` set to the remaining amount, derives each outcome and the summary with `computed()` through the shared functions, draws the price fields only when `PermissionService.isOwner_()` or the consultant check says so, blocks saving while any amount is not a valid number (`[appDisabledWhy]` with `receiving_bad_number`), saves through `ReceivingService`, shows the saved message and goes back to the order; read-only when the order is `received` or `cancelled`; styles in the component `.scss` with logical properties; spec file with the cases listed in Done-when — src/app/pages/receiving/receiving.page.ts, src/app/pages/receiving/receiving.page.html, src/app/pages/receiving/receiving.page.scss, src/app/pages/receiving/receiving.page.spec.ts, src/app/app.routes.ts
- [x] A7: Open the page from the supplier card — in `app-supplier-orders` (the dialog plan 845 extends) add the "קבלת סחורה" button to a card whose saved order (from 845's `PurchaseOrderDataService.ordersForEvent`) is `sent` or `partially_received`, and to the «כבר לא נחוצה» line of such an order; pressing it closes the dialog and navigates to `/receiving/<order id>`; add the chips «התקבלה חלקית» / «התקבלה» for the two statuses beside 845's chips; leave 845's save, send and changed-warning code as it is; add spec cases for the button (shown for sent and partially received, not for draft or none, navigates to the right URL) and the two chips — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
- [x] A8: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A9: Register the new pieces — one line each for `ReceivingPage` and `ReceivingService` in `docs/brain/component-families.md` and `docs/brain/inventory.md` (append), and a line for the new page folder in `src/app/pages/breadcrumbs.md` — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md
- [x] A10: One browser check — write `e2e/ui/846-1.spec.ts` as in the Done-when: sign in with `signInQa`, create a `sent` order for a seeded supplier with one POST to `/api/v1/data/purchaseOrders` (the generic API plan 845 uses; body in the shape of 845's schema: `supplierId`, `supplierName`, `eventIds` of a seeded event, `source: 'event'`, `status: 'sent'`, two lines, `sendCount: 1`), open `/receiving/<id>`, set the first line's "התקבל" to 0, press "שמור קבלה", save a screenshot, and delete the order through the same generic route afterwards; run it with `pnpm exec playwright test e2e/ui/846-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/846-1.spec.ts

## Technical Considerations
- Dependencies: plan 845 (the `purchaseOrders` record written through the generic data API, `PurchaseOrderDataService`, and the supplier-orders dialog that shows an order as a chip on a supplier card; there is no orders page); `toBase`, `loadUnitRates`, `checkStoredDoc`, `scopeFilter`, `stampNew`, `assertCan`, `stripMoneyFields`, `newId`, `dataWriteLimiter`; `PermissionService`, `UserService`, `useUnsavedChanges`, `pendingChangesGuard`, `UserMsgService`.
- Backend / API: three routes under `/api/v1/receiving` (bodies in A3); a new router-written collection `goodsReceipts`; the order's `status` is the only field of the order this plan changes.
- Auth and validation: `verifyToken`; any member creates a receipt; money fields and "credit received" need `editMoney` (owner and consultant); the body is checked by `receivingInputSchema` and the stored document by `checkStoredDoc`; amounts bounded 0–100000; text trimmed and length-limited and shown only through Angular text binding.
- Security surface: a new write route on a new router covered by the data write limiter; free text (substitute name, notes) is shown only to members of the same business; no secret and no outside call. Money on a receipt is written only by owner or consultant, but a staff read through the generic data API is not hidden until wave 3 (P-01), the same as products today; the router's own GET does hide it.
- Data / migration: none — a new collection and no change to an existing document except the order's `status` value. Existing orders need nothing.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; Lucide icons `truck`, `package-check`, `alert-triangle` and `check` must be registered in `src/app/app.config.ts` (verify before use; if one is missing, use a registered icon or STOP and offer `approved: src/app/app.config.ts`); folder maps updated (`server/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`).

## Out of Scope
- Stock going up when goods are received, and the stock ledger — wave 3 (A4 / R-04); each receipt line already stores `baseQuantity` for it.
- Updating the product's price from the price typed at receiving, or matching a receipt to an invoice — the invoice path (C-02 / C-03, plan 843 and siblings) owns prices; a link from a receipt to an invoice is a follow-up.
- A photo of the delivery note on the receipt (the receipt-photo route is plan 839's to resolve) — follow-up.
- Changing the order itself (lines, quantities, send, "changed since sent") — plan 845 and its siblings.
- An orders page or per-supplier order history — plan 845 also leaves it out; here only the receiving page exists.
- Setting the event's per-supplier "arrived" tick from a received order — follow-up; the order keeps the event ids so the link can be made later.
- Returning goods to the supplier as a separate flow with pick-up, and chasing credits by email — follow-up; here a credit is an amount and a status.
- Choosing suppliers by kind of goods (plan 806) — not touched; receiving works on one order with one supplier.
- Hiding money from cooks on every read — wave 3 (P-01).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-05. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): any member of the business may receive goods and type quantities; only owner and consultant type or see prices and credits (follows the existing `editMoney` rule, no new permission).
- Chosen without asking (behaviour): a short line does not by itself create a credit; the credit for missing units exists only when the order is closed with what arrived (`closeOrder`), because the rest may still be delivered. Damaged and returned units create a credit at once.
- Chosen without asking (behaviour): a credit is an amount plus an open / received status, not a separate document; the supplier is not emailed.
- Chosen without asking (behaviour): the receipt cannot be edited or deleted after saving; a mistake is corrected by a second receipt for the rest of the order, or by the owner noting it. Simplest option; the Human can ask for edit later.
- Aligned with the drafted plan 845 (2026-12-04): collection `purchaseOrders`; statuses draft / sent / partially_received / received / cancelled (845 writes only the first two); order fields `supplierId`, `supplierName`, `eventIds`, `deliveryDate`, `lines[]` of `productId | null`, `name`, `unit`, `buyQty`, `purchase { unit, count }`, `expectedPrice`; no orders page, so receiving has its own entry on the supplier card and its own page.
- Chosen without asking (behaviour): a receipt line is keyed by its position in the order's `lines` (an 845 line may have no product), and the receiving unit is the line's `purchase` unit when it has one, otherwise its `unit`.
- Chosen without asking (behaviour): `expectedPrice` of an order line is read as the cost of the whole line (as the engine's `lineCost`) and divided by the ordered amount to get a price per receiving unit; Step 0 confirms this against 845's built code.
- Step 0: drift check clean. 845's `purchaseOrders` schema confirmed: `expectedPrice` is the cost of the whole line, so the per-unit price is `expectedPrice / count`.
- behaviour (846 build): a staff receipt stores no money field (no expected price, no credit), so a staff `closeOrder` creates no credit — reverse: compute the credit for every role on the server and strip it on reads.
- behaviour (846 build): a line's remaining = ordered count minus earlier `receivedQty` (rejected units count as received) — reverse: subtract `rejectedQty` as well.
- behaviour (846 build): the supplier card's button and chips come from the supplier's newest sent order (sent, partially received, received); 845's draft/sent open-order logic is untouched.
- Evidence: `pnpm run build` → exit 0; `vitest run test/receiving.test.js test/collections.test.js test/cross-business.test.js test/modules-registry.test.js test/modules-schema.test.js` → 154 passed.
- Chosen without asking (behaviour): once an order is `partially_received` or `received`, 845's "changed since sent" warning stops (it checks `sent` orders only); a menu change after a delivery started is not flagged.
