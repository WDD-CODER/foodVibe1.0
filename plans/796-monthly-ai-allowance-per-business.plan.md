# Plan 796 — A monthly AI allowance per business that renews, set by the platform admin

Status: draft
Depends-on: none
Snapshot: 10f1788c

## Problem Statement
The pilot has three paying businesses sharing one free Gemini key. Today the limit is per USER and for life (plan 736: 100 calls, then "contact the platform owner"). A business with five staff gets 500 calls in all and never more; nothing renews and the admin raises numbers one user at a time. The pilot needs one number per BUSINESS that renews every month, that the platform admin can change per business, and a clear message for staff when it is spent. The screens that show it (owner's card, admin dialog field, the business wording of the calls-left line) are plan 797. Decision of the Human (2026-12-02): reading a supplier invoice or delivery note by photo or PDF is NOT counted against the 300 — unlimited invoice scanning is a selling point against competitors who cap scans.

Verified in the code (main, 2026-12-02):
- Per-user lifetime allowance: `shared/schemas/ai-allowance.schema.ts` (`AI_DEFAULT_ALLOWANCE = 100`), `server/services/ai-allowance.js` (`reserveAiCall`, `refundAiCall`, `allowanceOf`, `trackAiAllowance`), reserved inside `callGemini` (`server/services/gemini-client.js`) right before the first request to Google, refunded on `finish` when the answer was 400 or more. Refusal: HTTP 402 `{ code: 'AI_BUDGET_EXHAUSTED', contactEmail }` from `respondFromGeminiFailure` (`server/routes/ai.js`). Platform admins are never counted.
- Monthly token cap per business (plan 617): `server/services/ai-cap.js`, `businesses.aiMonthlyTokenCap`, refusal 429 `ai_monthly_cap_reached`. It counts tokens, no business has one by default. It stays as it is.
- Calls left in the AI windows: `aiCallsLeftLine` and `GeminiUsage.mine` (`src/app/core/utils/gemini-usage.util.ts`), filled from `GET /api/v1/ai/usage` (`myAllowance` in `server/routes/ai.js`).
- Platform admin: `GET /api/v1/admin/businesses` rows carry `aiMonthlyTokenCap` and `aiTokensThisMonth`; `PUT /api/v1/admin/businesses/:id/platform` (body `platformUpdateSchema`, `shared/schemas/modules.ts`) writes the cap with a `platformHistory` row (`platformChangesOf`). `GET /api/v1/admin/ai-usage` already groups the ledger by business, feature, model or day (plan 566).
- Model chain (plan 395, `MODEL_DAILY_BUDGETS` in `gemini-client.js`): 500 + 500 (`gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`) and 20 each for five other models. The code holds NO per-minute number; the only per-minute guard is the app's `aiLimiter` (20 requests per 15 minutes per user).

### The free-tier arithmetic (why 300)
- Daily ceiling of the chain: 500 + 500 + 5 x 20 = 1,100 Google requests a day.
- One counted request can make more than one Google request (plan 614 retries, the recipe route's second attempt). Assumed factor 1.3 (an assumption; the `aiUsage` ledger gives the real ratio after the first pilot week): 1,100 / 1.3 = about 845 counted requests a day.
- Keep 30% for the platform admin, demos and bad days: 845 x 0.7 = about 590, call it 600 a day for the whole pilot.
- Three businesses, 30 days: 300 each = 3 x 300 / 30 = 30 a day = 5% of the 600. (150 would be 15 a day, 2.5%; 600 would be 60 a day, 10%.) A kitchen making 3 to 10 AI calls a working day uses 60 to 220 a month, so 300 is a busy month with room. The Human chose 300 (2026-12-02); the platform admin can change one business any time.
- One counted call = one request that reaches the model and ends below HTTP 400 (the plan 736 rule, kept).

## Goals & Success Criteria
**Primary:** every business gets 300 counted AI calls per Israel calendar month that renew on the 1st; the platform admin changes the number per business through the existing platform route; when it is spent every counted AI request is refused before the model is called with a message that says it renews and staff can carry on by hand. Invoice and delivery-note scans (the exempt set below) are never counted and never refused by the allowance.

- [auto] `pnpm run build` exits 0; `pnpm run lint` exits 0.
- [auto] `cd server && npx vitest run test/ai-business-allowance.test.js` → exit 0, with these cases passing by name: "default is 300 for a business with no number", "the 301st call of a month is 402 with no fetch", "a new month starts again at zero", "five parallel calls with allowance 2 reach the model exactly twice", "a 502 answer is refunded", "a platform admin is never counted", "a database error lets the call through", "a user whose lifetime 100 is used up still works inside a business with calls left (switch-over)", "a user with no business keeps the lifetime rule", "GET /ai/usage mine carries scope business, used, allowance and renewsOn", "an owner cannot change the number through business settings", "an invoice read with the allowance at zero still succeeds", "an invoice read does not lower the remaining count", "a receipt photo read with the allowance at zero still succeeds", "a non-scan call (parse-price-list, generate) at zero still gets 402", "a request body field cannot make another feature exempt", "an exempt call still stops at the monthly token cap (429 ai_monthly_cap_reached)", "an exempt call's usage row carries allowanceExempt true and a counted call's does not".
- [auto] `cd server && npx vitest run test/admin-platform.test.js` → exit 0, including "platform write sets aiMonthlyCalls, null clears it, history row written" and "GET /businesses rows carry aiMonthlyCalls and aiCallsThisMonth".
- [auto] `pnpm run test:server` exits 0.
- [auto] `pnpm run test:ci` exits 0, including `src/app/core/utils/ai-error.util.spec.ts` and `src/app/pages/inventory/components/product-import/invoice-import.util.spec.ts` (a file scan answered 429 gives the key `invoice_scan_busy_today`; a pasted-text list answered 429 keeps `ai_daily_limit_reached_all`; the token cap keeps its own key).
- [auto] `node scripts/scope-check.mjs --arch --plan=plans/796-monthly-ai-allowance-per-business.plan.md` prints `ARCH: ok`; `node scripts/scope-check.mjs --reuse --plan=plans/796-monthly-ai-allowance-per-business.plan.md` exits 0.
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries (or `SKIP: no database configured`).
- [human] As staff of a business whose platform number was set to 2 (use the platform route or the database; the dialog field arrives in plan 797): make two AI recipes, both work; the third shows the toast «מכסת ה-AI החודשית של העסק הסתיימה ותתחדש ב-…» and the recipe window shows «מכסת ה-AI החודשית של העסק הסתיימה — אפשר להמשיך ידנית»; the add-recipe button of the page still works by hand.
- [human] With that same business at 2 of 2 used, open the price-list import page and read one invoice photo or PDF: it is read as normal and the AI window's calls-left count does not change.
- [human] A user who had used up the old 100 lifetime calls signs in as staff of a business with calls left and makes an AI recipe: it works (no «מכסת השימוש שלך ב-AI הסתיימה»).

## Execution Mode
- Parallel: no with plans 730, 754, 760, 701, 679, 773 (they edit `server/services/gemini-client.js`) and 770, 679 (`server/routes/ai.js`); the change sits in one block of `callGemini` and one case of `respondFromGeminiFailure`, so a rebase is a small textual merge. Sibling 798 also edits `server/routes/admin.js`: this plan touches only the three blocks named in A4.
- Concurrent plans: any that touch none of those files.
- Isolated DB: no — three optional fields on `businesses` (missing means the default); no migration.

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
server/routes/ai.js
server/routes/admin.js
server/services/ai-usage.js
server/test/ai-business-allowance.test.js
server/test/ai-allowance.test.js
server/test/admin-platform.test.js
src/app/core/utils/ai-error.util.ts
src/app/core/utils/ai-error.util.spec.ts
src/app/pages/inventory/components/product-import/invoice-import.util.ts
src/app/pages/inventory/components/product-import/invoice-import.util.spec.ts
public/assets/data/dictionary.json
```

## Read Scope

Entire repo. Analysis and architectural suggestions are expected.

## Escalation Protocol

Thinking outside the box is expected; writing outside it requires explicit consent. If a
Worker needs a file outside the `## Read-Write Scope` above: STOP, tell the Human the file,
the exact change, and why it can't be done in-scope; offer `approved: <path>`; then
append the path to the scope block above and retry.

## Architecture Impact
- INV-6: preserves — the business number is checked inside `callGemini`, reached only through `server/routes/ai.js`; no key reaches the browser and no new route calls the model.
- INV-4: preserves — the new business fields are in `businessSchema` and the admin body in `platformUpdateSchema` (Zod, `shared/schemas`), validated by the admin route before the write.
- INV-2: preserves — `ai-allowance.js` reads and writes one business document by `_id` (the business in the token the server signed, never one the request names); nothing is copied between businesses and master data is untouched.
- INV-1: preserves — the number is written only by `requirePlatformAdmin` routes; an owner or staff member can read the business's own counts but never change them; the platform admin acting in a business is still never counted. No money field or per-employee data is involved.

## Reuse Check
- `reserveBusinessCall` / `refundBusinessCall` / `businessAllowanceOf` in `server/services/ai-allowance.js` — family: ai-cap — rung: 3 — why: the business twin of the existing per-user reserve, in the same file and called at the same point in `callGemini`; no new file.
- message keys by scope in `ai-error.util.ts` — family: feedback — rung: 2 — why: extends `aiBudgetMessage` / `aiCapErrorKey`; no second helper.

## Adopt Check
- none — why: no npm package; Node and MongoDB built-ins (`findOneAndUpdate`, `Intl`) do the job.

## Defaults
- loading-and-error-states — exception — why: no screen of its own; the AI windows keep their existing error line and toast, only the wording is chosen by scope.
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
- As a cook on staff, I want a clear message when the business's AI calls are spent that says it renews next month and that I can carry on typing by hand, so that I do not think the app is broken.
- As the platform admin, I want to set a different monthly number for one business, so that a bigger kitchen gets more without touching the others.
- As the platform admin, I want a business's AI month to renew by itself, so that I do not reset counters.
- As a chef who owns a kitchen, I want my staff's AI use counted against one business number, so that one cook cannot be locked out by a lifetime limit I cannot change.

## Functional Requirements

### Must Have (P0)
- [ ] **The number and its counters** on the business (`businessSchema`, all optional): `aiMonthlyCalls` (integer 0 to 100000; missing = `AI_BUSINESS_DEFAULT_MONTHLY_CALLS` = 300 exported from `ai-allowance.schema.ts`), `aiMonthPeriod` (`YYYY-MM`, the Israel month the count belongs to), `aiMonthUsed` (integer). Missing counters read as 0 used. Only the server writes the last two.
- [ ] **What counts and when it renews:** one counted call per request that reaches the model and ends below HTTP 400 (retries inside one request count once), as in plan 736. The month is the Israel calendar month (`jerusalemDate`, as plan 617), so it renews on the 1st with no job: the first call of a new month starts the count again.
- [ ] **The exempt set (invoice and delivery-note scans), defined in ONE place:** `ALLOWANCE_EXEMPT_FEATURES` in `server/services/ai-allowance.js`, a frozen list beside the reserve: `invoice_read` (`POST /api/v1/ai/invoices/read`, `server/routes/ai/invoices.js`: a photo or PDF of a supplier invoice or delivery note) and `receipt_photo` (`POST /api/v1/ai/parse-receipt-photo`, `server/routes/ai.js`: a photo of a receipt or price list). Not exempt: `parse_price_list` (a pasted list is text, not a scan), `menu_prices_parse` (menu text) and every other feature. `server/routes/product-import.js` (`apply`, `resolve`, `price-rises`) makes no model call, so it has nothing to exempt. The test is on `usage.feature`, which each route sets from a constant after `usageOf(req)` — never from the request body, a header or a query — so a client cannot widen the list; a test sends `feature` and `allowanceExempt` fields in the body of a counted route and still gets 402 at zero.
- [ ] **What exempt means:** `reserveAiCall` returns `exempt` before touching any counter: nothing is reserved, nothing is refunded, no 402 from the allowance, the count shown to users does not move. Everything else still applies to a scan: plan 617's monthly token cap, the model daily budgets and fallback, `aiLimiter` and the invoice limiter, auth and the module gates. The usage row (`buildRow` in `server/services/ai-usage.js`) gets `allowanceExempt: true` for these features (it reads the same list) so the admin view and CSV can tell scans from counted calls.
- [ ] **When the free daily ceiling stops a scan:** the existing path is the 429 from `respondFromGeminiFailure` (`model_exhausted` when the chosen model is out, `daily_limit_reached` when the whole chain is out). The import page already turns any 429 into `ai_daily_limit_reached_all` through `importErrorKey` (`invoice-import.util.ts`). For a file scan (`fromFile`) a 429 that is not the token cap now gives the new key `invoice_scan_busy_today` («סריקת החשבוניות עמוסה היום. נסו שוב מחר.»); a pasted list keeps the old key. The allowance message is never shown for a scan, because the allowance never refuses one.
- [ ] **Reserve before the call, race safe:** `reserveAiCall` (same function, same call site in `callGemini`) takes the business: with a real `usage.businessId` (not missing, `__platform__` or `__master__`) it reserves on the business, otherwise it keeps the plan 736 per-user rule unchanged. The business reserve is one atomic `findOneAndUpdate` on `businesses`: first `{ _id, aiMonthPeriod: <this month>, $expr: used < allowance }` with `$inc aiMonthUsed`; if nothing matched, a second `{ _id, aiMonthPeriod: { $ne: <this month> }, $expr: allowance > 0 }` with `$set { aiMonthPeriod: <this month>, aiMonthUsed: 1 }`; if still nothing, one more try of the first (a parallel call may just have started the month); still nothing = `over`. No business document = `no_business`, the call goes on. The month is a parameter (`now`) so tests pass the clock.
- [ ] **Refund:** a reserved request that ends with 400 or more gives the call back (`$inc -1` only where the period is the reserved one and the count is above 0), like plan 736's refund on `finish`.
- [ ] **Platform admins are never counted**, acting in a business or not. A consultant acting in a business spends that business's number.
- [ ] **A database error never blocks AI:** a failed reserve logs `ai.allowance.check_failed` (warn, `businessId` only) and the call goes on; with Mongo not connected the check is skipped.
- [ ] **Switch-over of the old lifetime counters (read-time rule, no migration):** `users.aiAllowance` and `users.aiCallsUsed` are not read, changed or reset for a call with a real business; they stay stored as history. The per-user lifetime rule (default 100, the admin's per-user raise) applies only to a call with no real business. So a user who used up the old 100 works again the moment the business has calls left. Existing businesses need no write: they start every month at 0 used and 300 allowed.
- [ ] **The refusal answer:** the 402 `AI_BUDGET_EXHAUSTED` body gains `scope` (`'business'` or `'user'`) and, for business, `renewsOn` (`YYYY-MM-01` of the next Israel month). The contact line stays. Plan 617's 429 token cap is unchanged.
- [ ] **What the browser shows:** `aiBudgetMessage` and `aiCapErrorKey` choose the business wording when `scope` is `business` (toast: the month is spent, renews on {{date}}, you can keep entering by hand, to get more write to {{email}}; inline short line: the business's AI month is spent). A 402 without `scope` keeps the old wording. The date is shown short with the app's existing date formatter.
- [ ] **Calls left for everybody in the business:** `GET /api/v1/ai/usage` `mine` for a user with a business becomes `{ allowance, used, remaining, unlimited, scope: 'business', renewsOn }` with the business numbers (used = 0 when the stored period is not this month); a user with no business keeps today's per-user `mine`. Until plan 797 changes the wording, the AI windows keep showing the existing line with the business numbers. The numbers never include scans.
- [ ] **The platform admin sets it:** `platformUpdateSchema` gains `aiMonthlyCalls` (integer 0 to 100000, or `null` = back to the default) and the "at least one of" rule names it; `PUT /businesses/:id/platform` writes or unsets it and records it in `platformHistory` through `platformChangesOf`; `GET /businesses` rows gain `aiMonthlyCalls` (stored value or null) and `aiCallsThisMonth`. The platform dialog field is plan 797.

### Should Have (P1)
- [ ] none.

### Nice to Have (P2)
- [ ] none.

## UI/UX Notes
- No screen in this plan. Dictionary keys to append in `public/assets/data/dictionary.json` (section `general`, near `ai_budget_exhausted`): `ai_budget_business_exhausted` («מכסת ה-AI החודשית של העסק הסתיימה ותתחדש ב-{{date}}. אפשר להמשיך להזין ידנית. לתוספת פנו אל {{email}}»), `ai_budget_business_exhausted_short` («מכסת ה-AI החודשית של העסק הסתיימה — אפשר להמשיך ידנית»), `invoice_scan_busy_today` («סריקת החשבוניות עמוסה היום. נסו שוב מחר.»). Placeholders are filled with `.replace('{{x}}', …)` as plan 736 does.
- Page recipe: none — no page or frame is added or changed; the AI windows and toasts keep their layout.

## Atomic Sub-tasks

These are the plan's milestones: a Worker does them in order and ticks each one after it is checked.

- [ ] A1: Give every business a monthly AI number with a default of 300 that both sides read — constants and Zod fields — `AI_BUSINESS_DEFAULT_MONTHLY_CALLS`, `aiMonthlyCalls`, `aiMonthPeriod`, `aiMonthUsed` on the business, `aiMonthlyCalls` in the platform body and its "at least one" rule — shared/schemas/ai-allowance.schema.ts, shared/schemas/entities/business.schema.ts, shared/schemas/modules.ts, server/generated/schemas/ai-allowance.schema.js
- [ ] A2: Count AI calls against the business each month and refuse the next one before the model is called, except invoice scans — atomic reserve with month roll-over and refund, the one frozen exempt list beside it, the exempt mark on usage rows, per-user rule kept for calls with no business, `scope` and `renewsOn` in the 402 — server/services/ai-allowance.js, server/services/gemini-client.js, server/services/ai-usage.js, server/routes/ai.js
- [ ] A3: Prove the counting and the switch-over with tests — default 300, 301st refused with no fetch, new month restarts at zero (clock passed in), five parallel calls at allowance 2 reach the model twice, 502 refunded, platform admin and database-error cases, old lifetime counter at 100 still works in a business, no-business user keeps the old rule, an owner cannot change the number through business settings; the scan cases named in Done-when (zero allowance still reads, count not lowered, non-scan at zero is 402, no widening by a body field, token cap still applies, usage row marked); existing per-user tests that call with a business get a no-business user or the new holder — server/test/ai-business-allowance.test.js, server/test/ai-allowance.test.js
- [ ] A4: Let the platform admin set each business's monthly number and read it back — additive edits to three blocks of admin.js only: the `GET /businesses` row builder (two fields), `platformChangesOf` (one more field) and the `PUT /businesses/:id/platform` handler (destructure, set or unset, history); tests for set, null clears, history row, row fields — server/routes/admin.js, server/test/admin-platform.test.js
- [ ] A5: Show the right message when counted calls run out and when the daily ceiling stops an invoice scan — `mine` with scope business and renewal date on the usage answer, message keys chosen by scope, the plain «scanning is busy today» message for a file scan, the dictionary keys; specs for both utils — server/routes/ai.js, src/app/core/utils/ai-error.util.ts, src/app/core/utils/ai-error.util.spec.ts, src/app/pages/inventory/components/product-import/invoice-import.util.ts, src/app/pages/inventory/components/product-import/invoice-import.util.spec.ts, public/assets/data/dictionary.json

## What happens when
- Two staff members fire AI with one call left: the atomic update lets exactly one through; the other gets the 402 and the message.
- The first AI call of a new month: the second update sets the new month and used = 1; later calls use the first update.
- The platform admin lowers the number below what was used (50 allowed, 80 used): the next call is refused; nothing is reset.
- The platform admin sets 0: AI is off for that business until a number is set (same message).
- The platform admin clears the number: the default 300 applies at once.
- Mongo is down: AI is not blocked by the allowance.
- The platform admin acting in a business: never counted.

## Technical Considerations
- Dependencies: plans 736 (holder, reserve, refund, `usageOf`, the 402), 617 (`jerusalemDate` month rule, token cap kept), 761, 395 (chain budgets used in the arithmetic).
- New files needed: `server/test/ai-business-allowance.test.js`.
- Model changes: three optional fields on `businesses`. None reaches a member-facing read except through `mine` on `/ai/usage`.
- Backend / API: `PUT /admin/businesses/:id/platform` accepts `aiMonthlyCalls`; `GET /admin/businesses` rows gain two fields; `GET /ai/usage` `mine` gains `scope` and `renewsOn`; every AI route can answer 402 with `scope`. No new route.
- Auth and validation: the number is written only through the existing platform-admin route, validated by `platformUpdateSchema`; the counters are written only by the server inside `callGemini`; the business is the one in the signed token.
- Security surface: none new; logs carry `businessId` only. The contact email stays plan 736's (`AI_BUDGET_CONTACT_EMAIL`, optional env var, has a default).
- Risk accepted by the Human: heavy scanning by several businesses can reach the free daily ceiling; scans then fail until the next day.
- Data / migration: none (the new `allowanceExempt` field on new usage rows is optional; old rows have none). Missing fields read as defaults; old per-user counters are left as they are (read-time rule above, with the switch-over test).
- Project checks: log-query item; `pnpm run test:server`; dictionary keys named above; no new collection, icon or `.c-*` class; no new file in a folder with a `breadcrumbs.md` except a test file.
- AI entry points found (all behind the one counter; manual path of each): AI recipe window (text, photo, link; cancel, add recipe by hand), AI menu window (menu builder by hand), AI product window (`/inventory/add`), recipe ingredients paste (type rows), diagnosis menu read (`addRow`), stock count AI draft (count by hand), logistics note draft (type the note), voice note (type the text), menu designer AI (edit by hand), front-desk knowledge import (add items one by one; shows a generic message), price-list / receipt / invoice import (no manual path on the page: real dead end, see Out of Scope).

## Out of Scope
- Plan 797: the owner's "left this month" card in Settings, the platform dialog field and the business wording of the calls-left line in the AI windows.
- A separate daily limit for scans, and a scans-versus-counted view in the admin dashboard (the usage rows carry the mark; the view is a follow-up).
- The invoice import page works only through AI (a real dead end when the allowance is spent) — follow-up: manual invoice entry, pilot-readiness wave 2 (C-03). Meanwhile the same page gets a button «להוסיף מוצר ידנית» only as follow-up A below.
- Follow-up A: on the price-list / invoice import page, when the AI is spent show a button opening `/inventory/add`.
- Follow-up B: the front-desk knowledge import reads `aiCapErrorKey` so it shows the same message.
- Follow-up C: the AI recipe, menu and product windows hide their useless «נסה שוב» when the budget is spent and offer «סגירה והזנה ידנית».
- Follow-up D: platform admin consumption over time — the server already answers `GET /admin/ai-usage?groupBy=day&businessId=…&from=…&to=…` (and CSV); only the dashboard card lacks a per-day list and a month choice (about 3 files).
- Follow-up E: relabelling the per-user number in «ניהול משתמשים» now that it applies only to calls with no business.
- A daily limit per business, per-minute numbers (the code holds none), paid top-ups, automatic e-mail to the owner, billing (manual, outside the app); plan 617's token cap and plan 395's model chain are unchanged.

## Critical Questions
- Q: What is the default monthly AI number per business for the pilot? (a) 300 calls a month (recommended) (b) 150 (c) 600 A: 300 (Human, 2026-12-02)
- Q: Do invoice and delivery-note scans count against the 300 monthly calls? (a) No, never counted and never refused by the allowance (recommended: a selling point against competitors who cap scans) (b) Yes, like every other call A: (a) No (Human, 2026-12-02)
- Q: What happens to the old per-user lifetime counters? (a) read-time rule: not used inside a business, still used for calls with no business, nothing migrated (recommended) (b) migrate and reset them A: (a) (Human, 2026-12-02)

## Execution Notes
- Program: pilot-readiness wave 1, run 1a. Source: audit-P.md P-10. Decisions: Human 2026-12-02.
