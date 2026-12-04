# Plan 842 — The owner's usage report: what the business did in a period, so it can see it really uses the app

Status: draft
Depends-on: none
Snapshot: 7e198c0a

## Problem Statement
At the end of the pilot the owner must decide whether to pay. The Human's idea (2026-12-02, program row A14): give the owner one page that says, for any period, what the business did in the app: how many actions it saved, on how many days and by how many people, how many AI calls it made, how many invoices it scanned, and how many tokens those used. Plans 796, 797 and 803 only show the CURRENT month's AI counters. Nothing shows actions, and nothing covers a chosen period.

Verified in the code (`origin/orch/pilot-1b`, 2026-12-04):
- The "activity log" is NOT usable: `ActivityLogService` (`src/app/core/services/activity-log.service.ts`) keeps the last 100 entries of products, recipes and dishes in the browser's localStorage. It is per browser, capped and has no server copy. The server-side record of actions is `usageDays` (`server/middleware/usage.js`, plan 430): one document per user per Israel day with `businessId`, `date`, `firstAt`, `lastAt` and `writeCount` (successful POST/PUT/PATCH/DELETE on the kitchen's data; AI, auth, log, admin and system types are never counted; a platform admin acting inside the business is never recorded). `server/utils/usage-stats.js` has `activeDays` and `activeDaysByBusiness` but nothing that sums `writeCount`.
- AI use is the `aiUsage` ledger (`server/services/ai-usage.js`): one row per Google request with `businessId`, `feature`, `ok`, `outcome`, `inputTokens`, `outputTokens`, `totalTokens`, `estCostUsd`, `day`; scan rows are told apart by feature name (`INVOICE_SCAN_FEATURES` in `server/services/ai-allowance.js`). `aggregateAiUsage(db, { from, to, groupBy, businessId, kind })` already groups by `month` and filters `kind=scan|regular` (plan 803) and returns `{ rows, totals }`. It is used today only by the platform admin route; this plan calls the same function for the caller's own business.
- The platform's cost (`estCostUsd`) is the platform's money, not the owner's: the report never returns it.
- Settings (`src/app/pages/settings/settings-tabs.ts`) has four owner-only tabs (`team`, `access`, `business`, `baseline`), each one `@case` in `settings.page.html` and one stub in `settings.page.spec.ts`. Team data is read through `src/app/pages/settings/services/team.service.ts`. The owner-only server check in `server/routes/business.js` is `assertCan(req, res, 'editSettings', ...)` style (`ownerOnly` there uses `manageTeam`; both are owner-only actions in `server/utils/permissions.js`).
- `src/app/core/utils/csv.util.ts` has `toCsv` and `downloadCsv` (BOM, formula-safe). The `activity` Lucide icon is already registered in `src/app/app.config.ts`.

## Goals & Success Criteria
**Primary:** the owner opens Settings, tab «שימוש», picks a period and sees actions saved, active days, active people, AI calls, invoice scans and tokens for that period, can download it as a CSV for its records, and never sees the platform's cost.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `pnpm run test:server` exits 0, including `server/test/usage-report.test.js` with these cases passing by name: "sums writes, active days and active people of the caller's business only", "counts regular calls and scans apart and sums their tokens", "failed calls are not counted as calls but their tokens are", "a period with no use answers zeros, not an error", "default period is the last 30 days", "a bad date, from after to, or more than 366 days is 400", "staff and consultant get 403", "another business's rows never appear", "the answer has no cost field".
- [auto] `pnpm run test:ci` exits 0, including `src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts` (period buttons, numbers, empty period, failed read with retry, CSV rows), `src/app/pages/settings/services/usage-report.service.spec.ts` and `src/app/pages/settings/settings.page.spec.ts` (the new tab sits last and opens the usage tab for the owner).
- [ui] Signed in as the owner (`signInQa`), open `/settings?tab=usage`: the text «שימוש בתקופה» and a line containing «קריאות AI» show (`e2e/ui/842-1.spec.ts`, saves a screenshot).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/842-owner-usage-report.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/842-owner-usage-report.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] As the owner of the QA business, open Settings, tab «שימוש»: the period «30 הימים האחרונים» is chosen and the actions line shows a number above 0 (the seed wrote data). Create one product, press «החודש»: the actions number goes up by at least 1 after reload. Make one AI recipe: «קריאות AI» goes up by 1.
- [human] Press «הורדת הדוח (CSV)»: a file downloads, opens in Excel with Hebrew headers and the same numbers as the screen.
- [human] As staff, open `/settings`: the owner-only message shows and there is no «שימוש» tab.
- [human] the screen's page with the data request failing · open the page · a readable error with a retry appears, not a blank page — here: owner, Settings, tab «שימוש», with the server stopped after the page loaded: «לא ניתן לטעון את דוח השימוש» and a «נסו שוב» button show, and the other tabs still open.

