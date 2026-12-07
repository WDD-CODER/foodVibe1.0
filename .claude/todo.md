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

### Plan 789 — Email sending and password reset (server)

- [ ] A1: One mail service so every email the product sends goes through the same code
- [ ] A2: Tell a real email address from the placeholder given to staff
- [ ] A3: One place that ends a user's sessions
- [ ] A4: Store a hashed, expiring, single-use reset token on the user
- [ ] A5: Let a user ask for a reset link without revealing whether the email exists, and set the new password from it
- [ ] A6: Let the owner set a new password for a staff member, and the platform admin send an owner a reset link
- [ ] A7: Tell the Human which settings to add and keep the folder map true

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

### Plan 806 — Orders go to the few suppliers a kitchen actually uses, not the cheapest per product

- [ ] A1: Hold a short design round with Dandan and rewrite this plan with its real sub-tasks

### Plan 821 — Style wave two: one font scale and real tap targets in the top bar, add button and scroll rail, readable contrast, and a fresh screenshot review

- [x] A1: Put the top bar, the scroll rail and the add button on the shared font scale
- [x] A2: Give every small control a tap area of at least 24 by 24
- [x] A3: Make light and muted text readable on its background
- [ ] A4: Re-measure and lower the debt baseline

### Plan 827 — Unit correctness + data quality screen

- [ ] A1: Add one shared check for "is this unit known"
- [ ] A2: Stop recipe cost counting an unknown unit as 1
- [ ] A3: Show "unit not recognised" in the partial-cost badge
- [ ] A4: Build the data-quality report as one pure function
- [ ] A5: Add the data-quality screen
- [ ] A6: Route and entry point
- [ ] A7: Add Hebrew texts and map entries
- [ ] A8: Write the UI spec

### Plan 833 — Event time and events calendar

- [ ] A1: An event can store a start time and a serve time
- [ ] A2: The editor shows the two times next to the date
- [ ] A3: The calendar's date logic lives in one tested helper
- [ ] A4: A page shows the month or week of events
- [ ] A5: The calendar has a route and a tab chip
- [ ] A6: Hebrew strings and the folder map
- [ ] A7: Two browser checks

### Plan 829 — Client price quote: document, share link, PDF, email

- [ ] A1: One stored shape for a quote so the server can check what the browser sends
- [ ] A2: A server-only collection with the right indexes and cleanup
- [ ] A3: One service that checks a quote, numbers it and draws the document
- [ ] A4: The chef's routes: create a version, list versions, send, mark sent, withdraw
- [ ] A5: The client's page and PDF, public and safe
- [ ] A6: A browser service for the quote calls
- [ ] A7: The quote card on the event page
- [ ] A8: Mount the card, add the words, record the pieces
- [ ] A9: Two short browser checks

### Plan 830 — Event profit with role-rate labour cost

- [ ] A1: The shared shapes know labour lines, role rates and the new actual number
- [ ] A2: The profit engine counts labour
- [ ] A3: The closing result counts planned and actual labour
- [ ] A4: The server counts labour the same way and treats it as money
- [ ] A5: The owner keeps role rates in the business settings
- [ ] A6: The chef adds role lines to an event and sees the profit move
- [ ] A7: The closing dialog shows planned and actual labour
- [ ] A8: All new texts are in the dictionary and the three UI specs pass

### Plan 831 — Ad-hoc purchases and receipts on an event

- [ ] A1: An event's closing can store additional purchases
- [ ] A2: The server treats a purchase change as a money change
- [ ] A3: The dashboard and the report count purchases as costs
- [ ] A4: The server test proves the rules
- [ ] A5: The closing figures include purchases
- [ ] A6: The dialog lists and edits purchases
- [ ] A7: The dialog shows the purchases section
- [ ] A8: Dialog tests
- [ ] A9: One browser check

### Plan 832 — Event duplication that starts clean, and menu templates

- [ ] A1: Store event templates in their own collection
- [ ] A2: Prove the template store is safe on the server
- [ ] A3: Write the one copy rule as pure functions
- [ ] A4: Add the client model and data service for templates
- [ ] A5: Make duplicate use the clean copy
- [ ] A6: Build the one popup for duplicate, save-as-template and from-template
- [ ] A7: Wire the events list
- [ ] A8: Add the keys, the icon, the maps and the registry rows
- [ ] A9: Write the two UI specs against the seeded QA account

