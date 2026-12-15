# Plan 845 — Supplier orders are saved: a draft, a sent mark, and a warning when the menu changed after sending

Status: draft
Depends-on: 843
Snapshot: 8ba74b49

## Problem Statement
Today the supplier order cards of an event (plan 435, the «הזמנות לספקים» dialog) are computed on the fly and thrown away. The chef presses WhatsApp, the message goes out, and the app forgets it. Two real problems follow (audit-C.md C-04, program-plan A7): nothing says "I already ordered this from the vegetable supplier", and when the client then changes the guest count or a dish, the chef has no way to see that the order already sent to the supplier is now wrong.

This plan makes an order a saved record, and answers the second problem. When the chef sends a supplier's card (or saves it as a draft), the card is saved as a purchase order for that event and supplier: its lines (what to buy and how much), a status (draft or sent), when it was sent and how, and a copy of the lines as they were sent. Reopening the dialog shows each supplier's card with its status. When the sent order no longer matches what the event needs now, the card shows «השתנתה מאז השליחה» with exactly what changed (added, removed, a different quantity) and a «שליחת עדכון» button that sends the supplier the new order marked as an update.

Facts verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- No `purchaseOrders` collection, schema, route or client service exists; the grep finds nothing.
- `buildSupplierOrders(plan, productsById, suppliersById, t)` in `src/app/core/utils/supplier-orders.util.ts` builds the cards (`SupplierOrderCard`: supplierId, name, phone, lines of `RawLine`, total, partial). `RawLine` (`src/app/core/engine/event-plan.types.ts`) carries `productId`, `name`, `unit`, `buyQty`, `purchase { unit, count }`, `supplierId`, `lineCost`, `status`. Plan 843 (packaging and price per supplier) makes `purchase` supplier-specific; this plan only copies what the engine gives and computes no pack sizes.
- `SupplierOrdersComponent` (`src/app/pages/menu-intelligence/components/supplier-orders/`) sends one card with `send(card)`: wa.me when the phone works, else the share sheet, else copy. It reads the saved event through `MenuEventDataService` and already blocks owner-only actions with `canMove_()`; a card of an unsaved event has no event id (`canSaveMove_()` is false).
- A generic entity needs: a Zod schema registered in `shared/schemas/entities/index.ts`, a row in `server/constants/collections.js`, an index in `server/db.js`, and (when it holds money) a row in `shared/schemas/money-fields.ts`; the generic CRUD (`/api/v1/data/<type>`) then validates, scopes by business and strips money fields from a staff write. `server/test/cross-business.test.js` demands a valid POST body for every user type.
- The supplier schema has no email or cutoff time (audit C-06); sending is WhatsApp/share/copy only.