## Execution Mode
- Parallel: no with plan 797 (`business-settings-tab`, same Settings page family; this plan does not touch that folder) and plans 756, 752 (`settings.page.html`, `settings-tabs.ts`; this plan adds one tab entry and one `@case`), and 798, 813, 830 (`server/routes/business.js`; this plan adds one route block at the end of the file and nothing else).
- Concurrent plans: any that touch none of those files.
- Isolated DB: no — it only reads `usageDays` and `aiUsage`; no migration.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
server/services/usage-report.js
server/routes/business.js
server/test/usage-report.test.js
server/breadcrumbs.md
src/app/pages/settings/services/usage-report.service.ts
src/app/pages/settings/services/usage-report.service.spec.ts
src/app/pages/settings/components/usage-report-tab/**
src/app/pages/settings/settings-tabs.ts
src/app/pages/settings/settings.page.ts
src/app/pages/settings/settings.page.html
src/app/pages/settings/settings.page.spec.ts
public/assets/data/dictionary.json
e2e/ui/842-1.spec.ts
docs/brain/component-families.md
docs/brain/inventory.md
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-1: preserves — only the owner (`editSettings`, owner-only) may read the report; staff and consultants get 403; the report is totals only: no money, no per-person rows, no names.
- INV-2: preserves — every query filters by the `businessId` of the signed token; it reads no master data and no other business's rows.
- INV-6: preserves — no model is called and no key is involved; the route only reads the ledger the model calls already wrote.
- INV-4: preserves — nothing is persisted; no new collection or stored shape.

## Reuse Check
- `buildUsageReport` in `server/services/usage-report.js` — family: ai-cap — rung: 2 — why: calls the existing `aggregateAiUsage` (month grouping and `kind` filter from plan 803) and adds only the `usageDays` sum next to `usage-stats.js`' readers; no second aggregation of the ledger.
- the report route block in `server/routes/business.js` — family: http — rung: 2 — why: the file already holds the owner-only reads (`/team`, `/setup-status`); one more GET, no new router.
- `usage-report-tab` — family: chip — rung: 3 — why: the fourth sibling of `team-tab`, `access-tab`, `baseline-tab`; no existing tab shows a period report. Period buttons reuse the `c-chip` style the tab row already uses; no new `.c-*` class.
- new local classes of `usage-report-tab` (component scss only, no `.c-*` class): `.usage-report-tab__title`, `.usage-report-tab__months-title`, `.usage-report-tab__grid`, `.usage-report-tab__label`, `.usage-report-tab__value`, `.usage-report-tab__months`, `.usage-report-tab__month`, `.usage-report-tab__download` — family: chip — rung: 3 — why: layout of the tab's own numbers and month rows; the period buttons use the engine `.c-chip-group`.
- CSV download — family: helpers — rung: 1 — why: `toCsv` / `downloadCsv` from `csv.util.ts` as is.
- `UsageReportService` — family: http — rung: 3 — why: same shape as `team.service.ts` in the same folder (one GET, a signal for loading/error).

## Adopt Check
- none — why: no npm package; dates are plain Israel-date strings and the CSV helper exists.

## Defaults
- loading-and-error-states — applies — how: a loader while reading, «לא ניתן לטעון את דוח השימוש» with «נסו שוב» when the read fails, a line «לא הייתה פעילות בתקופה הזו» for an all-zero period.
- empty-state-on-list — applies — how: the monthly list shows that same line when the period has no month rows.
- hints-in-tooltips — applies — how: the one-line explanation of each number (what counts as an action, why failed calls are not counted) is a shared tooltip on its label, never printed text.
- house-tooltip — applies — how: `[appTooltip]` on the labels; never a browser `title`.
- one-breakpoint-set — applies — how: the numbers sit in the tab's existing card grid; no new `@media`.
- house-keyboard-focus — applies — how: the period buttons and the download button are plain buttons with the shared focus ring; no popup is opened.
- row-action-icons — exception — why: no row action is added.
- app-list-container — exception — why: the monthly list has at most 13 rows inside the card; no scrolling list.
- anchored-popup — exception — why: no popup is added.
- live-summary — exception — why: nothing is being edited.
- unsaved-changes-on-leave — exception — why: the tab holds no form; the settings page's leave guard already ignores tabs without edits.
- confirm-destructive-action — exception — why: nothing is deleted.
- tooltip-tap-dismiss — applies — how: the shared tooltip already dismisses on tap.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As a chef who owns a kitchen, I want one page that shows how much my business really used the app last month, so that I can decide whether it is worth paying for.
- As an owner, I want to pick the period (this month, last month, last 30 or 90 days), so that I compare like with like.
- As an owner, I want to download the report as a file, so that I can keep it or show my partner or accountant.
- As an owner, I want to see how many AI calls and invoice scans my team made and how many tokens they used, so that I understand what the AI did for me.

## Functional Requirements

### Must Have (P0)
- [ ] **The read:** `GET /api/v1/business/usage-report?from=YYYY-MM-DD&to=YYYY-MM-DD` (Israel dates, both inclusive), owner only (`assertCan(req, res, 'editSettings', { type: 'businesses' })`, so staff and consultants get the standard 403), for the signed-in token's business only. Missing `from` and `to` = the last 30 days ending today (Israel). One of the two missing, a date that is not a real calendar date, `from` after `to`, or more than 366 days = 400 `{ error: 'BAD_RANGE' }`. No business in the token (a platform admin without one) = 400 the same way.
- [ ] **The answer** (`buildUsageReport(db, { businessId, from, to })` in `server/services/usage-report.js`): `{ from, to, days, actions: { writes, activeDays, activePeople }, ai: { regular: { calls, failedCalls, inputTokens, outputTokens, totalTokens }, scans: { same fields }, totalTokens }, months: [ { month, writes?, regularCalls, scans, totalTokens } ] }`.
  - `writes` = sum of `writeCount` of the business's `usageDays` documents with `date` in the range; `activeDays` = number of distinct `date` values with any document; `activePeople` = number of distinct `userId`s (a count only, no ids or names leave the server).
  - `regular` and `scans`: from `aggregateAiUsage(db, { from, to, groupBy: 'month', businessId, kind })`, summing its rows; `calls` = rows' `calls` minus `failedCalls` (the requests that gave an answer: the same thing the monthly allowance counts), `failedCalls` shown separately; tokens include failed requests, because Google used them. `ai.totalTokens` = regular plus scans.
  - `months`: one entry per `YYYY-MM` that has any AI use inside the range, sorted ascending: `regularCalls`, `scans` (both successful calls) and `totalTokens`; no per-month action count in this plan.
  - `estCostUsd` and any money field are never copied into the answer.
  - Empty period: all numbers 0 and `months: []`, status 200.
- [ ] **Safe and cheap:** the two reads use the existing indexes (`ai_usage_business_day` on `aiUsage`; `usageDays` is filtered by `businessId` and `date`); no scan of other businesses. Log `business.usage_report.failed` on a server error and answer 500 `{ error: 'Server error' }`.
- [ ] **The tab «שימוש»** (owner only, action `editSettings`, icon `activity`, last in `SETTINGS_TABS`): period buttons «החודש», «החודש שעבר», «30 הימים האחרונים» (default), «90 הימים האחרונים» computed in the Israel calendar; a card of numbers: «פעולות שנשמרו» (`writes`), «ימי פעילות» (`activeDays` of the period's days), «אנשים פעילים» (`activePeople`), «קריאות AI» (regular `calls`), «סריקות חשבוניות» (`scans.calls`), «טוקנים» (`ai.totalTokens`, thousands separators); below it, when `months` is not empty, a short list «לפי חודש» with month, AI calls, scans and tokens. Changing the period reads again; the numbers show nothing while loading except a loader; an all-zero answer shows «לא הייתה פעילות בתקופה הזו»; a failed read shows «לא ניתן לטעון את דוח השימוש» and a «נסו שוב» button.
- [ ] **The download:** «הורדת הדוח (CSV)» builds a CSV from the answer already on screen (no new request) with `toCsv`: one summary row per number (label, value) for the period, then one row per month; file name `usage-<from>-<to>.csv`. The button is disabled with the shared disabled-reason tooltip while loading or after a failed read.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- Page recipe: none — a tab inside the existing Settings page, built like `team-tab`: a `c-card` of labelled numbers, the existing `c-chip` buttons for the period, a plain list for months.
- RTL; logical properties only; no new CSS class; if the tab needs a rule it is a few lines in the component's own scss under `src/app/pages/settings/components/usage-report-tab/` (in scope).
- Dictionary keys to append (section `general`): `settings_tab_usage` («שימוש»), `usage_report_title` («שימוש בתקופה»), `usage_period_this_month` («החודש»), `usage_period_last_month` («החודש שעבר»), `usage_period_30` («30 הימים האחרונים»), `usage_period_90` («90 הימים האחרונים»), `usage_actions` («פעולות שנשמרו»), `usage_actions_hint` («כל שמירה של מוצר, מתכון, אירוע, ספק ועוד. צפייה בלבד לא נספרת.»), `usage_active_days` («ימי פעילות»), `usage_active_people` («אנשים פעילים»), `usage_ai_calls` («קריאות AI»), `usage_ai_calls_hint` («רק קריאות שנענו. קריאות שנכשלו לא נספרות.»), `usage_scans` («סריקות חשבוניות»), `usage_tokens` («טוקנים»), `usage_tokens_hint` («כמות הטקסט שה-AI קרא וכתב, כולל סריקות.»), `usage_by_month` («לפי חודש»), `usage_empty` («לא הייתה פעילות בתקופה הזו»), `usage_load_failed` («לא ניתן לטעון את דוח השימוש»), `usage_retry` («נסו שוב»), `usage_download_csv` («הורדת הדוח (CSV)»).

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Add the usage numbers of one business for a period — sums of saved actions, active days, active people from the daily usage records, and regular calls, scans and tokens from the AI ledger, never any cost — `buildUsageReport` with date checks (real calendar dates, from not after to, up to 366 days, default last 30 days) — server/services/usage-report.js
- [x] A2: Let the owner read the report and nobody else — one GET block at the end of the business routes: owner-only, caller's business only, 400 for a bad range, 500 with a log line — server/routes/business.js
- [x] A3: Test the report against a real test database — the nine cases named in Done-when, including another business's rows, staff 403 and no cost field in the answer — server/test/usage-report.test.js
- [x] A4: Give the page a small service that reads the report for a period and keeps loading and error state — same shape as the team service; spec for the URL, loading, failure and retry — src/app/pages/settings/services/usage-report.service.ts, src/app/pages/settings/services/usage-report.service.spec.ts
- [x] A5: Build the «שימוש» tab with period buttons, the numbers, the monthly list, the empty and error states and the CSV download — Israel-date periods for this month, last month, 30 and 90 days; spec for each period's dates, numbers shown, empty period, failed read and retry, and CSV rows — src/app/pages/settings/components/usage-report-tab/**
- [x] A6: Add the tab to Settings, owner only — one entry in the tab list, one `@case`, one import, one stub in the page spec — src/app/pages/settings/settings-tabs.ts, src/app/pages/settings/settings.page.ts, src/app/pages/settings/settings.page.html, src/app/pages/settings/settings.page.spec.ts
- [x] A7: Add the Hebrew words and the maps — the keys of UI/UX Notes; the new server file in `server/breadcrumbs.md`; the tab in the inventory and component families — public/assets/data/dictionary.json, server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md
- [x] A8: Write the short browser check and run every check — `e2e/ui/842-1.spec.ts` (title and the AI calls line show) with `signInQa` and a screenshot; paste outputs under Execution Notes — e2e/ui/842-1.spec.ts

## What happens when
- The owner opens the tab: the 30-day period is read at once; a loader shows until the answer arrives.
- A brand-new business: every number is 0 and «לא הייתה פעילות בתקופה הזו» shows; the download still works and writes zeros.
- The owner changes the period while a read is running: the older answer is dropped; only the last choice shows.
- The read fails: «לא ניתן לטעון את דוח השימוש» and «נסו שוב»; the download is disabled; the other tabs work.
- Staff or a consultant: no tab; a direct call to the route answers 403.
- A platform admin acting inside a business: its own actions were never recorded (existing rule), so they are not in the numbers.
- AI calls that Google refused or that failed: not in «קריאות AI», but their tokens are in «טוקנים».
- The period spans two months: the monthly list shows both; the numbers above are the sum.
- Two owners' businesses: each sees only its own rows (the token's business).

## Technical Considerations
- Dependencies: plans 796, 797 and 803 are already on the run branch (`aggregateAiUsage` with `groupBy=month` and `kind`, the scan feature list); this plan needs nothing new from them and has no `Depends-on`.
- New files needed: `server/services/usage-report.js`, `server/test/usage-report.test.js`, `src/app/pages/settings/services/usage-report.service.ts` and its spec, `src/app/pages/settings/components/usage-report-tab/` (component ts, html, spec, optional scss), `e2e/ui/842-1.spec.ts`.
- Model changes: none; the response type lives in the client service.
- Backend / API: one new read, `GET /api/v1/business/usage-report`.
- Auth and validation: `verifyToken` plus `assertCan(... 'editSettings' ...)`; the dates are validated by a strict `YYYY-MM-DD` pattern and a real-date check before any query; nothing is written.
- Security surface: the answer holds counts only: no names, ids, prompts, replies or cost; the business comes only from the token, never from the query string.
- Data / migration: none. Rows older than the retention of `usageDays` or `aiUsage` simply count as zero; the report says what the records hold.
- Project checks: log-query item; dictionary keys named above; no new Lucide icon (`activity` exists), collection or `.c-*` class; `server/breadcrumbs.md` lists the new service.

## Out of Scope
- A per-person or per-feature breakdown, a chart, and a comparison with the previous period — follow-up if the owners ask.
- Counting reads or page views as actions: only saved changes count (what `usageDays.writeCount` records today).
- The platform admin's view of the same numbers per business (the admin dashboard already has activity and the AI usage table, plans 448, 566, 803).
- Showing the platform's cost or a price per scan: the Human prices scans after the pilot (plan 803).
- Mailing the report or a scheduled monthly report.
- Plans 796, 797 and 803: the allowance rules, counters and the owner's current-month lines in the business tab.

## Critical Questions
- none — the idea, its place in run 1c and the counters it builds on were decided by the Human on 2026-12-02; the choices left (a Settings tab, a 30-day default, no cost shown, CSV only) are the simplest options and are logged as `behaviour:` decisions for the Human to grade.

## Execution Notes
- Program: pilot-readiness wave 1, run 1c. Source: program-plan.md A14. Decisions: Human 2026-12-01 / 2026-12-03.
- Reuse Check: added one line declaring the tab's local `.usage-report-tab__*` classes (the kit check asked for it).
- Evidence: `vitest run test/usage-report.test.js` → exit 0, 9 passed. `pnpm run build` → exit 0. `pnpm run lint` → exit 0 (0 errors). `pnpm run test:server` → 3410 passed; `auth-limit-dev` and `data-write-limit-off` did not start (test-server crash, exit 3221225794), rerun alone → 3 passed. `kit-checks` → ok (6 checks); `kit-manifest-check` → ok; `scope-check --arch` → ARCH ok; `--reuse` → ok; `log-query` → SKIP.
- `[ui]` item 842-1: written, not run (`e2e/ui/842-1.spec.ts`).
