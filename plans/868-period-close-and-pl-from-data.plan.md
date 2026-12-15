# Plan 868 — Close a month: lock the numbers, fill purchases from invoices, reopen with a reason

Status: draft
Depends-on: none
Snapshot: 055badcd

## Problem Statement
A restaurant owner types the month's figures into the monthly plan (revenue, fixed costs, team cost, purchases) and reads the profit picture. But nothing ever closes a month. The server already refuses a write to a closed month (`MONTH_CLOSED` on the dish sales month in `server/routes/generic.js`, and `409 MONTH_CLOSED` on the month plan in `server/routes/month-plans.js`) and both screens already show a "closed" banner or chip, yet no button and no route sets the lock. So last month's profit can still change by accident, the dish costs shown for last month move whenever an ingredient price moves, and the purchases box is a number the owner types from memory even though the app holds the approved supplier invoices. The owner needs one button that closes the month (locks the actual figures and freezes the dish costs together), a purchases figure read from the invoices already scanned, and a way to reopen a month that leaves a written trace of who reopened it, when and why.

## Goals & Success Criteria
**Primary:** the owner closes a month in one confirmed action; a closed month cannot be edited until it is reopened with a typed reason; the month's purchases can be filled from approved invoices dated in that month and are labelled "purchases, not usage"; every close and reopen is kept on the month with who, when and the reason.

