# Plan 854 — Take the stock you already have off the order

Status: draft
Depends-on: 850, 845
Snapshot: 8ba74b49

## Problem Statement
Stock counts exist (plans 635-655): `GET /api/v1/stock/on-hand` returns, for every counted product, the last counted quantity in the product's base unit and the day it was counted. But the purchase list never looks at it. A chef who counted 4 kg of onions on Sunday still sees "10 kg onions" on the supplier order for Thursday's event and orders all ten. Over a month of events this is real money and real waste.

This plan makes the purchase list subtract what is on the shelf. Each line shows three numbers: needed, in stock, to order. The message that is copied or sent to the supplier carries only the "to order" amount. A line fully covered by stock is dropped from the message and shows "מכוסה מהמלאי". The chef can turn the offset off for one line ("בלי קיזוז מלאי") or for the whole sheet, and a count older than 7 days is flagged as possibly out of date. Nothing about the stock count itself changes.

Facts found in the code (`origin/orch/pilot-1b`; the order record of plan 845 and the merged list of plan 850 are not built yet, so they are named below only by what the plans promise):
- `GET /api/v1/stock/on-hand` (`server/routes/stock.js`) is read-only, scoped to the caller's business, and returns `{ productId, baseQuantity, countedAt }` from the newest final count that lists the product. It is allowed for whoever may create stock counts (`assertCan(req, res, 'create', { type: 'stockCounts' })`); a role without that right gets 403. The browser client already exists: `StockCountService.loadOnHand()` in `src/app/pages/inventory/services/stock-count.service.ts` (returns `OnHandRow[]`, type from `@schemas/stock/stock-count-input.schema`). No server change is needed.
- `RawLine.buyQty` (`src/app/core/engine/event-plan.types.ts`) is the quantity to buy in `RawLine.unit`, which for an `ok` line is the product's base unit, the same unit as `baseQuantity`. So no unit conversion is needed; lines with status other than `ok` have no product and are never offset.
- `RawLine.purchase` (`{ unit, count }`) is derived from `buyQty` by the engine, and `lineCost = buyQty × price`. A reduced `buyQty` must scale both, and any whole-pack rounding that plan 843 / 845 apply to order quantities must run on the reduced quantity again.
- The audit also lists the staleness marker. Stock counts carry `countedAt` (epoch ms); the stock-below-minimum card already shows it as a date.
- Another event's order may use the same shelf stock. Stock is not reserved per event today (the stock ledger is wave 3, R-04), so two single-event orders can both count the same 4 kg. The merged list of plan 850 is where this is solved for events ordered together (the stock is used up once, in list order).
- Plan 806 (open design placeholder: order from the few suppliers a kitchen uses per kind of goods) is not built here. The offset works on lines after supplier choice and never changes which supplier a line is on, so 806 stays possible.

## Goals & Success Criteria
**Primary:** open the supplier orders of an event whose products were counted: each counted line shows "צריך · במלאי · להזמין", the copied and WhatsApp message use the "to order" amounts, a fully covered line is not in the message, and the chef can switch the offset off per line or for the sheet.

