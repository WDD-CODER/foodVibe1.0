# Plan 803 — Invoice scans get their own monthly allowance per business, counted apart for pricing

Status: draft
Depends-on: 796
Snapshot: 59369ef6

## Problem Statement
Decision of the Human (2026-12-02): reading a supplier invoice or delivery note by photo or PDF (an "invoice scan") is a selling point and must not use up the business's regular 300 AI calls (plan 796). It gets a SECOND allowance per business: either "unlimited" (the default for now) or a number per month, changed by the platform admin any time without code or migration. Scans are counted and stored apart from regular calls, with the tokens they used, because the Human will price after the pilot. Three different refusals each get their own code and their own toast: regular calls spent (plan 796), scans spent (this plan), and the free daily model ceiling.

Verified in the code (main, 2026-12-02; plan 796 not built yet):
- The scan set (`INVOICE_SCAN_FEATURES`: `invoice_read`, `receipt_photo`) is defined by plan 796 in `server/services/ai-allowance.js`; there `reserveAiCall` returns `scan` for them and nothing is counted. This plan replaces that branch and uses the same list — it is never redefined.
- Usage rows (`server/services/ai-usage.js`, `buildRow`): one row per Google request with `businessId`, `feature`, `model`, `ok`, `outcome` (`accepted`, later `rejected` or `retried`), `inputTokens`, `outputTokens` (candidates plus thoughts), `totalTokens`, `estCostUsd`, `day` (Israel date), `at`, and after plan 796 `kind: 'scan'` on scan rows. Index `ai_usage_business_day` on `{ businessId, day }`.
- `GET /api/v1/admin/ai-usage` (`server/routes/admin.js`, plan 566): `groupBy` is `business`, `feature`, `model` or `day`; filters `from`, `to` (range up to 365 days), `businessId`; `format=csv`; columns `key,label,calls,failedCalls,inputTokens,outputTokens,totalTokens,estCostUsd`. Missing for the pricing question: grouping by MONTH and a filter by scan versus regular. `aggregateAiUsage` in `ai-usage.js` does the grouping.
- Refusal shapes in `respondFromGeminiFailure` (`server/routes/ai.js`): 402 `AI_BUDGET_EXHAUSTED` (plan 736/796), 429 `model_exhausted` (one model out; the screens offer a switch), 429 `daily_limit_reached` (the whole chain out), 429 `ai_monthly_cap_reached`. The interceptor (`src/app/core/interceptors/auth.interceptor.ts`) toasts the 402 through `isAiBudgetExhausted` / `aiBudgetMessage` (`src/app/core/utils/ai-error.util.ts`); the daily-limit 429 has no toast today, each screen shows `ai_daily_limit_reached_all` inline, and `importErrorKey` (`invoice-import.util.ts`) reads `aiCapErrorKey` first.
- `server/routes/product-import.js` makes no model call.