### Plan 828 — Event price with VAT, and a marker when the saved prices are out of date

- [ ] A1: Make the pricing engine count VAT
- [ ] A2: Let the saved event carry the gross income
- [ ] A3: Fix specs that read the old revenue
- [ ] A4: Show VAT in the price bar
- [ ] A5: Mark out-of-date figures on the menu library list
- [ ] A6: Add the Hebrew texts
- [ ] A7: Write the UI spec

### Plan 834 — Restaurant menu food-cost target, and a suggested price when an ingredient rises

- [ ] A1: Give the dish cost service the target, the flag and the suggested price
- [ ] A2: Flag over-target dishes on the restaurant menu
- [ ] A3: Show the suggested price under the impact list
- [ ] A4: Fill the suggestions when the import is saved
- [ ] A5: Add the Hebrew texts

### Plan 835 — Event payments and open balance

- [ ] A1: Let an event store its payments
- [ ] A2: Prove the server side
- [ ] A3: Write the balance rule once as pure functions
- [ ] A4: Make duplicating an event leave payments behind
- [ ] A5: Build the payments panel
- [ ] A6: Open the panel from the stage bar
- [ ] A7: Offer the received money at closing
- [ ] A8: Show the balance on the events list
- [ ] A9: Add the keys and the registry rows
- [ ] A10: Write the UI spec against the seeded QA account

### Plan 836 — Shopping list for self-shopping: by aisle, tick as you go, add your own items

- [ ] A1: Let an event hold shopping ticks and manual items
- [ ] A2: Add the server door for shopping changes
- [ ] A3: Add the client call
- [ ] A4: Build the shopping rows in one pure function
- [ ] A5: Build the shopping sheet
- [ ] A6: Open the sheet from the supplier orders
- [ ] A7: Add the Hebrew texts
- [ ] A8: Register the new pieces
- [ ] A9: One browser check

### Plan 837 — Recipe fixes: no loops in the recipe builder, and the allergens in one line

- [ ] A1: Add a check that finds a loop between recipes
- [ ] A2: Refuse a looping pick in the ingredients table
- [ ] A3: Pass the edited recipe's id and guard the save
- [ ] A4: Let the allergen resolver work on a list of ingredient lines
- [ ] A5: Show the rolled-up allergens in the builder
- [ ] A6: Add the Hebrew texts and the map entry

### Plan 838 — Guests' dietary needs on an event: allergies, vegetarian, vegan, kosher

- [ ] A1: One stored shape for the guests' needs so server and browser agree
- [ ] A2: A route that saves the whole list
- [ ] A3: The route's tests
- [ ] A4: The browser call
- [ ] A5: The pure helpers
- [ ] A6: The card on the event page
- [ ] A7: Mount the card
- [ ] A8: Print the needs on the prep sheets
- [ ] A9: The words and one browser check

### Plan 839 — Clean up half-built features

- [ ] A1: Explain when an auto-tag is applied
- [ ] A2: Show the hint on the auto-tag heading
- [ ] A3: Say why the checklist is empty
- [ ] A4: Component tests
- [ ] A5: One browser check

### Plan 840 — Support and feedback channel

- [ ] A1: Define what a support report is, once for browser and server
- [ ] A2: Add the support routes on the server
- [ ] A3: Test the server side
- [ ] A4: Add the browser service for reports
- [ ] A5: Build the report dialog
- [ ] A6: Put the button in the top bar
- [ ] A7: Add the Hebrew texts
- [ ] A8: Write the one browser check
- [ ] A9: Update the maps and registries
- [ ] A10: Run the checks and record them

### Plan 841 — Setup from a menu photo: bulk recipe import with an approval queue

- [ ] A1: Define the menu-reading request and answer shapes
- [ ] A2: Add the menu-reading route
- [ ] A3: Register the route and the usage feature
- [ ] A4: Test the route against a faked model
- [ ] A5: Add the client call
- [ ] A6: Build the pure import helpers with specs
- [ ] A7: Build the import page
- [ ] A8: Add the route and the entry button
- [ ] A9: Add the Hebrew texts, the folder maps and the registry lines

### Plan 842 — The owner's usage report: what the business did in a period, so it can see it really uses the app

