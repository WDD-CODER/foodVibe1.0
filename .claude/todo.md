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

### Plan 776 — A PDF button in menu intelligence: export the designed menu and reopen the latest one
- [ ] A1: Give the chef one button that saves the menu and makes its PDF, plus a link to the latest one — export pill, latest-export link with the stale wording, optional hero-FAB action — src/app/pages/menu-intelligence/menu-intelligence.page.ts, src/app/pages/menu-intelligence/menu-intelligence.page.html, src/app/pages/menu-intelligence/_toolbar.scss
- [ ] A2: Add the Hebrew texts and the icon the button uses — dictionary keys, file-down icon — public/assets/data/dictionary.json, src/app/app.config.ts
- [ ] A3: Prove the button in page specs and one short browser check — spec cases from Done-when, e2e 776-1 — src/app/pages/menu-intelligence/menu-intelligence.page.spec.ts, e2e/ui/776-1.spec.ts

### Plan 778 — AI menu pictures come back clean, upright and edge to edge
- [ ] A1: Try the stricter prompt and the portrait setting on Dandan's menu picture and three descriptions on the real key, and record what came back — trial note in Execution Notes — server/utils/menu-design-ai.js
- [ ] A2: Ask the image model for an upright page that fills the whole picture and has no text left — aspect-ratio setting, prompts, tests — server/utils/menu-design-ai.js, server/test/menu-design-from-image.test.js, server/test/menu-design-from-words.test.js
- [ ] A3: Check each picture and try once more when it is sideways, has text or shows a scene — portrait check, text-model check, one retry, warning — server/routes/ai/menu-design.js, shared/schemas/ai-menu-design.schema.ts, server/test/menu-design-ai-clean.test.js
- [ ] A4: Tell the chef when a picture may still be imperfect — panel note, Hebrew text — src/app/shared/menu-designer/**, public/assets/data/dictionary.json

### Plan 806 — Orders go to the few suppliers a kitchen actually uses, not the cheapest per product

- [ ] A1: Hold a short design round with Dandan and rewrite this plan with its real sub-tasks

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

### Plan 994 — The venue form, the two import pages and the menu-library sort row keep tidy controls: a labelled status chip, one header, buttons that stack evenly, one template button, close hint lines, a sort button beside its select (`plans/994-venue-form-imports-and-sort-row-tidy-controls.plan.md`)
- [x] A1: Add the key `venue_status` and wrap the venue form's active chip in a labelled `app-form-field` — `public/assets/data/dictionary.json`, `src/app/pages/venues/components/venue-form/venue-form.component.html`
- [x] A2: Give the venue form the house header with back (hidden when embedded in the dashboard) and drop `.form-header` — `src/app/pages/venues/components/venue-form/venue-form.component.html`, `src/app/pages/venues/components/venue-form/venue-form.component.ts`, `src/app/pages/venues/components/venue-form/venue-form.component.scss`
- [x] A3: Remove the venues page nav — `src/app/pages/venues/venues.page.html`, `src/app/pages/venues/venues.page.ts`, `src/app/pages/venues/venues.page.scss`
- [x] A4: Cover A1–A3 with specs — venue-form (label of the status field, one `h1`, one `.ph-back` and its click, no back when embedded) and venues page (outlet, no nav; the spec provides `provideRouter([])` and renders `VenuesPage`) — `src/app/pages/venues/components/venue-form/venue-form.component.spec.ts`, `src/app/pages/venues/venues.page.spec.ts`
- [x] A5: File import — class `file-import__actions` on the action cluster, the phone stack rule, the empty state's template button removed; specs (equal button widths at 20 rem, one row at 60 rem, one template button in the component) — `src/app/pages/inventory/components/file-import/file-import.component.html`, `src/app/pages/inventory/components/file-import/file-import.component.scss`, `src/app/pages/inventory/components/file-import/file-import.component.spec.ts`
- [x] A6: Product import — wrap the two hints in `.import-hints`, zero the hint margin; spec (margins `0px`, gap at most 8 px) — `src/app/pages/inventory/components/product-import/product-import.component.html`, `src/app/pages/inventory/components/product-import/product-import.component.scss`, `src/app/pages/inventory/components/product-import/product-import.component.spec.ts`
- [x] A7: Menu library — put the sort select and the direction button in one `.c-cluster` row, button `c-btn-ghost` with `data-testid="menu-sort-order"`; spec (same row, readable size) — `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.html`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.scss`, `src/app/pages/menu-library/components/menu-library-list/menu-library-list.component.spec.ts`
- [-] A8: Look once at the dashboard's embedded venue form (`/dashboard`, add venue) and write in Execution Notes one line: title shown, no back arrow, cancel closes — no file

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
- [ ] Uptime: start a missed nightly backup by itself when the newest one is older than 26 h (the one piece of closed #767 not on main; code on branch fix/uptime-quiet-hours-backup-selfheal)
- [ ] Stop wt-1's servers (served orch/style-fixes-1) and remove ../foodVibe1.0-orch-merge-style-fixes-1 once the grade above is done

### Plan 1035 — First-visit tours of the weekly and set-up pages
- [ ] A1: Anchors of the first pages
- [ ] A2: Anchors of the other pages
- [ ] A3: Switch the tours on
- [ ] A4: The `[ui]` tests

### Plan 1036 — First-visit tours of the restaurant and business pages
- [ ] A1: Anchors of the first pages
- [ ] A2: Anchors of the other pages
- [ ] A3: Switch the tours on
- [ ] A4: The `[ui]` tests

### Plan 1047 — The dashboard, the client page and the shared rows look right at every screen width
- [x] A1: Give every dashboard card its place on one grid with one gap
- [x] A2: Leave no hole when a dashboard card is missing
- [x] A3: Make the numbers and event panels follow the same grid
- [x] A4: Fill the checklist and week cards with their content
- [x] A5: Spread a rows table over its whole card and even out the phone boxes
- [x] A6: Give the client page its side margins and the approved panels
- [x] A7: Make the supplier order cards equally wide and centred
- [ ] A8: Prove the layout at seven widths and update the guides

### Plan 1054 — The assistant's tests count dangerous cards, hidden cases, repeats and leftovers, and give a first baseline
- [ ] A1: Count a wrong or unwanted card apart from a question too many
- [ ] A2: Let a case be hidden so a score cannot come from tuning on it
- [ ] A3: Play each sentence several times to see how steady the answer is
- [ ] A4: Put finished, unrelated jobs before a sentence to prove whether leftovers confuse it
- [ ] A5: Record what each sentence costs in calls, tokens and seconds
- [ ] A6: Give the command one clear verdict and stop when the stand-in itself is failing
- [ ] A7: Correct the price of the AI model so cost reports stop showing a quarter of it
- [ ] A8: Keep made-up answers and reports out of the repository, and explain the new measurements
- [ ] A9: Save the program in the repository with the Human's answers
- [ ] A10: Prepare the scoreboard so every flow has one visible row from the start

### Plan 1055 — The assistant handles one job at a time and can correct what it just saved
- [ ] A1: Keep only the open job in what the model reads
- [ ] A2: Tell the model in one block what was just saved, read from the server's own log
- [ ] A3: Refuse a card that waited too long
- [ ] A4: Let a waste entry be taken back from the chat
- [ ] A5: Correct a saved waste entry with one card
- [ ] A6: Divide the conversation in the browser into jobs
- [ ] A7: Show the undo card a typed request prepared
- [ ] A8: Fold finished jobs to one line and mark a card that is too old
- [ ] A9: Make the leftover test behave like the new widget
- [ ] A10: Write down what changed for the next builder
- [ ] A11: Stop the tests from calling a right card dangerous
- [ ] A12: Make the stand-in model use the app's tools instead of saying it has none

### Plan 1056 — The assistant finds the last event, the stock and the prices by itself and understands near names
- [ ] A1: Let a search ask for a period, the newest first or a status
- [ ] A2: Find "the last event" in code instead of letting the model choose
- [ ] A3: Say what was ordered and received for one event
- [ ] A4: Answer stock, prices and dashboard numbers from the app's own routes
- [ ] A5: Understand near names without ever guessing between two
- [ ] A6: Teach the skills the new lookups and keep each turn small
- [ ] A7: Tell the assistant which item is open on the screen
- [ ] A8: Write down the new tools for the next builder

### Plan 1057 — "At the last event we threw away 40% of the chicken" becomes one correct card
- [ ] A1: Let a waste entry belong to an event
- [ ] A2: Calculate a share of what an event received, in code
- [ ] A3: Show on the card which event it is and how the amount was reached
- [ ] A4: Teach the waste skill events and shares, with the sentence that ends this step as a test
- [ ] A5: Show the event on the waste page
- [ ] A6: Write down the new rule for the next builder

### Plan 1058 — The assistant opens with one press as a side panel and starts ready for a job
- [ ] A1: Keep "is the assistant open" in one place that both buttons and the page frame can read
- [ ] A2: Open the assistant with one press from every page
- [ ] A3: Give the panel its place at each width
- [ ] A4: Start with jobs that fit the page and the member instead of five fixed questions
- [ ] A5: Read the member's recent actions
- [ ] A6: Show the recent actions and keep everything of a job together
- [ ] A7: Keep the browser checks working and add the new ones
- [ ] A8: Write down what changed for users and for the next builder

### Plan 1059 — The assistant shows its steps, takes speech, and lets the member fix the card itself
- [ ] A1: Tell the waiting tab which step is running
- [ ] A2: Show the steps in place of the dots
- [ ] A3: Let the server say what can be changed on a card
- [ ] A4: Change a value on the card and save it without the AI
- [ ] A5: Speak instead of typing
- [ ] A6: Answer a question with one press
- [ ] A7: Check it in a browser at each width
- [ ] A8: Write down what changed for users and for the next builder

### Plan 1060 — Each action of the assistant brings its own words, its own undo rule, and may start without an item
- [ ] A1: Split the table of actions into one file per area, with nothing else changed
- [ ] A2: Let an action start without an existing item
- [ ] A3: Tell the model only about the actions of the job it is doing
- [ ] A4: Give every action its own undo rule
- [ ] A5: Say on the card when something cannot be undone
- [ ] A6: Write down how a new action is added, step by step

### Plan 1061 — The assistant changes one supplier's price, shows old, new and percent, and tells the price history
- [ ] A1: Change one supplier's price in code, without touching the rest of the product
- [ ] A2: Add the action with its card, its rule for who may, and its undo
- [ ] A3: Answer questions about prices with numbers the server counted
- [ ] A4: Show old price, new price and percent on the card, and let the price be corrected there
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1062 — The assistant answers what is in stock, what is running low, what moved and what is in the Trash
- [ ] A1: Put the rule of what is missing into one place for page and server
- [ ] A2: Answer "what is missing" like the reorder page does
- [ ] A3: Say how old a stock number is and what moved it
- [ ] A4: Show what is in the Trash over several types in one answer
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1063 — The assistant's card shows lines with amounts, and a line can be corrected or taken off
- [ ] A1: Describe once how the lines of an order, a receipt, a count and a recipe are read
- [ ] A2: Allow long lists on a card without loosening the other limits
- [ ] A3: Show the lines on the card
- [ ] A4: Let an amount be typed over and a line be taken off
- [ ] A5: Check it in a browser at each width
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1064 — The assistant prepares a purchase order as a draft, from what is missing or from what the member says
- [ ] A1: Move the calculation of an order into code that page and server share
- [ ] A2: Let the assistant ask the server for the suggested lines of a supplier
- [ ] A3: Make the draft from those lines and nothing else
- [ ] A4: Show the order on the card with packs and delivery day
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1065 — The assistant receives goods against an order, and marks a supplier's credit as received
- [ ] A1: Turn "everything except" into the lines of a receipt, in code
- [ ] A2: Find the order the member means
- [ ] A3: Add receiving with its card and its second check at the confirm
- [ ] A4: Add marking a credit as received
- [ ] A5: Show ordered, arrived and rejected on each line
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1066 — A photo of an invoice is read once, matched to the open order, and only the differences are shown
- [ ] A1: Read the photo of an invoice with the app's own reader, one time
- [ ] A2: Compare the invoice with the open order and with the prices of today, in code
- [ ] A3: Fill the receiving card from the invoice
- [ ] A4: Apply the changed prices of an invoice from one card
- [ ] A5: Show only the differences, and the prices with old, new and percent
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1067 — Products, suppliers, clients, events, reads and sends reach the bar, and "do not contact" gets a card
- [ ] A1: Write the sentences for the four sends
- [ ] A2: Write the missing sentences for products, suppliers and clients, and fix what they show
- [ ] A3: Write the missing sentences for event intake and reading, and fix what they show
- [ ] A4: Let the member mark a client as "do not contact", and take it back
- [ ] A5: Improve the words of the sends by what the new sentences show
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1068 — The assistant creates and changes recipes and dishes, converts them, and warns when events use them
- [ ] A1: Look up all ingredients of a recipe in one call
- [ ] A2: Change a list by what the member said, without repeating it
- [ ] A3: Say where a recipe or dish is used before it is changed or deleted
- [ ] A4: Convert a preparation into a dish and back, with undo
- [ ] A5: Show an unlinked ingredient and the note about events on the card
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1069 — The assistant says what is left to prepare, ticks lines as done and sets what is ready
- [ ] A1: Let the assistant read both kinds of prep sheets in one answer
- [ ] A2: Tick a line as done, and take the tick back
- [ ] A3: Set how much is ready on the daily sheet
- [ ] A4: Show station, needed, ready and left on the card
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1070 — The assistant writes a stock count from speech, adds to it, and closes it with a card of every line
- [ ] A1: Start a count from what the member says
- [ ] A2: Add lines to the open draft, or correct one
- [ ] A3: Find the open draft and tell what is in it
- [ ] A4: Close a count with a card that shows what changes in the stock
- [ ] A5: Show before, counted and difference on each line
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1071 — The assistant records an event's payments and workers, makes its price quote and closes it
- [ ] A1: Add, correct or take out one payment without touching the others
- [ ] A2: Put a worker on the event, with cost only for who may see money
- [ ] A3: Make a price quote from the event
- [ ] A4: Close an event from a card that says everything it does
- [ ] A5: Show paid, left and the numbers of the quote on the card
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1072 — The assistant writes guests' dietary needs, the site checklist and the day's timeline of an event
- [ ] A1: Add, change or remove one dietary need and keep the others
- [ ] A2: Write answers of the site checklist by the business's own list
- [ ] A3: Add, move or remove a line of the day's timeline
- [ ] A4: Let the assistant read needs, checklist and timeline of an event
- [ ] A5: Say what hangs on an event before it goes to the Trash
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1073 — The assistant books a table, moves or cancels it, seats a walk-in and keeps the waitlist
- [ ] A1: Let the assistant ask what is free, who comes and who waits
- [ ] A2: Book a table without letting the model choose it
- [ ] A3: Move, cancel or mark a booking
- [ ] A4: Seat a walk-in and keep the waitlist of today
- [ ] A5: Show the booking with day, time, guests and area on the card
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder

### Plan 1074 — The assistant tells the business's numbers, alerts and AI use, and opens or updates a month plan
- [ ] A1: Answer with the numbers of the report page, compared in code
- [ ] A2: Tell new alerts and the AI use of the month
- [ ] A3: Open a month's plan and change one line of it
- [ ] A4: Show the lines of a month's plan with old and new
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1075 — The assistant adds and changes storage areas, venues and equipment
- [ ] A1: Check for the same name on the server, for venues, areas and equipment
- [ ] A2: Put products into an area and take them out, without repeating the list
- [ ] A3: Know every field of a venue and of equipment
- [ ] A4: Show the fields of an area, a venue and equipment with their names
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1076 — The assistant builds a saved menu from dishes, changes it, and starts an event with it
- [ ] A1: Change dishes inside sections without repeating the menu
- [ ] A2: Build a saved menu only from dishes that exist
- [ ] A3: Save an event's menu, and open an event with a saved one
- [ ] A4: Show the dishes under their sections on the card
- [ ] A5: Write the sentences first, then teach the skill to pass them
- [ ] A6: Write down what the assistant can do now, for users and for the next builder

### Plan 1077 — Undo works for every saved action, "what did you do" is exact, and no request ends without a way
- [ ] A1: Prove for every action that undo brings the old state back
- [ ] A2: Undo by kind, by order and as a whole card
- [ ] A3: Repair the three known faults of the undo card and the folded line
- [ ] A4: Tell what was done on a day in the words of the cards
- [ ] A5: Lead to the right page when there is no action
- [ ] A6: Write the sentences first, then teach the skill to pass them
- [ ] A7: Write down what the assistant can do now, for users and for the next builder
