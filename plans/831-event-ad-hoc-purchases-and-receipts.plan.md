# Plan 831 — Ad-hoc purchases and receipts on an event

Status: draft
Depends-on: none
Snapshot: cfce062a

## Problem Statement

A private chef often buys for an event outside the planned suppliers: a quick trip to a market, a bakery, a hardware store. Today the event's closing dialog has one row per planned supplier (taken from the frozen plan), a single "actual extra costs" number, and up to 10 photos on each supplier row. A purchase from a place that was never planned has nowhere to go: the chef either invents a fake supplier row or lumps the amount into the extra-costs number and loses the receipt. The actual profit of the event is then wrong, and so are the dashboard figures built from it.

This plan adds a "קניות נוספות" (additional purchases) section to the closing dialog. Each purchase has a store name, an optional place, an amount, an optional note and up to 10 receipt photos. Purchases are added, edited and removed (with undo) while the event is open, count toward the actual cost and actual profit of the event, and also reach the dashboard stats and the business report, so profit is not overstated.

Facts found in the code (`origin/orch/pilot-1b`): the closing is stored as `closing` on the event and written only through `PUT /api/v1/events/:id/closing` (`server/routes/events.js`), which classifies a change with `diffClosing` (`server/utils/closing-rules.js`) as money (owner, `editMoney`) or arrival (staff, `markArrival`) and validates the merged event against `menuEventSchema` with `validMerged`. `mergeClosing`, `syncClosingPlanned`, `finishPatch`, `arrivalOnly` and the reopen route all copy or spread the closing, so a new `purchases` array inside it survives plan refresh, finish, reopen and a stale staff tick without route changes. `computeClosingResult` (`src/app/core/engine/event-closing.ts`) builds actual costs from the supplier rows and `actualExtraCosts`; the dashboard (`server/services/business-stats.js`, `eventsPipeline`) and the report (`server/services/business-report.js`, `computeMetrics`) repeat that sum and must learn about purchases too. The closing dialog already lets the owner add a row for a kitchen supplier or "no supplier" (`addSupplier`); that stays, because a supplier row also carries the planned amount.

What in the audit entry (E-04) is outdated: "the server refuses to close without a snapshot" is partly wrong because `POST /:id/finish` stores and freezes a snapshot on the fly, and the closing dialog already offers "רענן תכנון" for an event with no plan. This plan does not change that rule: purchases are added in the dialog, which exists once the event has a plan. Linking invoice records to an event is left as a follow-up (see Out of Scope).

## Goals & Success Criteria

**Primary:** the owner adds a purchase (store, amount, optional place, note and receipt photos) to an event's closing, sees it in the actual cost and profit at once, and the dashboard and report count it.

- [auto] `pnpm run test:server` → exit 0, and every test in `server/test/events-closing-purchases.test.js` passes (owner stores purchases and reads them back; staff cannot change them; a negative amount, a non-Cloudinary photo, 11 photos, a duplicate id and 101 purchases are refused; purchases survive a staff tick on an older copy, a plan refresh, finish and reopen; the dashboard cost and the report cost include them).
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/engine/event-closing.spec.ts` and `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts`.
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint:icons` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/831-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of an event the spec moved to the stage "ביצוע" with a plan, open the closing dialog, press "הוסף קנייה", type "שוק הכרמל" in "חנות" and `250` in "סכום", press "הוסף" → the row "שוק הכרמל" shows in the "קניות נוספות" section and the footer text "סה״כ קניות נוספות" shows "250".
- [human] On the demo data: open an event in "ביצוע", add two purchases with a receipt photo each, compare "רווח בפועל" before and after (it drops by the total), reload and check both purchases and photos are still there, remove one and press the undo in the message that appears.
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (here: type a purchase amount in the closing dialog and watch "רווח בפועל" in the footer change before anything else)
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (here: the disabled "הוסף" button of the purchase form while the store is empty)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: "הוסף" in the purchase form while the store or amount is empty)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the closing dialog and its new purchase controls)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (here: the remove button of a purchase row is the trash icon)
- [human] Look and fit on a phone width (360px): the purchases section reads right to left, the amount stays left-to-right, nothing scrolls sideways, the camera button is reachable by thumb, and each hint shows as a tooltip, not as text on the dialog.