- [ ] A1: Add the usage numbers of one business for a period
- [ ] A2: Let the owner read the report and nobody else
- [ ] A3: Test the report against a real test database
- [ ] A4: Give the page a small service that reads the report for a period and keeps loading and error state
- [ ] A5: Build the «שימוש» tab with period buttons, the numbers, the monthly list, the empty and error states and the CSV download
- [ ] A6: Add the tab to Settings, owner only
- [ ] A7: Add the Hebrew words and the maps
- [ ] A8: Write the short browser check and run every check

### Plan 843 — Packaging and price per supplier (and a carton price never overwrites a per-kg price)

- [ ] A1: Let each supplier offer carry its pack and code
- [ ] A2: Stop a carton price overwriting a per-kg price on import
- [ ] A3: Add the pack maths to the supplier price helpers
- [ ] A4: Show the pack fields under each supplier price
- [ ] A5: Keep the packs on the product form
- [ ] A6: Round supplier orders to whole packs
- [ ] A7: Tell the owner a held import row will not be saved
- [ ] A8: Add the texts and the UI spec

### Plan 845 — Supplier orders are saved: a draft, a sent mark, and a warning when the menu changed after sending

- [ ] A1: Add the saved order as a new kind of record the server validates
- [ ] A2: Index orders by supplier and event so reopening the dialog is one cheap read
- [ ] A3: Test the new record against a real test database
- [ ] A4: Give the client the order type and a small service that lists, creates and updates orders
- [ ] A5: Write the pure order logic and its tests
- [ ] A6: Show status and "changed since sent" on each supplier card, and save on send
- [ ] A7: Add the new on-screen texts

### Plan 846 — Goods receiving against an order: what arrived, what was short, what is owed

- [ ] A1: Define what a receipt is and how a line's outcome is worked out
- [ ] A2: Mark the receipt's prices as money, register the collection and index it
- [ ] A3: Build the receiving router
- [ ] A4: Test the server door
- [ ] A5: Add the browser's client
- [ ] A6: Build the receiving page
- [ ] A7: Open the page from the supplier card
- [ ] A8: Add the Hebrew texts
- [ ] A9: Register the new pieces
- [ ] A10: One browser check

### Plan 847 — Supplier terms in ordering: minimum order, next delivery day and "order by" date

- [ ] A1: Compute a supplier's delivery and order-by dates in one pure file
- [ ] A2: Check a card against the supplier's minimum
- [ ] A3: Test the date and minimum rules
- [ ] A4: Show the terms on each supplier card
- [ ] A5: Draw the hints
- [ ] A6: Test the sheet
- [ ] A7: Add the Hebrew texts
- [ ] A8: Register the new util
- [ ] A9: One browser check

### Plan 848 — Live prep sheets: save the sheet, tick it off with who and when, see the day across events

- [ ] A1: Define the saved prep sheet and register its collection
- [ ] A2: Let members save, read, tick and delete sheets
- [ ] A3: Test the routes against a real test database
- [ ] A4: Give the app a small client for the sheets
- [ ] A5: Add «שמירה כדף הכנה חי» / «עדכון הדף החי» to the prep-sheets window
- [ ] A6: Build the day page
- [ ] A7: Put the page on the map
- [ ] A8: Add the Hebrew words and the maps
- [ ] A9: Write the short browser check and run every check

### Plan 849 — Import an existing customer's data from their files

- [ ] A1: Let the server add many suppliers and clients from one request, safely
- [ ] A2: Prove the server rules with tests so a bad import can never touch another business
- [ ] A3: Teach the app to read a customer's CSV or Excel file and to guess what each column means
- [ ] A4: Give the screen a small service for the two new routes
- [ ] A5: Build the import-from-file screen with the three steps (file, columns, check before saving) and the export buttons
- [ ] A6: Add the screen to the app and a way in from the inventory list
- [ ] A7: Add the Hebrew texts and the folder maps
- [ ] A8: Write the one UI check

### Plan 850 — Merge events into one purchase and prep

- [ ] A1: Let the app store a production unit
- [ ] A2: Prove the server accepts it
- [ ] A3: Write the merging once as pure functions
- [ ] A4: Add the data service
- [ ] A5: Build the page's form and list
- [ ] A6: Build the unit view
- [ ] A7: Test the page
- [ ] A8: Wire the routes and the entry point
- [ ] A9: Add the keys, the maps and the registry rows
- [ ] A10: Write the UI spec against the seeded QA account

### Plan 851 — Event timeline and day schedule

