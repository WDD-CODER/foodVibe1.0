# Plan 935 — Stock, waste and receiving screens tell the whole truth: no double count, a waste date, each line's credit and value

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-08 (findings F-072, F-069, F-042, F-070, F-039, F-038)

## Problem Statement

Six small gaps on the stock, waste and receiving screens; each one shows the cook or the owner a number or a box that is wrong or missing.

- After a partial delivery the order-by-stock card counts the delivered part twice: it suggests 5.5 ק"ג when 10.5 ק"ג are missing (target 25, on hand 11.5, 3 still to come).
  ([F-072](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-072.md)) Rule R-D21: the delivered part is stock, only the rest stays on order.
- The waste screen has no date box, so "6 eggs broke on the 5th" can only be logged as today. The server already accepts `wastedAt` up to 30 days back.
  ([F-069](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-069.md))
- Receiving shows one credit total, English "kg" / "crate", and "received in full" on a line whose goods were damaged.
  ([F-042](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-042.md))
- After a waste entry is cancelled, the banner "המלאי של מלפפונים עכשיו: 4.5 ק"ג" stays although the stock is back to 5.
  ([F-070](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-070.md))
- "ספירות קודמות" shows one total per count and the order-by-stock cards show no price per line; the values exist in the saved records.
  ([F-039](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-039.md))
- The "במלאי" typed on the target page (tab "הכנות") is not saved, so the daily prep sheet still says "להכין 8"; the grey hint in the empty box equals the target and reads like a count of 8.
  ([F-038](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-038.md))

Code today: `onOrderOf` in `src/app/core/utils/reorder-suggestions.util.ts` sums the full `buyQty` of every sent or partly received order; `WasteComponent.save` sends no `wastedAt` and `cancel` removes the row without touching `stockLine_`;
`ReceivingPage` prints `row.unit` as the stored key, shows `receiving_received_full` for every row with nothing remaining, and only one `creditDue_`; the past-counts list of `stock-count.component.html` blocks a finished row;
the order card line in `reorder.component.html` has no money; the typed on-hand of the prep tab lives in a signal of `par-levels.component.ts` only; `daily-prep.page.html` uses `[placeholder]="line.par"`.

## Goals & Success Criteria

