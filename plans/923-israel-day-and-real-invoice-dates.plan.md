# Plan 923 — Dates use the Israel calendar day, price history shows the invoice date, and impossible dates are refused

Status: draft
Track: fix
Depends-on: 921
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-35 (findings F-127, F-129, F-130)

## Problem Statement

Three date slips found in the readiness run. Findings: `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-127.md`,
`C:\Users\danwe\Documents\foodvibe-readiness\findings\F-129.md`, `C:\Users\danwe\Documents\foodvibe-readiness\findings\F-130.md`.

- F-127: between 00:00 and 02:00 Israel time (03:00 in summer) a new event opens with yesterday's date. At 00:30 on 17/12/2026 the box says
  `16/12/2026` (the calendar says Thursday 17 December); at 00:30 on 01/01/2027 it says `31/12/2026`. Cause:
  `src/app/pages/menu-intelligence/menu-intelligence.page.ts` line 268 builds today with `new Date().toISOString().slice(0, 10)`, which is the UTC day.
  The same pattern sits in `src/app/pages/receiving/receiving.page.ts` line 362: a delivery received at 00:30 Israel time
  (`receivedAt` 2026-12-16T22:30Z) is named `2026-12-16` in the credit request to the supplier, the Israel day is `2026-12-17`.
- F-129: a price saved from an invoice dated 11/01/2027 is dated by the day it was saved (16.12.26) in the product's price history,
  because `server/routes/product-import.js` writes `at: now` and `invoice.invoiceDate` never reaches the history row. The invoice list shows the
  right date, so two screens disagree.
- F-130: `POST /api/v1/product-import/apply` saves an `invoice.invoiceDate` of `2026-02-30`, `2026-13-45`, `2026-12-32` or `0001-01-01` (the
  schema only checks the pattern `dddd-dd-dd`) and the invoice list then prints other dates (`02/03/26`, `14/02/27`, `01/01/27`, `01/01/01`).

## Goals & Success Criteria

Goal: a new event and a received delivery carry today's Israel date at any hour, a price taken from an invoice shows the invoice's own date in the price history, and an invoice with a date that does not exist is refused. Findings: [F-127](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-127.md), [F-129](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-129.md), [F-130](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-130.md).

Done when:
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/utils/date-input.util.spec.ts` → passes with new cases for `israelTodayIso`: the moment 2026-12-16T22:30:00Z gives `2026-12-17`; 2026-12-31T22:30:00Z gives `2027-01-01`; 2026-12-16T21:30:00Z gives `2026-12-16` (23:30 in Israel); a summer moment 2026-07-15T21:30:00Z gives `2026-07-16` (00:30 in Israel).
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts` → passes with a new case: with the clock at 2026-12-16T22:30:00Z the new event's date box holds `2026-12-17`, and at 2026-12-31T22:30:00Z it holds `2027-01-01`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/receiving/receiving.page.spec.ts` → passes with a new case: a receipt with `receivedAt` 2026-12-16T22:30:00Z gives a credit reference `{ kind: 'delivery', date: '2026-12-17' }`.
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/product-import-invoice.test.js`) → all tests pass on the in-memory database: `invoiceDate` `2026-02-30`, `2026-13-45`, `2026-12-32` and `0001-01-01` each answer 400 `INVALID_INVOICE` and write no invoice, no product change and no history row; `2028-02-29` and `2026-12-31` are accepted; an invoice dated `2027-01-11` that changes one price writes a `priceHistory` row with `invoiceDate: '2027-01-11'` and an `at` equal to the save time; an apply with no invoice writes a row with no `invoiceDate`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/inventory/components/price-history/price-history.component.spec.ts` → passes with new cases: a row with `invoiceDate: '2027-01-11'` saved on 16/12/2026 shows `11.1.27` as its date and `16.12.26` as its "נשמר" line; a row without `invoiceDate` shows only its saved day as before.
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Product price history `/inventory/price-history/<product id>` of a product whose price changed through an invoice dated in the past · open the page · the row's date is the invoice's date and a small line "נשמר <day>" gives the day it was saved.

Proved later by (Phase 3, run by the loop, not the builder): no kept script covers this cause. New check row F-127: new event screen opened at 00:30 Israel time on 17/12/2026 → date box reads 17/12/2026 (and 01/01/2027 at 00:30 on that day). New check row F-129: save an invoice dated 11/01/2027 on 16/12/2026 that changes one price, open that product's price history → the row's date reads 11.1.27 and a second line says it was saved 16.12.26. New check row F-130: apply an invoice with the date 30/02/2026 through the server → answer 400 INVALID_INVOICE and the invoices list gains no row.

