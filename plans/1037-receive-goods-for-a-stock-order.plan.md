# Plan 1037 — Receive goods for an order made from stock

Status: done
Track: fix
Depends-on: 1034
Caused-by: 860
Snapshot: 30175289f819776b96cd6bb62586c56d751ab735

## Problem Statement

A chef sends a supplier order from "הזמנה לפי המלאי" (`/inventory/reorder`). When the goods arrive there is no way to
record it: the only button that opens the receiving screen sits inside an event's supplier orders, and an order made
from stock belongs to no event. Three things follow:

- The stock never rises from the delivery; only the next count corrects it.
- The sent order keeps counting as "בהזמנה" for ever, so every later suggestion for those products is too low.
- A business without the events module (the default for a restaurant) cannot reach receiving at all, although the
  screen and the server already accept such an order (`/receiving/:orderId` has only `authGuard`).

The receiving screen also saves a receipt on one press, and a saved receipt cannot be edited or deleted.

Found by the capability audit of 2026-12-30 and by the app guide (`docs/app-guide/reorder.md`, "Good to know").

## Goals & Success Criteria

**Primary:** an order sent from the reorder screen can be received from that same screen, by any business, and the
person is asked once before a receipt is saved.

- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/reorder/reorder.component.spec.ts` passes. New cases: with one stock order in status `sent` the card `[data-testid="reorder-way"]` shows one row with the supplier's name and a link whose `href` ends with `/receiving/<order id>`; an order in status `partially_received` also shows the chip text `receiving_status_partial`; an order of an event (`source` other than `stock`), a `draft`, a `received` and a `cancelled` order show no row; with no such order the card is not in the page; the card shows when the page is in its "covered" empty state and in its "no par" empty state.
- [x] [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/receiving/receiving.page.spec.ts` passes. New cases: for an order with `source: 'stock'` and no event the back link is `/inventory/reorder`, and save and cancel go there; for an order of an event the back link is unchanged; a press on save opens the confirm question with the key `receiving_save_confirm` and, on cancel, sends nothing to the server and stays on the page; on confirm the receipt is sent once.
- [x] [auto] `node scripts/app-guide.mjs --check` → exit 0.
- [x] [auto] `pnpm run build` → exit 0; `pnpm run lint` → exit 0.
- [x] [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [x] [human] `/inventory/reorder` signed in as the owner of a business without the events module · send one supplier card with "העתק" then "סימון כנשלחה" · a card "הזמנות בדרך" appears above the suggestion with that supplier, "נשלחה ב-<today>" and a button "קבלת סחורה".
- [x] [human] The same card · press "קבלת סחורה", fill what arrived, press "שמור קבלה" · a question says the receipt updates the stock and cannot be edited later; "ביטול" keeps the form as it was; confirming shows "הקבלה נשמרה" and returns to "הזמנה לפי המלאי", where the row is gone and the products no longer count as "בהזמנה".
- [x] [human] An event's supplier orders, signed in as the owner of a business with events · open receiving for a sent order and save · the same question appears, and after saving the screen returns to the event as before.

## Execution Mode
- Parallel: no — it changes the same two templates as plan 1034 (tour anchors), so it runs after it
- Concurrent plans: none
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/pages/inventory/components/reorder/reorder.component.ts
src/app/pages/inventory/components/reorder/reorder.component.html
src/app/pages/inventory/components/reorder/reorder.component.scss
src/app/pages/inventory/components/reorder/reorder.component.spec.ts
src/app/pages/receiving/receiving.page.ts
src/app/pages/receiving/receiving.page.spec.ts
public/assets/data/dictionary.json
docs/app-guide/reorder.md
docs/app-guide/receiving.md
public/assets/data/tours.he.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-none: preserves — no server file and no data service changes; the screen reads the orders the business already loads through `PurchaseOrderDataService` and opens a route that already exists.

## Reuse Check

- `.reorder__way-row` — family: engine-classes — rung: 2 — why: spacing and divider of one order row; layout of the one new card, named by sub-task A1 — uses: .c-cluster
- `.reorder__way-name` — family: engine-classes — rung: 2 — why: the supplier name takes the free width and wraps; layout of the one new card, named by sub-task A1 — uses: .c-cluster
- `.reorder__way-meta` — family: engine-classes — rung: 2 — why: spacing between the chip, the date and the button; layout of the one new card, named by sub-task A1 — uses: .c-cluster

## Adopt Check

- none — why: no new capability and no package change

## Defaults

- confirm-destructive-action — exception — why: nothing is deleted or discarded; the plan itself adds the shared confirm question (ConfirmModalService) before a receipt is saved, and its own [human] item checks it
- deleted-product-keeps-recipe-row — exception — why: no product is deleted and no recipe row changes
- one-breakpoint-set — exception — why: the new rows add no @media rule; they wrap through .c-cluster
- modal-centered — exception — why: the question is the shared confirm modal as it is; no popup is built or changed
- modal-scrollable — exception — why: the question is the shared confirm modal as it is; no popup is built or changed
- disabled-explains-why — exception — why: no control is disabled by this plan
- house-keyboard-focus — exception — why: one link is added and the shared confirm modal already owns Escape, Enter and the return of focus
- row-action-icons — exception — why: the row's one action opens another screen; it is not edit, remove or delete
- house-scroll — exception — why: no scrolling block is added
- loader-centered — exception — why: no loader is added; the page keeps its own
- empty-state-on-list — exception — why: the card shows only while it has at least one row, and the page keeps its own empty states
- app-list-container — exception — why: two or three rows inside a card of an existing page, not a list page
- loading-and-error-states — exception — why: no new data request; the page's loader and its two error states already cover the orders

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to record a delivery for the order I sent from the stock screen so that my stock and my next order suggestion are right.
- As a chef, I want to be asked before a receipt is saved so that a slip of the finger does not change my stock for good.

## Functional Requirements

### Must Have (P0)
- [x] The reorder screen lists every order with `source: 'stock'` and status `sent` or `partially_received`, the oldest sent first, each with a link to its receiving screen.
- [x] The list shows in every state of the screen except loading and "orders failed", also when nothing needs ordering.
- [x] From a stock order, the receiving screen's back link, save and cancel return to `/inventory/reorder`.
- [x] Saving a receipt asks first, for every order (stock or event).
- [x] The guide pages of both screens say the truth, and the tours file is rewritten from them.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: recipe-board — הזמנה לפי המלאי (`/inventory/reorder`): one more card of the same kind as the supplier cards, with a `.c-cluster` head (title and note) and rows.
- Page recipe: recipe-form — קבלת סחורה (`/receiving/:orderId`): no frame change; the save button asks through the shared confirm modal.
- Hebrew RTL; logical properties only. The supplier name sits in a `<bdi>`.
- New keys in `public/assets/data/dictionary.json` (appended):
  - `reorder_way_title`: "הזמנות בדרך"
  - `reorder_way_note`: "כשהסחורה מגיעה, רושמים כאן מה התקבל והמלאי מתעדכן."
  - `receiving_save_confirm`: "הקבלה תעדכן את המלאי, ואי אפשר לערוך או למחוק אותה אחר כך. לשמור?"
- Existing keys used as they are: `receiving_open` ("קבלת סחורה"), `purchase_order_sent_at` ("נשלחה ב-{date}"), `receiving_status_partial` ("התקבלה חלקית"), `supplier_unknown`, `receiving_save`.

## Mockups
- none — one more card on the reorder screen, built like its supplier cards: title "הזמנות בדרך", one line of note, and per order a row with the supplier's name, "נשלחה ב-<date>", the chip "התקבלה חלקית" when it applies, and the small button "קבלת סחורה" that the event's supplier orders already use; on the receiving screen only the shared confirm question is added

## Atomic Sub-tasks

- [x] A1: Show the stock orders that are on the way, each with a button that opens its receiving screen — in `reorder.component.ts` add `protected readonly onTheWay_ = computed(...)`: the orders of `this.orders_.allOrders_()` with `source === 'stock'` and status `sent` or `partially_received`, sorted by `sentAt` ascending (an order without `sentAt` last), mapped to `{ id, supplierName, sentText, partly }`; `supplierName` comes from `this.kitchen_.suppliersById_()` (the page's existing kitchen-state injection; inject `KitchenStateService` when the page does not hold it yet) and falls back to the translated `supplier_unknown`; `sentText` is `purchase_order_sent_at` with `{date}` replaced by `sentAtLabel(order.sentAt)` from `src/app/core/utils/purchase-orders.util.ts`, empty when there is no `sentAt`. In `reorder.component.html`, as the first child of the final `@else` block (line 15, before the `stockState_() === 'failed'` block), add `@if (onTheWay_().length) { <article class="c-glass-card c-stack reorder__card" data-testid="reorder-way"> … }` with a `<header class="c-cluster reorder__head">` holding `<h2 class="reorder__name">{{ 'reorder_way_title' | translatePipe }}</h2>` and `<span class="c-note">{{ 'reorder_way_note' | translatePipe }}</span>`, then a `role="list"` block with one `<div class="c-cluster reorder__way-row" role="listitem" data-testid="reorder-way-row">` per order: `<bdi class="reorder__way-name">` with the supplier name, and a `<span class="c-cluster reorder__way-meta">` with the chip `<span class="c-chip c-chip--sm c-chip--green">` (`receiving_status_partial`, only when `partly`), `<span class="c-note">` with `sentText`, and `<a class="c-btn-ghost c-btn-ghost--sm" [routerLink]="['/receiving', row.id]" data-testid="reorder-way-receive">` with the text `receiving_open`. Everybody who can open the page sees it (the server lets every member receive). Add `RouterLink` to the component's imports when missing. In `reorder.component.scss`, inside the existing `@layer components.reorder`, add `.reorder__way-row` (`--cluster-gap: var(--space-1) var(--space-3)`, `justify-content: space-between`, `align-items: center`, `padding-block: var(--space-2)`, `border-block-start: 1px solid var(--border-row)`; the first row has no border), `.reorder__way-name` (`flex: 1 1 8rem`, `font-weight: var(--fw-semibold)`, `overflow-wrap: anywhere`) and `.reorder__way-meta` (`--cluster-gap: var(--space-2)`, `align-items: center`). Append the two `reorder_way_*` keys. Add the spec cases of the first Done-when item — `src/app/pages/inventory/components/reorder/reorder.component.ts`, `reorder.component.html`, `reorder.component.scss`, `reorder.component.spec.ts`, `public/assets/data/dictionary.json`
- [x] A2: Return from receiving to the screen the order came from — in `receiving.page.ts` change `backLink_`: an order with an event keeps `/menu-intelligence/<first event id>`; an order with `source === 'stock'` or with no event id returns `/inventory/reorder`; while the order is not loaded yet it stays `/menu-intelligence` as today. `save()` and `cancel()` already use `backLink_()`. Add the spec cases — `src/app/pages/receiving/receiving.page.ts`, `src/app/pages/receiving/receiving.page.spec.ts`
- [x] A3: Ask once before a receipt is saved, because it cannot be changed afterwards — in `receiving.page.ts` inject `ConfirmModalService` (`src/app/core/services/confirm-modal.service.ts`); in `save()`, after the existing early return (`!order || readOnly_() || !allValid_() || isSaving_()`) and before anything is sent, `if (!(await this.confirmModal_.open('receiving_save_confirm', { saveLabel: 'receiving_save' }))) return`. Cancel leaves every typed value in place. Append the key `receiving_save_confirm`. Add the spec cases — `src/app/pages/receiving/receiving.page.ts`, `src/app/pages/receiving/receiving.page.spec.ts`, `public/assets/data/dictionary.json`
- [x] A4: Make the guide pages of both screens say what the app now does — `docs/app-guide/reorder.md`: add a feature row `"הזמנות בדרך" ("קבלת סחורה") | The sent orders made here that have not fully arrived; the button opens receiving for that order | all | only after data exists`; replace Flow step 4 with "The sent quantities count as "בהזמנה". When the goods arrive, press "קבלת סחורה" on the order under "הזמנות בדרך" (P24)."; delete the "Good to know" line that says an order made here cannot be opened for receiving. `docs/app-guide/receiving.md`: `modules: []`; the opening sentence and Flow step 1 name both ways in (an event's supplier orders, and "הזמנות בדרך" on the reorder screen); the "שמור קבלה" row says it asks first, then records the receipt, adds the goods to stock and returns to the screen the order came from; delete the "Good to know" line about orders made in "הזמנה לפי המלאי". Correct the `on` line number of any tour step whose element moved. Then run `node scripts/app-guide.mjs --write` and `node scripts/app-guide.mjs --check` — `docs/app-guide/reorder.md`, `docs/app-guide/receiving.md`, `public/assets/data/tours.he.json`

## Technical Considerations
- Dependencies: `PurchaseOrderDataService.allOrders_` (already loaded by the page), `KitchenStateService.suppliersById_`, `ConfirmModalService`, `sentAtLabel`.
- New files needed: none.
- Model changes: none.
- Backend / API: none. `POST /api/v1/receiving` already accepts any order in status `sent` or `partially_received` of the business (`server/routes/receiving.js`, `RECEIVABLE`).
- Auth and validation: none new; the route keeps `authGuard`, the server keeps `verifyToken` and the business scope.
- Security surface: none.
- Data / migration: none. Stock orders sent before this plan show in the new card as they are.
- Project checks: the log-query Done-when item; Page recipe lines; new dictionary keys named; hotspots appended only. The guide files and `scripts/app-guide.mjs` reach `main` with the app-guide run (plans 1033 and 1034), which is why this plan depends on 1034.

## Out of Scope
- Cancelling a sent order without receiving it (the receiving screen's "סגור את ההזמנה עם מה שהגיע" already closes an order).
- A list of event orders on the reorder screen; they stay in the event.
- A new tour step for the card (it shows only after data exists).
- Linking a scanned supplier invoice to the order or the receipt.
- Editing or deleting a saved receipt.

## Critical Questions
- none

## Execution Notes
- 2026-12-30, by hand in wt-3. New spec cases failed on the old code (5 failed), all 45 pass now; build ok, lint 0 errors, guide ok, kit-checks and scope ok, no error in the log.
- Tried in the running app (demo-owner, the events modules taken out of the business answer): the card shows on PC and phone, receiving asks once, cancel sends nothing, one receipt is saved, the row leaves the card. An order of an event asks too and returns to its event.
- behaviour: the row layout is kept as the plan says; a shared row piece is designed separately and will replace it.
