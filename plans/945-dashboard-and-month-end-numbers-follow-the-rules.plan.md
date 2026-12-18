# Plan 945 — The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner

Status: draft
Track: fix
Depends-on: none
Caused-by: unknown
Snapshot: 01b2a40253c4f75edb777633ca00900ee1e4486e
Source: readiness run 01, FINAL/01-bugs.md C-36 (findings F-082, F-078, F-041)

## Problem Statement

Dandan decided the rules of the month-end numbers on 2026-12-16 (`RULES.md`: R-D11, R-D13, R-D15, R-D16, R-D23). The dashboard, the closing dialog and the settings still show the older behaviour. Findings: [F-082](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-082.md) (Minor), [F-078](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-078.md) (Minor), [F-041](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-041.md) (Polish).

- R-D23, the period is the calendar month: the dashboard chips are "30 יום · 90 יום · מההתחלה" and the server cuts "the last 30 × 24 hours" (`periodBounds` in `server/services/business-stats.js`).
- R-D13, negative money is written `-₪230.58`: `formatMoney` (`src/app/core/engine/rounding.ts`) builds `'₪' + number`, so a loss reads "₪-51.60" in the closing dialog (difference "₪-86.42", supplier row "(₪-210.00)", "₪-299.68").
- Accuracy tile: the average -4.74 shows as "−5 נקודה בממוצע" (whole number, typographic minus, singular "נקודה"); the full report shows "-4.7%". The tile "0 נקודה בממוצע" for -0.05 loses the sign.
- R-D11, a weight of 1,000 g or more is written in kg: the recipe header shows `1,270g` (`recipe-header.component.html`: `{{ totalBrutoWeightG() | number }}g`), it must read `1.27 ק"ג`.
- R-D16, "פניות" = events created in the period + front-desk requests that did not become events: the server counts events only (`inquiries` in `eventsPipeline`), so a request that is still waiting, was declined or became a booking never counts.
- R-D15, one AI counter: the settings card "נוצלו 17 מתוך 300 קריאות AI" reads the business's monthly counter (`aiMonthUsed`), the tab "שימוש" reads the usage log over the last 30 days (21 real calls on the same business). Two numbers for one counter.
- F-078: after the last event of the month the dashboard shows the green banner "חסרים פרטי פתיחה של העסק" where the "ביצועים" area belongs; the numbers appear only after the small "דלג" (`dashboard-overview.component.html`: `@if (needsOpeningDetails_()) { banner } @else if (events) { performance }`).
- F-041: the tile "מלאי נמוך" says 7 while the count page says 2; both are by the rules (R-63: the tile counts products that have a minimum), but neither says what it counts.

## Goals & Success Criteria

Goal: the numbers an owner reads at month end follow the rules she decided, and every tile says what it counts. Findings: [F-082](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-082.md), [F-078](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-078.md), [F-041](C:\Users\danwe\Documents\foodvibe-readiness\findings\F-041.md).

Done when:
- [auto] `pnpm run test:server` (focused on the plan branch; must include and pass `server/test/business-stats.test.js` and `server/test/ai-usage-month-count.test.js`) → all tests pass on the in-memory database: period `month` on 2026-12-16 (Israel) counts an event created on 2026-12-01 00:30 and not one created on 2026-11-30 23:30; `periodDays` is 16 and the monthly figure equals the value (no 30-day scaling); `inquiries` with 4 events created in the month, 3 requests that did not become events (one waiting, one declined, one expired), 1 approved request whose outcome is a menu event and 1 test request is 7 (not 4, not 8); `GET /api/v1/ai/usage` for a business whose usage log holds 21 real model calls this Israel month and whose counter holds 17 answers `mine.used` 21 and `mine.remaining` 279 of 300; invoice scans never count; the counter that refuses calls (`aiMonthUsed`) is not changed.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/core/engine/rounding.spec.ts` → passes with new cases: `formatMoney(-51.6)` is `-₪51.60`, `formatMoney(-86.42)` is `-₪86.42`, `formatMoney(-0.004)` is `₪0.00`, `formatMoney(1234.5)` is still `₪1,234.50`; a new weight helper turns 1,270 g into `1.27 ק"ג` and 820 g into `820 גרם`.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts` → passes with new cases: the chips read "החודש · 90 יום · מההתחלה" and the page opens on the month; the average accuracy -4.74 reads "-4.7 נק׳ בממוצע" and -0.05 reads "-0.1 נק׳ בממוצע" (hyphen-minus, one decimal); the inquiries card carries the line that says what it counts.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts` → passes with new cases: an owner whose opening details were never answered sees the performance area and the opening-details banner together; the tile "מלאי נמוך" carries the line "מוצרים שהוגדרה להם כמות מינימום".
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts` → passes with a new case: the header of a recipe of 1,270 g reads `1.27 ק"ג` and one of 620 g reads `620g` or `620 גרם` as today.
- [auto] `pnpm exec ng test --watch=false --browsers=ChromeHeadless --include=src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts` → passes with a new case: the tab opens on "this month".
- [auto] `pnpm run build` passes.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries.
- [human] Dashboard of an owner with closed events and no opening details · look at the top of the page · the "ביצועים" area (פניות, אירועים שנסגרו, אחוז סגירה, הכנסות, דיוק תמחור) is visible with the opening-details banner next to it, and the first chip reads "החודש".
- [human] Event page, "סגירת אירוע" of an event that lost money · read "הפרש" · it reads like "-₪51.60".
- [human] Settings, "הגדרות עסק" card of AI use and the tab "שימוש" · read the number of AI calls in both · they are the same number.

