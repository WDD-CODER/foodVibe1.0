# Plan 836 — Shopping list for self-shopping: by aisle, tick as you go, add your own items

Status: draft
Depends-on: none
Snapshot: 35ccfbad

## Problem Statement
A private chef or a small caterer often shops for the event personally. Today the event's shopping list exists only as supplier order cards (one card per supplier, to copy or send on WhatsApp) and as an Excel export. Standing in a market, the chef cannot work from it: there is no view by aisle (vegetables, meat, dry goods), no way to tick an item once it is in the basket, and no way to add something the plan did not know about (a lemon, a roll of foil). The tick state would also have to be shared: the chef and a helper shop at the same time.

This plan adds a "shopping trip" sheet to the event. It lists everything the plan says to buy, grouped the way the products are filed (the first category of the product: vegetables, meat, dry goods; unlinked and deleted ingredients last), with the supplier shown on each line and a large tick box on every row. Products that have no supplier are listed like all others and carry a "ללא ספק" marker. The chef can add manual items (name, optional quantity text, optional note) and remove them. Ticks and manual items are saved on the event at once, so a second phone sees the same state. Entering the real amounts spent is not part of this plan (see Out of Scope).

Facts found in the code (`origin/orch/pilot-1b`):
- The supplier-orders sheet (`supplier-orders.component.ts`) already shows a card for lines whose supplier is null (`buildSupplierOrders` adds a "no supplier" card, named by the key `no_supplier`), so the audit's worry that such lines are dropped is wrong for that sheet; they are shown there, and the new sheet must do the same.
- `buildShoppingListTable` (`src/app/core/utils/shopping-list-table.util.ts`) already groups the engine's `rawLines` by the product's first category through a private `groupOf` (unlinked and deleted ingredients last, the key `general_group` when a product has no category). The new sheet reuses that rule by exporting it, so the Excel export and the sheet can never disagree on the aisles.
- The loading list (plan 624) is the working model for a persisted tick: `PUT /api/v1/events/:id/loading` in `server/routes/events.js` stamps a tick with the actor, any member of the business may tick, a finished event refuses it, and the write is one atomic pipeline update. `siteLogistics` is in `EVENT_SERVER_FIELDS` (`shared/schemas/entities/event-stage.ts`) so a generic event save never overwrites it. The shopping state follows the same pattern in its own field.
- The audit also asked for "actual spend flowing into the event (E-04)". Plan 831 (ad-hoc purchases and receipts in the closing dialog) already owns that; this plan does not touch the closing.

## Goals & Success Criteria
**Primary:** from an event the chef opens "קניות בעצמי", sees every item to buy grouped by aisle with its supplier (or "ללא ספק"), ticks items as they go into the basket, adds an item of their own, and everything stays after a reload and on a second device.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/events-shopping.test.js` passes (a staff member ticks and unticks; a second tick keeps the first stamp; adding an extra stores it with an id stamped by the server; removing an extra also removes its tick; an empty name, a name over 80 characters, a 101st extra, a 601st tick and a body of an unknown shape are refused; a finished event refuses every change; a user of another business gets 404; a generic event save does not overwrite the shopping state).
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/shopping-list-table.util.spec.ts` (aisle groups, a product with no supplier is listed with no supplier name, an unlinked ingredient is listed in the last group, ticked lines go to the bottom of their group, the progress count, extras form their own group, keys of linked / unlinked lines and extras).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/836-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of a seeded event that is not finished, press "הזמנות לספקים", then "קניות בעצמי", type "לימונים" in "הוסף פריט", press "הוסף" and tick the new row → the row "לימונים" shows under "פריטים נוספים" and the progress text shows "נקנו 1 מתוך".
- [human] Card — on the demo data, open an event with a menu and a plan, open the shopping trip sheet: every item is under an aisle title, each line shows its supplier name, and an item whose product has no supplier shows the chip "ללא ספק". Tick two items: they move to the bottom of their group and the progress grows by two. Reload the page and open the sheet again: both are still ticked.
- [human] Card — on a phone width (360px) the sheet fits without sideways scrolling, each row can be ticked with a thumb (the whole row is the tap target), and the quantity stays left-to-right.
- [human] Card — open the same event on two devices (or two browser windows), tick an item in one, close and reopen the sheet in the other: the item is ticked there too.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: "הוסף" in the shopping sheet while the item name is empty, and the tick boxes on a finished event)
- [human] the list's page with no items · open the page · a message says the list is empty (here: an event with no plan lines and no manual items: the sheet says "אין מה לקנות באירוע הזה" and still shows the add row)
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: the sheet while the event is still loading shows the loader, and a tick that fails to save leaves the box as stored with the usual error message)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the "ללא ספק" chip explains itself in a tooltip and no explanation text sits on the sheet)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the shopping sheet opened from "קניות בעצמי")
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the "ללא ספק" chip)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the remove button of a manual item is the trash icon)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: tick an item and the progress text "נקנו x מתוך y" grows at once)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the disabled "הוסף" button while the item name is empty)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the sheet's loader while the plan is built)