## Execution Mode
- Parallel: yes — shares only the append-only dictionary and the event schema file with sibling 1b plans, listed under Technical Considerations.
- Concurrent plans: sibling 1b plans 827–833 (their edits to the schema file and the dictionary are additive)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
shared/schemas/money-fields.ts
src/app/core/models/menu-event.model.ts
src/app/core/engine/event-closing.ts
src/app/core/engine/event-closing.spec.ts
server/utils/closing-rules.js
server/services/business-stats.js
server/services/business-report.js
server/test/events-closing-purchases.test.js
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.html
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.scss
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts
public/assets/data/dictionary.json
e2e/ui/831-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — a purchase amount is a money field (`closing.purchases[].amount` is added to `MONEY_FIELDS`), so only a caller who may `editMoney` (the owner) can write it; the closing route is untouched and still decides per caller; staff never change purchases.
- INV-2: preserves — the two stats pipelines only add one more term to a sum inside the scope they already filter by business; no query gains or loses its `businessId` filter.
- INV-4: preserves — `purchases` is added to the shared Zod `closingSchema` in `menu-event.schema.ts`, so the server validates every purchase on write like every other closing field.

## Reuse Check

- New local classes in the closing dialog's stylesheet (no `.c-*` class): `.purchases`, `.purchases-head`, `.purchases-total`, `.purchase-row`, `.purchase-store`, `.purchase-place`, `.purchase-form`, `.purchase-form-actions`, `.no-receipt`. They are layout of one section inside this dialog; no family covers a purchase row with a photo strip.
- none — this plan creates no new component, util, pipe, service or `.c-*` class. The purchases section lives inside the existing closing dialog and reuses its photo upload (`CloudinaryService`, `downscaleImage`), its save chain (`commit`), the undo message (`UserMsgService.onLineRemoved`), `appNumberBox`, `appDisabledWhy`, `appTooltip` and the dialog's photo styles.

## Adopt Check

- none — why: no npm package is added; money is plain numbers, ids use `crypto.randomUUID()`.

## Defaults

- confirm-destructive-action — exception — why: removing a purchase is undone at once by the message "הקנייה הוסרה" with an undo, the same pattern the dialog already uses for a removed photo.
- hints-in-tooltips — applies — how: every explanation in the purchases section (why "הוסף" is disabled, what the camera button does) is an `[appTooltip]` or `[appDisabledWhy]` on the control, never text on the modal and never a browser `title`.
- disabled-explains-why — applies — how: the "הוסף" button stays disabled until a store and an amount are typed, and uses `[appDisabledWhy]` with the key `closing_purchase_needs_store_amount`; when the event is finished every purchase control uses `why_menu_event_finished`.
- row-action-icons — applies — how: removing a purchase is the `trash-2` icon button (`c-icon-btn`, danger tone) in its row, with `aria-label` and `[appTooltip]`, not a text button.
- live-summary — applies — how: the footer's costs and profit are `computed()` over `closing_()`, which already reads the draft first, and `computeClosingResult` now includes the typed purchases; the purchases total updates as each purchase is added, before the server answers.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive handles tap dismissal; no hint of its own is added.
- house-tooltip — applies — how: every hover hint on the new controls uses `[appTooltip]` (the family `tooltip`).
- house-keyboard-focus — applies — how: new controls are real `<button>`, `<input>` and `<label>` elements that take the global focus ring; no custom focus style.
- one-breakpoint-set — applies — how: the new styles use the project's `$break-*` breakpoints only, like the rest of the dialog's stylesheet.
- unsaved-changes-on-leave — exception — why: the closing dialog saves each change at once through its save chain; the inline add form holds nothing worth keeping (cancel discards it) and there is no route to leave.
- loading-and-error-states — exception — why: the dialog reads events already loaded in `MenuEventDataService`; a failed save is shown by the pipeline's existing error message and the row falls back to the stored value, and photo failures use `closing_photo_failed`.
- app-list-container — exception — why: the purchases are rows inside a dialog, not a list page; they follow the supplier rows of the same dialog.
- modal-centered — applies — how: the section lives inside the existing `app-modal-shell` of the closing dialog; the plan adds no new popup.
- modal-scrollable — applies — how: the purchases section sits inside the dialog's existing `.closing-body` scroll area, so the card keeps its `--modal-max-block` limit and the body scrolls.
- empty-state-on-list — exception — why: the purchases section is part of a dialog, not a list page; its empty state is one line of text, "אין קניות נוספות".

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `closingSchema` in `menu-event.schema.ts`, `diffClosing` / `mergeClosing` / `arrivalOnly` in `closing-rules.js`, `computeClosingResult` and `initClosing` in `event-closing.ts`, `commit` / `updateRow` / `addPhotos` / `removePhoto` in the closing dialog, `supplierCosts` in `business-stats.js`, `supplierRows` in `business-report.js`, `MONEY_FIELDS.menuEvents`.