Proved later by (Phase 3, run by the loop, not the builder): kept script pc-d14 (truth rows PC-D14-08, PC-D14-09, PC-D14-14 and PC-D14-28 of the private chef; the month chips, "-₪51.60", accuracy -4.7 and the AI counter). No kept script covers F-082's catering rows and F-041. New check row F-082: dashboard on 2026-12-16, read the period chips and the "פניות" card → expected the first chip "החודש", "פניות" counts the events created since 2026-12-01 plus the requests that did not become events. New check row F-041: dashboard, read the tile "מלאי נמוך" → expected the count of products that have a minimum, with the line "מוצרים שהוגדרה להם כמות מינימום".

## Execution Mode
- Parallel: no.
- Concurrent plans: 919 (also edits `server/routes/stats.js`, a different route), 936 (also edits `server/routes/ai.js`, other handlers), 925 and 924 (event closing and month plan files).
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own `.claude/sessions/**`, `.worktree-*`, and
the append-only hotspots (`src/styles.scss, public/assets/data/dictionary.json, src/app/app.routes.ts` — add to them,
never rewrite or remove an existing entry without escalating).

```scope
server/services/business-stats.js
server/routes/stats.js
server/routes/ai.js
server/test/business-stats.test.js
server/test/ai-usage-month-count.test.js
server/breadcrumbs.md
src/app/core/models/business-stats.model.ts
src/app/core/engine/rounding.ts
src/app/core/engine/rounding.spec.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.ts
src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.ts
src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.ts
src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
server/test/ai-known-metadata.test.js
server/test/modules-registry.test.js
server/test/order-text.test.js
server/test/price-list-prompt.test.js
src/app/core/engine/event-plan.engine.spec.ts
src/app/core/engine/event-pricing.spec.ts
src/app/pages/settings/settings.page.spec.ts
docs/workflow-kit/manifest.json
server/test/ai-business-allowance.test.js
src/app/pages/inventory/components/product-import/product-import.component.spec.ts
docs/brain/component-families.md
```

## Read Scope

Entire repo.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a Worker needs a file outside
the `## Read-Write Scope` above: STOP, tell the Human the file, the exact change, and why it can't be done in-scope;
offer `approved: <path>`; then append the path to the scope block above and retry.

## Architecture Impact

- INV-1: preserves — `GET /api/v1/stats/business` keeps sending the cards (and so the new request count) to the owner only; staff still receive the funnel and the upcoming list; the request read uses the business scope of the signed token, never one named by the call.
- INV-2: preserves — the new request count is read with the same business scope filter as the event count (`scopeFilter(req)` / `businessId`), and a request of another business is never counted.
- INV-6: preserves — no model call is added or changed; the counter that refuses calls is untouched, only the number the settings card shows is read from the usage log.
- INV-none: preserves — no schema, route or tenancy rule changes beyond the two named.

## Reuse Check

- `formatWeight` in `rounding.ts` — family: none — rung: 4 — why: a small sibling of `formatMoney` and `formatQty` in the file that already owns display rounding; `formatQty` turns grams into kilos only above 1,000 and keeps `kg` as a unit key, while the recipe header needs the Hebrew text for the weight chip.

## Adopt Check
- formatWeight in rounding.ts — verdict: skip — why: a few lines of display text; no package is needed.

## Defaults

- unsaved-changes-on-leave — exception — why: this plan changes no form
- confirm-destructive-action — exception — why: nothing is deleted
- empty-state-on-list — exception — why: this plan does not change that behaviour
- loading-and-error-states — exception — why: this plan does not change that behaviour
- hints-in-tooltips — exception — why: the "what it counts" lines are plain text on the tile, not hover hints
- unit-dropdown-add — exception — why: this plan does not change a unit dropdown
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
- house-tooltip — exception — why: this plan adds no hint
- row-action-icons — exception — why: this plan does not change that behaviour
- live-summary — exception — why: this plan does not change that behaviour
- tooltip-tap-dismiss — exception — why: this plan adds no tooltip
- dropdown-opens-down — exception — why: this plan does not change that behaviour
- house-scroll — exception — why: this plan does not change that behaviour
- loader-centered — exception — why: this plan does not change that behaviour
- ai-knows-now — exception — why: no AI call is added or changed
- show-source-file — exception — why: no uploaded file is involved

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits by symbol and print one
line per commit: `ok` or `conflict: <what>`. STOP for a go only on a `conflict`.

