# Plan 924 — Month plan: an unclosed receipt line can be seen and closed, a month closes with its dish costs frozen, and the figures follow the decided rules

Status: draft
Track: fix
Depends-on: 926
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-06 (findings F-098, F-100, F-099, F-128, F-093, F-095)

## Problem Statement

The monthly plan of a restaurant or a caterer gives wrong or silent answers around the month's close. Findings, one file each in
`C:\Users\danwe\Documents\foodvibe-readiness\findings\`: `F-098.md`, `F-100.md`, `F-099.md`, `F-128.md`, `F-093.md`, `F-095.md`.

- F-098 (Major): the purchases box takes ₪38,830.00 and says "5 חשבוניות · 0 ללא תאריך · 1 שורות לא סגורות", because invoice 88140 holds a rice
  line flagged "לבדיקה" and the month leaves a flagged line out (rule R-58; the invoice counts ₪600.00, not ₪875.00). Nothing names the line, the invoice
  rows are not clickable and the flag can be cleared only inside the scan screen, gone once the invoice is saved. Every figure that builds on purchases is
  ₪275.00 off (food 30.0% not 30.2%, profit ₪25,420.00 not ₪25,145.00, room for the team ₪63,720.00 not ₪63,445.00) and the accountant export (₪39,105.00)
  disagrees with the month. The sentence also reads "1 שורות".
- F-100 (Minor): `POST /api/v1/month-plans/:month/close` freezes the dish costs with `updateOne` and no insert, so a month closed before its dish sales were saved
  freezes nothing (`dishSalesMonths` stays empty) and still answers 200.
- F-099 (Minor): the closing history prints "נסגר · 16.12.2026" without who (the server stores `byName`), and a month that has not started (01/2027 on
  16/12/2026) closes with no word.
- F-128 (Minor): an invoice dated inside a month already closed is accepted and the closed month never shows it (server total ₪300.00, month says ₪100.00).
- F-093 (Minor): break-even divides by the food percent rounded to one decimal (31.4%) instead of the exact 31.387%: ₪58,236.15 instead of ₪58,225.00
  (rule R-D04); catering ₪93,214.29 instead of ₪93,193.72.
- F-095 (Polish): the "בטווח / מחוץ לטווח" chip shows only in the actual column, never in the plan column; and the chip "הוצאות קבועות: חלקי" stays because of an
  unused starter line (כשרות). Also, opened with no `?month=`, the page lands on the newest stored month, not the current one.

## Goals & Success Criteria

Goal: an owner can see which receipt line is holding her month back and close it, closing a month always freezes the dish costs and says who did it, a month
that has not started asks before it closes, the closed month tells when an invoice landed in it afterwards, and break-even and the range chips follow the decided
rules. Findings: [F-098](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-098.md), [F-100](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-100.md), [F-099](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-099.md), [F-128](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-128.md), [F-093](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-093.md), [F-095](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-095.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/month-close.test.js`) → all tests pass on the in-memory database: (1) a month with invoice 88140 holding a rice line of 275 flagged `needsReview` and other lines of 600 answers `GET /:month/invoice-purchases` with `total` 600, `unfinished` 1 and `unfinishedLines` of one entry carrying `invoiceId`, `invoiceNumber` `88140`, the printed name and amount 275; after `POST /:month/invoice-lines/close` for that line the same call answers `total` 875, `unfinished` 0 and `unfinishedLines` `[]`; a staff caller gets 403, another business's invoice id gets 404 and nothing changes, and a line that is not flagged answers 404; (2) closing a month that has no `dishSalesMonths` record, with one dish in the body, leaves one record for that business and month with `rows` `[]`, `closedAt` set and `frozen.dishes` of length 1, and reopening that month removes the freeze again; (3) closing a month that already has an open record still freezes it as before.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/month-plan.spec.ts` → passes with new cases: revenue 68,500, food cost 21,500, labour 24,500 (gross 19,600 × 1.25), fixed 15,450 → actual break-even ₪58,225.00 (not ₪58,236.15) while the food percent still shows 31.4; revenue 129,500, food cost 38,830, labour plus fixed 65,250 → actual break-even ₪93,193.72 (not ₪93,214.29); with no revenue the break-even still uses the target food percent.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/shared/month-figures/month-figures.component.spec.ts` → passes with new cases: plan column of revenue 70,000, food target 32, labour 25,000, fixed lines entered → labour 35.7% carries the chip "מחוץ לטווח", prime cost 67.7% carries "מחוץ לטווח", food 32.0% carries "בטווח"; the actual column keeps its chips.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts` → passes with new cases: a history row with `byName: 'rdct_yael'` prints that name after the date, a row without a name prints none; asking to close month `2027-01` while the Israel month is `2026-12` adds the line "החודש עוד לא התחיל." to the confirm; closing the current month adds nothing.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/monthly-plan/monthly-plan.page.spec.ts` → passes with new cases: after "מלא מחשבוניות" with one unfinished line (invoice 88140, rice, ₪275.00) the page lists "88140", the item name and ₪275.00 and the summary reads "שורות לא סגורות: 1" (no "1 שורות"); pressing "סגירת שורה" calls the service once with that invoice and line, then the purchases box shows ₪875.00; a closed month whose purchases source is `invoices` with ₪100.00 stored and a live invoice sum of ₪300.00 shows the line about invoices added after the close with both amounts, and shows nothing when the two are equal; opened with no `?month=` and months 2026-12 and 2027-03 stored while the Israel month is 2026-12, the page shows 2026-12.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/monthly-plan/services/month-plan.service.spec.ts` → passes with a new case: `closeInvoiceLine('2027-01', 'inv-1', 2)` posts to `month-plans/2027-01/invoice-lines/close` with `{ invoiceId: 'inv-1', line: 2 }`.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Monthly plan of a month with a flagged receipt line · press "מלא מחשבוניות" · the line is listed with its invoice number and amount, "סגירת שורה" closes it and the purchases box grows by that amount.
- [human] Monthly plan, card "תמונת החודש" with a plan and an actual column typed · look at both columns · the plan column also says "בטווח" or "מחוץ לטווח" like the actual column, and "נקודת איזון" in the actual column reads the exact-percent figure.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page (monthly plan with the connection cut: pressing "סגירת שורה" shows "לא הצלחנו לסגור את השורה. נסו שוב." and the line stays listed).
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (monthly plan: "סגירת שורה" and the chip "הוצאות קבועות: חלקי").
- [human] any page with an icon button or an explained control · hover it with the mouse (near the screen's edges too), then reach it with Tab · the same tooltip box appears beside it both times, fully inside the screen; on a touch screen a tap shows it (monthly plan: "סגירת שורה").
- [human] a screen with a summary box · change one typed number without saving · the summary box shows the new result at once (monthly plan, card "תמונת החודש"; also after a receipt line is closed).

Proved later by (Phase 3, run by the loop, not the builder): kept script ct-d14 (truth rows CT-D14-30 ₪39,105.00 · 5 invoices · 0 unclosed lines, CT-D14-32 to -35 and -37 the figures built on purchases once the rice line is closed, CT-D14-36 break-even ₪93,193.72, CT-D14-38 the history names who closed and reopened), kept script rs-d14 (truth rows RS-D14-20 break-even ₪58,225.00, RS-D14-11 plan-column chips labour 35.7% and prime cost 67.7% "מחוץ לטווח"). New check row F-100: close a month that has no saved dish sales on "מכירות החודש", then read the dish sales of that month → one frozen record with the menu's dish costs. New check row F-128: close a month, then save an invoice dated inside it (₪200.00 without VAT) and open the closed month → the page says invoices were added after the close and names ₪300.00 against the closed ₪100.00.

## Execution Mode
- Parallel: yes
- Concurrent plans: none known to write the same lines (see Execution Notes).
- Isolated DB: no
- Stored data: no hold. The close writes a dish-sales record for a month that has none, only when an owner closes that month, and the line close changes one invoice line's `needsReview` flag only when the owner presses the button; no migration, backfill or schema change on existing records.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/routes/month-plans.js
server/services/month-purchases.js
server/test/month-close.test.js
src/app/core/engine/month-plan.ts
src/app/core/engine/month-plan.spec.ts
src/app/shared/month-figures/month-figures.component.ts
src/app/shared/month-figures/month-figures.component.spec.ts
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.ts
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.html
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts
src/app/pages/monthly-plan/monthly-plan.page.ts
src/app/pages/monthly-plan/monthly-plan.page.html
src/app/pages/monthly-plan/monthly-plan.page.scss
src/app/pages/monthly-plan/monthly-plan.page.spec.ts
src/app/pages/monthly-plan/services/month-plan.service.ts
src/app/pages/monthly-plan/services/month-plan.service.spec.ts
src/app/pages/monthly-plan/month-draft.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the new route lives under `server/routes/month-plans.js`, whose router stays owner/consultant only (`editMoney` on `monthPlans`), filters every read and write by `scopeFilter(req)` (the business in the token) and refuses staff; the line close can touch only an invoice of the caller's business.
- INV-2: preserves — `server/services/month-purchases.js` only reads the caller's own invoices (already scoped by the route's `scopeFilter`) and the new dish-sales record carries the caller's `businessId`; no business sees another's data and no master item is touched.
- INV-4: preserves — the one new stored shape is an existing field (`needsReview` on an invoice line) and the dish-sales record created at close is written in the existing `dishSalesMonth` shape and checked with `checkStoredDoc` before the write.
- INV-none: preserves — no other invariant is touched.