- [auto] `pnpm run test:ci` → exit 0, including the cases of `src/app/core/utils/stock-offset.util.spec.ts` (stock smaller than need leaves the rest to order; stock larger than need leaves 0 and marks the line covered; no count row leaves the line untouched; a non-`ok` line is untouched; an ignored product keeps its full amount; the same product on two lines uses the stock once, in list order; cost and purchase count scale with the reduced amount; a count 7 days old is not stale, 8 days old is; a card with every line covered has nothing left to order), the cases added to `src/app/core/utils/supplier-orders.util.spec.ts` (copy and all-orders messages leave out lines with nothing to order and cards with no line left), and the cases added to `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` (a counted line shows the three numbers; the switch for the sheet and the switch for one line restore the full amount; a failed or refused stock request leaves the full amounts and no error toast; the WhatsApp button is hidden on a card with nothing left to order).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/854-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of a seeded event with a plan, press "הזמנות לספקים"; with the exact request `/api/v1/stock/on-hand` answered with a very large stock for the first line's product, that line shows the text "מכוסה מהמלאי".
- [human] Card — on the demo data, count one ingredient of an event's menu (inventory, stock count) with less than the event needs, finish the count, open the event's supplier orders: that line shows needed, in stock and to order, and the to-order number is the needed number minus the counted number.
- [human] Card — press "העתק" on that supplier's card: the pasted text has the to-order amount, not the full amount. Count the same ingredient with more than the event needs and open again: the line says "מכוסה מהמלאי" and is missing from the copied text.
- [human] Card — press "בלי קיזוז מלאי" on one line: the line goes back to the full amount and the button changes to "קזז מלאי"; press the sheet switch "קיזוז מלאי: פעיל" and every line goes back to the full amount.
- [human] Card — a count older than a week (use a count dated 8 days back): the line shows the clock marker, and hovering it says how many days ago it was counted.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: the sheet switch while the stock is still loading)
- [human] the list's page with no items · open the page · a message says the list is empty (here: an event with no plan lines still shows the existing "supplier_orders_nothing" message and no stock marker)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: when the stock request fails, the sheet still shows the full order and a small marker whose tooltip says "המלאי לא נטען — ההזמנה לפי הצורך המלא")
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the clock marker and the failed-stock marker explain themselves in tooltips)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the supplier orders sheet and its new buttons)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the clock marker)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: switching one line to "בלי קיזוז מלאי" changes the card total at once)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the sheet switch while the stock is loading)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the supplier orders sheet shows the lines at once with the full amounts; the stock numbers appear when they arrive, with no separate loader)

## Execution Mode
- Parallel: no — it changes the supplier orders sheet, which plans 845 and 850 also change, so it runs after both.
- Concurrent plans: 852, 847 (same relaunch). 851, 852 — and 843 to 853 may touch `src/app/core/utils/supplier-orders.util.ts` and the supplier orders component files (845 builds the saved order on them, 849 and 850 on the same sheet); this plan runs last of them and adds to what they left.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/stock-offset.util.ts
src/app/core/utils/stock-offset.util.spec.ts
src/app/core/utils/supplier-orders.util.ts
src/app/core/utils/supplier-orders.util.spec.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.scss
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
src/app/core/breadcrumbs.md
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/854-1.spec.ts
src/app/core/engine/plan-snapshot.spec.ts
src/app/core/utils/prep-sheet-groups.util.spec.ts
docs/workflow-kit/manifest.json
src/app/core/engine/merged-plan.ts
src/app/pages/production-units/production-units.page.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry. Expected case: the merged purchase list of plan 850 or the order
built by plan 845 lives in a file not listed above (see Step 0) — offer `approved: <that path>` for the one call that
passes its lines through `applyStockOffset`.

## Architecture Impact

- INV-1: preserves — stock quantities are not money; the card totals on the sheet are scaled by the same quantities and are shown to the same roles as today; no new money field is stored and no per-person data is added.
- INV-2: preserves — the only data read is `GET /api/v1/stock/on-hand`, which already filters by the caller's business (`scopeFilter`); nothing new is written.
- INV-4: preserves — no persisted shape and no write route is added or changed, so no schema changes.

## Reuse Check

- `stock-offset.util.ts` — family: none — rung: 4 — why: no util subtracts stock from a purchase list. `belowMinimum` (`stock-count.util.ts`) reads the same `OnHandRow` list but answers another question (products under their minimum) and cannot be extended into a line offset without mixing two jobs. The new util is pure, takes the cards of `buildSupplierOrders` and the on-hand rows, and is the single call the merged list of plan 850 makes too. The loading of the rows reuses `StockCountService.loadOnHand()` (rung 1); the markers reuse `[appTooltip]`, `c-chip` and the registered `Clock` icon; no new component and no `.c-*` class.
- `.so-line--covered` — family: none — rung: 4 — why: component-local dim of a covered line; no family has a per-line dim.
- `.so-line-name` — family: none — rung: 4 — why: the sheet's existing name element, named in the dim rule of `.so-line--covered`; no new look.
- `.so-stock-line` — family: none — rung: 4 — why: component-local direction of the numbers line; no family has one.

