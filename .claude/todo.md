# Active Tasks

> Rearranged 2026-07-21 per [`.claude/reports/todo-ledger-relevance-audit-2026-07-21.md`](reports/todo-ledger-relevance-audit-2026-07-21.md).
> Checkboxes are **unchanged** — decide per group: execute / mark done / prune / keep.
> **2026-09-16 (overnight):** `/auto-solve` running unattended in worktree `../foodVibe1.0-wt-auto-solve` on branch `feat/auto-solve-overnight`, self-approving each plan (no Human present). See that branch's `OVERNIGHT-REPORT.md` for what landed — nothing pushed/merged without Human review.

---

## Execution order (Planner review 2026-11-11, `node scripts/plan-order.mjs` at d4e904bb)

Orchestrator chain (Human 2026-11-11; each run branch starts from the previous one; the Human validates and merges them in this order):
- CHAIN DONE 2026-11-13: batches 1–3 + fixes on main (PRs #553 #555 #557 #559 #561 #563 #564); batch-4, batch-5, run-589, run-593 wait on hand checks (section "Chain finished")
- batch-1 · run-546: **546, 558, 567, 575, 579** — built, all 5 merged into `orch/run-546` (429e7314); hand checks ①–⑦ done 2026-11-12 (H1 below), ⑧ pilot terms reworked; waits on the Human's merge · base of batch-2
- batch-2 · running since 2026-11-12 (547 retried after `approved:` for its header spec)
- batch-2 · `orch/batch-2`: **580, 581, 547, 568** (dependency markers for 546/567/579 added on the branch) (542 left out: only its Planner-only A8 is open)
- batch-3 · `orch/batch-3`: **553, 554, 551, 552**
- batch-4 · `orch/batch-4`: **556, 555**
- batch-5 · `orch/batch-5`: **557, 559**
- batch-6 · `orch/batch-6`: **582, 595, 596** — merged #573 2026-11-14 (580 closed first: it was on main via #569 but still open, so the dry run pulled it in)
- Not in the chain: **542** A8 (Planner, by hand) · **582** recipe AI examples per business (after 580) · parked **373**, **471**

plan-order.mjs waves: 1: 373, 471, 542, 546, 558, 567, 575, 579, 580 · 2: 547, 568, 581, 582 · 3: 551, 552, 553, 554 · 4: 555, 556 · 5: 557, 559
Lanes: 546→547→551 · 567→568 · 579→581 · 580→582 · 553→555→557 · 554→556→559 · 552, 558, 575 alone
Edges changed 2026-11-11: 580 no longer waits for 554 (554 now depends on 580 and uses its `usageOf(req)`) · 555 waits for 558 (privacy erase + retention)
Every batch's plans depend only on plans in earlier batches, so the batches are one valid order of the waves above.

---

## Tech Debt (from `/nightly-maintenance` 2026-09-27)

> Full plan: `plans/300-400/318-nightly-maintenance-followups-2026-09-27.plan.md`. Full audit: `.claude/techdebt-reports/techdebt-2026-09-27.md`.

- [ ] `auth.interceptor.ts` — `BehaviorSubject` used for refresh-token gate; hard rule says signals only
- [ ] `nutrition-badge.component.ts:46` — legacy `@Input()` decorator, unresolved since `techdebt-2026-04-20.md`
- [ ] 2 stray trailing semicolons (`quick-add-product-modal.component.ts:121`, `menu-library-list.component.ts:197`)
- [ ] 24-file refactor-candidate backlog (>300 lines each) — triage, top 3 are 1200+ lines
  - [x] `cook-view.page.ts` — triaged + split 2026-09-28: timer/stopwatch + export/preview extracted to component-scoped services (`src/app/pages/cook-view/services/`), 1201 → 979 lines; `ng build` clean; branch `chore/cook-view-service-split`; Human-validated. Full detail: `plans/300-400/318-nightly-maintenance-followups-2026-09-27.plan.md`.
  - [ ] `menu-intelligence.page.ts` (1413) / `recipe-builder.page.ts` (1394) / remaining ~21-file backlog — not yet triaged
- [ ] 2 unnecessary `?? []` NG8102 warnings (`venue-detail`/`venue-list` templates)

---

## 1. EXECUTE — real unfinished work

> Audit says: do these.

### Run run-546 (batch 1) — hand checks, Human 2026-11-12
- [x] H1: Cards ①–⑥ (demo business, inquiry dialog, event client picker, logistics on phone and laptop, optional baseline) — Human 2026-11-12: ok
- [x] H2: Card ⑦ "an event made before plan 579 still shows its full shared checklist" — marked done by the Human 2026-11-12 without checking; **re-check some day**: open an event created before 2026-11-12 → logistics card → nothing missing
- [ ] H3: Card ⑧ — Human reads the reworked `docs/frontdesk/pilot-terms-draft.md` (v2), fills the privacy e-mail, and sends it to a lawyer
- [ ] H4: Render — set `PUBLIC_BASE_URL` on the live service and create the free uptime monitor on `/api/v1/health` every 10 min (`docs/security-go-live.md` §uptime)
- [ ] H5: Fix `e2e/ui/545-1.spec.ts` — old selectors #inquiry-name / #inquiry-phone / .inquiry-client-picked__name → #client-form-name / #client-form-phone / .client-picker-picked__name (run-546 D5)

### Run run-584 — fallout, Planner 2026-11-12
- [ ] R1: Fix e2e/ui/584-1.spec.ts — on a local/slot app the dev guest auto-login moves /welcome to /dashboard before the sign-up click; sign out first or open the auth modal another way
- [ ] R2: Fix e2e/ui/584-2.spec.ts — waits only 5 s for app-header while the QA login shows "רגע, מכינים הכל..."; wait for the loading screen to end
- [ ] R4: Fix e2e/ui/581-1…4 and 523-1…3 with R2 — all 7 stop on the QA sign-in loading screen before the logistics card (Planner 2026-11-22, plan 581 close-out)
- [x] V1: Venue tour video upload from the phone — one tap on the venue page records or picks a video and attaches it (today plan 373 stores links only; uploads were out of scope for size, storage cost and the CSP `media-src` gap in server/app.js). Needs its own plan: where the file lives (Cloudinary video on the free tier, or Drive), size limit, CSP change (Human 2026-11-23, PR #638 grading: "not important for now, but must be saved to do later") — → plan 698 (Planner 2026-11-23; the CSP already allows Cloudinary video, so no CSP change)
- [x] V2: (done in plan 373, PR #638) Venue address from the saved location (reverse geocoding) — "use my current location" fills the address field; needs a server route to a free geocoder (OpenStreetMap Nominatim, 1 request/second, server-side so no CSP change) and a privacy line (coordinates leave our server); plan to write after PR #638 merges (Human 2026-11-23, PR #638 grading D7b)
- [x] R6: (Planner 2026-11-23: no leak, already tested — a private business keeps its own drafts by rule (server/utils/ai-learning.js:6), the shared invoice memory skips it (server/services/invoice-memory.js:48, test server/test/invoice-memory.test.js:106) and the admin learning stats drop it (server/routes/admin-learning.js:34-45, test server/test/admin-learning-stats.test.js:28); no plan needed) Check private mode on the invoice AI read — server/routes/ai/invoices.js:103-109 stores the invoice_read draft's extracted rows whatever business.aiPrivate says (run fin-audit-3 D2, plan 661 report sections 5 and 8); confirm against plan 639's rule "private mode only stops learning" and fix if learning data is kept (Human 2026-11-22: add todo)
- [x] R5: Adding a logistics question whose text already exists as a shared question shows "server error" — POST server/routes/generic.js:633 sends no messageKey and the card's duplicate check misses it; show a clear Hebrew message and catch it before sending (Human 2026-11-22, card 4 of the 581 close-out) — → plan 697, merged #636 (30626b01) 2026-11-22; open: the Human's card (shared question text in another stage shows "השאלה הזאת כבר קיימת ברשימה המשותפת")
- [ ] R3: After run-546 merges, add the note line to docs/frontdesk/pilot-terms-draft.md (the app shows public/assets/legal/terms.he.json; change both and bump version) — run-584 D1

### Chain finished 2026-11-13 — merges and hand checks left (report: Planner scratch chain-report-2026-11-13.md)
- [ ] M1: Merge orch/run-589 (589 + 591 + 592) after card A1 — shared recipe link needs sign-in, then opens the recipe
- [ ] M2: Merge orch/run-593 (593) after card B1 — no terms popup in a new browser after accepting
- [ ] M3: Merge orch/batch-4 (555, 556) after cards C1 (public request page /book/demo-catering) and C2 (onboarding form prints, 3 business types)
- [ ] M4: Merge orch/batch-5 (557, 559; contains batch-4) after cards D1 (/platform status moves + assistant level), D2 (front desk numbers match /requests), D3 (three CSV exports in Excel)
- [ ] M5: Batch-3 card ③ never answered — front desk settings quick and clear in Hebrew (on main)
- [ ] M6: Batch-3 card ④ knowledge import "ok for now" — try more real caterer sites
- [ ] M7: e2e/cook-view.spec.ts relies on the automatic guest — sign in with signInQa (fails once 589 is on main)
- [ ] M8: Dead code: menu-ai-flow.service.ts:37 still copies serving_portions / sell_price (batch-2-fix D2)
- [ ] M9: After 589 and batch-4/5 meet on main, run node scripts/route-guard-check.mjs (new routes need authGuard)

### Hand checks — Human 2026-11-12 (runs 584 and batch-2)
- [x] V1: run-584 cards ①–⑥ (terms popup, sign-up blocked, phone reading, existing account, no repeat, guest) — Human 2026-11-12: ok; follow-ups → plan 585 (desktop scroll, cancel signs out)
- [x] V2: batch-2 cards ②, ⑥, ⑦ (report print, admin removal choice, card on phone) — Human 2026-11-12: ok
- [x] V4: plan 585 cards ①–③ (desktop scroll to end, close signs out, popup returns) — Human 2026-11-12: ok
- [x] V6: batch-2-fix cards ①–④ (clients on phone, AI menu dishes only, missing guests, removed questions) — Human 2026-11-12: all done
- [x] V7: plans 589 + 591 cards ①–④ — Human 2026-11-12: done; ④ shared recipe went to welcome, and the Human wants that → plan 592
- [x] V5: Human idea 2026-11-12: a signed-out visitor sees only the welcome page (no local auto-guest) — needs a plan; questions asked
- [x] V3: batch-2 cards ①, ③, ④, ⑤ — Human 2026-11-12: works, with changes → plans 586 (clients list on phone), 587 (AI menu portions + guest count), 588 (removed questions leave after the visit)

### Run fd-1a-data — hand checks left open (PR #547)
- [x] W1: ADR 0030 and the new INV-1 sentence say what was approved on 2026-11-10 — docs/brain/decisions/0030-guest-writes-have-one-door.md — checked by the Planner at the Human's request 2026-11-11: pass
- [x] W2: Atlas migration 0011 run by the Human: backup, dry run, write, verify prints "verify: ok" — after PR #547 merges — Human 2026-11-11: backup atlas-2026-11-11T14-40-06, 0 clients patched, "verify: ok"
- [x] W3: The three front desk templates' Hebrew questions and limits fit catering, private chef and restaurant — plan 548 Execution Notes — checked by the Planner at the Human's request 2026-11-11: pass
- [x] W4: The platform AI-usage table shows this month's calls, tokens and cost per business — /platform
- [x] W5: One real AI call's tokens match Google AI Studio for that minute — /platform and AI Studio
- [x] W6: The map's Contract extensions don't contradict any decision — docs/frontdesk/frontdesk-map.md — checked by the Planner at the Human's request 2026-11-11: pass
- [x] W7: On a laptop screen the event screen's last card is fully above the price bar — event screen
- [ ] W8: The 12 screen specs of runs 522 and fd-1a-data pass against the merged app — Planner runs them in wt-2 — Planner 2026-11-11: 11 of 12 pass; 544-1 fails because the spec never clicks the "לשחזר פריט זה?" confirm (the app restores fine, API 200) — fix the spec (A5), then re-run
- [ ] A5: Fix e2e/ui/544-1.spec.ts — after the row's "שחזר מהאשפה" click, confirm in the modal before expecting the row to leave

### Logistics feedback — Human 2026-11-11 → plans 579 (F2, F5-F7, F10, A5), 581 (F1-F4, F8, F9), 580 (B1-B5)
- [ ] F1: Owners and the platform admin can remove logistics questions, like recipes — admin adds or removes for everybody or only himself; an owner only for his business
- [ ] F2: A remove icon beside each question in the metadata card and on each event screen — event screen removes for that event only; metadata removes from the business's default list for new events — A: (Human, 2026-11-11) on one event: hide it, keep the answer; admin "remove for everybody": only future events
- [ ] F3: Adding a question in metadata asks which environments it is for — all environment chips start selected; no separate "relevant to everybody" button — A: (Human, 2026-11-11) yes; admin picks "רק לעסק שלי" (default) or "לכל העסקים"
- [ ] F4: Owners and the admin can add logistics sections (metadata_logistics_section), same everybody / only-me rule — A: (Human, 2026-11-11) businesses only add their own sections; shared ones stay locked
- [ ] F5: Status chips — drop the default "unchecked" chip; status becomes one "needed" toggle that opens the payer options — A: (Human, 2026-11-11)
- [ ] F6: Payer chips — rename "ללקוח" to "customer provides", add "provided by us", default "provided by us", exactly one always selected — A: (Human, 2026-11-11) one "needed" toggle; when on, two options: "עלינו" (default) / "באחריות הלקוח"; the client summary lists the "באחריות הלקוח" items; no separate ללקוח checkbox
- [ ] F7: Make the logistics chips smaller and tighter so they take as little space as they can and still look right
- [ ] F8: Logistics questions get Edit next to Remove, like recipes — Edit loads the question with all its data into the add form, scrolls there, and the user saves it as an update (Human 2026-11-11, card V5)
- [ ] F9: Editing while the add form already holds an unsaved question opens the save / discard modal first (Human 2026-11-11, card V5)
- [ ] F10: A question that is added or promoted to shared later must not appear on events that already exist and were saved — today the event screen reads the live list, so it shows up there unanswered (Human 2026-11-11, card V7; confirmed in event-logistics-panel)

### AI menu — failure is not explained (Human 2026-11-11)
- [ ] B1: "Create menu with AI" shows only "שגיאה ביצירת התפריט. נסה שוב." for every failure — show the cause (no dishes found in the text, guest count missing, AI busy or out of quota, server down, timed out) and what to change. Logs 12:56: 8 tries, all rejected by our check (sections empty; once guestCount missing) — A: (Human, 2026-11-11) any limit reads "limit reached" (upsell), never "AI busy"; the modal shows how many uses are left, no long text
- [ ] B2: When the text lists no dishes, the AI suggests dishes ONLY from the business's own recipe book (never invented ones), and builds the menu from those real dishes with matching section titles so every line links to its recipe — A: (Human, 2026-11-11) suggest from every dish in the business's recipe book, shared dishes included
- [ ] B3: The platform AI-usage table counts a call as successful when Gemini answered, even when our check rejected the result — record the outcome (accepted / rejected) so rejected calls show as failed — A: (Human, 2026-11-11) yes, plus a tooltip that splits the failures by reason
- [ ] B4: Log the raw AI answer on ai.generate_menu.validation_failed (the route logs only the error list today)
- [ ] B5: AI menu examples leak between businesses — getApprovedMenuShots reads every business's saved shots into every prompt (INV-1) — A: (Human, 2026-11-11) fix in plan 580
- [ ] B6: Recipe AI examples (GEMINI_SHOTS) are also read across businesses (INV-1) — → plan 582 (Planner 2026-11-11), not in the batch chain

### Front desk templates — Planner review suggestions (W3, 2026-11-11)
- Folded into plan 556 (T1–T7, Atomic Sub-tasks) and plan 551 (T8) on 2026-11-11.

### Plan 580 — AI menu: say why it failed, build it from the recipe book, count rejected calls as failed (`plans/580-ai-menu-say-why-it-failed-build-from-recipe-book-count-rejected-calls.plan.md`)
- [x] A1: Record whether we accepted each AI answer, count refused ones as failed and split failures by reason — `_id` and `outcome` in `buildRow`, ids in `usage.ids`, `markAiUsageRejected`, `trackAiOutcome`, `failedCalls` with `outcome: 'rejected'`, `failures` per reason — server/services/ai-usage.js
- [x] A2: Hook every AI route to the outcome tracker — `router.use(trackAiOutcome)`, `usageOf(req)`, every `usage:` line — server/routes/ai.js
- [x] A3: Give every AI failure a stable reason code — `code` in `respondFromGeminiFailure`; `not_configured`, `empty_response`, `unreadable`, `invalid_patch` on `/generate-menu` and `/patch-menu`; `menuRejectCode`; raw answer and code on `ai.generate_menu.validation_failed` — server/routes/ai.js
- [x] A4: Build the menu from the dishes in the business's recipe book when the text names none — `DISH_BOOK_CAP`, `loadDishBook` (same filter as the book list), the RECIPE BOOK block, the new prompt section, `applyDishBook` — server/routes/ai.js
- [x] A5: Keep menu examples inside their business — `getApprovedMenuShots(req)` with `scopeFilter`, `businessId` and no `dishId` on save, per-business pruning — server/routes/ai.js
- [x] A6: Test the menu route end to end — codes, book scope (own, master copy, deleted, other business, raw master), unknown ids dropped, cap of 300 newest, user-named dishes kept, shots per business, the raw log line — server/test/ai-menu.test.js (pattern: server/test/ai-match-product-names.test.js; `captureLogs` from server/test/helpers/log-capture.js)
- [x] A7: Test the outcome on the ledger and the reason totals — accepted, rejected with code, retried, no outcome on `ok: false`, `failedCalls` and `failures` in the admin totals, stored keys — server/test/ai-usage.test.js
- [x] A8: Link AI-picked dishes by id in the window — `dishId` on `AiMenuDishDraft`, `matchMenuDish` and its spec, `buildMatchedMenu_` uses it — src/app/core/models/ai-menu-draft.model.ts, src/app/core/utils/recipe-match.util.ts, src/app/core/utils/recipe-match.util.spec.ts, src/app/shared/ai-menu-modal/ai-menu-modal.component.ts
- [x] A9: Show the real reason and the uses left in the AI menu window — `ERROR_KEYS` and fallbacks (429 → `ai_limit_reached`), `usesLeftLabel_`, the shorter usage line, the modal dictionary keys — src/app/shared/ai-menu-modal/ai-menu-modal.component.ts, src/app/shared/ai-menu-modal/ai-menu-modal.component.html, public/assets/data/dictionary.json
- [x] A10: Show on `/platform` how the failed calls divide by reason — `failures` on `AiUsageRow`, `failureTitle`, `title` on both failed cells, the `ai_fail_*` keys, spec cases — src/app/core/models/ai-usage.model.ts, src/app/pages/platform-dashboard/platform-dashboard.page.ts, src/app/pages/platform-dashboard/platform-dashboard.page.html, src/app/pages/platform-dashboard/platform-dashboard.page.spec.ts, public/assets/data/dictionary.json
- [x] A11: Add the three screen checks — each spec signs in with `signInQa`, stubs one route with `page.route(…, r => r.fulfill({ status, contentType: 'application/json', body }))` (no Gemini call), opens `/menu-library`, clicks the button with aria-label "פעולות מהירות", then "צור עם AI"; 580-1 and 580-2 fill the textarea with "אירוע ל-50 אורחים" and click "צור תפריט"; each asserts its quoted text and saves `screens/580-N.png` — e2e/ui/580-1.spec.ts (`**/ai/generate-menu` → 502 `{ error: 'Gemini returned invalid menu draft', code: 'no_sections' }`), e2e/ui/580-2.spec.ts (`**/ai/generate-menu` → 429 `{ error: 'Too many AI requests, please try again later' }`), e2e/ui/580-3.spec.ts (`**/ai/usage` → 200 `{ budget: 20, used: 13, remaining: 7, count: 13, models: [] }`, routed before `page.goto`)
- [x] A12: Record the new fields in the docs and the maps — docs/agent/standards-backend.md, docs/frontdesk/frontdesk-map.md, server/breadcrumbs.md; run `node scripts/breadcrumbs-check.mjs` and touch the other four maps only if it names them
- [ ] A13: Run the checks and hand over the two hand checks — test:server, test:ci, both lints, lint:icons, build, breadcrumbs-check, log-query, specs 580-1…3 against the slot app; then the [human] cards

## 6. KEEP DEFERRED — intentional park

> Do not execute against current policy / product decisions. Plan 471 (exports) is parked too (needs a Human walk-through session).

### Angular 22 Migration (deferred)
- Remaining `npm audit --omit=dev --audit-level=high` findings are all `@angular/*` (XSS in template/attribute namespace + two-way binding sanitization, DoS via OOM in formatDate/digitsInfo, HttpTransferCache cache-key/info-leak) — blocked on the Angular 22 major upgrade.
- Do **not** run `npm audit fix --force`.
- Server `npm audit --omit=dev` is clean (0 vulnerabilities).
- CI (`.github/workflows/security.yml`) runs `npm audit --omit=dev --audit-level=critical`. `--omit=dev` is permanent (devDependency build-tooling churn — Angular CLI, vite, webpack-dev-server — is noise for a never-shipped tree, not app risk); restore `--audit-level=high` on top of `--omit=dev` after the migration clears the `@angular/*` findings above. See `docs/brain/decisions/0005-scope-npm-audit-to-production-deps.md`.

### Plan 248 — Transloco Migration (`plans/248-transloco-migration.plan.md`)
> Never started. AGENTS.md still mandates `translatePipe` + `dictionary.json` — park until policy change.

- [ ] Install `@jsverse/transloco` and configure `provideTransloco` in `src/app/app.config.ts` (standalone — do NOT run `ng add`)
- [ ] Split `public/assets/data/dictionary.json` into 8 scoped files under `public/assets/i18n/he/`
- [ ] Verify Transloco loader path — check network tab for `/assets/i18n/he/units.json` returning 200
- [ ] Replace `| translatePipe` in all templates with `| transloco` (scope-prefixed); add `TranslocoModule`/`TranslocoDirective` to each component's `imports`
- [ ] Replace `this.translation.translate(...)` calls in `.ts` files with `this.transloco.translate('scope.key')`
- [ ] Create `src/app/core/services/vocabulary.service.ts` (~40 lines: `resolve()`, `addEntry()`, localStorage)
- [ ] Update `src/app/core/services/key-resolution.service.ts` to inject `VocabularyService`
- [ ] Update all remaining `TranslationService` injection sites to `VocabularyService`
- [ ] Delete `translation-pipe.pipe.ts` and `translation.service.ts`
- [ ] Verify `ng build` passes and `{{ 'cup' | transloco }}` renders `כוס` in the app

### Follow-ups — Planner 2026-11-15

- [ ] F600-1: Follow-up plan — AI menu examples (GEMINI_MENU_SHOTS) get the same saved-signal and shared pool (Human 2026-11-14: separate plan)

### Plan 662 — Register the Restaurant program once: module key tables, schemas, collections, indexes, permission, empty routers, ADR 0033 and INV-7 (`plans/662-register-restaurant-program-module-schemas-collections-routers.plan.md`)
- [ ] A1: Write the approved rule down first so the code is built against it — ADR 0033 from section (a), INV-7 from section (b), the INV-1 Touches edit of section (c), each field on one line — docs/brain/decisions/0033-the-table-engine-decides.md, docs/brain/invariants.md
- [ ] A2: Add the sixth module so table service can be switched on per business — the key, the frontdesk dependency in modulesOf, max 6, the two gated types, the dictionary name, the updated module tests — shared/schemas/modules-pure.ts, shared/schemas/modules.ts, public/assets/data/dictionary.json, server/test/modules-schema.test.js
- [ ] A3: Give the profile, the booking and the request their new optional fields without breaking stored data — tableService, the eight booking fields and server-field names, the sim channel, the pure tableServiceOf helper — shared/schemas/entities/front-desk-profile.schema.ts, shared/schemas/entities/booking.schema.ts, shared/schemas/entities/request.schema.ts, shared/schemas/front-desk/table-service.ts
- [ ] A4: Declare the five new document shapes in the one schema package — floor plan, table hold, waiting-list entry, conversation, message, exported and mapped by collection — shared/schemas/entities/floor-plan.schema.ts, shared/schemas/entities/table-hold.schema.ts, shared/schemas/entities/waitlist-entry.schema.ts, shared/schemas/entities/conversation.schema.ts, shared/schemas/entities/message.schema.ts, shared/schemas/entities/index.ts
- [ ] A5: Register the five collections and their indexes so later plans only fill them — collection flags, eight named indexes, the backend standards list — server/constants/collections.js, server/db.js, docs/agent/standards-backend.md
- [ ] A6: Let any member answer guests and keep the floor plan owner-only — the new action on the server and in the browser mirror, the owner-only type — server/utils/permissions.js, src/app/core/services/permission.service.ts, src/app/core/services/permission.service.spec.ts
- [ ] A7: Mount four empty routers so later plans never touch the app file — router files with a header comment, one mount line each, the folder map — server/routes/floor-plan.js, server/routes/waitlist.js, server/routes/conversations.js, server/routes/sim.js, server/app.js, server/breadcrumbs.md
- [ ] A8: Make deleting a business remove its restaurant data too — the three server-only names in the delete loop, the two readable types the way requests and bookings go — server/services/business.js
- [ ] A9: Prove the registry with tests and keep every existing suite green — the two new test files, the updated collections, cross-business and modules tests — server/test/restaurant-schema.test.js, server/test/restaurant-registry.test.js, server/test/collections.test.js, server/test/cross-business.test.js
- [ ] A10: Change the front desk rules that said no channel confirms a table — R-06, rule 6 and the channel value, and the map's extension line — docs/frontdesk/assistant-behaviour-rules.md, docs/frontdesk/frontdesk-map.md, docs/restaurant/restaurant-map.md

### Plan 663 — The table engine: slots, turn, candidates, assign and alternatives — pure, shared, tested (`plans/663-table-engine-slots-turn-candidates-assign-alternatives.plan.md`)
- [ ] A1: Give the hours rule a list form and the clock an inverse, so the engine can walk a day — openRangesOf beside hoursCheck (hoursCheck now calls it, answers unchanged) and jerusalemDateTime on wallAsUtc; new cases in the hours test — shared/schemas/front-desk/qualify.ts, shared/schemas/front-desk/local-time.ts, server/test/qualify.test.js
- [ ] A2: Write the shared room and profile fixtures both test sides read — ROOM (14 tables, three areas, two joins), profileWith, the hours rows and the ladder, parsed by the real schemas in the test — shared/schemas/testing/table-engine-fixtures.ts
- [ ] A3: Build the day's bookable start times and the turn length — windowsOf, slotsFor (lead rules, last seating, overnight tail, daylight-saving days), turnFor; tests "slots", "overnight", "daylight saving", "turn" — shared/schemas/front-desk/table-engine.ts, server/test/table-engine.test.js
- [ ] A4: Decide which tables fit a party and whether one is free at a time — candidates with the fixed order, assign with its eight reasons and the buffer rule; tests "candidates", "assign", "buffer", "same answer" — shared/schemas/front-desk/table-engine.ts, server/test/table-engine.test.js
- [ ] A5: Offer other times when the asked one is taken, and the whole day at a glance — alternatives (±90 minutes, then the next two open days) and dayAvailability; tests "alternatives", "day", "pure" — shared/schemas/front-desk/table-engine.ts, server/test/table-engine.test.js
- [ ] A6: Prove the browser runs the same engine and register it as a family — one spec through the schemas alias, the table-engine family entry, inventory line, folder map, the map's extension line — src/app/core/utils/table-engine.spec.ts, docs/brain/component-families.md, docs/brain/inventory.md, src/app/core/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 664 — Floor plan on the server and in the browser's data layer: save with checks, the in-use refusal (`plans/664-floor-plan-on-the-server-and-browser-data-layer.plan.md`)
- [ ] A1: Write the one check of a room that the server and the editor will share — checkFloorPlan with its nine issue codes (grid bounds honour a turned table) and emptyFloorPlan for a first visit; its own test file — shared/schemas/front-desk/floor-plan-check.ts, server/test/floor-plan-check.test.js
- [ ] A2: Let every member read the room and get an empty answer before it is drawn — fill the empty router: the limiter, the tables gate, the read route that never inserts; tests "first read" and the read half of "who" — server/routes/floor-plan.js, server/test/floor-plan.test.js
- [ ] A3: Let the owner replace the whole room, with the server writing the identity fields — the save route: body pick, built document, schema check, shared check, insert or replace, the two-first-saves answer, count-only logs; tests "save and read", "who", "refusals" — server/routes/floor-plan.js, server/test/floor-plan.test.js
- [ ] A4: Refuse a save that drops a table or a join a coming booking sits on — the in-use read of confirmed and seated bookings, the join rule, the trimmed booking rows in the answer; test "in use" with seeded bookings — server/routes/floor-plan.js, server/test/floor-plan.test.js
- [ ] A5: Give the browser one place that holds the room — the floor plan entry of the backend path map, the model file and the data service with load, ensureLoaded and save returning the refusal with its issues or bookings; its spec — src/app/core/services/http-storage.adapter.ts, src/app/core/models/floor-plan.model.ts, src/app/core/services/floor-plan-data.service.ts, src/app/core/services/floor-plan-data.service.spec.ts
- [ ] A6: Register the new pieces so later plans reuse them — the floor-plan family entry and inventory line, the three folder maps, the map's extension line — docs/brain/component-families.md, docs/brain/inventory.md, server/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/models/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 665 — The shared floor map and the floor plan editor: draw the room, add tables, drag them, save (`plans/665-shared-floor-map-and-floor-plan-editor.plan.md`)
- [ ] A1: Write the grid arithmetic of the room as pure tested functions — footprintFor, movedCell (RTL and LTR, kept inside the grid), firstFreeCell, nextTableNumber, newKey, chairsFor, TABLE_PRESETS, the six-state type — src/app/shared/floor-map/floor-geometry.util.ts, src/app/shared/floor-map/floor-geometry.util.spec.ts
- [ ] A2: Draw the room as one shared read-only map every later screen can reuse — CSS grid placement from cells, table buttons with test ids and labels, shapes, chairs, the inactive look, selection, dimming by area, tap output — src/app/shared/floor-map/floor-map.component.ts, .html, .scss, .spec.ts
- [ ] A3: Let a table be dragged to another cell when the screen allows it — cdkDrag with the grid as boundary, distance to cells through movedCell with Directionality, transform reset, tableMoved output, no move when draggable is off — src/app/shared/floor-map/floor-map.component.ts, .html, .spec.ts
- [ ] A4: Open the editor screen from the front desk chips for a business that has table service — lazy route with the module guard and the leave guard, the chip, the layout-grid icon, a chip spec case with tables on — src/app/app.routes.ts, src/app/app.config.ts, src/app/core/components/tab-chips/tab-chips.component.ts, src/app/core/components/tab-chips/tab-chips.component.spec.ts
- [ ] A5: Load the saved room or start an empty one with the business's areas — loader, failed-load state with retry, the null-plan start from the profile's areas or the three defaults, the empty state, the read-only view for staff — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A6: Let the owner add tables from presets, pick an area, select and drag — preset row, area row, add at the first free cell with the next number, selection rules, the move from tableMoved — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A7: Save the whole room in one request and never lose unsaved work — save button states, success and failure messages, hasRealChanges and saveAndWait for the leave question, the reload warning — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .spec.ts
- [ ] A8: Add the screen's Hebrew texts — the seventeen fp_ keys of the UI notes — public/assets/data/dictionary.json
- [ ] A9: Register the new family and the new folders so the next plans find them — the floor-map entry, the inventory row, the two folder maps — docs/brain/component-families.md, docs/brain/inventory.md, src/app/shared/breadcrumbs.md, src/app/pages/breadcrumbs.md
- [ ] A10: Prove the four screen checks with short scripts — each spec signs in, answers the business read with tables on and the floor-plan calls itself, saves a screenshot — e2e/ui/665-1.spec.ts, e2e/ui/665-2.spec.ts, e2e/ui/665-3.spec.ts, e2e/ui/665-4.spec.ts

### Plan 684 — Floor plan editor: edit a table, duplicate and remove it, manage areas and the room size (`plans/684-floor-plan-editor-edit-tables-areas-room-size.plan.md`)
- [ ] A1: Write the editing rules of the room as pure tested functions — withTable (size follows seats, pull back inside, seats order, join dropped on area change), numberError, duplicateTable, withoutTable, overlapping, minGrid, withArea, restoreDropped — src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.ts, src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.spec.ts
- [ ] A2: Build the panel where the owner changes the selected table — number with its two errors, shape chips, seat counters, turn, area picker, active and online switches, duplicate, remove and close buttons, events out only — src/app/pages/frontdesk/floor-plan/components/table-panel/table-panel.component.ts, .html, .scss, .spec.ts
- [ ] A3: Build the panel for the areas and the room size — area rows with name, order and remove rules, add area, the two size counters bounded by the furthest table — src/app/pages/frontdesk/floor-plan/components/room-panel/room-panel.component.ts, .html, .scss, .spec.ts
- [ ] A4: Put the panels beside the room and wire every change into the draft — two-column body, table or room panel by selection, Escape, undo messages for a removed table and a dropped join, no panel for staff — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A5: Warn about overlapping tables without blocking the save — the warnKeys input and its mark on the shared map, the line above the map, the registry entry of the family updated — src/app/shared/floor-map/floor-map.component.ts, .html, .scss, .spec.ts, docs/brain/component-families.md
- [ ] A6: Show which tables cannot be removed when the server refuses the save — the notice from the 409 answer, the restore button, closing on the next good save — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A7: Add the panels' Hebrew texts — the thirty-five fp_ keys of the UI notes — public/assets/data/dictionary.json
- [ ] A8: Record the new folders and pieces so later plans find them — the components folder in the pages map, the inventory row — src/app/pages/breadcrumbs.md, docs/brain/inventory.md
- [ ] A9: Prove the five screen checks with short scripts — each spec signs in, answers the business read with tables on and the floor-plan calls itself, saves a screenshot — e2e/ui/684-1.spec.ts, e2e/ui/684-2.spec.ts, e2e/ui/684-3.spec.ts, e2e/ui/684-4.spec.ts, e2e/ui/684-5.spec.ts

### Plan 666 — Joined tables in the floor plan editor, and the editor on a phone (`plans/666-joined-tables-in-the-editor-and-the-editor-on-a-phone.plan.md`)
- [ ] A1: Write the rules of a join as pure tested functions — joinProblem with its four reasons, newJoin with the seat defaults, joinLabel, withJoin, withoutJoin — src/app/pages/frontdesk/floor-plan/floor-plan-joins.util.ts, src/app/pages/frontdesk/floor-plan/floor-plan-joins.util.spec.ts
- [ ] A2: Let the owner pick several tables and join them — the multi-select switch, tap rules while it is on, the join bar with its reason line, the join added and the mode left — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A3: List the joins in the room panel with their seats, online switch and remove — the joins list component, row press that marks the tables, counters, the empty line, remove with undo — src/app/pages/frontdesk/floor-plan/components/joins-list/joins-list.component.ts, .html, .scss, .spec.ts, src/app/pages/frontdesk/floor-plan/components/room-panel/room-panel.component.html
- [ ] A4: Name a refused join in the table-in-use notice and bring it back with the restore button — the extra line and the joins in the restore — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.ts, .spec.ts
- [ ] A5: Move a table one cell with arrow buttons in the direction the arrow points — stepCell and canStep with RTL and LTR cases, the arrows row in the table panel, the two new icons — src/app/shared/floor-map/floor-geometry.util.ts, .spec.ts, src/app/pages/frontdesk/floor-plan/components/table-panel/table-panel.component.ts, .html, .scss, .spec.ts, src/app/app.config.ts
- [ ] A6: Turn the panel into a bottom sheet on phones with the room still in view — fixed non-modal sheet above the bottom bar, head with close, page padding, the selected table scrolled into view, the button that opens the room panel — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .scss, .spec.ts
- [ ] A7: Add the Hebrew texts of joins, arrows and the sheet — the nineteen fp_ keys of the UI notes — public/assets/data/dictionary.json
- [ ] A8: Record the new pieces so later plans find them — the joins-list folder in the pages map, the two new helpers in the floor-map entry, the inventory row — src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A9: Prove the four screen checks with short scripts — each spec signs in, answers the business read with tables on and the floor-plan calls itself, the two phone specs set a 375 px viewport, each saves a screenshot — e2e/ui/666-1.spec.ts, e2e/ui/666-2.spec.ts, e2e/ui/666-3.spec.ts, e2e/ui/666-4.spec.ts

### Plan 667 — Table settings card with the one-button confirm mode, and a printable QR code of the booking page (`plans/667-table-settings-card-and-one-button-confirm-mode.plan.md`)
- [ ] A1: Let the owner change only the confirm mode with one server call — the confirm-mode route after the two floor plan routes: input check, profile load, owner check, whole settings object over the defaults, stored-document check, one update; its test file — server/routes/floor-plan.js, server/test/floor-plan-confirm-mode.test.js, server/breadcrumbs.md
- [ ] A2: Give the profile service the one call both the settings card and the service screen will use — setConfirmMode through the floor plan path, store patched on success, false on failure; spec cases — src/app/core/services/front-desk-profile-data.service.ts, src/app/core/services/front-desk-profile-data.service.spec.ts, src/app/core/services/breadcrumbs.md
- [ ] A3: Build the table settings card with the switch, the nine fields and the turn ladder — the component, its validity function, the ladder add and remove rules, phone layout; its spec — src/app/pages/frontdesk/frontdesk-settings/components/table-service-card/**, src/app/pages/breadcrumbs.md
- [ ] A4: Put the card on the settings page for businesses that have table service — module check, draft field, save body, blocked rule, the switch saved by its own call with its toasts; page spec cases with and without the module — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.scss, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts
- [ ] A5: Add the shared QR image piece and its one approved library — the dependency, the lazy import, the type declaration, the component and its spec, the registry family — package.json, pnpm-lock.yaml, angular.json, src/app/shared/qr-code/**, src/app/shared/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A6: Show the booking page's QR code beside the public link and make it printable — the QR block, the print button, the print-only block with name, code and link, the print rules — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.scss, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts
- [ ] A7: Add the Hebrew texts and the icon, and record the route's answer in the map — the dictionary keys listed in the plan, the QrCode icon, the extension line — public/assets/data/dictionary.json, src/app/app.config.ts, docs/restaurant/restaurant-map.md
- [ ] A8: Prove the switch and the QR code in the running app — two short screen checks with fixture routes for the module, the profile and the confirm-mode call, each saving a screenshot — e2e/ui/667-1.spec.ts, e2e/ui/667-2.spec.ts

### Plan 668 — Bookings hold tables: the unique hold, booking by a member, walk-in, move and change through the engine (`plans/668-bookings-hold-tables-unique-hold-create-walk-in-move-approve.plan.md`)
- [ ] A1: Build the hold service so one unique index decides who has a table — cells of 15 minutes, claim with clean-up on a duplicate, move, release, holdsOf, rangesOf — server/services/table-holds.js
- [ ] A2: Prove the hold service with tests before any route uses it — the claim, overlap, release-from, move and other-business cases of Goals — server/test/table-holds.test.js
- [ ] A3: Add the one service that turns an ask into a held, written booking — loadTableContext, wallOf, checkTables, reserveTable with three tries, bookTable with release on a failed write, countBooking — server/services/table-bookings.js
- [ ] A4: Let a member book a table by phone and seat a walk-in — POST / and POST /walk-in with both gates, input checks, client handling and the placeholder walk-in client — server/routes/bookings.js
- [ ] A5: Let a member move a party and change a booking — PUT /:id/tables and PUT /:id/when through move, booking and holds unchanged on failure — server/routes/bookings.js
- [ ] A6: Make the existing routes table-aware without changing them for other businesses — availability read, day read with holds, unassigned and now, status stamps and release — server/routes/bookings.js
- [ ] A7: Test every route, the twenty-at-once race, the failed write and the logs — the route cases of Goals — server/test/bookings-tables.test.js
- [ ] A8: Add the invariant tests that fail by name if a double booking becomes possible — the INV-7 describe block — server/test/invariants.test.js
- [ ] A9: Record the new pieces where the next plan looks for them — folder map rows, two registry entries, the Contract extensions — server/breadcrumbs.md, docs/brain/component-families.md, docs/restaurant/restaurant-map.md

### Plan 685 — Approving a table request goes through the engine, and the browser learns the table booking calls (`plans/685-approve-table-request-through-engine-browser-booking-calls.plan.md`)
- [ ] A1: Send the approve of a table request through the booking service so it holds a real table — the table path with its six ordered steps, the optional table choice for the owner, release on every failure — server/routes/requests.js
- [ ] A2: Prove approve with tests, with and without the module — held table, full hour with alternatives, owner's choice, two at once, failed insert, unchanged cases — server/test/requests-approve-tables.test.js
- [ ] A3: Give the browser the types the table calls speak in — slot, alternative, hold range and the three input shapes — src/app/core/models/booking.model.ts
- [ ] A4: Give the browser one call per table route of bookings — availability, create, walk-in, set tables, set when; the wider day answer; reason and alternatives on a refusal — src/app/core/services/booking-data.service.ts, src/app/core/services/booking-data.service.spec.ts
- [ ] A5: Let the browser's approve send a chosen table and read the alternatives of a refusal — the fourth argument and the wider failure branch — src/app/core/services/request-data.service.ts, src/app/core/services/request-data.service.spec.ts
- [ ] A6: Update the three folder maps so the next plan finds the new calls — one row each — server/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/models/breadcrumbs.md

### Plan 669 — Guests see free times and get a table at once when the owner allows it (`plans/669-guests-see-free-times-and-get-a-table-at-once.plan.md`)
- [ ] A1: Add a read limiter for the public door so the free-times read cannot be scraped — 60 reads per 15 minutes per visitor and business, built with the existing helper — server/middleware/rate-limit.js
- [ ] A2: Let the guest's form carry an area preference — one optional field on the public input schema — shared/schemas/public/public-request.schema.ts
- [ ] A3: Let the one request-creation path store a request that was confirmed by the server — the approvedBooking option, second history entry, outcome link — server/utils/request-create.js
- [ ] A4: Show guests the free times of a day without showing a table — the availability route with its limiter, input checks, 404 rules, next free time, and the table-booking block on the profile read — server/routes/public.js
- [ ] A5: Confirm a guest's table in the same call when the owner allows it — the dry run, the 409 on a full time, reserve then request then booking, the fallback to a waiting request — server/routes/public.js
- [ ] A6: Let the guest cancel before the cutoff and confirm arrival from the link — the wider cancel, the confirm route, the two booleans on the guest view — server/routes/public.js
- [ ] A7: Test the whole public table flow, the limiter, the race, the leaks and the unchanged door — the cases of Goals — server/test/public-availability.test.js
- [ ] A8: Record the new routes and the Contract details where the next plans look — one folder-map row, five extension lines — server/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 670 — The guest booking page: free times as chips, area, "confirmed" or "waiting", manage the booking (`plans/670-guest-page-time-chips-area-confirmed-or-waiting-manage.plan.md`)
- [ ] A1: Teach the page's service the new answers of the public door — table-booking block, availability read, confirm call, confirmed and alternatives on send — src/app/pages/public-request/services/public-request.service.ts
- [ ] A2: Add the calendar helper and its one dependency so a guest can save the booking — bookingIcs with a lazy import, downloadIcs, the spec, pnpm add ics@3.12.1 — src/app/pages/public-request/services/booking-calendar.util.ts, src/app/pages/public-request/services/booking-calendar.util.spec.ts, package.json, pnpm-lock.yaml
- [ ] A3: Show the day's hours as chips on the booking page of a restaurant with table service — table mode, the read on date, party or area change, taken hours disabled, loading, failed, empty and full states, the next free time — src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.html, src/app/pages/public-request/public-request.page.scss
- [ ] A4: Ask where the guest wants to sit and send it with the request — the area chips, the hidden seating question, the area key in the body — src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.html
- [ ] A5: Tell the guest the truth at the end: confirmed, waiting, or the hour was taken — the two done cards, the calendar button, the return to step two with alternatives — src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.html
- [ ] A6: Let the guest manage a confirmed booking from the link — confirm arrival, add to calendar, cancel before the cutoff, the too-late line — src/app/pages/public-request/public-request-status/public-request-status.page.ts, src/app/pages/public-request/public-request-status/public-request-status.page.html
- [ ] A7: Add the Hebrew texts and the new icon — nineteen dictionary keys appended, CalendarPlus registered — public/assets/data/dictionary.json, src/app/app.config.ts
- [ ] A8: Cover the page with unit cases, including that a business without table service is untouched — the cases of Goals in the two page specs — src/app/pages/public-request/public-request.page.spec.ts, src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts
- [ ] A9: Write the three script checks of the page with the public door answered by the spec — confirmed booking, full day with the next free time, unchanged page — e2e/ui/670-1.spec.ts, e2e/ui/670-2.spec.ts, e2e/ui/670-3.spec.ts
- [ ] A10: Record the new pieces in the folder map and the registry — one entry each — src/app/pages/breadcrumbs.md, docs/brain/component-families.md

### Plan 671 — The service screen: the room with live table states, the time strip, the summary and the mode switch (`plans/671-service-screen-room-with-live-states-table-sheet-time-strip.plan.md`)
- [ ] A1: Let the day read tell the screen the server's time and the tables each booking holds — add the now field to the day answer when 668 did not send it, with its server test; dayBoard on the data service with the wider answer type and its spec — server/routes/bookings.js, server/test/bookings-day.test.js, src/app/core/services/booking-data.service.ts, src/app/core/services/booking-data.service.spec.ts
- [ ] A2: Write the pure rule that turns a day of bookings into one state per table — tableStatesAt with the six states in their order, stripTimes; every spec case of the Done-when — src/app/core/utils/table-state.util.ts, src/app/core/utils/table-state.util.spec.ts
- [ ] A3: Add the floor view to the bookings page for businesses that have table service — the third view value and tab behind the module check, the fallback to day, the date bar kept; the page spec — src/app/pages/bookings/bookings.page.ts, src/app/pages/bookings/bookings.page.html, src/app/pages/bookings/bookings.page.scss, src/app/pages/bookings/bookings.page.spec.ts
- [ ] A4: Draw the room with its live states, legend and summary numbers — the floor view component, the map with a state per table, name and time on a table, accessible names, the pills, loader, failed-load and no-room states; all dictionary keys of this plan; extend the map family only if a state or text line is missing — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, .scss, src/app/shared/floor-map/**, public/assets/data/dictionary.json
- [ ] A5: Keep the room fresh without a reload and on the server's clock — the server-based clock, the 45-second reload, focus and visibility reloads, no request while hidden, cleanup on leave; the timer cases of the spec — src/app/pages/bookings/components/floor-view/floor-view.component.ts, src/app/pages/bookings/components/floor-view/floor-view.component.spec.ts
- [ ] A6: Let the host look at the room at another hour — the strip of times in a scroll rail, the now chip, the query-string value, the non-live moment — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, .scss
- [ ] A7: Give the owner the one-tap confirm-mode switch and show staff the mode — the toggle chip, the call of plan 667, reload of the profile, the three messages, staff as text; spec cases — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, src/app/pages/bookings/components/floor-view/floor-view.component.spec.ts
- [ ] A8: Record the new pieces where the next plan looks for them — the folder maps and the registry rows for the floor view and the table-state helper — src/app/pages/breadcrumbs.md, src/app/core/breadcrumbs.md, src/app/shared/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A9: Write the three screen checks that run in the real app — each spec signs in with signInQa, adds the tables module to the business answer and fulfils the floor-plan, profile and day calls itself; screenshots — e2e/ui/671-1.spec.ts, e2e/ui/671-2.spec.ts, e2e/ui/671-3.spec.ts
- [ ] A10: Run every check of this plan and hand Dandan the two hand checks — test:ci, test:server, build, lint, lint:icons, lint:reuse, log-query; evidence into Execution Notes; then the human cards

### Plan 686 — The table sheet: seat, finish, move and cancel a booking from its table on the room (`plans/686-table-sheet-seat-finish-move-cancel-from-the-room.plan.md`)
- [ ] A1: Add the pure rule that finds the next booking of a table — nextOnTable with spec cases: none, one later, the now booking left out, cancelled ones ignored — src/app/core/utils/table-state.util.ts, src/app/core/utils/table-state.util.spec.ts
- [ ] A2: Build the sheet that shows what is on a table now and what comes next — the shell as a bottom sheet, header, the two blocks, the not-live line; all dictionary keys of this plan — src/app/pages/bookings/components/table-sheet/table-sheet.component.ts, .html, .scss, public/assets/data/dictionary.json
- [ ] A3: Let the host mark arrived, finished, no-show and cancel from the sheet — the actions per status, one call at a time, the cancel question, the three result paths; the sheet spec — src/app/pages/bookings/components/table-sheet/table-sheet.component.ts, .html, src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts
- [ ] A4: Open the sheet from a tap on the room and reload the room after an action — the floor view listens to the map's tap, owns the open table, reloads the board on changed — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html
- [ ] A5: Let the host move a party to another table with two taps — move mode in the floor view, the banner, selected keys on the map, the tables write, the refused and failed paths, every way out; spec cases — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, .scss, src/app/pages/bookings/components/floor-view/floor-view.component.spec.ts
- [ ] A6: Record the sheet where the next plan looks for it — the folder map and the registry rows — src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A7: Write the two screen checks that run in the real app — signInQa, the tables module added to the business answer, stateful stubs of the floor-plan, profile, day, status and tables calls; screenshots — e2e/ui/686-1.spec.ts, e2e/ui/686-2.spec.ts
- [ ] A8: Run every check of this plan and hand Dandan the hand check — test:ci, build, lint, lint:icons, lint:reuse, log-query; evidence into Execution Notes; then the human card

### Plan 672 — Phone booking and walk-in dialogs, and the "arriving next" and "not assigned" lists on the service screen (`plans/672-phone-booking-and-walk-in-dialogs-arriving-next-and-not-assigned.plan.md`)
- [ ] A1: Add the pure rules of the two lists and of the free-table choice — arrivingNext with the late flag, freeTablesFor; every spec case of the Done-when — src/app/core/utils/table-state.util.ts, src/app/core/utils/table-state.util.spec.ts
- [ ] A2: Build the phone-booking dialog a host fills while on the phone — the shell, client picker without its add row, new-guest fields, date, party, area, notes, the leave rules; all dictionary keys of this plan — src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.ts, .html, .scss, public/assets/data/dictionary.json
- [ ] A3: Show the free times and the table the engine offers before saving — availability chips with their three states, the engine preview on the small map, the owner's tap on another table, staff read-only — src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.ts, .html
- [ ] A4: Save the phone booking and handle a full time with alternatives — the create call, the success message with the stored table, the no-table answer with alternative chips, the failure path; the dialog spec — src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.ts, src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.spec.ts
- [ ] A5: Build the walk-in dialog that seats a party at once — party size, table from the sheet or picked on the small map, optional guest details, the walk-in call and its results; spec — src/app/pages/bookings/components/walk-in-dialog/walk-in-dialog.component.ts, .html, .scss, .spec.ts
- [ ] A6: Put the two buttons on the service screen and the walk-in button on a free table's sheet — the bar buttons, live-only rule for walk-in, the sheet button, reload after each success — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, src/app/pages/bookings/components/table-sheet/table-sheet.component.ts, .html, src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts
- [ ] A7: Show who arrives next and which bookings have no table, beside the room — the two list components with single-line rows, the arrived action, the assign action through the pick-a-table mode, empty states, the side column on desktop and under the room below it; spec cases — src/app/pages/bookings/components/service-lists/arriving-list.component.ts, .html, .scss, src/app/pages/bookings/components/service-lists/unassigned-list.component.ts, .html, .scss, src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, .scss, src/app/pages/bookings/components/floor-view/floor-view.component.spec.ts
- [ ] A8: Record the new pieces where the next plan looks for them — the folder map and the registry rows — src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A9: Write the three screen checks that run in the real app — signInQa, the tables module added to the business answer (and the staff role for the second), stateful stubs of the floor-plan, profile, day, availability, create and walk-in calls; screenshots — e2e/ui/672-1.spec.ts, e2e/ui/672-2.spec.ts, e2e/ui/672-3.spec.ts
- [ ] A11: Let the owner rescue a table request that could not be approved because the hour is full — the approve-table dialog with alternative chips and the owner's table choice, opened by the requests page on the no-table answer; its spec and one screen check — src/app/pages/requests/components/approve-table-dialog/approve-table-dialog.component.ts, .html, .scss, .spec.ts, src/app/pages/requests/requests.page.ts, e2e/ui/672-4.spec.ts
- [ ] A10: Run every check of this plan and hand Dandan the hand checks — test:ci, build, lint, lint:icons, lint:reuse, log-query; evidence into Execution Notes; then the human cards

### Plan 673 — The waiting list: its routes on the server and its drawer on the service screen (`plans/673-waiting-list-on-the-server-and-its-drawer.plan.md`)
- [ ] A1: Make the walk-in one function that two routers can call — move the body of the walk-in route into createWalkIn unchanged (or use the function plan 668 already exports), the route calls it; the walk-in tests untouched and green — server/services/table-bookings.js, server/routes/bookings.js
- [ ] A2: Build the five waiting-list routes with their checks — list with the server time, add with the today rule, notify as a stamp only, left, the status moves and their refusals, scoped reads and writes, logs without names — server/routes/waitlist.js
- [ ] A3: Seat a waiting party so that exactly one booking is created — the status claim, the walk-in call with guest or name, the link to the booking, the status put back when the table is refused — server/routes/waitlist.js
- [ ] A4: Prove the routes with tests — every case of the Done-when: modules, roles, validation, moves, seat on a free and on a taken table, two seats at once, another business, the log capture — server/test/waitlist.test.js, server/breadcrumbs.md
- [ ] A5: Give the browser one client for the waiting list — the API map entry, the five calls with codes, the model re-export; spec with the HTTP testing controller — src/app/core/services/http-storage.adapter.ts, src/app/core/services/waitlist-data.service.ts, src/app/core/services/waitlist-data.service.spec.ts, src/app/core/models/waitlist-entry.model.ts, src/app/core/services/breadcrumbs.md, src/app/core/models/breadcrumbs.md
- [ ] A6: Build the drawer where a host adds a party and sees the order and the waiting time — the shell, the add form, the rows with position and minutes from the server time, loader, failed and empty states; all dictionary keys of this plan — src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts, .html, .scss, public/assets/data/dictionary.json
- [ ] A7: Let the host mark ready, seat and left from a row — the three actions with their results, seating through the pick-a-table mode with the fitting free tables; the drawer spec — src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts, .html, src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.spec.ts, src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html
- [ ] A8: Put the waiting list on the service screen — the button with its number, the waiting pill, the list read with the board and on focus — src/app/pages/bookings/components/floor-view/floor-view.component.ts, .html, .scss, src/app/pages/bookings/components/floor-view/floor-view.component.spec.ts
- [ ] A9: Point at the waiting party that fits a freed table — firstWaitingFit with spec cases, the line and button on a free table's sheet, the message after finished — src/app/core/utils/table-state.util.ts, src/app/core/utils/table-state.util.spec.ts, src/app/pages/bookings/components/table-sheet/table-sheet.component.ts, .html, src/app/pages/bookings/components/table-sheet/table-sheet.component.spec.ts
- [ ] A10: Record the new pieces where the next plan looks for them — the folder map and the registry rows — src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A11: Write the screen check that runs in the real app — signInQa, the tables module added to the business answer, stateful stubs of the floor-plan, profile, day, waitlist and seat calls; screenshot — e2e/ui/673-1.spec.ts
- [ ] A12: Run every check of this plan and hand Dandan the hand checks — test:server, test:ci, build, both lints, lint:icons, lint:reuse, the arch gate, log-query; evidence into Execution Notes; then the human cards

### Plan 674 — A demo restaurant: a seeded room, a week of bookings and a waiting list, and the setup step "draw your room" (`plans/674-demo-restaurant-seed-and-draw-your-room-onboarding-step.plan.md`)
- [ ] A1: Describe the demo restaurant as plain data that never collides with itself — the business, owner, profile with table settings, the 14-table room with its two joins, six clients, the fixed asks placed by the engine into 40 bookings with statuses from the clock, four waiting parties; pure and deterministic — server/scripts/lib/demo-restaurant-data.js
- [ ] A2: Write the seed command with the same safety rules as the catering demo — local only, dry run by default, schema check before any write, missing ids only, password from the environment — server/scripts/seed-demo-restaurant.js
- [ ] A3: Give every live demo booking its tables through the hold claim — claim before insert, stop on a taken table, release on a failed insert, skip claims for bookings that exist, the dry-run line — server/scripts/seed-demo-restaurant.js
- [ ] A4: Prove the seed with tests — counts and schemas, no shared table at one time, the three clocks, dry run writes nothing, second run inserts nothing, local only, the day and floor-plan reads of the seeded business — server/test/seed-demo-restaurant.test.js, server/breadcrumbs.md
- [ ] A5: Tell a restaurant with table service to draw its room first — the floor-plan item behind the module check with its done rule; test cases for with and without the module and the unchanged totals — server/services/front-desk-setup.js, server/test/front-desk-setup.test.js
- [ ] A6: Send the new checklist row to the floor plan editor — the path rule of the card, the dictionary key, the card spec — src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.ts, src/app/pages/dashboard/components/front-desk-checklist-card/front-desk-checklist-card.component.spec.ts, public/assets/data/dictionary.json
- [ ] A7: Write the screen check that runs in the real app — signInQa, the setup-status answer stubbed with the floor-plan item, the tap and the address; screenshot — e2e/ui/674-1.spec.ts
- [ ] A8: Run every check of this plan and hand Dandan the hand check — test:server, test:ci, the refused atlas run, build, both lints, log-query; evidence into Execution Notes; then the human card with the exact seed command

### Plan 675 — The conversation pipeline on the server: inbound handler, the one sender, the template catalogue and the simulator transport (`plans/675-conversations-and-messages-on-the-server-inbound-outbound-simulator.plan.md`)
- [ ] A1: Fix the closed list of messages the business may send outside a live conversation — the eight templates with their parameters, one-line values, button ids from a token, the bad-template error; its test — shared/schemas/front-desk/message-templates.ts, server/test/message-templates.test.js
- [ ] A2: Add the simulator transport and the one place that knows a channel by name — sim transport, channelFor with the descriptor, the stand-in for a channel not built yet, the test hooks — server/services/channels/index.js, server/services/channels/sim-channel.js
- [ ] A3: Keep one live conversation per guest and channel — find or create by live key, the race of two first messages, load and close, the client counter — server/services/conversations.js, server/test/helpers/conversation-fixtures.js
- [ ] A4: Send every outbound message through one function that can refuse — do-not-contact, the test rule, a profile that is not live, the window, the button limit, a failed send; its test file — server/services/outbound.js, server/test/outbound.test.js
- [ ] A5: Handle every inbound message in one place, once — the duplicate check, the client by phone, the stored message, the window, the button registry, the wait that joins a burst, the turn hook; its test file with the log check — server/services/inbound.js, server/test/inbound.test.js
- [ ] A6: Let the owner write as a test guest and wipe what the test left — the inbound route with its refusals, the test-data delete, both owner or platform admin only; the router test — server/routes/sim.js, server/test/sim-router.test.js
- [ ] A7: Keep test bookings out of the front desk numbers — the one filter and its test case — server/services/frontdesk-stats.js, server/test/frontdesk-stats.test.js
- [ ] A8: Record the new pieces where the next plans look for them — the folder map, the registry rows, the map's extension lines — server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md, docs/restaurant/restaurant-map.md
- [ ] A9: Run every check of this plan and hand Dandan the template list to confirm — test:server, build, both lints, the two greps, log-query; evidence into Execution Notes

### Plan 687 — Conversations for members on the server: the list, the thread, reply, take over, hand back and close (`plans/687-conversations-for-members-list-thread-reply-take-over-close.plan.md`)
- [ ] A1: Read a business's conversations in three queries, however many there are — the list function with status, test, limit and paging, the client and newest-message joins — server/services/conversations.js
- [ ] A2: Let a member see the list and one thread — the two reads with the server's time, the unread reset, access for members only — server/routes/conversations.js
- [ ] A3: Let a member answer a guest through the one sender — text or a template, the input limits, the refusals as answers, the take-over that a reply implies — server/routes/conversations.js
- [ ] A4: Let a member take a conversation over, hand it back and close it — the three moves, each conditional on the status that was read — server/routes/conversations.js
- [ ] A5: Stop closed conversations from staying forever — the new retention number, the delete of old closed conversations with their messages, the updated test — server/jobs/retention.js, server/test/retention.test.js
- [ ] A6: Prove that another business reaches nothing and that logs stay clean — the router's test file with the access, list, thread, reply, moves and logs blocks — server/test/conversations-router.test.js
- [ ] A7: Record the router and run every check — the folder map, the map's extension line, test:server, build, lint, log-query; evidence into Execution Notes — server/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 676 — Things that happen by themselves: the scheduler, the reminder with Confirm and Cancel, automatic no-show, waiting-list expiry and the orphan-hold sweep (`plans/676-scheduler-and-jobs-reminder-late-no-show-waitlist-expiry.plan.md`)
- [ ] A1: Make the status move of a booking one function so a job and a guest's tap make the same move — the move out of the route with no change of behaviour, the exported moves table; the untouched route tests as proof — server/services/table-bookings.js, server/routes/bookings.js
- [ ] A2: Add the scheduler that runs the jobs once a minute while the server is awake — runDue with one try per job, start and stop, no timer under tests, the start after listen and the stop on shutdown — server/jobs/scheduler.js, server/index.js
- [ ] A3: Remind today's guests once at the business's hour — the candidates, the per-business skip, the claim, the send through the one sender, the single-booking function the simulator reuses — server/jobs/reminders.js
- [ ] A4: Mark a no-show by itself only where the owner asked for it — the candidates, the hold-minutes rule, the shared status move — server/jobs/no-show.js
- [ ] A5: Clear yesterday's waiting list and free tables a crash left held — the expiry update, the two-tick orphan sweep with its in-memory candidates — server/jobs/waitlist-expire.js, server/jobs/orphan-holds.js
- [ ] A6: Let the guest's Confirm and Cancel taps move the booking — the two handlers with the token check and the cutoff, their registration in the inbound handler — server/services/booking-buttons.js, server/services/inbound.js
- [ ] A7: Let the owner jump the clock in the simulator — the clock route with its refusals, sharing the jobs' single-booking functions — server/routes/sim.js
- [ ] A8: Send the table-is-ready message of the waiting list when the guest has a conversation — the send after the stamp, the sent flag in the answer — server/routes/waitlist.js
- [ ] A9: Prove every job runs its work exactly once — the scheduler and buttons test files, the clock and notify cases, the log check — server/test/scheduler.test.js, server/test/booking-buttons.test.js, server/test/sim-router.test.js, server/test/waitlist.test.js
- [ ] A10: Write down what the scheduler needs in production and record the new pieces — the go-live note, the folder map, the registry rows, the map's extension lines — docs/security-go-live.md, server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md, docs/restaurant/restaurant-map.md
- [ ] A11: Run every check of this plan — test:server, build, lint, the grep, log-query; evidence into Execution Notes

### Plan 677 — The inbox: conversation list, thread, take over and hand back, the linked card and the reply box (`plans/677-inbox-conversation-list-thread-take-over-hand-back-reply.plan.md`)
- [ ] A1: Give the browser one client for guest conversations — list, open a thread, reply, send a template, take over, hand back, close, with error codes returned as codes; the path entry and the model types; spec — src/app/core/services/conversation-data.service.ts, src/app/core/services/conversation-data.service.spec.ts, src/app/core/services/http-storage.adapter.ts, src/app/core/models/conversation.model.ts
- [ ] A2: Build the one message thread the inbox and the simulator both draw — bubbles by side, template bodies, author tag, delivery state with icon and label, buttons, day lines; spec — src/app/shared/chat-thread/chat-thread.component.ts, .html, .scss, .spec.ts
- [ ] A3: Open the inbox from the front desk chips and count what waits for a person — the two lazy routes, the group prefix, the chip with its number, the badge service, the header total, the four icons; specs — src/app/app.routes.ts, src/app/app.config.ts, src/app/core/components/tab-chips/tab-chips.component.ts, .html, .spec.ts, src/app/core/services/inbox-badge.service.ts, .spec.ts, src/app/core/components/header/header.component.ts, .html, .spec.ts
- [ ] A4: Show who wrote and who holds each conversation — the page with its header, the filter chips, the ordered single-line rows with tags and unread numbers, loading, empty and failed states; all dictionary keys of this plan — src/app/pages/inbox/inbox.page.ts, .html, .scss, public/assets/data/dictionary.json
- [ ] A5: Show one conversation with its window clock and the booking or request it is about — the thread column, the header line, the linked card with its link, not-found and failed states, list then thread on a phone — src/app/pages/inbox/inbox.page.ts, .html, .scss
- [ ] A6: Let a member take a conversation, answer and hand it back — the three buttons, the reply box with its keys and failure paths, the per-conversation draft, the template choice once the window is closed — src/app/pages/inbox/components/reply-box/reply-box.component.ts, .html, .scss, .spec.ts, src/app/pages/inbox/inbox.page.ts
- [ ] A7: Keep the screen fresh without a live connection — list and thread timers that stop when the page is hidden or left, reload on focus; the page spec — src/app/pages/inbox/inbox.page.ts, src/app/pages/inbox/inbox.page.spec.ts
- [ ] A8: Record the new pieces where the next plan looks for them — the chat-thread family, the http lines, the inventory row, the four folder maps, the map's extension line — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md, src/app/shared/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/core/models/breadcrumbs.md, docs/restaurant/restaurant-map.md
- [ ] A9: Write the three screen checks that run in the real app — signInQa, stateful answers of the conversation calls, the 375 px case; screenshots — e2e/ui/677-1.spec.ts, e2e/ui/677-2.spec.ts, e2e/ui/677-3.spec.ts
- [ ] A10: Run every check of this plan and hand Dandan the hand checks — test:ci, build, lint, lint:icons, lint:reuse, the arch gate, log-query; evidence into Execution Notes; then the human cards

### Plan 678 — The simulator: a phone chat as a test guest, with buttons, the window clock and clear test data (`plans/678-simulator-screen-phone-chat-as-a-test-guest.plan.md`)
- [ ] A1: Give the browser one client for the three test routes — guest sends, guest taps a button, run a job now, clear test data, with error codes returned as codes; the path entry; spec — src/app/pages/frontdesk/simulator/services/simulator.service.ts, src/app/pages/frontdesk/simulator/services/simulator.service.spec.ts, src/app/core/services/http-storage.adapter.ts
- [ ] A2: Let the simulator read a thread as the guest without clearing the business's unread number — the optional peek flag on the thread read and its spec case — src/app/core/services/conversation-data.service.ts, src/app/core/services/conversation-data.service.spec.ts
- [ ] A3: Open the simulator page for the owner only and say clearly that nothing is sent — the lazy route, the owner check with its message, the banner, the two-column and one-column layout, the two icons; all dictionary keys of this plan — src/app/app.routes.ts, src/app/app.config.ts, src/app/pages/frontdesk/simulator/simulator.page.ts, .html, .scss, public/assets/data/dictionary.json
- [ ] A4: Pick a test guest or make a new one — the guest list with its loading, empty and failed states, the new-guest fields with their checks — src/app/pages/frontdesk/simulator/simulator.page.ts, .html
- [ ] A5: Write as the guest and see the business answer in a phone-shaped chat — the frame, the shared thread from the guest's side, the message box with its failure paths, button taps, the fast and slow refresh — src/app/pages/frontdesk/simulator/simulator.page.ts, .html, .scss
- [ ] A6: Show the 24-hour window and make the reminder or the late mark happen now — the window line, the two clock buttons with their disabled rule and results — src/app/pages/frontdesk/simulator/simulator.page.ts, .html
- [ ] A7: Remove everything the tests created with one confirmed press — the clear button, the shared confirmation, the results; the page spec — src/app/pages/frontdesk/simulator/simulator.page.ts, src/app/pages/frontdesk/simulator/simulator.page.spec.ts
- [ ] A12: Keep test guests out of the real clients list, the client picker and the downloads — the real-clients computed and its three readers, test bookings out of the bookings file; specs — src/app/core/services/client-data.service.ts, src/app/pages/clients/components/client-list/client-list.component.ts, src/app/shared/client-picker/client-picker.component.ts, src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts
- [ ] A13: Make the waiting list say whether the table-is-ready message was really sent — the sent flag from the call, the new tooltip, the two result messages; specs — src/app/core/services/waitlist-data.service.ts, src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts, .html, .spec.ts
- [ ] A8: Link the simulator and the inbox to each other — the owner-only header link on the inbox, the open-in-inbox link on the phone frame; the inbox spec case — src/app/pages/inbox/inbox.page.ts, src/app/pages/inbox/inbox.page.html, src/app/pages/inbox/inbox.page.spec.ts
- [ ] A9: Record the new pieces where the next plan looks for them — the registry lines, the inventory row, the folder map, the map's extension line — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md, docs/restaurant/restaurant-map.md
- [ ] A10: Write the three screen checks that run in the real app — signInQa, stateful answers of the sim and conversation calls; screenshots — e2e/ui/678-1.spec.ts, e2e/ui/678-2.spec.ts, e2e/ui/678-3.spec.ts
- [ ] A11: Run every check of this plan and hand Dandan the hand checks — test:ci, build, lint, lint:icons, lint:reuse, the arch gate, log-query; evidence into Execution Notes; then the human cards

### Plan 679 — The assistant's turn on the server: the key seam, the prompt, the answer schema and levels 0 and 1 (`plans/679-assistant-turn-on-the-server-prompt-answer-schema-guardrails.plan.md`)
- [ ] A1: Put the model key behind one function so a business can get its own key later — keyFor returning the environment key, the one line in the model client, its test — server/services/ai-key.js, server/services/gemini-client.js, server/test/ai-key.test.js
- [ ] A2: Let the server say a fixed Hebrew sentence without writing Hebrew in code — fixedText and reasonText over the shipped dictionary, the two new keys, the test — server/utils/fixed-text.js, public/assets/data/dictionary.json, server/test/fixed-text.test.js
- [ ] A3: Define what the model must answer and write the assistant's rules in English — the answer schema, the system prompt, the today block, the request body with facts, kinds and the last twelve messages; the prompt test — shared/schemas/front-desk/turn-answer.schema.ts, server/services/frontdesk-prompt.js, server/test/frontdesk-prompt.test.js
- [ ] A4: Make the one model call of the assistant where model calls are allowed — askTurnModel with parsing and schema check, the sub-router file and its mount line — server/routes/ai/frontdesk.js, server/routes/ai.js
- [ ] A5: Build the turn so the server decides and the model only proposes — runTurn steps one to ten, decide, the two handoffs, the cap from the ledger, the registration with the inbound handler, the guardrails seam with its two checks — server/services/frontdesk-turn.js, server/services/frontdesk-guardrails.js
- [ ] A6: Write a complete request from a conversation the way a form request is written — the createRequest call with the conversation's client and channel, the optional test flag — server/utils/request-create.js, server/services/frontdesk-turn.js
- [ ] A7: Give the inbox a way to ask for a draft reply — the suggest route with its limiter, permission and scoping, and its test — server/routes/ai/frontdesk.js, server/test/ai-frontdesk-suggest.test.js
- [ ] A8: Prove every branch with the model faked — level 0, level 1, request, closed day, every failure, the cap, test data, logs — server/test/frontdesk-turn.test.js
- [ ] A9: Record what was built where the next plans look — the folder map and the map's extension lines; run every check and paste the evidence — server/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 689 — The assistant's guardrails: blocked replies and the rules that hand a conversation to a person (`plans/689-assistant-guardrails-blocked-replies-and-handoff-rules.plan.md`)
- [ ] A1: Keep the word lists as data so a list can change without touching the checks — the five frozen lists with their Hebrew and English fragments — server/constants/frontdesk-guard-words.js
- [ ] A2: Stop a conversation that needs a person before any model call is made — preCheck with the keyword, active hours and eight turns rules, and its tests — server/services/frontdesk-guardrails.js, server/test/frontdesk-guardrails.test.js
- [ ] A6: Let a guest stop all messages with one sentence — the removal phrase list, the one fixed answer, the do-not-contact flag, the handoff, and their tests — server/constants/frontdesk-guard-words.js, server/services/frontdesk-guardrails.js, server/services/frontdesk-turn.js, public/assets/data/dictionary.json, server/test/frontdesk-guardrails.test.js
- [ ] A3: Block every reply the rules forbid — the ordered checks for internals, invented links, deferred promises, completion claims, unsupported prices, the greeting rule and low content, each with its test — server/services/frontdesk-guardrails.js, server/test/frontdesk-guardrails.test.js
- [ ] A4: Wire the checks into the turn and remember one empty turn — the two calls, the handoff with its sentence, the low-turn flag on the conversation, the suggest mode rules, the blocked log line — server/services/frontdesk-turn.js, shared/schemas/entities/conversation.schema.ts
- [ ] A5: Prove the whole path with the model faked and record the Contract lines — the added turn and suggest cases, the folder map, the map's extension lines; run every check and paste the evidence — server/test/frontdesk-turn.test.js, server/test/ai-frontdesk-suggest.test.js, server/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 680 — The assistant books, changes and cancels a table through the engine, with fixed sentences and buttons (`plans/680-assistant-books-changes-cancels-a-table-through-the-engine.plan.md`)
- [ ] A1: Teach the model's answer and prompt the three table wishes without letting it speak about room — the book intent, the table fields, the table section and the area list only when table service is on; the prompt test — shared/schemas/front-desk/turn-answer.schema.ts, server/services/frontdesk-prompt.js, server/test/frontdesk-prompt.test.js
- [ ] A2: Add the fixed sentences the server speaks about tables — the eighteen keys with their Hebrew values — public/assets/data/dictionary.json
- [ ] A3: Collect what is missing and make an offer only after the engine answered — merge with what is pending, the three questions, the offer with its buttons, alternatives, the sentences for the other engine answers — server/services/frontdesk-tables.js
- [ ] A4: Turn the guest's tap into a booking or a request by the owner's confirm mode — the four button handlers with no model call, confirm through the booking service, the lost race, the expired offer — server/services/frontdesk-tables.js
- [ ] A5: Let a guest cancel or move a booking by chat inside the cutoff — find the bookings, the pick buttons, the two service functions and the member route calling the moved body — server/services/frontdesk-tables.js, server/services/table-bookings.js, server/routes/bookings.js
- [ ] A6: Route the three intents in the turn and block a time or a table number the model made up — the branch in the turn, the level 0 rule, the two reply checks and their tests — server/services/frontdesk-turn.js, server/services/frontdesk-guardrails.js, server/routes/ai/frontdesk.js, server/test/frontdesk-guardrails.test.js, server/test/frontdesk-turn.test.js
- [ ] A7: Prove every branch on the simulator transport with the model faked — book in both modes, missing fields, full, lost race, other, expired, reasons, cancel, change, level 0, no tables, test data, logs — server/test/frontdesk-tables.test.js
- [ ] A8: Record the new piece and the Contract lines, then run every check — the folder map, the map's extension lines, the evidence in Execution Notes — server/breadcrumbs.md, docs/restaurant/restaurant-map.md

### Plan 681 — The assistant's eval set: 30 Hebrew dialogues with a runner, and its suggestion on the request card (`plans/681-eval-set-30-hebrew-dialogues-and-suggestion-on-the-request-card.plan.md`)
- [ ] A1: Fix the shape of one test dialogue so thirty of them can be data, not code — the strict dialogue schema and the fixed fourteen-table room, reusing the engine fixture — server/eval/frontdesk/dialogue-schema.js, server/eval/frontdesk/room14.js
- [ ] A2: Write the thirty Hebrew dialogues with what the server is expected to do in each — twenty restaurant, five caterer, five private chef, every tag covered, each with its scripted model answers — server/eval/frontdesk/dialogues/
- [ ] A3: Build the runner that plays a dialogue through the real pipeline and scores the result — loadDialogues, runDialogue on the simulator channel with a test business, scoreDialogue from the stored rows, scripted and live modes, the command line with its exit codes — server/scripts/ai-eval-frontdesk.js
- [ ] A4: Prove the runner and the set in the test suite with no key and no network — file counts and tags, all thirty passing on the scripted model, one call per model turn, test rows only — server/test/frontdesk-eval.test.js
- [ ] A5: Let the assistant say what it would do with a request it created — the optional suggested field in the answer schema, the two prompt sentences, the server's cleaning and writing rule, the existing turn tests kept green — server/services/frontdesk-turn.js, server/services/frontdesk-prompt.js, server/test/frontdesk-turn.test.js, server/test/frontdesk-suggested.test.js
- [ ] A6: Show the suggestion on the request card and prove it reaches the decision record — the line under the verdict, three dictionary keys, the card spec, the decision-row test — src/app/pages/requests/components/request-card/request-card.component.html, src/app/pages/requests/components/request-card/request-card.component.spec.ts, public/assets/data/dictionary.json
- [ ] A7: Check the card in the running app and record what changed — one screen check with the API answered by the spec, the folder map lines, the map's extension line — e2e/ui/681-1.spec.ts, server/breadcrumbs.md, docs/restaurant/restaurant-map.md
- [ ] A8: Run every check of this plan and hand Dandan the live run — test:server, test:ci, build, both lints, log-query, the dry run; evidence into Execution Notes; then the one hand check

### Plan 682 — The inbox asks the assistant: "suggest a reply" for a member, and "fix this answer" that drafts a knowledge item (`plans/682-suggest-a-reply-and-fix-this-answer-in-the-inbox.plan.md`)
- [ ] A1: Let a member turn a wrong assistant answer into a draft fact for the owner — the fix route with its checks, the one model call, the fallback draft when the model is unavailable, the log line; the English prompt file — server/routes/ai/frontdesk.js, server/services/knowledge-correction-prompt.js
- [ ] A2: Prove the fix route with the model faked — the draft item and its fields, the fallback, every refusal, the limiter, the log content, a simulator conversation — server/test/ai-frontdesk-fix.test.js
- [ ] A3: Give the browser the two calls the inbox needs — suggest and fixAnswer on the conversation service, with their spec cases — src/app/core/services/conversation-data.service.ts, src/app/core/services/conversation-data.service.spec.ts
- [ ] A4: Show the assistant's drafted reply above the reply box — the suggestion bar with send, edit, dismiss and ask, its loading and failure states, the phone layout; spec — src/app/pages/inbox/components/suggestion-bar/suggestion-bar.component.ts, .html, .scss, .spec.ts
- [ ] A5: Wire the bar into the thread so a suggestion can be sent or moved into the reply box — when it shows, the used and dismissed rules, the refusal path; all dictionary keys of this plan — src/app/pages/inbox/inbox.page.ts, src/app/pages/inbox/inbox.page.html, src/app/pages/inbox/inbox.page.spec.ts, public/assets/data/dictionary.json
- [ ] A6: Put a fix action under every answer the assistant wrote — the optional input and output on the shared thread, the flag icon; the simulator unchanged; spec — src/app/shared/chat-thread/chat-thread.component.ts, .html, .spec.ts, src/app/app.config.ts
- [ ] A7: Build the dialog where the member types the right answer — the quoted message, the answer field, the issue choice with its tooltip, save, failure and leave rules; spec — src/app/pages/inbox/components/fix-answer-dialog/fix-answer-dialog.component.ts, .html, .scss, .spec.ts
- [ ] A8: Record the new pieces where the next plan looks for them — the folder maps, the registry rows, the map's extension line — src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/restaurant/restaurant-map.md
- [ ] A9: Write the three screen checks that run in the real app — signInQa, the conversations, messages, suggest, reply and fix calls answered by the spec; screenshots — e2e/ui/682-1.spec.ts, e2e/ui/682-2.spec.ts, e2e/ui/682-3.spec.ts
- [ ] A10: Run every check of this plan and hand Dandan the hand checks — test:server, test:ci, build, lint, lint:icons, log-query; evidence into Execution Notes; then the human cards

### Plan 683 — Real WhatsApp: the second transport, the signed webhook, and the alert to the owner's phone (`plans/683-whatsapp-transport-signed-webhook-owner-alert.plan.md`)
- [ ] A1: Build the switch and the real transport so the pipeline can reach a phone — the config reader, the three message shapes, the result mapping, the send to a phone without a conversation, registration in the channel index — server/services/channels/whatsapp-channel.js, server/services/channels/index.js
- [ ] A2: Decide which business an incoming message belongs to without reading its text — the receiving number first, then the sender's open conversation — server/services/whatsapp-routing.js
- [ ] A3: Open the signed door for incoming messages — the verify handshake, the signature check before any parse, the immediate answer, the in-process handling of messages and delivery states, the test hook; the mount with a raw body for this route only — server/routes/webhooks-whatsapp.js, server/app.js
- [ ] A4: Prove the door and the transport with recorded shapes and a faked network — six fixture files, the off, verify, signature, inbound, routing and log cases, the transport cases — server/test/fixtures/whatsapp/, server/test/whatsapp-webhook.test.js, server/test/whatsapp-channel.test.js
- [ ] A5: Tell the owner on his own phone when something waits for him — the ninth template, the two alert time fields, the one service with the six-hour and opt-in rules, its two callers — shared/schemas/front-desk/message-templates.ts, shared/schemas/entities/request.schema.ts, shared/schemas/entities/conversation.schema.ts, server/services/owner-alert.js, server/utils/request-create.js, server/services/frontdesk-turn.js, server/test/owner-alert.test.js, server/test/message-templates.test.js
- [ ] A6: Give the operator one command that connects a business to a number — the script with its refusal of a number already in use, tested through its exported function — server/scripts/set-front-desk-whatsapp.js, server/test/whatsapp-webhook.test.js
- [ ] A7: Hold the new door to the ownership rule — the webhook file in the rule's file list, the two guest-door tests — docs/brain/invariants.md, server/test/invariants.test.js
- [ ] A8: Write down how to switch it on safely — the go-live section with gate G-WA's list, the deployment variables comment, the folder map, the map's extension line — docs/security-go-live.md, render.yaml, server/breadcrumbs.md, docs/restaurant/restaurant-map.md
- [ ] A9: Run every check of this plan and hand Dandan the two phone checks — test:server, test:ci, build, server lint, the channel-name grep, the architecture gate, log-query; evidence into Execution Notes

### Plan 699 — Zones on the room map: every area has a colour and a shape, tables wear their area's colour, joined tables stand out
- [ ] A1: Let an area carry a colour and a rectangle in the stored plan, and have the server refuse a zone outside the room or on top of another — the two optional fields, the two issue codes, starting colours — shared/schemas/entities/floor-plan.schema.ts, shared/schemas/front-desk/floor-plan-check.ts, server/test/floor-plan-check.test.js
- [ ] A2: Write the zone cell arithmetic as pure tested functions — colorOf, rectFromCells, cellAtPoint (RTL), resizedRect, movedRect, rectsOverlap, rectInGrid, tableCentreIn — src/app/shared/floor-map/floor-zones.util.ts, src/app/shared/floor-map/floor-zones.util.spec.ts
- [ ] A3: Add the zone and joined colours and the tooltip look to the shared styles — eight zone tokens and the joined token, the `.c-tip` bubble, the aria-disabled look of `.c-icon-btn` — src/styles.scss
- [ ] A3b: Build the shared tooltip that shows at once on hover, focus and tap and never leaves the screen — TipDirective on placeInViewport and the popover top layer — src/app/shared/tip/tip.directive.ts, src/app/shared/tip/tip.directive.spec.ts
- [ ] A4: Draw the zones on the shared map and colour the tables — zones layer with labels, colorTables, outline selection, joinedKeys with the link mark — src/app/shared/floor-map/floor-map.component.ts, .html, .scss, .spec.ts
- [ ] A5: Let a page draw, move and resize a zone on the map — zoneEditable, selectedZoneKey with four handles, drawZoneKey with the preview and Escape, zoneDrawn / zoneChanged / zoneTapped — src/app/shared/floor-map/floor-map.component.ts, .html, .scss, .spec.ts
- [ ] A6: Write the editor rules for zones — withZone (refusals, tables inside join the area), withTableDropped, minGrid with zones, a free colour for a new area — src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.ts, src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.spec.ts
- [ ] A7: Wire the editor to the new map — area colours on tables, joined tables marked, no more fading, a dropped table joins the zone it lands in — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, .html, .spec.ts
- [ ] A8: Make the reason a blocked area cannot be removed visible at once — appTip on the bin, title removed — src/app/pages/frontdesk/floor-plan/components/room-panel/room-panel.component.ts, .html, .spec.ts
- [ ] A9: Add the Hebrew texts — the four keys of the UI notes — public/assets/data/dictionary.json
- [ ] A10: Record the new pieces so later plans find them — the floor-map family entry (new inputs, outputs, the zones util), the new `tooltip` family, the shared folder map, the inventory — docs/brain/component-families.md, src/app/shared/breadcrumbs.md, docs/brain/inventory.md (regenerated with `node scripts/inventory.mjs`)
- [ ] A11: Prove the three screen checks with short scripts — each spec signs in with `signInQa`, answers `GET /api/v1/business` with the `tables` module and `GET /api/v1/floor-plan` with its own plan (same shape as plan 684's add-area screen spec), saves a screenshot — e2e/ui/699-1.spec.ts, e2e/ui/699-2.spec.ts, e2e/ui/699-3.spec.ts

### Plan 700 — Floor plan editor redesign: a toolbar, a canvas with a zone legend, an inspector that edits zones
- [ ] A1: Add the two small draft rules the new screen needs — the colour change of an area and the next "אזור חדש" name — src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.ts, src/app/pages/frontdesk/floor-plan/floor-plan-edit.util.spec.ts
- [ ] A2: Build the zone card — name, eight colour swatches, draw / redraw / clear, the four position and size counters, order, remove with its tooltip reason, the drawing state — src/app/pages/frontdesk/floor-plan/components/zone-panel/zone-panel.component.ts, .html, .scss, .spec.ts
- [ ] A3: Turn the room card into three titled sections — zone rows that open the zone card, add area, compact joins, room size — src/app/pages/frontdesk/floor-plan/components/room-panel/room-panel.component.ts, .html, .scss, .spec.ts
- [ ] A4: Make each join one short line that opens to edit — summary row, one open row, switch instead of the full-width button — src/app/pages/frontdesk/floor-plan/components/joins-list/joins-list.component.ts, .html, .scss, .spec.ts
- [ ] A5: Lay the page out as an editor — header with the unsaved dot, toolbar card with tools and shape glyphs, canvas card with legend, notices, map, status line and empty state, the inspector card choosing table / zone / room — src/app/pages/frontdesk/floor-plan/floor-plan.page.html, src/app/pages/frontdesk/floor-plan/floor-plan.page.scss
- [ ] A6: Wire the tools and the zone editing into the draft — tool and zone signals, draw / change / tap of a zone through withZone with refusals and undo messages, add / remove area, Escape, keyboard keys — src/app/pages/frontdesk/floor-plan/floor-plan.page.ts, src/app/pages/frontdesk/floor-plan/floor-plan.page.spec.ts
- [ ] A7: Register the two tool icons and add the Hebrew texts — src/app/app.config.ts, public/assets/data/dictionary.json
- [ ] A8: Record the new card and the changed pieces — the zone panel in the pages map, the floor-plan-editor family entry (zone panel, compact joins, tools), the inventory — src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md (regenerated with `node scripts/inventory.mjs`)
- [ ] A9: Prove the screen checks with short scripts — each spec signs in with `signInQa`, answers `GET /api/v1/business` with the `tables` module and `GET /api/v1/floor-plan` with its own plan, saves a screenshot; rewrite 684-4 to the new add-area flow — e2e/ui/700-1.spec.ts, e2e/ui/700-2.spec.ts, e2e/ui/700-3.spec.ts, e2e/ui/684-4.spec.ts

### Plan 701 — The assistant answers when Google is busy: a second model on overload, a reason the staff can read, and a steady voice test
- [ ] A1: Stop the flaky voice test by waiting for the last test's ledger writes before clearing them — await the pending writes in beforeEach and afterEach, read only this request's rows — server/test/ai-voice-transcribe.test.js
- [ ] A2: Let the front desk switch to the next free model when Google is overloaded — fallback and deadlineMs options, next-model order, quota skip, attempt cap, fallback log, comment updated; tests for every case and for the unchanged default — server/services/gemini-client.js, server/test/gemini-fallback.test.js, server/test/gemini-client.test.js
- [ ] A3: Give every assistant failure a reason the staff can read — failureReason, assistantFailed on a failed guest turn and removed on the next good one, the schema field — server/services/frontdesk-turn.js, shared/schemas/entities/conversation.schema.ts, server/test/frontdesk-turn.test.js
- [ ] A4: Use the fallback in the front-desk calls and send the reason with a failed suggestion — askTurnModel options and status, fix route options, 502 with reason — server/routes/ai/frontdesk.js, server/test/ai-frontdesk-suggest.test.js
- [ ] A5: Note the opt-in fallback where the next plan looks — server/breadcrumbs.md, docs/brain/inventory.md (only if it lists gemini-client options)
- [ ] A6: Run every check of this plan and hand Dandan the hand check — test:server, the voice test five times, server lint, log-query; evidence into Execution Notes

### Plan 702 — The new-booking map shows before a time is picked, the staff read why the assistant stopped, and sign-out works from the dashboard
- [ ] A1: Show the room and the info icon as soon as the booking window opens — map under plan_ only, choose-a-time line, taps ignored before a time, the whole room without an inner scroll — src/app/pages/bookings/components/new-booking-dialog/new-booking-dialog.component.ts, .html, .scss, .spec.ts
- [ ] A2: Make sign-out work from the dashboard itself — skip the same-page navigation that Angular ignores, keep the unsaved-changes question elsewhere — src/app/core/components/header/header.component.ts, src/app/core/components/header/header.component.spec.ts
- [ ] A3: Read the assistant's failure reason in the browser — suggest returns the reason, the shared util for keys and for when the note shows — src/app/core/services/conversation-data.service.ts, .spec.ts, src/app/core/utils/assistant-failure.util.ts, .spec.ts
- [ ] A4: Tell the staff in Hebrew why the assistant stopped — the reason line in the suggestion bar, the note in the inbox thread and in the simulator — src/app/pages/inbox/components/suggestion-bar/*, src/app/pages/inbox/inbox.page.*, src/app/pages/frontdesk/simulator/simulator.page.*
- [ ] A5: Add the nine Hebrew texts — public/assets/data/dictionary.json
- [ ] A6: Record the new util where the next plan looks — src/app/core/breadcrumbs.md, docs/brain/inventory.md (src/app/pages/breadcrumbs.md and docs/brain/component-families.md only if a line there names a changed piece)
- [ ] A7: Prove the three screen checks with short scripts — each signs in with signInQa and answers the calls itself, saves a screenshot — e2e/ui/702-1.spec.ts, e2e/ui/702-2.spec.ts, e2e/ui/702-3.spec.ts
- [ ] A8: Run every check of this plan and hand Dandan the hand checks — test:ci, build, lint, lint:icons, lint:reuse, log-query; evidence into Execution Notes; then the human cards

### Plan 703 — Shared style pieces: page widths, in-panel list, stat tile, card head, form page, table tokens and a style guard
- [ ] A1: Write the style guard that later plans use as their check — styleFindings with the stylesheet and template rules and the allow list, and its fixture test — scripts/lib/style-guard.mjs, scripts/test/style-guard.test.mjs
- [ ] A2: Add the shared frame, list, tile, card head, form page, table and compact empty engines at the end of the global stylesheet — src/styles.scss
- [ ] A3: Give the empty state a compact size for cards and drawers — src/app/shared/empty-state/empty-state.component.ts, .html, .spec.ts
- [ ] A4: Show every new piece on the catalog page and clear its literal values — src/app/pages/dev-catalog/dev-catalog.page.html, .scss, .ts, .spec.ts
- [ ] A5: Prove the append-only rule and the clean catalog in one test — scripts/test/style-703.test.mjs
- [ ] A6: Record the pieces, the page-width, icon-size and token-mapping rules in the registry and regenerate the inventory — docs/brain/component-families.md, docs/brain/inventory.md, src/app/shared/breadcrumbs.md

### Plan 704 — Menu library and trash on the shared list page
- [ ] A1: Put the event-menu list on the shared list page with one line per event and the filters in the side panel — src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html, .ts, .scss
- [ ] A2: Prove the menu list keeps its rows, filters, search and row menu — src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts
- [ ] A3: Turn the trash into one searchable list with type filters, shared buttons and a real popup for history — src/app/pages/trash/trash.page.html, .ts, .scss
- [ ] A4: Prove the trash rows, empty state and history popup — src/app/pages/trash/trash.page.spec.ts
- [ ] A5: Lock both pages on the shared pieces and tokens with the style guard — scripts/test/style-704.test.mjs

### Plan 705 — Bookings agenda, waiting list and service lists as shared rows
- [ ] A1: Draw the day and week agenda as one-line rows in the in-panel list, with a loader while it loads and a small empty state for an empty day — src/app/pages/bookings/bookings.page.html, .scss, .ts
- [ ] A2: Prove the agenda rows, loader, empty day and seated action — src/app/pages/bookings/bookings.page.spec.ts
- [ ] A3: Give the waiting list and the table sheet the shell's title and an icon close, and draw the waiting rows as shared rows — src/app/pages/bookings/components/waitlist-drawer/*, src/app/pages/bookings/components/table-sheet/*
- [ ] A4: Give the arriving and not-assigned lists real list cells and a small empty state — src/app/pages/bookings/components/service-lists/*
- [ ] A5: Lock the bookings screen on the shared pieces and tokens — scripts/test/style-705.test.mjs

### Plan 706 — Requests and inbox on the shared frame, rows and fields
- [ ] A1: Put the requests queue in the shared page frame and show the loader while it loads — src/app/pages/requests/requests.page.html, .scss, .ts, .spec.ts
- [ ] A2: Give every field of the three request popups the shared field piece — src/app/pages/requests/components/new-request-dialog/*, src/app/pages/requests/components/ask-dialog/*, src/app/pages/requests/components/decline-dialog/*
- [ ] A3: Move the request card and the approve-table popup stylesheets onto tokens — src/app/pages/requests/components/request-card/request-card.component.scss, src/app/pages/requests/components/approve-table-dialog/approve-table-dialog.component.scss, src/app/pages/requests/components/day-load-strip/day-load-strip.component.scss
- [ ] A4: Draw the inbox conversations as shared rows with the shared selected look, and the thread as a glass panel — src/app/pages/inbox/inbox.page.html, .scss, .ts, .spec.ts, src/app/pages/inbox/components/reply-box/reply-box.component.scss
- [ ] A5: Lock both pages on the shared pieces and tokens — scripts/test/style-706.test.mjs

### Plan 707 — Clients, settings and knowledge: shared rows, fields and empty states
- [ ] A1: Show client names as row names and the no-match case as the shared empty state — src/app/pages/clients/components/client-list/*
- [ ] A2: Draw the client timeline as shared rows and the reason field as a shared field — src/app/pages/clients/components/client-profile/*
- [ ] A3: Put settings at the narrow page width and draw the team and access lists as shared rows, with the empty message only when there is no row — src/app/pages/settings/settings.page.scss, src/app/pages/settings/components/team-tab/*, src/app/pages/settings/components/access-tab/*
- [ ] A4: Replace the local field wrappers of the baseline and business tabs with the shared field — src/app/pages/settings/components/baseline-tab/*, src/app/pages/settings/components/business-settings-tab/*
- [ ] A5: Give the knowledge popups real input boxes and single-translated labels, the no-match empty state and the bulk actions in the selection bar — src/app/pages/frontdesk/knowledge/*
- [ ] A6: Lock the three areas on the shared pieces and tokens — scripts/test/style-707.test.mjs

### Plan 708 — Front desk settings, onboarding and the public booking page on shared states and cards
- [ ] A1: Give the front-desk settings page the shared loader, card heads and a token save bar — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, .scss, .ts, .spec.ts
- [ ] A2: Put the three settings cards on the shared card head and icon buttons — src/app/pages/frontdesk/frontdesk-settings/components/request-kind-card/*, table-service-card/*, data-export-card/*
- [ ] A3: Fix the unstyled onboarding buttons and draw closed dates and the flag as shared chips — src/app/pages/frontdesk/frontdesk-onboarding/*
- [ ] A4: Give the guest booking and status pages the shared loader, empty state, card and chips — src/app/pages/public-request/**
- [ ] A5: Lock the three areas on the shared pieces and tokens — scripts/test/style-708.test.mjs

### Plan 709 — Dashboard cards on one stat tile and one card head
- [ ] A1: Draw the overview's number tiles, view links, status labels and activity feed with the shared tile, button, chip and list — src/app/pages/dashboard/components/dashboard-overview/*
- [ ] A2: Draw the performance tiles, the dark lead tile and the funnel and upcoming rows with the shared tile and list — src/app/pages/dashboard/components/business-performance/*
- [ ] A3: Give the five small cards one shared head and the shared small empty state — src/app/pages/dashboard/components/{front-desk-checklist-card,frontdesk-week-card,price-rises-card,setup-checklist-card,diagnosis-card}/*
- [ ] A4: Put the opening banner button and the dashboard page spacing on shared buttons and tokens, and give the trash tab the list host — src/app/pages/dashboard/components/opening-details-banner/*, src/app/pages/dashboard/dashboard.page.html, src/app/pages/dashboard/dashboard.page.scss
- [ ] A5: Lock the dashboard on the shared pieces and tokens — scripts/test/style-709.test.mjs

### Plan 710 — Platform, diagnosis and report: shared tables, tiles, loaders and headers
- [ ] A1: Put the platform business grid on the shared sort heads, the totals on the shared tile and the AI usage on the shared table — src/app/pages/platform-dashboard/platform-dashboard.page.html, .scss, .ts, .spec.ts
- [ ] A2: Show a loader in the three platform panels and fix the chip without its base class — src/app/pages/platform-dashboard/components/{platform-ai-shots,platform-logistics-items,platform-learning}/*
- [ ] A3: Give the diagnosis list header cells and row links, and put the workspace title in the shared header — src/app/pages/diagnosis/diagnosis.page.*, src/app/pages/diagnosis/components/diagnosis-workspace/*
- [ ] A4: Draw the diagnosis report tables as shared tables and its fields as shared fields — src/app/pages/diagnosis/components/diag-report/*, src/app/pages/diagnosis/components/diag-menu/*
- [ ] A5: Show the report's loader, shared tiles and shared trend table without breaking the A4 print — src/app/pages/report/*
- [ ] A6: Lock the three areas on the shared pieces and tokens — scripts/test/style-710.test.mjs

### Plan 711 — Inventory, equipment and supplier lists: drop engine copies, shared empty state and popup
- [ ] A1: Remove the copied engine rules from the three model lists and show their no-match case as the shared empty state — src/app/pages/inventory/components/inventory-product-list/*, src/app/pages/equipment/components/equipment-list/*, src/app/pages/suppliers/components/supplier-list/*, src/app/pages/inventory/components/invoices-list/*
- [ ] A2: Turn the inventory badges into shared chips — src/app/pages/inventory/components/inventory-product-list/*
- [ ] A3: Open the equipment edit panel on phones in the shared popup sheet with shared fields — src/app/pages/equipment/components/equipment-list/*
- [ ] A4: Draw past counts and the below-minimum list as shared rows so they stay on one line — src/app/pages/inventory/components/stock-count/stock-count.component.*, src/app/pages/inventory/components/stock-count/stock-below-minimum/*
- [ ] A5: Lock the lists on the shared pieces and tokens — scripts/test/style-711.test.mjs

### Plan 712 — Product, equipment and supplier forms on one frame
- [ ] A1: Put the equipment and supplier forms on the shared form frame and header — src/app/pages/equipment/components/equipment-form/*, src/app/pages/suppliers/components/supplier-form/*
- [ ] A2: Put the product form on the shared frame, header and action row with one main button, and size its icons one way — src/app/pages/inventory/components/product-form/**
- [ ] A3: Draw the import preview as the shared table and its labels as shared fields — src/app/pages/inventory/components/product-import/product-import.component.*
- [ ] A4: Draw the suppliers sub-navigation with the shared tab chips — src/app/pages/suppliers/suppliers.page.*
- [ ] A5: Lock the forms on the shared pieces and tokens — scripts/test/style-712.test.mjs

### Plan 713 — Menu and recipe popups on the shared popup frame
- [ ] A1: Move the deposit-paid and not-closed popups onto the shared frame with the same outputs — src/app/pages/menu-intelligence/components/deposit-paid-dialog/**, src/app/pages/menu-intelligence/components/not-closed-dialog/**
- [ ] A2: Move the event-closing popup onto the shared frame with an icon close — src/app/pages/menu-intelligence/components/event-closing-dialog/**
- [ ] A3: Move supplier orders and prep sheets onto the shared frame, keep printing clean, and use the shared table and empty state — src/app/pages/menu-intelligence/components/supplier-orders/**, src/app/pages/menu-intelligence/components/prep-sheets/**
- [ ] A4: Move the paste-ingredients popup onto the shared frame with the discard question — src/app/pages/recipe-builder/components/paste-ingredients-dialog/**
- [ ] A5: Lock the six popups on the shared frame with the style guard — scripts/test/style-713.test.mjs

### Plan 714 — Metadata manager: one panel, shared rows, empty states and loaders
- [ ] A1: Give every metadata card the shared panel and head, and the menu types the shared rows — src/app/pages/metadata-manager/metadata-manager.page.component.*
- [ ] A2: Draw the users list as shared rows with a loader, small empty state and tone chips — src/app/pages/metadata-manager/components/user-management/*
- [ ] A3: Draw the logistics items and coefficients as shared rows — src/app/pages/metadata-manager/components/logistics-item-manager/*, src/app/pages/metadata-manager/components/coefficient-manager/*
- [ ] A4: Draw the AI models as shared rows that can still be dragged, with a loader and small empty state — src/app/pages/metadata-manager/components/ai-model-manager/*
- [ ] A5: Fix the bare taxonomy input and move the remaining cards' stylesheets onto tokens — src/app/pages/metadata-manager/components/{taxonomy-kind-manager,staff-stages-manager,ai-examples-share,station-manager,section-category-manager,preparation-category-manager,unit-edit-dialog}/*
- [ ] A6: Lock the folder on the shared pieces and tokens — scripts/test/style-714.test.mjs

### Plan 715 — Recipe book and recipe builder: empty state, panels, chips, buttons and tokens
- [ ] A1: Show the recipe book's no-match case as the shared empty state and its buttons and badges as shared ones — src/app/pages/recipe-book/**
- [ ] A2: Draw the builder's sections as shared panels with shared buttons — src/app/pages/recipe-builder/recipe-builder.page.html, .scss
- [ ] A3: Turn the ingredient table's badges, buttons and inputs into shared chips, icon buttons and inputs without touching drag or steppers — src/app/pages/recipe-builder/components/recipe-ingredients-table/**
- [ ] A4: Do the same for the workflow steps and the recipe header — src/app/pages/recipe-builder/components/recipe-workflow/**, src/app/pages/recipe-builder/components/recipe-header/**
- [ ] A5: Move the two search pickers' stylesheets onto tokens — src/app/pages/recipe-builder/components/ingredient-search/**, src/app/pages/recipe-builder/components/preparation-search/**
- [ ] A6: Lock both pages on the shared pieces and tokens — scripts/test/style-715.test.mjs

### Plan 716 — Cook view: keep the ink skin, move it onto tokens, shared empty states and four icon sizes
- [ ] A1: Show the cook view's three empty cases with the shared empty state, keeping the recent recipes — src/app/pages/cook-view/cook-view.page.html, .ts, .spec.ts
- [ ] A2: Move every value of the ink stylesheet onto the shared tokens and logical properties without changing the layout — src/app/pages/cook-view/cook-view.page.scss
- [ ] A3: Bring the icons onto the four shared sizes — src/app/pages/cook-view/cook-view.page.html
- [ ] A4: Lock the page with the style guard — scripts/test/style-716.test.mjs

### Plan 717 — Event-menu editor: paper skin on tokens, shared empty states, panels and table
- [ ] A1: Move the paper skin, toolbar and editor layout values onto tokens and logical properties without changing their look — src/app/pages/menu-intelligence/_paper-ui.scss, _toolbar.scss, _layout.scss, menu-intelligence.page.scss, menu-intelligence.page.html
- [ ] A2: Draw the stage bar with shared tab chips, fix the client chip's base class and use the small empty state — src/app/pages/menu-intelligence/components/event-stage-bar/**
- [ ] A3: Put the notes log and logistics panel on the shared panel with shared icon buttons and empty state — src/app/pages/menu-intelligence/components/event-notes-log/**, src/app/pages/menu-intelligence/components/event-logistics-panel/**
- [ ] A4: Move the dish row and pricing meter onto tokens and the shared tap chip — src/app/pages/menu-intelligence/components/menu-dish-row/**, src/app/pages/menu-intelligence/components/pricing-meter/**
- [ ] A5: Draw the loading list as the shared table — src/app/pages/menu-intelligence/components/loading-list/**
- [ ] A6: Lock the editor on the shared pieces and tokens — scripts/test/style-717.test.mjs

### Plan 718 — Style run close-out: registry, inventory and reuse-lint rules that keep pages unified
- [ ] A1: Add the run-wide regression test and the lint-rule samples — scripts/test/style-718.test.mjs
- [ ] A2: Add the three lint rules that stop new page-local empties, overlays and widths — scripts/lib/registry-families.mjs
- [ ] A3: Record the converged families, users, exceptions and remaining copies in the registry and regenerate the inventory — docs/brain/component-families.md, docs/brain/inventory.md

### Plan 719 — The assistant answers the guest by itself: the demo restaurant answers, a stuck conversation goes back to the assistant, and the simulator says who answers
- [ ] A1: Make the demo restaurant's assistant answer guests by itself — level 1 in the demo data, the seed raises a stored level-0 demo profile once, tests — server/scripts/lib/demo-restaurant-data.js, server/scripts/seed-demo-restaurant.js, server/test/seed-demo-restaurant.test.js
- [ ] A2: Record when a member took the chat, so an idle one can be told apart — heldAt in the schema, set on reply and take over, removed on hand back, tests — shared/schemas/entities/conversation.schema.ts, server/routes/conversations.js, server/test/conversations-router.test.js
- [ ] A3: Give a stuck chat back to the assistant on the guest's next message — after a failed turn with no member, or 2 h member idle; guardrail handoffs and do-not-contact stay with a person; tests for every case — server/services/inbound.js, server/test/inbound.test.js
- [ ] A4: Answer the waiting guest when a member hands the chat back — answerWaiting in inbound, called by the release route, tests — server/services/inbound.js, server/routes/conversations.js, server/test/conversations-router.test.js
- [ ] A5: Show in the simulator who answers — the level line, the held line with hand back, the level-0 draft, dictionary keys, spec cases — src/app/pages/frontdesk/simulator/simulator.page.ts, src/app/pages/frontdesk/simulator/simulator.page.html, src/app/pages/frontdesk/simulator/simulator.page.scss, src/app/pages/frontdesk/simulator/simulator.page.spec.ts, public/assets/data/dictionary.json
- [ ] A6: Update the maps the next plan reads — server/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md (only if it lists these parts)
- [ ] A7: Run every check of this plan and record the evidence — test:server, test:ci, build, both lints, log-query; evidence into Execution Notes. The builder does not run the seed against any database: the Planner runs the demo seed with --write in slot wt-2 after the merge, so `demo_rest_profile` is at level 1 before the Human's cards

### Plan 720 — Every popup centred on every screen, with a body that scrolls
- [ ] A1: Write the guard that finds bottom sheets, top sheets, sheet bindings and popup cards that stop scrolling, with its fixture test — scripts/lib/modal-guard.mjs, scripts/test/modal-guard.test.mjs
- [ ] A2: Append the centred, height-limited, scrolling popup rules under their own marker — src/styles.scss
- [ ] A3: Take the bottom-sheet switch out of the shared popup frame and prove a tall popup fits the window — src/app/shared/modal-shell/modal-shell.component.ts, .html, .spec.ts
- [ ] A4: Remove the switch from the 19 popups that asked for it and update the pricing spec — the 17 templates in the scope, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts
- [ ] A5: Lock it with the repo scan, the engine values and the append-only check — scripts/test/style-720.test.mjs
- [ ] A6: Record the rule in the registry and the folder maps, regenerate the inventory, register the new scripts — docs/brain/component-families.md, src/app/shared/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/inventory.md, docs/workflow-kit/manifest.json

### Plan 721 — The pieces that draw their own panel: no sheet from the bottom or the top
- [ ] A1: Show the floor editor's phone panel in the page under the map and scroll to it when it opens — src/app/pages/frontdesk/floor-plan/floor-plan.page.html, .scss, .ts, .spec.ts
- [ ] A2: Place the missing-prices box beside its chip on a phone too — src/app/shared/partial-cost-badge/partial-cost-badge.component.scss, .ts, .spec.ts
- [ ] A3: Centre the menu export sheet with a header that stays — src/app/pages/menu-intelligence/components/menu-export-sheet/menu-export-sheet.component.scss, .spec.ts
- [ ] A4: Size the export preview by the visible screen — src/app/shared/export-preview/export-preview.component.scss, .spec.ts
- [ ] A5: Let the guard cover these files: drop their allow entries — scripts/test/style-720.test.mjs
- [ ] A6: Update the registry and the folder maps, regenerate the inventory — docs/brain/component-families.md, src/app/pages/breadcrumbs.md, src/app/shared/breadcrumbs.md, docs/brain/inventory.md

### Plan 730 — The assistant skips AI models Google has retired and moves on when a model is gone
- [ ] A1: Stop calling the two Gemini models Google has retired, so they show as removed — drop gemini-2.5-flash-lite and gemini-2.5-flash from the catalog, budgets, media and price maps, update comments, rewrite the media and removed-model cases — server/services/gemini-client.js, server/constants/ai-prices.js, server/test/gemini-client.test.js
- [ ] A2: Let the front desk move to the next model when one is gone, and skip it for the rest of the day — isGone, goneUntil, fallback start and loop, gone log; new cases plus the unchanged default path — server/services/gemini-client.js, server/test/gemini-fallback.test.js
- [ ] A3: Note the gone-model rule where the next plan looks — server/breadcrumbs.md
- [ ] A4: Confirm every model left in the list still has a price, so cost estimates stay right — run only, no edit expected — server/test/ai-usage.test.js
- [ ] A5: Run every check of this plan and hand Dandan the hand check — test:server, server lint, log-query; evidence into Execution Notes

### Plan 731 — The assistant tries once more when its answer comes back malformed, and hands a guest who asks for a person to the staff
- [ ] A1: Hand a guest who asks for a person straight to the staff, before any model call — person-request fragments in HANDOFF, the prompt's handoff line, guardrail and turn tests — server/constants/frontdesk-guard-words.js, server/services/frontdesk-prompt.js, server/test/frontdesk-guardrails.test.js, server/test/frontdesk-turn.test.js, server/test/frontdesk-prompt.test.js
- [ ] A2: Give the model one more try when its answer comes back malformed, inside the same time budget — SHAPE_RETRY_LINE and withShapeReminder, the retry in askTurnModel with the 2000 ms floor, the bad_answer log line with zod paths only, turn and prompt tests — server/routes/ai/frontdesk.js, server/services/frontdesk-prompt.js, server/test/frontdesk-turn.test.js, server/test/frontdesk-prompt.test.js
- [ ] A3: Prove the morning's table question still gets a table offer, also after one malformed answer — two cases beside "offers with OK:1 / OTHER" — server/test/frontdesk-tables.test.js
- [ ] A4: Run every check of this plan and hand Dandan the simulator check — test:server, server lint, log-query; evidence into Execution Notes

### Plan 732 — The assistant's table answers stop failing when the model writes a number as a number
- [ ] A1: Let the assistant's collected answers hold a number or a yes/no the way the model writes them — catch-all accepts string, number, boolean and keeps them as text — shared/schemas/front-desk/turn-answer.schema.ts, server/generated/schemas/front-desk/turn-answer.schema.js (rebuilt by build:schemas)
- [ ] A2: Prove a table question with a numeric party size is answered, and that bad values are still refused — the cases of Goals in server/test/frontdesk-turn.test.js — server/test/frontdesk-turn.test.js
- [ ] A3: Run every check of this plan and record the evidence — test:server, build, log-query; evidence into Execution Notes

### Plan 733 — The simulator's assistant always answers the test guest, and a real guest gets a holding message when the assistant fails
- [ ] A1: Let the simulator's assistant answer the test guest as at level 1 whatever the business's level — turnProfile helper, runTurnInner and onTap use it, turn and table tests — server/services/frontdesk-tables.js, server/services/frontdesk-turn.js, server/test/frontdesk-turn.test.js, server/test/frontdesk-tables.test.js
- [ ] A2: Send the guest one holding message when the assistant fails for a technical reason — holdGuest after both silent handoffs, one per guest message, not for a real level-0 guest, fd_ai_holding_default key, R-04 tests rewritten — server/services/frontdesk-turn.js, server/test/frontdesk-turn.test.js, public/assets/data/dictionary.json
- [ ] A3: Make the simulator's level line tell the truth and drop the staff-draft note from its chat — sim_level_0_sim key, draft_ block and .sim-draft rule removed, spec cases — src/app/pages/frontdesk/simulator/simulator.page.ts, src/app/pages/frontdesk/simulator/simulator.page.html, src/app/pages/frontdesk/simulator/simulator.page.scss, src/app/pages/frontdesk/simulator/simulator.page.spec.ts, public/assets/data/dictionary.json
- [ ] A4: Write down that rule R-04 changed and where the new behaviour lives — R-04 note, R-22 and R-23, the map's Contract line, breadcrumbs, the family entry and the inventory — docs/frontdesk/assistant-behaviour-rules.md, docs/restaurant/restaurant-map.md, server/breadcrumbs.md, src/app/pages/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] A5: Run every check of this plan and hand Dandan the two simulator checks — test:server, test:ci, build, both lints, inventory check, log-query; evidence into Execution Notes

### Plan 734 — The business owner switches the assistant between drafts only and answering guests alone
- [ ] A1: Keep a server-owned record of the owner's level switches on the profile — levelHistory in the profile schema and PROFILE_SERVER_FIELDS — shared/schemas/entities/front-desk-profile.schema.ts
- [ ] A2: Let the owner switch the assistant level on the server, refused for staff, a reserved level and a closed front desk — PUT /business/front-desk/assistant-level, history row, log line, route tests — server/routes/business.js, server/test/front-desk-owner-level.test.js
- [ ] A3: Stop the demo seed from overriding a level the owner chose — levelHistory guard in the raise filter and its test — server/scripts/seed-demo-restaurant.js, server/test/seed-demo-restaurant.test.js
- [ ] A4: Give the browser one call that saves the level and updates the shown profile — setAssistantLevel and its spec — src/app/core/services/front-desk-profile-data.service.ts, src/app/core/services/front-desk-profile-data.service.spec.ts
- [ ] A5: Show the owner two plain choices with a one-line explanation on the settings page — chip radiogroup, confirm for answering alone, lock line, new dictionary keys, page spec — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.scss, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts, public/assets/data/dictionary.json
- [ ] A6: Record the new call and the owner switch in the project maps — http family line and the frontdesk breadcrumbs row — docs/brain/component-families.md, src/app/pages/breadcrumbs.md
- [ ] A7: Run every check of this plan and hand Dandan the settings page check — test:server, test:ci, ng build, server lint, log-query; evidence into Execution Notes

### Plan 735 — The simulator shows three moving dots while the assistant is still writing its answer
- [ ] A1: Let the chat thread draw a writing bubble with three moving dots on the other side — typing input, the row after the last message, the polite live region, the keyframe and the reduced-motion text, chat_typing key, spec cases — src/app/shared/chat-thread/chat-thread.component.ts, src/app/shared/chat-thread/chat-thread.component.html, src/app/shared/chat-thread/chat-thread.component.scss, src/app/shared/chat-thread/chat-thread.component.spec.ts, public/assets/data/dictionary.json
- [ ] A2: Show the dots in the simulator while the assistant is still working on the guest's message — typing_ computed with the 45 s cap, the input on app-chat-thread, fast reads while typing, spec cases — src/app/pages/frontdesk/simulator/simulator.page.ts, src/app/pages/frontdesk/simulator/simulator.page.html, src/app/pages/frontdesk/simulator/simulator.page.spec.ts
- [ ] A3: Record the new typing bubble where the next builder looks for it — the chat-thread and simulator-page family lines and the shared folder map — docs/brain/component-families.md, src/app/shared/breadcrumbs.md
- [ ] A4: Run every check of this plan and hand Dandan the simulator check — test:ci, build, lint, inventory check, log-query; evidence into Execution Notes

### Plan 741 — Move the proven house-rules mechanism into the workflow kit so every project gets it
- [ ] A1: Check that the rules really worked on three new pages before anything moves to the kit — count the Pilot log rows with no fix-up; stop when fewer than three — docs/agent/house-style.md
- [ ] A2: Sort what the pilot built into what every project needs and what is only FoodVibe's — the mechanism / content list under Execution Notes — this plan file
- [ ] A3: Write the kit's own plan for the mechanism in the kit repository — the seven items of P0, through a kit branch and pull request — ../ai-workflow-kit/plans (the kit's next number)
- [ ] A4: Get Dandan's approval of the kit plan, then build and release it the kit's way — the kit plan card; the release tag under Execution Notes — this plan file
- [ ] A5: Bring the released kit version into FoodVibe and drop the pilot text the kit now owns — kit-sync with the release tag, the plan-checks pointer line, the config key — docs/agent/plan-checks.md, kit.config.json, docs/workflow-kit/**
- [ ] A6: Record the decision so the next project knows how the rules got into the kit — the ADR and its index line — docs/brain/decisions/**, docs/brain/index.md
- [ ] A7: Run every check and hand Dandan the gate card — outputs under Execution Notes — this plan file

### Plan 760 — The platform admin changes every assistant number; a longer quiet wait; one field less on the flow map
- [ ] D1: Write the server test for defaults, admin save, ranges, refusals and history — server/test/assistant-engine-settings.test.js
- [ ] D2: Add the engine settings service with defaults (quiet wait 3 s) and history — server/services/assistant-engine-settings.js
- [ ] D3: Read every engine number through the service — server/services/inbound.js
- [ ] D4: Let the admin edit each number inline on the settings tab — src/app/pages/frontdesk/assistant/components/settings-table/settings-table.component.ts
- [ ] D5: Remove the redundant «reads» field from the flow map — src/app/pages/frontdesk/assistant/components/flow-map/flow-map.component.html
- [ ] D6: Run every automatic check and paste the outputs under Execution Notes — plans/760-assistant-admin-edits-engine-numbers.plan.md

### Plan 767 — PDF proof on the real Render server: headless browser, memory and start-up measured
- [x] A1: Add the small Chromium and its driver to the server without any install step — puppeteer-core and @sparticuz/chromium pinned exact — server/package.json, server/pnpm-lock.yaml
- [x] A2: Build the one render service that turns menu HTML into a PDF and a page into a picture — renderPdf, screenshotUrl, one browser, idle close, queue of 3, navigation allow-list, private-address guard, launch-failure log — server/services/menu-pdf.js (helpers in server/services/menu-pdf/ if it grows past ~250 lines)
- [x] A3: Prove the guards and the queue with the browser faked — server/test/menu-pdf.test.js
- [x] A4: Render the sample menu for real when a browser exists, and skip cleanly when not — server/test/menu-pdf-real.test.js
- [x] A5: Give the platform admin one address that renders the sample menu and reports time and memory — pdf-smoke route, mount — server/routes/menu-design.js, server/app.js, server/test/menu-design-route.test.js
- [x] A6: Keep two fonts on the server to compare against loading them from Google — fetch script, woff2 files — server/scripts/menu-fonts-fetch.js, server/assets/menu-fonts/**
- [x] A7: Register the new render service so later plans reuse it — family `menu-pdf` entry, inventory line, server folder map, render.yaml comment — docs/brain/component-families.md, docs/brain/inventory.md, server/breadcrumbs.md, render.yaml
- [ ] A8: Measure on a real free Render instance and write the numbers and the decision — the human step in Done-when; the builder writes the decision line template in Execution Notes — this plan file

### Plan 768 — Customer menu PDF export: one complete A4 file, powered-by line, latest export kept
- [ ] A1: Let the file store keep a menu PDF — new kind menu_pdf with application/pdf, no delete date — shared/schemas/entities/stored-file.schema.ts
- [ ] A2: Give the menu engine one doorway to the rest of FoodVibe — load menu with staff visibility, design with default fallback, settings, dish names, Hebrew section labels, store/delete file, set latest export — server/services/menu-engine/host.js
- [ ] A3: Turn a saved menu into one designed PDF and keep it as the menu's latest — exportMenuPdf, previous file deleted after the new one is kept — server/services/menu-engine/export.js, server/services/menu-engine/index.js
- [ ] A4: Open the export to the app with the module checks and a per-business limit — POST export/:eventId, GET export/:eventId/latest — server/routes/menu-design.js
- [ ] A5: Prove who may export, the latest-only rule, the powered-by switch and no prices with the render faked — server/test/menu-export.test.js, server/test/menu-design-route.test.js, server/test/fixtures/menu-export/**
- [ ] A6: Prove real paging when a browser exists: one page, many pages, a section not cut — server/test/menu-export-real.test.js, server/scripts/menu-export-sample.js
- [ ] A7: Let the platform admin hide the powered-by line for a business — checkbox in the business dialog, list field, dictionary key, test — src/app/pages/platform-dashboard/components/platform-business-dialog/**, src/app/core/services/platform-admin.service.ts, server/routes/admin.js, server/test/admin-business.test.js, public/assets/data/dictionary.json
- [ ] A8: Give the app one client for exporting a menu — MenuPdfService and API.menuDesign — src/app/core/services/menu-pdf.service.ts, src/app/core/services/menu-pdf.service.spec.ts, src/app/core/services/http-storage.adapter.ts
- [ ] A9: Register the menu engine and the new client so later plans reuse them — menu-engine family, http family line, folder maps — docs/brain/component-families.md, docs/brain/inventory.md, server/breadcrumbs.md, src/app/core/services/breadcrumbs.md

### Plan 770 — Menu from text or voice inside the app: sure matches only, menu-only sections until confirmed
- [ ] A1: Move the dish-name matcher into the shared package so the server scores dishes exactly like the browser — code moved as is, browser util re-exports, existing spec green — shared/schemas/menu-match/dish-match.ts, src/app/core/utils/recipe-match.util.ts
- [ ] A2: Move the menu naming rule and the dish book reader where the server engine can use them — uniqueMenuName/dateMenuName to the shared package with re-export; loadDishBook to its own service imported by ai.js — shared/schemas/menu-design/menu-name.ts, src/app/pages/menu-intelligence/menu-form.util.ts, server/services/dish-book.js, server/routes/ai.js
- [ ] A3: Build the engine's door to the rest of the app — host.js: dish book, section categories with labels, live menu names, create a menu like a hand-made one, modules — server/services/menu-engine/host.js
- [ ] A4: Turn a plain list of dishes into a stored menu with sure links only and menu-only sections — menuFromText: English prompt, answer schema, 0.95 rule, section mapping, naming, no_dishes — server/services/menu-engine/menu-from-text.js
- [ ] A5: Open the engine to the app through one AI route that checks the modules and the text — POST /api/v1/ai/menu-from-text mounted beside /voice — server/routes/ai/menu-from-text.js, server/routes/ai.js
- [ ] A6: Prove the 95% rule, the sections and the refusals on the server — stubbed Gemini cases from Done-when — server/test/ai-menu-from-text.test.js
- [ ] A7: Let the chef type or record the dish list in the AI menu window and open the new menu — GeminiService.menuFromText, quick mode with app-voice-note, result line, open button, hero action on the menu library — src/app/core/services/gemini.service.ts, src/app/shared/ai-menu-modal/, src/app/pages/menu-library/menu-library.page.ts
- [ ] A8: Show menu-only sections on the sheet and let the chef turn one into a real category with one click — unlinkedName in the section form, validator, mark + tooltip, confirm through the existing add path — src/app/pages/menu-intelligence/menu-form.util.ts, src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_paper-ui.scss
- [ ] A9: Add the Hebrew texts and the icon — dictionary keys from UI/UX Notes, file-text icon — public/assets/data/dictionary.json, src/app/app.config.ts
- [ ] A10: Prove the window and the section confirm in specs and one browser check — modal spec, page spec, e2e with the AI route stubbed — src/app/shared/ai-menu-modal/ai-menu-modal.component.spec.ts, src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts, e2e/ui/770-1.spec.ts
- [ ] A11: Update the folder maps for the moved matcher, the engine files, the route and the quick mode — server/breadcrumbs.md, src/app/core/services/breadcrumbs.md, src/app/shared/breadcrumbs.md

### Plan 772 — Menu designer: a picked title or dish font stays on the sample menu
- [ ] A1: Reproduce the reverting title and dish font in a spec and the browser test before fixing — failing spec + e2e/ui/772-1.spec.ts — src/app/shared/menu-designer/menu-designer.component.spec.ts, e2e/ui/772-1.spec.ts
- [ ] A2: Fix the root cause so a picked title or dish font stays on the sample menu — per the cause found — src/app/shared/menu-designer/**, src/app/shared/menu-preview/**, shared/schemas/menu-design/**, src/app/core/utils/menu-fonts-link.util.ts
- [ ] A3: Lock it with a template test and note the trap for the next builder — server/test/menu-design-template.test.js, docs/brain/gotchas.md

### Plan 773 — Menu design from my own menu picture: the AI strips the text and keeps the look as the background
- [ ] A1: Try the text removal through our own server on Dandan's menu picture before building the screen — image model in the Gemini client, cleaning prompt, trial script; Dandan replies trial ok — server/services/gemini-client.js, server/constants/ai-prices.js, server/utils/menu-design-ai.js, server/scripts/menu-background-trial.js
- [x] A2: Read the colors and fonts of the uploaded menu and map them to our font list — the text answer and its cleaner — server/utils/menu-design-ai.js, shared/schemas/ai-menu-design.schema.ts
- [x] A3: Add the server route that turns a menu picture into a clean background and a design — POST from-image, feature key, limits, tests with the model stubbed — server/routes/ai/menu-design.js, server/constants/ai-features.js, server/test/menu-design-from-image.test.js
- [x] A4: Let the chef pick their own menu picture in the AI panel and get the design with its background — choice, upload, loading and error states, Hebrew texts, spec — src/app/shared/menu-designer/**, src/app/core/services/menu-design-ai.service.ts, public/assets/data/dictionary.json
- [x] A5: Prove it in the running app and record the decision — e2e with the route stubbed, map M10 and trial notes, folder maps — e2e/ui/773-1.spec.ts, docs/menu-design/menu-design-map.md, server/breadcrumbs.md, src/app/shared/breadcrumbs.md

### Plan 776 — A PDF button in menu intelligence: export the designed menu and reopen the latest one
- [ ] A1: Give the chef one button that saves the menu and makes its PDF, plus a link to the latest one — export pill, latest-export link with the stale wording, optional hero-FAB action — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_toolbar.scss
- [ ] A2: Add the Hebrew texts and the icon the button uses — dictionary keys, file-down icon — public/assets/data/dictionary.json, src/app/app.config.ts
- [ ] A3: Prove the button in page specs and one short browser check — spec cases from Done-when, e2e 776-1 — src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts, e2e/ui/776-1.spec.ts

### Plan 778 — AI menu pictures come back clean, upright and edge to edge
- [ ] A1: Try the stricter prompt and the portrait setting on Dandan's menu picture and three descriptions on the real key, and record what came back — trial note in Execution Notes — server/utils/menu-design-ai.js
- [ ] A2: Ask the image model for an upright page that fills the whole picture and has no text left — aspect-ratio setting, prompts, tests — server/utils/menu-design-ai.js, server/test/menu-design-from-image.test.js, server/test/menu-design-from-words.test.js
- [ ] A3: Check each picture and try once more when it is sideways, has text or shows a scene — portrait check, text-model check, one retry, warning — server/routes/ai/menu-design.js, shared/schemas/ai-menu-design.schema.ts, server/test/menu-design-ai-clean.test.js
- [ ] A4: Tell the chef when a picture may still be imperfect — panel note, Hebrew text — src/app/shared/menu-designer/**, public/assets/data/dictionary.json

### Plan 784 — Staying signed in when the server cannot be reached

- [ ] A1: Keep the user signed in when the page-load session check gets no answer
- [ ] A2: Sign out after a failed token refresh only when the server says the session is over
- [ ] A3: Prove in the running app that a reload during an outage shows the load error, not the sign-in dialog
- [ ] A4: Note the trap for future work

### Plan 786 — Every remaining browser hint shows in the app's shared tooltip

- [ ] A1: Move the menu design, designer and preview hints onto the shared tooltip
- [ ] A2: Move the restaurant menu, sales and monthly plan hints onto the shared tooltip
- [ ] A3: Move the recipe, recipe book and cook view hints onto the shared tooltip
- [ ] A4: Move the metadata and platform hints onto the shared tooltip
- [ ] A5: Move the menu editor, events, menu library and remaining shared hints onto the shared tooltip
- [ ] A6: Lower the debt baseline and close the gap in the house rule

### Plan 788 — Upgrade old unsalted password hashes at login

- [ ] A1: Make a legacy login re-store the password in the current salted format so old weak hashes disappear as people sign in
- [ ] A2: Prove the upgrade works and never fires on a wrong password
- [ ] A3: Give the operator a read-only count of users still on the old format
- [ ] A4: Document the count command and list the script in the server folder map
- [ ] A5: Run the checks and fix what they report within scope

### Plan 800 — Export all of a business's data, and erase a whole business when a pilot ends

- [ ] A1: One shared place decides which rows belong to one business and which fields are secret
- [ ] A2: Let the scripts reach the private file store without the web server's database connection
- [ ] A3: Add the export script that writes one business's data and files to a folder outside the repo
- [ ] A4: Add the erase script that removes a whole business, safely, with a record
- [ ] A5: Prove the filter, the secret stripping and the helpers with tests that need no database
- [ ] A6: Prove both scripts end to end on the in-memory database, including the refusals
- [ ] A7: Write the operator section, list the new scripts and keep the folder maps right

### Plan 789 — Email sending and password reset (server)

- [ ] A1: One mail service so every email the product sends goes through the same code
- [ ] A2: Tell a real email address from the placeholder given to staff
- [ ] A3: One place that ends a user's sessions
- [ ] A4: Store a hashed, expiring, single-use reset token on the user
- [ ] A5: Let a user ask for a reset link without revealing whether the email exists, and set the new password from it
- [ ] A6: Let the owner set a new password for a staff member, and the platform admin send an owner a reset link
- [ ] A7: Tell the Human which settings to add and keep the folder map true

### Plan 793 — Daily encrypted backup and a proven single-business restore

- [ ] A1: Add a helper that locks and unlocks a backup file with a passphrase, so customer data is never stored in the open
- [ ] A2: Add the encrypted backup mode to the existing backup script
- [ ] A3: Add the rule that decides which rows belong to one business, so a restore can bring back one business and nothing else
- [ ] A4: Add the restore-one-business script
- [ ] A5: Write the nightly backup workflow that stores the encrypted file in a private repository
- [ ] A6: Write the restore drill and the one-time setup in the go-live doc, so the Human can do both without help
- [ ] A7: Add tests for the lock/unlock round trip and the one-business filter, runnable with no database

### Plan 794 — Keep the server awake and alert when it is down or throwing errors

- [ ] A1: Let the monitor ask the server how many errors were logged in the last hour, without exposing any customer data
- [ ] A2: Add the scheduled workflow that keeps the live server awake and raises the alerts
- [ ] A3: Replace the manual monitor step with the real setup, in plain words

### Plan 795 — Tell the user when the server is waking up

- [ ] A1: Make the app notice when a request is stuck on a sleeping server
- [ ] A2: Show the waking message to the user
- [ ] A3: Prove in the running app that the message appears and goes away

### Plan 796 — A monthly AI allowance per business that renews, set by the platform admin

- [ ] A1: Give every business a monthly AI number with a default of 300 that both sides read
- [ ] A2: Count regular AI calls against the business each month and refuse the next one before the model is called, leaving invoice scans out
- [ ] A3: Prove the counting, the scan separation and the switch-over with tests
- [ ] A4: Let the platform admin set each business's monthly number and read it back
- [ ] A5: Show the right message when the regular calls run out

### Plan 797 — The owner sees what is left of the AI month and the scans, the platform admin sets both per business

- [ ] A1: Show the owner this month's AI calls and invoice scans in Settings
- [ ] A2: Word the calls-left line of the AI windows for the whole business
- [ ] A3: Add the monthly AI calls number and the invoice-scan allowance (tick for unlimited, or a number) to the platform business dialog
- [ ] A4: Let the platform admin download scans and their tokens per month
- [ ] A5: Add the Hebrew words
- [ ] A6: Write the short browser check and run every check

### Plan 790 — Forgot-password and set-new-password screens

- [ ] A1: One browser service for the two public reset calls
- [ ] A2: Add "forgot password" to the login screen so a locked-out owner can ask for the link
- [ ] A3: A page where the emailed link lets the owner choose a new password
- [ ] A4: Add the new words and the browser check

### Plan 798 — Business type field and module sets on the server

- [ ] A1: Define the four business types and the module set each one has
- [ ] A2: Store the chosen type when an account is created, and never grant modules by it
- [ ] A3: Let the owner change the type without touching modules
- [ ] A4: Let the admin see and set the type, with the change in the history
- [ ] A5: Test it all, including that removal stays removed

### Plan 799 — Business type screens: sign-up choice, settings field, admin set button

- [ ] A6: Offer the type when a new account is created
- [ ] A7: Let the owner see and change the type in business settings
- [ ] A8: Let the admin set the type and add its tools in one click
- [ ] A9: Add the Hebrew texts and the two browser checks

### Plan 801 — Owner and admin password reset actions

- [ ] A1: Let the owner give a staff member a new password from the team screen
- [ ] A2: Let the platform admin send an owner a reset link from the users list
- [ ] A3: Add the new words and the browser check

### Plan 791 — Invite staff by email, and end a removed person's sessions

- [ ] A1: Store invitations safely so a leaked database never leaks a working link
- [ ] A2: One service owns the invite rules so routes stay thin
- [ ] A3: Let the owner invite, list, resend and cancel from the server
- [ ] A4: Let the invited person set their own username and password
- [ ] A5: End a removed person's sessions at once
- [ ] A6: Let any signed-in person end all their sessions on the server
- [ ] A7: Prove the server rules with tests on a throwaway database
- [ ] A8: Give `UserService` the two session calls the screens need
- [ ] A9: Give the team tab an email invitation flow with an "invited, not yet joined" list

### Plan 802 — The join page an invited staff member opens from the email

- [ ] A1: Record the page pattern for public single-form pages so the next ones look the same
- [ ] A2: Open the join page from the emailed link
- [ ] A3: Show the invitation and let the person choose a username and password
- [ ] A4: Prove the page states with tests and add the Hebrew texts

### Plan 792 — A "sign out of all devices" button for every signed-in person

- [ ] A1: Add a sign out of all devices button to the header and the phone profile menu

### Plan 803 — Invoice scans get their own monthly allowance per business, counted apart for pricing

- [ ] A1: Give every business an optional monthly invoice-scan number where "no number" means unlimited
- [ ] A2: Count every invoice scan per business per month and refuse one only when a number is set and used up
- [ ] A3: Let the platform admin set the scan number and read this month's scans and scan tokens
- [ ] A4: Let the platform admin see scans and their tokens apart from regular calls, per business per month
- [ ] A5: Prove it with tests
- [ ] A6: Show three different toasts for the three refusals

### Plan 805 — A product's price is the average of its suppliers unless a supplier is chosen, and planning can choose

- [ ] A1: Change the one price rule to average the suppliers unless some are chosen, and keep cheapest for orders
- [ ] A2: Show the average label wherever a price is an average
- [ ] A3: Let event planning choose average or a specific supplier per product

### Plan 806 — Orders go to the few suppliers a kitchen actually uses, not the cheapest per product

- [ ] A1: Hold a short design round with Dandan and rewrite this plan with its real sub-tasks

### Plan 807 — Lists in popups grow the popup and scroll with arrows, and the quick edit averages marked suppliers

- [ ] A1: Make popups grow to hold an open list and scroll with the app's arrows instead of a scroll bar
- [ ] A2: Show the average of marked suppliers and ask before one price overwrites several
- [ ] A3: Make the supplier field look and sit like the category field
- [ ] A4: Record the no-scroll-bar rule as a default and extend the dropdown default for popups

# Plan 808 — AI pictures are off for everyone unless the platform admin turns them on for a user

Status: draft
Depends-on: none
Snapshot: 1ed22216

## Problem Statement

The menu designer has two actions that ask Google's image model for a picture: "מהתפריט שלי" (the chef's own menu picture with its text removed, `POST /api/v1/ai/menu-design/from-image`, plan 773) and "תיארו במילים" (two empty menu pages drawn from words, `POST /api/v1/ai/menu-design/from-words`, plan 775). Both go through `callGemini({ imageOutput: true })` in `server/services/gemini-client.js`, which calls `IMAGE_OUTPUT_MODELS` (`gemini-3.1-flash-lite-image`). Google gives that model no free tier: every picture is paid, outside the free-tier budget the product runs on (Human, 2026-12-01: free tier only).

The Human wants these calls switched off for now: no user may cause a paid picture call. Anyone who tries gets a toast saying it is turned off on purpose and to contact the admin. The platform admin can turn pictures on for one user at a time, in the users list where the AI allowance already lives.

Everything else in the designer stays as it is, including the text-only AI refine ("שינוי במילים", a free text model) and reading the look of a picture with a text model.

## Goals & Success Criteria

**Primary:** no request reaches a paid image model unless the platform admin has turned pictures on for that user. A user who tries sees a clear toast.

- [auto] `pnpm run test:server` → exit 0, including these new cases:
  - a user without `imageAiEnabled` gets 403 `IMAGE_AI_OFF` from `/from-image` and `/from-words`, the Gemini fetch stub is never called, and `aiCallsUsed` is unchanged;
  - a user with `imageAiEnabled: true` reaches the model as today;
  - `callGemini({ imageOutput: true })` without `imageAllowed: true` returns the failure `IMAGE_AI_OFF` and never calls `fetch`;
  - `PUT /admin/users/:id/image-ai` sets and clears the flag, writes one history row, refuses a non-admin with 403 and a bad body with 400;
  - `GET /admin/users` returns `imageAiEnabled` (false when the field is missing).
- [auto] `pnpm run test:ci` → exit 0, including the user-management spec (the toggle calls the service and flips) and the designer error-key spec (`IMAGE_AI_OFF` → `menu_design_ai_image_off`).
- [auto] `pnpm run build` → exit 0
- [auto] `node scripts/log-query.mjs --since=plan-start --level=error` → no entries
- [human] On a business with the menu design module on, signed in as a user whose pictures are off: Menu designer → "עיצוב בעזרת AI" → "תיארו במילים" → type words → "הצעת עיצובים". The toast "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת." shows and no picture appears. The same happens for "מהתפריט שלי" with a photo. "שינוי במילים" still works.
- [human] As platform admin: Dashboard → מטא-דאטה → "ניהול משתמשים". Each user row shows the chip "תמונות AI: כבוי". Pressing it shows "תמונות AI: פעיל" and the existing settings-saved toast. That user's "תיארו במילים" now returns pictures. Pressing the chip again turns it off. After a refresh the state is kept.

## Execution Mode
- Parallel: yes — shares files with open plans; all edits here are additive and listed under Technical Considerations.
- Concurrent plans: 796, 803 (`gemini-client.js`, `admin.js`), 798, 789 (`admin.js`), 801, 714, 786 (`user-management/**`), 773, 778 (`server/routes/ai/menu-design.js`), 730, 754, 760 (`gemini-client.js`)
- Isolated DB: no

## Read-Write Scope

Always allowed regardless of the list below: this plan file itself, its own
`.claude/sessions/**`, `.worktree-*`, and the append-only
hotspots (`src/styles.scss, src/app/app.routes.ts` — add to them, never rewrite or remove an existing entry without escalating).

```scope
server/middleware/require-image-ai.js
server/routes/ai/menu-design.js
server/services/gemini-client.js
server/scripts/menu-background-trial.js
server/routes/admin.js
server/models/user.model.js
shared/schemas/ai-allowance.schema.ts
server/test/require-image-ai.test.js
server/test/menu-design-from-image.test.js
server/test/menu-design-from-words.test.js
server/test/gemini-client-image-off.test.js
server/test/admin-image-ai.test.js
server/breadcrumbs.md
src/app/core/models/admin-user.model.ts
src/app/core/services/user-admin.service.ts
src/app/core/services/user-admin.service.spec.ts
src/app/pages/metadata-manager/components/user-management/**
src/app/shared/menu-designer/ai-panel/menu-design-ai-error.ts
src/app/shared/menu-designer/ai-panel/menu-design-ai-error.spec.ts
public/assets/data/dictionary.json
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

- INV-1: preserves — the flag is on the user record and is read on the server from the token's user id. The browser never decides. The admin write sits behind `requirePlatformAdmin`, as the AI allowance does.
- INV-2: preserves — the flag is per user and read by the user's own id; no business-scoped query changes and no data crosses businesses.
- INV-3: preserves — one admin route updates one user document. No loop over documents and no write from the browser beyond that one call.
- INV-4: preserves — the new admin body is a Zod schema in `shared/schemas/ai-allowance.schema.ts`, validated on the server.
- INV-6: preserves — AI calls stay on the server; this plan only adds a refusal before the image model is called.

## Reuse Check

- Picture on/off chip on each user row — family: chip — rung: 1 — why: the existing `.c-chip--toggle` with `aria-pressed`. No new `.c-*` class and no new component.

## Adopt Check

- none — why: no npm package is added.

## Defaults

- house-tooltip — applies — how: the chip's explanation "תמונות AI עולות כסף ואינן בתקציב החינמי" uses `[appTooltip]`, never the browser title.
- tooltip-tap-dismiss — applies — how: the shared `[appTooltip]` directive already handles tap. Nothing new.
- disabled-explains-why — applies — how: the chip is disabled only while its own save runs, with `[appDisabledWhy]` "שומר…" (`saving`).
- loading-and-error-states — exception — why: nothing new is loaded. A failed save shows the existing `server_error` toast and the chip returns to its old state.
- unsaved-changes-on-leave — exception — why: the chip saves on press. Nothing is left unsaved.
- app-list-container — exception — why: no list is built. One chip is added to the rows of the existing users list.
- empty-state-on-list — exception — why: no new list.
- one-breakpoint-set — exception — why: no new media query.

## Step 0 — Reality Check

Runs only when `scope-check.mjs --drift` reports `REALITY: drift`. Check the listed commits
by symbol (do not re-run the whole reality check from scratch) and print one line per commit:
`ok` or `conflict: <what>`. All `ok` → continue. STOP for a go only on a `conflict` (a symbol,
line or file this plan names was removed, renamed or rewritten). Symbols to check: `callGemini` and its `imageOutput` option, `IMAGE_OUTPUT_MODELS`, `askAboutPicture` and `gate` in `server/routes/ai/menu-design.js`, `aiAllowanceUpdateSchema`, the `PUT /users/:userId/ai-allowance` handler, `menuDesignAiErrorKey`, `UserAdminService.setAiAllowance`, `AdminUser`.

## User Stories
- As the owner of the platform, I want no customer to cause a paid picture call so that the free-tier AI budget is never exceeded without my say.
- As a chef who presses a picture button, I want to be told plainly that it is off on purpose and whom to ask, so that I don't think the app is broken.
- As the platform admin, I want to turn pictures on for one user (for a demo, or a paying customer) and off again in one press.

## Functional Requirements

### Must Have (P0)
- [ ] The server refuses both picture routes, before any model call, for a user without `imageAiEnabled: true`.
- [ ] `callGemini` refuses `imageOutput` unless the caller passes `imageAllowed: true`, so a future caller cannot reach the paid model by mistake.
- [ ] The designer shows the "turned off on purpose, contact the admin" toast.
- [ ] The platform admin turns pictures on and off per user in the users list, with a history row.

### Should Have (P1)
- [ ] none

### Nice to Have (P2)
- [ ] none

## UI/UX Notes
- Page recipe: none. No new page. One chip on each row of the existing users list (Dashboard → מטא-דאטה → "ניהול משתמשים"), next to the AI allowance block, before the delete button.
- The chip is `c-chip c-chip--toggle` with `aria-pressed`. Its text is "תמונות AI: כבוי" or "תמונות AI: פעיל", with the tooltip `admin_image_ai_hint`. A press saves at once: success shows the existing toast `settings_saved`. A failure shows `server_error` and puts the chip back.
- The designer buttons stay as they are. They are not hidden or disabled, because the server is the gate and the toast explains. The toast uses the panel's existing failure path (`showFailure_` → `userMsg.onSetErrorMsg`), which also shows the panel's inline error line.
- RTL; logical CSS properties only.
- Dictionary keys to append to `public/assets/data/dictionary.json` (grep first and reuse an existing key with the same text):
  - `menu_design_ai_image_off` — "יצירת תמונות ב-AI כבויה כרגע בכוונה. לפרטים פנו למנהל המערכת."
  - `admin_image_ai_off` — "תמונות AI: כבוי"
  - `admin_image_ai_on` — "תמונות AI: פעיל"
  - `admin_image_ai_hint` — "תמונות AI עולות כסף ואינן בתקציב החינמי. הפעילו רק למשתמש שצריך."

## Atomic Sub-tasks

These are the plan's milestones. A Worker does them in order and ticks each one after it is checked.

- [ ] A1: Let only users the admin allowed reach the picture model on the server.
  - New `server/middleware/require-image-ai.js`, exporting `requireImageAi(req, res, next)`:
    - reads `col('users').findOne({ _id: req.user.userId }, { projection: { imageAiEnabled: 1 } })` fresh on every request (not from the token, so a change works at once);
    - when `imageAiEnabled === true`: sets `req.imageAiAllowed = true` and calls `next()`;
    - otherwise: answers `403 { error: 'IMAGE_AI_OFF', code: 'IMAGE_AI_OFF' }` and logs `info` `ai.image_off.refused` with the user id only;
    - a database error answers 500 and logs `error`.
  - In `server/routes/ai/menu-design.js`:
    - `/from-image` and `/from-words` use a second gate `[verifyToken, requireModule('menu_design'), requireImageAi, menuDesignLimiter, configured]`. A refusal uses no rate-limit slot and no allowance call;
    - `/refine` keeps the old gate;
    - `askAboutPicture` passes `imageAllowed: req.imageAiAllowed === true` on the picture steps.
  - In `server/services/gemini-client.js`, `callGemini` gets the option `imageAllowed = false`. When `imageOutput && !imageAllowed` it returns `{ kind: 'error', code: 'IMAGE_AI_OFF' }` (the failure shape `callGemini` already returns — match it) before any `fetch`, any reservation or any usage row, and logs `warn` `<eventPrefix>.image_off`.
  - `respondFromGeminiFailure` (in `server/routes/ai.js`, read-only here) needs no change: the route refuses first. If its default turns this into a 500, the middleware's 403 is what users see.
  - `server/scripts/menu-background-trial.js` (a local trial script) passes `imageAllowed: true` with a comment that it is run by hand on purpose.
  - `user.model.js` gets `imageAiEnabled: { type: Boolean }` (no default: missing = off) and `imageAiHistory: { type: [Schema.Types.Mixed], default: undefined }`.
  - Tests:
    - `server/test/require-image-ai.test.js` covers off, missing, on and a DB error;
    - `server/test/gemini-client-image-off.test.js` covers no `fetch` without `imageAllowed`;
    - extend `menu-design-from-image.test.js` and `menu-design-from-words.test.js`: the existing success cases set `imageAiEnabled: true` on the test user; the new off case asserts 403, no fetch and `aiCallsUsed` unchanged.
  - Add the middleware to `server/breadcrumbs.md`.
  - Files: `server/middleware/require-image-ai.js`, `server/routes/ai/menu-design.js`, `server/services/gemini-client.js`, `server/scripts/menu-background-trial.js`, `server/models/user.model.js`, `server/test/**` (the four files in scope), `server/breadcrumbs.md`.
- [ ] A2: Let the platform admin turn pictures on or off for one user.
  - In `shared/schemas/ai-allowance.schema.ts`, add `imageAiUpdateSchema = z.object({ imageAiEnabled: z.boolean() }).strict()` and its type. Run `pnpm run build:schemas` so the server's generated copy exists.
  - In `server/routes/admin.js`:
    - `GET /users` adds `imageAiEnabled` to the projection and `imageAiEnabled: u.imageAiEnabled === true` to each row;
    - new `PUT /users/:userId/image-ai` (`verifyToken, requirePlatformAdmin`) is copied in shape from the ai-allowance handler. It validates, gives 404 for no user, and `$set`s the flag. It `$push`es `{ at, by, byName, from, to }` into `imageAiHistory` with `$slice: -20`, logs `info` `admin.image_ai.updated` with userId, from and to, and answers `{ ok: true, imageAiEnabled }`.
  - Tests in `server/test/admin-image-ai.test.js`: set, clear, history row, 403 for a non-admin, 400 for a bad body, 404, and the list field.
  - Files: `shared/schemas/ai-allowance.schema.ts`, `server/routes/admin.js`, `server/test/admin-image-ai.test.js`.
- [ ] A3: Show the toggle to the admin and the toast to the user.
  - In `admin-user.model.ts`, `AdminUser` gets `imageAiEnabled: boolean` (and the raw row type `imageAiEnabled?: boolean`).
  - `UserAdminService.setImageAi(userId, imageAiEnabled): Observable<{ ok: boolean; imageAiEnabled: boolean }>` calls `PUT API.admin('users/<id>/image-ai')`.
  - In user-management, each row gets the chip described under UI/UX Notes:
    - it shows the new state at once;
    - it is busy and disabled (with `[appDisabledWhy]` `saving`) while its own request runs;
    - on failure it reverts and shows `server_error`.
  - Specs: the service call, and the chip flipping and reverting.
  - In `menu-design-ai-error.ts`, add `IMAGE_AI_OFF: 'menu_design_ai_image_off'` to `KEY_OF_CODE`. Spec: a 403 with `error: 'IMAGE_AI_OFF'` maps to that key.
  - Append the dictionary keys. Regenerate `docs/brain/inventory.md` with `node scripts/inventory.mjs` if kit-checks asks for it.
  - Files: `src/app/core/models/admin-user.model.ts`, `src/app/core/services/user-admin.service.ts`, `src/app/core/services/user-admin.service.spec.ts`, `src/app/pages/metadata-manager/components/user-management/**`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-error.ts`, `src/app/shared/menu-designer/ai-panel/menu-design-ai-error.spec.ts`, `public/assets/data/dictionary.json`, `docs/brain/inventory.md`.

## Technical Considerations
- Dependencies: none. It can run at once, before the pilot plans that share files.
- The `requireImageAi` middleware copies the shape of `requireModule` (`server/middleware/require-module.js`): read the record, answer 403 with a code. It is a separate file because modules are per business and this flag is per user.
- New files needed: `server/middleware/require-image-ai.js`, the three new server test files, `menu-design-ai-error.spec.ts` if it does not exist.
- Model changes: `users.imageAiEnabled` (Boolean, missing = off) and `users.imageAiHistory`.
- Backend / API: new `PUT /api/v1/admin/users/:userId/image-ai`. `GET /admin/users` gains a field. `/ai/menu-design/from-image` and `/from-words` gain a 403 `IMAGE_AI_OFF`.
- Auth and validation: the picture gate reads the user record on the server. The admin route needs a platform admin and a strict Zod body.
- Security surface: cost control only. No secret or personal data is added or logged (the log lines carry the user id only).
- Data / migration: none. Every existing user, the platform admin included, reads as off until turned on.
- Shared files (additive edits): `gemini-client.js` with 796 and 803 (one option and one early return here); `admin.js` with 796, 798 and 803 (one new handler and one list field here); `user-management/**` and `user-admin.service.ts` with 801 (one more control and one method here).

## Out of Scope
- Hiding or disabling the designer's picture buttons for users who are off (the toast explains; a later plan may hide them).
- A per-business switch, or a monthly picture count (plans 796 and 803 handle the regular calls and the invoice scans).
- Plan 778 (cleaner AI pictures). It uses the same routes, so it is covered by this gate when it runs.
- Turning off image INPUT (recipe or product from a photo, invoice scans). Those use free text models with vision and stay on.

## Critical Questions
- none

## Execution Notes
- Source: Human, 2026-12-02 — "disable the call to Gemini's expensive image API, a toast that it is disabled by choice and to contact the admin … an option the admin can change in a user's settings."
- behaviour: the switch is per user (the Human said "a user's settings"), in the platform admin's users list beside the AI allowance; the default for everyone, the admin included, is off.
- behaviour: the designer buttons stay visible and the server refuses with the toast (simplest; no flag sent to the browser).
- behaviour: `callGemini` also refuses `imageOutput` without an explicit `imageAllowed: true`, as a second lock for any future caller.

### Plan 809 — Quick edit asks before changing supplier prices when you leave the box, shows five suppliers at a time, and locks the price on the average

- [ ] A1: Ask about supplier price changes when the user leaves the price box, not on Save
- [ ] A2: Lock the price on the average of all suppliers when none is marked, with a reason
- [ ] A3: Keep the quick-edit supplier list to five rows that scroll with the app's arrows