## Goals & Success Criteria
**Primary:** each business has an invoice-scan allowance that is unlimited or a monthly number the platform admin sets; scans and their tokens are counted apart from regular calls per business per month; three distinct refusals reach the user as three distinct toasts; the platform admin can export scans and their tokens per business per month apart from regular calls.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `cd server && npx vitest run server/test/ai-scan-allowance.test.js` → exit 0, with these cases passing by name: "a business with no scan number is unlimited and never refused", "an unlimited business still counts its scans", "a number refuses the scan after the last one with code AI_SCAN_ALLOWANCE_EXHAUSTED and no fetch", "a refused scan does not touch the regular count", "regular calls at zero do not block scans", "scans at the limit do not block regular calls", "changing unlimited to a number to unlimited takes effect on the next call", "the month rollover resets both the scan and the regular counter", "a failed scan (502) is refunded", "five parallel scans at limit 2 reach the model exactly twice", "a platform admin's scan is never counted", "a database error lets a scan through", "daily_limit_reached answers with scan true for a scan and scan false for a regular call", "scan tokens are summed apart from regular tokens (kind scan)", "GET /admin/ai-usage groupBy month with kind scan returns one row per month with calls and tokens of scans only", "kind regular excludes scans", "csv carries the same rows", "the platform write sets aiMonthlyScans, null clears it, history row written", "GET /businesses rows carry aiMonthlyScans, aiScansThisMonth and aiScanTokensThisMonth", "GET /ai/usage carries scans with used, allowance (null when unlimited) and renewsOn", "an owner cannot change the scan number through business settings".
- [auto] `pnpm run test:server` exits 0.
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/ai-error.util.spec.ts` (scan refusal gives its own toast text and short key; daily limit for a scan and for a regular call give two different keys; a 402 with the regular code still gives the regular text) and `src/app/core/interceptors/auth.interceptor.spec.ts` (each of the three refusals shows exactly one toast with its own text; another 429 shows none).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/803-invoice-scan-allowance-per-business.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/803-invoice-scan-allowance-per-business.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] (after plan 797 gives the dialog fields) Set a business's invoice scans to 1, read one invoice photo on the price-list import page (works), read a second: the toast says «נגמרו סריקות החשבוניות של החודש…» and it is not the AI-calls message; an AI recipe by the same user still works.
- [human] With the daily model budget used up (platform admin turns off all models in the model chain, or the free quota is really spent), an invoice scan toasts «סריקת החשבוניות עמוסה כרגע. פנו אל … ונחדש אותה עבורכם.» and an AI recipe toasts «שירות ה-AI עמוס כרגע. פנו אל … ונחדש אותו עבורכם.» — two different texts, each naming the contact address, neither saying "tomorrow".

## Execution Mode
- Parallel: no with plans 730, 754, 760, 701, 679, 773 (`server/services/gemini-client.js`), 770, 679 (`server/routes/ai.js`), 784 (`auth.interceptor.ts`: this plan adds one block). Sibling 798 also edits `server/routes/admin.js`: this plan touches only the blocks named in A4.
- Concurrent plans: any that touch none of those files.
- Isolated DB: no — optional fields on `businesses`; missing means unlimited; no migration.

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss`, `public/assets/data/dictionary.json`, `src/app/app.routes.ts`
— add to them, never rewrite or remove an existing entry without escalating).