## Reuse Check

- none — every change extends an existing piece: the month-close bar (history name, not-started line), `month-figures` (band chip on the plan column), `month-plan.ts` (break-even), the monthly-plan page and service (the unfinished-lines list and the closed-month line, inside the existing purchases card), and `month-plans.js` (one more route). The small list sits inline in the page because it is shown only there; no shared piece is made.

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: no new form; the page's own leave guard already covers its typed fields
- confirm-destructive-action — exception — why: closing a line only confirms a price, nothing is deleted; the month close already asks first
- empty-state-on-list — exception — why: the unfinished list shows only when it has lines
- loading-and-error-states — applies — how: the close-line button shows the page's saving state and a failure shows mp_unfinished_failed through UserMsgService
- hints-in-tooltips — applies — how: the hint on the close-line button and the unused-line hint are shared appTooltip texts, not text on the page
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: a short note list inside one card, not a list page
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: the close-line button is disabled only while its own action runs
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — applies — how: appTooltip on the close-line button and on the partial chip
- row-action-icons — exception — why: closing a line is neither edit nor remove, so the pencil and trash icons do not fit
- live-summary — applies — how: the purchases box draft is refilled after a line is closed, so the figures card (liveMonthOf over the draft) recalculates before saving
- tooltip-tap-dismiss — exception — why: this plan does not change that behaviour
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: this plan does not change that behaviour
- show-source-file — exception — why: this plan does not change that behaviour

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As a caterer closing the month, I want to see which receipt line is missing from my food cost and close it so that my month's figures and my accountant's file agree.
- As an owner with a team and a consultant, I want the closing history to name who closed and reopened the month so that I know who touched my books.
- As a restaurant owner, I want the break-even to follow the food percent I see so that I can check it with a calculator.