## Execution Mode
- Parallel: yes
- Concurrent plans: none known to write the same lines; `server/routes/product-import.js` is also in the scope of other open plans (see Execution Notes).
- Isolated DB: no
- Stored data: no hold. The new `invoiceDate` on a price-history row is an optional field that only rows written after this plan get; old rows keep working and show their saved day.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
src/app/core/utils/date-input.util.ts
src/app/core/utils/date-input.util.spec.ts
src/app/pages/menu-intelligence/menu-intelligence.page.ts
src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
src/app/pages/receiving/receiving.page.ts
src/app/pages/receiving/receiving.page.spec.ts
shared/schemas/entities/invoice.schema.ts
shared/schemas/entities/price-history.schema.ts
server/routes/product-import.js
server/test/product-import-invoice.test.js
src/app/pages/inventory/components/price-history/price-history.component.html
src/app/pages/inventory/components/price-history/price-history.component.spec.ts
src/app/pages/inventory/components/price-history/price-history.service.ts
docs/brain/component-families.md
src/app/pages/inventory/components/product-form/supplier-prices/supplier-prices.component.spec.ts
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — the price-history rows are still written only by `product-import/apply` for the caller's business and read through `scopeFilter`; no permission changes.
- INV-4: preserves — the new field and the date rule are written once in `shared/schemas` (`invoice.schema.ts`, `price-history.schema.ts`) and the server still validates every write against them.
- INV-none: preserves — no other invariant is touched.

## Reuse Check

- `israelTodayIso` — family: helpers — rung: 3 — why: one more pure date function in `src/app/core/utils/date-input.util.ts` next to `todayIso` and `isoToLocalEpoch` (plan 373); the same Israel-day rule already lives privately in `accounting-export.util.ts` (`israelDay`) and `data-export-card.component.ts` (`jerusalemToday`), this one is the shared version for new code.
- the real-date rule for `invoiceDate` — family: entity-schemas — rung: 1 — why: a `.refine` on the two existing `invoiceDate` fields inside `shared/schemas/entities/invoice.schema.ts`, no new file; it uses the same limits as `parseDmy` (year 1900-2999, day within the month).

## Adopt Check
- none — why: no rung-4 row and no package.json change.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan does not change that behaviour
- confirm-destructive-action — exception — why: this plan does not change that behaviour
- empty-state-on-list — exception — why: the price-history empty state is unchanged
- loading-and-error-states — exception — why: the page already has its loading, failed and empty states; this plan changes one cell
- hints-in-tooltips — exception — why: the saved-day line is data, not an explanation of a control
- unit-dropdown-add — exception — why: this plan does not change that behaviour
- leave-and-return — exception — why: this plan does not change that behaviour
- app-list-container — exception — why: this plan does not change that behaviour
- one-breakpoint-set — exception — why: this plan does not change that behaviour
- anchored-popup — exception — why: this plan does not change that behaviour
- modal-centered — exception — why: this plan does not change that behaviour
- modal-scrollable — exception — why: this plan does not change that behaviour
- disabled-explains-why — exception — why: this plan does not change that behaviour
- house-keyboard-focus — exception — why: this plan does not change that behaviour
- house-column-carousel — exception — why: this plan does not change that behaviour
- house-sideways-row — exception — why: this plan does not change that behaviour
- house-tooltip — exception — why: this plan does not change that behaviour
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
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
- As a caterer working past midnight, I want a new event to open on today's date so that I do not book it a day early.
- As a kitchen owner, I want a price I took from an old invoice to show that invoice's date so that the price history and the invoice list agree.
- As an owner, I want a date that does not exist refused so that a wrong reader answer never becomes a different date in my books.

## Functional Requirements

### Must Have (P0)
- [ ] One shared function gives today's date in Israel (`yyyy-mm-dd`); the new-event date box and the delivery date of a credit request use it.
- [ ] A price-history row written from an invoice carries the invoice's date; the price-history page shows that date first and the saved day beside it.
- [ ] The server refuses an invoice date that is not a real day (30/02, month 13, day 32, a year before 1900 or after 2999) with 400 `INVALID_INVOICE`.