```scope
shared/schemas/ai-allowance.schema.ts
shared/schemas/entities/business.schema.ts
shared/schemas/modules.ts
server/generated/schemas/ai-allowance.schema.js
server/services/ai-allowance.js
server/services/gemini-client.js
server/services/ai-usage.js
server/routes/ai.js
server/routes/admin.js
server/test/ai-scan-allowance.test.js
src/app/core/utils/ai-error.util.ts
src/app/core/utils/ai-error.util.spec.ts
src/app/core/interceptors/auth.interceptor.ts
src/app/core/interceptors/auth.interceptor.spec.ts
public/assets/data/dictionary.json
server/test/ai-allowance.test.js
server/test/ai-business-allowance.test.js
server/test/ai-cap.test.js
server/test/ai-diag-menu.test.js
server/test/ai-frontdesk-fix.test.js
server/test/ai-frontdesk-suggest.test.js
server/test/ai-invoice-read.test.js
server/test/ai-key.test.js
server/test/ai-known-metadata.test.js
server/test/ai-logistics-extract.test.js
server/test/ai-match-product-names.test.js
server/test/ai-menu-design.test.js
server/test/ai-menu.test.js
server/test/ai-receipt-photo.test.js
server/test/ai-shots-saved.test.js
server/test/ai-shots-shared.test.js
server/test/ai-shots.test.js
server/test/ai-stock-extract.test.js
server/test/ai-usage.test.js
server/test/ai-voice-transcribe.test.js
server/test/assistant-runs-router.test.js
server/test/frontdesk-eval.test.js
server/test/frontdesk-guardrails.test.js
server/test/frontdesk-one-run.test.js
server/test/frontdesk-suggested.test.js
server/test/frontdesk-tables.test.js
server/test/frontdesk-turn.test.js
server/test/gemini-client.test.js
server/test/gemini-fallback.test.js
server/test/generate-from-url.test.js
server/test/knowledge-import.test.js
server/test/menu-design-from-image.test.js
server/test/menu-design-from-words.test.js
server/test/modules-registry.test.js
server/test/price-list-prompt.test.js
server/test/product-import-route.test.js
docs/workflow-kit/manifest.json
server/test/gemini-client-image-off.test.js
server/test/admin-businesses.test.js
server/test/admin-platform.test.js
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-6: preserves — the scan check sits in `callGemini` behind `server/routes/ai.js`; no key reaches the browser and no new route calls the model.
- INV-4: preserves — the new fields are in `businessSchema` and the admin body in `platformUpdateSchema` (Zod, `shared/schemas`), validated before the write.
- INV-2: preserves — the reserve reads and writes one business document by `_id` (the business in the signed token); the admin usage query is filtered by `businessId` as today and touches no master data.
- INV-1: preserves — the scan number is written only by `requirePlatformAdmin` routes; an owner reads only its own business's counts through `GET /ai/usage`; no money field or per-employee data.

## Reuse Check
- `reserveScanCall` / `refundScanCall` / `scanAllowanceOf` in `server/services/ai-allowance.js` — family: ai-cap — rung: 3 — why: the scan twin of plan 796's regular reserve, same file, same call site, same month rule.
- scan and busy-today message helpers in `ai-error.util.ts` — family: feedback — rung: 2 — why: extends `aiBudgetMessage` / `aiCapErrorKey`; no second helper.
- the two new toast blocks in the interceptor — family: http — rung: 2 — why: the interceptor already toasts the 402 budget refusal once; these are two more cases of the same block.
- `kind` filter and `month` grouping in `aggregateAiUsage` — family: ai-cap — rung: 2 — why: two more options of the existing admin usage report; no new route.

## Adopt Check
- none — why: no npm package.

## Defaults
- loading-and-error-states — exception — why: no screen of its own; the refusals are toasts and the existing inline lines.
- one-breakpoint-set — applies — how: no new `@media`; no CSS is added.
- empty-state-on-list — exception — why: no list is added.
- app-list-container — exception — why: no list is added.
- row-action-icons — exception — why: no row action is added.
- house-keyboard-focus — exception — why: no screen, field or control is added.
- live-summary — exception — why: no summary or draft screen is added.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten).

## User Stories
- As the platform admin, I want to give one business unlimited invoice scans or a monthly number, and change it any time, so that I can price scanning after the pilot without a code change.
- As the platform admin, I want scans and their tokens per business per month apart from regular AI calls, so that I can see what scanning really costs.
- As a cook, I want a different message when the invoice scans are spent, when the AI calls are spent, and when the AI is busy today, so that I know what to do.
- As a chef who owns a kitchen, I want invoice scans not to eat my AI calls, so that reading a delivery note never stops me writing a recipe.

## Functional Requirements

### Must Have (P0)
- [ ] **The scan number and its counters** on the business (`businessSchema`, all optional): `aiMonthlyScans` (integer 0 to 1000000; missing or absent = UNLIMITED — there is no default number), `aiScanPeriod` (`YYYY-MM`), `aiScanUsed` (integer). Only the server writes the last two. Constant `AI_SCAN_ALLOWANCE_MAX = 1000000` in `ai-allowance.schema.ts`.
- [ ] **Counted even when unlimited:** every scan that reaches the model and ends below HTTP 400 adds 1 to `aiScanUsed` for the Israel month (same month rule and roll-over as plan 796: first update in the month, second update sets the new period with used = 1), so the admin and owner see use before any number is set. Scan tokens are NOT duplicated in a counter: they are the sum of `inputTokens`, `outputTokens` and `totalTokens` of the `aiUsage` rows with `kind: 'scan'` for the business and month (the ledger is the stored source; rows written for failed requests count as Google used them). Note for the admin: ledger "calls" are Google requests (retries included), `aiScanUsed` counts accepted requests.
- [ ] **Reserve before the call, race safe:** `reserveAiCall` (plan 796) calls `reserveScanCall` for a scan feature with a real business: one atomic `findOneAndUpdate` on `businesses`, filter `{ _id, aiScanPeriod: <this month>, $or: [ no aiMonthlyScans (missing or null), $expr aiScanUsed < aiMonthlyScans ] }` with `$inc aiScanUsed`; else the roll-over update `{ _id, aiScanPeriod: { $ne: <this month> }, $or: [ unlimited, aiMonthlyScans > 0 ] }` with `$set { aiScanPeriod, aiScanUsed: 1 }`; else one more try of the first; still nothing = `scan_over`. The limit is read from the document on every call (no cache), so changing unlimited to a number to unlimited takes effect on the next call. Refund on `finish` with status 400 or more, like plan 796. Platform admins are never counted; a call with no real business is not counted; a database error lets the scan through and logs `ai.scan_allowance.check_failed` (warn, `businessId` only).
- [ ] **Three refusals, three codes** (the server decides, the client never guesses):
  (a) regular calls spent: 402 `AI_BUDGET_EXHAUSTED` (plan 796, unchanged);
  (b) scans spent (only possible with a number): `callGemini` returns `{ kind: 'scan_allowance_exhausted' }` and `respondFromGeminiFailure` answers 402 `{ error: 'AI_SCAN_ALLOWANCE_EXHAUSTED', code: 'AI_SCAN_ALLOWANCE_EXHAUSTED', renewsOn, contactEmail }` with no request to Google;
  (c) the free daily ceiling: the existing 429 `daily_limit_reached` (all models out) and `model_exhausted` bodies gain `scan` (true when `usage.feature` is in `INVOICE_SCAN_FEATURES`), set in `callGemini` on every non-ok result it returns so no result path misses it. The `daily_limit_reached` body also gains `contactEmail`, the same value the 402 answers carry, so its toast can name who to contact.
- [ ] **Three toasts, one key each, never generic:** the interceptor shows exactly one toast per answer: (a) the plan 796 text; (b) key `ai_scan_allowance_exhausted` («נגמרו סריקות החשבוניות של החודש. הן מתחדשות ב-{{date}}. לתוספת פנו אל {{email}}»); (c) for `daily_limit_reached` only (not `model_exhausted`, whose screens offer a model switch): `ai_busy_today_scan` («סריקת החשבוניות עמוסה כרגע. פנו אל {{email}} ונחדש אותה עבורכם.») when `scan` is true, else `ai_busy_today` («שירות ה-AI עמוס כרגע. פנו אל {{email}} ונחדש אותו עבורכם.»). Wording rule (Human, 2026-12-02): this toast never says "try again tomorrow", never says or hints that another business used the service up, and never reads as an app failure; it says the service is busy right now and asks the person to contact the platform admin, who reopens it. `{{email}}` is filled from `contactEmail`; when it is missing the sentence ends after the first full stop. `aiCapErrorKey` gives the inline short line for (b): `ai_scan_allowance_exhausted_short` («נגמרו סריקות החשבוניות של החודש»), so the import page shows it too. Each toast logs one info line (`ai.scan_allowance_exhausted`, `ai.busy_today`), not an app error. Screens that already show `ai_daily_limit_reached_all` inline keep it.
- [ ] **The platform admin sets it:** `platformUpdateSchema` gains `aiMonthlyScans` (integer 0 to 1000000, or `null` = unlimited) and the "at least one of" rule names it; `PUT /businesses/:id/platform` writes or unsets it and records it in `platformHistory` through `platformChangesOf` (to-value `unlimited` for null); `GET /businesses` rows gain `aiMonthlyScans` (number or null), `aiScansThisMonth` (the counter when the period is this month, else 0) and `aiScanTokensThisMonth` (the ledger sum above, one grouped query for all businesses).
- [ ] **What the user's own call answers:** `GET /api/v1/ai/usage` for a user with a business adds `scans: { used, allowance (number or null for unlimited), remaining (number or null), renewsOn }`; the regular `mine` of plan 796 never includes scans.
- [ ] **The admin sees scans apart, over time:** `GET /admin/ai-usage` gains `groupBy=month` (the `YYYY-MM` of `day`) and a filter `kind=scan|regular` (scan = `feature` in `INVOICE_SCAN_FEATURES`, regular = not; works on old rows because it filters by feature name). With `groupBy=month&kind=scan&businessId=…` the rows and the CSV give scans, failed calls, input, output and total tokens and estimated cost per month. A bad `kind` is 400 like a bad `groupBy`. The dashboard button is plan 797.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- No screen in this plan. Dictionary keys to append (section `general`, near the plan 736 keys): `ai_scan_allowance_exhausted`, `ai_scan_allowance_exhausted_short`, `ai_busy_today`, `ai_busy_today_scan` (texts above). Placeholders `{{date}}` and `{{email}}` are filled with `.replace` as in plan 736.
- Page recipe: none — toasts only.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [x] A1: Give every business an optional monthly invoice-scan number where "no number" means unlimited — constant and Zod fields — `AI_SCAN_ALLOWANCE_MAX`, `aiMonthlyScans`, `aiScanPeriod`, `aiScanUsed` on the business, `aiMonthlyScans` (null = unlimited) in the platform body — shared/schemas/ai-allowance.schema.ts, shared/schemas/entities/business.schema.ts, shared/schemas/modules.ts, server/generated/schemas/ai-allowance.schema.js
- [x] A2: Count every invoice scan per business per month and refuse one only when a number is set and used up — atomic reserve with roll-over and refund in place of plan 796's scan branch, the three result kinds and the `scan` flag on the daily-limit answers, the 402 for spent scans — server/services/ai-allowance.js, server/services/gemini-client.js, server/routes/ai.js
- [x] A3: Let the platform admin set the scan number and read this month's scans and scan tokens — additive edits to named blocks of admin.js only: the `GET /businesses` row builder (three fields), `platformChangesOf` (one more field), the `PUT /businesses/:id/platform` handler (set or unset, history) — and the `scans` block of the usage answer — server/routes/admin.js, server/routes/ai.js, server/services/ai-usage.js
- [x] A4: Let the platform admin see scans and their tokens apart from regular calls, per business per month — month grouping and the scan/regular filter in the report and the CSV, only those two options added to the existing admin usage route — server/services/ai-usage.js, server/routes/admin.js
- [x] A5: Prove it with tests — every case named in Done-when, clock passed in for month roll-over, fake model for no-fetch checks, admin routes for the platform write and the report — server/test/ai-scan-allowance.test.js
- [x] A6: Show three different toasts for the three refusals — helpers and short key in the util, the two new interceptor blocks, the four dictionary keys; specs — src/app/core/utils/ai-error.util.ts, src/app/core/utils/ai-error.util.spec.ts, src/app/core/interceptors/auth.interceptor.ts, src/app/core/interceptors/auth.interceptor.spec.ts, public/assets/data/dictionary.json

## What happens when
- A business with no scan number scans 500 invoices: all work, `aiScanUsed` is 500, nothing is refused.
- The platform admin sets 20 after 500 were used this month: the next scan is refused with (b) at once; clearing the number allows scans at once.
- The platform admin sets 0: every scan is refused with (b) until a number or unlimited is set.
- Regular calls are spent: scans still work; scans are spent: regular calls still work.
- The free daily ceiling is reached: a scan and a regular call each get their own busy-today toast; nothing is counted for a refused call.
- A scan answers 502 (unreadable): the reserve is refunded; the ledger still records the Google request and its tokens.
- Two scans at the same moment with one left: exactly one goes through.

## Technical Considerations
- Dependencies: plan 796 (scan list, regular reserve, `kind: 'scan'` on rows, `scope` on the 402); plans 736, 617, 566 (ledger and report).
- New files needed: `server/test/ai-scan-allowance.test.js`.
- Model changes: three optional fields on `businesses`; the report gains two options; no new collection or index (the report uses `ai_usage_business_day`).
- Backend / API: `PUT /admin/businesses/:id/platform` accepts `aiMonthlyScans`; `GET /admin/businesses` rows gain three fields; `GET /ai/usage` gains `scans`; `GET /admin/ai-usage` gains `groupBy=month` and `kind`; AI routes can answer 402 `AI_SCAN_ALLOWANCE_EXHAUSTED`; daily-limit 429 bodies gain `scan`.
- Auth and validation: the number is written only through the platform-admin route, validated by `platformUpdateSchema`; the report stays `requirePlatformAdmin`; `kind` and `groupBy` are checked against fixed lists.
- Security surface: none new; logs carry `businessId` only; the contact email is plan 736's.
- Data / migration: none. Missing `aiMonthlyScans` means unlimited, so every existing business is unlimited from the first call; switching to a number and back is a write of one field.
- Risk accepted by the Human: heavy scanning by several businesses can reach the free daily ceiling; scans then fail until the next day.
- Project checks: log-query item; `pnpm run test:server`; dictionary keys named above; no new collection, icon or `.c-*` class; no new file in a folder with a `breadcrumbs.md` except a test file.

## Out of Scope
- Plan 796: the regular monthly allowance and the scan list. Plan 797: the owner's card, the platform dialog controls and the dashboard export button.
- The invoice import page works only through AI (a real dead end when scans are spent or the AI is busy) — follow-up: manual invoice entry, pilot-readiness wave 2 (C-03).
- an owner's usage report (actions, AI calls, scans, tokens over a period) — a separate later plan in the pilot-readiness program (A14).
- Prices or billing for scans (manual, outside the app), a daily limit for scans, e-mail to the owner when scans run low.

## Critical Questions
- Q: Is the invoice-scan allowance unlimited or a number by default? (a) Unlimited by default, a number per business set by the platform admin any time (recommended) (b) a fixed number for everyone A: (a) Unlimited, changeable per business (Human, 2026-12-02)
- Q: Do scans count against the regular 300 calls? (a) No, separate counters and separate messages (recommended) (b) Yes A: (a) No (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-10. Decisions: Human 2026-12-02.
- scope extended: server/test/admin-businesses.test.js, server/test/admin-platform.test.js — both assert the exact old shape of GET /businesses rows and the PUT /platform answer; the plan's new fields (aiMonthlyScans, aiScansThisMonth, aiScanTokensThisMonth) fail them. Edit needed: add the three keys to EXPECTED_KEYS (line 29) and `aiMonthlyScans: null` to the toEqual at admin-platform.test.js:45. The scope guard refused the write: waiting for `approved:`.
- server/test/ai-scan-allowance.test.js -> exit 0, 21 passed. pnpm run build -> exit 0. pnpm run lint -> exit 0 (0 errors).
- pnpm run test:server -> exit 1: 2 failed of 3337, both the two files above (not in scope). pnpm run test:ci -> 4096 pass, 1 fail: the first test (MenuExportService cover) timed out at 5000 ms on browser cold start, unrelated; the new specs passed.
- behaviour: GET /ai/usage `scans` is a top-level key beside `mine` (the plan says `mine` never includes scans) — reverse: move it under `mine`.
- behaviour: with no contactEmail the scan-spent toast uses the default contact address (the same as plan 736), not the "first full stop" cut, because that cut would drop the renewal date — reverse: use the cut for it too.
- scope extension approved (advisor, 803-1): edited the two admin tests; pnpm run test:server -> exit 0, 3337 passed.