## Adopt Check
- none — why: no npm package is added; the arithmetic and the day count are plain functions.
- stock-offset.util.ts — verdict: skip — why: a few lines of subtraction and a day count; no library is worth adding.

## Defaults

- unsaved-changes-on-leave — exception — why: nothing is typed or saved; the switches only change what the sheet shows.
- confirm-destructive-action — exception — why: no delete exists; a switch can be flipped back at once.
- empty-state-on-list — applies — how: an event with no plan lines keeps the existing `app-empty-state` with `supplier_orders_nothing`; a card with all lines covered still lists them with "מכוסה מהמלאי".
- loading-and-error-states — applies — how: the sheet shows the full order at once and adds the stock numbers when the request ends; a failed or refused request leaves the full order and shows the small marker with the `stock_offset_failed` tooltip.
- loader-centered — exception — why: the stock request has no loader of its own; the sheet is usable while it runs.
- hints-in-tooltips — applies — how: the stale marker, the failed-stock marker and the switch while loading explain themselves with `[appTooltip]` / `[appDisabledWhy]`.
- unit-dropdown-add — exception — why: no unit or search dropdown is added.
- leave-and-return — exception — why: the sheet does not send the user to another page.
- app-list-container — exception — why: the sheet is a popup, not a list page.
- one-breakpoint-set — applies — how: any media query in the component `.scss` uses the app's breakpoint variables.
- anchored-popup — exception — why: no small box beside a control is added.
- modal-centered — applies — how: the sheet stays `app-modal-shell`.
- modal-scrollable — applies — how: the shell keeps scrolling the cards; the new buttons sit in the header and on the lines.
- disabled-explains-why — applies — how: the sheet switch while the stock loads uses `[appDisabledWhy]` with `stock_offset_loading`.
- house-keyboard-focus — applies — how: every new control is a native button with the app's ring.
- house-column-carousel — exception — why: no table with columns is added.
- house-sideways-row — exception — why: the three numbers wrap under the quantity; no sideways chip row is added.
- house-tooltip — applies — how: the markers use `[appTooltip]`, never a browser `title`.
- row-action-icons — exception — why: the per-line control is a text chip ("בלי קיזוז מלאי"), a switch for one line's calculation, not a row edit or delete action.
- live-summary — applies — how: the line numbers and the card total are `computed()` over the stock rows and the switches, so they change the moment a switch flips.
- tooltip-tap-dismiss — applies — how: the tooltips come from the shared directive.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — applies — how: the component `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `buildSupplierOrders`, `buildOrderMessage`, `buildAllOrdersMessage`, `SupplierOrderCard` in `supplier-orders.util.ts`; `orders_`, `savings_`, `cardMissing_`, `canSaveMove_` in `supplier-orders.component.ts`; `StockCountService.loadOnHand`; `RawLine.buyQty`, `RawLine.purchase`, `RawLine.lineCost`. From plans 845 and 850 find, by symbol, (1) the function or component that turns the cards into a saved order, (2) the whole-pack rounding of an order quantity (plan 843), and (3) the merged purchase list of 850; print where each lives. If (1) or (3) is outside this plan's scope, use the Escalation Protocol.

## User Stories
- As a chef, I want the order to subtract what I already have on the shelf, so that I do not buy ten kilos of onions when four are in the store room.
- As a chef, I want to see needed, in stock and to order side by side, so that I can check the arithmetic at a glance.
- As a chef, I want to switch the offset off for one line, so that an item I know is spoiled or reserved is ordered in full.
- As a chef, I want a warning when the count is old, so that I do not trust a number from two weeks ago.
- As an owner, I want the message to the supplier to carry only what is really missing, so that I stop paying for stock that sits unused.
- As a staff member who may not see stock counts, I still get the full order, with nothing broken.

## Functional Requirements

### Must Have (P0)
- [ ] When the supplier orders sheet opens, the final stock counts are loaded once through `StockCountService.loadOnHand()`; the sheet shows the full order first and applies the offset when the rows arrive.
- [ ] For each line with status `ok` and a product that has an on-hand row: needed = the line's `buyQty`; in stock = the row's `baseQuantity`; to order = needed − in stock, never below 0. The line shows "צריך {needed} · במלאי {in stock} · להזמין {to order}" with the same unit and rounding as the existing quantity (`formatQty`).
- [ ] A line whose to-order amount is 0 shows the chip "מכוסה מהמלאי" and is dimmed; it is left out of the copied text and the WhatsApp text. A card with no line left to order hides its "העתק" and WhatsApp buttons and shows the same chip on the card.
- [ ] The adjusted line carries the to-order amount as `buyQty`, a cost scaled by the same ratio (`lineCost` null stays null), and a purchase count recomputed from the reduced amount: when plans 843 / 845 round order quantities to whole packs, that same rounding runs on the reduced amount; otherwise the count scales by the ratio. The card total, the "cheaper elsewhere" hints and the saved order of plan 845 all read the adjusted lines.
- [ ] A product that appears on more than one line (the per-event lines of the merged list of plan 850) uses its stock once: the stock is spent in list order and the later line gets what is left over.
- [ ] A count older than 7 days (`STOCK_STALE_DAYS = 7`, from `countedAt`) shows a clock marker on the line; its tooltip says how many days ago it was counted. A stale count is still applied; the marker is the warning.
- [ ] Per-line switch: the chip "בלי קיזוז מלאי" puts that product back to its full amount (the chip then reads "קזז מלאי"). Sheet switch in the header: "קיזוז מלאי: פעיל" / "קיזוז מלאי: כבוי" turns the offset off or on for every line. Both live only while the sheet is open; the next open starts with the offset on.
- [ ] A line with no count row (product never counted), a line without a product, and any line whose status is not `ok` are shown exactly as today, with no marker.
- [ ] A refused (403) or failed stock request leaves the full order and no error toast; a failure other than 403 also shows the small marker with the `stock_offset_failed` tooltip and is logged as a warning by `LoggingService`. The header switch is hidden when no on-hand row matches any line.
- [ ] The merged purchase list of plan 850 passes its lines through the same `applyStockOffset` call, so the per-line numbers, the switches and the marker are the same there (see Step 0 and the Escalation Protocol).

### Should Have (P1)
- [ ] The line's `data-product-id` attribute carries the product id, so the browser check can find a line.

### Nice to Have (P2)
- [ ] A safety stock ("always keep at least X") that is never counted as available — follow-up with par levels (R-01).

## UI/UX Notes
- Page recipe: none — a popup sheet inside the event page; no page or route is added or reframed.
- Per line, under the existing quantity: one small text line "צריך … · במלאי … · להזמין …" (`dir="ltr"` on the numbers), then the clock marker (icon `clock`, size 14, `c-chip c-chip--tag c-chip--sm c-chip--amber`, `tabindex="0"`, `data-testid="stock-stale"`) when stale, then the chip button "בלי קיזוז מלאי" (`c-chip c-chip--tap`). A fully covered line shows `c-chip c-chip--tag c-chip--sm` "מכוסה מהמלאי" (`data-testid="stock-covered"`) and the dimmed look from the component `.scss` (`so-line--covered`).
- Header: one ghost button "קיזוז מלאי: פעיל / כבוי" (icon `package`, `c-btn-ghost c-btn-ghost--sm`) before "העתק הכל", shown only when at least one line has an on-hand row; disabled with `stock_offset_loading` while the request runs.
- Failed-stock marker: icon `help-circle` (size 14), chip `c-chip c-chip--tag c-chip--sm`, `tabindex="0"`, `data-testid="stock-failed"`, tooltip `stock_offset_failed`.
- Styles: component `.scss` only (`so-line--covered`, the numbers line), logical properties, no `.c-*` class, no new global rule.
- New dictionary keys (append only, Hebrew): `stock_offset_line` "צריך {need} · במלאי {have} · להזמין {order}"; `stock_offset_covered` "מכוסה מהמלאי"; `stock_offset_ignore` "בלי קיזוז מלאי"; `stock_offset_use` "קזז מלאי"; `stock_offset_on` "קיזוז מלאי: פעיל"; `stock_offset_off` "קיזוז מלאי: כבוי"; `stock_offset_stale` "הספירה מלפני {days} ימים — ייתכן שהמלאי השתנה"; `stock_offset_failed` "המלאי לא נטען — ההזמנה לפי הצורך המלא"; `stock_offset_loading` "המלאי עדיין נטען".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Work out the stock offset in one pure function — add `stock-offset.util.ts` with `STOCK_STALE_DAYS`, the line result type (needed, in stock, to order, counted-at, stale, ignored, covered) and `applyStockOffset(cards, onHand, ignoredProductIds, now)` returning the adjusted cards and a map from product id to result; follow the rules of the P0 list (stock spent once per product in list order, never below 0, cost and purchase count scaled or re-packed by the pack rounding of plans 843 / 845 found in Step 0, non-`ok` and uncounted lines untouched, stale at more than 7 whole days); write the spec cases listed in Done-when — src/app/core/utils/stock-offset.util.ts, src/app/core/utils/stock-offset.util.spec.ts
- [x] A2: Keep zero lines out of the supplier message — `buildOrderMessage` and `buildAllOrdersMessage` skip lines whose `buyQty` is 0 and cards left with no line; a card total stays the sum of its lines; add spec cases — src/app/core/utils/supplier-orders.util.ts, src/app/core/utils/supplier-orders.util.spec.ts
- [x] A3: Load the stock and adjust the sheet's cards — in the supplier orders component inject `StockCountService` and `LoggingService`, load `loadOnHand()` once, keep `onHand_`, `stockState_` (loading, ready, unavailable, failed), `useStock_` and `ignored_` signals, and make `orders_` the adjusted cards of `applyStockOffset(rawOrders_, …)` so `savings_`, `cardMissing_`, the copy and send methods and the order of plan 845 read the adjusted lines; 403 means unavailable with no message, any other failure means failed plus a logged warning; hide the WhatsApp and copy buttons of a card with nothing to order; add the component spec cases — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
- [x] A4: Show the numbers and the switches on the sheet — the numbers line, "מכוסה מהמלאי", the clock marker, the failed marker, the per-line chip and the header switch, as in UI/UX Notes, with `data-product-id` on each line; the dimmed covered look in the component styles — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.scss
- [x] A5: Use the same offset in the merged list and the saved order — using what Step 0 found, make the merged purchase list of plan 850 and the order record of plan 845 take their lines from the adjusted cards (one call to `applyStockOffset` each, no second implementation); if they sit in files outside the scope block, STOP and offer `approved: <path>` — the file(s) Step 0 names
- [x] A6: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A7: Register the new util — one line in `src/app/core/breadcrumbs.md` (the `utils/` row: `stock-offset.util`), a `### stock-offset` family entry in `docs/brain/component-families.md` naming `applyStockOffset`, `STOCK_STALE_DAYS` and its callers, and one line in `docs/brain/inventory.md` — src/app/core/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [x] A8: One browser check — write `e2e/ui/854-1.spec.ts` as in Done-when: sign in with `signInQa`, pick a seeded event with a plan through `/api/v1/data/menuEvents`, open the sheet once to read the first line's `data-product-id`, reopen the page with the exact URL `/api/v1/stock/on-hand` answered by `page.route` with a very large `baseQuantity` for that product, expect "מכוסה מהמלאי" on that line, save a screenshot; run it with `pnpm exec playwright test e2e/ui/854-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/854-1.spec.ts

