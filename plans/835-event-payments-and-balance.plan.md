# Plan 835 — Event payments and open balance

Status: draft
Depends-on: 828, 832
Snapshot: 35ccfbad

## Problem Statement
A caterer or private chef is paid for one event in several parts: a deposit, a second payment a week before, the rest on the day or after. Today an event holds one deposit (an amount and a date) and nothing else. The chef cannot record the second or third payment, cannot see how much of the price is still unpaid, cannot see which clients owe money across all events, and types the "actual revenue" at closing by hand. Money owed to the chef is the thing a small food business loses sleep over, and the app does not track it. Billing FoodVibe's own customers stays manual and is not part of this plan; this is the chef recording what the chef's clients pay.

## Goals & Success Criteria
**Primary:** an owner records any number of payments on an event (planned with a due date, or received with a paid date), sees the event's open balance, sees the open balances of all booked events on the events list, and at closing gets the money received offered as the actual revenue.

- [auto] `pnpm run test:ci` → exit 0, including the new `src/app/core/engine/event-payments.spec.ts`, `src/app/pages/menu-intelligence/components/event-payments-panel/event-payments-panel.component.spec.ts`, and the new cases in `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts` and `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [auto] `pnpm run test:server` → exit 0, including `server/test/event-payments.test.js`
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/835-1.spec.ts`: an event in the menu editor (open the first event on `/menu-library`, signed in as the QA owner) · press the "תשלומים" link in the stage bar, then "הוסף תשלום", type the amount 500 and press "שמור" · the panel lists one row and shows the text "יתרה לתשלום"; screenshot `screens/835-1.png`
- [human] Card — a payment plan on a real event: open an event priced at ₪10,000 with a ₪3,000 deposit, open "תשלומים", add a payment of ₪4,000 due next week and add a payment of ₪3,000 already paid today · "התקבל" shows ₪6,000.00, "יתרה לתשלום" shows ₪4,000.00, and the ₪4,000 row is marked as not paid yet
- [human] Card — an overdue payment: add a payment with a due date in the past and no paid date · the row shows the "באיחור" mark and the events list shows a red "יתרה" chip on that event
- [human] Card — the balance across clients: on `/menu-library` press "יתרות פתוחות" · only booked events with money still owed remain, the button shows their total, and pressing it again shows all events
- [human] Card — the closing dialog: finish an event that has received payments, open the closing dialog · under the actual-revenue field a line says how much was received and a button fills the field with that amount; the typed value does not change until you press it
- [human] Card — a staff member does not see money: sign in as staff and open the same event · there is no "תשלומים" link, and the events list shows no balance chips and no "יתרות פתוחות" button
- [human] a page with the delete button · press delete on a payment row, then cancel · a confirmation appears and nothing is removed
- [human] a page with a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (a signed-out or staff user's disabled "הוסף תשלום" button)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it
- [human] any form with a dropdown on a field near the bottom of the screen, and any popup with a dropdown · open the dropdown · the page or the popup scrolls down a little and the whole list shows right under the field, as wide as the field, long names wrapping; it shows at most 5 rows and scrolls inside; in a popup it floats over the content below and nothing hangs outside the popup; nothing opens above the field or to its side (the payment method select)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (the overdue mark and the balance chip)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (the payment rows and the remove confirmation)
- [human] any list page with row actions · look at a row's edit and remove actions · they are the pencil and trash icon buttons used on the products list, with no text buttons (the payment row's remove icon)
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used ("הוסף תשלום" for a user who may not edit money)
- [human] the list's page with no items · open the page · a message says the list is empty (an event with no payments)

