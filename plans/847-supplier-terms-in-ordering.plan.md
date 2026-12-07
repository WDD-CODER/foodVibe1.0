# Plan 847 — Supplier terms in ordering: minimum order, next delivery day and "order by" date

Status: draft
Depends-on: 845, 855
Snapshot: 8ba74b49

## Problem Statement
Every supplier already stores a minimum order amount, delivery weekdays and a lead time in days, and the owner edits them in the supplier form. Nothing reads them. A chef who opens "הזמנות לספקים" for an event sees the same cards whether the order is 40 shekels under the supplier's minimum, whether the supplier delivers only on Tuesdays, or whether the event is in two days and the supplier needs four days' notice. The result is a refused small order, a missed delivery, or goods arriving after the event.

This plan makes the existing supplier terms work inside the supplier-orders sheet. Each supplier card shows the supplier's next possible delivery day, the date the order must leave by for this event (with the supplier's order cutoff time when one is set), a clear "too late for this event" warning when the date cannot be met, and a warning with the missing amount when the card is below the supplier's minimum order. One line at the top of the sheet names the nearest deadline across all suppliers. Nothing is blocked: the chef can still copy or send any card.

Facts found in the code (`origin/orch/pilot-1b`, plus what plan 845 adds):
- `shared/schemas/entities/supplier.schema.ts` has `deliveryDays: number[]` (0 = Sunday … 6 = Saturday, as the supplier form writes them from `DAY_KEYS`), `minOrderMov: number` and `leadTimeDays: number`, all required, default 0 or empty. A supplier that was never set up has no days, 0 and 0, so "no terms" is a real, common state and must show nothing.
- Nothing outside the supplier form, the supplier list, `add-supplier-flow.service.ts` (defaults) and fixtures reads them (audit C-06 confirmed).
- `buildSupplierOrders` (`src/app/core/utils/supplier-orders.util.ts`) already gives per supplier a card with `total` (sum of known line costs) and `partial` (some line has no cost). The minimum check uses these, and does not warn when the total is partial because the true total is unknown.
- The sheet gets its event (with `eventDate`, a `YYYY-MM-DD` string, optional) from its `event` input.
- Plan 845 (purchase orders, with the supplier order cutoff time of addition A2) is expected to add the optional supplier field `orderCutoffTime` (`HH:MM`). This plan only READS it and works without it: a missing or malformed cutoff is treated as "no cutoff". Step 0 checks the field's real name in `shared/schemas/entities/supplier.schema.ts` after 845 and uses that name.
- Plan 806 (order by supplier category, design placeholder) will change which supplier a line goes to. This plan keeps that possible: the schedule and the minimum are computed per supplier card from the card's own supplier and lines, never from a product's cheapest supplier, so any later regrouping of lines only changes the cards, and the hints follow them. The pure functions take a supplier's terms and a total, not a product, so a category-based order screen can call them too. 806 is not built here.

## Goals & Success Criteria
**Primary:** in "הזמנות לספקים" every supplier card tells the chef when that supplier next delivers, by when to order for this event, and whether the order is under the supplier's minimum, so a late or too-small order is seen before it is sent.

- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/core/utils/supplier-schedule.util.spec.ts` (next delivery day by weekday and lead time; a supplier with no delivery days delivers any day; the order-by date for an event date; a supplier whose lead time cannot be met is `late`; the cutoff time pushes today out when it has passed; a supplier with no terms gives `none`; a malformed cutoff is ignored; the minimum check says `ok`, `below` with the exact gap, or `unknown` for a partial total; the nearest deadline across suppliers) and in `src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts` (a below-minimum card shows the warning with the gap; a card at or above the minimum shows none; a supplier with no terms shows no schedule line; the no-supplier card shows no hint).
- [auto] `pnpm run build` → exit 0
- [auto] `pnpm run lint` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [ui] `e2e/ui/847-1.spec.ts`: signed in as the QA account, open `/menu-intelligence/<id>` of a seeded event, press "הזמנות לספקים" → the text "אספקה הבאה" shows on the first supplier card.
- [human] Card — on the demo data open an event that is a week or more away, then "הזמנות לספקים": each supplier card shows "אספקה הבאה: יום …" with a date and "להזמין עד: יום …" with a date that is earlier than the delivery date by that supplier's lead time.
- [human] Card — open an event dated tomorrow: suppliers with a lead time of two days or more show the red line "מאוחר מדי לאירוע" with the next possible delivery day; the line at the top of the sheet says how many suppliers are too late.
- [human] Card — on a supplier card whose total is under the supplier's minimum (the demo "ירקות השדה" has a minimum of 300): the card shows "מתחת למינימום הזמנה" with the amount still missing; changing nothing else, the copy and WhatsApp buttons still work.
- [human] Card — in the supplier form set the order cutoff time (only if plan 845 added it) to a time that has already passed today, and open an event for tomorrow: the order-by line no longer offers today.
- [human] any page with a disabled button · hover it, or tap it on a phone · a tooltip says why it cannot be used (here: no control is added or disabled by this plan; the late-warning chip is not a button)
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (here: the "מאוחר מדי לאירוע" chip explains itself in a tooltip)
- [human] any page · press Tab through the buttons, open a popup and press Escape · every control shows the same ring, Escape closes only the popup, and the focus is back on the button that opened it (here: the supplier-orders sheet; the hints are plain text and take no focus)
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (here: the "מאוחר מדי לאירוע" chip)

## Execution Mode
- Parallel: yes — shares the supplier-orders component and append-only files with sibling plans.
- Concurrent plans: 850, 852 (same relaunch). 845 (purchase orders) and 846 / 848 if they touch `supplier-orders.component.*`; this plan edits the component files and adds new util files only, and does not edit `supplier-orders.util.ts`. Append-only: `public/assets/data/dictionary.json`, `docs/brain/component-families.md`, `docs/brain/inventory.md`.
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/supplier-schedule.util.ts
src/app/core/utils/supplier-schedule.util.spec.ts
src/app/core/breadcrumbs.md
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.scss
src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
public/assets/data/dictionary.json
docs/brain/component-families.md
docs/brain/inventory.md
e2e/ui/847-1.spec.ts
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

- INV-1: preserves — no stored field is added or changed and no route is added; the hints show only the supplier's own terms and the card total that the sheet already shows to every member who can open it; the move buttons keep their `editMoney` gate.
- INV-4: preserves — no new persisted data and no schema change; the supplier terms are read through the existing `Supplier` model.

## Reuse Check

- `supplier-schedule.util.ts` — family: helpers — rung: 3 — why: pure date and minimum-order functions are a new file in `src/app/core/utils/` (one file per topic, each with a spec), next to `supplier-orders.util.ts`; money is formatted with the existing `formatMoney` and dates with the existing `formatDate` of `supplier-orders.util.ts`. No new component (the hints are lines inside the existing supplier card) and no new `.c-*` class (the few `so-*` classes live in the component `.scss`).
- `.so-terms-summary`, `.so-terms`, `.so-terms-row`, `.so-terms-warn` — family: helpers — rung: 3 — why: new component-local classes in the supplier-orders `.scss` for the summary line and the per-supplier terms lines; no shared family fits (not a chip row, not a list).

## Adopt Check
- none — why: no npm package is added; the date arithmetic is a handful of whole-day steps on `YYYY-MM-DD` strings and `Date.UTC`.

## Defaults

- unsaved-changes-on-leave — exception — why: nothing is typed or saved on this screen by this plan.
- confirm-destructive-action — exception — why: nothing is removed.
- empty-state-on-list — exception — why: the sheet's own empty state is untouched.
- loading-and-error-states — exception — why: no new data request; the hints are computed from the plan and suppliers the sheet already holds.
- loader-centered — exception — why: no loader is added.
- hints-in-tooltips — applies — how: the late chip's explanation uses `[appTooltip]`, never a browser `title` or a text paragraph.
- unit-dropdown-add — exception — why: no dropdown is added.
- leave-and-return — exception — why: the sheet does not send the user to another page.
- app-list-container — exception — why: no list page is added.
- one-breakpoint-set — applies — how: the component `.scss` adds no media query; the hints wrap inside the existing card.
- anchored-popup — exception — why: no small box beside a control is added.
- modal-centered — applies — how: the sheet is still `app-modal-shell`, unchanged.
- modal-scrollable — applies — how: the new summary line sits in the sheet header area and the cards scroll as before.
- disabled-explains-why — exception — why: no control is added or disabled.
- house-keyboard-focus — applies — how: the hints are text and take no focus; the existing controls keep the app focus ring.
- house-column-carousel — exception — why: no table with columns is added.
- house-sideways-row — exception — why: no row of chips wider than the screen is added.
- house-tooltip — applies — how: the late chip uses `[appTooltip]`.
- row-action-icons — exception — why: no row action is added.
- live-summary — exception — why: no number is typed on this screen; the hints are `computed()` over the plan, so a supplier move updates them at once.
- tooltip-tap-dismiss — exception — why: no blocked button is added; the chip tooltip comes from the shared directive.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — exception — why: no scroll area is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `buildSupplierOrders`, `SupplierOrderCard` (`total`, `partial`, `supplierId`) and `formatDate` in `src/app/core/utils/supplier-orders.util.ts`; `orders_`, `header_`, `event` in `supplier-orders.component.ts`; `deliveryDays`, `minOrderMov`, `leadTimeDays` and the cutoff field plan 845 added (expected `orderCutoffTime`, an `HH:MM` string) in `shared/schemas/entities/supplier.schema.ts` and `src/app/core/models/supplier.model.ts`. If 845 named the cutoff field differently, use its name; if 845 added no cutoff field, build everything without it (the cutoff Done-when card then reads "not applicable") and do not add the field here.

## User Stories
- As a chef ordering for an event, I want to see when each supplier next delivers, so that I plan the prep around real delivery days.
- As a chef, I want the date each order must leave by, so that I never learn on the day that the supplier needed three days' notice.
- As a chef, I want a clear warning when an event is too close for a supplier's lead time, so that I call that supplier or choose another one now.
- As a chef, I want to see how much is missing to reach a supplier's minimum order, so that I add what I need anyway instead of having the order refused or paying a fee.
- As an owner, I want the terms I typed in the supplier form to be used, so that entering them is worth my time.
- As a staff member, I see the same schedule and warnings; I get no new money controls.

## Functional Requirements

### Must Have (P0)
- [ ] Per supplier card, a schedule line from the supplier's terms: "אספקה הבאה: יום {day} {dd.mm.yyyy}" — the first delivery weekday that is at least the lead time away from the first possible order day. The first possible order day is today, or tomorrow when the supplier has a valid order cutoff time and it has already passed today. A supplier with no delivery days delivers on any day.
- [ ] When the event has a date: a second line "להזמין עד: יום {day} {dd.mm.yyyy}" (plus " בשעה {HH:MM}" when the supplier has a valid cutoff). The goods are needed the day BEFORE the event, so the delivery day is the latest delivery weekday on or before that day, and the order-by date is that delivery day minus the lead time in calendar days.
- [ ] When the order-by date cannot be met (the next possible delivery day is after the day the goods are needed, or the event is today, in the past or tomorrow with a longer lead time): the order-by line is replaced by a red chip "מאוחר מדי לאירוע" with a tooltip "זמן האספקה של הספק ארוך מהזמן שנשאר לפני האירוע", and the next possible delivery day stays shown.
- [ ] A supplier with no terms at all (no delivery days, lead time 0, no cutoff) shows no schedule line and no chip. The "no supplier" card and the review card show no hint.
- [ ] Minimum order: when the supplier's `minOrderMov` is above 0 and the card total (not partial) is below it, the card shows a warning "מתחת למינימום הזמנה ({min}) — חסרים {gap} להשלמה" where the gap is the minimum minus the card total. When the card is partial and its known total is already below the minimum, the card shows "מינימום הזמנה {min} — אי אפשר לבדוק, חסר מחיר בחלק מהשורות". At or above the minimum, nothing shows.
- [ ] A line at the top of the sheet (above the cards, only when at least one card has a schedule): "ההזמנה הקרובה לשליחה: {supplier} עד יום {day} {dd.mm.yyyy}" naming the supplier with the earliest order-by date among the suppliers that can still make it; and, when some suppliers are late, "{n} ספקים — כבר מאוחר להזמין לאירוע בזמן".
- [ ] Nothing is blocked or saved: copy and WhatsApp work on every card exactly as before, and a supplier move (plan 536) updates the hints because the cards change.
- [ ] A bad event date or a missing one gives the next-delivery line only; a bad cutoff string is ignored.

### Should Have (P1)
- [ ] The minimum warning counts the card total at that supplier's own prices (the card `total` already does, plan 819).

### Nice to Have (P2)
- [ ] Suggesting which product to add to reach the minimum; a per-supplier "order by" column on the events list — follow-up.

## UI/UX Notes
- Page recipe: none — hints inside the existing supplier-orders popup; no page or route is added.
- Each card gets, between the header and the lines, a small block `so-terms` with up to three short text rows (delivery, order-by, minimum) in muted text; the late chip and the minimum warning use the app's existing warning text colour token (check `src/styles.scss` for the token the partial-cost badge uses; do not add a new colour).
- The top summary line is a one-line strip under the sheet header, in the same muted style, hidden when empty.
- Styles: component `.scss` only, `so-terms*` classes, logical properties, no `.c-*` class, no new global rule.
- Weekday text uses the existing `day_sun … day_sat` keys in the form "יום {letter}" via the new `supplier_terms_day` key.
- New dictionary keys (append only, Hebrew): `supplier_terms_day` "יום {d}"; `supplier_terms_next_delivery` "אספקה הבאה: {when}"; `supplier_terms_order_by` "להזמין עד: {when}"; `supplier_terms_order_by_time` "להזמין עד: {when} בשעה {time}"; `supplier_terms_late` "מאוחר מדי לאירוע"; `supplier_terms_late_hint` "זמן האספקה של הספק ארוך מהזמן שנשאר לפני האירוע"; `supplier_terms_below_min` "מתחת למינימום הזמנה ({min}) — חסרים {gap} להשלמה"; `supplier_terms_min_unknown` "מינימום הזמנה {min} — אי אפשר לבדוק, חסר מחיר בחלק מהשורות"; `supplier_terms_summary_next` "ההזמנה הקרובה לשליחה: {supplier} עד {when}"; `supplier_terms_summary_late` "{n} ספקים — כבר מאוחר להזמין לאירוע בזמן".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Compute a supplier's delivery and order-by dates in one pure file — new `planSchedule(terms, eventDate, now)` returning `none` / `ok` / `late` with the next delivery day, the delivery day for the event, the order-by date and the cutoff, on `YYYY-MM-DD` strings with whole-day steps (UTC math, so daylight saving never shifts a day); a delivery-day search that stops after 7 steps; the cutoff counts only when it is a valid `HH:MM`; add `weekdayOf(iso)` and `earliestDeadline(items)` for the top line — src/app/core/utils/supplier-schedule.util.ts
- [x] A2: Check a card against the supplier's minimum — `checkMinimum(terms, total, partial)` returning `ok`, `below` with the gap, or `unknown` (partial total already under the minimum); a minimum of 0 or less is always `ok` — src/app/core/utils/supplier-schedule.util.ts
- [x] A3: Test the date and minimum rules — spec cases for each rule in Done-when (weekday search, lead time, event the next day, event in the past, no delivery days, cutoff passed today, cutoff malformed, no terms, minimum ok / below / unknown / zero, nearest deadline with one late supplier) with `now` passed in, never the real clock — src/app/core/utils/supplier-schedule.util.spec.ts
- [x] A4: Show the terms on each supplier card — in the sheet component add a `now_` value, a per-card computed list of `{ schedule, minimum }` from the card's supplier (looked up in `KitchenStateService.suppliersById_()`; the no-supplier card gets none), the event's date from `event().eventDate`, and a `summary_` computed for the top line; texts through `t_` with `{placeholder}` replacement — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.ts
- [x] A5: Draw the hints — the `so-terms` block per card, the late chip with `[appTooltip]` (import the tooltip directive the app already uses), the minimum warning, and the top summary strip; `.so-terms*` styles with logical properties inside the component's existing `@layer` — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.html, src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.scss
- [x] A6: Test the sheet — add cases to the existing sheet spec: a card below its supplier's minimum shows the gap, a card at the minimum shows nothing, a supplier with no terms shows no schedule line, the no-supplier card shows no hint, and a late event shows the chip; use fixed dates passed through the event's `eventDate` and a stubbed clock — src/app/pages/menu-intelligence/components/supplier-orders/supplier-orders.component.spec.ts
- [x] A7: Add the Hebrew texts — append the dictionary keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [x] A8: Register the new util — a line for `supplier-schedule.util.ts` under the helpers family in `docs/brain/component-families.md` (append), one line in `docs/brain/inventory.md`, and one row in `src/app/core/breadcrumbs.md` — docs/brain/component-families.md, docs/brain/inventory.md, src/app/core/breadcrumbs.md
- [x] A9: One browser check — write `e2e/ui/847-1.spec.ts` as in the Done-when: sign in with `signInQa`, pick a seeded event through `/api/v1/data/menuEvents`, open `/menu-intelligence/<id>`, press "הזמנות לספקים", expect "אספקה הבאה" visible, save a screenshot; run it with `pnpm exec playwright test e2e/ui/847-1.spec.ts` against the slot seeded with `pnpm run seed:qa` (the demo suppliers all have delivery days) — e2e/ui/847-1.spec.ts

## Technical Considerations
- Dependencies: plan 845 (purchase orders and the supplier cutoff field; this plan works without the cutoff field); `buildSupplierOrders` and `formatDate` from `supplier-orders.util.ts`; `formatMoney` from `src/app/core/engine/rounding.ts`; `KitchenStateService`; the shared tooltip directive.
- Backend / API: none.
- Auth and validation: none — read-only display; the supplier terms are read through the existing models. `minOrderMov` and `leadTimeDays` are used as stored; a negative or non-number value is treated as 0.
- Security surface: none — no new input, route or stored text.
- Data / migration: none.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; Hebrew through `translatePipe` + `dictionary.json`; logical CSS only; the icon used for the late chip (`alert-triangle`) is already registered in `src/app/app.config.ts` (`AlertTriangle`); if another icon is wanted and it is missing, STOP and offer `approved: src/app/app.config.ts`.
- Plan 806: the functions take a supplier's terms and a total, not a product, so a screen that groups orders by category can reuse them unchanged.

## Out of Scope
- Saving or changing the order record, its delivery date field, the supplier email and the "changed since sent" mark — plan 845.
- Receiving goods against the order — a later receiving plan.
- Blocking or disabling send when below the minimum or late — warnings only.
- Choosing suppliers by kind of goods (plan 806) and moving lines to another supplier automatically to reach a minimum — follow-up.
- Public holidays and supplier closed days other than the delivery weekdays.
- Adding delivery date or lead-time text to the WhatsApp message — follow-up.
- Editing the supplier form fields or labels (they stay as they are).

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 2 (catering). Source: audit-C.md C-06. Decisions: Human 2026-12-01 / 2026-12-03.
- Chosen without asking (behaviour): the goods must arrive the day BEFORE the event, so the order-by date is computed from the event date minus one day; the Human can change this to "on the event day" in one place (the needed-by day in `planSchedule`).
- Chosen without asking (behaviour): the lead time counts calendar days, not working days, and delivery weekdays are the only closed-days rule.
- Chosen without asking (behaviour): below-minimum and late are warnings only; sending is never blocked.
- Chosen without asking (behaviour): when some lines have no price the minimum is not judged (only "can't check" shows when the known part is already under it), so a missing price never produces a false warning.
- Chosen without asking (behaviour): the top-up suggestion is the missing amount; suggesting which product to add is left as a follow-up.
- Chosen without asking (behaviour): this plan adds no supplier field; the order cutoff time is read from the field plan 845 adds (expected name `orderCutoffTime`) and ignored when absent.
- Evidence: `pnpm run build` -> exit 0; `pnpm run lint` -> exit 0 (0 errors); `pnpm run test:ci` -> 4642 pass, 1 fail (my gap-format assertion), fixed, then the sheet + util specs rerun -> 53 of 53 pass; override, icons, no-native-select, ledger, breadcrumbs, ci-scope, log-query, kit-manifest checks -> exit 0.
- A9: `e2e/ui/847-1.spec.ts` written, not run (no app or QA login in the worktree).
- Cutoff field: `orderCutoffTime` already exists in the supplier schema (plan 845/855), used as is.