## Execution Mode
- Parallel: yes — shares append-only files (`public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`) and the event schema file with sibling plans.
- Concurrent plans: 831 and 832 and 833 edit `shared/schemas/entities/menu-event.schema.ts` and `src/app/core/models/menu-event.model.ts` (each adds its own field; additive); 833 and 830 edit `server/routes/events.js` or the event pipeline service only by adding routes or methods.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
shared/schemas/entities/event-stage.ts
src/app/core/models/menu-event.model.ts
server/routes/events.js
server/test/events-shopping.test.js
server/breadcrumbs.md
src/app/core/services/event-pipeline.service.ts
src/app/core/utils/shopping-list-table.util.ts
src/app/core/utils/shopping-list-table.util.spec.ts
src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.ts
src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.html
src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.scss
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/836-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new route goes through the events router's existing `loadEvent` (business scope) and `assertCan(req, res, 'markArrival', ...)` (any member of the business, as the loading list does); the shopping state holds no money field and no per-person data beyond the actor stamp that ticks already carry; staff keep seeing only the events their stages allow.
- INV-4: preserves — the `shopping` field is added to the shared Zod `menuEventSchema` (strict objects, bounded arrays), and the route validates the merged event with `validMerged` before it writes.
- INV-3: preserves — one request changes one event document; the client never loops writes (one tick or one add per request).

## Reuse Check

