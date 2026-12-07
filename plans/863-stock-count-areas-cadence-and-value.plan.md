# Plan 863 — Stock count by storage area: shelf order, area counts, a count rhythm with a reminder, and the count's value

Status: draft
Depends-on: 861
Snapshot: 055badcd

## Problem Statement
The stock count works end to end on a phone (plans 635–659, 763): one sheet of every product, a draft that saves itself, voice or text entry, units converted on the server, and a list of past counts. What a restaurant needs on top of it, and the audit entry R-06 lists as missing, is the way a kitchen really counts: walk the walk-in fridge, then the dry store, one shelf at a time, in the order the shelves are laid out; count one area on its own without redoing the whole kitchen; know when each area is due again; and see, in money, what the counted stock is worth.

Today every product is on one alphabetical sheet, so the chef scrolls and searches between a fridge and a store room; a count is always "the whole kitchen" even when only one shelf was counted, so nothing says which part of the kitchen was counted when; nothing reminds anybody to count; and a finished count shows lines but never a total.

This plan adds four things to the existing count page and nothing else:
1. **Storage areas** the owner defines once (for example "מקרר", "מחסן יבש", "מקפיא"), each with an ordered list of products — the order is the shelf order.
2. **An area count**: pick an area on the count page, the sheet shows only that area's products in shelf order, and the saved count remembers which area it covers. Saving a partial count already works today (a count stores only the lines that were counted, and "on hand" takes each product's newest count line), so the stock figures stay right.
3. **A rhythm and a reminder**: each area can be "every week" or "every month". The count page shows a reminder line naming the areas that are due or never counted, and a mark on each area chip. A full count (no area chosen) counts as having counted every area.
4. **The count's value**: when a count is closed the server stores, for the owner and consultant only, the value of each line and of the whole count (counted amount times the cheapest supplier price of the product), and the past-counts list shows it.