## User Stories
- As a chef, I want to add a purchase from a shop that was not on my supplier list, with its amount and a photo of the receipt, so that the real cost of the event is complete.
- As a chef, I want the event's actual profit to drop by what I really spent at the market so that I see the true result of the event.
- As a chef, I want to keep the receipt photos next to each purchase so that I can hand them to my accountant later.
- As an owner, I want my cooks not to change purchase amounts so that the books stay under my control.

## Functional Requirements

### Must Have (P0)
- [ ] The closing of an event can hold a list of purchases: store (required, up to 80 characters), place (optional, up to 80), amount (required, 0 or more), note (optional, up to 200) and up to 10 receipt photos (Cloudinary URLs only), at most 100 purchases per event.
- [ ] The owner adds, edits and removes purchases in the closing dialog; a removal can be undone from the message that appears.
- [ ] Purchases count in the actual costs, the actual profit, the profit difference and the pricing accuracy of the closing result.
- [ ] The dashboard accuracy figure and the business report accuracy figure include purchases in their cost sum.
- [ ] Only a caller who may change money can change purchases; staff never see the section; nothing is editable on a finished event.
- [ ] A purchase survives a plan refresh, finish, reopen and a staff tick made on an older copy of the closing.

### Should Have (P1)
- [ ] The purchases section shows its own total ("סה״כ קניות נוספות").
- [ ] A purchase row with no photo shows a quiet "אין קבלה" mark so the chef sees which receipts are missing.

### Nice to Have (P2)
- [ ] none — reading a receipt photo with AI to prefill store and amount, and linking an invoice record to an event, are follow-ups (see Out of Scope).