- [ ] A1: An event can store a day timeline
- [ ] A2: The timeline logic lives in one tested helper
- [ ] A3: The editor has a card for the day schedule
- [ ] A4: The editor saves the timeline with the event
- [ ] A5: A page shows one day's schedule
- [ ] A6: The day page has a route and a tab chip
- [ ] A7: Hebrew strings, folder map and registries
- [ ] A8: Two browser checks

### Plan 852 — Staff assignment per event: who works the event, and when to show up

- [ ] A1: The shared shapes know a crew list and treat it as an owner-only field
- [ ] A2: The crew maths and the schedule text live in one tested helper
- [ ] A3: The editor's money form carries the crew
- [ ] A4: The crew panel lets the owner add, edit and remove people
- [ ] A5: The panel shows planned versus assigned and feeds the labour lines
- [ ] A6: The panel sends each person their schedule
- [ ] A7: The editor shows the panel to the owner only
- [ ] A8: The server test, dictionary keys and the UI spec

### Plan 853 — Serving equipment from the menu, and returns

- [ ] A1: The loading list counts equipment named by the menu's dishes
- [ ] A2: The pure rules are tested
- [ ] A3: One stored shape for returns
- [ ] A4: A route that saves one row's return
- [ ] A5: The route's tests
- [ ] A6: The browser call
- [ ] A7: The sheet reads the menu and shows the rent block
- [ ] A8: The return view
- [ ] A9: The words and one browser check

### Plan 854 — Take the stock you already have off the order

- [ ] A1: Work out the stock offset in one pure function
- [ ] A2: Keep zero lines out of the supplier message
- [ ] A3: Load the stock and adjust the sheet's cards
- [ ] A4: Show the numbers and the switches on the sheet
- [ ] A5: Use the same offset in the merged list and the saved order
- [ ] A6: Add the Hebrew texts
- [ ] A7: Register the new util
- [ ] A8: One browser check

### Plan 844 — Price update from an invoice: VAT netting, invoice unit shown, and a trace for hand-typed prices

- [ ] A1: Add the VAT rule
- [ ] A2: Allow a hand-typed source in the history
- [ ] A3: Write history for hand-typed prices
- [ ] A4: Net VAT and show the invoice unit in the import preview
- [ ] A5: Add the texts, the server tests and the maps

### Plan 855 — Supplier email address, order cutoff time, and sending an order by email

- [ ] A1: Give a supplier an email and a last-order hour that the server checks
- [ ] A2: Let an order record that it went by email
- [ ] A3: Add the two fields to the supplier form
- [ ] A4: Let the mail service set a reply address
- [ ] A5: Build the email-send endpoint
- [ ] A6: Test the endpoint and the reply-to against a real test database with the mail call stubbed
- [ ] A7: Give the client the send call
- [ ] A8: Add «שליחה במייל» to the order cards
- [ ] A9: Add the new on-screen texts

### Plan 856 — Price history of one product: read route and screen

- [ ] A1: Add the price-history read route
- [ ] A2: Test the route
- [ ] A3: Add the client address and the service
- [ ] A4: Build the screen
- [ ] A5: Route and entry point
- [ ] A6: Maps and registry
- [ ] A7: Write the UI spec

### Plan 857 — Price above the agreed price: an alert and a ready credit-request message to the supplier

- [ ] A1: Write the gap rule and the message text
- [ ] A2: Build the popup
- [ ] A3: Show the strip after an invoice is saved
- [ ] A4: Add the button to past receipts
- [ ] A5: Add the texts and register the new pieces

### Plan 858 — Par levels: how much must be on the shelf each day, what is missing, and how much to make (with batch size and shelf life)

- [ ] A1: Add the target and shelf-life fields to products and recipes
- [ ] A2: Prove the server keeps and guards the new fields
- [ ] A3: Write the par arithmetic as one tested helper
- [ ] A4: Build the targets page with weekday chips, two tabs and number boxes
- [ ] A5: Make the page reachable from the inventory chips
- [ ] A6: Record the new page in the maps and write the one screenshot test

### Plan 859 — Daily prep sheet by station: what to make today from the par levels

- [ ] A1: Define the daily sheet and register its collection
- [ ] A2: Let members create, read, fill in, tick and delete the day's sheet
- [ ] A3: Test the routes against a real test database
- [ ] A4: Give the app the pure pieces
- [ ] A5: Give the app a small client
- [ ] A6: Build the page
- [ ] A7: Put the page on the map
- [ ] A8: Add the Hebrew words and the maps
- [ ] A9: Write the short browser check and run every check