## User Stories
- As an owner, I want the dashboard to show this calendar month so that I read the month I just closed.
- As an owner, I want a loss written as -₪51.60 so that I read it at once.
- As an owner, I want the AI counter to be one number everywhere so that I know how many calls are left.
- As an owner, I want the performance numbers on the dashboard without answering the opening-details question first.

## Functional Requirements

### Must Have (P0)
- [ ] Period `month` (the Israel calendar month so far) is the dashboard's default period; "90 יום" and "מההתחלה" stay; "30 יום" is no longer offered.
- [ ] `formatMoney` writes a negative amount as `-₪51.60`.
- [ ] A weight of 1,000 g or more reads in kg on the recipe header.
- [ ] "פניות" = events created in the period + front-desk requests of the period that did not become events.
- [ ] The settings card and the tab "שימוש" show the same count of real model calls this month.
- [ ] The performance area shows with the opening-details banner, not instead of it.

### Should Have (P1)
- [ ] The accuracy tile shows one decimal with a plain minus and "נק׳".
- [ ] The tiles "פניות" and "מלאי נמוך" say what they count.

### Nice to Have (P2)
- none

## UI/UX Notes
- Page recipe: none — no frame change; the performance area and the banner already exist and now both show.
- New dictionary keys (append): `period_month`: "החודש"; `stat_accuracy_value_pts`: "{{pts}} נק׳ בממוצע"; `stat_inquiries_what`: "אירועים שנוצרו וגם בקשות שלא הפכו לאירוע"; `kpi_low_stock_what`: "מוצרים שהוגדרה להם כמות מינימום"; `weight_kg_text`: "{n} ק\"ג"; `weight_g_text`: "{n} גרם".
- Existing keys (`period_30`, `stat_accuracy_value`) stay in the file, unused by this screen.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Cut the dashboard period at the start of the Israel calendar month — a new period `month` in the server's period list and bounds (start = midnight of the 1st in Israel, days so far, no 30-day scaling of the monthly figure), the old `30` still accepted, default `month` — server/services/business-stats.js, server/routes/stats.js
- [x] A2: Count inquiries as events plus requests that did not become events — read the business's front-desk requests of the period (not test requests; leave out those approved into an event) and add them to the events count, in the same route and scope — server/routes/stats.js, server/services/business-stats.js
- [x] A3: Prove the month cut and the inquiry count with the numbers of the Done-when item — server/test/business-stats.test.js, server/breadcrumbs.md
- [x] A4: Show one AI counter — the usage endpoint answers this month's real model calls from the usage log (scans left out) as the business's used number, the card then reads the same count as the tab, the refusing counter stays as it is; the tab opens on this month — server/routes/ai.js, src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.ts
- [x] A5: Prove the counter with 21 logged calls against a counter of 17, and the tab's default — server/test/ai-usage-month-count.test.js, src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
- [x] A6: Offer the month on the dashboard and write the accuracy as it is — the period type and chips (month, 90, all), default month, accuracy with one decimal, a plain minus and "נק׳", and a line under "פניות" that says what it counts — src/app/core/models/business-stats.model.ts, src/app/pages/dashboard/components/business-performance/business-performance.component.ts
- [x] A7: Prove the chips, the accuracy text and the inquiries line — src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
- [x] A8: Write a loss as -₪51.60 and a weight from 1,000 g in kg — `formatMoney` puts the minus before the shekel sign, a new weight helper gives the kg or gram text, the recipe header uses it — src/app/core/engine/rounding.ts, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.ts
- [x] A9: Prove the money and weight text — rounding cases and the header of a 1,270 g recipe — src/app/core/engine/rounding.spec.ts, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts
- [x] A10: Show the performance area next to the opening-details banner and say what the low-stock tile counts — the banner no longer replaces the area; one line on the tile — src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
- [x] A11: Prove the banner and the tile line — src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts

