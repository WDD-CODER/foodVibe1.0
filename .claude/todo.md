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

### Plan 902 — List rows: a hover you can see, one colour for an unfinished row, names on two lines (`plans/design/902-list-row-hover-one-colour-two-line-names.plan.md`)
- [ ] A1: Give list rows a hover colour you can actually see and paint every cell with it — new hover token, the shared hover rule and the carousel cell — src/styles.scss, src/app/shared/column-carousel/**
- [ ] A2: Make an unfinished product row one even colour and drop the duplicate per-cell rule — one tint rule for all cells, hover a little darker — src/styles.scss, src/app/pages/inventory/components/inventory-product-list/inventory-product-list.component.scss
- [ ] A3: Let a long name wrap to two smaller lines instead of being cut, in the same row height — name cell in the list frame and the products list — src/app/shared/list-shell/**, src/app/pages/inventory/components/inventory-product-list/**
- [ ] A4: Prove hover, tint and two-line names with a screen test — 902-1 — e2e/ui/902-1.spec.ts

### Plan 903 — Products list: row actions always there, and edit in place on a computer (`plans/design/903-products-list-row-actions-and-inline-edit.plan.md`)
- [ ] B1: Find why the remove button is missing right after a reload and fix it at the cause — session user role, permission check — src/app/core/services/user.service.ts, src/app/core/services/permission.service.ts
- [ ] B2: Show edit and remove on every product row, remove disabled with a reason when not allowed — inventory-product-list template and spec — src/app/pages/inventory/components/inventory-product-list/**
- [ ] B3: Stop the row menu from opening empty on phones — hide the trigger when nothing is projected — src/app/shared/row-actions-menu/**
- [ ] B4: Open the quick edit in place from the pencil on a computer, keep row click for the full form — reuse the quick-edit panel — src/app/pages/inventory/components/inventory-product-list/**, src/app/shared/quick-edit-product-panel/**
- [ ] B5: Prove actions, inline edit and the phone menu with a screen test — 903-1 — e2e/ui/903-1.spec.ts

### Plan 904 — Product form: price history opens in a popup over the form (`plans/design/904-product-price-history-in-a-popup.plan.md`)
- [ ] C1: Let the price history show without its page frame when it sits in a popup — product id input and embedded mode — src/app/pages/inventory/components/price-history/**
- [ ] C2: Open the price history in a popup from the product form instead of leaving the page — supplier-prices button and modal shell — src/app/pages/inventory/components/product-form/supplier-prices/**
- [ ] C3: Prove the popup with a screen test — 904-1 — e2e/ui/904-1.spec.ts

### Plan 905 — Recipe builder: open a sub-recipe from its row and come back to the recipe (`plans/905-recipe-builder-open-sub-recipe-and-return.plan.md`)
- [ ] D1: Make the pencil on a preparation row open that preparation's builder and keep the dish's work — row action, builder page, return-to draft — src/app/pages/recipe-builder/**
- [ ] D2: Bring the chef back to the dish with its work restored after the sub-recipe — back and save paths — src/app/pages/recipe-builder/**, src/app/core/services/return-to.service.ts
- [ ] D3: Ask once, naming every changed recipe, when the chef leaves the chain for another page — guard and question — src/app/core/guards/pending-changes.guard.ts, src/app/core/utils/unsaved-changes.ts
- [ ] D4: Prove the round trip and the one question with a screen test — 905-1 — e2e/ui/905-1.spec.ts

### Plan 906 — Event pricing: staff fields fold behind an add-staff button, compact and labelled (`plans/design/906-event-pricing-staff-behind-add-staff.plan.md`)
- [ ] E1: Fold the staff fields behind an add-staff button and show the labour total while closed — toggle like the targets chip — src/app/pages/menu-intelligence/components/pricing-meter/**
- [ ] E2: Make each staff line compact with a small label over every box — role, amount, hours, price — src/app/pages/menu-intelligence/components/pricing-meter/**
- [ ] E3: Prove the fold and the labels with a screen test — 906-1 — e2e/ui/906-1.spec.ts

### Plan 907 — Platform page on the shared list frame, and menu import match chips spaced as asked (`plans/design/907-platform-list-frame-and-menu-import-chips.plan.md`)
- [ ] F1: Move the platform business list onto the shared list frame and its folding columns — list-shell slots and fall columns — src/app/pages/platform-dashboard/**
- [ ] F2: Space the menu import match chips the way the Human set them — scoped rule on the matches group — src/app/pages/recipe-book/components/menu-import/**
- [ ] F3: Prove the platform list frame with a screen test — 907-1 — e2e/ui/907-1.spec.ts

### Plan 908 — Pre-check fixes: by-supplier amounts, list reload loader, par levels lost on reload (`plans/908-precheck-fixes-supplier-split-loader-par.plan.md`)
- [ ] G1: Read a preparation's yield conversions correctly and flag an impossible one — toYield and its spec — src/app/core/engine/units.ts, src/app/core/engine/units.spec.ts
- [ ] G2: Open every preparation it can, say why when it cannot, and merge repeated products — export rows and supplier split — src/app/core/services/recipe-export.service.ts, src/app/core/utils/recipe-supplier-split.util.ts
- [ ] G3: Keep the products list title and filters on a slow reload — ownLoader on the route; 896-1 passes — src/app/app.routes.ts, e2e/ui/896-1.spec.ts
- [ ] G4: Stop par levels from vanishing after a reload — normalizeProduct keeps par — src/app/core/services/product-data.service.ts
- [ ] G5: Make par easy to set for every day and stop the "060" box — default all days, empty box — src/app/pages/inventory/components/par-levels/**
- [ ] G6: Prove par survives a reload and shows on reorder with a screen test — 908-1 — e2e/ui/908-1.spec.ts

### Plan 909 — Demo data that stays fresh, an AI allowance reset for demo businesses, and the failing UI specs fixed (`plans/909-demo-data-refresh-and-ui-spec-fixes.plan.md`)
- [ ] H1: Re-date the demo counts and stock movements on every seed run so the variance card works any day — demo ids — server/scripts/lib/demo-pilot-data.js, server/scripts/seed-pilot-demo.js, server/test/seed-pilot-demo.test.js
- [ ] H2: Ensure the sack unit, two priced suppliers and the changed-cost dish even on an older demo database — patches that update — server/scripts/lib/demo-pilot-data.js, server/test/seed-pilot-demo.test.js
- [ ] H3: Leave the QA business without role rates and ensure the public request page — seed QA and pilot profiles — server/scripts/seed-qa-business.js, server/scripts/lib/demo-data.js, server/test/seed-qa-business.test.js
- [ ] H4: Reset the monthly AI usage of the demo businesses when seeding — local database only — server/scripts/seed-pilot-demo.js, server/scripts/seed-qa-business.js
- [ ] H5: Fix the five failing pilot UI specs and the app spots they find — 887-1, 888-1, 889-1, 892-1, 897-1 — e2e/ui/887-1.spec.ts, e2e/ui/888-1.spec.ts, e2e/ui/889-1.spec.ts, e2e/ui/892-1.spec.ts, e2e/ui/897-1.spec.ts

### Plan 910 — Live updates reach a second signed-in user of the same business (`plans/910-live-updates-reach-a-second-user.plan.md`)
- [ ] I1: Find where an owner's change is lost on its way to a staff user's open list — reproduce, log, write the cause — src/app/core/services/live.service.ts, server/routes/live.js
- [ ] I2: Fix it at the cause and cover it with a spec — client or server — src/app/core/services/live.service.ts, server/services/live-bus.js, server/test/live.test.js

### Plan 911 — Server: update the MongoDB driver past the critical advisory (`plans/911-server-mongodb-driver-critical-advisory.plan.md`)
- [ ] J1: Update the database driver past the critical advisory — mongoose release or a pnpm override — server/package.json, pnpm-lock.yaml
- [ ] J2: Fix whatever the driver update breaks and keep every server test green — server tests — server/db.js, server/test/**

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