### Plan 860 — Reorder from the shelf: a supplier order suggested from par levels and the last stock count

- [ ] A0: Run the reality check
- [ ] A1: Let a saved order come from stock instead of an event
- [ ] A2: Test the widened order on a real test database
- [ ] A3: Let the client read the orders that are still on the way
- [ ] A4: Write the suggestion logic and its tests
- [ ] A5: Build the reorder screen
- [ ] A6: Test the screen
- [ ] A7: Make the screen reachable
- [ ] A8: Add the on-screen texts
- [ ] A9: One browser check

### Plan 861 — Stock ledger: stock goes up when goods are received

- [ ] A1: Define what a stock movement is
- [ ] A2: Register the collection and index it
- [ ] A3: Write the ledger module
- [ ] A4: Use the ledger in the stock router
- [ ] A5: Make receiving raise the stock
- [ ] A6: Test the ledger
- [ ] A7: Write down the decision and the folder map

### Plan 862 — Waste logging: a thirty-second form for what was thrown away, and where the loss comes from

- [ ] A1: Define what a waste entry is and what the form may send
- [ ] A2: Register the collection and index it
- [ ] A3: Build the waste router
- [ ] A4: Test the server door
- [ ] A5: Add the browser's client and the report maths
- [ ] A6: Build the page
- [ ] A7: Reach the page
- [ ] A8: Add the Hebrew texts
- [ ] A9: Register the new pieces
- [ ] A10: One browser check

### Plan 863 — Stock count by storage area: shelf order, area counts, a count rhythm with a reminder, and the count's value

- [ ] A1: Define what an area is and what a count now remembers
- [ ] A2: Register the collection and mark the count's value as money
- [ ] A3: Teach the stock router areas and value
- [ ] A4: Test the server door
- [ ] A5: Write the area rules as plain functions
- [ ] A6: Add the browser's client for areas
- [ ] A7: Build the areas dialog
- [ ] A8: Put areas on the count page
- [ ] A9: Add the Hebrew texts
- [ ] A10: Register the new pieces
- [ ] A11: One browser check

### Plan 865 — Accounting export: the scanned invoices as journal entries in a file the bookkeeper can load

- [ ] A1: Build the journal from saved invoices
- [ ] A2: Test the journal rules
- [ ] A3: Add the export dialog to the invoices page
- [ ] A4: Test the dialog and the one-page UI check
- [ ] A5: Add the texts, the format document and the maps

### Plan 866 — Delivery-platform commission (Wolt, 10bis) in the profit of a menu dish

- [ ] A1: Store the commission of each delivery platform in the business settings
- [ ] A2: Give the dish cost service the commission, the profit after it and the platform price
- [ ] A3: Let the owner type the commissions in the settings
- [ ] A4: Show the profit as sold on a platform on the restaurant menu
- [ ] A5: Add the Hebrew texts
- [ ] A6: Write the one UI check

### Plan 867 — Theoretical vs actual stock

- [ ] A1: Work out expected stock and the difference in one pure function
- [ ] A2: Let the client list final counts
- [ ] A3: Build the variance screen
- [ ] A4: Lay out the screen and its checks
- [ ] A5: Reach the screen
- [ ] A6: Add the Hebrew texts
- [ ] A7: Register the new files
- [ ] A8: One browser check

### Plan 868 — Close a month: lock the numbers, fill purchases from invoices, reopen with a reason

- [ ] A1: Let a month remember it was closed and why it was reopened
- [ ] A2: Add up a month's invoices on the server
- [ ] A3: Close, reopen and read invoice purchases on the server
- [ ] A4: Test the close, the reopen and the invoice sum
- [ ] A5: Call the new routes from the browser
- [ ] A6: Build the frozen dish costs for a close
- [ ] A7: Add the close bar with its history and reopen box
- [ ] A8: Wire the bar and the invoice button into the monthly page
- [ ] A9: Add the texts and the maps

### Plan 869 — Working on a weak connection: tick the prep sheet and keep a stock count without signal