## Functional Requirements

### Must Have (P0)
- [ ] `GET /:month/invoice-purchases` lists the unfinished lines (invoice id, invoice number, supplier name, printed name, amount, line index; at most 20); a new owner-only route closes one line (`needsReview` becomes false) and the page lists the lines under the purchases box with a "סגירת שורה" button; the summary sentence no longer says "1 שורות".
- [ ] Closing a month with no dish-sales record writes one, already frozen, in the same request; a failure after that write removes the record again.
- [ ] The closing history prints the name of who closed or reopened; closing a month that has not started asks first (a warning line in the confirm, the close still allowed).
- [ ] A closed month whose purchases came from invoices shows a line when the live invoice sum differs from the closed amount.
- [ ] The actual break-even divides by the exact food percent (R-D04).
- [ ] The plan column of the figures card shows the "בטווח / מחוץ לטווח" chip for the rows that have a band.

### Should Have (P1)
- [ ] The page opens on the current Israel month when it is stored (newest stored month otherwise) when no `?month=` is given.
- [ ] The tooltip of the chip "הוצאות קבועות: חלקי" adds that an unused line can be deleted with its trash icon.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no new page and no new frame: one short list inside the existing purchases card and one line inside the existing closed-month card.
- New dictionary keys (append to `public/assets/data/dictionary.json`; the old `mp_invoices_summary` stays as it is, unused):
  `mp_invoices_summary_count` = `{{count}} חשבוניות · {{undated}} ללא תאריך · שורות לא סגורות: {{unfinished}}`;
  `mp_unfinished_title` = `שורות לא סגורות בחשבוניות`;
  `mp_unfinished_close` = `סגירת שורה`;
  `mp_unfinished_close_hint` = `מאשרים שהמחיר בשורה נכון. השורה נכנסת לסכום החודש.`;
  `mp_unfinished_failed` = `לא הצלחנו לסגור את השורה. נסו שוב.`;
  `mp_closed_invoices_changed` = `מאז הסגירה נוספו חשבוניות לחודש: לפי החשבוניות {{live}}, בחודש הסגור {{closed}}. פתחו מחדש כדי לעדכן.`;
  `mp_close_confirm_future` = `החודש עוד לא התחיל.`;
  `mp_fixed_unused_hint` = `שורה שאינה בשימוש אפשר למחוק עם הפח.`.