## Execution Mode
- Parallel: yes — shares `menu-event.schema.ts`, `menu-event.model.ts`, `event-closing-dialog/**`, `menu-library-list/**` and `dictionary.json` with sibling plans (additive edits only)
- Concurrent plans: 828 (the VAT fields this plan reads; it must be built first), 832 (this plan adds `payments` to its copy rule; it must be built first), 830 and 831 (edit the closing dialog), 833 (adds the event-time field and an attention view that may later read the balance); open plans 824 and 826 edit `menu-library-list/**`
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/menu-event.schema.ts
shared/schemas/money-fields.ts
src/app/core/models/menu-event.model.ts
src/app/core/engine/event-payments.ts
src/app/core/engine/event-payments.spec.ts
src/app/core/utils/event-copy.util.ts
server/test/event-payments.test.js
src/app/pages/menu-intelligence/components/event-payments-panel/**
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts
src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.html
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.html
src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.spec.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html
src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/835-1.spec.ts
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `payments` joins `MONEY_FIELDS.menuEvents`, so the server strips it from a staff-created event and refuses a staff change to it, exactly like `deposit`; the panel, the list chips and the closing hint show only to a user who may edit money (owner or consultant). No per-person wage data is touched.
- INV-3: preserves — the balance maths lives in one pure engine file (`event-payments.ts`); the panel, the list and the closing dialog only display what it returns, and no document is written across another.
- INV-4: preserves — the only schema change is one optional array on `menuEvents`, validated by the existing strict Zod schema; documents without it stay valid.

## Reuse Check

- event-payments.ts (`eventBalance`, `receivedNet`, `isBooked`, `paymentStatus`) — family: event-plan — rung: 3 — why: a new pure-function file in `src/app/core/engine/` beside `event-pricing.ts` and `event-closing.ts`, the one place that decides what was received and what is still owed.
- EventPaymentsPanelComponent (`src/app/pages/menu-intelligence/components/event-payments-panel/`) — family: none — rung: 4 — why: no existing component edits a list of dated money rows on an event; it follows `event-notes-log` for the add-and-list shape, uses `app-date-field`, `app-custom-select` and `ConfirmModalService`, and is too specific to the event page for a shared family.

- New panel classes (all inside the panel's own scss, rung 4): .payments-panel, .payments-no-price, .payments-summary, .summary-item, .summary-balance, .payment-rows, .payment-row, .payment-row--deposit, .payment-deposit-label, .payment-field, .payment-field--note, .payment-actions, .payment-overdue, .payment-unpaid, .payments-add — layout of one panel, no shared piece fits a row of dated money fields.

## Adopt Check
- EventPaymentsPanelComponent (src/app/pages/menu-intelligence/components/event-payments-panel/) — verdict: skip — why: domain UI over the event's own money rows; no package edits dated payment rows, and no npm package is added.

## Defaults

- confirm-destructive-action — applies — how: removing a payment row asks through `ConfirmModalService` and does nothing on cancel.
- dropdown-opens-down — applies — how: revealBelow in src/app/core/utils/viewport-placement.util.ts, called by app-scrollable-dropdown (src/app/shared/scrollable-dropdown/) when its list opens (plan 781); the list is capped at 5 rows by app-scrollable-dropdown (plan 811); the method select is `app-custom-select`.
- tooltip-tap-dismiss — applies — how: the shared tooltip directive [appTooltip] and appDisabledWhy (src/app/shared/tooltip/, family tooltip).
- house-tooltip — applies — how: the shared tooltip [appTooltip] and [appDisabledWhy] (src/app/shared/tooltip/, family tooltip); the icon buttons use aria-label plus appTooltip, never the browser title.
- hints-in-tooltips — applies — how: the shared tooltip [appTooltip] on the control, with an aria-label on the control when it has no visible name; never the browser title.
- disabled-explains-why — applies — how: the appDisabledWhy directive (src/app/shared/tooltip/, family tooltip) on "הוסף תשלום" and the row fields when the user may not edit money.
- empty-state-on-list — applies — how: the shared empty-state piece in the panel when the event has no payments.
- modal-scrollable — exception — why: the panel is a section of the event page, not a popup; the only popup it opens is the shared confirm modal.
- house-sideways-row — exception — why: the new stage-bar link joins the bar's existing sideways row (app-scroll-rail) and adds no row of its own.
- house-keyboard-focus — applies — how: the one `:where(…):focus-visible` ring in src/styles.scss; the panel's fields and buttons are native controls reached by Tab, and the confirm modal owns Escape and the return of focus.
- row-action-icons — applies — how: src/styles.scss .c-icon-btn with the Lucide icon trash-2 for removing a payment row, as on the products list.
- loading-and-error-states — exception — why: the panel sits on an event that is already loaded; the events list keeps its own loading and error pieces unchanged.
- app-list-container — exception — why: the events list keeps its existing app-list-shell unchanged (one chip and one header button are added); the payment rows are a section of the event page, not a list page.
- one-breakpoint-set — applies — how: the shared breakpoint names at the top of src/styles.scss ($break-phone-max, $break-tablet-max), used in every @media of the panel's scss.
- live-summary — exception — why: every row saves as soon as it is committed, so the summary always reads the saved event and there is no unsaved draft to sum.
- unsaved-changes-on-leave — exception — why: the panel saves each row as the user commits it (like the deposit fields beside it); it is not a form with a leave question.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef, I want to record every payment on an event, planned and received, so that I know what a client still owes me.
- As a chef, I want a payment with a due date to turn red when it is late so that I remember to ask for it.
- As an owner, I want one button on the events list that shows only events with money still owed, and the total, so that I see my open balances across all clients in one place.
- As an owner closing an event, I want the money received offered as the actual revenue so that I do not retype a number the app already knows.
- As an owner, I want staff to never see what clients paid.

## Functional Requirements

### Must Have (P0)
- [ ] An event can hold up to 100 payments. A payment has an amount above 0, an optional due date, an optional paid date, an optional method (cash, bank transfer, card, Bit, Paybox, cheque, other) and an optional note of at most 200 characters. A payment with a paid date counts as received; one without it is planned.
- [ ] The existing single deposit stays as it is and counts as received money when its amount is above 0, so no stored event changes and nothing is migrated.
- [ ] The balance is: the event price including VAT (`pricing.grossRevenue`, or `pricing.revenue` when the saved figures have no VAT yet) minus the money received. It is shown with the received total, the planned-but-unpaid total and the overdue total. An event with no saved price shows "אין עדיין מחיר לאירוע" instead of a balance.
- [ ] A planned payment whose due date is before today is overdue.
- [ ] Only a user who may edit money (owner, consultant) sees or changes payments, the list chips and the closing hint; the server refuses a staff change.
- [ ] The events list shows an "יתרה" chip on every booked event (stage "מקדמה שולמה" up to "הסתיים", not "לא נסגר") with a balance above 0, red when something is overdue or the event is finished, and an "יתרות פתוחות" button that shows the total and filters the list to those events.
- [ ] The closing dialog shows how much was received (without VAT, because actual revenue is counted without VAT) under the actual-revenue field, and a button that fills the field with it. It never changes the field by itself.
- [ ] Duplicating an event does not copy payments (the copy rule from plan 832 lists `payments` as one-occasion data).

### Should Have (P1)
- [ ] "סמן כשולם" on a planned row sets its paid date to today in one press.

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none — the panel is a section of the event page (opened from the stage bar), not a page of its own; the events list keeps the existing list-page recipe.
- The stage bar gets one more ghost link "תשלומים" beside "מקדמה", with the received amount as its summary, shown only when the user may edit money. Pressing it opens the panel under the bar, the same way "מקדמה" opens its details.
- Panel layout, top to bottom: a summary row (price, received, "יתרה לתשלום", and "באיחור" when there is an overdue amount), the deposit as a first read-only row when it has an amount (its label is "מקדמה"; it is edited in the deposit details, one link away), one row per payment (amount, due date, paid date, method, note, "סמן כשולם" when unpaid, remove icon), and a "הוסף תשלום" button. Each row saves when a field is committed, like the deposit fields.
- Right-to-left, logical CSS only; amounts and dates are `dir="ltr"`; hints use `[appTooltip]` and `[appDisabledWhy]`, never `title`.
- Dictionary keys to add (append-only): `payments`, `payment_add`, `payment_save`, `payment_balance`, `payment_received`, `payment_planned_open`, `payment_overdue`, `payment_price`, `payment_no_price`, `payment_amount`, `payment_due_date`, `payment_paid_date`, `payment_method`, `payment_note`, `payment_mark_paid`, `payment_remove`, `payment_empty`, `payment_deposit_row`, `payment_not_paid_yet`, `payment_method_cash`, `payment_method_transfer`, `payment_method_card`, `payment_method_bit`, `payment_method_paybox`, `payment_method_cheque`, `payment_method_other`, `balance_chip`, `balances_open`, `closing_received_hint`, `closing_use_received`, `why_payments_need_amount`. Hebrew values: "תשלומים", "הוסף תשלום", "שמור", "יתרה לתשלום", "התקבל", "מתוכנן ועדיין לא שולם", "באיחור", "מחיר האירוע כולל מע״מ", "אין עדיין מחיר לאירוע", "סכום", "לתשלום עד", "שולם בתאריך", "אמצעי תשלום", "הערה", "סמן כשולם", "הסר תשלום", "אין עדיין תשלומים באירוע הזה", "מקדמה", "עדיין לא שולם", "מזומן", "העברה בנקאית", "כרטיס אשראי", "ביט", "פייבוקס", "שיק", "אחר", "יתרה", "יתרות פתוחות", "התקבל עד כה (ללא מע״מ)", "השתמשו בסכום הזה", "כתבו סכום גדול מ-0".
- No new icon: the panel uses `plus`, `trash-2`, `check` and `alert-triangle`, which are already registered.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let an event store its payments — add `payments` to `menuEventSchema` as an optional array (max 100) of `z.strictObject({ _id: z.string(), amount: z.number().positive(), dueDate: z.string().optional(), paidDate: z.string().optional(), method: z.enum(['cash','transfer','card','bit','paybox','cheque','other']).optional(), note: z.string().max(200).optional() })` placed after `deposit`; mirror it on the `MenuEvent` model as `EventPayment[]` with the exported `EventPaymentMethod` union; add `'payments'` to `MONEY_FIELDS.menuEvents` so the server strips it from a staff-created event and refuses a staff change — `shared/schemas/entities/menu-event.schema.ts`, `src/app/core/models/menu-event.model.ts`, `shared/schemas/money-fields.ts`
- [x] A2: Prove the server side — `server/test/event-payments.test.js` (run after `pnpm run build:schemas`) checks: `menuEventSchema` accepts an event with payments and one without; rejects an amount of 0 or a negative one, an unknown method, a note over 200 characters, an unknown key on a payment and more than 100 payments; `stripMoneyFields('menuEvents', body)` removes `payments`; `moneyFieldsChanged('menuEvents', before, after)` is true when a payment is added, removed or its amount changed, and false when nothing changed — `server/test/event-payments.test.js`
- [x] A3: Write the balance rule once as pure functions — `isBooked(event)` (stage "deposit_paid" through "finished": `stage` in the stage list from `deposit_paid` on and not `not_closed`; a legacy event is booked only when it has a stage in that range); `paymentStatus(payment, todayIso)` → `'paid'` when `paidDate` is set, `'overdue'` when unpaid and `dueDate` is before today, else `'planned'` (ISO strings compare as text); `eventBalance(event, todayIso)` → `{ total: number | null, received, plannedOpen, overdue, balance, hasPrice }` where `total` is `pricing.grossRevenue ?? pricing.revenue` (null and `hasPrice` false when there is no saved pricing or it is 0), `received` is the deposit amount when above 0 plus every payment with a paid date, `plannedOpen` and `overdue` sum the unpaid ones, and `balance` is `total - received` (negative = overpaid), every sum rounded with `roundMoney`; `receivedNet(event)` converts the received money to the revenue-without-VAT basis by multiplying by `pricing.revenue / pricing.grossRevenue` when both are above 0, else returns `received` unchanged. The spec covers: no pricing, price without `grossRevenue`, a VAT price (118 gross over 100 net gives net 0.8475 of received), deposit only, deposit plus paid plus planned plus overdue, overpaid, a paid date and no due date, today as due date (not overdue), float noise (0.1 + 0.2 received gives 0.3), and `isBooked` for every stage and for an event with no `stage` — `src/app/core/engine/event-payments.ts`, `src/app/core/engine/event-payments.spec.ts`
- [x] A4: Make duplicating an event leave payments behind — add `'payments'` to `OCCURRENCE_FIELDS` (the list of one-occasion fields from plan 832) so the classification test in its spec keeps passing — `src/app/core/utils/event-copy.util.ts`
- [x] A5: Build the payments panel — `EventPaymentsPanelComponent` (selector `app-event-payments-panel`, OnPush, `eventId` input.required, no outputs) that reads the event from `MenuEventDataService.allMenuEvents_()`, shows the summary from `eventBalance(event, todayIso())`, the read-only deposit row, one editable row per payment (amount input, `app-date-field` for the due date and for the paid date, `app-custom-select` for the method, a note input limited to 200 characters, "סמן כשולם" on unpaid rows setting `paidDate` to `todayIso()`, a trash icon behind `ConfirmModalService`) and "הוסף תשלום", which appends a row with a new `crypto.randomUUID()` id and an amount field in focus; a row is saved (the whole `payments` array through `updateMenuEvent({ ...event, payments })`) only when its amount is above 0, otherwise the amount field shows `why_payments_need_amount` through the shared error line and nothing is saved; a failed save (not a 403, which the interceptor already toasts) shows the `server_error` toast and keeps the typed row; no event, no price, or an empty list show the matching empty state; every field and the add button use `[appDisabledWhy]="canEditMoney_() ? null : ('money_locked_hint' | translatePipe)"` with `can('editMoney')` as the stage bar does; overdue rows carry the red chip class and the `alert-triangle` icon with an `appTooltip` text — `src/app/pages/menu-intelligence/components/event-payments-panel/event-payments-panel.component.ts`, `.html`, `.scss`, `.spec.ts`
- [x] A6: Open the panel from the stage bar — add the "תשלומים" ghost link (aria-expanded, summary = the received amount through `formatMoney`, hidden when `canEditMoney_()` is false) and an `isPaymentsOpen_` signal that shows `<app-event-payments-panel [eventId]="event._id" />` under the bar; add the component to `imports` — `src/app/pages/menu-intelligence/components/event-stage-bar/event-stage-bar.component.ts`, `.html`
- [x] A7: Offer the received money at closing — in the closing dialog, when `canMoney_()` and `receivedNet(event)` is above 0 and the actual-revenue field is empty or different from it, show a line under the field "התקבל עד כה (ללא מע״מ): ₪X" and a ghost button "השתמשו בסכום הזה" that calls the existing `onRevenueChange(String(amount))`; nothing is written until the button is pressed; the dialog spec gets two cases (hint shown and button fills the field; no hint when nothing was received or the user may not edit money) — `src/app/pages/menu-intelligence/components/event-closing-dialog/event-closing-dialog.component.ts`, `.html`, `.spec.ts`
- [x] A8: Show the balance on the events list — a `balanceOf_` computed map (event id → `eventBalance` result) for booked events only, and `canMoney_` from `PermissionService` (`can('editMoney')`, hidden for staff); a chip "יתרה ₪X" beside the event date in the name cell when the balance is above 0 (class `c-chip--red` when `overdue > 0` or the event is "הסתיים", else amber), with an `appTooltip` that says received and still owed; the header button "יתרות פתוחות ₪X" (X = sum of the open balances) toggles `onlyOpenBalance_`, which filters `filteredEvents_()` to booked events with a balance above 0; when the toggle leaves no rows the existing "no match" empty state shows; the spec checks the chip, the red rule, the total, the filter and that a user without money rights sees neither — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts`, `.html`, `.spec.ts`
- [x] A9: Add the keys and the registry rows — the dictionary keys under UI/UX Notes (Hebrew, append-only), and the family and inventory entries for the new engine file and the panel — `public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`
- [x] A10: Write the UI spec against the seeded QA account — `835-1` signs in with `signInQa`, opens the first event from `/menu-library`, presses "תשלומים", then "הוסף תשלום", types 500 in the amount field, presses "שמור", asserts one payment row and the text "יתרה לתשלום", and saves `screens/835-1.png`; no `page.route` mock — `e2e/ui/835-1.spec.ts`

## Technical Considerations
- Dependencies: `MenuEventDataService.updateMenuEvent`, `PermissionService`, `ConfirmModalService`, `UserMsgService`, `DateFieldComponent`, `CustomSelectComponent`, `EmptyStateComponent`, `roundMoney` and `formatMoney` (`src/app/core/engine/rounding.ts`), `todayIso` (`src/app/core/utils/date-input.util.ts`). It reads `pricing.grossRevenue`, which plan 828 adds to the saved pricing cache (build 828 first; the engine falls back to `pricing.revenue` for events saved before it).
- New files needed: `src/app/core/engine/event-payments.ts` (+spec), `src/app/pages/menu-intelligence/components/event-payments-panel/` (ts, html, scss, spec), `server/test/event-payments.test.js`, `e2e/ui/835-1.spec.ts`.
- Model changes: `MenuEvent.payments?: EventPayment[]`; `deposit` is unchanged.
- Backend / API: no new route; payments are saved through the existing generic `menuEvents` update (`/api/v1/data/menuEvents/:id`). Run `pnpm run build:schemas` before the server tests so `server/generated/` picks up the schema.
- Auth and validation: owner and consultant only (`editMoney`); the strict Zod schema validates amount, dates as text, method and note length on every write; staff writes are refused by `moneyFieldsChanged`.
- Security surface: no secrets and no outside service; the new data is client money, hidden from staff like the deposit. Dates are plain `yyyy-mm-dd` text, as the deposit date already is.
- Data / migration: none. Old events have no `payments` and still validate; the old `deposit` is read as received money, not copied.
- Project checks: reuse check, dictionary keys, logical CSS, `[appDisabledWhy]` for disabled hints, the staff money-field rule (INV-1), `log-query` check, `pnpm run build:schemas` before server tests.

## Out of Scope
- Sending the client a payment reminder or a payment request (WhatsApp or email text): follow-up; the client price quote is plan 829.
- A per-client open-balance line on the client profile and a balance column on the clients list: follow-up (the events list already shows the total across all clients and the per-event chip).
- Online payment, card clearing, receipts and tax invoices: billing to clients stays outside the app. Billing FoodVibe's own customers also stays manual.
- A payment schedule template (for example 30/40/30) and automatic planned rows: the chef adds rows by hand.
- Moving the old deposit into the payments list: the deposit keeps its own fields and dialog (plan 467).
- Writing the received money into the closing figures by itself: the closing dialog only offers it.
- Letting the events attention view of plan 833 read balances: it can call `eventBalance` later.
- Hiding money from cooks: wave 3.

## Critical Questions
- Q: Should the actual revenue offered at closing be the money received without VAT (recommended: the closing profit is counted without VAT, as plan 828 sets) or the gross amount received? (a) without VAT (recommended) (b) gross as received. A: (a) without VAT — Planner 2026-12-04 overnight, on the recommendation (Dandan asked for the waves to run unattended; he may reverse it at validation)

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: audit-E.md E-02. Decisions: Human 2026-12-01 / 2026-12-03.
- Audit check: the audit is right that one deposit is the only payment today (`deposit` in `menu-event.schema.ts`, written by the deposit dialog and the stage bar details), that `closing.actualRevenue` is typed by hand, and that no payments route exists. Not in the audit: the saved `pricing` cache has no VAT today; plan 828 adds `grossRevenue`, so the balance is the gross price minus money received and the closing offer converts back to the no-VAT basis.

- Builder (round 0): all A1-A10 built. Evidence: pnpm run build -> 0; pnpm run lint -> 0 (warnings only); pnpm run test:ci -> 0 (4412 success); override/ledger/breadcrumbs/icons/native-select/kit-manifest checks -> ok.
- scope extended: none. [ui] item 835-1 written, not run.
- event-copy.util.ts: dietaryNeeds and shopping were unclassified on the run branch (classification test failed); put in KEPT_FIELDS so a copy behaves exactly as before.