- [auto] `pnpm run build:schemas` → exit 0, then `pnpm run test:server` → exit 0, including the new file `server/test/month-close.test.js` with these cases: close sets status `closed`, `closedAt`, `closedBy` and one history row; a second close answers 409 `MONTH_CLOSED`; a PUT to the closed month answers 409; close with a dish sales month stored freezes that month in the same request (`closedAt`, `closedBy`, `frozen.dishes` as sent, the month's VAT rate and dealer type) and a later generic PUT to it answers 409; close with no dish sales month stored still closes; a failure writing the month plan after the dish month was frozen leaves the dish month open again; reopen without a reason (or under 3 characters) answers 400; reopen of an open month answers 409 `MONTH_OPEN`; reopen with a reason sets status `open`, removes the dish month's `closedAt`, `closedBy` and `frozen`, keeps the close fields in history and adds a reopen row with the reason; staff and another business get 403 and 404; the invoice-purchases route sums only invoices of that business dated inside the month, nets VAT by the month's dealer type (murshe: strips VAT from a `vatIncluded` invoice; patur: adds VAT to an invoice that does not include it), leaves out lines with no amount or `needsReview`, and counts invoices with no `invoiceDate` apart.
- [auto] `pnpm run test:ci` → exit 0, including the new cases in `src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts` (close button asks to confirm and sends the frozen dishes; cancel sends nothing; a closed month shows the date and the reopen box; reopen is blocked until the reason has 3 characters; the history list shows each row) and in `src/app/pages/monthly-plan/month-close.util.ts` through that spec (a dish with a costed recipe freezes its cost per portion and `partial: false`; a partial or missing cost is frozen as `null` or `partial: true`; the price is the shelf price with VAT as stored).
- [auto] `pnpm run build` → exit 0.
- [auto] `pnpm run lint` → exit 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Card — close a month: on `/monthly-plan` open an old month that has actual revenue and purchases typed; press "סגירת חודש" and confirm. The chip "סגור" shows with "נסגר ב־" and today's date, every box is locked, and the save button is gone.
- [human] Card — purchases from invoices: on an open month press "מלא מחשבוניות". The purchases box fills with the sum, the line "קניות, לא צריכה" stays, and a line says how many invoices were counted and how many had no date. Save, then reload: the figure is still there.
- [human] Card — the dish costs freeze: with a month closed, raise the price of one ingredient used in a dish. Open `/restaurant-menu/dish-sales?month=<the closed month>`: the banner "החודש נסגר ב־…; העלויות קפואות" shows and the dish cost per portion did not change.
- [human] Card — reopen with a reason: on the closed month try to press "פתיחה מחדש" with the reason box empty; the button is blocked and its tooltip says why. Type "תיקון חשבונית" and reopen. The month is open again, the boxes can be typed in, and under "היסטוריית סגירות" there are two rows: "נסגר" and "נפתח מחדש — תיקון חשבונית", each with a date.
- [human] Card — a refused edit: close a month, then in another browser tab with the same month still open (opened before the close) type a revenue and save. A message says the month is closed and the stored figure did not change.
- [human] a dialog with an explained control · hover the control · its explanation shows as a tooltip and no explanation text sits on the modal (check the confirm of "סגירת חודש" and the hint on "מלא מחשבוניות")
- [human] a blocked button · at phone width tap it, then tap elsewhere or scroll; on a desktop click it, then hover it · phone: the tooltip shows and then hides; desktop: a click shows nothing and hover shows it (check "פתיחה מחדש" with an empty reason)

## Execution Mode
- Parallel: yes
- Concurrent plans: 858, 865, 866 — and siblings 857–867 of waves 3 and 4 (shared append-only files: `public/assets/data/dictionary.json`, `server/breadcrumbs.md`, `src/app/pages/breadcrumbs.md`); plans 727, 729, 724 (earlier month and dish month plans, already built); plan 844 (invoice VAT netting in the import preview; this plan nets VAT on the server from the stored invoice and shares no file with it).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/entities/month-plan.schema.ts
shared/schemas/entities/dish-sales-month.schema.ts
server/routes/month-plans.js
server/services/month-purchases.js
server/test/month-close.test.js
server/breadcrumbs.md
src/app/pages/monthly-plan/services/month-plan.service.ts
src/app/pages/monthly-plan/month-close.util.ts
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.ts
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.html
src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts
src/app/pages/monthly-plan/monthly-plan.page.ts
src/app/pages/monthly-plan/monthly-plan.page.html
src/app/pages/breadcrumbs.md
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

- INV-1: preserves — the new routes live in `server/routes/month-plans.js`, which already allows only the owner and a consultant with a live grant (`assertCan(req, res, 'editMoney')`, staff get 403 on every route) and scopes every query with `scopeFilter(req)`; the business is the one in the signed token. The month keeps one labour total and no per-person row, so ADR 0035 is untouched.
- INV-3: preserves — closing locks the month plan and freezes the dish sales month inside one server request; the client sends one call, never one write per document.
- INV-4: preserves — the new month fields (`closedAt`, `closedBy`, `history`, `purchases.source`) and the two input bodies are in the one shared schema file, and the route runs `checkStoredDoc` before writing.
- INV-2: preserves — every read and write goes through `scopeFilter` / the token's business, and the invoice sum reads only that business's invoices.

## Reuse Check

- `month-close-bar` (close button, closed line, reopen box, history list) — family: month-figures — rung: 3 — why: a child of the monthly page like `app-month-pair` and `app-labour-card`, because `monthly-plan.page.ts` should not take a second job; it reuses the confirm modal (`ConfirmModalService`), `c-btn-*`, `c-chip`, `app-form-field` and the shared tooltip, and adds no `.c-*` class.
- `buildFrozenDishes` in `month-close.util.ts` — family: helpers — rung: 3 — why: a pure function over `MenuDishCostService.costOf` and the stored dish list, so the cost rule stays in the one dish cost service; `netPriceOf` is not needed here because the frozen price is the shelf price.
- `server/services/month-purchases.js` — family: helpers — rung: 3 — why: the one place that adds up a month's invoices (date window, VAT, left-out lines), a pure function that the route and its test call.
- Route helpers `actorOf`, `scopeFilter`, `checkStoredDoc` — family: server-auth — rung: 1 — why: the new routes use what `month-plans.js` already uses; nothing new is made.

## Adopt Check
- none — why: no npm package is added; plain arithmetic and the Mongo driver do the job.

## Defaults

- confirm-destructive-action — applies — how: closing a month and reopening it both ask first through `ConfirmModalService` and do nothing on cancel.
- disabled-explains-why — applies — how: "פתיחה מחדש" is blocked until the reason has 3 characters, and carries `[appDisabledWhy]` saying so; "סגירת חודש" is blocked while a save is running with the same helper.
- hints-in-tooltips — applies — how: the hints on "סגירת חודש" and "מלא מחשבוניות" use `[appTooltip]`; no explanation text sits on the confirm modal.
- house-tooltip — applies — how: every hint is the shared `[appTooltip]`, never a browser `title`.
- tooltip-tap-dismiss — applies — how: the shared tooltip already dismisses on tap.
- loading-and-error-states — applies — how: "מלא מחשבוניות" shows a busy state while it reads and an error line "לא הצלחנו לקרוא חשבוניות" with the button kept for a retry; a failed close or reopen shows a toast and leaves the month as it was.
- empty-state-on-list — applies — how: the history list shows nothing until there is a row (it is a log, not a list the owner fills); an invoice sum of zero invoices says "אין חשבוניות מאושרות בחודש הזה".
- unsaved-changes-on-leave — exception — why: the close bar adds no form field; the page keeps its own dirty-check, and pressing close while the draft has unsaved changes first asks to save or discard them.
- activity-log-on-write — exception — why: the default is only proposed, and the month keeps its own history of closes and reopens, which is the log of this feature.
- live-summary — exception — why: no new typed number drives a summary; the invoice sum fills the existing purchases box and the existing figures follow it.
- unit-dropdown-add — exception — why: no dropdown is added.
- leave-and-return — exception — why: no new page or route; the month stays in the page's `?month=` query.
- app-list-container — exception — why: no list container is added; the history rows are a short log under the bar.
- one-breakpoint-set — exception — why: the bar reuses the page's existing layout classes and adds no media query.
- anchored-popup — exception — why: no popup is added.
- modal-centered — exception — why: the confirm modal is the shared one, unchanged.
- modal-scrollable — exception — why: the confirm modal is the shared one, unchanged.
- house-keyboard-focus — exception — why: the new buttons are plain buttons in tab order; the reason box is a plain text field.
- house-column-carousel — exception — why: no table columns are added.
- house-sideways-row — exception — why: no sideways row is added.
- row-action-icons — exception — why: the actions are labelled buttons, not edit or delete icons on a list row.
- dropdown-opens-down — exception — why: no dropdown is added.
- house-scroll — exception — why: no scroll area is added.
- loader-centered — exception — why: no list loader is added; the invoice button shows its own busy state.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `router.put('/:month')`, `monthOf` and `fail` in `server/routes/month-plans.js`; `monthPlanSchema`, `purchasesGroupSchema` and `MONTH_PLAN_STATUSES` in `month-plan.schema.ts`; `frozenSchema` and `DISH_MONTH_SERVER_FIELDS` in `dish-sales-month.schema.ts`; `isClosed_`, `setPurchases` and `save` in `monthly-plan.page.ts`; `MenuDishCostService.costOf`; `invoiceSchema` fields `invoiceDate`, `vatIncluded`, `lines[].lineTotal` in `invoice.schema.ts`.

## User Stories
- As a restaurant owner, I want to close last month with one button so that its profit stops moving.
- As an owner, I want the dish costs of a closed month to stay as they were so that a price rise next month does not rewrite last month's food cost.
- As an owner, I want the month's purchases filled from the invoices I already scanned so that I do not type them from memory.
- As an owner, I want to be told which invoices had no date or unfinished lines so that I know what the sum leaves out.
- As an owner or a consultant, I want to reopen a month to fix a mistake, and the app to keep who did it, when and why.
- As staff, I never see the monthly plan or its close (money screen, owner and consultant only, unchanged).

## Functional Requirements

### Must Have (P0)
- [ ] A month plan stores `closedAt` (ms), `closedBy` (user id) and `history`: a list of up to 200 rows `{ action: 'closed' | 'reopened', at, by, byName?, reason? }`. All optional; months stored today load and save unchanged.
- [ ] `POST /api/v1/month-plans/:month/close` with an optional body `{ dishes }` (the frozen dish costs, at most 300): sets `status: 'closed'`, `closedAt`, `closedBy`, and pushes a `closed` history row; when a dish sales month exists for the same business and month it is frozen in the same request (`closedAt`, `closedBy`, `frozen = { at, vatRatePct, dealerType, dishes }`, the VAT rate and dealer type being the month plan's own). Unknown month: 404 `MONTH_NOT_FOUND`; already closed: 409 `MONTH_CLOSED`; bad body: 400. Answers 200 with the stored month.
- [ ] If writing the month plan fails after the dish month was frozen, the dish month is put back (its three fields removed) and the request answers 500; the month plan write only matches a month still `open`, so two closes at once close once.
- [ ] `POST /api/v1/month-plans/:month/reopen` with body `{ reason }` (3 to 200 characters after trimming, required): sets `status: 'open'`, removes `closedAt` and `closedBy`, removes the dish sales month's `closedAt`, `closedBy` and `frozen`, and pushes a `reopened` row with the reason. Open month: 409 `MONTH_OPEN`; short or missing reason: 400. The history rows already stored are kept.
- [ ] The existing PUT stays refused with 409 `MONTH_CLOSED` for a closed month (unchanged, covered by a new test).
- [ ] `GET /api/v1/month-plans/:month/invoice-purchases` returns `{ total, invoices, lines, undated, unfinished }`: the sum of the business's invoices whose `invoiceDate` lies inside the month (string compare of `YYYY-MM-DD` against `<month>-01` … `<month>-31`), each line counted at `lineTotal`, else `quantity x unitPrice`, rounded to 2 decimals per invoice. VAT follows the month's own `dealerType` and `vatRatePct`: a murshe business counts net (a `vatIncluded` invoice is divided by 1 + rate; an invoice that does not say, or says not included, is taken as printed); a patur business counts gross (an invoice that is not `vatIncluded` is multiplied by 1 + rate). A line with no amount, or `needsReview`, is left out and counted in `unfinished`; an invoice with no `invoiceDate` is left out and counted in `undated` (never dated by the day it was saved). Credit lines (negative amounts) reduce the total.
- [ ] `purchases` on the month plan gains an optional `source`: `'typed'` or `'invoices'`. The page sends `invoices` only when the box was filled by the invoice button and not edited since; any typed edit sends `typed`.
- [ ] On `/monthly-plan` an open month shows "סגירת חודש" with a tooltip hint; pressing it asks for confirmation (the confirm lists the figures still empty, if any, using the same missing list as the figures card, and says the close can be undone with a reason), then closes and shows the closed state. With unsaved changes in the draft the page first asks to save or discard them.
- [ ] A closed month shows "נסגר ב־<date>", every box locked (as today), the reason box with "פתיחה מחדש" (blocked until 3 characters, with the reason shown in its tooltip), and the history list "היסטוריית סגירות" with one row per entry: action, date, and the reason for a reopen.
- [ ] An open month's purchases card has "מלא מחשבוניות": it reads the invoice sum, puts it in the purchases box as a typed-looking amount the owner can still change, and shows a line "N חשבוניות · M ללא תאריך · K שורות לא סגורות". The label "קניות, לא צריכה" stays; when the figure came from invoices the label adds "מחשבוניות". It never saves by itself.

### Should Have (P1)
- [ ] The month list picker marks closed months (a small chip) so the owner sees at a glance which months are closed.

### Nice to Have (P2)
- [ ] A short "close checklist" before the confirm (no empty actual, no undated invoices) — follow-up.

## UI/UX Notes
- RTL. The close bar is one slim row under the month picker: on an open month the button "סגירת חודש" (`c-btn-primary`) on the end side; on a closed month the text "נסגר ב־<date>", the reason box (`app-form-field` with a plain `c-input`) and the button "פתיחה מחדש" (`c-btn-secondary`), then the history rows under it in small text. The "מלא מחשבוניות" button (`c-btn-secondary`) sits in the existing purchases card under the box, with its summary line below in the existing muted text style (`mp-muted`).
- Logical CSS only; no `styles.scss` change; the bar reuses `mp-card`, `mp-muted` and `c-glass-panel` from the page, so its component has no stylesheet.
- Page recipe: the existing `/monthly-plan` page frame; no new page or route.
- New keys in `public/assets/data/dictionary.json` (next to `mp_status_closed`): `mp_close_month` "סגירת חודש", `mp_close_hint` "נועל את הסכומים בפועל ומקפיא את עלויות המנות", `mp_close_confirm_title` "לסגור את החודש?", `mp_close_confirm_body` "אחרי הסגירה אי אפשר לשנות את הסכומים עד שפותחים מחדש עם סיבה.", `mp_close_confirm_missing` "עדיין חסר: {{list}}. החודש ייסגר בתמונה חלקית.", `mp_close_save_first` "יש שינויים שלא נשמרו. לשמור לפני הסגירה?", `mp_closed_on` "נסגר ב־{{date}}", `mp_closed_done` "החודש נסגר", `mp_close_failed` "הסגירה נכשלה, נסו שוב", `mp_reopen` "פתיחה מחדש", `mp_reopen_reason` "סיבה לפתיחה מחדש", `mp_reopen_reason_needed` "כתבו סיבה של 3 תווים לפחות", `mp_reopen_done` "החודש נפתח מחדש", `mp_reopen_failed` "הפתיחה מחדש נכשלה, נסו שוב", `mp_history_title` "היסטוריית סגירות", `mp_history_closed` "נסגר", `mp_history_reopened` "נפתח מחדש", `mp_from_invoices` "מלא מחשבוניות", `mp_from_invoices_hint` "מסכם חשבוניות מאושרות עם תאריך בחודש הזה. לא כולל חשבוניות ללא תאריך.", `mp_invoices_summary` "{{count}} חשבוניות · {{undated}} ללא תאריך · {{unfinished}} שורות לא סגורות", `mp_invoices_none` "אין חשבוניות מאושרות בחודש הזה", `mp_invoices_failed` "לא הצלחנו לקרוא חשבוניות", `mp_purchases_from_invoices` "מחשבוניות", `mp_month_closed_error` "החודש נסגר ולא ניתן לשנות אותו".

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Let a month remember it was closed and why it was reopened — add optional `closedAt`, `closedBy` and `history` (rows `{ action, at, by, byName?, reason? }`, up to 200) to the month plan, an optional `source` (`typed` or `invoices`) to the purchases group, and the bodies `monthCloseInputSchema` (`dishes` optional, at most 300, each of the frozen dish shape) and `monthReopenInputSchema` (`reason` trimmed, 3 to 200); export the frozen dish row shape from the dish sales month schema so the two files share it; run `pnpm run build:schemas` — shared/schemas/entities/month-plan.schema.ts, shared/schemas/entities/dish-sales-month.schema.ts
- [x] A2: Add up a month's invoices on the server — a pure function `monthPurchases(invoices, month, dealerType, vatRatePct)` returning `{ total, invoices, lines, undated, unfinished }` with the rules in Must Have (date window by string compare, line amount, VAT by dealer type, left-out lines, negative lines, 2-decimal rounding per invoice) — server/services/month-purchases.js
- [x] A3: Close, reopen and read invoice purchases on the server — add `GET /:month/invoice-purchases`, `POST /:month/close` and `POST /:month/reopen` to the month router, each validating its body with the new schemas, scoping every query with `scopeFilter(req)`, running `checkStoredDoc` on the next month document before writing, freezing and thawing the dish sales month in the same request (`dishSalesMonths`, same business and month key, only when it exists), putting the dish month back if the month plan write fails, matching the month plan write on `status: 'open'` (close) or `'closed'` (reopen) so a double click acts once, and logging `month.closed` / `month.reopened` with the month id and key only (no reason text, no amount); update the file's header comment — server/routes/month-plans.js
- [x] A4: Test the close, the reopen and the invoice sum — a new test file covering every case listed in the first Done-when item, with the same app and token helpers as the existing month plan route test; seed `invoices` and `dishSalesMonths` documents directly in the test database — server/test/month-close.test.js
- [x] A5: Call the new routes from the browser — add `close(month, dishes)`, `reopen(month, reason)` and `invoicePurchases(month)` to the month plan service, each returning the stored month or the sum and throwing the HTTP error for the caller to map — src/app/pages/monthly-plan/services/month-plan.service.ts
- [x] A6: Build the frozen dish costs for a close — a pure function `buildFrozenDishes(dishes, costOf)` returning one row per standing-menu dish `{ menuDishId, name, course?, priceWithVat, costPerPortion, costSource, partial }` where `partial` is true for a `partial` cost state and `costPerPortion` is null for a `missing` or `units` state; it reads the cost only through `MenuDishCostService.costOf` and never recomputes it — src/app/pages/monthly-plan/month-close.util.ts
- [x] A7: Add the close bar with its history and reopen box — a component with inputs `month` (the stored month) and `missing` (list of empty actuals), `busy`, and outputs `closeRequested`, `reopenRequested(reason)`; it shows the button, the closed line, the reason box, the history rows, uses the confirm modal for the close question and the tooltips named in Defaults; the reopen button is blocked until the trimmed reason has 3 characters; spec covers the five cases in the second Done-when item — src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.ts, src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.html, src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts
- [x] A8: Wire the bar and the invoice button into the monthly page — in the page: place `app-month-close-bar` under the picker; on close, first save or discard a dirty draft when asked, build the frozen dishes from `MenuDishDataService` and `MenuDishCostService`, call the service, replace the open month and the month list entry with the answer and toast `mp_closed_done`; on reopen do the same with `mp_reopen_done`; map a 409 `MONTH_CLOSED` from any save to the toast `mp_month_closed_error` and reload the month; add the "מלא מחשבוניות" button to the purchases card with its busy state, summary line and error line, filling the draft's purchases (and a `purchasesSource_` signal that a typed edit resets to `typed`, sent with the save); show `mp_purchases_from_invoices` in the label when the source is `invoices`; chip on closed months in the picker (P1) — src/app/pages/monthly-plan/monthly-plan.page.ts, src/app/pages/monthly-plan/monthly-plan.page.html
- [x] A9: Add the texts and the maps — all keys named in UI/UX Notes in `dictionary.json`; `server/breadcrumbs.md` gets the new route lines and the new service line; `src/app/pages/breadcrumbs.md` gets the close bar, the close util and the line for plan 868 on the `monthly-plan/` row — public/assets/data/dictionary.json, server/breadcrumbs.md, src/app/pages/breadcrumbs.md

## Technical Considerations
- Dependencies: the month plan routes and schema (plans 727, 729); the dish sales month and its server-owned fields `closedAt`, `closedBy`, `frozen` (plan 724; a client PUT already cannot write them) and the 409 on a closed dish month in `generic.js`; `MenuDishCostService` (plan 725); the invoices written by `product-import/apply` (plans 625, 641).
- New files needed: `server/services/month-purchases.js`, `server/test/month-close.test.js`, `src/app/pages/monthly-plan/month-close.util.ts`, the three files of `month-close-bar`.
- Model changes: month plan gets `closedAt`, `closedBy`, `history`, `purchases.source` (all optional); no change to the dish sales month shape beyond exporting its frozen dish row. `MonthPlan` is inferred from the schema, so the client type follows after `pnpm run build:schemas`.
- Backend / API: three routes under `/api/v1/month-plans/:month` (`GET invoice-purchases`, `POST close`, `POST reopen`), behind the router's existing `verifyToken`, `requireModule('monthly_plan')`, `editMoney` guard and write limiter. Statuses: 200, 400 (body), 404 `MONTH_NOT_FOUND`, 409 `MONTH_CLOSED` / `MONTH_OPEN`, 500.
- Auth and validation: owner and consultant with a live grant only (unchanged); bodies validated with the shared Zod schemas and the stored month with `checkStoredDoc`; the frozen dishes come from the browser (the cost rule lives in the browser's dish cost service), so the server validates their shape and size only and stores them as sent; they are the owner's own figures for his own month.
- Security surface: the reason is free text up to 200 characters, stored on the month and rendered through Angular interpolation (escaped), never logged. No secret, no new permission, no new collection.
- Data / migration: none — every new key is optional; existing months, closed or open, load unchanged. A dish sales month already closed before this plan (none can exist, since nothing set `closedAt`) is not touched. Run `pnpm run build:schemas` after the schema edit because the server reads the generated copy.
- Project checks: signals only and `inject()`; no `any`; single quotes and no semicolons in `.ts`; double quotes in `.html`; logical CSS only; Hebrew through `translatePipe` + `dictionary.json`; tooltips via `[appTooltip]`; the new child component keeps `monthly-plan.page.ts` from growing by more than the wiring.

## Out of Scope
- The accounting export file (A12: journal entries for Hashavshevet, Rivhit, Priority, Morning): a follow-up that reads the invoices of a closed month; this plan only makes the month closable and its purchases readable.
- A per-field change log (who, when, field, old value, new value) for edits made while the month is open or after a reopen (research decision N-M6): this plan keeps the close and reopen events with the reason only.
- Locking the invoices themselves: invoices dated in a closed month can still be added or scanned, and the month's stored purchases stay as saved until the owner reopens and presses "מלא מחשבוניות" again.
- Spreading a header discount across invoice lines (invoices store no header discount today), and an invoice delivered in one month and dated in the next (the invoice date decides).
- Stock correction of purchases into usage (theoretical vs actual, R-08), "start next month" copy-forward, and the cook level (P-01, R-10).
- A reopen that only a business owner may do (as against a consultant): this plan keeps the router's existing rule, owner and consultant.

## Critical Questions
- none

## Execution Notes
- Program: pilot-readiness wave 4. Source: audit-R.md R-09. Decisions: Human 2026-12-01 / 2026-12-03.
- behaviour: closing is allowed with empty actuals; the confirm lists what is still empty and the month closes as a partial picture, rather than blocking the owner.
- behaviour: invoice lines flagged `needsReview` or with no amount are left out of the invoice sum and counted, as the research (decision 6) asks; an invoice without a date is never dated by the day it was saved.
- behaviour: owner and consultant may both close and reopen, since the month plan routes already allow exactly those two; staff never reach the screen.
- behaviour: reopening removes the dish month's frozen costs, so an open month's dish costs are live again and are frozen anew at the next close.
- behaviour: an invoice whose VAT status is not stated is taken as printed for a murshe business and as net (so VAT is added) for a patur business.
- Test files: `server/test/month-close.test.js`, `src/app/pages/monthly-plan/components/month-close-bar/month-close-bar.component.spec.ts`.
- Evidence: `pnpm run build:schemas` → 0; `npx jest test/month-close.test.js` (server) → 12 passed; `pnpm run build` → 0; `pnpm run lint` → 0 errors; `ng test --include monthly-plan` → 93 passed; full `pnpm run test:ci` → 4567 passed, 1 failed (the new close-bar spec's fake translate, fixed, rerun green); lint:icons, lint:no-native-select, override-check, plan-ledger-check, breadcrumbs-check, kit-manifest-check → ok.
- behaviour: the picker marks a closed month by adding «סגור» to its option label (the picker has no chip slot) — reverse: drop the label suffix in `monthOptions_`.
- behaviour: the close-bar component has no stylesheet and the page's styles are scoped to the page, so the page wraps the bar in its own `mp-card` section; the bar's inner text uses plain elements.
- behaviour: the page reads `MenuDishDataService` / `MenuDishCostService` through `Injector` at close time only, and stops the close with a toast when the menu fails to load (it would otherwise freeze no dishes) — reverse: inject them directly.
- blocked: `node kit-checks.mjs` reports `reuse-registry-missing-piece` for `month-close-bar`, `buildFrozenDishes` and `month-purchases.js`: `docs/brain/component-families.md` needs a line under `### month-figures` and two under `### helpers`; that file is outside this plan's scope (ESCALATE `approved: docs/brain/component-families.md`).