- [ ] A1: Let a tick keep its real time
- [ ] A2: Build the small helper that keeps unsent work and the last read
- [ ] A3: Keep prep ticks and the last read when the signal is gone
- [ ] A4: Show what has not been sent on the prep page
- [ ] A5: Keep the stock count on the phone when saving fails for lack of signal
- [ ] A6: Add the Hebrew words and the maps
- [ ] A7: Write the short browser check and run every check

### Plan 864 — Daily sales and a POS file import

- [ ] A1: Define the stored daily sales record and register it as a server-only, owner-only type
- [ ] A2: Let the server save, list and total daily sales safely
- [ ] A3: Prove the server rules with tests so an import can never touch another business or a closed month
- [ ] A4: Teach the app to read a sales file's columns, dates and quantities and to total them per day and dish
- [ ] A5: Give the screens one small service for the new router and the aliases
- [ ] A6: Build the import screen with its four steps
- [ ] A7: Add the way in and the monthly feed on the sales page
- [ ] A8: Add the Hebrew texts and the folder maps

### Plan 870 — Clear sign-in and account messages: one message per case, with the next step

- [ ] A1: Write down every answer code the sign-in routes can give, in one shared list
- [ ] A2: Make the server say exactly why a sign-in failed, with tries left and the lock end time
- [ ] A3: Prove every sign-in case with server tests, and that no code is missing from the shared list
- [ ] A4: Build the one message factory the app uses for every account error
- [ ] A5: Pass the server's code and details through the account services instead of collapsing them
- [ ] A6: Show the right message and its button in the sign-in window
- [ ] A7: Tell people why they were signed out
- [ ] A8: Give old reset and invite links a clear next step
- [ ] A9: Add the Hebrew texts, the browser check and the inventory line

### Plan 871 — Run 1a card fixes: sign out a removed person within a minute, styled usage box, no "unlimited" tick, copy the invite link

- [ ] A1: Make the server refuse an access token from before a sign-out-everywhere or a removal, within 20 seconds at most
- [ ] A2: Prove the fast sign-out with server tests
- [ ] A3: Let an idle app learn within 30 seconds that its session ended
- [ ] A4: Put the monthly AI usage lines in a proper settings box
- [ ] A5: Drop the "unlimited" tick: an empty scans box means unlimited
- [ ] A6: Let the owner copy the invite link and tell them when no email went
- [ ] A7: Add the Hebrew texts and the inventory line

### Plan 872 — Live updates: a change anyone in a business makes shows at once for everyone in it

- [ ] A1: Build the server's live channel
- [ ] A2: Send a notice after every write the business's people share
- [ ] A3: Close a removed or signed-out person's channel at once
- [ ] A4: Prove the channel's rules with server tests
- [ ] A5: Keep one live connection per tab in the app and route its notices
- [ ] A6: Make every data list reload what changed
- [ ] A7: Record the decision and the inventory line

### Plan 873 — Account screens follow-up: one message for a wrong name or password, invite in a proper popup, styled reset and join pages

- [ ] A1: Make every failed sign-in look the same, with the same lock for unknown names
- [ ] A2: Prove the same-answer rule with server tests
- [ ] A3: Show one sign-in message for a wrong name or password
- [ ] A4: Open the invite and add-without-email forms as real popups
- [ ] A5: Give the reset and join pages the sign-in window's card
- [ ] A6: Add the Hebrew texts, the registry and the folder maps

### Plan 874 — Five screen breakpoints so every phone, tablet and large screen fits

- [ ] 874-1: Give the app five screen steps instead of three, in every place that holds them — new names and values, old narrow step removed — src/styles.scss, src/app/core/styles/_breakpoints.scss, src/app/core/utils/breakpoints.ts, src/app/core/utils/breakpoints.spec.ts, scripts/test/breakpoints-no-literals.test.mjs
- [ ] 874-2: Recheck every phone and tablet rule so 600–767px screens get the tablet layout correctly — walk all uses of the phone and tablet names — src/app/**/*.scss, src/app/**/*.ts
- [ ] 874-3: Make small phones (360–389px) fit with tighter spacing and no fixed widths that overflow — src/app/**/*.scss, src/styles.scss
- [ ] 874-4: Keep tablet pages in a narrow centred column and cap content width on large screens — shared page container token and shells — src/styles.scss, src/app/**/*.scss
- [ ] 874-5: Update the one-breakpoint-set default to the five-step rule — node scripts/product-defaults.mjs — _shared/product-defaults.md
- [ ] 874-6: Check the screens at real phone, tablet and large sizes — style QA widths and one e2e spec with screenshots — kit.config.json, e2e/ui/874-1.spec.ts