## UI/UX Notes
- Page recipe: none — a change inside an existing popup (the closing dialog, built on `app-modal-shell`); no page is added or reframed.
- The "קניות נוספות" section sits in the dialog's scroll area after the supplier rows and the "הוסף ספק" control and before the totals; it is shown only to a caller who may change money (the same condition as the amounts) and is hidden for staff.
- Header line: the title and the section total (LTR number). Empty: the line "אין קניות נוספות". "הוסף קנייה" is a ghost button with the `plus` icon; pressing it opens one inline form row (store, amount, optional place and note) with "הוסף" and "ביטול"; "הוסף" is disabled with the reason until a store and a valid amount are typed; "ביטול" closes the form and keeps nothing.
- A purchase row: store (and place under it, smaller), amount in a number box (`dir="ltr"`), note, the photo strip (thumbnails opening in a new tab, the camera add button, a remove-photo x on each thumbnail) reusing the dialog's `.photo`, `.photo-add` and `.photo-remove` styles, and the `trash-2` icon button. Store, place, note and amount are edited in place and saved on change (`(change)`), like the supplier amounts.
- On a phone the row stacks: name and amount first, then the note, then the photos.
- A photo upload failure shows the existing message `closing_photo_failed`.
- Hebrew RTL; logical CSS properties only; no `.c-*` class is added.
- Dictionary keys to add to `public/assets/data/dictionary.json` (next to `closing_add_supplier`): `closing_purchases` "קניות נוספות", `closing_add_purchase` "הוסף קנייה", `closing_purchase_store` "חנות", `closing_purchase_place` "מקום", `closing_purchase_amount` "סכום", `closing_purchase_note` "הערה", `closing_purchase_add` "הוסף", `closing_purchase_cancel` "ביטול", `closing_purchase_remove` "הסר קנייה", `closing_purchase_removed` "הקנייה הוסרה", `closing_purchases_total` "סה״כ קניות נוספות", `closing_purchases_empty` "אין קניות נוספות", `closing_purchase_no_receipt` "אין קבלה", `closing_purchase_needs_store_amount` "הקלידו שם חנות וסכום". (Before adding, check that none of these keys exists already; the builder reuses an existing key with the same Hebrew text instead of duplicating it, e.g. `cancel`.)

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: An event's closing can store additional purchases — in `closingSchema` (`menu-event.schema.ts`) add `purchases: z.array(z.strictObject({ _id: z.string().min(1).max(64), store: z.string().trim().min(1).max(80), place: z.string().trim().max(80).optional(), amount: z.number().min(0), note: z.string().trim().max(200).optional(), photos: z.array(z.string().url().max(500).startsWith('https://res.cloudinary.com/')).max(10) })).max(100).optional()` with a one-line comment "Plan 831: ad-hoc purchases outside the planned suppliers". Add `closing.purchases[].amount` to `MONEY_FIELDS.menuEvents` in `money-fields.ts`. In `menu-event.model.ts` add `export interface ClosingPurchase { _id: string; store: string; place?: string; amount: number; note?: string; photos: string[] }` and `purchases?: ClosingPurchase[]` on `EventClosing` (read the model's existing comments for the plan-note style). — `shared/schemas/entities/menu-event.schema.ts`, `shared/schemas/money-fields.ts`, `src/app/core/models/menu-event.model.ts`
- [x] A2: The server treats a purchase change as a money change — in `diffClosing` (`closing-rules.js`) add: a duplicate purchase `_id` in the incoming closing returns `{ ok: false, error: 'DUPLICATE_PURCHASE' }`; if `JSON.stringify(incoming.purchases ?? [])` differs from `JSON.stringify(stored.purchases ?? [])` then `money = true` (a photo change on a purchase is money too, so staff cannot touch purchases at all). Do not change `mergeClosing`, `arrivalOnly`, `syncClosingPlanned`, `finishPatch` or the routes (they already keep unknown closing fields: `arrivalOnly` spreads `stored`, the others spread the closing); the new test proves it. Update the JSDoc of `diffClosing` ("money: … or a purchase added, changed or removed"). — `server/utils/closing-rules.js`
- [x] A3: The dashboard and the report count purchases as costs — in `business-stats.js` (`eventsPipeline`, the `accuracy` stage) add a `purchaseCosts` expression next to `supplierCosts` (`$reduce` over `orZero('$closing.purchases', [])` summing `orZero('$$this.amount')`) and add it to the `costs` sum. In `business-report.js` add `const purchaseRows = e => (Array.isArray(e.closing?.purchases) ? e.closing.purchases : [])`, add `sum(purchaseRows(e), r => r.amount ?? 0)` to `costs` in `computeMetrics`, and add `'closing.purchases.amount': 1` to `PROJECTION`. Scope filters stay exactly as they are. — `server/services/business-stats.js`, `server/services/business-report.js`
- [x] A4: The server test proves the rules — write `server/test/events-closing-purchases.test.js` in the style of the existing closing server test (same `seed`, `snapshot`, `put`, `as`, `OWNER`, `STAFF` helpers; copy the small ones, do not import from another test). Cases: the owner PUTs a closing with two purchases and a GET of the event returns them unchanged; the owner edits one amount and removes another; staff PUT adding a purchase → 403 and nothing stored; a staff tick on an older copy without `purchases` keeps the stored purchases (the arrival-only path); refused with 400: negative amount, empty store, a photo not on Cloudinary, 11 photos on one purchase, two purchases with the same `_id` (`DUPLICATE_PURCHASE`), 101 purchases; `refresh-plan` keeps purchases; `finish` then `reopen` keeps them; a finished event is locked (409). Then build the stats pipeline for an owner business with one finished event (planned 5000, actual 5000, purchases 1000) and assert the accuracy cost includes the 1000 (call the exported builder or hit the stats route the way the existing business stats server test does — read that file first), and `computeMetrics` from `business-report.js` for the same event. — `server/test/events-closing-purchases.test.js`
- [x] A5: The closing figures include purchases — in `event-closing.ts` add `purchasesTotal: number` to `ClosingResult`; in `computeClosingResult` compute `purchasesTotal = (closing.purchases ?? []).reduce((sum, p) => sum + p.amount, 0)` and add it to `actualCosts`. Add cases to `src/app/core/engine/event-closing.spec.ts`: no purchases (unchanged result), two purchases lower the profit by their sum, purchases plus a typed extra-costs number both count, `accuracyPts` moves with purchases, and a purchase does not change `missingAmounts`. `initClosing` stays as it is (no purchases yet). — `src/app/core/engine/event-closing.ts`, `src/app/core/engine/event-closing.spec.ts`
- [x] A6: The dialog lists and edits purchases — in `event-closing-dialog.component.ts` add methods `addPurchase(draft: { store: string; place: string; amount: string; note: string })` (builds a purchase with `_id: crypto.randomUUID()`, `photos: []`, trims text, omits empty place and note, ignores an empty store or an invalid amount, then `commit({ ...closing, purchases: [...(closing.purchases ?? []), purchase] })` and closes the form), `onPurchaseField(id, field: 'store' | 'place' | 'note' | 'amount', raw)` (an emptied store or an invalid amount is ignored and the row falls back to the saved value; an emptied place or note is removed), `removePurchase(id)` (removes it and calls `userMsg.onLineRemoved(translate('closing_purchase_removed'), undo, destroyRef)` where undo re-inserts it at its old index, the same shape as `removePhoto`), `addPurchasePhotos(id, files)` and `removePurchasePhoto(id, url)`. Reuse the upload loop of `addPhotos` by pulling it into one private method that takes the upload key, the current photo count and a function that appends a url, so supplier rows and purchases share it (limit `MAX_CLOSING_PHOTOS`, the same failure log `events.closing.photo_failed` and message `closing_photo_failed`). Add signals `isAddingPurchase_` and the form draft, computed `purchases_` (from `closing_()`), `purchasesTotal_` (from `result_()` or, with no plan, the sum), and `canAddPurchase_` (store non-empty and amount parsed by `parseAmount` as a number). Uploading keys for purchases are `'p:' + id` so they cannot collide with a supplier key. Nothing is shown or callable without `canMoney_()`; every mutating method returns early when `locked_()`. — `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts`
- [x] A7: The dialog shows the purchases section — in the template, after the `add-supplier` block and before `totals`, inside `@if (canMoney_())`: the section header with the title and total, the empty line, the list of purchases (fields, photo strip, `trash-2` button as described under UI/UX Notes; the remove and add controls only when `!locked_()`, the inputs use `[appDisabledWhy]` with `why_menu_event_finished` when locked), the "הוסף קנייה" ghost button and its inline form with "הוסף" (`[appDisabledWhy]` with `closing_purchase_needs_store_amount` while `!canAddPurchase_()`) and "ביטול". Add the matching styles to the scss with logical properties and `$break-phone-max` for the stacked phone layout (reuse `.photo`, `.photo-add`, `.photo-remove`, `.cell-label` rules; add only `.purchases`, `.purchase-row`, `.purchase-form` and `.no-receipt`). Add the dictionary keys listed under UI/UX Notes to `dictionary.json` (append only, in the closing block). — `event-closing-dialog.component.html`, `event-closing-dialog.component.scss`, `public/assets/data/dictionary.json`
- [x] A8: Dialog tests — extend `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts` (it already stubs the pipeline, `CloudinaryService` and `ConfirmModalService`): the section is hidden when `editMoney` is not allowed; the add form saves a purchase through `pipeline.saveClosing` with the typed store and amount (the call's closing has the new purchase); "הוסף" is disabled while the store is empty; an invalid amount typed in a row is ignored; removing a purchase shows the undo message and the undo restores it at the same index; a finished event shows no add or remove control; the footer's "רווח בפועל" drops by the purchase amount. — `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts`
- [x] A9: One browser check — write `e2e/ui/831-1.spec.ts` as in the Done-when, signing in with `signInQa` (the QA sign-in helper) and calling the API like the existing invoice-scan UI check does: create an event through `/api/v1/data/menuEvents` (minimal valid body: name, eventType, servingType, guestCount, sections `[]`, an `eventDate`), move it to "execution" through `PUT /api/v1/events/:id/stage` with a minimal `planSnapshot` (`at`, one supplier, `extraCosts`, `plannedRevenue`, `plannedProfit`, `plannedProfitPct`; read the stage test for the accepted body), open `/menu-intelligence/<id>`, press the closing link (`event_closing_open`), add the purchase, assert the row text and the total, save a screenshot, and delete the event in `afterAll`. Run it with `pnpm exec playwright test e2e/ui/831-1.spec.ts` against the slot seeded with `pnpm run seed:qa`. — `e2e/ui/831-1.spec.ts`

## Technical Considerations
- Dependencies: the closing dialog and its photo upload, `EventPipelineService.saveClosing` (unchanged), `computeClosingResult`, `diffClosing`, the dashboard and report services, `MONEY_FIELDS`.
- New files needed: `server/test/events-closing-purchases.test.js`, `e2e/ui/831-1.spec.ts`. No new component.
- Model changes: `ClosingPurchase` and `EventClosing.purchases?`; `closingSchema.purchases`; `ClosingResult.purchasesTotal`.
- Backend / API: no new route. `PUT /api/v1/events/:id/closing` already stores the whole closing; its validation now includes `purchases`. `server/generated/schemas` is rebuilt by `pnpm run build:schemas` (done by `test:server`), never edited by hand.
- Auth and validation: the owner (`editMoney`) may change purchases; staff cannot (403), including photos on a purchase; the schema bounds every field (store 1–80, place 80, note 200, amount at least 0, 10 photos on Cloudinary only, 100 purchases, unique ids checked in `diffClosing`).
- Security surface: none beyond existing — the photo URLs are restricted to `https://res.cloudinary.com/`, no secret, no new endpoint, text is rendered through Angular bindings (no HTML).
- Data / migration: none. Existing events have no `purchases`; every reader treats a missing array as empty. Shared files with sibling 1b plans (827–833, additive): `menu-event.schema.ts` (833 adds time fields to the event itself, not the closing), `menu-event.model.ts`, `dictionary.json`. Open plans whose scope names the dialog or closing files: none found by name in `plans/` at drafting time; the Planner re-checks.
- Project checks: Hebrew UI strings through `translatePipe` and `dictionary.json`; icons used (`plus`, `camera`, `x`, `trash-2`) are already registered in `app.config.ts` (confirm with `pnpm run lint:icons`); no new folder, so no `breadcrumbs.md` row; log-query and build checks in Done-when; page recipe stated (none, a popup).

## Out of Scope
- Reading a receipt photo with AI to fill the store and amount — follow-up (uses `server/routes/ai/invoices.js`, needs its own cost and privacy decision).
- Linking an invoice record (`invoices` collection) to an event, and showing an event's invoices — follow-up; this plan keeps the receipt as photos on the purchase.
- A purchase made by a cook from a phone in the shop (staff entering a purchase) — wave 3, with the cook money-hiding rules; today only the owner enters purchases.
- Adding purchases to an event with no saved plan, or removing the "no plan" message — the dialog keeps offering "רענן תכנון".
- Purchases from the shopping list and per-aisle ticking (audit E-07), which builds on this plan.
- Payment method, VAT split and supplier names on a purchase; category lines and labour (the event profit plan, audit E-03, covers role-rate staff cost).
- Changing the planned costs or the pricing of the event (purchases are actuals only).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 1, run 1b. Source: audit-E.md E-04. Decisions: Human 2026-12-01 / 2026-12-03 (role rates).
- Builder evidence: `pnpm run build` → 0; `pnpm run lint` → 0 (0 errors); `pnpm run lint:icons` → 0; `pnpm run test:server` → 196 of 197 files passed, `scheduler.test.js` failed to start Mongo (10 s timeout, environment), rerun alone with the new test file → 24 passed; `events-closing-purchases.test.js` 14 passed.
- e2e `e2e/ui/831-1.spec.ts` written, not run (no running app / QA login).
- No new behaviour beyond the plan: closing the add form via "ביטול" discards the draft; an emptied store or invalid amount in a row is ignored.