Goal: a part-delivered order is counted once, a waste entry can carry its real day, each receiving line shows its own credit and a Hebrew unit, a cancelled waste entry updates the banner, a finished count and an order card show each line's money, and the target page says its on-hand box is only a calculator.

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/reorder-suggestions.util.spec.ts --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. It reproduces F-072: chicken breast target 25 ק"ג, on hand 11.5, a sent order of 8 ק"ג with 5 received (3 left) reads "בהזמנה: 3 ק"ג" and suggests 10.5 ק"ג (₪378.00 at ₪36.00 a ק"ג), not 5.5; the same order not yet received still suggests 10 (on hand 7, on order 8); a closed order counts as 0 on order (13.5 suggested); a failed read of the receipts shows the existing orders-failed state with its retry button, not a wrong number; each line of a card shows its own price to an owner (ex. 2 ארגז עגבניות ₪160.00, 13 ק"ג תפוחי אדמה ₪65.00) and none to staff (RS-D10-04, -05; RS-D11-05, -06; RS-D06-23 to -27, -29).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/waste/waste.service.spec.ts --include=src/app/pages/inventory/components/waste/waste.component.spec.ts` passes. It reproduces F-069 and F-070: with the date box on the 5th (today the 10th) saving 6 `ביצים L` sends `wastedAt` of the 5th at noon Israel time and the entry is not under "היום"; with the date box on today no `wastedAt` is sent; a date older than 30 days or in the future cannot be picked; saving 0.5 ק"ג cucumbers reads "המלאי של מלפפונים עכשיו: 4.5 ק"ג" and, after the cancel is confirmed and the stock read answers 5, the banner reads 5 ק"ג (RS-D09-22).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/receiving/receiving.page.spec.ts` passes. It reproduces F-042: a line of cucumbers 3 ק"ג received, 1 rejected at ₪6.00 a ק"ג shows its own "זיכוי: ₪6.00"; basil ordered 0.5 received 0.3 with "close the order" at ₪80.00 a ק"ג shows "זיכוי: ₪16.00" and the form total stays ₪22.00; units read "ק"ג" and not "kg"; after the closing receipt the cucumber line reads "התקבל, חלק נפסל" and not "התקבל במלואו" (RS-D07-01, -02, -04). A cook sees no credit.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts --include=src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts --include=src/app/pages/daily-prep/daily-prep.page.spec.ts` passes. It reproduces F-039 and F-038: a click on a finished count row opens its lines, each with its value to an owner (בשר טחון ₪720.00, ביצים ₪180.00, עגבניות ₪64.00, total ₪3,241.00) and without any value for staff; a draft row still opens the sheet; the prep tab's on-hand box carries the note "לחישוב בלבד — לא נשמר"; the empty on-hand box on the daily prep sheet no longer shows the target (8) as its grey hint (RS-D06-05 to -07, -19, -20).
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] `/inventory/waste` · pick a product, an amount, a reason, set the date box to a day 5 days back, press save · the entry appears in the 30-day report and not under "היום"; a date older than 30 days cannot be picked.
- [human] `/receiving/<order id>` of a sent order · type received and rejected on one line, tick "סגור את ההזמנה", save, open the page again · each line shows its own credit, units read in Hebrew, and the damaged line does not say "התקבל במלואו".
- [human] `/inventory/count` tab "ספירות קודמות" · click a finished count · its lines open, each with its value (owner), nothing opens a sheet.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (`/inventory/reorder` with the receipts read failing).
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the on-hand box of the prep tab on `/inventory/par`).
- [human] `/inventory/reorder` · after a partial receipt of an order · the line reads the still-expected amount under "בהזמנה" and each line shows its price.

Proved later by (Phase 3, run by the loop, not the builder): the kept scripts rs-d10 (F-072; truth rows RS-D10-04, RS-D10-05), rs-d11 (RS-D11-05, RS-D11-06), rs-d07 (F-042; RS-D07-01, RS-D07-02, RS-D07-04), ct-d08 (catering order cards) and rs-d06 (F-038, F-039; RS-D06-05 to RS-D06-07, RS-D06-19, RS-D06-20, RS-D06-23 to RS-D06-27, RS-D06-29). New check row F-069: Waste page > pick "ביצים L", amount 6, reason "נפל או נשפך", date box 5 days back > save > open the 30-day report → expected the entry "ביצים L ₪7.20" is in the report and not under "היום". New check row F-070: Waste page as cook > log מלפפונים 0.5 ק"ג reason "אחר" > cancel the entry and confirm "אשר" → expected the line reads "המלאי של מלפפונים עכשיו: 5 ק"ג" and no line says 4.5. New check row F-039: Stock count > "ספירות קודמות" > click the finished count → expected the lines בשר טחון ₪720.00, ביצים ₪180.00, עגבניות ₪64.00 and the total ₪3,241.00.

## Execution Mode
- Parallel: no — the receiving page is also changed by plan 923 (dates) and the order-by-stock card by the older draft plan 860.
- Concurrent plans: none.
- Isolated DB: no
- No stored-data change (not a hold): the waste entry already has `wastedAt`; the server already validates it (30 days back, one day ahead); receipts, counts and orders are only read. The partial-delivery fix is a code-only change that reads the saved receipts; it needs no migration.
- No server file changes, so there is no server test item; the specs above run in the browser test runner.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/reorder-suggestions.util.ts
src/app/core/utils/reorder-suggestions.util.spec.ts
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/inventory/components/waste/waste.service.ts
src/app/pages/inventory/components/waste/waste.service.spec.ts
src/app/pages/inventory/components/waste/waste.component.ts
src/app/pages/inventory/components/waste/waste.component.html
src/app/pages/inventory/components/waste/waste.component.spec.ts
src/app/pages/receiving/receiving.page.ts
src/app/pages/receiving/receiving.page.html
src/app/pages/receiving/receiving.page.spec.ts
src/app/pages/inventory/components/stock-count/stock-count.component.ts
src/app/pages/inventory/components/stock-count/stock-count.component.html
src/app/pages/inventory/components/stock-count/stock-count.component.scss
src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts
src/app/pages/inventory/components/par-levels/par-levels.component.html
src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts
src/app/pages/daily-prep/daily-prep.page.html
src/app/pages/daily-prep/daily-prep.page.spec.ts
src/app/pages/inventory/components/stock-variance/stock-variance.component.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-6: preserves — the scope matches the pattern of AI files only by file names such as `daily-prep`; no AI call is added or changed and this plan makes no AI request.
- INV-none: preserves — no server, schema, route, data-service or taxonomy file is in scope; the plan reads the saved receipts through the existing `ReceivingService` and sends the existing `wastedAt` field.

## Reuse Check

- new classes in `stock-count.component.scss` (read-only lines list under a finished count row, no shared family fits a nested list inside a `.c-list-row`): `.stock-count__past-lines`, `.stock-count__past-line`, `.stock-count__past-line--total` (tokens only, logical properties).
- every other change extends an existing file; the date box reuses `DateFieldComponent`, the units reuse `unitLabel`, the money reuses `formatMoney`, and the remaining quantity reuses `remainingByLine` and `receivingUnitOf` from `@schemas/receiving/receiving-input.schema`.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- loading-and-error-states — applies — how: a failed read of the goods receipts sets the existing `orders-failed` state of the order-by-stock page (its message and retry button), so the page never shows a suggestion built on a wrong on-order number.
- hints-in-tooltips — applies — how: the note on the prep tab's on-hand box and the date box's "up to 30 days back" are short hints on the field through the house tooltip, not a paragraph in the layout.
- empty-state-on-list — exception — why: a finished count always has at least one line; the new lines list has no empty case
- confirm-destructive-action — exception — why: this plan adds no delete or discard; the existing cancel question of the waste screen is unchanged
- unit-dropdown-add — exception — why: the waste unit dropdown and receiving units are unchanged; only labels are translated
- ai-knows-now — exception — why: this plan makes no AI request
- unsaved-changes-on-leave — exception — why: the new date box is part of an entry saved at once, not an edit form
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: no button becomes disabled; the finished count row stops being blocked
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: the hints use the existing tooltip directive unchanged
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a restaurant owner, I want the order-by-stock card to count a half-delivered order once, so that I do not end the week 5 kg short.
- As a kitchen manager, I want to log yesterday's waste with yesterday's date, so that the report matches what happened.
- As an owner receiving goods, I want each line's own credit and units in Hebrew, so that I can read what the supplier owes me.
- As an owner, I want to open a finished count and an order card and see each line's value, so that I know where the total comes from.
- As a cook, I want the target page to say its on-hand box is a calculator, so that I do not think I saved a count.

## Functional Requirements

### Must Have (P0)
- [ ] `onOrderOf` counts, for a `sent` order, the full `buyQty`, and for a `partially_received` order only the share still expected: `buyQty × remaining ÷ ordered count`, per line, from `remainingByLine(order.lines, receipts)`. A `received` or `cancelled` order counts 0, as today.
- [ ] The order-by-stock page reads the receipts of every `partially_received` order once per load through `ReceivingService.loadReceipts`; when any read fails the page shows its `orders-failed` state.
- [ ] The waste form has a date box (default today, not after today, not more than 30 days back). Today sends no `wastedAt`; another day sends noon Israel time of that day (`jerusalemEpoch(date, '12:00')`).
- [ ] After a cancel is confirmed the banner of a product entry is read again through the same on-hand call as after a save; the banner of another product is cleared.
- [ ] The receiving page prints units through `unitLabel`, shows each row's credit to a money role, and says "התקבל, חלק נפסל" instead of "התקבל במלואו" when an earlier receipt rejected goods on that line.
- [ ] A finished count row opens its lines (product, quantity, and for an owner the value); a draft row opens the sheet as today.
- [ ] The order-by-stock card line shows its price (`item.cost`) to a money role.
- [ ] The prep tab's on-hand box has the note "לחישוב בלבד — לא נשמר" and the daily prep sheet's empty box no longer shows the target as its hint.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no page frame, header or list structure changes; one box, a few labels and one expandable row are added inside existing screens.
- New keys in `public/assets/data/dictionary.json` (append): `waste_date`: "תאריך"; `waste_date_hint`: "עד 30 ימים אחורה"; `receiving_line_credit`: "זיכוי"; `receiving_received_with_rejects`: "התקבל, חלק נפסל"; `stk_past_open_lines`: "הצגת שורות הספירה"; `par_prep_on_hand_note`: "לחישוב בלבד — לא נשמר. את המלאי של היום מזינים בדף ההכנות".
- Logical CSS only for the lines list of a count (`padding-inline`, `margin-block`).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Count a part-delivered order only for what is still on its way — the on-order sum takes an optional map of remaining amounts per order line and scales each line's quantity by remaining ÷ ordered; `buildReorderSuggestions` passes it through; spec with 25 / 11.5 / 8 sent / 5 received → 3 on order, 10.5 to order — `src/app/core/utils/reorder-suggestions.util.ts`, `src/app/core/utils/reorder-suggestions.util.spec.ts`
- [x] A2: Read what has already arrived before the order-by-stock page suggests anything — on load fetch the receipts of each partly received order (`ReceivingService.loadReceipts`), build the remaining map with `remainingByLine`, pass it to the suggestions; a failed read sets the existing orders-failed state — `src/app/pages/inventory/components/reorder/reorder.component.ts`
- [x] A3: Show each order line's price on the order-by-stock cards — a money-role-only price (`item.cost`, `formatMoney`) after the quantity box; none for staff or a line with no price — `src/app/pages/inventory/components/reorder/reorder.component.html`, `src/app/pages/inventory/components/reorder/reorder.component.spec.ts`
- [x] A4: Let the waste screen record the day the waste really happened — a date box (`DateFieldComponent`, today by default, 30 days back at most), a helper that turns a past day into noon Israel time and today into no value, sent as `wastedAt`; the saved entry lands in the right period — `src/app/pages/inventory/components/waste/waste.service.ts`, `src/app/pages/inventory/components/waste/waste.service.spec.ts`, `src/app/pages/inventory/components/waste/waste.component.ts`, `src/app/pages/inventory/components/waste/waste.component.html`
- [x] A5: Make the waste stock banner follow a cancelled entry — after the confirmed cancel of a product entry read the on-hand again and rewrite the banner; clear it for any other entry; spec with 4.5 then 5 — `src/app/pages/inventory/components/waste/waste.component.ts`, `src/app/pages/inventory/components/waste/waste.component.spec.ts`
- [x] A6: Show each receiving line's own credit and its unit in Hebrew — `unitLabel` on every unit text, a per-row credit (rejected × expected price, plus the missing part when the order is closed) next to the row and per line of each earlier receipt, money roles only — `src/app/pages/receiving/receiving.page.ts`, `src/app/pages/receiving/receiving.page.html`
- [x] A7: Stop saying "received in full" on a line whose goods were damaged — a done row with a rejected amount in any earlier receipt reads the new text — `src/app/pages/receiving/receiving.page.ts`, `src/app/pages/receiving/receiving.page.html`, `src/app/pages/receiving/receiving.page.spec.ts`
- [x] A8: Let the owner open a finished count to see each line's value — a click on a final row toggles a list of its lines (name, quantity, value for an owner); a draft row keeps opening the sheet; remove the blocking tooltip for final rows — `src/app/pages/inventory/components/stock-count/stock-count.component.ts`, `src/app/pages/inventory/components/stock-count/stock-count.component.html`, `src/app/pages/inventory/components/stock-count/stock-count.component.scss`, `src/app/pages/inventory/components/stock-count/stock-count.component.spec.ts`
- [x] A9: Say that the target page's prep on-hand box is only a calculator — a tooltip note on the box and a hint at the tab; the daily prep sheet's empty box stops showing the target as its grey hint — `src/app/pages/inventory/components/par-levels/par-levels.component.html`, `src/app/pages/inventory/components/par-levels/par-levels.component.spec.ts`, `src/app/pages/daily-prep/daily-prep.page.html`, `src/app/pages/daily-prep/daily-prep.page.spec.ts`
- [x] A10: Add the new Hebrew words — the six keys of UI/UX Notes — `public/assets/data/dictionary.json`

## Technical Considerations
- Dependencies: `remainingByLine`, `receivingUnitOf` (`@schemas/receiving/receiving-input.schema`), `ReceivingService`, `jerusalemEpoch` and `israelDayOf` (already imported by `waste.service.ts`), `DateFieldComponent`, `unitLabel`, `formatMoney`.
- New files needed: none.
- Model changes: none.
- Backend / API: none. `GET /api/v1/receiving/orders/:orderId` and `POST /api/v1/waste` are used as they are.
- Auth and validation: money is shown only to a money role (`editMoney`), as on the existing screens; the server already strips money for staff.
- Security surface: none.
- Data / migration: none (see Execution Mode).
- Project checks: reuse (none new), dictionary keys named, log-query item, no server test.

## Out of Scope
- Giving the waste screen the diary's own reasons ("נשברו", "נשפך", "טעות"): the fixed list plus "אחר" and the note stays (the finding calls it drift).
- A saved on-hand for preparations (the recipe record holds only `par`).
- Storing a credit per line on the receipt, the receiving page's missing entry point and its jump to the dashboard after saving.
- The date shown on the receipt header and "נספר ב־" wording on the par page.
- Saving the merged shopping list as an order (plan 940).

## Critical Questions
- Q: How is a half-delivered order counted on the order-by-stock card? A: decided by Planner (recommended): only the part still to come (R-D21), read from the saved receipts in the browser; no stored field is added.
- Q: F-038 — save the typed on-hand or label it? A: decided by Planner (recommended): label it as a calculator. Saving needs a new stored field on the recipe or a new sheet link; the label removes the false promise at no data cost.
- Q: Should the waste date box allow any day? A: decided by Planner (recommended): up to 30 days back and not after today, matching the server's limits, so the server never refuses a picked day.
- Q: Does a finished count open a sheet? A: decided by Planner (recommended): no, it opens a read-only list of its lines; finished counts stay locked.

## Execution Notes
- behaviour: a half-delivered order counts only its remaining share as on order; a failed receipts read shows the page's error state with retry rather than the old double count.
- behaviour: F-038 is solved by a label, not by saving the typed on-hand; the daily prep sheet keeps its own saved on-hand box.
- behaviour: the waste date box defaults to today and sends nothing for today, so the server keeps stamping the real time.
- behaviour: a backdated waste entry is stamped at noon Israel time of the chosen day.
- behaviour: the waste reasons list is unchanged (the finding calls it drift).
- behaviour: a per-line credit is computed in the browser from the stored expected price; the receipt record is unchanged.
- behaviour: a click on a finished count opens a read-only list of its lines instead of doing nothing.
- size: 6 findings, 21 scope lines (8 source files, 1 stylesheet, 8 specs, dictionary); no new file. If the run gets heavy, split it by screen: A1–A3 (order card), A4–A5 (waste), A6–A7 (receiving), A8–A9 (counts and target page).
- open plans sharing files: draft plan 923 also changes `src/app/pages/receiving/receiving.page.ts` and its spec (dates); draft plan 917 changes the supplier-orders window only (no shared file with this plan); draft plan 940 changes `src/app/core/utils/stock-offset.util.ts` and the merged list, not the order-by-stock card.
- behaviour: waste date box range is today back to 29 days earlier (the 30 days the report shows), so the server never refuses a picked day — reverse: widen wasteDateBounds in waste.service.ts.
- behaviour: the waste date stays on the chosen day after a save (only item, amount and note reset) — reverse: reset date_ in save().
- behaviour: receiving page money (expected, paid, credit) now prints with formatMoney (₪) instead of a bare number.
- behaviour: a finished count row also opens by keyboard (Enter); its chip tooltip stays.
- evidence: pnpm run build -> exit 0; pnpm run lint -> exit 0 (0 errors); focused ng test: reorder+util 31 pass, waste 27 pass, receiving 13 pass, stock-count+par+daily-prep+stock-variance pass; kit-manifest-check ok; override/ledger/breadcrumbs/log-query ok.