- Hints sit in the shared tooltip (`appTooltip`) on the control: the "סגירת שורה" hint and the unused-line hint.
- Security surface: one new owner-only write route (the `editMoney` gate and the business scope of the existing router); logs carry the month key and the ids only, never an amount or a name.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Make the break-even follow the exact food percent so the figure can be checked by hand — in `column()` pass the unrounded food share (`foodCost / revenue * 100`, the target when revenue is empty) to `breakEven`; keep the shown percent rounded; spec with the two sets of numbers of the Done-when — src/app/core/engine/month-plan.ts, src/app/core/engine/month-plan.spec.ts
- [x] A2: Show in or out of range on the plan column too — in `cell_` compute the band for both columns; spec with the plan-column numbers of the Done-when — src/app/shared/month-figures/month-figures.component.ts, src/app/shared/month-figures/month-figures.component.spec.ts
- [x] A3: Freeze the dish costs even when no sales month was saved — in the close route, when no record exists for the month insert one (`schemaVersion` 2, `rows: []`, the business, `createdBy`, times, `closedAt`, `closedBy`, `frozen`) checked with `checkStoredDoc('dishSalesMonths', …)`; when one exists and is open keep the current `updateOne`; on a later failure delete the record this request inserted (and unfreeze one that existed, as today); server test for both cases and for the reopen — server/routes/month-plans.js, server/test/month-close.test.js
- [x] A4: Name the receipt lines the month leaves out and let the owner close one — `monthPurchases` also returns `unfinishedLines` (max 20: `invoiceId`, `invoiceNumber`, `supplierName`, `printedName`, `amount`, `line`), a flagged line with no amount is listed with amount null and cannot be closed; new `POST /:month/invoice-lines/close { invoiceId, line }` sets `lines.<line>.needsReview` to false on an invoice of the caller's business that is flagged on that line and dated in that month (404 otherwise), checked with `checkStoredDoc('invoices', …)`; update the existing `toEqual` of the unfinished test and add server tests — server/services/month-purchases.js, server/routes/month-plans.js, server/test/month-close.test.js
- [x] A5: Show the unfinished lines on the monthly plan with a "close line" button and a singular-safe sentence — service `closeInvoiceLine(month, invoiceId, line)`; page keeps the lines in a signal after "מלא מחשבוניות", lists supplier · invoice number · item · amount, the button calls the service, then re-reads the sum and refills the purchases box draft (unsaved, like the fill button); failure shows `mp_unfinished_failed`; summary uses `mp_invoices_summary_count`; dictionary keys; specs — src/app/pages/monthly-plan/services/month-plan.service.ts, src/app/pages/monthly-plan/services/month-plan.service.spec.ts, src/app/pages/monthly-plan/monthly-plan.page.ts, src/app/pages/monthly-plan/monthly-plan.page.html, src/app/pages/monthly-plan/monthly-plan.page.scss, src/app/pages/monthly-plan/monthly-plan.page.spec.ts, public/assets/data/dictionary.json
- [x] A6: Say who closed or reopened the month and warn before closing a month that has not started — history row prints `byName` when present; the confirm adds `mp_close_confirm_future` when the month key is after the Israel month (`currentMonthKey`); specs — src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.ts, src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.html, src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts
- [x] A7: Tell the owner when an invoice landed in a month she already closed — on opening a closed month whose `purchases.source` is `invoices`, read the live invoice sum and show `mp_closed_invoices_changed` with both amounts when they differ (nothing when equal or when the read fails); spec — src/app/pages/monthly-plan/monthly-plan.page.ts, src/app/pages/monthly-plan/monthly-plan.page.html, src/app/pages/monthly-plan/monthly-plan.page.spec.ts
- [x] A8: Open the current month first and explain the "partial" chip's unused line — with no `?month=` pick the Israel current month when stored, else the newest; add `mp_fixed_unused_hint` to the fixed-costs partial tooltip text; specs — src/app/pages/monthly-plan/monthly-plan.page.ts, src/app/pages/monthly-plan/monthly-plan.page.spec.ts, public/assets/data/dictionary.json