### Should Have (P1)
- none

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; one existing column of the price-history page gets a second small line.
- New dictionary key (append to `public/assets/data/dictionary.json`): `price_history_saved_on` = `נשמר`.
- Security surface: input validation only (an impossible date is refused); no auth or storage change beyond one optional field.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give the app one shared "today in Israel" so midnight-to-two-in-the-morning no longer shows yesterday — new function `israelTodayIso(now)` (Intl, timeZone Asia/Jerusalem, en-CA) and the spec cases of the Done-when — src/app/core/utils/date-input.util.ts, src/app/core/utils/date-input.util.spec.ts
- [x] A2: Open a new event on today's Israel date and cover it with a spec — replace the `toISOString` date at line 268 with `israelTodayIso()`; spec with a fixed clock — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts
- [x] A3: Name the Israel delivery day in the credit request to the supplier — `creditReference` uses `israelTodayIso(new Date(receipt.receivedAt))`; spec — src/app/pages/receiving/receiving.page.ts, src/app/pages/receiving/receiving.page.spec.ts
- [x] A4: Refuse an invoice date that does not exist — `.refine` on `invoiceDate` in both `invoiceSchema` and `invoiceApplyInputSchema` (year 1900-2999, day within the month); the route already answers 400 `INVALID_INVOICE` on a failed parse; server test with the four dates of F-130 and the accepted 2028-02-29 — shared/schemas/entities/invoice.schema.ts, server/test/product-import-invoice.test.js
- [x] A5: Keep the invoice's own date on each price-history row — optional `invoiceDate` in the price-history schema; `product-import.js` adds it to the row it builds from the history queue when the invoice has one; server test for a row with and without it — shared/schemas/entities/price-history.schema.ts, server/routes/product-import.js, server/test/product-import-invoice.test.js
- [x] A6: Show the invoice date on the price-history page, with the saved day beside it — `PriceHistoryRow.invoiceDate?`; date cell shows `invoiceDate` (format `d.M.yy`) when present, plus a small line `price_history_saved_on` + the saved day; spec; dictionary key — src/app/pages/inventory/components/price-history/price-history.service.ts, src/app/pages/inventory/components/price-history/price-history.component.html, src/app/pages/inventory/components/price-history/price-history.component.spec.ts, public/assets/data/dictionary.json
- [x] A7: Register the new date function in the helpers family — one line under the plan 373 entry of the helpers family — docs/brain/component-families.md

## Technical Considerations
- Server side: `invoiceApplyInputSchema` is already parsed with `safeParse` in `POST /apply` (`server/routes/product-import.js` line ~87); a refine failure lands on the existing `INVALID_INVOICE` answer, before any write.
- `GET /api/v1/price-history` returns every stored field except the ones it projects out, so `invoiceDate` reaches the page with no route change.
- The price-history rows are sorted by `at` (saved time) and stay so.

## Out of Scope
- The dashboard card "מחירים שעלו" and the price-rises route keep using the saved time (`at`); only the price-history page shows the invoice date.
- Old price-history rows are not backfilled (no migration); they show their saved day.
- The UTC day in `exportDateStr()` (`src/app/core/utils/export.util.ts`, file names and the "exported at" cell) is fixed by plan 922, which owns the export files; `gemini-usage.util.ts` line 60 (a client cache day) is left as is.
- Dates typed in the event form are already checked (`parseDmy`) and are not touched.

## Critical Questions
- Q: Should the "מחירים שעלו" dashboard card also move to the invoice date? A: decided by Planner (recommended): no, it answers "what changed lately in my prices" and keeps the saved time.
- Q: What is the earliest and latest year of an invoice date? A: decided by Planner (recommended): 1900 to 2999, the same limits as the typed date box (`parseDmy`).

## Execution Notes
- Size: 14 files (6 code files, 6 tests, 1 dictionary, 1 docs line) because three small slips share one cause "dates"; each sub-task is a few lines. No spare plan number was given, so it stays one plan.
- behaviour: the dashboard card "מחירים שעלו" keeps the saved time, only the price-history page shows the invoice date.
- behaviour: an old price-history row (no `invoiceDate`) shows only its saved day, as today.
- behaviour: an invoice year before 1900 or after 2999 is refused like an impossible day (same limits as the typed date box).
- behaviour: "today" is always the Israel day, not the browser's own time zone (the calendar and the day schedule already use Jerusalem).
- Depends-on 921: that plan adds `vatRatePct` to the same invoice schema, the same apply route (`product-import.js`) and its test file, and a field to the event schema used by `menu-intelligence.page.ts`; this plan merges after it so the two edits to those files do not collide.
- Open plans sharing files (different lines, no Depends-on needed): 919 (menu-intelligence.page.ts), 916 and 925 (menu-intelligence.page.ts and its spec), 770 and 776 (same page), 929 and 904 (price-history component html and spec), 930 (server/routes/product-import.js, the unit and pack lines), and every plan that appends to docs/brain/component-families.md.
- Step 0: `f4708af1` ok (component-families line only); `ef393171` ok (price-history popup merge; built on the current template and spec); `3921ed3a` ok (component-families line only); `7b5d5922` ok (price history in a popup: the same template, so the saved-day line shows there too).
- Evidence: `ng test` with the 37 focused spec files in three runs (several `--include` per run, not one run per file) → exit 0, TOTAL 93 / 336 / 201 SUCCESS.
- Evidence: `vitest run` of the 22 focused server test files → exit 0, 22 files / 513 tests passed, `product-import-invoice.test.js` among them.
- Evidence: `node --test scripts/test/style-{712,717,888}.test.mjs` → exit 0, pass 17, fail 0.
- Evidence: `pnpm run build` → exit 0.