## Technical Considerations
- Server: the month start is Israel midnight of the 1st (`jerusalemDate` of the clock gives the Israel date; the instant is the first millisecond whose Israel date is the 1st). `periodDays` for `month` is the days so far (1..31) and `toMonth` returns the value itself for it. The old periods `30`, `90`, `all` keep their maths.
- Requests live in the `requests` collection (`frontdesk-stats.js` reads it with `test: { $ne: true }`); the plan reads `status`, `createdAt` and `outcome` only and writes nothing. A request is left out of the count only when `status` is `approved` and `outcome.type` is `menuEvent` (it is then already one of the events). Staff do not receive the cards, so the extra read runs for the owner only.
- AI counter: `myAllowance` in `server/routes/ai.js` keeps `allowance` and `renewsOn` from the business record and replaces `used` and `remaining` with the count of this month's usage-log rows (regular kind, calls minus failed calls) from `aggregateAiUsage` in `server/services/ai-usage.js`. `reserveAiCall` and the refusal are not touched: whether the cap itself should count every attempt (R-D15) is a separate decision (see Critical Questions).
- Client: `formatMoney` keeps `Number.toLocaleString`; a value that rounds to zero is written without a minus.

## Out of Scope
- The cap that refuses calls (`aiMonthUsed`) counting each attempt of a retried call (R-D15 reading B): a billing-adjacent change in `gemini-client.js` and `ai-allowance.js`; the usage-log number now agrees with the real calls; ask Dandan whether the cap should follow it.
- The closing dialog's accuracy unit "%" instead of points (CT-D12, CT-D13): a label inside plan 925's files.
- The "דלג" button storing an empty opening baseline (F-078 side note).
- The draft menu "בר מצווה" that the AI "menu from text" step leaves as an event counting as an inquiry: R-D16 counts events created, so it stays counted.
- Closing-rate whole numbers on the dashboard (83% against 83.3% in the report).

## Critical Questions
- Q: Keep "30 יום" next to "החודש"? A: decided by Planner (recommended): no. R-D23 says the dashboard period is the calendar month; the chips become "החודש · 90 יום · מההתחלה". The server still accepts `30` so an old browser tab does not break.
- Q: Make the cap count every attempt, or only show the right number? A: decided by Planner (recommended): only show the right number now. The cap rule is a billing-adjacent change that needs its own plan and Dandan's word; the number on both screens is the log's count, which matches the real calls (21 of 21 on CT-D14-42).
- Q: Does a draft event from the AI "menu from text" count as an inquiry? A: decided by Planner (recommended): yes, by R-D16's own words ("events created in the period").
- Q: Replace the opening-details banner or show both? A: decided by Planner (recommended): both. The banner stays where it is; the numbers no longer wait behind it.

## Execution Notes
- origin: readiness run 01 (plan 912), cause C-36.
- behaviour: the month chip is the dashboard's default; "90 יום" and "מההתחלה" keep their meaning (rolling 90 days, since the business began).
- behaviour: a negative amount keeps two decimals and the minus goes before the shekel sign; an amount that rounds to 0.00 shows no minus.
- behaviour: the accuracy tile shows one decimal, e.g. "-4.7 נק׳ בממוצע"; "+" is written for a positive average.
- behaviour: the AI counter shown to an owner is the usage log's count of real regular calls this Israel month; invoice scans keep their own line.
- behaviour: the recipe header shows kg with up to two decimals (1.27 ק"ג) from 1,000 g and whole grams below.
- size: 19 files (1 new, 18 changed) plus the dictionary hotspot; one cause (numbers that ignore the decided rules) with seven small parts, kept as one plan (no spare number). Suggested run order: A1-A3, A4-A5, A6-A7, A8-A9, A10-A11.
- Overlap: 919 edits `server/routes/stats.js` (the front-desk route); 936 edits `server/routes/ai.js`; no shared function.
- evidence: `pnpm run build` -> exit 0.
- evidence: server test files of FOCUSED_TESTS, one at a time with vitest -> all pass (business-stats 17/17, ai-usage-month-count 3/3); ai-allowance 30/30, ai-scan-allowance 21/21.
- evidence: `ng test` with the focused specs -> 673 passed, 1 failed; the scripts/test files of the focused list -> all pass.
- open: two tests outside the scope still expect the old behaviour. `server/test/ai-business-allowance.test.js` (2 cases: `mine.used` read from the counter, with no usage-log rows) and `src/app/pages/inventory/components/product-import/product-import.component.spec.ts:1677-1678` (a negative total written without the shekel sign between the minus and the digits). Each needs `approved: <path>`.
- resolved (ask 945-1, approved by the advisor): both old expectations updated; `formatWeight` has its family entry in `docs/brain/component-families.md`.
- evidence: vitest on the 30 server files of FOCUSED_TESTS plus `ai-business-allowance.test.js` -> 627 passed, 0 failed.
- evidence: `ng test` with the 40 focused specs -> exit 0, TOTAL: 674 SUCCESS; `node --test` on the 5 scripts/test files -> 42 pass, 0 fail, 1 skipped.