Facts found in the code (`origin/orch/pilot-w2`, the newest branch that exists; waves 1–2 do not touch the count):
- The page is `src/app/pages/inventory/components/stock-count/stock-count.component.*` (route `inventory/count`). The sheet rows come from `visibleRows_` over `products_()` in name order; counted lines come from `countedLinesSig_`; the draft is saved by `run()` through `StockCountService.saveDraft` / `finalize`; `applyDraft_` loads a draft; `PastCountsService.list()` returns drafts and finished counts (50, newest first) and is called only when the "past counts" tab opens.
- The server router `server/routes/stock.js` (plan 635) is the only writer of `stockCounts` (`routerWrites: true`). It validates the body with `stockCountInputSchema`, converts every line with `toBase`, stores with `checkStoredDoc`, and `GET /on-hand` takes each product's newest final line. Counts are readable by any member of the business; the router does not strip money fields today because a count has none.
- There is no area, shelf order, count rhythm or money on a count. A product has `minStockLevel` only. Prices live on `product.sources[].price` per base unit; `MONEY_FIELDS` in `shared/schemas/money-fields.ts` lists money fields per type and `stripMoneyFields` / `can(user, 'editMoney')` in `server/utils/permissions.js` hide and guard them (`editMoney` is owner and consultant only). Hiding money from cooks on every read (P-01) is wave 3's other plan and is not done here; this plan only makes the stock router hide the new money fields from staff.
- `OWNER_ONLY_TYPES` in `permissions.js` lists types only an owner may create, change or delete while staff can still read them (for example `dishSalesAliases`); the new area collection joins it.
- Counting preps and sub-recipes (the audit's fourth gap) needs the prep par and on-hand entry of R-01 / R-02 to exist first; it is left out (see Out of Scope).
- The stock ledger (R-04, plan 861 of this batch) is not needed: this plan does not write movements. If 861 makes a closed count write an adjustment movement per line, it does that inside `finalize` in `stock.js`, which this plan edits too (see Execution Mode); a line of an area count is an ordinary count line to it.

## Goals & Success Criteria
**Primary:** the owner defines areas once; the chef picks an area on the phone, counts its products in shelf order, closes the count, and sees a total value (owner) — and the next day the page reminds that the other areas are due.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/stock-counts.test.js` passes, including the new cases: a count body with a known `areaId` is stored with that `areaId` and the area's name as `areaName`; an unknown `areaId` (or one of another business) answers 400 `UNKNOWN_AREA`; a line whose product is not in the area answers 400 `LINE_OUTSIDE_AREA`; a count without an area still works as before; finalising stores `lines[].value` and `totalValue` for a product with a supplier price (cheapest price times the base amount, rounded to 2 decimals), leaves `value` out for a product with no price and counts it in `unpricedLines`; `totalValue` is the sum of the stored line values; a staff member's finalise, list and update responses carry no `value` or `totalValue`; the owner's list carries them; `GET /on-hand` is unchanged and still returns each product's newest final line when two counts of different areas are final; a generic-API write of `stockAreas` by staff answers 403 and by the owner succeeds; staff can read the areas.
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts` (shelf order puts the area's products in the area's order and drops unknown ids; a switch to another area is refused while counted lines sit outside it and allowed to "all" or to a superset; an area with `weekly` is due after 7 days and `monthly` after 30; an area never counted is `never`; an area with no rhythm is never due; a final count with no area marks every area counted; an area count marks only its own area; drafts never count), in `src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts` (a name that already exists is refused with the reason shown; moving a product up and down changes the order; a product can be in two areas; delete asks first) and in `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts` (choosing an area shows only its products in shelf order; the reminder names the due areas; the area chips are locked with the reason while counted lines sit outside the chosen area; a saved draft of an area count reopens on that area).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/863-1.spec.ts`: signed in as the QA account, with one storage area created through `/api/v1/data/stockAreas` holding two seeded products, open `/inventory/count`, press the area's chip → the sheet shows exactly those two products and the text "מקרר" is on the chip (the area is named "מקרר" in the spec).
- [human] Card — as the owner, press "ניהול אזורים" on the count page, add the area "מקרר", add three products to it, move the last one to the top with the up arrow, set "כל שבוע", save: the chip "מקרר" shows on the count page and, with no earlier count, the reminder line reads "הגיע זמן לספור: מקרר".
- [human] Card — on a phone width (360px), press the "מקרר" chip, type an amount on the first product, then try to press another area's chip: it cannot be used and a tooltip says "סיימו או שמרו את הספירה הנוכחית לפני מעבר לאזור אחר"; press "הכל" and the sheet shows every product again with the typed amount kept.
- [human] Card — count only the "מקרר" area, close the count: the message reads "הספירה נסגרה" with the value (owner), the reminder line no longer names "מקרר", and the "past counts" tab shows the row with "מקרר", the number of lines and the value.
- [human] Card — sign in as a staff member (not the owner): the area chips and the count work, "ניהול אזורים" is not shown, and no value shows on the page or in the past-counts list.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: the area chips while counted lines sit outside the chosen area, and "הוסף אזור" while the name is empty or already taken)
- [human] the list's page with no items · open the page · a message says the list is empty (here: the areas dialog before any area exists shows "עוד לא הוגדרו אזורים")
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (here: the count page when the areas fail to load still shows the whole-kitchen sheet and a quiet message with a retry, never a blank page)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the rhythm choice and the move arrows in the areas dialog)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the areas dialog opened from "ניהול אזורים", and its delete question)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the move arrows and the value hint on the past-counts row)
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: the "counted of total" figure in the count header, which follows the chosen area)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: a locked area chip)
- [human] any list or panel while it loads · watch the loader · it sits in the middle of the loading area, not at its edge or in a small box of its own (here: the count page while the sheet loads)
- [human] the page with the delete button · press delete, then cancel · a confirmation appears and nothing is removed (here: "מחק אזור" in the areas dialog)
- [human] any page with a row of chips or tabs, on a computer · look at the row and press its arrow · the row sits in a visible rounded container as wide as its chips, a round arrow shows outside it at the end that has more, and pressing it moves the row one step (here: the area chips, with enough areas to be wider than the screen)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the remove-from-area button on a product row in the areas dialog is the trash icon button)
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (here: the rhythm choice in the areas dialog)

## Execution Mode
- Parallel: yes — shares append-only files (`public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`, `src/app/pages/breadcrumbs.md`, `shared/schemas/money-fields.ts`, `shared/schemas/entities/index.ts`, `server/constants/collections.js`) with the other plans of waves 3–4 (857–869).
- Concurrent plans: 860, 862 (same wave-3b run). 861 (stock ledger, if it ships) also edits `finalize` in `server/routes/stock.js` and may add `stockMovements`; this plan adds to `stock.js` (an area check and a value step before the stored document is built) and never rewrites a route. A plan of this batch that adds par levels or waste logging may add to the count page; this plan adds a chip row, a banner and a past-counts cell, and leaves the sheet rows alone.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/stock-area.schema.ts
shared/schemas/entities/stock-count.schema.ts
shared/schemas/entities/index.ts
shared/schemas/stock/stock-count-input.schema.ts
shared/schemas/money-fields.ts
server/constants/collections.js
server/routes/generic.js
server/routes/stock.js
server/utils/permissions.js
server/test/stock-counts.test.js
src/app/pages/inventory/components/stock-count/stock-area.util.ts
src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts
src/app/pages/inventory/components/stock-count/stock-area.service.ts
src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.ts
src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.html
src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.scss
src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/breadcrumbs.md
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/863-1.spec.ts
server/test/business-data.test.js
server/test/collections.test.js
server/test/cross-business.test.js
server/test/generic-lineage.test.js
server/test/menu-design-schema.test.js
server/test/permissions.test.js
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

- INV-1: preserves — `server/routes/stock.js` keeps `scopeFilter(req)` on every read and write, keeps `assertCan(req, res, 'create'|'edit', { type: 'stockCounts' })` for members, and hides the new money fields from every caller for whom `can(req.user, 'editMoney')` is not ok; `permissions.js` gains one entry (`stockAreas` in `OWNER_ONLY_TYPES`), which only narrows what staff may write; nothing widens. Areas are readable by staff because a cook must see the shelves to count them.
- INV-2: preserves — `stockAreas` is read and written through the generic API, which scopes by the business in the signed token; the type is not cloneable, so a new business starts with none; the area check in `stock.js` loads the area with `scopeFilter`, so an id of another business answers 400 `UNKNOWN_AREA`.
- INV-3: preserves — the value and the area name are worked out by the server in the same request that stores the count; the client never sends a value or a name and never loops writes.
- INV-4: preserves — the area shape, the count's new fields and the count body are Zod schemas under `shared/schemas`; the router checks the body with `stockCountInputSchema` and the stored document with `checkStoredDoc('stockCounts', …)`; the area is written through the generic API, which checks it against its schema.

## Reuse Check

- `stock-area.util.ts` (shelf order, the area switch rule, the due state of each area) — family: helpers — rung: 3 — why: pure functions with their own spec, beside `stock-count.util.ts` in the same family; no existing util knows about areas, a rhythm or a "due" state, and `belowMinimum` / `unitOptionsFor` are about products, not about where they are kept.
- `stock-area.service.ts` (`StockAreaService`, the browser's one client of the `stockAreas` collection) — family: entity-data-service — rung: 1 — why: extends `BaseEntityDataService` the way `DishSalesMonthDataService` does; it adds only `saveArea`, `removeArea` and the sorted list.
- `stock-areas-dialog.component.ts` (add, rename, order and delete areas) — family: modal-shell — rung: 3 — why: built from `ModalShellComponent` like `return-reasons-dialog`, with the shared `app-custom-select` for the rhythm and the shared confirm modal for delete; no existing dialog edits an ordered list of products, so the dialog is new while every piece in it is reused. The up and down move uses buttons, not the drag-reorder family, because a shelf list is short and a phone has no hover.
The area chips are the existing `c-chip c-chip--tab` classes used by the count page's tabs, and the dialog's `sa-*` classes live in its component `.scss`, so no new `.c-*` class is created.
- Component-local classes declared (family: stock-areas, rung 3, none is a `.c-*` engine class): in the dialog `.scss` — `.sa-dialog__add`, `.sa-area__head`, `.sa-area__cadence`, `.sa-product__name` (stacks, rows and notes are the engine classes `.c-stack`, `.c-cluster`, `.c-note`); in the count page `.scss` — `.stock-count__past-list--money`, `.stock-count__past-value`, `.stock-count__areas`, `.stock-count__bell`, `.stock-count__reminder`, `.stock-count__reminder-name`. They hold layout only (the controls are the shared pieces).

## Adopt Check
- none — why: no npm package is added; the value is plain arithmetic, the reminder is date arithmetic, ids come from `newId` (server) and the generic API (areas).

## Defaults

- unsaved-changes-on-leave — applies — how: the areas dialog registers its edits with the existing unsaved-changes helper and asks before closing with unsaved edits; the count page keeps its own draft autosave and leave question.
- confirm-destructive-action — applies — how: deleting an area asks first with the shared confirm modal; a closed count is never deleted by this plan.
- empty-state-on-list — applies — how: the areas dialog shows `app-empty-state` with `stk_area_empty` before any area exists; an area with no products shows `stk_area_no_products`.
- loading-and-error-states — applies — how: the count page keeps its `app-loader` and its load-failed state; a failed areas load never blocks the count: the whole-kitchen sheet shows with a quiet message and a retry.
- loader-centered — applies — how: the loader is the shared `app-loader`, centred in the page body, as the count page already does.
- hints-in-tooltips — applies — how: the rhythm choice, the move arrows, the locked chips and the value hint explain themselves with `[appTooltip]` / `[appDisabledWhy]`, never as text on the page.
- house-tooltip — applies — how: every hint uses `[appTooltip]` / `[appDisabledWhy]`, never a browser `title`.
- tooltip-tap-dismiss — applies — how: the tooltips come from the shared directives, which already handle tap and dismiss.
- disabled-explains-why — applies — how: a locked area chip and "הוסף אזור" use `[appDisabledWhy]`.
- unit-dropdown-add — exception — why: no unit dropdown is added or changed; the count rows keep their unit choice as today.
- leave-and-return — exception — why: the areas dialog is a popup over the count page and returns to it; no page is left with typed work.
- app-list-container — exception — why: the count page keeps its `app-list-shell`; the areas dialog shows a short list of areas inside a popup, not a list page.
- house-column-carousel — exception — why: no table with columns is added; the one added past-counts cell sits in the existing row.
- house-sideways-row — applies — how: the row of area chips is the shared sideways row (one framed row that scrolls sideways) when it is wider than the screen, like the count page's tab row.
- one-breakpoint-set — applies — how: the new `.scss` uses the app's breakpoint variables only.
- anchored-popup — exception — why: no small box beside a control is added other than the shared tooltip.
- modal-centered — applies — how: the areas dialog is a `ModalShellComponent`, which opens centred.
- modal-scrollable — applies — how: the dialog's body scrolls inside the modal when the product list is long.
- house-keyboard-focus — applies — how: every chip, field and button is a native control with the app's focus ring; the modal returns the focus to "ניהול אזורים".
- row-action-icons — applies — how: the move up, move down and remove icons on a product row of the dialog are icon buttons with tooltips, in the usual place at the row's end.
- live-summary — applies — how: the counted-of-total figure and the reminder line are `computed()` over the chosen area and the typed rows, so they change as the user types or switches.
- dropdown-opens-down — applies — how: the rhythm choice is the shared `app-custom-select`, which opens downward.
- house-scroll — applies — how: the page scrolls as it does today; the dialog's list scrolls through the shared scroll area; the new `.scss` sets no `overflow: auto`.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `visibleRows_`, `countedLinesSig_`, `applyDraft_`, `run` and `load` in `stock-count.component.ts`; the `shell-table-header` slot and the `stk-tab-*` chips in its template; `StockCountService.saveDraft` / `finalize`; `PastCountsService.list`; `convertLines`, `readInput`, the three routes and `GET /on-hand` in `server/routes/stock.js` (and whether plan 861 changed `finalize`); `stockCountSchema` and `stockCountInputSchema`; `MONEY_FIELDS`, `OWNER_ONLY_TYPES`, `can`, `stripMoneyFields`; the `COLLECTIONS` list and whether `shared/schemas/modules-pure.ts`, `shared/schemas/staff-fields.ts` and `server/routes/generic.js` keep a per-collection list that a new readable type must join (add `stockAreas` only where such a list exists and a test asks for it); `BaseEntityDataService`; `ModalShellComponent`; and that the Lucide icons `settings`, `bell`, `arrow-up`, `arrow-down`, `plus`, `trash-2`, `x` and `check` are registered in `src/app/app.config.ts` (if one is missing, use a registered icon or STOP and offer `approved: src/app/app.config.ts`).

## User Stories
- As a chef, I want to open one area of the kitchen and see only its products in the order they stand on the shelf, so that I count by walking, not by scrolling a long alphabetical list.
- As a chef, I want to count only the walk-in fridge today, so that I do not have to redo the dry store that was counted yesterday.
- As an owner, I want each area to have a rhythm (weekly or monthly), so that nobody has to remember which shelf was last counted when.
- As a chef opening the count page, I want to see which areas are due, so that I start with the right one.
- As an owner, I want the closed count to show what the counted stock is worth, so that I know how much money sits on the shelves.
- As a staff member, I want to count without prices showing on my phone, so that I can do the job without seeing money.

## Functional Requirements

### Must Have (P0)
- [ ] A new collection `stockAreas` (generic data API, not a router write, owner and consultant write, staff read). One document is one area: `name` (1–40 characters), `productIds` (ordered list of product ids, at most 2000; the order is the shelf order; a product may be in several areas), `cadence` (`weekly` or `monthly`, optional; absent means "when needed"). Area names are unique per business, compared after trimming and case-folding; the dialog refuses a repeat, the schema does not enforce it.
- [ ] `stockCountSchema` gains optional `areaId` (string) and `areaName` (string up to 40), `totalValue` (number, at least 0), `unpricedLines` (whole number) and `lines[].value` (number, at least 0); `stockCountInputSchema` gains optional `areaId` (string, 1–64 characters). The input never carries a name or a value.
- [ ] `POST /api/v1/stock/counts` and `PUT /api/v1/stock/counts/:id` accept `areaId`. The server loads the area with `scopeFilter`; an unknown id answers 400 `UNKNOWN_AREA`; a line whose product is not in the area's `productIds` answers 400 `LINE_OUTSIDE_AREA` with the line's position. A body without `areaId` behaves exactly as today. The stored count carries `areaId` and the area's current name as `areaName` (so a later rename or delete does not change past counts). A PUT without `areaId` on a draft that had one removes both fields.
- [ ] `POST /api/v1/stock/counts/:id/finalize` stores `lines[].value` = base amount times the product's cheapest supplier price per base unit (`min` over `sources[].price` above 0), rounded to 2 decimals; a product with no price gets no `value` and adds 1 to `unpricedLines`; `totalValue` is the sum of the stored values (0 when none is priced). The values are fixed at the moment of closing and never recomputed.
- [ ] `stockCounts` is added to `MONEY_FIELDS` as `['totalValue', 'lines[].value']`. Every response of `stock.js` that carries a count (create, update, finalize, list) passes through `stripMoneyFields('stockCounts', …)` when `can(req.user, 'editMoney')` is not ok, so staff never receive a value. `GET /on-hand` is unchanged.
- [ ] `stockAreas` is added to `OWNER_ONLY_TYPES` in `permissions.js` and to `COLLECTIONS` (userData, not cloneable, backed up, not searchable, not soft-deleted); the generic route's per-type lists are checked (Step 0) and extended only where needed.
- [ ] The count page loads the areas next to the products (`StockAreaService.ensureLoaded()`); a failure shows a quiet message with a retry and the page works as today without areas.
- [ ] A row of chips sits in the count page's header area, after the tabs: "הכל" first, then one chip per area in a stable order (the area's creation time), and a "ניהול אזורים" icon button (owner and consultant only). Choosing an area sets `areaId_`; the sheet then shows only the products of that area, in the area's order, and the "counted of total" figure follows it. "הכל" shows today's sheet. The search box and the "show all / counted / uncounted" filter keep working inside the chosen area. Products of the area that were deleted are skipped.
- [ ] The switch rule is `canSwitchArea(target, countedProductIds, areas)`: with no counted lines any chip may be chosen; otherwise only "הכל" or an area that holds every counted product. A chip that cannot be chosen is disabled with the reason `stk_area_locked` through `[appDisabledWhy]`. Typed amounts always stay when the chip changes.
- [ ] A count saved while an area is chosen carries that `areaId`; a count saved while "הכל" is chosen carries none (a full count). A draft opened from the past-counts tab, or the open draft found on load, sets the area chip from its `areaId` (a deleted area falls back to "הכל" and the draft still opens).
- [ ] Closing a count shows the success message `stk_finalized` and, for the owner and consultant only, the value: «הספירה נסגרה · שווי {amount}».
- [ ] The due state of each area comes from the closed counts the page already can load (`PastCountsService.list()`, final counts only): the last count that covers the area is the newest final count that has that `areaId`, or has no `areaId` (a full count). State `never` when none exists and the area has a rhythm; `due` when the last count is at least 7 days (`weekly`) or 30 days (`monthly`) old; otherwise `ok`; an area with no rhythm is always `ok`. The count page loads the past counts once at open for this (a failure is logged and the page shows no reminder).
- [ ] When any area is `never` or `due`, a reminder line sits above the sheet: «הגיע זמן לספור: {names}»; each name is a button that chooses that area (disabled with the locked reason when the switch rule refuses it). A due area's chip carries a small bell mark with a tooltip («עוד לא נספר» or «נספר לאחרונה לפני {days} ימים»). With no due area nothing shows.
- [ ] The areas dialog («אזורי אחסון», opened by "ניהול אזורים"): lists the areas; "הוסף אזור" takes a name; each area shows its name (editable), its rhythm (shared select: «לפי הצורך», «כל שבוע», «כל חודש»), and its products in shelf order with up, down and remove icon buttons; "הוסף מוצר" opens a searchable picker of the business's products not yet in the area; a delete button asks first. Save writes the changed areas through `StockAreaService`; cancel or Escape with edits asks before closing. An empty name or a repeated name disables "הוסף אזור" / save with the reason. A save error keeps the dialog open with the usual error message.
- [ ] The past-counts list row shows the area name («כל המטבח» for a count with none) and, for the owner and consultant, the total value with a tooltip «לפי המחיר הזול ביותר של כל מוצר ביום הסגירה» and, when `unpricedLines` is above 0, the line «{n} מוצרים בלי מחיר לא נכללו» as a tooltip on the value.
- [ ] Hebrew texts through `translatePipe` and `dictionary.json` only; every hint is a shared tooltip; logical CSS properties; no `.c-*` class is added.

### Should Have (P1)
- [ ] An area with no products shows `stk_area_no_products` instead of an empty sheet, with a button that opens the areas dialog (owner) or only the message (staff).
- [ ] The areas dialog warns, with a tooltip, on a product that is in more than one area.

### Nice to Have (P2)
- [ ] Opening the count page with `?area=<id>` chooses that area (a link target for a later reminder email).

## UI/UX Notes
- Page recipe: recipe-list — the stock count page (existing page; `app-list-shell` stays; this plan adds a chip row in `shell-table-header`, a reminder line above the sheet and one cell to the past-counts row).
- Chip row: the existing tab chips `c-chip c-chip--tab` with the `active` class; an area chip with a due state carries the `bell` icon (size 14) and a tooltip. On a phone the row is the shared sideways row; the reminder line wraps to two lines at most.
- The past-counts row today has three cells; the area and value are added so the row still fits one line at 360px (the area name may truncate with an ellipsis; the value sits at the row's end). Builder: check the row's grid in `stock-count.component.scss` and adjust it there.
- Areas dialog: header «אזורי אחסון»; one panel per area; the product list inside each panel scrolls; the picker is the existing search-combobox family.
- Styles: component `.scss` only (`sa-*` classes in the dialog, small additions in the count page's `.scss`), logical properties, no `.c-*` class, no new global rule.
- New dictionary keys (append only, Hebrew): `stk_area_all` «הכל»; `stk_area_manage` «ניהול אזורים»; `stk_area_locked` «סיימו או שמרו את הספירה הנוכחית לפני מעבר לאזור אחר»; `stk_area_banner` «הגיע זמן לספור: {names}»; `stk_area_never` «עוד לא נספר»; `stk_area_last` «נספר לאחרונה לפני {days} ימים»; `stk_area_no_products` «האזור ריק — הוסיפו לו מוצרים»; `stk_area_load_failed` «לא הצלחנו לטעון את אזורי האחסון — הספירה הרגילה עובדת»; `stk_areas_title` «אזורי אחסון»; `stk_area_name` «שם האזור»; `stk_area_add` «הוסף אזור»; `stk_area_name_taken` «כבר יש אזור בשם הזה»; `stk_area_name_empty` «יש להקליד שם לאזור»; `stk_area_empty` «עוד לא הוגדרו אזורים»; `stk_area_products` «מוצרים באזור, לפי סדר המדף»; `stk_area_add_product` «הוסף מוצר»; `stk_area_move_up` «הזז למעלה»; `stk_area_move_down` «הזז למטה»; `stk_area_remove_product` «הסר מהאזור»; `stk_area_in_many` «המוצר נמצא ביותר מאזור אחד»; `stk_area_cadence` «כל כמה זמן סופרים»; `stk_cadence_none` «לפי הצורך»; `stk_cadence_weekly` «כל שבוע»; `stk_cadence_monthly` «כל חודש»; `stk_area_delete` «מחק אזור»; `stk_area_delete_confirm` «למחוק את האזור? ספירות קודמות לא ישתנו»; `stk_area_save_failed` «שמירת האזורים נכשלה»; `stk_area_full` «כל המטבח»; `stk_finalized_value` «הספירה נסגרה · שווי {amount}»; `stk_value_hint` «לפי המחיר הזול ביותר של כל מוצר ביום הסגירה»; `stk_value_unpriced` «{n} מוצרים בלי מחיר לא נכללו»; `stk_line_outside_area` «המוצר לא שייך לאזור שנבחר».

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Define what an area is and what a count now remembers — a Zod `stockAreaSchema` (name, `productIds`, optional `cadence` of `weekly | monthly`), register it as `stockAreas` in the entity index, add `areaId`, `areaName`, `totalValue`, `unpricedLines` and `lines[].value` to the count schema and optional `areaId` to the count input — shared/schemas/entities/stock-area.schema.ts, shared/schemas/entities/index.ts, shared/schemas/entities/stock-count.schema.ts, shared/schemas/stock/stock-count-input.schema.ts
- [x] A2: Register the collection and mark the count's value as money — add `stockAreas` to `COLLECTIONS` (userData, not cloneable, backup, not searchable, no soft delete), add `stockCounts: ['totalValue', 'lines[].value']` to `MONEY_FIELDS` (append only), add `stockAreas` to `OWNER_ONLY_TYPES`, and check the per-type lists named in Step 0 in `generic.js` — server/constants/collections.js, shared/schemas/money-fields.ts, server/utils/permissions.js, server/routes/generic.js
- [x] A3: Teach the stock router areas and value — in `stock.js` add an `areaOf(req, input)` step to create and update (404-safe load with `scopeFilter`, 400 `UNKNOWN_AREA`, 400 `LINE_OUTSIDE_AREA`, store `areaId` and `areaName`, remove both on a PUT without `areaId`), a `valueLines(req, lines)` step to finalize (products loaded with `scopeFilter`, cheapest `sources[].price` above 0, 2 decimals, `unpricedLines`, `totalValue`), and pass every returned count through `stripMoneyFields('stockCounts', …)` when `can(req.user, 'editMoney')` is not ok; leave `on-hand` and the other routes as they are — server/routes/stock.js
- [x] A4: Test the server door — extend `server/test/stock-counts.test.js` with the cases listed in Done-when (owner, staff and outsider tokens; areas inserted directly into the test database; products with and without `sources`; collections emptied before each test, adding `stockAreas`) — server/test/stock-counts.test.js
- [x] A5: Write the area rules as plain functions — `shelfOrder(area, products)`, `canSwitchArea(target, countedIds, areas)`, `areaDueState(area, finalCounts, now)` (`never | due | ok`, with the days since the last cover) and `dueAreas(areas, finalCounts, now)`, with their spec — src/app/pages/inventory/components/stock-count/stock-area.util.ts, src/app/pages/inventory/components/stock-count/stock-area.util.spec.ts
- [x] A6: Add the browser's client for areas — `StockAreaService` extends `BaseEntityDataService<StockArea>` (deferred load; `areasSorted_` computed by creation time; `saveArea(area)` creates or updates through the storage adapter; `removeArea(id)`), in the style of `DishSalesMonthDataService` — src/app/pages/inventory/components/stock-count/stock-area.service.ts
- [x] A7: Build the areas dialog — standalone `StockAreasDialogComponent` (`OnPush`, signals, `inject()`; `ModalShellComponent`; `app-custom-select` for the rhythm; the shared confirm modal for delete; the unsaved-changes helper) with add, rename, rhythm, add product (picker of unlisted products), move up and down, remove product and delete area, the empty and error states, and its spec; the dialog works on a copy and writes only on save — src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.ts, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.html, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.scss, src/app/pages/inventory/components/stock-count/stock-areas-dialog/stock-areas-dialog.component.spec.ts
- [x] A8: Put areas on the count page — add `areaId_`, the chip row, the locked-chip reason, the shelf-order filter inside `visibleRows_` (when an area is chosen), `areaId` in the saved input (only when an area is chosen), the area chip set in `applyDraft_`, the reminder line and bell marks from `dueAreas`, the one-time load of final counts for the due state (a failure is logged and shows nothing), the owner-only "ניהול אזורים" button opening the dialog, the value in the close message, and the area and value cells on the past-counts row; extend the spec with the cases listed in Done-when — src/app/pages/inventory/components/stock-count/stock-count.component.ts, src/app/pages/inventory/components/stock-count/stock-count.component.html, src/app/pages/inventory/components/stock-count/stock-count.component.scss, src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
- [x] A9: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A10: Register the new pieces — one line each for `StockAreasDialogComponent`, `StockAreaService` and `stock-area.util.ts` in `docs/brain/component-families.md` and `docs/brain/inventory.md` (append), and a line for the new dialog folder in `src/app/pages/breadcrumbs.md` — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md
- [x] A11: One browser check — write `e2e/ui/863-1.spec.ts` as in the Done-when: sign in with `signInQa`, create one area named «מקרר» with two seeded products by one POST to `/api/v1/data/stockAreas`, open `/inventory/count`, press the «מקרר» chip, assert that exactly the two products are shown, save a screenshot, and delete the area through the same generic route afterwards; run it with `pnpm exec playwright test e2e/ui/863-1.spec.ts` against the slot seeded with `pnpm run seed:qa` — e2e/ui/863-1.spec.ts

## Technical Considerations
- Dependencies: the existing stock router and count page (plans 635–659, 763); `toBase` is not needed again (base amounts are already stored); `scopeFilter`, `stampNew`, `can`, `assertCan`, `stripMoneyFields`, `checkStoredDoc`; `BaseEntityDataService`, `PermissionService`, `KitchenStateService`, `PastCountsService`, `ModalShellComponent`, `UserMsgService`.
- Backend / API: no new route. The two count routes and finalize gain the area check and the value step; areas use the generic data API (`/api/v1/data/stockAreas`); `GET /on-hand` is untouched.
- Auth and validation: `verifyToken`; owner and consultant create, change and delete areas (`OWNER_ONLY_TYPES`), staff read them; any member counts; the count body is checked by `stockCountInputSchema`, the stored count by `checkStoredDoc`; the value is read only by `editMoney` roles on every response of the stock router.
- Security surface: no new write route; a new generic collection covered by the existing limiter and permission checks; area names are free text shown only to members of the same business through Angular text binding. Money on a count is hidden from staff by the stock router, but a staff read of `stockCounts` through the generic data API is not hidden until wave 3's role plan (P-01), the same as products today.
- Data / migration: none — optional fields only; existing counts have no area and no value and show «כל המטבח» without a value; a count closed before this plan stays without a value (no back-fill).
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; folder map updated (`src/app/pages/breadcrumbs.md`; no new file under `server/` or `src/app/core/`); the plan adds a collection, so `server/routes/generic.js` is in scope for the per-type list check in Step 0.

## Out of Scope
- Counting preps and sub-recipes (the audit's fourth gap) — follow-up after the prep par and on-hand entry of R-01 / R-02 exist; the count then needs a line that is a recipe, not a product.
- A reminder that reaches the owner outside the app (email or push) — follow-up; the reminder here shows when the count page is opened. The optional `?area=<id>` link target prepares it.
- Writing stock movements from a closed count, and stock value of the ledger (R-04, plan 861) — this plan stores the value of one count only.
- Theoretical versus counted stock and variance in money (R-08, wave 4) — it will read `totalValue` and `lines[].value` of two counts.
- Value of a count that is not closed (a draft shows no value) and re-pricing a closed count at today's prices.
- Per-day-of-week or per-time rhythms, and a count assigned to a person.
- Hiding money from cooks on every read (P-01) — wave 3's role plan.
- Changing how units are chosen, the voice or text entry, or the below-minimum tab.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 3. Source: audit-R.md R-06. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: an area is a named, ordered list of products kept in its own collection `stockAreas` (not a field on the product), so a product can be in two areas and no product schema or product form changes. Simplest option; the Human can ask for a "shelf" field on the product later.
- behaviour: a full count (no area chosen) counts as having counted every area for the rhythm. The alternative (an area is counted only by an area count) would remind a kitchen that just counted everything.
- behaviour: only the owner and consultant define areas and rhythms; staff see and count them. Follows the existing `OWNER_ONLY_TYPES` pattern.
- behaviour: the value of a line is the base amount times the cheapest supplier price per base unit at the moment of closing (pack-size price overrides are ignored); a product with no price adds to `unpricedLines` and is left out of the total. A count closed earlier gets no value.
- behaviour: the reminder shows on the count page only (and as a bell on the area chip); nothing is sent outside the app. Rhythms are fixed at 7 and 30 days.
- behaviour: an area count may not contain a product outside its area (server 400); the page prevents it by locking the chips, so the refusal is a safety net.
- behaviour: the due state reads the 50 newest counts (`PastCountsService.list`); an area last counted before the 50th newest count shows as `never`. Enough for weekly and monthly rhythms; a busy kitchen with more than 50 counts in a month is not expected.
- Builder evidence (plan 863): `scope-check --drift` → REALITY: clean (Step 0 skipped). Plan 861 is in the base: `finalize` already records adjustments; the value step (`valueLines`) sits before the stored `set`, the ledger code is untouched.
- `pnpm run build:schemas` → exit 0; `vitest run test/stock-counts.test.js` → 24 passed (7 new area/value cases); `ng test --include stock-count/**` → 126 passed; `pnpm run build` → exit 0; `pnpm run lint`, `lint:icons`, `lint:no-native-select`, `breadcrumbs-check`, `plan-ledger-check`, `override-check`, kit manifest check → exit 0.
- `pnpm run test:server` → one run: 2 files failed (`cross-business` needed a `stockAreas` body — added in scope; `venue-videos-location-schema` is unrelated and passed on rerun, environment/load); rerun of cross-business, venue-videos, collections, permissions, stock-counts → 141 passed.
- scope extended: none (all files were in the scope block). The `[ui]` item `e2e/ui/863-1.spec.ts` is written, not run.
- behaviour: the dialog deletes an area on «שמור», not on the delete confirm (it works on a copy and writes only on save) — reverse: call `removeArea` right after the confirm.
- behaviour: in an area the AI-fill and «הזז סופרים למעלה» still pin rows to the top as on the whole sheet; a pinned product outside the area never shows (the sheet lists only the area's products).
- behaviour: a line outside the chosen area (voice or text fill, a newly added product, a product since removed from the area) switches the sheet to «הכל» with the notice `stk_line_outside_area`; the amount is kept and the count is saved as a full count, so it covers every area for the rhythm — reverse: drop `leaveArea_` and filter such lines out instead.
- Review fix rev-1: a rhythm set back to «לפי הצורך» is sent as `cadence: null`; the generic PUT removes the key for `stockAreas` only.
- behaviour: the value cell on the past-counts row is shown to the owner and consultant only and stays empty for a draft — reverse: show nothing for drafts by dropping the cell.
- seen: `src/app/pages/inventory/components/stock-count/stock-count.component.ts` `load()` — a draft whose area failed to load (areas request failed) opens on «הכל»; saving it removes the area from the draft (server rule); acceptable until the retry succeeds.
- Round 2 (fresh builder, hand-off): branch fast-forwarded to `origin/orch/pilot-w3` (plan 862 merged); round-1 work re-applied and its four append-only conflicts kept both sides (`collections.js`, `entities/index.ts`, `dictionary.json`; `docs/brain/inventory.md` regenerated with `node scripts/inventory.mjs`).
- Review fix rev-1 (round 2): the areas dialog records each finished write at once — a deleted id leaves `removedIds_`, a new area keeps the id the server gave it — so «שמור» pressed again after a partly failed save does only what is left (no duplicate area, no second delete); `StockAreaService.removeArea` treats a 404 (area already gone) as deleted. New spec case: "save pressed again after a partly failed save does only what is left".
- Round 2 evidence: `ng test --include stock-count/**` → exit 0, 133 of 133 SUCCESS; `pnpm run build` → exit 0; `pnpm run lint` → exit 0 (0 errors); `pnpm run test:ci` → exit 0, 4917 of 4917 SUCCESS; `pnpm run test:server` → 93 files, 1719 tests passed; kit manifest check → ok; `kit-checks` → ok (6 checks); `node scripts/scope-check.mjs --diff=origin/orch/pilot-w3` → SCOPE: ok; override-check, lint:icons, lint:no-native-select, plan-ledger-check, breadcrumbs-check → ok; log-query → SKIP (no database configured). The `[ui]` item `e2e/ui/863-1.spec.ts` is written, not run.
- Written against `origin/orch/pilot-w2`; 861 (ledger) is not saved yet, so no `Depends-on:` is set. If 861 changes `finalize`, Step 0 reports it and the value step is added after its code, not instead of it.