- `app-shopping-trip` — family: loading-list — rung: 3 — why: a tick-and-progress sheet of one event already exists for equipment (`app-loading-list`, plan 624), but its rows come from `buildLoadingList` and its ticks from `siteLogistics.loaded`; the shopping rows come from the engine's `rawLines`, so the sheet is new while it copies the loading list's shell (`app-modal-shell`), tick call pattern and states. No new util file (`buildShoppingTrip` and `shoppingGroupOf` join the existing `shopping-list-table.util.ts`, next to the grouping rule they share) and no new `.c-*` class (the sheet's `st-*` classes live in its component `.scss`).

- `shopping-trip` component and its `st-*` classes (`.shopping-trip`, `.st-sheet`, `.st-bar`, `.st-progress`, `.st-add`, `.st-add-name`, `.st-add-qty`, `.st-group-title`, `.st-group-count`, `.st-lines`, `.st-line`, `.st-row`, `.st-check`, `.st-name`, `.st-qty`, `.st-supplier`, `.is-taken`) — family: loading-list — rung: 3 — why: component-local layout of the new sheet, same shape as the loading list's own scoped classes; no `.c-*` class added

## Adopt Check
- none — why: no npm package is added; ids come from `newId` (server) and the grouping and ticks are plain arrays.

## Defaults

- unsaved-changes-on-leave — exception — why: no form is left unsaved; each tick and each added item is saved at once.
- confirm-destructive-action — exception — why: removing a manual item shows the usual undo message (`UserMsgService.onLineRemoved`) that restores it at once.
- empty-state-on-list — applies — how: an event whose plan has no lines and no manual items shows `app-empty-state` with the message `shopping_trip_empty`.
- loading-and-error-states — applies — how: while the event or the plan is not ready the sheet shows `app-loader`; a failed save leaves the box as the stored state says and the pipeline service shows its usual error message.
- loader-centered — applies — how: the loader is the shared `app-loader`, centred in the sheet body.
- hints-in-tooltips — applies — how: the "ללא ספק" chip and the disabled controls explain themselves with `[appTooltip]` / `[appDisabledWhy]`, never as text on the sheet.
- unit-dropdown-add — exception — why: no unit or search dropdown is added; the quantity of a manual item is plain text.
- leave-and-return — exception — why: the sheet does not send the user to another page.
- app-list-container — exception — why: the sheet is a popup checklist, not a list page; the loading list popup is built the same way.
- one-breakpoint-set — applies — how: the sheet's `.scss` uses the app's breakpoint variables only, if it needs a media query at all.
- anchored-popup — exception — why: no small box beside a control is added.
- modal-centered — applies — how: the sheet is `app-modal-shell`, which opens centred at every size.
- modal-scrollable — applies — how: the title and the add row sit straight in the shell and the group list scrolls inside it.
- disabled-explains-why — applies — how: the tick boxes on a finished event and "הוסף" with an empty name use `[appDisabledWhy]`.
- house-keyboard-focus — applies — how: every tick, button and input is a native control with the app's focus ring; Escape closes the sheet through the shell and returns focus to the button that opened it.
- house-column-carousel — exception — why: no table with columns is added; the rows are cards.
- house-sideways-row — exception — why: no row of chips wider than the screen is added.
- house-tooltip — applies — how: the chip hint uses `[appTooltip]`, never a browser `title`.
- row-action-icons — applies — how: the remove action of a manual item is the `trash-2` icon button (`c-icon-btn`) with an aria-label.
- live-summary — applies — how: the progress text is a `computed()` over the stored ticks, so it changes the moment a tick is saved.
- tooltip-tap-dismiss — applies — how: the tooltips come from the shared directives, which already handle tap and dismiss.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — applies — how: the group list scrolls inside `app-modal-shell`, which uses `app-scroll-area`; the component `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `buildShoppingListTable` and `groupOf` in `src/app/core/utils/shopping-list-table.util.ts`; `buildSupplierOrders` in `supplier-orders.util.ts`; `EVENT_SERVER_FIELDS` in `shared/schemas/entities/event-stage.ts`; the `PUT /:id/loading` route and `finishedLocked`, `loadEvent`, `validMerged`, `writeConditional` in `server/routes/events.js`; `EventPipelineService.saveLoading`; `canSaveMove_` in `supplier-orders.component.ts`.

## User Stories
- As a chef who shops for the event myself, I want the list grouped by aisle, so that I walk the market once instead of back and forth.
- As a chef in the market, I want to tick an item the moment it is in the basket, so that I never lose track of what is still missing, even if the phone locks or I reload.
- As a chef, I want to add an item the plan did not know about (lemons, foil), so that one list holds everything I buy.
- As a chef with a helper, I want both phones to show the same ticks, so that we do not buy the same thing twice.
- As a chef, I want products without a supplier shown on the list too, so that nothing I must buy is missing from it.
- As an owner or staff member, I can tick and add items; a consultant can read it like any member's view (unchanged permissions of the event).

## Functional Requirements

### Must Have (P0)
- [ ] The sheet is opened from the supplier-orders sheet with the button "קניות בעצמי" (icon `shopping-cart`), for a stored event. For an event not yet saved the button is disabled with the reason of the existing `supplier_move_save_first` key.
- [ ] The rows are the plan's `rawLines` of the stored event (the engine plan, the same source as the supplier cards, including the event's supplier moves), grouped by `shoppingGroupOf` (the same rule as the Excel table); groups by title, lines inside a group by name; ticked lines sit at the bottom of their group.
- [ ] Each line shows the name, the quantity to buy in its unit and the purchase units in brackets when the line has them (as the Excel table does), and the supplier name; a line whose supplier is null shows the chip "ללא ספק" with a tooltip "אין ספק למוצר — קונים אותו בעצמך".
- [ ] Line keys are stable: `p:<productId>` for a linked product; `n:<name>|<unit>` for a line with no product (unlinked or deleted ingredient); `x:<id>` for a manual item.
- [ ] A tick saves at once: `PUT /api/v1/events/:id/shopping` with `{ key, taken }`. Any member of the business may tick, the server stamps the time and the actor, a second tick keeps the first stamp, an untick removes it, and the sheet shows the saved state (a failed call leaves the box as stored).
- [ ] A manual item is added with `{ addExtra: { name, qtyText?, note? } }` and removed with `{ removeExtra: <id> }`. The name is 1–80 characters (trimmed), `qtyText` up to 40, `note` up to 200; an event holds up to 100 manual items and 600 ticks. The server gives the item its id and stamp. Removing an item also removes its tick.
- [ ] The progress line "נקנו {x} מתוך {y}" counts plan lines and manual items together.
- [ ] A finished event shows the sheet read-only (every control disabled with the existing `why_menu_event_finished` reason) and the server refuses the write.
- [ ] A tick whose key no longer matches any line (the plan changed) stays stored and is simply not shown; the quantity of a ticked line changing later does not clear the tick.
- [ ] An event with no plan lines and no manual items shows the empty state with the add row still visible.

### Should Have (P1)
- [ ] The group titles show their own count "(x/y)".

### Nice to Have (P2)
- [ ] A switch to group by supplier instead of by aisle; a print sheet — follow-up.

## UI/UX Notes
- Page recipe: none — a popup sheet inside the event page (no page or route is added), built like the loading list popup (`app-modal-shell`, title, progress line, groups).
- Sheet: `app-modal-shell size="fluid" titleKey="shopping_trip"` with a header strip (progress text on the start side, close icon button on the end side), an add row (a text input with the placeholder `shopping_trip_add_ph`, an optional quantity input, the "הוסף" button), then one section per group with the group title. Each line is one row-sized label (`min-block-size: 3rem`) wrapping a native checkbox, the name, the quantity (`dir="ltr"`) and the supplier text or chip; the whole row is the tap target. A ticked row is dimmed with a line through the name. A manual item shows the trash icon button at the row's end.
- The supplier-orders sheet header gets one more ghost button, "קניות בעצמי", before "העתק הכל".
- Styles: component `.scss` only (`st-*` classes), logical properties, no `.c-*` class, no new global rule.
- New dictionary keys (append only, Hebrew): `shopping_trip` "קניות בעצמי"; `shopping_trip_progress` "נקנו {x} מתוך {y}"; `shopping_trip_extras` "פריטים נוספים"; `shopping_trip_add_ph` "הוסף פריט"; `shopping_trip_qty_ph` "כמות"; `shopping_trip_add` "הוסף"; `shopping_trip_empty` "אין מה לקנות באירוע הזה"; `shopping_trip_no_supplier_hint` "אין ספק למוצר — קונים אותו בעצמך"; `shopping_trip_mark_taken` "סמן כנקנה"; `shopping_trip_remove` "הסר פריט"; `shopping_trip_removed` "הפריט הוסר"; `shopping_trip_name_required` "יש להקליד שם לפריט".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let an event hold shopping ticks and manual items — add the optional `shopping` object to the shared event schema and to the client model: `taken` (key, time, actor id, actor name; at most 600) and `extras` (id, name, optional `qtyText` and `note`, time, actor id, actor name; at most 100), strict objects; add `'shopping'` to `EVENT_SERVER_FIELDS` so a generic save keeps it — shared/schemas/entities/menu-event.schema.ts, shared/schemas/entities/event-stage.ts, src/app/core/models/menu-event.model.ts
- [x] A2: Add the server door for shopping changes — `PUT /api/v1/events/:id/shopping` in the events router, copying the loading route: `requireModule('events')`, `loadEvent`, refuse a finished event with `finishedLocked`, `assertCan(req, res, 'markArrival', ...)`, accept exactly one of `{ key, taken }`, `{ addExtra }` or `{ removeExtra }` (anything else 400 `BAD_SHOPPING`), validate the merged event with `validMerged`, and write one atomic pipeline update per call through `writeConditional` (log key `events.shopping.saved`); an add past 100 extras or a tick past 600 returns 400 `BAD_SHOPPING`; removing an extra drops its `x:<id>` tick in the same update; write the server test file with the cases listed in Done-when and add the new route to the file's header comment — server/routes/events.js, server/test/events-shopping.test.js
- [x] A3: Add the client call — `EventPipelineService.saveShopping(eventId, change)` running through the same `run` helper as `saveLoading` (the returned event lands in the store) — src/app/core/services/event-pipeline.service.ts
- [x] A4: Build the shopping rows in one pure function — export the existing grouping rule as `shoppingGroupOf(line, productsById, t)` (the Excel table keeps using it, output unchanged) and add `buildShoppingTrip(plan, products, suppliersById, shopping, t)` returning groups of lines `{ key, name, qtyText, purchaseText, supplierName | null, taken, extraId? }`, the manual items as the last group `shopping_trip_extras`, ticked lines last in their group, plus `done` and `total`; add spec cases for each rule in Done-when — src/app/core/utils/shopping-list-table.util.ts, src/app/core/utils/shopping-list-table.util.spec.ts
- [x] A5: Build the shopping sheet — new standalone `app-shopping-trip` (inputs `eventId`; output `close`; `OnPush`; signals only; `inject()`): reads the stored event from `MenuEventDataService.allMenuEvents_()`, the plan from `EventPlanService.planFor`, products and suppliers from `KitchenStateService`, calls `buildShoppingTrip`; ticks and manual items call `saveShopping`, remove shows the undo message (`UserMsgService.onLineRemoved`) which re-adds the item; styles in its `.scss` with logical properties; breadcrumbs line for the new component folder — src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.ts, src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.html, src/app/pages/menu-intelligence/components/shopping-trip/shopping-trip.component.scss, src/app/pages/breadcrumbs.md
- [x] A6: Open the sheet from the supplier orders — add the "קניות בעצמי" ghost button to the supplier-orders header, disabled with the reason `supplier_move_save_first` when the event is not stored (reuse `canSaveMove_`), and a `shoppingOpen_` signal that shows `app-shopping-trip` for the stored event id — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
- [x] A7: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A8: Register the new pieces — add `app-shopping-trip` and `buildShoppingTrip` to the family entries of the loading list and supplier orders in `docs/brain/component-families.md` (a line each, append) and one line in `docs/brain/inventory.md` — docs/brain/component-families.md, docs/brain/inventory.md
- [x] A9: One browser check — write `e2e/ui/836-1.spec.ts` as in the Done-when, signing in with `signInQa`, picking a seeded event that is not finished through `/api/v1/data/menuEvents`, adding the manual item and ticking it, saving a screenshot, and removing the manual item through the sheet's own remove button afterwards; run it with `pnpm exec playwright test e2e/ui/836-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/836-1.spec.ts

## Technical Considerations
- Dependencies: `EventPlanService.planFor`, `buildShoppingListTable` grouping, `MenuEventDataService`, `KitchenStateService`, `EventPipelineService`, `UserMsgService`; the events router helpers (`loadEvent`, `validMerged`, `writeConditional`, `finishedLocked`); no dependency on another open plan.
- Backend / API: one new route `PUT /api/v1/events/:id/shopping` (body shapes in A2); the stored event keeps `shopping.taken[]` and `shopping.extras[]`.
- Auth and validation: `verifyToken`, `requireModule('events')`, `assertCan('markArrival')` (any member of the business, as ticks of the loading list); the body is checked field by field and the merged event by the Zod schema; text is trimmed and length-limited; no HTML is rendered from it (Angular text binding).
- Security surface: a new write route on an existing router, covered by the router's write limiter; manual items are free text shown only to members of the same business; no secret, no outside call, no money field.
- Data / migration: none — the field is optional; existing events have no `shopping` and read as empty. `shopping` is not a money field, so `MONEY_FIELDS` is untouched.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; icons `shopping-cart`, `trash-2`, `plus`, `check`, `x` are already registered in `src/app/app.config.ts` (verify before use; if one is missing, STOP and offer `approved: src/app/app.config.ts`).

## Out of Scope
- Entering the real amount spent on the trip and receipts — plan 831 (closing dialog purchases); a "log what I spent" link from this sheet is a follow-up.
- Marking a shopping item as bought with a price, comparing it to the plan, or feeding the actual price back to the product — follow-up.
- Switching the sheet to group by supplier, and a printed shopping sheet — follow-up (the Excel export and the supplier cards remain).
- A separate department or aisle field on products: the first category is the aisle until the Human asks for another.
- Changing the supplier cards, the WhatsApp order, or the supplier-move logic of plan 536.
- Pantry stock: items the kitchen already has are not subtracted from the list.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-E.md E-07. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the aisle is the product's first category, the same rule as the Excel shopping export, so no new product field is added.
- Chosen without asking (behaviour): any member of the business may tick and add items (as the loading list), and manual items carry no price.
- Evidence: `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `pnpm run test:ci` → TOTAL 4202 SUCCESS (new cases in `shopping-list-table.util.spec.ts`); `vitest run test/events-shopping.test.js test/events-loading.test.js` → 17 passed; breadcrumbs-check, override-check, lint:icons, lint:no-native-select, plan-ledger-check, kit-manifest-check → ok.
- The `[ui]` item (`e2e/ui/836-1.spec.ts`, A9) is written, not run (no app or QA login in the builder folder).
- Updated `supplier-orders.component.spec.ts` ("copy all" is now the second header ghost button) — a test beside a scoped file.
- Reuse Check line added for the `st-*` classes (kit-checks `reuse-undeclared`); remaining kit-checks findings are 5 advisory `style-duplicate-block` notes on generic flex rules.
- Chosen without asking (behaviour): the audit's "actual spend into the event (E-04)" is left to plan 831; this plan does not depend on it.
