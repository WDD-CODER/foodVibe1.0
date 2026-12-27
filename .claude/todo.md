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

### Plan 678 — The simulator: a phone chat as a test guest, with buttons, the window clock and clear test data (`plans/678-simulator-screen-phone-chat-as-a-test-guest.plan.md`)
- [x] A1: Give the browser one client for the three test routes — guest sends, guest taps a button, run a job now, clear test data, with error codes returned as codes; the path entry; spec — src/app/pages/frontdesk/simulator/services/simulator.service.ts, src/app/pages/frontdesk/simulator/services/simulator.service.spec.ts, src/app/core/services/http-storage.adapter.ts
- [x] A2: Let the simulator read a thread as the guest without clearing the business's unread number — the optional peek flag on the thread read and its spec case — src/app/core/services/conversation-data.service.ts, src/app/core/services/conversation-data.service.spec.ts
- [x] A3: Open the simulator page for the owner only and say clearly that nothing is sent — the lazy route, the owner check with its message, the banner, the two-column and one-column layout, the two icons; all dictionary keys of this plan — src/app/app.routes.ts, src/app/app.config.ts, src/app/pages/frontdesk/simulator/simulator.page.ts, .html, .scss, public/assets/data/dictionary.json
- [x] A4: Pick a test guest or make a new one — the guest list with its loading, empty and failed states, the new-guest fields with their checks — src/app/pages/frontdesk/simulator/simulator.page.ts, .html
- [x] A5: Write as the guest and see the business answer in a phone-shaped chat — the frame, the shared thread from the guest's side, the message box with its failure paths, button taps, the fast and slow refresh — src/app/pages/frontdesk/simulator/simulator.page.ts, .html, .scss
- [x] A6: Show the 24-hour window and make the reminder or the late mark happen now — the window line, the two clock buttons with their disabled rule and results — src/app/pages/frontdesk/simulator/simulator.page.ts, .html
- [x] A7: Remove everything the tests created with one confirmed press — the clear button, the shared confirmation, the results; the page spec — src/app/pages/frontdesk/simulator/simulator.page.ts, src/app/pages/frontdesk/simulator/simulator.page.spec.ts
- [x] A12: Keep test guests out of the real clients list, the client picker and the downloads — the real-clients computed and its three readers, test bookings out of the bookings file; specs — src/app/core/services/client-data.service.ts, src/app/pages/clients/components/client-list/client-list.component.ts, src/app/shared/client-picker/client-picker.component.ts, src/app/pages/frontdesk/frontdesk-settings/components/data-export-card/data-export-card.component.ts
- [x] A13: Make the waiting list say whether the table-is-ready message was really sent — the sent flag from the call, the new tooltip, the two result messages; specs — src/app/core/services/waitlist-data.service.ts, src/app/pages/bookings/components/waitlist-drawer/waitlist-drawer.component.ts, .html, .spec.ts
- [x] A8: Link the simulator and the inbox to each other — the owner-only header link on the inbox, the open-in-inbox link on the phone frame; the inbox spec case — src/app/pages/inbox/inbox.page.ts, src/app/pages/inbox/inbox.page.html, src/app/pages/inbox/inbox.page.spec.ts
- [x] A9: Record the new pieces where the next plan looks for them — the registry lines, the inventory row, the folder map, the map's extension line — docs/brain/component-families.md, docs/brain/inventory.md, src/app/pages/breadcrumbs.md, docs/restaurant/restaurant-map.md
- [x] A10: Write the three screen checks that run in the real app — signInQa, stateful answers of the sim and conversation calls; screenshots — e2e/ui/678-1.spec.ts, e2e/ui/678-2.spec.ts, e2e/ui/678-3.spec.ts
- [ ] A11: Run every check of this plan and hand Dandan the hand checks — test:ci, build, lint, lint:icons, lint:reuse, the arch gate, log-query; evidence into Execution Notes; then the human cards

### Plan 682 — The inbox asks the assistant: "suggest a reply" for a member, and "fix this answer" that drafts a knowledge item (`plans/682-suggest-a-reply-and-fix-this-answer-in-the-inbox.plan.md`)
- [x] A1: Let a member turn a wrong assistant answer into a draft fact for the owner — the fix route with its checks, the one model call, the fallback draft when the model is unavailable, the log line; the English prompt file — server/routes/ai/frontdesk.js, server/services/knowledge-correction-prompt.js
- [x] A2: Prove the fix route with the model faked — the draft item and its fields, the fallback, every refusal, the limiter, the log content, a simulator conversation — server/test/ai-frontdesk-fix.test.js
- [x] A3: Give the browser the two calls the inbox needs — suggest and fixAnswer on the conversation service, with their spec cases — src/app/core/services/conversation-data.service.ts, src/app/core/services/conversation-data.service.spec.ts
- [x] A4: Show the assistant's drafted reply above the reply box — the suggestion bar with send, edit, dismiss and ask, its loading and failure states, the phone layout; spec — src/app/pages/inbox/components/suggestion-bar/suggestion-bar.component.ts, .html, .scss, .spec.ts
- [x] A5: Wire the bar into the thread so a suggestion can be sent or moved into the reply box — when it shows, the used and dismissed rules, the refusal path; all dictionary keys of this plan — src/app/pages/inbox/inbox.page.ts, src/app/pages/inbox/inbox.page.html, src/app/pages/inbox/inbox.page.spec.ts, public/assets/data/dictionary.json
- [x] A6: Put a fix action under every answer the assistant wrote — the optional input and output on the shared thread, the flag icon; the simulator unchanged; spec — src/app/shared/chat-thread/chat-thread.component.ts, .html, .spec.ts, src/app/app.config.ts
- [x] A7: Build the dialog where the member types the right answer — the quoted message, the answer field, the issue choice with its tooltip, save, failure and leave rules; spec — src/app/pages/inbox/components/fix-answer-dialog/fix-answer-dialog.component.ts, .html, .scss, .spec.ts
- [x] A8: Record the new pieces where the next plan looks for them — the folder maps, the registry rows, the map's extension line — src/app/pages/breadcrumbs.md, src/app/core/services/breadcrumbs.md, server/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md, docs/restaurant/restaurant-map.md
- [x] A9: Write the three screen checks that run in the real app — signInQa, the conversations, messages, suggest, reply and fix calls answered by the spec; screenshots — e2e/ui/682-1.spec.ts, e2e/ui/682-2.spec.ts, e2e/ui/682-3.spec.ts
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