### Plan 875 — A reset must choose a new password; the quote link opens the quote on a local slot
- [ ] A1: Server — plain-password validation, same-password check before the token is used, new hash on the server; error code; tests in `server/test/password-reset.test.js` — server/utils/username.js, server/services/password-reset.js, server/routes/auth.js, shared/auth-error-codes.json, server/test/password-reset.test.js
- [ ] A2: Client — send the plain password; map `PASSWORD_SAME_AS_OLD`; the Hebrew key — src/app/core/services/password-reset.service.ts, src/app/core/services/password-reset.service.spec.ts, src/app/core/utils/auth-messages.util.ts, src/app/core/utils/auth-messages.util.spec.ts, public/assets/data/dictionary.json
- [ ] A3: Quote link — `quoteLinkGuard`, its spec and the `q/:token` route — src/app/core/guards/quote-link.guard.ts, src/app/core/guards/quote-link.guard.spec.ts, src/app/app.routes.ts
- [ ] A4: Maps — breadcrumbs for the guard and the moved helpers; component-families row for the guard; regenerate inventory with `node scripts/inventory.mjs` — server/breadcrumbs.md, src/app/core/guards/breadcrumbs.md, src/app/core/breadcrumbs.md, docs/brain/component-families.md, docs/brain/inventory.md

- [ ] 876-1: Build one demo-data set that covers every pilot page — invoices, months, menu dishes, sales, price history, orders, equipment, par, counts — server/scripts/lib/demo-pilot-data.js
- [ ] 876-2: Load that demo set into the QA account and turn on the modules its pages need — server/scripts/seed-qa-business.js, server/test/seed-qa-business.test.js
- [ ] 876-3: Create a demo owner and a demo staff user with their own demo business — passwords from env vars — server/scripts/seed-pilot-demo.js, server/test/seed-pilot-demo.test.js, package.json
- [ ] 876-4: Add a folder of different demo files to try on the import page — docs/demo-files/**, scripts/test/demo-files.test.mjs
- [ ] 876-5: Write down which demo item each card uses — docs/agent/ui-specs.md, server/breadcrumbs.md

- [ ] 877-1: Save every price change the import preview shows, and keep rows that need review out — import-file.util, product-import service, file-import page — src/app/core/utils/import-file.util.ts, src/app/core/services/product-import.service.ts
- [ ] 877-2: Make the downloaded price list re-import as unchanged — one row per product and supplier — src/app/core/utils/import-file.util.ts
- [ ] 877-3: Stop the live prep sheet saying the event changed right after it was saved — prep-sheets component, prep-day page, prep-sheet service — src/app/pages/menu-intelligence/components/prep-sheets/**, src/app/pages/prep-day/**
- [ ] 877-4: Let a product's edit page open from its own address — src/app/app.routes.ts, src/app/pages/inventory/**
- [ ] 877-5: Add the missing demo cases — an event with no equipment and an invoice without VAT — server/scripts/lib/demo-pilot-data.js
- [ ] 877-6: Make the equipment-return UI test click the right save button — e2e/ui/853-1.spec.ts

- [ ] 878-1: Let the owner add people to an event's crew again — one tooltip per control — src/app/pages/menu-intelligence/components/event-crew-panel/**
- [ ] 878-2: Show a readable error with retry when an event cannot load — src/app/pages/menu-intelligence/**
- [ ] 878-3: Make the order-by date come from the delivery the card shows — src/app/core/utils/supplier-schedule.util.ts
- [ ] 878-4: Say what was sent and what is needed now on a changed unit line, with rounded amounts — production unit page
- [ ] 878-5: Mark stock that was counted more than a week ago on the order sheet — supplier orders sheet
- [ ] 878-6: Explain the agreed price on the price-gap strip with a tooltip — price-gap strip
- [ ] 878-7: Make the daily prep sheet easy to tick on a phone — src/app/pages/daily-prep/**
- [ ] 878-8: Keep the prep sheets list readable without signal — prep-sheets page and service
- [ ] 878-9: Make every row of the downloaded price list re-import as unchanged — src/app/core/utils/import-file.util.ts
- [ ] 878-10: Show the portion-factor explanation on keyboard focus too — sales import page