## Technical Considerations
- Server side: `server/routes/month-plans.js` is mounted behind `requireModule('monthly_plan')` and `assertCan(..., 'editMoney', { type: 'monthPlans' })` for every route, so the new route needs no extra gate; `invoices` is a `routerWrites` collection (router-only writes), which this route is.
- The dish-sales record created at close uses the same fields the generic route gives a new month (`server/routes/generic.js` line 145 `DISH_MONTHS`); read how it creates one and match it so a later "מכירות החודש" save finds and fills this record.
- Data flow of the break-even fix: `monthInputOf` → `column()` → `breakEven(fixedCosts, exactFoodPct)`; `MonthColumn.foodPct` stays the rounded display value.
- A closed month never changes its own figures: the new line is information only (A7).

## Out of Scope
- The accountant export and "1 לבדיקה" (plan 922) and the money in other exports.
- Making a closed month take the new invoice (reopening stays the owner's explicit step, with her reason).
- Refusing to close a month that has not started (it only warns, as the diary asked for a word, not a ban).
- Deleting or hiding an unused starter fixed-cost line automatically (the owner deletes it; the tooltip says so).
- An invoice detail page or editing an invoice's other fields.

## Critical Questions
- Q: How does the owner "close" a flagged line? A: decided by Planner (recommended): one button per line on the monthly plan confirms the price and sets the line's review flag to false; no price is edited.
- Q: Refuse or warn when closing a month that has not started? A: decided by Planner (recommended): warn in the confirm, allow.
- Q: Warn at invoice save or on the closed month? A: decided by Planner (recommended): on the closed month (one line when the live invoice sum differs), no change to the scan screen.
- Q: Does an unused starter fixed-cost line stop counting as missing by itself? A: decided by Planner (recommended): no, the chip's tooltip tells the owner to delete the line; hiding it automatically could hide a cost she forgot.

## Execution Notes
- Size: 16 scope files (8 code, 6 specs, 1 stylesheet, 1 dictionary), over the usual 8, because one cause "month close" holds six findings that share the page, the close route and the figures card. No spare plan number was given, so it stays one plan; A1-A2 (figures), A3-A4 (server) and A5-A8 (page) can each be a commit.
- behaviour: a month that has not started closes after a warning line in the confirm, not refused.
- behaviour: closing a flagged line only confirms it (sets the review flag false); the price stays as the scan calculated it.
- behaviour: the unfinished list shows at most 20 lines; the rest are in the count.
- behaviour: the closed-month invoice line is shown only when the purchases came from invoices and the two amounts differ by at least ₪0.01.
- behaviour: the old dictionary key `mp_invoices_summary` stays unused (the dictionary is append-only); the page uses `mp_invoices_summary_count`.
- behaviour: the page opens on the current Israel month when no `?month=` is given and that month is stored, else the newest stored month as today.
- behaviour: an unused starter fixed-cost line still counts as "not entered" (the chip stays) and the tooltip says it can be deleted.
- behaviour (builder): the amount shown beside a flagged line is what the month will add, so VAT is taken off when the invoice includes it and the month counts net; it can differ from the printed amount. Reverse: list the raw line amount in `month-purchases.js`.
- behaviour (builder): the unused-line hint is left off the tooltip of a closed month, where a line cannot be deleted. Reverse: drop the `isClosed_()` test in `fixedFlagHint_`.
- behaviour (builder): the route that closes a line does not check whether the month is open; the page offers the button only in an open month. Reverse: answer 409 `MONTH_CLOSED` in the route.
- Evidence (round 2, built again from the base): `npx vitest run test/month-close.test.js` → exit 0, 17 passed; `ng test` on the engine, figures and monthly-plan specs → exit 0, 144 SUCCESS. The review finding is met: after "סגירת שורה" the page spec reads `₪875.00` from the purchases chip itself, with no fallback value.
- Open plans sharing files: 926 (monthly-plan.page.ts and its spec: it changes `closeMonth()` to load the recipes first, so this plan waits for it: `Depends-on: 926`). 922 (accountant export) and 923 (invoice date rule) touch the same invoices but not these files.