## Goals & Success Criteria
**Primary:** the chef sends a supplier's order, closes the dialog, changes the event, reopens the dialog, and sees that order marked «נשלחה» with «השתנתה מאז השליחה» and the exact differences, and can send the supplier an update.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/purchase-orders.test.js` with these cases passing by name: "owner creates a draft order and reads it back", "an order of another business is not readable or writable", "an unknown field or a bad status is 400", "a staff-created order is saved without prices", "a line with a negative or zero quantity is 400", "an order with more than 500 lines is 400", "the supplier-and-event index exists" and `server/test/cross-business.test.js` (the new type is covered).
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/purchase-orders.util.spec.ts` (order from a card, same lines = unchanged, a quantity change, an added line, a removed line, a change of price only is NOT a change, a line without product matched by name, update message text) and `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` (save as draft, send marks sent and saves the snapshot, unsaved event cannot save, changed badge and update send, a failed save shows the error and does not open WhatsApp).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/845-purchase-order-saved-record.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/845-purchase-order-saved-record.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] As the owner of the QA business, open a saved event's menu, open «הזמנות לספקים», press «שמירה כהזמנה» on one supplier's card: the message «ההזמנה נשמרה» shows and the card shows the chip «טיוטה». Close and reopen the dialog: the chip is still there.
- [human] Press the WhatsApp button on that card (the chat opens in another tab): the card now shows «נשלחה» and the time. Change the guest count of the event by one hundred, reopen the dialog: that card shows «השתנתה מאז השליחה» with at least one «{name}: מ-… ל-…» line and a «שליחת עדכון» button; press it: WhatsApp opens with a message that starts «עדכון להזמנה» and the chip shows no change warning again.
- [human] As staff (not owner), open the same dialog: the card shows its status and the changed warning, and sending works, but no price or total of the saved order is visible to staff beyond what the dialog showed before.
- [human] With the server stopped after the dialog opened, press «שמירה כהזמנה»: a red «השמירה נכשלה» message shows and the card stays a card without a status; WhatsApp does not open when sending.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: owner, an event's menu with the server stopped after the dialog opened: pressing «שמירה כהזמנה» shows «השמירה נכשלה» and the dialog stays usable, not blank.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal — here: the «השתנתה מאז השליחה» chip.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used — here: «שמירה כהזמנה» on a not-yet-saved event shows «שמרו את האירוע קודם».
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it — here: the supplier-orders dialog and its new buttons.
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it — here: the changed chip.
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it — here: «שמירה כהזמנה» on an unsaved event.

## Execution Mode
- Parallel: no with plans 836 and 819/820 follow-ups that edit `supplier-orders.component.ts` / `.html` (836 adds a shopping-trip link there; this plan adds a status line and buttons to each card; both are small edits to different parts of the file). `public/assets/data/dictionary.json`, the three `breadcrumbs.md` files and `shared/schemas/entities/index.ts` / `money-fields.ts` / `server/constants/collections.js` / `server/db.js` are append-only.
- Concurrent plans: 844, 849, 851, 852, 853 — any that do not touch the supplier-orders folder or the entity registry files.
- Isolated DB: no — a new empty collection; no data is reshaped.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/purchase-order.schema.ts
shared/schemas/entities/index.ts
shared/schemas/money-fields.ts
server/constants/collections.js
server/db.js
server/test/purchase-orders.test.js
server/test/cross-business.test.js
src/app/core/models/purchase-order.model.ts
src/app/core/models/breadcrumbs.md
src/app/core/services/purchase-order-data.service.ts
src/app/core/services/breadcrumbs.md
src/app/core/utils/purchase-orders.util.ts
src/app/core/utils/purchase-orders.util.spec.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
public/assets/data/dictionary.json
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
- INV-1: preserves — an order's prices (`expectedTotal`, `lines[].expectedPrice`) are listed as money fields, so a staff write is saved without them and staff never read prices they could not read before; quantities and status are not money.
- INV-2: preserves — saved through the generic data API, which scopes every read and write by the token's `businessId`; the new test proves another business cannot read or write an order.
- INV-4: preserves — one Zod schema in `shared/schemas/` validates the write on the server; the client type mirrors it; no hand-written server validation.
- INV-none beyond these: no other invariant's `Touches` globs are reached.

## Reuse Check
- `PurchaseOrderDataService` (`purchase-order-data.service.ts`) — family: entity-data-service — rung: 3 — why: a thin sibling of `MenuEventDataService` on `BaseEntityDataService`; no existing service holds orders.
- `purchase-orders.util.ts` (`orderFromCard`, `diffOrderLines`, `buildUpdateMessage`) — family: helpers — rung: 3 — why: the pure order logic lives beside `supplier-orders.util.ts`, which it reads (`SupplierOrderCard`, `buildOrderMessage` style); it does not repeat the card building.
- the status chip and change list on a card — family: chip — rung: 2 — why: the existing `c-chip` and the card's `so-line-hint` line; no new `.c-*` class and no new component.
- `PurchaseOrder` model — family: entity-schemas — rung: 3 — why: a client mirror of the new schema file, like `booking.model.ts`.

## Adopt Check
- none — why: no npm package; dates are numbers and the comparison is plain code.

## Defaults
- house-tooltip — applies — how: the one-line reason a button is disabled («שמרו את האירוע קודם») uses `[appDisabledWhy]`; never a browser `title`.
- hints-in-tooltips — applies — how: the explanation of the changed warning is a tooltip on the chip, not printed text.
- loading-and-error-states — applies — how: a failed read of the orders shows the cards without a status and a «השמירה נכשלה» message on a failed save; the dialog is never blank.
- confirm-destructive-action — exception — why: nothing is deleted or cancelled in this plan; the update send overwrites only the sent snapshot, which the chef asked for by pressing it.
- empty-state-on-list — exception — why: the dialog keeps its existing empty state; no new list is added.
- unsaved-changes-on-leave — exception — why: the dialog holds no form.
- unit-dropdown-add — exception — why: no unit dropdown is added; the unit on a line is copied from the product.
- app-list-container — exception — why: the dialog's card list is the existing one; no new list or page header.
- one-breakpoint-set — exception — why: no new `@media` and no scss file is touched.
- anchored-popup — exception — why: no popup is added; the tooltip is the shared one.
- modal-centered — applies — how: the dialog is the existing `app-modal-shell`; nothing is added outside it.
- modal-scrollable — applies — how: the new chip and change list sit inside the existing card inside the shell's scrolling body.
- disabled-explains-why — applies — how: «שמירה כהזמנה» uses `[appDisabledWhy]` with «שמרו את האירוע קודם» while the event is unsaved.
- house-keyboard-focus — applies — how: the new buttons are plain buttons with the shared focus ring; no popup is opened.
- row-action-icons — exception — why: no row action icon is added; the new actions are text buttons on the card like the existing ones.
- live-summary — exception — why: nothing is being edited; the changed list is computed from saved data.
- tooltip-tap-dismiss — applies — how: the shared tooltip on the changed chip dismisses on tap.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a catering chef, I want the order I sent to each supplier to be saved, so that I can see tomorrow what I already ordered and when.
- As a catering chef, I want to be told when the menu changed after I sent an order, so that I do not turn up with the wrong quantities.
- As a catering chef, I want to send the supplier only the update, with what changed, so that he fixes the order instead of getting a second full one.
- As an owner, I want staff who send orders not to see the prices, so that money stays hidden as today.

## Functional Requirements

### Must Have (P0)
- [ ] **The saved record** (`purchaseOrders`, new, through the generic data API): `supplierId` (string), `supplierName` (a copy, so the order reads right if the supplier is renamed), `eventIds` (array of 1 to 20 strings; this plan writes exactly one), `source` (`event` | `manual`; this plan writes `event`), `status` (`draft` | `sent` | `partially_received` | `received` | `cancelled`; this plan writes only `draft` and `sent`, the rest are reserved for goods receiving), `deliveryDate` (optional `YYYY-MM-DD`, copied from the event's date), `lines` (1 to 500: `productId` or null, `name`, `unit`, `buyQty` number above 0, optional `purchase { unit, count }`, optional `expectedPrice`), `expectedTotal` (optional), `sentAt` (optional number), `sentVia` (optional `whatsapp` | `share`), `sentLines` (the lines exactly as last sent, same shape without prices), `sendCount` (number, 0 for a draft), `note` (optional, up to 500 characters). Strict object: any other field is 400. `expectedTotal` and `lines[].expectedPrice` are money fields.
- [ ] **Index:** `purchase_orders_business_supplier_event` on `{ businessId: 1, supplierId: 1, eventIds: 1 }` (non-unique) in `server/db.js`.
- [ ] **Save as draft:** a button «שמירה כהזמנה» on each supplier card (cards with a supplier only, never the «no supplier» card) saves the card as a `draft` order for this event and supplier, or, when an open order (draft or sent) already exists for this event and supplier, updates its `lines` and prices to the card as it is now. Disabled with the tooltip «שמרו את האירוע קודם» while the event has no id. Success message «ההזמנה נשמרה»; failure message «השמירה נכשלה» (existing key `save_failed`) and nothing else happens.
- [ ] **Send marks the order:** the existing WhatsApp and share send first saves the order (create or update as above), and only when that save succeeded opens WhatsApp or the share sheet; then the order becomes `sent` with `sentAt`, `sentVia`, `sentLines` = the lines sent, `sendCount` + 1. A send that ends in a copy to the clipboard (no phone, bad phone, no share) does NOT mark the order sent; the card then shows «סימון כנשלחה», which marks it sent with `sentVia` empty and the same snapshot. The «copy» buttons never change an order.
- [ ] **Status on the card:** a saved card shows a chip «טיוטה» or «נשלחה» plus «נשלחה ב-{date}» for a sent order. Cards with no saved order look as before.
- [ ] **Changed since sent:** for a `sent` order, `diffOrderLines(sentLines, currentCardLines)` compares line by line (key = `productId`, or the name when there is no product) on quantity `buyQty` and `purchase.count`; a price change alone is NOT a change. A non-empty difference shows the chip «השתנתה מאז השליחה» (explained in a tooltip) and a short list: «נוסף: {name}», «הוסר: {name}», «{name}: מ-{from} ל-{to}». When the event no longer needs anything from this supplier the card is gone from the dialog; the saved order stays and the dialog shows a plain line «הזמנה שנשלחה ל-{supplier} כבר לא נחוצה» for each such sent order, with no button.
- [ ] **Send the update:** «שליחת עדכון» on a changed card sends (same path as a normal send) a message built by `buildUpdateMessage`: the first line «עדכון להזמנה» with the event name and date, the change list, then the full current order; on success the order's `sentLines`, `sentAt` and `sendCount` are refreshed and the changed chip disappears.
- [ ] **Staff:** staff can save and send (the generic API lets them create and update); their saved order carries no prices, because the money fields are stripped on their write. The changed check ignores prices, so it works the same for staff. A staff update never removes the prices an owner saved (the server's existing money-field rule for updates applies; the test proves it).
- [ ] **Failure rules:** a failed read of the orders shows the cards as today with no status and no changed warning; a failed save blocks the send; an order whose supplier was deleted keeps its saved name.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none — additions inside the existing dialog `app-supplier-orders`; no new page.
- RTL; logical properties only; no new CSS class: the chip is the existing `c-chip`, the change list reuses the card's `so-line-hint` line style; no scss file is touched.
- Dictionary keys to append (section `general`): `purchase_order_save` («שמירה כהזמנה»), `purchase_order_saved` («ההזמנה נשמרה»), `purchase_order_status_draft` («טיוטה»), `purchase_order_status_sent` («נשלחה»), `purchase_order_sent_at` («נשלחה ב-{date}»), `purchase_order_changed` («השתנתה מאז השליחה»), `purchase_order_changed_hint` («האירוע השתנה אחרי ששלחתם את ההזמנה. שלחו לספק עדכון.»), `purchase_order_change_added` («נוסף: {name}»), `purchase_order_change_removed` («הוסר: {name}»), `purchase_order_change_qty` («{name}: מ-{from} ל-{to}»), `purchase_order_send_update` («שליחת עדכון»), `purchase_order_update_title` («עדכון להזמנה»), `purchase_order_mark_sent` («סימון כנשלחה»), `purchase_order_no_longer_needed` («הזמנה שנשלחה ל-{supplier} כבר לא נחוצה»). The existing keys `save_failed` and `supplier_move_save_first` («שמרו את האירוע קודם») are reused.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the saved order as a new kind of record the server validates — schema with the fields, limits and statuses above, registered in the entity index, the collection list (user data, backup, not cloned, not searchable) and the money-field list — shared/schemas/entities/purchase-order.schema.ts, shared/schemas/entities/index.ts, shared/schemas/money-fields.ts, server/constants/collections.js
- [x] A2: Index orders by supplier and event so reopening the dialog is one cheap read — `purchase_orders_business_supplier_event` — server/db.js
- [x] A3: Test the new record against a real test database — the seven cases named in Done-when, plus a valid body for the new type in the cross-business list — server/test/purchase-orders.test.js, server/test/cross-business.test.js
- [x] A4: Give the client the order type and a small service that lists, creates and updates orders — a mirror of the schema, a service like the menu-event one with an `ordersForEvent(eventId)` read, loaded when the dialog opens; both new files added to their breadcrumbs — src/app/core/models/purchase-order.model.ts, src/app/core/services/purchase-order-data.service.ts, src/app/core/models/breadcrumbs.md, src/app/core/services/breadcrumbs.md
- [x] A5: Write the pure order logic and its tests — turn a card into an order, compare sent lines with current lines (quantities only, by product or name), build the update message with the change list — src/app/core/utils/purchase-orders.util.ts, src/app/core/utils/purchase-orders.util.spec.ts
- [x] A6: Show status and "changed since sent" on each supplier card, and save on send — chip, change list, save-as-draft, mark-sent, send-update, the "no longer needed" line, the unsaved-event tooltip, failed-save handling; spec for each flow in Done-when — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
- [x] A7: Add the new on-screen texts — the fourteen keys above — public/assets/data/dictionary.json

## Technical Considerations
- Dependencies: `SupplierOrdersComponent`, `buildSupplierOrders` / `buildOrderMessage` in `supplier-orders.util.ts` (read, not changed), `MenuEventDataService` (read), `BaseEntityDataService`, the generic data API.
- New files needed: `shared/schemas/entities/purchase-order.schema.ts`, `server/test/purchase-orders.test.js`, `src/app/core/models/purchase-order.model.ts`, `src/app/core/services/purchase-order-data.service.ts`, `src/app/core/utils/purchase-orders.util.ts` and its spec.
- Model changes: new `PurchaseOrder` type; no existing type changes.
- Backend / API: none beyond the generic `/api/v1/data/purchaseOrders`; no new route file.
- Auth and validation: the generic API's permission checks (create and edit for owner and staff; consultants as for other entities); the Zod schema validates the body; the business is stamped from the token.
- Security surface: no secret, no new endpoint; the saved message text is built on the client from the order, as today.
- Data / migration: new empty collection, in the backup list; nothing migrated.
- Project checks: `breadcrumbs.md` of `core/models` and `core/services` updated for the new files (`core/utils` has none); new user texts through `translatePipe` and the dictionary; signals only, `inject()`, no `any`.

## Out of Scope
- Supplier email address, the order cutoff time and sending the order by email (program-plan A2): follow-up for a sibling plan the Planner numbers. It adds `email` and `orderCutoffTime` to the supplier schema and form, an email send through the email service plan 788 built, and the «order by» warning; it builds on the `purchaseOrders` record here and shares the supplier schema and form with C-06 (supplier logic in ordering). This plan sends only by WhatsApp, share and copy as today.
- An orders page, per-supplier order history, editing the lines of a saved order by hand, reorder from an old order, cancelling an order, merging several events into one order (K-01): follow-up (the schema already allows several `eventIds`, `source: manual` and the statuses `cancelled`).
- Goods receiving, shortages and the statuses `partially_received` and `received` (C-05): reserved in the schema, not written here.
- Supplier minimum order, delivery days and lead time (C-06).
- Choosing suppliers by kind of goods (plan 806, still a design placeholder): this plan saves the supplier each card already has and does not choose one, so 806 can later change who a line goes to without touching the saved record.
- Stopping a carton price from overwriting a per-kg price (A3).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-04 (with program-plan A2 and A7). Decisions: Human 2026-12-01 / 2026-12-03.
- Split: the file count is 17 (the limit is about 15; five of them are tests, dictionary and breadcrumbs). The supplier email + cutoff part of A2 is deliberately left for a sibling plan to keep this one buildable by one builder.
- behaviour: an order is created on the first save or send of a card, not when the dialog opens; opening the dialog saves nothing.
- behaviour: one open order (draft or sent) per event and supplier; two devices saving at the same instant can leave two drafts, accepted for the pilot (no unique index).
- behaviour: a clipboard copy is not a send; only WhatsApp and the share sheet mark an order sent, and «סימון כנשלחה» is the manual mark.
- behaviour: the changed check compares quantities only (not prices), so a price rise never raises the warning.
- behaviour: purchase orders are not tied to a module switch; they follow the events module the dialog already lives in.

### Round 2 (judgment builder, re-implemented from base ec6120a0)
- ANSWER 845-1 (advisor): `docs/brain/component-families.md` approved and already in the scope block; three registry lines added (entity-data-service, helpers, entity-schemas).
- Reuse Check row of the data service now names its file (`purchase-order-data.service.ts`) — kit-checks `reuse-undeclared` asked for it.
- No `[disabled]` binding added (tooltip debt baseline); a running save is guarded in code (`isSaving_()`), `aria-busy` shows it.
- behaviour: `expectedPrice` holds what the whole line is expected to cost (the card's `lineCost`), not a unit price; `expectedTotal` is left out when the card is partial — reverse: store `lineCost / buyQty` and always write the total.
- behaviour: the tooltip of the disabled «שמירה כהזמנה» uses a new key `purchase_order_save_first` («שמרו את האירוע קודם») — the existing `supplier_move_save_first` reads «שמרו את האירוע כדי להעביר ספק», wrong here — reverse: point `saveOrderWhy()` back at `supplier_move_save_first`.
- behaviour: on a changed card «שליחת עדכון» takes the place of the WhatsApp button (the update carries the full order too) — reverse: show both buttons in `supplier-orders.component.html`.
- behaviour: a card of an unsaved event still sends as before (WhatsApp/share/copy) and saves nothing — reverse: block `send()` while `canSaveMove_()` is false.
- behaviour: staff cannot change an order someone else saved (server NOT_CREATOR), so a staff save/send of such a card creates a new order that carries its status and send history; the newest order wins on the card — reverse: in `saveOrder()` show «השמירה נכשלה» instead of creating.
- behaviour: the purchase unit of a line may be empty (an unnamed supplier pack, plan 843), so the schema allows `purchase.unit: ''` — reverse: `.min(1)` in `purchase-order.schema.ts`.
- behaviour: the orders list is read whole (`GET /api/v1/data/purchaseOrders`) and filtered by event on the client — the generic API has no field filter; the index serves a later server read — reverse: add an `?eventId=` filter to the generic route.
- Evidence (after the code commit 323cf7d1; only this plan file changed after):
  - `pnpm run build` → exit 0
  - `pnpm run lint` → exit 0 (0 errors, 74 warnings, none in the changed files: `npx eslint` on them → exit 0)
  - `pnpm run test:server` → exit 0, `Test Files 241 passed (241)`, `Tests 3565 passed (3565)` (includes `purchase-orders.test.js` 7 named cases and `cross-business.test.js`)
  - `pnpm run test:ci` → exit 0, `TOTAL: 4525 SUCCESS` (includes `purchase-orders.util.spec.ts` and `supplier-orders.component.spec.ts`, focused run 35/35)
  - `node scripts/scope-check.mjs --arch …` → `ARCH: ok INV-1, INV-2, INV-4`; `--reuse` → exit 0 `REUSE: ok`
  - `node scripts/scope-check.mjs --diff=origin/orch/pilot-w2cat …` → `SCOPE: ok`; kit-checks → `KIT_CHECKS: ok (6 checks)`; kit-manifest-check → ok
  - override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check, ci-scope-check → exit 0
  - `node scripts/log-query.mjs --since=plan-start --level=error` → `SKIP: no database configured`