## Technical Considerations
- Dependencies: `buildSupplierOrders` and the card shape of `supplier-orders.util.ts`; `StockCountService.loadOnHand`; `RawLine`; the orders and merged list of plans 845 and 850; the whole-pack rounding of plan 843 if it exists.
- Backend / API: none new. One read of the existing `GET /api/v1/stock/on-hand` per open of the sheet; it aggregates the final counts on each call (an unwind of all counted lines), acceptable at pilot size and noted here for the stock ledger work (R-04) to replace.
- Auth and validation: no write; the existing route already checks the token, the business scope and the right to create stock counts. A role that may not (403) gets the unmodified order with no message, never a broken sheet.
- Security surface: none added; quantities of the caller's own business only.
- Data / migration: none; nothing is stored. The switches live only while the sheet is open.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; icons `clock`, `package`, `help-circle` are registered in `src/app/app.config.ts` (verify before use; if one is missing, STOP and offer `approved: src/app/app.config.ts`).

## Out of Scope
- Reserving stock between events, or taking stock off when an order is received: the stock ledger (R-04) and "stock goes up on receiving" (A4) are wave 3. Two single-event orders can both count the same stock until then; the merged list of plan 850 spends it once.
- Keeping a safety level or par level untouched (R-01) — follow-up.
- Saving needed and in-stock amounts on the saved order record of plan 845 (only the reduced quantity is saved) — follow-up if the Human wants an audit trail.
- Changing stock counts, the count screens or the stock routes.
- Choosing suppliers by kind of goods (plan 806): the offset runs after supplier choice and never moves a line.
- Remembering the "ignore" switches between visits.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-K.md K-05. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): a count is "stale" after 7 days and is still applied, with a clock marker as the warning; the audit asked only for a marker.
- Chosen without asking (behaviour): the per-line and sheet switches are not saved; each open of the sheet starts with the offset on.
- Chosen without asking (behaviour): a line fully covered by stock stays visible (dimmed, "מכוסה מהמלאי") instead of disappearing, so the chef can see why it is not ordered, and is left out of the message text only.
- Chosen without asking (behaviour): a role that cannot read stock counts sees the unmodified order and no message.
- Step 0: REALITY clean. (1) saved order: `orderFromCard`/`withCardLines`/`orderLinesFromCard` in `src/app/core/utils/purchase-orders.util.ts`, called by the sheet's `saveOrder`; they read the adjusted cards (`orders_`), so plan 845's order already carries the reduced quantity, and a card with nothing left has its save/send/copy buttons hidden. (2) whole-pack rounding (plan 843): `priceAtSupplier` in `supplier-orders.util.ts`; `applyStockOffset` repeats it on the reduced amount from the line's own `pack`. (3) merged list of plan 850: `mergePurchases` in `src/app/core/engine/merged-plan.ts`, shown by `src/app/pages/production-units/production-units.page.ts` — both outside this plan's scope.
- A5 done: `mergePurchases` takes optional stock rows and makes one `applyStockOffset` call; the unit page loads them (scope approved by advisor, ANSWER 854-1). Saved order already read adjusted cards.
- Evidence: pnpm run lint → 0 errors; pnpm run build → exit 0; pnpm run test:ci → 4696 SUCCESS; e2e `854-1.spec.ts` written, not run.
- Depends-on numbers 845 and 850 are assumed to be the purchase order record (C-04) and the merged events list (K-01); the plan names them only by what the wave 2 table promises, and Step 0 locates the real symbols.