### Plan 741 — Move the proven house-rules mechanism into the workflow kit so every project gets it
- [ ] A1: Check that the rules really worked on three new pages before anything moves to the kit — count the Pilot log rows with no fix-up; stop when fewer than three — docs/agent/house-style.md
- [ ] A2: Sort what the pilot built into what every project needs and what is only FoodVibe's — the mechanism / content list under Execution Notes — this plan file
- [ ] A3: Write the kit's own plan for the mechanism in the kit repository — the seven items of P0, through a kit branch and pull request — ../ai-workflow-kit/plans (the kit's next number)
- [ ] A4: Get Dandan's approval of the kit plan, then build and release it the kit's way — the kit plan card; the release tag under Execution Notes — this plan file
- [ ] A5: Bring the released kit version into FoodVibe and drop the pilot text the kit now owns — kit-sync with the release tag, the plan-checks pointer line, the config key — docs/agent/plan-checks.md, kit.config.json, docs/workflow-kit/**
- [ ] A6: Record the decision so the next project knows how the rules got into the kit — the ADR and its index line — docs/brain/decisions/**, docs/brain/index.md
- [ ] A7: Run every check and hand Dandan the gate card — outputs under Execution Notes — this plan file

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

### Plan 792 — A "sign out of all devices" button for every signed-in person

- [ ] A1: Add a sign out of all devices button to the header and the phone profile menu

### Plan 806 — Orders go to the few suppliers a kitchen actually uses, not the cheapest per product

- [ ] A1: Hold a short design round with Dandan and rewrite this plan with its real sub-tasks

### Plan 821 — Style wave two: one font scale and real tap targets in the top bar, add button and scroll rail, readable contrast, and a fresh screenshot review

- [x] A1: Put the top bar, the scroll rail and the add button on the shared font scale
- [x] A2: Give every small control a tap area of at least 24 by 24
- [x] A3: Make light and muted text readable on its background
- [ ] A4: Re-measure and lower the debt baseline

### Plan 860 — Reorder from the shelf: a supplier order suggested from par levels and the last stock count

- [x] A0: Run the reality check
- [x] A1: Let a saved order come from stock instead of an event
- [x] A2: Test the widened order on a real test database
- [x] A3: Let the client read the orders that are still on the way
- [x] A4: Write the suggestion logic and its tests
- [x] A5: Build the reorder screen
- [x] A6: Test the screen
- [x] A7: Make the screen reachable
- [x] A8: Add the on-screen texts
- [ ] A9: One browser check

### Plan 883 — The restaurant dish popup: food cost %, several recipes and products, units of a recipe, and its cost bugs (`plans/883-dish-popup-cost-sources.plan.md`)
- [ ] 883-1: Find why saving an existing product is refused — reproduce on a product, name the exact schema issue, write it in Execution Notes — one server test that saves a dish with each seeded product's base unit and purchase units through `menuDishSchema`, plus the popup spec with a product shaped like the demo products; if the issue is a schema or popup bug, fix it here (the fix must not weaken `strictObject`) — server/test/dish-analysis-schema.test.js, src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.spec.ts, shared/schemas/entities/menu-dish.schema.ts
- [ ] 883-2: Let a dish hold a list of recipes and products in the stored shape — add `components` as a cost source, keep reading old dishes — `DISH_COST_SOURCES` + `components`, `FIELDS_OF`/`SOURCE_FIELDS` extended, new `dishComponentsOf`, exported `DishComponent` type, strict rules from Functional Requirement 4 — shared/schemas/entities/menu-dish.schema.ts, src/app/core/models/menu-dish.model.ts, server/test/dish-analysis-schema.test.js, server/test/dish-analysis-store.test.js
- [ ] 883-3: Cost a dish from all its recipes and products — `costOf` sums `dishComponentsOf`, old dishes cost the same as before — Functional Requirement 6; frozen months and commission profit need no change because they read `costOf` (state this in the spec) — src/app/core/services/menu-dish-cost.service.ts, src/app/core/services/menu-dish-cost.service.spec.ts
- [ ] 883-4: List the units a recipe or dish has for the quantity picker — new `recipeUnitsOf(recipe)` — yield unit then conversion units, unique, trimmed — src/app/core/utils/recipe-units.util.ts, src/app/core/utils/recipe-units.util.spec.ts
- [ ] 883-5: Rebuild the source part of the dish popup: two chips, a + and a list, two single options — draft signals `recipeRows_`, `productRows_`, `mode_`; no `recipeId_`/`productId_` kept; remove button; focus rules; `toDoc_` writes `components` — src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, .html, .scss, .spec.ts
- [ ] 883-6: Show the food cost % in the popup and drop a removed item's cost at once — `live_` adds `foodPct` and over-target from `MenuDishCostService`; save button explains why it is disabled — src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, .html, .spec.ts
- [ ] 883-7: Show a readable reason when a dish save is refused — label the menu-dish fields; the popup shows `saveRefusalMessage` text instead of raw server text — src/app/core/utils/server-refusal.util.ts, src/app/core/utils/server-refusal.util.spec.ts, src/app/pages/restaurant-menu/components/menu-dish-dialog/menu-dish-dialog.component.ts, public/assets/data/dictionary.json
- [ ] 883-8: Make the menu page and the price-change impact read dishes with several sources — gone-text by the single source kind, impact suggestions through `dishComponentsOf` — src/app/pages/restaurant-menu/restaurant-menu.page.html, src/app/pages/restaurant-menu/restaurant-menu.page.ts, src/app/pages/restaurant-menu/restaurant-menu.page.spec.ts, src/app/pages/inventory/components/product-import/product-import.component.ts, src/app/pages/inventory/components/product-import/product-import.component.spec.ts
- [ ] 883-9: Add the new words to the dictionary — the keys listed in UI/UX Notes — public/assets/data/dictionary.json
- [ ] 883-10: Seed a demo dish with two recipes and a product, and the cards that test it — a seventh standing-menu dish `menu_7` «דמו — פלטת עוף וסלט» (price 88, course main): `components` = recipe `dish('chickenBreast')` 1 in that recipe's yield unit, recipe `dish('salsaSalad')` 1 in its yield unit, product `prod('salmon')` 0.1 kg; the two seed tests count dishes (6 → 7) and the cost-source list gets `components`; the `[ui]` spec reads it — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js, server/test/seed-qa-business.test.js, e2e/ui/883-1.spec.ts
- [ ] 883-11: Update the maps — `docs/agent/standards-backend.md` menuDishes row (costSource list + `components`), `docs/brain/component-families.md` `menu-dish-cost` (reads `dishComponentsOf`; the popup shows food cost %), `docs/brain/inventory.md` (the new util) — docs/agent/standards-backend.md, docs/brain/component-families.md, docs/brain/inventory.md
- [ ] 883-12: List the same refusal elsewhere — grep every `save_refused_hidden` path: which entities have fields missing from `PATH_LABEL_KEYS`; write the list in Execution Notes (do not fix them here) — plans/883-dish-popup-cost-sources.plan.md

### Plan 912 — Readiness run: three simulated clients check every flow and number

- [ ] A1: Prepare the run and prove the checker catches wrong numbers before trusting it — brain file Phase 0 and 0b: diaries, truth files, checklist, rehearsal with five planted wrong numbers — e2e/readiness/**, scripts/readiness/**
- [ ] A2: Three new clients sign up and reach a first costed recipe with no help — brain file Phase 1 — e2e/readiness/**
- [ ] A3: The first simulated week of all three clients, every number compared with the approved rules — brain file Phase 2, diary days 1–7 — e2e/readiness/**
- [ ] A4: Prove one business can never see or change another's data — brain file deep check 1 — e2e/readiness/**
- [ ] A5: Give Dandan the first report and stop until he says go — FINAL/stage-a.md, servers stopped, loop ended — outside the repo
- [ ] B1: The second simulated week of all three clients — brain file Phase 2, diary days 8–14 — e2e/readiness/**
- [ ] B2: The remaining deep checks, worst risks first — brain file deep checks 2–16, including the volume generator — e2e/readiness/**, scripts/readiness/**
- [ ] B3: Sweep every page for language, silent errors and consistency — brain file Phase 4 — e2e/readiness/**
- [ ] B4: Write the guide content, module fit, flow proposals, action catalog and phrase book, and get the blind consultant's opinion — brain file Phase 5 — outside the repo
- [ ] B5: Hand Dandan the final package — brain file Phase 6, nine files and the opening page — outside the repo

### Plan 918 — Staff can no longer add or change the business's category lists, suppliers or venues (`plans/918-staff-cannot-change-business-wide-lists.plan.md`)
- [ ] A1: Make every taxonomy term write owner-only on the server — in `writeAction` return `editTaxonomy` for any taxonomy document, not only the four locked kinds (keep `LOCKED_TAXONOMY_KINDS` exported for its tests); add `suppliers` and `venues` to `OWNER_ONLY_TYPES` — server/utils/permissions.js, server/routes/generic.js
- [ ] A2: Prove it with the finding's own call and the Q-007 guard — new test: staff `POST /data/taxonomyTerms` course `staff_test_term` is 403 and not stored, other kinds, PUT and DELETE, suppliers and venues refused, owner allowed, staff products, recipes and supplier orders (save, mark sent) still allowed; update the older permission and taxonomy tests whose staff cases change — server/test/staff-business-wide-writes.test.js, server/test/permissions.test.js, server/test/permissions-api.test.js, server/test/taxonomy-terms-api.test.js
- [ ] A3: Teach the browser the same rule — `PermissionService.can` denies staff create, edit and delete of `suppliers`, `venues` and `taxonomyTerms`; `TaxonomyStoreService` gets `canAdd()` and its `canEdit` also needs the permission; specs — src/app/core/services/permission.service.ts, src/app/core/services/permission.service.spec.ts, src/app/core/services/taxonomy-store.service.ts, src/app/core/services/taxonomy-store.service.spec.ts
- [ ] A4: Lock the add boxes and tick boxes of the metadata page for staff — pass the permission to each term manager and the coefficient manager, show the reason on hover; add the spec case — src/app/pages/metadata-manager/metadata-manager.page.component.ts, src/app/pages/metadata-manager/metadata-manager.page.component.html, src/app/pages/metadata-manager/metadata-manager.page.component.spec.ts, src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.ts, src/app/pages/metadata-manager/components/taxonomy-kind-manager/taxonomy-kind-manager.component.html, src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.ts, src/app/pages/metadata-manager/components/coefficient-manager/coefficient-manager.component.html
- [ ] A5: Lock adding and changing suppliers and venues for staff — add buttons and the save and delete buttons of the two forms get the reason; the shared add-supplier dialog flow answers staff with the no-permission message instead of opening — src/app/pages/suppliers/components/supplier-list/supplier-list.component.ts, src/app/pages/suppliers/components/supplier-list/supplier-list.component.html, src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts, src/app/pages/suppliers/components/supplier-form/supplier-form.component.ts, src/app/pages/suppliers/components/supplier-form/supplier-form.component.html, src/app/pages/venues/components/venue-list/venue-list.component.ts, src/app/pages/venues/components/venue-list/venue-list.component.html, src/app/pages/venues/components/venue-list/venue-list.component.spec.ts, src/app/pages/venues/components/venue-form/venue-form.component.ts, src/app/pages/venues/components/venue-form/venue-form.component.html, src/app/core/services/add-supplier-flow.service.ts, src/app/core/services/add-supplier-flow.service.spec.ts

### Plan 921 — A VAT-rate change keeps issued invoices and finished events at the rate they were made with (`plans/921-vat-change-keeps-old-documents.plan.md`)
- [ ] A1: Let an invoice and an event's price cache carry the VAT rate they were made with — optional `vatRatePct` (0 to 100) on the invoice schema and inside `pricing` of the event schema, and on `MenuPricingCache` — shared/schemas/entities/invoice.schema.ts, shared/schemas/entities/menu-event.schema.ts, src/app/core/models/menu-event.model.ts
- [ ] A2: Store the rate on every new invoice — in the product-import apply route read the business settings once and write `vatRatePct` on the invoice document (default from `BUSINESS_SETTINGS_DEFAULTS`); add the 17% case — server/routes/product-import.js, server/test/product-import-invoice.test.js
- [ ] A3: Freeze the old rate on older invoices when the owner saves a different VAT rate — add one function to the business service that `updateMany`s `invoices` of the business (live, `vatRatePct` absent) with the old rate; the settings route calls it after validation and before `setBusinessSettings`, only when the new rate differs from the stored (or default) one; cover it with the new test file — server/services/business.js, server/routes/business.js, server/test/vat-freeze.test.js, server/test/business-settings.test.js
- [ ] A4: Make the accountant file use each invoice's own rate — `invoice.vatRatePct ?? options.vatRatePct` in `buildJournalRows`; add the 1102 / 1106 cases at business rate 17 — src/app/core/utils/accounting-export.util.ts, src/app/core/utils/accounting-export.util.spec.ts, docs/finance/accounting-export-format.md
- [ ] A5: Let the pricing engine take a fixed rate and write the rate into the cache — `PricingSettings.fixedVatRatePct` (the stored rate is already the effective rate, so `vatRateOf` returns it before looking at the business rate or the dealer type), `toPricingCache` adds `vatRatePct`, new `storedVatRateOf(pricing)` reads the field or derives it from gross and net — src/app/core/engine/event-pricing.ts, src/app/core/engine/event-pricing.spec.ts
- [ ] A6: Show a finished event at its own rate — the price meter takes `fixedVatRatePct` (new input) into its result; the event page passes it when the stored event's stage is finished — src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.ts, src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts, src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts

### Plan 931 — A guest's web-form request opens a conversation, the form has a box for the guest's words, and the guest sees the reply (`plans/931-web-form-request-opens-a-conversation.plan.md`)
- [ ] A1: Let the request carry the guest's own words — add an optional `message` (1 to 1,000 characters) to the public request schema and the value `web_form` to the conversation channels — shared/schemas/public/public-request.schema.ts, shared/schemas/entities/conversation.schema.ts
- [ ] A2: Give a web-form conversation a transport that replies can leave through — inline transport `web_form` in the channel table: `real: true`, `clientSource: 'public_form'`, `send` answers `{ providerMessageId: 'form:' + newId(), status: 'delivered' }` — server/services/channels/index.js
- [ ] A3: Let a message belong to a known client and request instead of a phone — `handleInbound` takes optional `clientId` and `requestId` (when `clientId` is given, no client is looked up or created) and `findOrCreateConversation` stores `requestId` on the conversation it creates — server/services/inbound.js, server/services/conversations.js
- [ ] A4: Open the conversation when a request arrives with words — in `POST /:slug/requests`, after the request is created (both the auto-confirm path and the plain path), call `handleInbound` with channel `web_form`, `waId` = `'f' + request id without dashes`, `clientId`, `requestId`, `text` = `message`, `providerMessageId` = `'form:' + request id`; never log the text; a failure here is logged and does not fail the request — server/routes/public.js
- [ ] A5: Let the guest read the replies of her own request — `guestView` adds `replies: [{ at, text }]` (outbound, delivered, text messages of the conversation whose `requestId` is this request, oldest first, at most 20); no author, no id, no phone — server/routes/public.js
- [ ] A6: Add the message box to the form and show the replies on the status page — textarea `pb-message` on step 3 (maxlength 1000, optional), sent as `message` only when not blank; the status page lists `replies` under `pb_replies_title`; the new keys in the dictionary — src/app/pages/public-request/public-request.page.ts, src/app/pages/public-request/public-request.page.html, src/app/pages/public-request/public-request-status/public-request-status.page.ts, src/app/pages/public-request/public-request-status/public-request-status.page.html, src/app/pages/public-request/services/public-request.service.ts, public/assets/data/dictionary.json
- [ ] A7: Cover the finding with specs — the server and client cases of the first three Done-when items — server/test/public-requests.test.js, server/test/inbound.test.js, src/app/pages/public-request/public-request.page.spec.ts, src/app/pages/public-request/public-request-status/public-request-status.page.spec.ts

### Plan 932 — Choosing the business kind at sign-up opens that kind's tools, a closed page says so, and the owner switches her front-desk page on herself (`plans/932-signup-kind-opens-its-tools-owner-switches-front-desk.plan.md`)
- [ ] A1: Give a new business the tools of the kind it chose at sign-up — `createBusinessFor` adds `modules: modulesForKind(businessKind)` to the new document when a kind is given (none otherwise); update the two sign-up tests that said "stores no modules" and add the four kinds with their lists; keep the kind-change tests as they are; mention the change in the breadcrumbs row of the kind route — server/services/business.js, server/test/business-kind.test.js, server/breadcrumbs.md
- [ ] A2: Let the owner switch her front-desk page on and off with one call — new `PUT /business/front-desk/status` next to the assistant-level route: body exactly `{ status: 'active' | 'draft' }`, `requireModule('frontdesk')`, `editFrontDesk`, 409 `STATUS_SUSPENDED` for a suspended page, 404 `NO_PROFILE`, 400 `BAD_REQUEST_INPUT`; keeps one `statusHistory` row (`at`, `by`, `byName`, `from`, `to`) with the same cap of 50; optional `statusHistory` in the profile schema and in the server-only fields; new server test file for every case of the Done-when — server/routes/business.js, shared/schemas/entities/front-desk-profile.schema.ts, server/test/front-desk-owner-status.test.js
- [ ] A3: Add the owner's status call to the profile data service — `setStatus(on: boolean)` beside `setAssistantLevel`, same result shape (`{ ok: true }` or `{ ok: false, code }`), updates the stored profile's `status` on success; spec — src/app/core/services/front-desk-profile-data.service.ts, src/app/core/services/front-desk-profile-data.service.spec.ts
- [ ] A4: Put the switch in the status card — shared toggle chip bound to `status !== 'draft'`, hint in `appTooltip`, disabled for staff (`why_not_allowed`), while saving (`why_busy`) and for `suspended` (`fd_status_suspended_why`); success toast `fd_status_saved_on` / `fd_status_saved_off`, failure `save_failed`; drop the line `fd_status_admin`; dictionary keys; spec — src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.ts, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.html, src/app/pages/frontdesk/frontdesk-settings/frontdesk-settings.page.spec.ts, public/assets/data/dictionary.json
- [ ] A5: Say so when a page is closed to the business instead of going back to the dashboard in silence — `moduleGuard` shows `module_closed_page` through `UserMsgService` (as an info or error toast, once per redirect) and still returns the dashboard URL tree; spec; dictionary key — src/app/core/guards/module.guard.ts, src/app/core/guards/module.guard.spec.ts, public/assets/data/dictionary.json

### Plan 937 — Price-change and credit panels tell the truth: no false overcharge, the dish numbers match the recipe, the credit asks nothing it knows, the events list names the product (`plans/937-price-change-and-credit-panels-tell-the-truth.plan.md`)
- [ ] A1: Stop calling a new price list an overcharge — `gapLines_` returns no line unless the screen holds a read invoice (`invoice_()` is not null); specs: a pasted list at ₪10.40 against ₪10.00 shows no strip, the same row from an invoice shows "1 פריטים חויבו מעל המחיר המוסכם" — `src/app/pages/inventory/components/product-import/product-import.component.ts`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [ ] A2: Make the price-change card use the recipe's own new cost — `impactRows_` reads each affected recipe again from the kitchen state after the save and takes `after` and the menu suggestion from it; first write the spec with the burger numbers (before ₪16.25, after ₪16.80, menu price ₪60.00 → ₪61.95, +₪1.95) and see it fail on the captured recipe — same two files
- [ ] A3: Convert an invoice quantity to the product's base unit — pure `invoiceQtyInBase(quantity, unit, baseUnit, rates)` returns the quantity in base units or `null` when the unit cannot be read; cases ק"ג→גרם, same unit, unknown unit — `src/app/shared/credit-request-dialog/credit-request.util.ts`, `src/app/shared/credit-request-dialog/credit-request.util.spec.ts`
- [ ] A4: Open the credit dialog with the invoice's quantities — `gapLines_` takes each row's printed quantity and unit from `buildInvoiceLines` (the same lines the save sends) and fills `qty` through `invoiceQtyInBase` with the unit registry; spec with invoice B (20, 25, 1 → ₪16.00, ₪12.50, ₪4.00, total ₪32.50) — `src/app/pages/inventory/components/product-import/product-import.component.ts`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [ ] A5: Say which product rose, by how much and what it costs now on the events-list marker — `staleKeys_` also keeps the biggest rise inside the event's recipes (name from the kitchen products, percent, price through `priceForReading`) and a new `staleTip(event)` builds the text from `event_price_stale_rise_detail` and `event_price_stale_more`; the template binds `staleTip(event)`; spec with tomatoes +25.0% and tomatoes plus salmon — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.ts`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [ ] A6: Add the two new texts — the keys named in UI/UX Notes, appended — `public/assets/data/dictionary.json`

### Plan 942 — The prep sheet lists the products of every dish and every preparation, and the cook view shows the scale factor and exact amounts (`plans/942-prep-sheet-lists-products-cook-view-shows-factor.plan.md`)
- [ ] A1: Keep the products of every dish and every preparation in the event plan — add an optional list of per-dish product lines (dish, owner dish or preparation, name, amount, unit) to the plan type and fill it from the walk, one line per product per owner, for items with portions — src/app/core/engine/event-plan.types.ts, src/app/core/engine/event-plan.engine.ts
- [ ] A2: Prove the engine numbers of the wedding — salad at factor 82.5 and sauce at ×8.25 with the amounts of the first Done-when item, and that costs, raw lines and prep lines are unchanged — src/app/core/engine/event-plan.engine.spec.ts
- [ ] A3: Put the products on the prep sheet under each dish — after the preparation rows add one row per product with its amount (kilos from 1,000 g, house rounding) and the preparation it belongs to; a table column "בתוך" on this view only; a dish with nothing keeps its empty line — src/app/core/utils/prep-sheet-groups.util.ts
- [ ] A4: Prove the sheet rows with the salad, the sauce and the repeat business — src/app/core/utils/prep-sheet-groups.util.spec.ts
- [ ] A5: Add the cook amount helper — turns an amount in kg into grams and in liter into ml (whole numbers), leaves every other unit as it is — src/app/core/engine/rounding.ts, src/app/core/engine/rounding.spec.ts
- [ ] A6: Show the factor and exact amounts in the cook view — the badge shows whenever the factor is not 1, the preset chip lights when the factor equals it, rows in kg or liter start in grams or ml with no fraction — src/app/pages/cook-view/cook-view.page.ts, src/app/pages/cook-view/cook-view.page.html
- [ ] A7: Prove the cook view with 12 and 17 portions — specs for the badge, the chip and the amounts of the Done-when item — src/app/pages/cook-view/cook-view.page.spec.ts

### Plan 945 — The dashboard and month-end numbers follow the decided rules: calendar month, -₪51.60, kg from 1,000 g, real inquiries, one AI counter, nothing hidden behind a banner (`plans/945-dashboard-and-month-end-numbers-follow-the-rules.plan.md`)
- [ ] A1: Cut the dashboard period at the start of the Israel calendar month — a new period `month` in the server's period list and bounds (start = midnight of the 1st in Israel, days so far, no 30-day scaling of the monthly figure), the old `30` still accepted, default `month` — server/services/business-stats.js, server/routes/stats.js
- [ ] A2: Count inquiries as events plus requests that did not become events — read the business's front-desk requests of the period (not test requests; leave out those approved into an event) and add them to the events count, in the same route and scope — server/routes/stats.js, server/services/business-stats.js
- [ ] A3: Prove the month cut and the inquiry count with the numbers of the Done-when item — server/test/business-stats.test.js, server/breadcrumbs.md
- [ ] A4: Show one AI counter — the usage endpoint answers this month's real model calls from the usage log (scans left out) as the business's used number, the card then reads the same count as the tab, the refusing counter stays as it is; the tab opens on this month — server/routes/ai.js, src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.ts
- [ ] A5: Prove the counter with 21 logged calls against a counter of 17, and the tab's default — server/test/ai-usage-month-count.test.js, src/app/pages/settings/components/usage-report-tab/usage-report-tab.component.spec.ts
- [ ] A6: Offer the month on the dashboard and write the accuracy as it is — the period type and chips (month, 90, all), default month, accuracy with one decimal, a plain minus and "נק׳", and a line under "פניות" that says what it counts — src/app/core/models/business-stats.model.ts, src/app/pages/dashboard/components/business-performance/business-performance.component.ts
- [ ] A7: Prove the chips, the accuracy text and the inquiries line — src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts
- [ ] A8: Write a loss as -₪51.60 and a weight from 1,000 g in kg — `formatMoney` puts the minus before the shekel sign, a new weight helper gives the kg or gram text, the recipe header uses it — src/app/core/engine/rounding.ts, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.html, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.ts
- [ ] A9: Prove the money and weight text — rounding cases and the header of a 1,270 g recipe — src/app/core/engine/rounding.spec.ts, src/app/pages/recipe-builder/components/recipe-header/recipe-header.component.spec.ts
- [ ] A10: Show the performance area next to the opening-details banner and say what the low-stock tile counts — the banner no longer replaces the area; one line on the tile — src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html
- [ ] A11: Prove the banner and the tile line — src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts

### Plan 955 — A broken AI edit is refused on the server, so it can never clear a chef's recipe, menu or product (`plans/955-refuse-broken-ai-edits.plan.md`)
- [ ] A1: Describe what a valid AI edit looks like so a broken one can be recognised — shared/schemas/ai-patch.schema.ts
- [ ] A2: Refuse a broken AI edit on the server before it reaches the chef's form — server/routes/ai.js
- [ ] A3: Prove that broken answers are refused and good ones pass unchanged — server/test/ai-patch-check.test.js, server/test/ai-menu.test.js, server/test/ai-menu-patch.test.js, server/test/ai-known-metadata.test.js
- [ ] A4: Show in the app that a refused edit leaves the ingredient list alone — e2e/ui/955-1.spec.ts
- [ ] A5: Record the new shapes in the folder map and the registry — server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md

### Plan 956 — One shared prompt builder keeps the app's rules apart from the chef's text in the recipe AI (`plans/956-shared-recipe-prompt-builder.plan.md`)
- [ ] A1: Build the one function that lays out an AI request: rules, data and request kept apart — server/services/ai-prompt-builder.js
- [ ] A2: Describe the five recipe requests once, so the app and the quality test send the same thing — server/services/ai-recipe-helpers.js
- [ ] A3: Switch the five recipe AI routes to the shared requests — server/routes/ai.js
- [ ] A4: Prove that the chef's text and web pages never land among the rules — server/test/ai-prompt-builder.test.js, server/test/ai-recipe-helpers.test.js, server/test/ai-shots.test.js, server/test/ai-shots-saved.test.js, server/test/ai-shots-shared.test.js, server/test/generate-from-url.test.js
- [ ] A5: Let the quality test compare the old layout with the new one on all four text features — server/scripts/ai-eval-recipes.js
- [ ] A6: Run the comparison on the real model and stop if the new layout is worse — plans/956-shared-recipe-prompt-builder.plan.md
- [ ] A7: Record the new piece in the folder map and the registry — server/breadcrumbs.md, docs/brain/inventory.md, docs/brain/component-families.md

### Plan 957 — Run branch tests green again: staff dish names and the supplier list staff test (`plans/957-run-branch-tests-green-again.plan.md`)
- [ ] A1: Bring the staff dish test in line with the money-only rule, so staff see dish names but no money — server/test/dish-analysis-store.test.js
- [ ] A2: Find why the supplier-list staff test sometimes finds no button, and fix the cause — src/app/pages/suppliers/components/supplier-list/supplier-list.component.spec.ts

### Plan 970 — The top bar, its tabs and its bell are easy to tap on a tablet and a phone, fit the screen, and show no cut-off tab (`plans/970-top-bar-tap-areas-no-cut-pills-no-sideways-scroll.plan.md`)
- [ ] A1: Reproduce and list what the sweep measures before touching code — run `node scripts/styleqa/run.mjs --layers=sweep --pages=dashboard,cook,inventory --widths=360,600,1024` (the builder may narrow the run while working; the full command is the Done-when line), open `.claude/styleqa/known.json` and note, for the P1, L6 and L1 ids of the dashboard, the selector tail of each — no file (when the app cannot be started, go on with A2–A6 from the table in Problem Statement)
- [x] A2: Give the top bar's own buttons a 44 px floor on a tablet and a phone — in `header.component.scss` inside a new `@media (max-width: $break-tablet-max)` block (after the existing tablet blocks): `.c-icon-btn` (the sign-out and support buttons), `.brand-mark`, `.auth-username-btn`, `.nav-pill` get `min-block-size: var(--tap)`; the two icon buttons also `inline-size: var(--tap)` and `block-size: var(--tap)`; `.user-meta { flex-direction: row; align-items: center; gap: var(--space-2) }` so the user chip stays at most 62 px high; keep `.business-name`'s ellipsis (`max-inline-size: 10rem`) — `src/app/core/components/header/header.component.scss`
- [x] A3: Give the notification bell the same floor — in a `@media (max-width: $break-tablet-max)` block (add `@use '../../styles/breakpoints' as *;` on the first line) `.bell__btn { inline-size: var(--tap); block-size: var(--tap) }` — `src/app/core/components/notification-bell/notification-bell.component.scss`
- [x] A4: Give the scroll arrows and the tab chips the floor — in `scroll-rail.component.scss` `:host { --sr-arrow-size: var(--tap) }` inside `@media (max-width: $break-tablet-max)` (the `:host` default stays `1.75rem`); append to `src/styles.scss` (after the last rule, a comment `/* Plan 970: ... */`) `@media (max-width: $break-tablet-max) { .c-chip--tab { min-block-size: var(--tap) } }` — `src/app/shared/scroll-rail/scroll-rail.component.scss`, `src/styles.scss`
- [x] A5: Trim a rail to whole items — in `scroll-rail.component.ts` extend `updateCuts` (it already measures the cut at each edge against `MIN_PEEK_PX`): use the probe's own rule `visible < max(16, 0.2 × item width)` for "sliver"; when a sliver is found set a `trim_` signal to its visible width and bind `[style.max-inline-size]="trim_() ? 'calc(100% - ' + trim_() + 'px)' : null"` on `.sr-frame` in the component template; compute the sliver from `scroller.clientWidth + trim_()` (the untrimmed width) and recompute only when that width or the item list changes, so the trim does not oscillate; reset `trim_` to 0 when every item fits — `src/app/shared/scroll-rail/scroll-rail.component.ts`, `src/app/shared/scroll-rail/scroll-rail.component.html`
- [x] A6: Stop the top bar from exceeding the window at 1024 px, and shorten the phone label — in `header.component.scss` change the media query of the two tablet blocks that hold `.nav-pills { flex: 0 1 auto; min-inline-size: 0 }`, `.nav-pill { flex: 0 0 auto }`, `.auth-section, .brand-section { flex: 0 0 auto }` from `(min-width: $break-tablet-min) and (max-width: $break-tablet-max)` to `(min-width: $break-tablet-min) and (max-width: $break-desktop-max)` for those three rules only (the tighter pill padding and the hidden hamburger stay tablet-only), check `.brand-mark__name`, `.avatar-initials` and `.nav-pill` have no literal font size (all `var(--fs-*)`); in `header.component.html` the phone bottom bar's restaurant tab label becomes `'nav_short_restaurant_menu' | translatePipe`; append the dictionary key `nav_short_restaurant_menu` → "מסעדה" — `src/app/core/components/header/header.component.scss`, `src/app/core/components/header/header.component.html`, `public/assets/data/dictionary.json`
- [x] A7: Update and add the specs — header: the restaurant-menu tab case expects `nav_short_restaurant_menu` in the bottom bar and still `restaurant_menu` in the top pills; rail: the four cases named in Done-when, using a fixed-width host `div` (330 px) and ten 80 px `<a>` children — `src/app/core/components/header/header.component.spec.ts`, `src/app/shared/scroll-rail/scroll-rail.component.spec.ts`
- [ ] A8: Run the sweep for the Done-when line and record what is left in Execution Notes — the ids still present, with their selector tails, so the next plan starts from them — no file

### Plan 971 — A red notice no longer covers the page header and title on a phone (`plans/971-error-notice-leaves-the-page-header-readable.plan.md`)
- [x] A1: Move the notice off the page header on every width — in `user-msg.component.scss` replace the base `inset-block-start` with `calc(var(--topnav-h) + var(--space-3))`, keep `inset-inline-end: var(--space-4)`; add `@use '../../styles/breakpoints' as *;` at the top and, after the base rules, a `@media (max-width: $break-phone-max)` block that sets `inset-block-start: auto`, `inset-block-end: calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px) + var(--space-3))`, `inset-inline: var(--space-4)`, `inline-size: auto`, `max-inline-size: none` — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A2: Keep the safe-area at the top for devices with a notch on a tablet — the base rule keeps `env(safe-area-inset-top, 0px)` inside the calc: `calc(env(safe-area-inset-top, 0px) + var(--topnav-h) + var(--space-3))` — `src/app/core/components/user-msg/user-msg.component.scss`
- [x] A3: Prove the placement with a source test — `scripts/test/style-971.test.mjs` (the pattern of the existing source-reading style tests under `scripts/test/`: read the scss file, cut the rule bodies with a regex, assert the lines named in Done-when, assert no physical `top|left|right|bottom` property) — `scripts/test/style-971.test.mjs`
- [x] A4: Add the spec case for an error notice with an undo button — in `src/app/core/components/user-msg/user-msg.component.spec.ts` set `msgSignal` to `{ txt: 'x', type: 'error', undo: spy }`, check the text, the `.error` class and one `.undo-btn` — `src/app/core/components/user-msg/user-msg.component.spec.ts`
- [ ] A5: Run the Style QA sweep on the two pages and read the result — `node scripts/styleqa/run.mjs --layers=static,sweep --pages=restaurant-menu,dashboard` (when the builder cannot run it because the app is not up, the line stays as the loop's Phase 3 re-check) — no file

### Plan 972 — Every field of a form looks the same, and the four dashboard cards end on one line (`plans/972-one-field-look-per-form-and-aligned-card-footers.plan.md`)
- [x] A1: Let the category box read the form's field look — in `chip-search-dropdown.component.scss` change `.csd-box` `background` to `var(--field-fill, var(--bg-glass))`, `border` colour to `var(--field-edge, var(--border-default))`, the `.no-chips` `padding-block` to `var(--field-pad-block, var(--space-2))`; add a `&:focus-within { border-color: var(--border-focus); box-shadow: var(--shadow-focus) }` rule if none exists; keep the hover rule — `src/app/shared/chip-search-dropdown/chip-search-dropdown.component.scss`
- [x] A2: Give the product form one field look — add `--field-fill: var(--bg-muted); --field-edge: transparent; --field-pad-block: 0.625rem;` as the first lines of `.product-form-container` (comment: plan 817 one field look per form; the variables `app-form-field` sets on its host) — `src/app/pages/inventory/components/product-form/product-form.component.scss`
- [x] A3: Put the equipment form's two toggles together — in `equipment-form.component.html` move the `div.c-chip-group` holding `isConsumable` to directly after the `owned_quantity` `app-form-field` (before `div.scaling-block`); in `equipment-form.component.scss` add `.form-body > .c-chip-group + .scaling-block { padding-block-start: var(--space-2) }` so the block still reads as its own group — `src/app/pages/equipment/components/equipment-form/equipment-form.component.html`, `src/app/pages/equipment/components/equipment-form/equipment-form.component.scss`
- [x] A4: Align the four dashboard cards' footers — in `dashboard-overview.component.html` add the class `kpi-tile` to the four `article.c-stat-tile`; in the scss add `.kpi-tile { display: flex; flex-direction: column; gap: var(--space-1) }` and `.kpi-tile > .kpi-foot { margin-block-start: auto }` (the tile's flex gap `--space-1` plus the foot's own `padding-block-start` keep the spacing above the divider); change the existing `@media (max-width: $break-phone-max) { .kpi-link { min-block-size: 44px } }` to `$break-tablet-max` and `var(--tap)` — `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.html`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.scss`
- [x] A5: Cover the three changes with specs — chip-search-dropdown (variables from a wrapper, default look without one, focus ring), dashboard-overview (four footers on one top edge with the low-stock note, tiles of one height), product-form (container variable, category box fill equals the price field's) — `src/app/shared/chip-search-dropdown/chip-search-dropdown.component.spec.ts`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts`, `src/app/pages/inventory/components/product-form/product-form.component.spec.ts`
- [ ] A6: Run the sweep and read the result — `node scripts/styleqa/run.mjs --layers=static,sweep --pages=dashboard,monthly-plan,restaurant-menu,sales-import,product-form,equipment-form`; write in Execution Notes which of the four P1 ids are gone — no file

### Plan 973 — Chips, list headers and row menus use the type scale and fingertip sizes, and the menu and recipe builders lose their medium style defects (`plans/973-list-and-chip-pieces-on-scale-menu-and-recipe-builder-polish.plan.md`)
- [x] A1: Put the chip text on the scale — append to `src/styles.scss` the token and the rule of the Must Have list (`:root { --fs-chip: max(var(--fs-xs), 11px) }`; `.c-chip:not(.c-chip--tab, .c-chip--filter, .c-chip--removable) { font-size: var(--fs-chip) }`), under a `/* Plan 973: ... */` comment; run `node scripts/inventory.mjs` so `docs/brain/inventory.md` lists `--fs-chip` under fontSize, and add one line to the `### chip` family in `docs/brain/component-families.md` ("Chip text size: `--fs-chip` (`max(var(--fs-xs), 11px)`), plan 973; tab, filter and removable chips use `--fs-sm`") — `src/styles.scss`, `docs/brain/inventory.md`, `docs/brain/component-families.md`
- [x] A2: Give the filter panel header and the pagination button a 44 px floor — append the `$break-tablet-max` media block of the Must Have list to `src/styles.scss` — `src/styles.scss`
- [x] A3: Give the page header's buttons and search box the floor — in `page-header.component.scss` add `min-inline-size: var(--tap)` to the `.ph-end ::ng-deep > *` rule of the `page-header (max-width: 640px)` container query and the search rules of the Must Have list; check that `.ph-back` and the title row keep their layout at 360 px — `src/app/shared/page-header/page-header.component.scss`
- [x] A4: Give the row menu its floor — in `row-actions-menu.component.scss` the phone `.ram-trigger` (today `width: 2rem; height: 2rem`) gets `inline-size`/`block-size: var(--tap)` and the popover's projected `.c-icon-btn` buttons get `min-inline-size`/`min-block-size: var(--tap)` inside a `@media (max-width: $break-tablet-max)` block (add `@use '../../core/styles/breakpoints' as *;` if the file has none) — `src/app/shared/row-actions-menu/row-actions-menu.component.scss`
- [x] A5: Give the empty-state button its floor — add `class="… empty-state__cta"` to the call-to-action `button` in `empty-state.component.html`, and `.empty-state__cta { min-block-size: var(--tap) }` in the scss — `src/app/shared/empty-state/empty-state.component.html`, `src/app/shared/empty-state/empty-state.component.scss`
- [x] A6: menu builder, the main action — `_toolbar.scss` `.pill--save`: `background: var(--color-primary)`, `color: var(--color-text-on-primary)`, `border-color: var(--color-primary)`, hover `var(--color-primary-hover)` (V2-91323426, V2-6c0ad240) — `src/app/pages/menu-intelligence/_toolbar.scss`
- [x] A7: menu builder, the totals bar shows nothing through it — in `pricing-meter.component.scss` the `.pricing-meter` background becomes `linear-gradient(var(--bg-bar), var(--bg-bar)), var(--bg-pure)` (the same teal over a solid white base; the colour and the blur stay); the page's bottom padding (`menu-intelligence.page.scss`, 17rem) already keeps the end of the page above the bar (V2-9b841ae8, V2-f288890b) — `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.scss`
- [x] A8: menu builder, the event card's fields — in `_paper-ui.scss` give `.event-meta-chip` `white-space: nowrap` so the time labels stay on one line, give the date field and both time fields in `.event-meta-line` one width (`.event-meta-line app-date-field, .event-meta-line app-time-field { inline-size: 8.5rem }`) and `row-gap: var(--space-2)` with `align-items: center`; at `$break-phone-max` make `.event-meta-line` a two-column grid (`grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr))`, the pattern of `.interface-design/system.md` R8) so date, start and serve time share one edge (V3-5fead840, V3-a1e0792a) — `src/app/pages/menu-intelligence/_paper-ui.scss`
- [x] A9: menu builder, the paper without a chosen design — open `menu-intelligence-default-1440-1.png` and `menu-intelligence-empty-1440-1.png` (folder `.claude/styleqa/screens/`) side by side: the default state has the gold frame on a cream sheet, the empty state shows `.paper` / `.paper-inner` with `--paper-edge` (`#1a1a1a`, `src/styles.scss`) borders on a near-white sheet. Find which menu design the page uses in each state (`menu-design-sheet.util.ts`, `menu-design-switcher`). If the empty state is the design-less base look, give `.paper` and `.paper-inner` the gold frame (`--paper-gold`, `--paper-border`) and cream sheet (`--paper-sheet`) the default state shows, so the two states share one surface; if it is a deliberately chosen "basic" design, change nothing and write that in Execution Notes (V2-de5b062e) — `src/app/pages/menu-intelligence/_paper-ui.scss`
- [x] A10: menu builder, the crew panel's buttons — in `event-crew-panel.component.scss` make the `div.c-chip-group` that holds the three action chips (template line ~131) a flex row with `flex-wrap: wrap` and `gap: var(--space-2)` where each chip takes `flex: 1 1 8rem` (equal width in each row); write the selector on one line starting with `.crew > .c-chip-group` (the `section.c-glass-panel.crew` is its parent), never as a nested line starting with `.c-` (V3-87d768a5) — `src/app/pages/menu-intelligence/components/event-crew-panel/event-crew-panel.component.scss`
- [x] A11: recipe builder, ingredients — read `recipe-builder-default-360-1.png`, `-empty-360-1.png`, `-default-1440-1.png`: (a) "הדבק מצרכים" (`.paste-ingredients-btn`) and "הוסף שורה" get an even gap and one container: wrap them in the existing `.ingredients-container` as a flex row with `gap: var(--space-2)` and `flex-wrap: wrap` (the paste button's `margin-block-start: var(--space-2)` is replaced by the container's gap) (V3-efffbae7, V3-9b1aea2c); (b) on the phone the page leaves room under its last content for the floating flame button and the tab bar: `recipe-builder.page.scss` `padding-block-end: calc(var(--tabbar-h) + 4.5rem)` inside `$break-phone-max` (V3-06cb2b96, V3-4fe6ae2f); (c) the unit select of an ingredient row is whole at 360 px: find the narrow grid of the row (`@container ingredients (max-width: 700px)`, `.ingredient-grid-row { grid-template-columns: 2.75rem minmax(8.5rem, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) 2.75rem }`, scss line ~293) and give the unit column `minmax(0, 1fr)` with `min-inline-size: 0` so nothing is clipped at the row's edge (V6-98426f26, V6-b21c70c9) — `src/app/pages/recipe-builder/components/recipe-ingredients-table/recipe-ingredients-table.component.scss`, `src/app/pages/recipe-builder/recipe-builder.page.scss`
- [x] A12: recipe builder, step rows — in `recipe-workflow.component.scss` at `$break-phone-max` give the handle and the number badge `gap: var(--space-2)` and let the action icons stay in the row at the inline-end (`flex-wrap: nowrap` on `.col-step-actions`) instead of dropping to a second line (V3-55afccaf); check the 44 px floors of the row's own buttons stay — `src/app/pages/recipe-builder/components/recipe-workflow/recipe-workflow.component.scss`
- [x] A13: Write the source test and the meter spec — `scripts/test/style-973.test.mjs` (the pattern of the existing source-reading style tests under `scripts/test/`) with the assertions of the first Done-when line; the meter's background case in `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts` — `scripts/test/style-973.test.mjs`, `src/app/pages/menu-intelligence/components/pricing-meter/pricing-meter.component.spec.ts`
- [ ] A14: Run the sweep for the Done-when line and write in Execution Notes the ids still present with their selector tails — no file

### Plan 989 — Cards and panels hold their content closely: no box in a box, no stretched gaps, no panel taller than what it holds (`plans/989-cards-and-panels-sized-to-their-content.plan.md`)
- [x] A1: Take the browser margins off the stat tile and stop its rows spreading — in `src/styles.scss` add the declarations of Must Have 1 inside the four existing engine blocks; add the dashboard-overview and business-performance spec cases (keep the plan-972 footer case green; `/report` and the platform totals also use `.c-stat-tile__label/__value`, look at `/report` once) — `src/styles.scss`, `src/app/pages/dashboard/components/dashboard-overview/dashboard-overview.component.spec.ts`, `src/app/pages/dashboard/components/business-performance/business-performance.component.spec.ts`
- [x] A3: Tighten the welcome cards and show one logo — margins and the brand rule as in Must Have 3; add the spec case (card margins) — `src/app/pages/welcome/welcome.page.scss`, `src/app/pages/welcome/welcome.page.spec.ts`
- [x] A4: Size the filter panel to its content — the two declarations in `.filter-panel`; add the spec case (four chips: short panel; overflow: panel height equals the table area's) — `src/app/shared/list-shell/list-shell.component.scss`, `src/app/shared/list-shell/list-shell.component.spec.ts`
- [x] A5: Narrow the simulator page to its content — `.sim` width; add the spec case — `src/app/pages/frontdesk/simulator/simulator.page.scss`, `src/app/pages/frontdesk/simulator/simulator.page.spec.ts`
- [x] A6: Put the two menu-import cards side by side on a desktop — grid rule, queue panel minimum height, upload label alignment — `src/app/pages/recipe-book/components/menu-import/menu-import.component.scss`
- [x] A7: Write the style test and classify it — `scripts/test/style-989.test.mjs` as in Done-when; add its entry as project/stay beside the `style-973` entry — `scripts/test/style-989.test.mjs`, `docs/workflow-kit/manifest.json`
- [ ] A8: Look once at the equipment list at 360 px (long name, end of the list) and at `/report` at 1440 px; write in Execution Notes whether anything faint or pink is left and how the report tiles look — no file

### Plan 994 — The venue form, the two import pages and the menu-library sort row keep tidy controls: a labelled status chip, one header, buttons that stack evenly, one template button, close hint lines, a sort button beside its select (`plans/994-venue-form-imports-and-sort-row-tidy-controls.plan.md`)
- [x] A1: Add the key `venue_status` and wrap the venue form's active chip in a labelled `app-form-field` — `public/assets/data/dictionary.json`, `src/app/pages/venues/components/venue-form/venue-form.component.html`
- [x] A2: Give the venue form the house header with back (hidden when embedded in the dashboard) and drop `.form-header` — `src/app/pages/venues/components/venue-form/venue-form.component.html`, `src/app/pages/venues/components/venue-form/venue-form.component.ts`, `src/app/pages/venues/components/venue-form/venue-form.component.scss`
- [x] A3: Remove the venues page nav — `src/app/pages/venues/venues.page.html`, `src/app/pages/venues/venues.page.ts`, `src/app/pages/venues/venues.page.scss`
- [x] A4: Cover A1–A3 with specs — venue-form (label of the status field, one `h1`, one `.ph-back` and its click, no back when embedded) and venues page (outlet, no nav; the spec provides `provideRouter([])` and renders `VenuesPage`) — `src/app/pages/venues/components/venue-form/venue-form.component.spec.ts`, `src/app/pages/venues/venues.page.spec.ts`
- [x] A5: File import — class `file-import__actions` on the action cluster, the phone stack rule, the empty state's template button removed; specs (equal button widths at 20 rem, one row at 60 rem, one template button in the component) — `src/app/pages/inventory/components/file-import/file-import.component.html`, `src/app/pages/inventory/components/file-import/file-import.component.scss`, `src/app/pages/inventory/components/file-import/file-import.component.spec.ts`
- [x] A6: Product import — wrap the two hints in `.import-hints`, zero the hint margin; spec (margins `0px`, gap at most 8 px) — `src/app/pages/inventory/components/product-import/product-import.component.html`, `src/app/pages/inventory/components/product-import/product-import.component.scss`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [x] A7: Menu library — put the sort select and the direction button in one `.c-cluster` row, button `c-btn-ghost` with `data-testid="menu-sort-order"`; spec (same row, readable size) — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [ ] A8: Look once at the dashboard's embedded venue form (`/dashboard`, add venue) and write in Execution Notes one line: title shown, no back arrow, cancel closes — no file

### Open after run run-1004 (plans 1004 + 1005, merged in #813, ae2f93ec, 2026-12-24; 7 cards done)
- [ ] Style QA follow-up drafts (report in the #813 description): day-schedule phone toolbar has 3 action buttons (P2-fac247ab); day-schedule title gutter / edge (V6-c837f6f2, V3-5182a4d1); scroll-rail 1px sliver also at day-schedule 1024 px (L6-db28c0ea, same as the #811 group)

### Open after run style-fixes-1 (merged in #811, 1ac52137, 2026-12-24)
- [ ] Card 18 [human] (plan 992): /recipe-book at tablet width — the top bar's page-name row ends on a whole pill or none, also after pressing its round arrow
- [ ] Cards 31–32 [human] (plan 996): in C:\coding projects\Cursor\foodVibe1.0 run `node scripts/qa/styleqa-seed-modules.mjs --target=local`, then with `--write`, then again (expect "already on"); then /menu-design/new opens for the QA user
- [ ] Cards 37–40 [human] (plans 995, 997), API stopped: /daily-prep delete says "שגיאה בעת המחיקה"; /platform AI-usage row says "לא הצלחנו לטעון את הנתונים…"; guest request page cancel dialog buttons "ביטול" / "ביטול הבקשה" and failed cancel says "הביטול לא הצליח — נסו שוב"
- [ ] Grade the run's exception list (27 items, 15 shown): `node scripts/decision-log.mjs grade --list .claude/orchestrator-runs/style-fixes-1/exception-list.json --run style-fixes-1 --no-reply --dir ../foodVibe1.0-orch-merge-style-fixes-1` unless the Human replies first; log the card replies with `decision-log.mjs cards`
- [ ] Style QA follow-up drafts (report in the #811 description): scroll rail 1px sliver (32 pages, L6), app-counter tap targets (P1), rating stars tap size, column-carousel header tap targets, menu-intelligence 32 new findings
- [ ] Sync kit v3.14.0 (released 2026-12-24) in ../foodVibe1.0-kitsync, merge the sync PR on the Human's `merge #N`
- [ ] Kit: `next-plan-number.mjs` ignores 4-digit plan numbers (suggested 1000 when 1000–1003 existed); run-panel discovery lesson already sent to the kit brain
- [ ] Inbox: the conversation list scrolls with the page, not inside its own area (seen by run D4/D6, older than plan 1001)
- [ ] Stop wt-1's servers (served orch/style-fixes-1) and remove ../foodVibe1.0-orch-merge-style-fixes-1 once the grade above is done

### Plan 1010 — Claude stands in for the model while the operator assistant is developed
- [ ] A1: Let a developer set the model's address and how long the assistant waits
- [ ] A2: Turn a Gemini request into one prompt and a Claude answer back into a Gemini answer
- [ ] A3: Remember answers so a repeat costs nothing
- [ ] A4: Run the stand-in server and ask the local Claude program
- [ ] A5: Write the how-to and the script names
- [ ] A6: Prove the pieces with no server and no Claude
- [ ] A7: Prove the real route through the stand-in
- [ ] A8: Record the new pieces

### Plan 1011 — The assistant works from one action policy and one entity registry, proposes any change as JSON (lists, numbers, nested rows), trashes and restores, and runs a plan of up to 20 steps
- [ ] A1: Write down what the assistant may do, and teach the server what each item looks like
- [ ] A2: Widen the shapes to JSON
- [ ] A3: Make the read tools generic
- [ ] A4: Make the propose tools generic
- [ ] A5: Let the turn collect a plan and the prompt tell the truth
- [ ] A6: Write after the confirm, step by step
- [ ] A7: Keep the widget building
- [ ] A8: Prove it
- [ ] A9: Record the new pieces

### Plan 1012 — Every assistant action is logged with what it changed, and the member can undo the last one
- [ ] A1: Define the log row and register the collection
- [ ] A2: Write the log service
- [ ] A3: Log what the confirm step does
- [ ] A4: Clean up with the business and the client
- [ ] A5: Teach the assistant to take a step back
- [ ] A6: Let the turn and the prompt know the two tools
- [ ] A7: Put the item back after the confirm
- [ ] A8: Prove it
- [ ] A9: Record the new pieces

### Plan 1013 — The assistant picks a skill first, works with only that skill's tools, and turns Hebrew words into the app's keys
- [ ] A1: Define the shapes of a skill and of the new tools
- [ ] A2: Write the resolvers as plain functions
- [ ] A3: Write the skill loader
- [ ] A4: Write the skill tools
- [ ] A5: Teach the prompt about skills
- [ ] A6: Make the turn two-stage and log the version
- [ ] A7: Write the suppliers and clients skills
- [ ] A8: Write the products and waste skills
- [ ] A9: Write the events-intake and reads skills
- [ ] A10: Prove it
- [ ] A11: Record the new pieces

### Plan 1014 — The assistant's card shows a plan of steps in words, reports each step, and can undo the last one
- [ ] A1: Add the display fields and the shared tables to the schema
- [ ] A2: Let the server name what a card links to
- [ ] A3: Mark the spending-cap answer
- [ ] A4: Write the card's formatting as pure functions
- [ ] A5: Add the words
- [ ] A6: Make the service hold a plan, its result and the undo
- [ ] A7: Draw the plan and the result in the widget
- [ ] A8: Prove the server half
- [ ] A9: Prove the card in a real browser with stubbed answers
- [ ] A10: Record the changes

### Plan 1015 — Scenario evals: Hebrew requests played against the real assistant, checked by what it did
- [ ] A1: Declare the YAML reader and the two command names
- [ ] A2: Define the eval file and read it
- [ ] A3: Check what happened against what was expected
- [ ] A4: Put the model behind one recording door and keep recorded answers
- [ ] A5: Run a phrasing against the real app
- [ ] A6: Add the command
- [ ] A7: Write the fixture and the six first eval files
- [ ] A8: Prove the format, the checks, the door and the recorded answers
- [ ] A9: Prove the replay with the real app
- [ ] A10: Write the how-to and record the new pieces

### Plan 1016 — One page per process, and a check that no action the assistant may do is missing its skill or its page
- [ ] A1: Split the catalog into pages with a throwaway script
- [ ] A2: Check that nothing was lost
- [ ] A3: Turn the catalog into a pointer
- [ ] A4: Write the check script
- [ ] A5: Write the pending list and link the skills
- [ ] A6: Wire the npm script
- [ ] A7: Prove the check with temporary trees
- [ ] A8: Record the new files

### Plan 1017 — The assistant sends an order, a quote, a request answer or a WhatsApp reply only after the member confirms its exact text, the three "never" rows cannot be switched on
- [ ] A1: Follow the owner's list and make the three never rows unswitchable
- [ ] A2: Let an order and a quote show their e-mail before it is sent
- [ ] A3: Describe the four sends once
- [ ] A4: Give the model the tool that prepares a send
- [ ] A5: Send only after the confirm and never offer an undo
- [ ] A6: Write the sends skill and link its process pages
- [ ] A7: Show the message on the card and say "sent"
- [ ] A8: Prove the sends
- [ ] A9: Record the new pieces and the owner's rule

### Plan 1018 — The member can attach a photo to the assistant chat, and the assistant reads it, fills what it can and asks once for the rest
- [ ] A1: Let a turn carry one photo
- [ ] A2: Teach the products skill to read a photo
- [ ] A3: Let the member attach a photo in the chat
- [ ] A4: Prove the photo
- [ ] A5: Record the new piece

### Plan 1019 — One neutral AI layer with a single key, and Gemini moved onto it
- [ ] A1: One place holds which AI provider is used, its key and its models
- [ ] A2: A neutral request and answer format replaces Google's shape, with a Google translator
- [ ] A3: The one AI caller works through the chosen adapter and keeps every limit it has
- [ ] A4: Every AI feature asks for what it needs in the neutral shape, with no Google words
- [ ] A5: Usage and cost are recorded from the neutral numbers, and an unpriced model shows cost as unknown
- [ ] A6: The evaluation scripts use the same key and caller as the app
- [ ] A7: Tests cover the settings, the translator and the boundary, and the old tests follow the new names
- [ ] A8: The written rules say any AI provider, and the settings are documented

### Plan 1020 — Claude works as an AI provider, and buttons it cannot serve are blurred with the reason
- [ ] A1: Claude can answer every text, picture, PDF and assistant request
- [ ] A2: The server says what the provider can do and refuses the rest clearly
- [ ] A3: The app knows what the provider can do
- [ ] A4: Buttons the provider cannot serve are blurred and say why
- [ ] A5: Tests and records

### Plan 1021 — An OpenAI-style provider is registered as a skeleton, ready to be filled in later
- [ ] A1: Register an OpenAI-style provider as a skeleton that refuses honestly
- [ ] A2: Test the skeleton and note it

### Plan 1022 — The assistant asks only what it must, keeps every answer, offers missing units on the card, and passes its Hebrew scenarios with Claude
- [ ] A1: Keep the assistant's reply in every eval report row
- [ ] A2: Let a case answer the assistant's one question
- [ ] A3: Make the skills propose as soon as they may
- [ ] A4: Stop bulk delete from walking around the never row
- [ ] A5: Fix the eval cases that were too strict
- [ ] A6: Give each type the defaults its own form gives, so only real musts are asked
- [ ] A7: Teach the skills to keep answers and act on "yes"
- [ ] A8: Offer a missing unit or category as a step on the same card
- [ ] A9: Send menu, invoice and price-list photos to their import page
- [ ] A10: Add the Human's transcript and many more phrasings as eval cases
- [ ] A11: Record the evidence

### Plan 1023 — The scenario tests keep the assistant reply, answer its one question and accept every valid answer
- [ ] A1: Keep the assistant's reply in every scenario report row so a failure shows what it said
- [ ] A2: Let a test case answer the assistant's one question with a second message
- [ ] A3: Write the test strength rule down and keep every case at least as strict as before
- [ ] A4: Fix the cases that refused valid answers
- [ ] A5: Record the result in the program notes

### Plan 1024 — The assistant asks only what an item cannot be saved without, keeps every answer and refuses mass deletes
- [ ] B1: Give each type the defaults its own form gives so only real musts are asked
- [ ] B2: Teach the skills and the prompt to keep answers, act on yes and propose as soon as they may
- [ ] B3: Stop mass deletes from walking around the never row
- [ ] B4: Keep the existing tests and recorded answers passing without weakening them

### Plan 1025 — A missing unit joins the product on one card, menu photos get a link, and many more phrasings are tested
- [ ] C1: Put a missing unit or category on the same card before the product
- [ ] C2: Send menu, invoice and price-list photos to their import page with a link button
- [ ] C3: Turn the Human's conversation into scenario tests
- [ ] C4: Add at least ten new phrasings per skill so wording changes are caught
- [ ] C5: Record the evidence
